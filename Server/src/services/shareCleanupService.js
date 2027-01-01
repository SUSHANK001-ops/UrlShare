const { Op } = require('sequelize');
const { DeleteObjectsCommand } = require('@aws-sdk/client-s3');
const { Share, ShareFile } = require('../models/shareModel.js');
const { r2, R2_BUCKET } = require('../config/r2.js');

let cleanupIntervalId = null;

// Permanently deletes the given R2 objects. Returns the keys that were
// actually removed so callers only drop their database rows.
async function deleteR2Objects(keys) {
    if (!keys || keys.length === 0) return [];

    try {
        const response = await r2.send(new DeleteObjectsCommand({
            Bucket: R2_BUCKET,
            Delete: {
                Objects: keys.map((Key) => ({ Key })),
                Quiet: false,
            },
        }));

        const failed = new Set((response.Errors || []).map((e) => e.Key));
        for (const e of response.Errors || []) {
            console.error(`R2 delete failed for ${e.Key}: ${e.Code} ${e.Message}`);
        }
        return keys.filter((Key) => !failed.has(Key));
    } catch (error) {
        console.error('R2 batch delete failed:', error.message);
        return [];
    }
}

// Deletes a share's objects from R2 (permanently) and then its DB rows.
// Rows whose object failed to delete are kept so usage accounting stays
// correct and the periodic job retries them.
async function cleanupShareById(shareId) {
    if (!shareId) return false;

    const share = await Share.findOne({
        where: { id: shareId },
        include: [{ model: ShareFile, as: 'files' }],
    });

    if (!share) {
        return false;
    }

    const files = Array.isArray(share.files) ? share.files : [];

    // Legacy rows (pre-R2 migration) have an empty r2Key: no object to
    // delete, so their rows can go straight away.
    const legacyIds = files.filter((f) => !f.r2Key).map((f) => f.id);
    if (legacyIds.length > 0) {
        await ShareFile.destroy({ where: { id: legacyIds } });
    }

    const keys = files.map((f) => f.r2Key).filter(Boolean);
    const deletedKeys = await deleteR2Objects(keys);

    if (deletedKeys.length > 0) {
        await ShareFile.destroy({ where: { r2Key: deletedKeys } });
    }

    const remaining = await ShareFile.count({ where: { shareId: share.id } });
    if (remaining === 0) {
        await Share.destroy({ where: { id: share.id } });
        return true;
    }

    console.warn(`Share ${share.shortCode}: ${remaining} file(s) could not be deleted from R2 yet, will retry`);
    return false;
}

async function cleanupExpiredShares(batchLimit = 100) {
    const shares = await Share.findAll({
        where: {
            expiresAt: {
                [Op.lte]: new Date(),
            },
        },
        order: [['expiresAt', 'ASC']],
        limit: batchLimit,
    });

    if (shares.length === 0) {
        return 0;
    }

    let cleaned = 0;
    for (const share of shares) {
        const done = await cleanupShareById(share.id);
        if (done) cleaned += 1;
    }

    if (cleaned > 0) {
        console.log(`Expired cleanup: removed ${cleaned} share(s)`);
    }
    return cleaned;
}

function startExpiredShareCleanupJob() {
    if (cleanupIntervalId) {
        return cleanupIntervalId;
    }

    const intervalMs = Number.parseInt(process.env.EXPIRED_CLEANUP_INTERVAL_MS, 10) || 60 * 1000;

    cleanupExpiredShares().catch((error) => {
        console.error('Startup expired cleanup failed:', error.message);
    });

    cleanupIntervalId = setInterval(() => {
        cleanupExpiredShares().catch((error) => {
            console.error('Periodic expired cleanup failed:', error.message);
        });
    }, intervalMs);

    if (typeof cleanupIntervalId.unref === 'function') {
        cleanupIntervalId.unref();
    }

    return cleanupIntervalId;
}

module.exports = {
    cleanupExpiredShares,
    cleanupShareById,
    startExpiredShareCleanupJob,
};
