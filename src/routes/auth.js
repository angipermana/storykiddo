const express = require('express');
const router = express.Router();
const { supabasePublic, supabaseAdmin } = require('../services/supabaseService');
const { redirectIfAuth } = require('../middleware/auth');

// GET /login
router.get('/login', redirectIfAuth, (req, res) => {
  res.render('pages/login', { error: null });
});

// GET /register
router.get('/register', redirectIfAuth, (req, res) => {
  res.render('pages/register', { error: null });
});

// POST /register (mounted to /auth/register or /register depending on app.js)
router.post('/register', async (req, res) => {
  console.log('--- HIT POST /register IN routes/auth.js ---');
  const { full_name, email, password } = req.body;
  
  if (!full_name || !email || !password) {
    return res.render('pages/register', { error: 'Semua field wajib diisi' });
  }
  
  if (password.length < 8) {
    return res.render('pages/register', { error: 'Password minimal 8 karakter' });
  }
  
  try {
    console.log('Supabase URL:', process.env.SUPABASE_URL);
    console.log('Trying to register:', req.body.email);

    const { data, error } = await supabasePublic.auth.signUp({
      email,
      password,
    });
    
    if (error) throw error;
    if (!data.user) throw new Error('User creation failed');

    // Insert row ke tabel profiles dengan supabaseAdmin (karena service role)
    const { error: profileError } = await supabaseAdmin
      .from('profiles')
      .insert([
        {
          id: data.user.id,
          full_name,
          free_book_used: false
        }
      ]);

    if (profileError) {
      console.error('Profile insertion error:', profileError);
      // Even if profile fails, user was created. Best effort.
    }

    // Simpan data user ke req.session.user
    req.session.user = {
      id: data.user.id,
      email: data.user.email,
      full_name: full_name,
      free_book_used: false,
      access_token: data.session ? data.session.access_token : null
    };

    res.redirect('/dashboard');
  } catch (error) {
    console.error('Registration Error:', error);
    const errorMsg = error.cause ? `${error.message} (Detail: ${error.cause.message})` : error.message;
    res.render('pages/register', { error: errorMsg });
  }
});

// POST /login
router.post('/login', async (req, res) => {
  const { email, password } = req.body;
  
  try {
    const { data, error } = await supabasePublic.auth.signInWithPassword({
      email,
      password,
    });
    
    if (error) throw error;

    // Ambil data profile dari tabel profiles
    const { data: profile, error: profileError } = await supabasePublic
      .from('profiles')
      .select('full_name, free_book_used')
      .eq('id', data.user.id)
      .single();

    if (profileError) console.error('Error fetching profile:', profileError);

    // Simpan ke req.session.user
    req.session.user = {
      id: data.user.id,
      email: data.user.email,
      full_name: profile ? profile.full_name : null,
      free_book_used: profile ? profile.free_book_used : false,
      access_token: data.session.access_token
    };

    res.redirect('/dashboard');
  } catch (error) {
    res.render('pages/login', { error: error.message });
  }
});

// GET /google
router.get('/google', async (req, res) => {
  const { data, error } = await supabasePublic.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${process.env.APP_URL}/auth/callback`,
    },
  });

  if (error) {
    return res.render('pages/login', { error: error.message });
  }

  res.redirect(data.url);
});

// GET /callback
router.get('/callback', (req, res) => {
  res.render('pages/auth-callback');
});

// POST /callback/session
router.post('/callback/session', async (req, res) => {
  const { access_token, refresh_token } = req.body;
  
  if (!access_token || !refresh_token) {
    return res.status(400).json({ success: false, error: 'Tokens missing' });
  }

  try {
    // Set session Supabase
    const { data, error } = await supabasePublic.auth.setSession({
      access_token,
      refresh_token
    });

    if (error) throw error;

    // Ambil data user dan profile
    const user = data.user;
    
    // Attempt to fetch profile
    let { data: profile } = await supabasePublic
      .from('profiles')
      .select('full_name, free_book_used')
      .eq('id', user.id)
      .single();

    // If profile doesn't exist, create it (happens on first OAuth login)
    if (!profile) {
      const { data: newProfile, error: insertError } = await supabaseAdmin
        .from('profiles')
        .insert([{
          id: user.id,
          full_name: user.user_metadata?.full_name || 'User',
          free_book_used: false
        }])
        .select()
        .single();
        
      if (!insertError) profile = newProfile;
    }

    req.session.user = {
      id: user.id,
      email: user.email,
      full_name: profile ? profile.full_name : user.user_metadata?.full_name,
      free_book_used: profile ? profile.free_book_used : false,
      access_token: access_token
    };

    res.json({ success: true, redirect: '/dashboard' });
  } catch (error) {
    console.error('Callback session error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// GET /logout
router.get('/logout', async (req, res) => {
  if (req.session.user && req.session.user.access_token) {
    // optional: set token to supabasePublic context to signOut properly, but it's okay without it
  }
  await supabasePublic.auth.signOut();
  req.session.destroy();
  res.redirect('/login');
});

module.exports = router;
