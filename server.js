require('dotenv').config();
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const rateLimit = require('express-rate-limit');
const { initDatabase } = require('./db/init');

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.set('trust proxy', 1);
const cors = require('cors');
const cleanEnvOrigin = (val) => String(val || '')
  .trim()
  .replace(/^["']|["']$/g, '')
  .replace(/^FRONTEND_URL=/i, '')
  .replace(/^APP_BASE_URL=/i, '')
  .trim()
  .replace(/\/$/, '');

const allowedOrigins = [
  ...String(process.env.FRONTEND_URL || '').replace(/^["']|["']$/g, '').split(',').map(cleanEnvOrigin),
  cleanEnvOrigin(process.env.APP_BASE_URL)
].filter(Boolean);

app.use(cors({
  origin: (origin, cb) => {
    if (!origin) return cb(null, true);
    const clean = origin.replace(/\/$/, '');
    if (
      !allowedOrigins.length ||
      allowedOrigins.includes(clean) ||
      clean.endsWith('.vercel.app') ||
      clean.endsWith('.onrender.com') ||
      clean.includes('localhost') ||
      clean.includes('127.0.0.1')
    ) {
      return cb(null, true);
    }
    return cb(new Error('Blocked by CORS: add this domain to FRONTEND_URL on Render'));
  },
  credentials: true
}));
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cookieParser());
app.use(express.json({
  limit: '2mb',
  verify: (req, _res, buf) => { req.rawBody = buf; }
}));

app.use('/api/', rateLimit({ windowMs: 15 * 60 * 1000, max: 300, standardHeaders: true, legacyHeaders: false }));

app.get('/api/health', (_req, res) => res.json({
  status: 'ok',
  brand: 'CX STORE',
  database: 'Neon PostgreSQL',
  hosting: 'Unified Render Web Service (Storefront + Admin + API)',
  gateways: ['FamGateway v2.0 UPI (India)', 'USDT BEP-20 (Global)']
}));

app.use('/api/auth', require('./routes/auth'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/categories', require('./routes/categories'));
app.use('/api/products', require('./routes/products'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/payments', require('./routes/payments'));
app.use('/api/downloads', require('./routes/downloads'));
app.use('/api/support', require('./routes/support'));
app.use('/api/admin', require('./routes/admin'));

// Serve unified Storefront + Admin Panel (/admin) directly from Render
app.use(express.static(path.join(__dirname, 'public')));
app.get('/admin', (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.use((err, _req, res, _next) => {
  res.status(err.statusCode || 500).json({ error: err.message || 'Internal server error', code: err.code || 'INTERNAL_ERROR' });
});

initDatabase()
  .then(() => {
    app.listen(PORT, () => console.log(`CX STORE v4.0 (Neon DB + Render) running on http://localhost:${PORT}`));
  })
  .catch((err) => {
    console.error('[CX STORE] Failed to initialize Neon PostgreSQL:', err);
    process.exit(1);
  });
