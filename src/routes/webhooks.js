const express = require('express');
const router = express.Router();
const { supabaseAdmin } = require('../services/supabaseService');
const pdfService = require('../services/pdfService');

router.post('/replicate', async (req, res) => {
  const payload = req.body;

  // Replicate webhook payload
  // { id: "prediction_id", status: "succeeded", output: "url" }
  if (!payload || !payload.id) {
    return res.status(400).send('Invalid payload');
  }

  const predictionId = payload.id;
  const status = payload.status;
  
  try {
    // 1. Dapatkan log berdasarkan prediction_id
    const { data: log, error: logError } = await supabaseAdmin
      .from('processing_logs')
      .select('*')
      .eq('replicate_prediction_id', predictionId)
      .single();

    if (logError || !log) {
      console.log('Webhook received for unknown prediction:', predictionId);
      return res.status(200).send('Ignored');
    }

    const orderId = log.order_id;

    if (status === 'succeeded') {
      // Replicate face-to-many output is usually an array or single url.
      const outputUrl = Array.isArray(payload.output) ? payload.output[0] : payload.output;

      // Update log
      await supabaseAdmin
        .from('processing_logs')
        .update({
          status: 'done',
          output_image_url: outputUrl,
          processed_at: new Date().toISOString()
        })
        .eq('id', log.id);

    } else if (status === 'failed' || status === 'canceled') {
      await supabaseAdmin
        .from('processing_logs')
        .update({
          status: 'failed',
          error_message: payload.error || 'Failed at Replicate',
          processed_at: new Date().toISOString()
        })
        .eq('id', log.id);
    }

    // 2. Cek apakah semua halaman untuk order ini sudah selesai
    const { data: allLogs, error: allLogsError } = await supabaseAdmin
      .from('processing_logs')
      .select('status')
      .eq('order_id', orderId);

    if (allLogsError) throw allLogsError;

    // Jika ada yang belum selesai (pending)
    const isAllDone = allLogs.every(l => l.status === 'done');
    const hasFailed = allLogs.some(l => l.status === 'failed');

    if (isAllDone) {
      // Update order status ke generating_pdf
      await supabaseAdmin.from('orders').update({ status: 'generating_pdf' }).eq('id', orderId);

      // Trigger generate PDF (bisa ditunggu atau jalan di background)
      // Kita jalankan background agar tidak block webhook
      pdfService.generatePDF(orderId).catch(err => {
        console.error('Failed to generate PDF in background:', err);
      });
    } else if (hasFailed) {
      // Update order status ke failed
      await supabaseAdmin.from('orders').update({ 
        status: 'failed',
        error_message: 'Satu atau lebih gambar gagal digenerate AI'
      }).eq('id', orderId);
    }

    return res.status(200).send('OK');
  } catch (error) {
    console.error('Error processing replicate webhook:', error);
    return res.status(500).send('Server Error');
  }
});

module.exports = router;
