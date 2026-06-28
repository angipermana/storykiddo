const ngrok = require('@ngrok/ngrok');

async function startNgrok() {
  try {
    const port = process.env.PORT || 3000;
    const listener = await ngrok.forward({
      addr: port,
      authtoken: process.env.NGROK_AUTHTOKEN,
    });
    
    // Ambil URL publik yang digenerate ngrok
    const publicUrl = listener.url();
    
    // Update APP_URL di process.env secara runtime
    process.env.APP_URL = publicUrl;
    
    // Print URL ngrok ke terminal saat server start
    console.log(`✅ ngrok is running at: ${publicUrl}`);
    console.log(`✅ APP_URL has been updated to: ${process.env.APP_URL}`);
  } catch (error) {
    console.error('❌ Failed to start ngrok:', error);
  }
}

module.exports = { startNgrok };
