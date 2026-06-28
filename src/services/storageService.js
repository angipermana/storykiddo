const fs = require('fs');
const path = require('path');
const { supabaseAdmin } = require('./supabaseService');

const BUCKET_NAME = 'order-photos';

/**
 * Upload file ke Supabase Storage (order-photos)
 * @param {string} localFilePath Path absolut file di server lokal
 * @param {string} fileName Nama file yang akan disimpan di storage
 * @param {string} orderId ID order (untuk memisahkan folder per order)
 * @returns {Promise<{path: string, publicUrl: string|null}>}
 */
const uploadToStorage = async (localFilePath, fileName, orderId) => {
  try {
    const fileContent = fs.readFileSync(localFilePath);
    const storagePath = `${orderId}/${fileName}`;
    
    // Upload ke bucket private dengan service role
    const { data, error } = await supabaseAdmin
      .storage
      .from(BUCKET_NAME)
      .upload(storagePath, fileContent, {
        contentType: getContentType(fileName),
        upsert: false
      });

    if (error) {
      throw error;
    }

    return {
      path: data.path,
      publicUrl: null // Akan dirender via signed URL karena private bucket
    };
  } catch (error) {
    console.error('Error uploading to Supabase Storage:', error);
    throw error;
  }
};

/**
 * Hapus file lokal (dari temp storage)
 * @param {string} filePath Path absolut file lokal
 */
const deleteLocalFile = (filePath) => {
  try {
    if (fs.existsSync(filePath)) {
      fs.unlinkSync(filePath);
    }
  } catch (error) {
    console.error('Error deleting local file:', error);
  }
};

/**
 * Mendapatkan Signed URL untuk akses file di private bucket
 * @param {string} storagePath Path file di dalam bucket
 * @param {number} expiresIn Waktu expired dalam detik (default 3600/1 jam)
 * @returns {Promise<string>} Signed URL
 */
const getSignedUrl = async (storagePath, expiresIn = 3600) => {
  try {
    const { data, error } = await supabaseAdmin
      .storage
      .from(BUCKET_NAME)
      .createSignedUrl(storagePath, expiresIn);

    if (error) throw error;
    return data.signedUrl;
  } catch (error) {
    console.error('Error generating signed URL:', error);
    return null;
  }
};

// Helper untuk contentType sederhana
const getContentType = (fileName) => {
  const ext = path.extname(fileName).toLowerCase();
  if (ext === '.png') return 'image/png';
  if (ext === '.webp') return 'image/webp';
  return 'image/jpeg';
};

module.exports = {
  uploadToStorage,
  deleteLocalFile,
  getSignedUrl
};
