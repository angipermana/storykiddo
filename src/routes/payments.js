const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middleware/auth');
const paymentController = require('../controllers/paymentController');

// Checkout Page
router.get('/checkout/:orderId', requireAuth, paymentController.getCheckoutPage);

// Initiate Payment (Get Snap Token)
router.post('/api/payments/initiate', requireAuth, paymentController.initiatePayment);

// Midtrans Webhook (No auth required)
router.post('/api/payments/notification', paymentController.handleNotification);

module.exports = router;
