const crypto = require('crypto');
const { GetObjectCommand } = require('@aws-sdk/client-s3');
const { Share, ShareFile } = require('../models/shareModel.js');
const { cleanupShareById } = require('../services/shareCleanupService.js');
const { r2, R2_BUCKET } = require('../config/r2.js');

function isShareExpired(share) {
    return Boolean(share?.expiresAt && new Date(share.expiresAt) <= new Date());
}

function verifyPassword(password, storedHash) {
    if (!storedHash) return true;
    if (!password) return false;

    const [salt, hash] = storedHash.split(':');
    if (!salt || !hash) return false;

    const derivedKey = crypto.scryptSync(password, salt, 64);
    const expectedKey = Buffer.from(hash, 'hex');

    if (derivedKey.length !== expectedKey.length) {
        return false;
    }

    return crypto.timingSafeEqual(derivedKey, expectedKey);
}

function requireSharePassword(req, res, share) {
    if (!share.passwordHash) {
        return true;
    }

    const password = typeof req.headers['x-share-password'] === 'string'
        ? req.headers['x-share-password']
        : '';

    if (!verifyPassword(password, share.passwordHash)) {
        res.status(401).json({ error: 'Password required or incorrect password' });
        return false;
    }

    return true;
}

// Get share info with all files (for API)
const getShareInfo = async (req, res) => {
    try {
        const { shortCode } = req.params;
        if (!shortCode) {
            return res.status(400).json({ error: 'Shortcode is required' });
        }

        const share = await Share.findOne({
            where: { shortCode },
            include: [{
                model: ShareFile,
                as: 'files',
                attributes: ['id', 'originalName', 'fileSize', 'createdAt']
            }]
        });

        if (!share) {
            return res.status(404).json({ error: 'File not found or has expired' });
        }

        if (isShareExpired(share)) {
            await cleanupShareById(share.id).catch((error) => {
                console.error(`Failed cleaning expired share ${share.shortCode}:`, error.message);
            });
            return res.status(410).json({ error: 'This share has expired' });
        }

        if (!requireSharePassword(req, res, share)) {
            return;
        }

        res.status(200).json({
            id: share.id,
            shortCode: share.shortCode,
            downloadCount: share.downloadCount,
            expiresAt: share.expiresAt,
            totalSize: Number(share.totalSize),
            fileCount: share.fileCount,
            passwordProtected: Boolean(share.passwordHash),
            files: share.files.map((f) => ({
                id: f.id,
                originalName: f.originalName,
                fileSize: Number(f.fileSize),
            })),
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Server error' });
    }
};

// Redirect to client download page
const redirectToDownloadPage = async (req, res) => {
    try {
        const { shortCode } = req.params;
        if (!shortCode) {
            return res.status(400).json({ error: 'Shortcode is required' });
        }

        const share = await Share.findOne({ where: { shortCode } });
        if (!share) {
            return res.redirect(`${process.env.CLIENT_URL || 'http://localhost:3000'}/?error=not-found`);
        }

        res.redirect(`${process.env.CLIENT_URL || 'http://localhost:3000'}/d/${shortCode}`);
    } catch (error) {
        console.error(error);
        res.redirect(`${process.env.CLIENT_URL || 'http://localhost:3000'}/?error=server-error`);
    }
};

// Download a specific file from a share (proxied from R2 through the server)
const downloadFile = async (req, res) => {
    try {
        const { shortCode, fileId } = req.params;
        if (!shortCode || !fileId) {
            return res.status(400).json({ error: 'Shortcode and fileId are required' });
        }

        const share = await Share.findOne({ where: { shortCode } });
        if (!share) {
            return res.status(404).json({ error: 'Share not found' });
        }

        if (isShareExpired(share)) {
            await cleanupShareById(share.id).catch((error) => {
                console.error(`Failed cleaning expired share ${share.shortCode}:`, error.message);
            });
            return res.status(410).json({ error: 'This share has expired' });
        }

        if (!requireSharePassword(req, res, share)) {
            return;
        }

        const file = await ShareFile.findOne({
            where: { id: fileId, shareId: share.id }
        });

        if (!file || !file.r2Key) {
            return res.status(404).json({ error: 'File not found in this share' });
        }

        await share.increment('downloadCount');

        try {
            const object = await r2.send(new GetObjectCommand({
                Bucket: R2_BUCKET,
                Key: file.r2Key,
            }));

            const encodedName = encodeURIComponent(file.originalName);
            res.setHeader('Content-Disposition', `attachment; filename="${encodedName}"; filename*=UTF-8''${encodedName}`);
            res.setHeader('Content-Type', object.ContentType || file.mimeType || 'application/octet-stream');
            if (object.ContentLength) {
                res.setHeader('Content-Length', object.ContentLength);
            }

            const stream = object.Body;
            stream.on('error', (streamError) => {
                console.error('R2 stream error:', streamError.message);
                if (!res.headersSent) {
                    res.status(500).json({ error: 'Download failed' });
                } else {
                    res.destroy(streamError);
                }
            });

            stream.pipe(res);
        } catch (fetchError) {
            console.error('Error fetching file from R2:', fetchError.message);
            if (!res.headersSent) {
                res.status(502).json({ error: 'Failed to fetch file from storage' });
            }
        }
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: 'Server error' });
    }
};

module.exports = { getShareInfo, redirectToDownloadPage, downloadFile };
