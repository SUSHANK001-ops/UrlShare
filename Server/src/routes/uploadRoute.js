const router = require('express').Router();
const uploadController = require('../controller/uploadController.js');
const { uploadMiddleware, storageCapacityGuard } = require('../middleware/uploadMulter.js');
const { getStorageStatus } = require('../services/storageUsageService.js');

// Error handling middleware for multer errors
const handleMulterErrors = (err, req, res, next) => {
  if (err) {
    if (err.code === 'LIMIT_FILE_SIZE') {
      return res.status(400).json({
        error: 'File too large. Maximum size is 1GB per file.'
      });
    }
    if (err.code === 'LIMIT_FILE_COUNT' || err.code === 'LIMIT_UNEXPECTED_FILE') {
      return res.status(400).json({
        error: 'Too many files. Maximum is 20 files per share.'
      });
    }
    if (err.message === 'Field name missing') {
      return res.status(400).json({
        error: 'Field name missing. Please send a file with any field name.'
      });
    }
    return res.status(400).json({
      error: 'Upload error: ' + err.message
    });
  }
  next();
};

// Storage status so the client can show remaining capacity
router.get('/storage/status', async (req, res) => {
  try {
    const status = await getStorageStatus();
    res.status(200).json(status);
  } catch (error) {
    console.error('Storage status error:', error.message);
    res.status(500).json({ error: 'Failed to load storage status' });
  }
});

router.post('/upload', storageCapacityGuard, uploadMiddleware, handleMulterErrors, uploadController);

module.exports = router;
