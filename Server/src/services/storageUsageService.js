const { ShareFile } = require('../models/shareModel.js');
const { R2_MAX_STORAGE_BYTES } = require('../config/r2.js');

// Storage usage is derived from the ShareFile table: every live object in
// R2 has a row there, and expired shares delete their rows together with
// their R2 objects, so the sum stays accurate.
async function getStorageUsageBytes() {
  const total = await ShareFile.sum('fileSize');
  return Number(total) || 0;
}

async function getStorageStatus() {
  const usedBytes = await getStorageUsageBytes();
  const availableBytes = Math.max(0, R2_MAX_STORAGE_BYTES - usedBytes);
  return {
    usedBytes,
    maxBytes: R2_MAX_STORAGE_BYTES,
    availableBytes,
    isFull: availableBytes <= 0,
    percentUsed: Math.min(100, Math.round((usedBytes / R2_MAX_STORAGE_BYTES) * 1000) / 10),
  };
}

module.exports = { getStorageUsageBytes, getStorageStatus };
