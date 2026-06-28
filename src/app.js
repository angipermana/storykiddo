require('dotenv').config();
const express = require('express');
const path = require('path');
const session = require('express-session');
const expressLayouts = require('express-ejs-layouts');
const fs = require('fs');
const { requireAuth } = require('./middleware/auth');
const authRoutes = require('./routes/auth');
const orderRoutes = require('./routes/orders');
const paymentRoutes = require('./routes/payments');
const webhookRoutes = require('./routes/webhooks');
const app = express();
const PORT = process.env.PORT || 3000;

// Setup Session Middleware
app.use(session({
  secret: process.env.SESSION_SECRET || 'ganti-dengan-random-string-panjang',
  resave: false,
  saveUninitialized: false,
}));

// Body Parser
app.use(express.urlencoded({ extended: true }));
app.use(express.json());

// Ensure upload directory exists
const uploadDir = path.join(__dirname, 'public/uploads/temp');
if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

// Static Files
app.use(express.static(path.join(__dirname, 'public')));

// View Engine
app.use(expressLayouts);
app.set('layout', 'layouts/main');
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');

// Middleware for locals
app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  next();
});

// Routes
// We mount authRoutes to / and /auth to handle both GET /login and POST /auth/login
app.use('/', authRoutes);
app.use('/auth', authRoutes);
app.use('/', orderRoutes);
app.use('/', paymentRoutes);
app.use('/webhooks', webhookRoutes);

// Protected Dashboard
app.get('/dashboard', requireAuth, (req, res) => {
  res.render('pages/dashboard', { user: req.user });
});

// Root redirect (Landing Page)
app.get('/', (req, res) => {
  if (req.session.user) {
    res.redirect('/dashboard');
  } else {
    res.render('pages/home');
  }
});

// Start Server
app.listen(PORT, () => {
  console.log(`Server is running on port ${PORT}`);
  console.log(`URL to test: http://localhost:${PORT}/login`);
});

const { startCronWorker } = require('./jobs/cronWorker');

(async () => {
  if (process.env.NODE_ENV === 'development') {
    const { startNgrok } = require('./utils/ngrok');
    await startNgrok();
  }
  startCronWorker();
})();

module.exports = app;
