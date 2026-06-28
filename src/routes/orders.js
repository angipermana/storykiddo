const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const upload = require('../middleware/upload');
const orderController = require('../controllers/orderController');

// Step 1: Upload foto
router.get('/create/upload', requireAuth, orderController.getUploadPage);
router.post('/create/upload', requireAuth, upload.array('photos', 3), orderController.uploadPhotos);

// Step 2: Pilih tema
router.get('/create/theme', requireAuth, orderController.getThemePage);
router.post('/create/theme', requireAuth, orderController.selectTheme);

// Step 3: Review
router.get('/create/review', requireAuth, orderController.getReviewPage);
router.post('/create/review', requireAuth, orderController.submitReview);

// Status Pesanan
router.get('/orders/:id/status', requireAuth, orderController.getOrderStatus);
router.get('/api/orders/:id', requireAuth, orderController.getOrderStatusJson);

module.exports = router;
