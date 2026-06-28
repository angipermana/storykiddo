const { supabaseAdmin } = require('../services/supabaseService');
const midtransService = require('../services/midtransService');
const themes = require('../utils/themes');

/**
 * Render checkout page
 */
exports.getCheckoutPage = async (req, res) => {
  const { orderId } = req.params;
  const userId = req.session.user.id;

  try {
    const { data: order, error: orderError } = await supabaseAdmin
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .eq('user_id', userId)
      .single();

    if (orderError || !order) {
      return res.redirect('/dashboard');
    }

    if (order.status !== 'pending_payment') {
      return res.redirect(`/orders/${order.id}/status`);
    }

    const selectedTheme = themes.find(t => t.id === order.theme_id);
    const themeName = selectedTheme ? selectedTheme.name : 'Premium Theme';

    res.render('pages/checkout', {
      order,
      themeName,
      isProduction: process.env.MIDTRANS_IS_PRODUCTION === 'true',
      clientKey: process.env.MIDTRANS_CLIENT_KEY
    });
  } catch (error) {
    console.error('Error in getCheckoutPage:', error);
    res.redirect('/dashboard');
  }
};

/**
 * Initiate payment to get Snap Token
 */
exports.initiatePayment = async (req, res) => {
  const { orderId } = req.body;
  const userId = req.session.user.id;

  try {
    // 1. Get order & user
    const { data: order, error: orderError } = await supabaseAdmin
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .eq('user_id', userId)
      .single();

    if (orderError || !order) {
      return res.status(404).json({ success: false, message: 'Pesanan tidak ditemukan' });
    }

    if (order.status !== 'pending_payment') {
      return res.status(400).json({ success: false, message: 'Status pesanan tidak valid' });
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('*')
      .eq('id', userId)
      .single();

    if (profileError || !profile) {
      return res.status(404).json({ success: false, message: 'Profil tidak ditemukan' });
    }

    const selectedTheme = themes.find(t => t.id === order.theme_id);
    const themeName = selectedTheme ? selectedTheme.name : 'Premium Theme';

    // 2. Create Midtrans Transaction
    const snapToken = await midtransService.createTransaction(order, profile, themeName);

    return res.json({ success: true, snapToken });
  } catch (error) {
    console.error('Error in initiatePayment:', error);
    return res.status(500).json({ success: false, message: 'Gagal membuat transaksi pembayaran: ' + (error.message || 'Server error') });
  }
};

/**
 * Handle Midtrans Webhook Notification
 */
exports.handleNotification = async (req, res) => {
  const notificationJson = req.body;

  try {
    const midtransClient = require('midtrans-client');
    const apiClient = new midtransClient.Snap({
      isProduction: process.env.MIDTRANS_IS_PRODUCTION === 'true',
      serverKey: process.env.MIDTRANS_SERVER_KEY,
      clientKey: process.env.MIDTRANS_CLIENT_KEY
    });

    const statusResponse = await apiClient.transaction.notification(notificationJson);
    const orderId = statusResponse.order_id;
    const transactionStatus = statusResponse.transaction_status;
    const fraudStatus = statusResponse.fraud_status;
    const paymentType = statusResponse.payment_type;

    let newStatus = 'pending_payment';

    if (transactionStatus == 'capture') {
      if (fraudStatus == 'challenge') {
        newStatus = 'pending_payment';
      } else if (fraudStatus == 'accept') {
        newStatus = 'paid';
      }
    } else if (transactionStatus == 'settlement') {
      newStatus = 'paid';
    } else if (transactionStatus == 'cancel' || transactionStatus == 'deny' || transactionStatus == 'expire') {
      newStatus = 'pending_payment';
    } else if (transactionStatus == 'pending') {
      newStatus = 'pending_payment';
    }

    // Update status order di DB
    const updatePayload = {
      status: newStatus,
      payment_method: paymentType
    };

    // Jika dibayar sukses
    if (newStatus === 'paid') {
      updatePayload.payment_id = statusResponse.transaction_id;
    }

    const { error } = await supabaseAdmin
      .from('orders')
      .update(updatePayload)
      .eq('id', orderId);

    if (error) {
      console.error('Error updating order from webhook:', error);
      return res.status(500).send('Database Error');
    }

    if (newStatus === 'paid') {
      // Masukkan ke job_queue jika belum ada
      const { data: existingJob } = await supabaseAdmin
        .from('job_queue')
        .select('id')
        .eq('order_id', orderId)
        .single();
        
      if (!existingJob) {
        await supabaseAdmin.from('job_queue').insert([{
          order_id: orderId,
          status: 'pending'
        }]);
      }
    }

    return res.status(200).send('OK');
  } catch (error) {
    console.error('Error processing midtrans notification:', error);
    return res.status(500).send('Server Error');
  }
};
