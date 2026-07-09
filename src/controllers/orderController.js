const { supabaseAdmin } = require('../services/supabaseService');
const storageService = require('../services/storageService');
const themes = require('../utils/themes');

/**
 * Menampilkan halaman upload
 */
exports.getUploadPage = async (req, res) => {
  const { orderId } = req.query;
  // Jika orderId sudah ada (misal kembali dari tahap selanjutnya)
  // kita bisa memanfaatkannya nanti. Untuk sekarang kita render page.
  res.render('pages/create-upload', { orderId: orderId || null });
};

/**
 * Handle upload foto dan pembuatan draft order
 */
exports.uploadPhotos = async (req, res) => {
  const files = req.files;
  const userId = req.session.user.id;
  
  if (!files || files.length < 2 || files.length > 3) {
    if (files) {
      files.forEach(f => storageService.deleteLocalFile(f.path));
    }
    return res.status(400).json({ success: false, message: 'Harap upload 2-3 foto.' });
  }

  let orderId = req.query.orderId || req.body.orderId;

  try {
    // 1. Jika belum ada orderId, buat draft order baru
    if (!orderId) {
      const { data: orderData, error: orderError } = await supabaseAdmin
        .from('orders')
        .insert([{ user_id: userId, status: 'draft' }])
        .select('id')
        .single();
        
      if (orderError) throw orderError;
      orderId = orderData.id;
    }

    // 2. Upload setiap foto ke Storage & Simpan metadata ke order_photos
    let uploadedCount = 0;
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      try {
        // Upload ke Supabase
        const uploadResult = await storageService.uploadToStorage(file.path, file.filename, orderId);
        
        // Simpan ke DB
        const { error: photoError } = await supabaseAdmin
          .from('order_photos')
          .insert([{
            order_id: orderId,
            storage_path: uploadResult.path,
            file_name: file.filename,
            file_size: file.size,
            is_primary: i === 0 // Jadikan foto pertama sebagai primary
          }]);
          
        if (photoError) throw photoError;
        
        uploadedCount++;
      } finally {
        // 3. Selalu hapus file temporary di lokal
        storageService.deleteLocalFile(file.path);
      }
    }

    // 4. Update status order jadi 'photos_uploaded'
    const { error: updateError } = await supabaseAdmin
      .from('orders')
      .update({ status: 'photos_uploaded' })
      .eq('id', orderId);
      
    if (updateError) throw updateError;

    return res.json({ 
      success: true, 
      orderId: orderId,
      photoCount: uploadedCount
    });

  } catch (error) {
    console.error('Error in uploadPhotos:', error);
    
    // Jika upload gagal, usahakan hapus sisa file temp yang mungkin belum terhapus
    if (files) {
      files.forEach(f => storageService.deleteLocalFile(f.path));
    }
    
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan saat mengupload foto.' });
  }
};

/**
 * Menampilkan halaman pilih tema (Step 2)
 */
exports.getThemePage = async (req, res) => {
  const { orderId } = req.query;
  
  if (!orderId) {
    return res.redirect('/create/upload');
  }

  try {
    // Pastikan order ini ada dan milik user yang sedang login
    const { data: order, error } = await supabaseAdmin
      .from('orders')
      .select('*')
      .eq('id', orderId)
      .eq('user_id', req.session.user.id)
      .single();

    if (error || !order) {
      return res.redirect('/create/upload');
    }

    res.render('pages/create-theme', { 
      orderId, 
      currentTheme: order.theme_id || null,
      themes 
    });

  } catch (error) {
    console.error('Error in getThemePage:', error);
    res.redirect('/create/upload');
  }
};

/**
 * Handle pemilihan tema
 */
exports.selectTheme = async (req, res) => {
  const { orderId, themeId } = req.body;
  const userId = req.session.user.id;

  if (!orderId || !themeId) {
    return res.status(400).json({ success: false, message: 'Data tidak lengkap.' });
  }

  try {
    const { error } = await supabaseAdmin
      .from('orders')
      .update({ 
        theme_id: themeId
      })
      .eq('id', orderId)
      .eq('user_id', userId);

    if (error) {
      console.error('Supabase Update Error:', error);
      throw error;
    }

    return res.json({ success: true, message: 'Tema berhasil disimpan.' });
  } catch (error) {
    console.error('Error in selectTheme:', error.message || error);
    return res.status(500).json({ success: false, message: 'Gagal menyimpan tema: ' + (error.message || 'Server error') });
  }
};

/**
 * Menampilkan halaman review & konfirmasi (Step 3)
 */
