const multer = require('multer');
const crypto = require('crypto');
const { PassThrough } = require('stream');
const { Upload } = require('@aws-sdk/lib-storage');
const { DeleteObjectCommand } = require('@aws-sdk/client-s3');
const {
  r2,
  R2_BUCKET,
  MAX_FILE_SIZE_BYTES,
  MAX_FILES_PER_SHARE,
} = require('../config/r2.js');
const { getStorageStatus } = require('../services/storageUsageService.js');

// Streams each incoming file directly into Cloudflare R2 as a multipart
// upload. Buffers are never held in memory, so 1 GB files are safe.
class R2StorageEngine {
  _handleFile(req, file, cb) {
    const r2Key = `shares/${crypto.randomUUID()}`;

    // Count bytes while piping into the multipart upload.
    let size = 0;
    const meter = new PassThrough();
    meter.on('data', (chunk) => {
      size += chunk.length;
    });
    file.stream.pipe(meter);

    const upload = new Upload({
      client: r2,
      params: {
        Bucket: R2_BUCKET,
        Key: r2Key,
        Body: meter,
        ContentType: file.mimetype || 'application/octet-stream',
      },
      partSize: 16 * 1024 * 1024,
      queueSize: 4,
      leavePartsOnError: false,
    });

    let limitHit = false;
    file.stream.on('limit', () => {
      // Multer truncated the stream at the file size limit. Abort the
      // multipart upload so no partial object is left in R2.
      limitHit = true;
      upload.abort();
      const err = new Error('File too large. Maximum size is 1GB per file.');
      err.code = 'LIMIT_FILE_SIZE';
      cb(err);
    });

    upload
      .done()
      .then(() => {
        if (limitHit) return;
        cb(null, { r2Key, size, mimeType: file.mimetype || 'application/octet-stream' });
      })
      .catch((err) => {
        if (limitHit) return;
        cb(err);
      });
  }

  _removeFile(req, file, cb) {
    if (!file.r2Key) return cb(null);
    r2.send(new DeleteObjectCommand({ Bucket: R2_BUCKET, Key: file.r2Key }))
      .then(() => cb(null))
      .catch(() => cb(null)); // best effort; expiry cleanup also sweeps objects
  }
}

const upload = multer({
  storage: new R2StorageEngine(),
  limits: {
    fileSize: MAX_FILE_SIZE_BYTES,
    files: MAX_FILES_PER_SHARE,
  },
});

const uploadMiddleware = upload.any();

// Rejects uploads before any bytes stream when storage is already full, or
// when the declared request size would push usage past the 9.5GB cap.
const storageCapacityGuard = async (req, res, next) => {
  try {
    const status = await getStorageStatus();

    if (status.isFull) {
      return res.status(507).json({
        error: 'Storage is full (9.5GB limit reached). Uploads are paused until space frees up. Please try again later.',
        code: 'STORAGE_FULL',
      });
    }

    const declaredBytes = Number(req.headers['content-length']) || 0;
    if (declaredBytes > 0 && declaredBytes > status.availableBytes) {
      return res.status(507).json({
        error: `Not enough storage left. Available: ${(status.availableBytes / 1024 / 1024).toFixed(0)}MB. Please try again later.`,
        code: 'STORAGE_FULL',
      });
    }

    next();
  } catch (error) {
    console.error('Storage capacity check failed:', error.message);
    next(); // fail open: the post-upload check in the controller still enforces the cap
  }
};

module.exports = { uploadMiddleware, storageCapacityGuard };
