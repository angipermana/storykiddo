const { supabase } = require('../services/supabaseService');

const register = async (req, res) => {
  const { email, password, full_name, phone } = req.body;
  
  try {
    console.log('Supabase URL:', process.env.SUPABASE_URL);
    console.log('Trying to register:', req.body.email);
    
    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        data: {
          full_name,
          phone
        }
      }
    });

    if (error) throw error;

    // Data registrasi berhasil. Email verifikasi mungkin dikirimkan tergantung setting di Supabase.
    res.status(201).json({ 
      message: 'Registrasi berhasil. Silakan periksa email Anda.', 
      user: data.user 
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
};

const login = async (req, res) => {
  const { email, password } = req.body;
  
  try {
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error) throw error;

    // Set cookie untuk menyimpan sesi JWT (HttpOnly agar lebih aman dari XSS)
    res.cookie('sb_access_token', data.session.access_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      maxAge: data.session.expires_in * 1000 // dalam ms, biasanya 1 jam
    });
    
    res.cookie('sb_refresh_token', data.session.refresh_token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      maxAge: 30 * 24 * 60 * 60 * 1000 // 30 hari
    });

    res.status(200).json({ message: 'Login berhasil', user: data.user });
  } catch (error) {
    res.status(401).json({ error: error.message });
  }
};

const logout = async (req, res) => {
  // Hanya menghapus cookie di sisi server (browser)
  // Tidak memanggil signOut karena kita menggunakan client global tanpa state (stateless)
  res.clearCookie('sb_access_token');
  res.clearCookie('sb_refresh_token');
  res.status(200).json({ message: 'Logout berhasil' });
};

const googleLogin = async (req, res) => {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${process.env.APP_URL}/auth/callback`,
    },
  });

  if (error) {
    return res.status(400).json({ error: error.message });
  }

  // Supabase akan me-return URL untuk diredirect ke halaman login Google
  res.redirect(data.url);
};

const authCallback = async (req, res) => {
  // Callback URL yang menerima authorization code dari OAuth
  const code = req.query.code;
  
  if (code) {
    try {
      const { data, error } = await supabase.auth.exchangeCodeForSession(code);
      if (error) throw error;
      
      // Simpan di cookie
      res.cookie('sb_access_token', data.session.access_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        maxAge: data.session.expires_in * 1000
      });
      
      res.cookie('sb_refresh_token', data.session.refresh_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        maxAge: 30 * 24 * 60 * 60 * 1000
      });
      
      return res.redirect('/dashboard');
    } catch (error) {
      console.error('OAuth Callback error:', error);
      return res.redirect('/login?error=oauth_failed');
    }
  }
  
  res.redirect('/login');
};

module.exports = {
  register,
  login,
  logout,
  googleLogin,
  authCallback
};
