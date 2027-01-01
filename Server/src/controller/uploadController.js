const crypto = require('crypto');
const { DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { Share, ShareFile } = require('../models/shareModel.js');
const { cleanupShareById } = require('../services/shareCleanupService.js');
const { getStorageStatus } = require('../services/storageUsageService.js');
const { r2, R2_BUCKET, MAX_SHARE_SIZE_BYTES } = require('../config/r2.js');

function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derivedKey = crypto.scryptSync(password, salt, 64).toString('hex');
    return `${salt}:${derivedKey}`;
}

async function deleteR2Objects(keys) {
    await Promise.all(
        keys.map((Key) =>
            r2.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key })).catch((error) => {
                console.error(`Rollback delete failed for ${Key}:`, error.message);
            })
        )
    );
}

const uploadController = async (req, res) => {
    const uploadedKeys = (req.files || []).map((f) => f.r2Key).filter(Boolean);

    try {
        if (!req.files || req.files.length === 0) {
            return res.status(400).json({
                error: 'No file uploaded. Please send a file with any field name.',
            });
        }

        // Enforce the 1GB per-share limit on the real uploaded bytes.
        const totalSize = req.files.reduce((sum, file) => sum + (file.size || 0), 0);
        if (totalSize > MAX_SHARE_SIZE_BYTES) {
            await deleteR2Objects(uploadedKeys);
            return res.status(400).json({
                error: `Total file size (${(totalSize / 1024 / 1024).toFixed(1)}MB) exceeds the 1GB limit per share.`,
            });
        }

        // Re-check the 9.5GB storage cap against the real bytes now in R2.
        // If this upload pushed usage over the cap, roll it back.
        const status = await getStorageStatus();
        if (status.isFull) {
            await deleteR2Objects(uploadedKeys);
            return res.status(507).json({
                error: 'Storage is full (9.5GB limit reached). Uploads are paused until space frees up. Please try again later.',
                code: 'STORAGE_FULL',
            });
        }

        const clientUrl = process.env.CLIENT_URL || 'http://localhost:3000';
        const shortCode = crypto.randomUUID().slice(0, 8);

        // Parse deleteTime (ms). Default 10 minutes.
        const deleteTimeMs = Number.parseInt(req.body?.deleteTime, 10) || 10 * 60 * 1000;
        const expiresAt = new Date(Date.now() + deleteTimeMs);
        const password = typeof req.body?.password === 'string' ? req.body.password.trim() : '';
        const passwordHash = password ? hashPassword(password) : null;

        const share = await Share.create({
            shortCode,
            expiresAt,
            downloadCount: 0,
            totalSize,
            fileCount: req.files.length,
            passwordHash,
        });

        try {
            await ShareFile.bulkCreate(
                req.files.map((file) => ({
                    shareId: share.id,
                    originalName: file.originalname,
                    r2Key: file.r2Key,
                    mimeType: file.mimeType || 'application/octet-stream',
                    fileSize: file.size || 0,
                }))
            );
        } catch (dbError) {
            // DB write failed after objects landed in R2: roll everything back.
            await deleteR2Objects(uploadedKeys);
            await Share.destroy({ where: { id: share.id } }).catch(() => {});
            throw dbError;
        }

        console.log(`Share ${shortCode}: ${req.files.length} file(s), ${(totalSize / 1024 / 1024).toFixed(1)}MB`);

        // Schedule deletion at expiry (the periodic cleanup job is the backstop
        // in case the server restarts before this timer fires).
        if (deleteTimeMs > 0) {
            setTimeout(async () => {
                try {
                    const deleted = await cleanupShareById(share.id);
                    if (deleted) {
                        console.log(`Share ${shortCode} auto-deleted`);
                    }
                } catch (e) {
                    console.error('Scheduled delete failed:', e);
                }
            }, deleteTimeMs);
        }

        const shareUrl = `${clientUrl}/d/${shortCode}`;

        return res.status(201).json({
            shareUrl,
            shortCode,
            fileCount: req.files.length,
            totalSize,
            uploadedFiles: req.files.map((file) => ({
                fileName: file.originalname,
                size: file.size || 0,
            })),
            failedFiles: [],
            expiresAt,
            passwordProtected: Boolean(passwordHash),
            message: `Successfully uploaded ${req.files.length} file(s). Share URL: ${shareUrl}`,
        });
    } catch (err) {
        console.error('Upload controller error:', err);
        await deleteR2Objects(uploadedKeys);

        let errorMessage = 'An unexpected error occurred during upload.';
        if (err.message && err.message.includes('compute time quota')) {
            errorMessage = 'Service temporarily unavailable due to capacity limits. Please try again later.';
        } else if (err.message) {
            errorMessage = err.message;
        }

        res.status(500).json({ error: errorMessage });
    }
};

module.exports = uploadController;
