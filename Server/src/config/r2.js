const { S3Client } = require('@aws-sdk/client-s3');
require('dotenv').config();

const required = ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET_NAME'];
const missing = required.filter((key) => !process.env[key]);
if (missing.length > 0) {
  throw new Error(`Missing R2 environment variables: ${missing.join(', ')}`);
}

const endpoint =
  process.env.R2_ENDPOINT || `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`;

const r2 = new S3Client({
  region: 'auto',
  endpoint,
  credentials: {
    accessKeyId: process.env.R2_ACCESS_KEY_ID,
    secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
  },
});

const R2_BUCKET = process.env.R2_BUCKET_NAME;

// Cloudflare R2 free tier is 10 GB. Stop accepting uploads at 9.5 GB.
const R2_MAX_STORAGE_BYTES = Math.floor(9.5 * 1024 * 1024 * 1024);

// Upload limits
const MAX_FILE_SIZE_BYTES = 1024 * 1024 * 1024; // 1 GB per file
const MAX_SHARE_SIZE_BYTES = 1024 * 1024 * 1024; // 1 GB total per share
const MAX_FILES_PER_SHARE = 20;

module.exports = {
  r2,
  R2_BUCKET,
  R2_MAX_STORAGE_BYTES,
  MAX_FILE_SIZE_BYTES,
  MAX_SHARE_SIZE_BYTES,
  MAX_FILES_PER_SHARE,
};