exports.getReviewPage = async (req, res) => {
  const { orderId } = req.query;
  const userId = req.session.user.id;

  if (!orderId) {
    return res.redirect('/create/upload');
  }

  try {
    // 1. Dapatkan data order dan fotonya
    const { data: order, error: orderError } = await supabaseAdmin
      .from('orders')
      .select(`
        *,
        order_photos (*)
      `)
      .eq('id', orderId)
      .eq('user_id', userId)
      .single();

    if (orderError || !order) {
      return res.redirect('/create/upload');
    }

    if (!order.theme_id) {
      return res.redirect(`/create/theme?orderId=${orderId}`);
    }

    // 2. Dapatkan URL Signed untuk preview foto
    const photosWithUrls = await Promise.all((order.order_photos || []).map(async (photo) => {
      try {
        const { data } = await supabaseAdmin
          .storage
          .from('order-photos')
          .createSignedUrl(photo.storage_path, 3600); // 1 jam
        
        return { ...photo, signedUrl: data?.signedUrl };
      } catch (err) {
        return photo;
      }
    }));

    // 3. Cek apakah user sudah pernah pakai buku gratis
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('free_book_used')
      .eq('id', userId)
      .single();
      
    if (profileError) throw profileError;

    // 4. Dapatkan info tema
    const selectedTheme = themes.find(t => t.id === order.theme_id);
    const isFreeTheme = selectedTheme ? !selectedTheme.isPremium : false;
    
    // Penentuan harga akhir
    const isEligibleForFree = isFreeTheme && !profile.free_book_used;
    const finalPrice = isEligibleForFree ? 0 : 35000;

    res.render('pages/create-review', {
      order,
      photos: photosWithUrls,
      theme: selectedTheme,
      isEligibleForFree,
      finalPrice
    });

  } catch (error) {
    console.error('Error in getReviewPage:', error);
    res.redirect('/create/upload');
  }
};

/**
 * Handle form submit (Review & Konfirmasi)
 */
exports.submitReview = async (req, res) => {
  const { orderId, childName, childGender } = req.body;
  const userId = req.session.user.id;

  if (!orderId || !childName || !childGender) {
    return res.status(400).json({ success: false, message: 'Harap lengkapi semua data.' });
  }

  if (childGender !== 'male' && childGender !== 'female') {
    return res.status(400).json({ success: false, message: 'Gender anak tidak valid.' });
  }

  try {
    // 1. Dapatkan order
    const { data: order, error: orderError } = await supabaseAdmin
      .from('orders')
      .select('theme_id')
      .eq('id', orderId)
      .eq('user_id', userId)
      .single();

    if (orderError) throw orderError;

    // 2. Dapatkan profil
    const { data: profile, error: profileError } = await supabaseAdmin
      .from('profiles')
      .select('free_book_used')
      .eq('id', userId)
      .single();
      
    if (profileError) throw profileError;

    // 3. Tentukan apakah ini gratis
    const selectedTheme = themes.find(t => t.id === order.theme_id);
    const isFreeTheme = selectedTheme ? !selectedTheme.isPremium : false;
    const isEligibleForFree = isFreeTheme && !profile.free_book_used;

    if (isEligibleForFree) {
      // PROSES SEBAGAI GRATIS
      const { error: updateOrderError } = await supabaseAdmin
        .from('orders')
        .update({
          child_name: childName,
          child_gender: childGender,
          is_free: true,
          status: 'paid', // Langsung dianggap lunas
          amount_idr: 0
        })
        .eq('id', orderId);

      if (updateOrderError) throw updateOrderError;

      // Masukkan ke job_queue
      await supabaseAdmin.from('job_queue').insert([{
        order_id: orderId,
        status: 'pending'
      }]);

      // Update profil: set free_book_used = true
      await supabaseAdmin
        .from('profiles')
        .update({ free_book_used: true })
        .eq('id', userId);

      return res.json({ 
        success: true, 
        isFree: true,
        redirectUrl: `/orders/${orderId}/status` 
      });

    } else {
      // PROSES SEBAGAI BERBAYAR (PENDING PAYMENT) - BYPASSED FOR DEVELOPMENT
      const { error: updateOrderError } = await supabaseAdmin
        .from('orders')
        .update({
          child_name: childName,
          child_gender: childGender,
          is_free: false,
          status: 'paid', // Bypassed: Langsung dianggap lunas
          amount_idr: 35000
        })
        .eq('id', orderId);

      if (updateOrderError) throw updateOrderError;

      // BYPASS: Masukkan langsung ke job_queue agar langsung diproses
      await supabaseAdmin.from('job_queue').insert([{
        order_id: orderId,
        status: 'pending'
      }]);

      return res.json({ 
        success: true, 
        isFree: false,
        redirectUrl: `/orders/${orderId}/status` 
      });
    }

  } catch (error) {
    console.error('Error in submitReview:', error);
    return res.status(500).json({ success: false, message: 'Gagal memproses data.' });
  }
};

/**
 * Menampilkan status pesanan
 */
exports.getOrderStatus = async (req, res) => {
  const { id } = req.params;
  const userId = req.session.user.id;

  try {
    const { data: order, error } = await supabaseAdmin
      .from('orders')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .single();

    if (error || !order) {
      return res.redirect('/dashboard');
    }

    res.render('pages/status', { order });
  } catch (error) {
    console.error('Error in getOrderStatus:', error);
    res.redirect('/dashboard');
  }
};

/**
 * Mendapatkan data status pesanan secara JSON (untuk polling)
 */
exports.getOrderStatusJson = async (req, res) => {
  const { id } = req.params;
  const userId = req.session.user.id;

  try {
    const { data: order, error } = await supabaseAdmin
      .from('orders')
      .select('status, pdf_url')
      .eq('id', id)
      .eq('user_id', userId)
      .single();

    if (error || !order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    res.json({ success: true, order });
  } catch (error) {
    console.error('Error in getOrderStatusJson:', error);
    res.status(500).json({ success: false, message: 'Server error' });
  }
};
