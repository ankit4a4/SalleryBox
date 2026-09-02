require('dotenv').config();

const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const cookieParser = require('cookie-parser');

const connectDB = require('./config/database');
const apiRoutes = require('./routes');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');

const app = express();
const PORT = process.env.PORT || 5000;

// --- Database ---
connectDB();

// --- Core middleware ---
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      // All frontend scripts are external files served from this same
      // origin (see public/js) — no inline/eval script anywhere, so
      // this stays tight with no 'unsafe-inline'/'unsafe-eval'.
      scriptSrc: ["'self'"],
      // A handful of pages use inline style="" attributes; nothing else needs it.
      styleSrc: ["'self'", "'unsafe-inline'"],
      // 'self'/data: for local icons + inline previews; res.cloudinary.com
      // for attendance selfie thumbnails (see utils/cloudinaryUpload.js —
      // selfies are stored on Cloudinary, not served from this server).
      imgSrc: ["'self'", 'data:', 'https://res.cloudinary.com'],
      connectSrc: ["'self'"],
      fontSrc: ["'self'"],
      objectSrc: ["'none'"],
      frameAncestors: ["'none'"],
      baseUri: ["'self'"],
      formAction: ["'self'"],
    },
  },
}));

// CORS_ORIGIN, if set, restricts which origins may read API responses
// (comma-separated list for multiple). The app itself is served
// same-origin (frontend + API on one Express server) and the session
// cookie is SameSite=Lax, so this is defense-in-depth rather than
// something normal usage depends on. Left unset (undefined) falls back
// to reflecting the request origin, matching prior behavior for
// environments that haven't configured it yet.
const corsOrigin = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
  : undefined;
app.use(cors(corsOrigin ? { origin: corsOrigin } : undefined));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());

// --- API routes ---
app.use('/api', apiRoutes);

// --- Frontend page routes (placeholders) ---
// Registered before express.static so exact paths like /login are served
// directly, instead of static triggering a redirect to /login/.

// Root of the site is the employee side of the app. /dashboard itself
// already bounces an unauthenticated visitor to /login client-side
// (see public/js/dashboardPage.js), so this single redirect is enough
// to make "/" behave like the employee entry point either way.
app.get('/', (req, res) => {
  res.redirect('/dashboard');
});

// "/admin" is the admin side's entry point, mirroring "/" above —
// /admin/dashboard bounces to /admin/login itself when not authenticated.
app.get('/admin', (req, res) => {
  res.redirect('/admin/dashboard');
});

app.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'login', 'index.html'));
});

app.get('/dashboard', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'dashboard', 'index.html'));
});

app.get('/admin/login', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin', 'login', 'index.html'));
});

app.get('/admin/dashboard', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'admin', 'dashboard', 'index.html'));
});

// Phase 6: printable/downloadable payslip page. Works for both the admin
// portal (?payrollId=) and the employee portal (?year=&month=) — see
// public/js/payslipPage.js for which API call it makes.
app.get('/payslip', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'payslip', 'index.html'));
});

// --- Static frontend (CSS, JS, images, and directory index fallback) ---
app.use(express.static(path.join(__dirname, 'public')));

// --- 404 + error handling (must be last) ---
app.use(notFoundHandler);
app.use(errorHandler);

app.listen(PORT, () => {
  console.log(`[Server] Running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
});

module.exports = app;
