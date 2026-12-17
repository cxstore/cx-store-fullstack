-- CX STORE v4.0 — Neon PostgreSQL Schema

CREATE TABLE IF NOT EXISTS site_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  short TEXT NOT NULL,
  icon TEXT NOT NULL DEFAULT 'layers',
  c1 TEXT NOT NULL DEFAULT '#182A6B',
  c2 TEXT NOT NULL DEFAULT '#3450D6',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  cat TEXT NOT NULL REFERENCES categories(id) ON DELETE RESTRICT,
  price_usd DOUBLE PRECISION NOT NULL CHECK (price_usd > 0),
  price_inr INTEGER NOT NULL CHECK (price_inr > 0),
  was_usd DOUBLE PRECISION,
  was_inr INTEGER,
  featured BOOLEAN NOT NULL DEFAULT FALSE,
  is_new BOOLEAN NOT NULL DEFAULT FALSE,
  rating DOUBLE PRECISION NOT NULL DEFAULT 4.9,
  reviews INTEGER NOT NULL DEFAULT 0,
  sales INTEGER NOT NULL DEFAULT 0,
  format TEXT NOT NULL DEFAULT '.viz + Guide',
  compatibility TEXT NOT NULL DEFAULT 'Avee Player v1.2+',
  resolution TEXT NOT NULL DEFAULT '1080p / 4K 60fps',
  file_name TEXT NOT NULL,
  file_path TEXT NOT NULL,
  file_size TEXT NOT NULL DEFAULT 'Digital ZIP',
  preview_type TEXT NOT NULL DEFAULT 'cover',
  preview_url TEXT NOT NULL DEFAULT '',
  demo_youtube_url TEXT NOT NULL DEFAULT '',
  drive_download_url TEXT NOT NULL DEFAULT '',
  tags TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL,
  updated TEXT NOT NULL DEFAULT 'Dec 2026',
  pop INTEGER NOT NULL DEFAULT 80,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orders (
  order_id TEXT PRIMARY KEY,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  payment_method TEXT NOT NULL DEFAULT 'UPI' CHECK (payment_method IN ('UPI', 'CRYPTO')),
  total_usd DOUBLE PRECISION NOT NULL CHECK (total_usd > 0),
  total_inr INTEGER NOT NULL CHECK (total_inr > 0),
  status TEXT NOT NULL DEFAULT 'PENDING_PAYMENT' CHECK (status IN ('PENDING_PAYMENT', 'PENDING_CRYPTO_VERIFICATION', 'PAID', 'FAILED', 'EXPIRED')),
  famgateway_order_id TEXT UNIQUE,
  famgateway_qr_url TEXT,
  famgateway_checkout_url TEXT,
  famgateway_upi_intent TEXT,
  transaction_id TEXT UNIQUE,
  utr TEXT,
  sender_name TEXT,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_items (
  id SERIAL PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
  product_id TEXT NOT NULL REFERENCES products(id) ON DELETE RESTRICT,
  title TEXT NOT NULL,
  unit_price_usd DOUBLE PRECISION NOT NULL,
  unit_price_inr INTEGER NOT NULL,
  qty INTEGER NOT NULL DEFAULT 1,
  file_name TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS payment_events (
  id SERIAL PRIMARY KEY,
  event_key TEXT NOT NULL UNIQUE,
  order_id TEXT NOT NULL REFERENCES orders(order_id) ON DELETE CASCADE,
  transaction_id TEXT,
  amount_inr DOUBLE PRECISION,
  amount_usd DOUBLE PRECISION,
  status TEXT NOT NULL,
  raw_payload JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS support_messages (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  order_id TEXT,
  message TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
