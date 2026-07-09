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
const { supabaseAdmin } = require('./services/supabaseService');
const themesList = require('./utils/themes');
const storiesList = require('./utils/stories');

app.get('/dashboard', requireAuth, async (req, res) => {
  try {
    // Fetch user orders without foreign key join to avoid PGRST200
    const { data: orders, error: ordersError } = await supabaseAdmin
      .from('orders')
      .select('*')
      .eq('user_id', req.user.id)
      .order('created_at', { ascending: false });

    if (ordersError) throw ordersError;

    // Map themes to orders manually
    const enrichedOrders = (orders || []).map(order => {
      const matchedTheme = themesList.find(t => t.id === order.theme_id);
      return {
        ...order,
        themes: matchedTheme || null
      };
    });

    res.render('pages/dashboard', { user: req.user, orders: enrichedOrders, themes: themesList });
  } catch (err) {
    console.error('Error fetching dashboard data:', err);
    res.render('pages/dashboard', { user: req.user, orders: [], themes: themesList });
  }
});

// Katalog Cerita
app.get('/cerita', requireAuth, (req, res) => {
  const selectedCategory = req.query.kategori;
  const page = parseInt(req.query.page) || 1;
  const limit = 12; // 12 item per halaman agar pas dengan grid 4 kolom

  let filteredStories = storiesList;
  let categoryName = null;

  if (selectedCategory) {
    filteredStories = storiesList.filter(s => s.categoryId === selectedCategory);
    const theme = themesList.find(t => t.id === selectedCategory);
    if (theme) categoryName = theme.name;
  }

  const totalStories = filteredStories.length;
  const totalPages = Math.ceil(totalStories / limit);
  const startIndex = (page - 1) * limit;
  const endIndex = page * limit;
  const paginatedStories = filteredStories.slice(startIndex, endIndex);

  res.render('pages/stories', {
    user: req.user,
    stories: paginatedStories,
    themes: themesList,
    selectedCategory,
    categoryName,
    currentPage: page,
    totalPages,
    totalStories
  });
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
  startCronWorker(); // CRON JOB DIAKTIFKAN KEMBALI
})();

module.exports = app;
