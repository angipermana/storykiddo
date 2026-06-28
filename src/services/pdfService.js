const { PDFDocument, rgb } = require('pdf-lib');
const fetch = require('node-fetch');
const { supabaseAdmin } = require('./supabaseService');
const storageService = require('./storageService');
const fs = require('fs');
const path = require('path');
const os = require('os');

exports.generatePDF = async (orderId) => {
  try {
    // 1. Ambil order dan semua log halaman
    const { data: order, error: orderError } = await supabaseAdmin
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .single();

    if (orderError || !order) throw orderError || new Error('Order not found');

    const { data: logs, error: logsError } = await supabaseAdmin
      .from('processing_logs')
      .select('*')
      .eq('order_id', orderId)
      .order('page_number', { ascending: true });

    if (logsError) throw logsError;

    // 2. Buat dokumen PDF baru
    const pdfDoc = await PDFDocument.create();

    // 3. Tambahkan halaman
    for (const log of logs) {
      if (!log.output_image_url) continue;

      const page = pdfDoc.addPage([595.28, 841.89]); // A4
      const { width, height } = page.getSize();

      // Download image from Replicate
      const imageBytes = await fetch(log.output_image_url).then(res => res.arrayBuffer());
      let image;
      try {
        // Try embedding as PNG or JPG
        image = await pdfDoc.embedPng(imageBytes);
      } catch (e) {
        image = await pdfDoc.embedJpg(imageBytes);
      }
      
      const imgDims = image.scaleToFit(width, height - 100);

      // Gambar di tengah halaman
      page.drawImage(image, {
        x: width / 2 - imgDims.width / 2,
        y: height / 2 - imgDims.height / 2 + 50,
        width: imgDims.width,
        height: imgDims.height,
      });

      // Teks narasi di bawah
      page.drawText(`Halaman ${log.page_number} - Cerita untuk ${order.child_name}`, {
        x: 50,
        y: 50,
        size: 16,
        color: rgb(0, 0, 0),
      });

      // Watermark jika order gratis
      if (order.is_free) {
        page.drawText('PREVIEW', {
          x: width / 2 - 150,
          y: height / 2 - 50,
          size: 60,
          color: rgb(0.8, 0.8, 0.8),
          opacity: 0.5,
          rotate: { type: 'degrees', angle: 45 }
        });
      }
    }

    // 4. Save PDF
    const pdfBytes = await pdfDoc.save();
    
    // Tulis ke temp file
    const tempFilePath = path.join(os.tmpdir(), `storybook_${orderId}.pdf`);
    fs.writeFileSync(tempFilePath, pdfBytes);

    // 5. Upload ke Supabase Storage (perlu bucket 'books')
    const fileName = `storybook_${orderId}_${Date.now()}.pdf`;
    
    // Note: ensure bucket 'books' exists!
    const { data: uploadData, error: uploadError } = await supabaseAdmin
      .storage
      .from('books')
      .upload(fileName, fs.createReadStream(tempFilePath), {
        contentType: 'application/pdf'
      });

    if (uploadError) throw uploadError;

    // 6. Dapatkan public URL
    const { data: publicUrlData } = supabaseAdmin
      .storage
      .from('books')
      .getPublicUrl(fileName);

    const pdfUrl = publicUrlData.publicUrl;

    // 7. Hapus file temp
    fs.unlinkSync(tempFilePath);

    // 8. Update orders.pdf_url
    await supabaseAdmin
      .from('orders')
      .update({
        pdf_url: pdfUrl,
        status: 'completed',
        completed_at: new Date().toISOString()
      })
      .eq('id', orderId);

    return pdfUrl;
  } catch (error) {
    console.error('Error generating PDF:', error);
    // Tandai order failed jika generate pdf gagal
    await supabaseAdmin
      .from('orders')
      .update({
        status: 'failed',
        error_message: error.message
      })
      .eq('id', orderId);
    throw error;
  }
};
