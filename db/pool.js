const { Pool } = require('pg');

if (!process.env.DATABASE_URL) {
  console.warn('[CX STORE] Warning: DATABASE_URL is not set. Add your Neon PostgreSQL connection string in .env or Render Environment.');
}

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('localhost')
    ? { rejectUnauthorized: false }
    : false,
  max: 10,
  idleTimeoutMillis: 30000
});

module.exports = pool;
