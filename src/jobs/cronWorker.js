const { supabaseAdmin } = require('../services/supabaseService');
const replicateService = require('../services/replicateService');

let isProcessingJob = false;

async function processNextJob() {
  if (isProcessingJob) return;
  isProcessingJob = true;
  
  try {
    // Ambil 1 job dengan status 'pending'
    const { data: job, error } = await supabaseAdmin
      .from('job_queue')
      .select('*, orders(*)')
      .eq('status', 'pending')
      .order('created_at', { ascending: true })
      .limit(1)
      .single();

    if (error || !job) {
      if (error && error.code !== 'PGRST116') {
        console.error('Error fetching job from queue:', error);
      }
      isProcessingJob = false;
      return;
    }

    console.log(`Processing job ${job.id} for order ${job.order_id}`);

    // Tandai sebagai 'picked'
    const { error: updateError } = await supabaseAdmin
      .from('job_queue')
      .update({
        status: 'picked',
        picked_at: new Date().toISOString()
      })
      .eq('id', job.id);

    if (updateError) {
      console.error('Error updating job status to picked:', updateError);
      isProcessingJob = false;
      return;
    }
    
    // Update order status to 'processing'
    await supabaseAdmin.from('orders').update({ status: 'processing' }).eq('id', job.order_id);

    // Ambil foto dari order_photos
    const { data: photos, error: photoError } = await supabaseAdmin
      .from('order_photos')
      .select('storage_path')
      .eq('order_id', job.order_id)
      .eq('is_primary', true)
      .limit(1);

    if (photoError || !photos || photos.length === 0) {
      console.error('Error fetching photo:', photoError);
      await supabaseAdmin.from('job_queue').update({ status: 'failed', error_message: 'No primary photo found' }).eq('id', job.id);
      isProcessingJob = false;
      return;
    }

    const { getSignedUrl } = require('../services/storageService');
    const photoUrl = await getSignedUrl(photos[0].storage_path, 3600);
    
    if (!photoUrl) {
      await supabaseAdmin.from('job_queue').update({ status: 'failed', error_message: 'Failed to generate signed URL for photo' }).eq('id', job.id);
      isProcessingJob = false;
      return;
    }

    // Kirim ke Replicate untuk 3 halaman (MVP)
    const numPages = 3;
    let allSuccess = true;

    // Menjalankan request ke Replicate secara berurutan untuk menghindari rate limit Replicate (Burst limit: 1)
    for (let i = 1; i <= numPages; i++) {
      try {
        await replicateService.startFaceSwap(photoUrl, job.order_id, i);
        // Delay 11 detik sebelum mengirim request berikutnya untuk mengamankan rate limit (max 6 request/menit)
        await new Promise(resolve => setTimeout(resolve, 11000));
      } catch (err) {
        console.error(`Error sending page ${i} to replicate:`, err);
        allSuccess = false;
      }
    }

    // Ubah job_queue ke processing
    await supabaseAdmin.from('job_queue').update({
      status: allSuccess ? 'processing' : 'failed',
      error_message: allSuccess ? null : 'Failed to send one or more pages to replicate'
    }).eq('id', job.id);

    console.log(`Order ${job.order_id} sent to Replicate`);
  } catch (error) {
    console.error('Cron worker error:', error);
  }
  
  isProcessingJob = false;
}

// Run every 10 seconds
function startCronWorker() {
  console.log('Cron worker started — polling every 10 seconds');
  setInterval(processNextJob, 10000);
  processNextJob(); // run once at startup
}

module.exports = { startCronWorker };
