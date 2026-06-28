function requireAuth(req, res, next) {
  // Cek apakah req.session.user ada
  if (!req.session.user) {
    return res.redirect('/login');
  }
  // Kalau ada -> set req.user lalu next()
  req.user = req.session.user;
  next();
}

function redirectIfAuth(req, res, next) {
  // Kalau user sudah login -> redirect ke /dashboard
  if (req.session.user) {
    return res.redirect('/dashboard');
  }
  // Kalau belum -> next()
  next();
}

module.exports = {
  requireAuth,
  redirectIfAuth
};
