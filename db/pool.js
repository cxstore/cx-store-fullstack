const { Pool } = require('pg');

if (!process.env.DATABASE_URL) {
  console.warn('[CX STORE] Warning: DATABASE_URL is not set. Add your Neon PostgreSQL connection string in .env or Render Environment.');
}

const dbUrl = String(process.env.DATABASE_URL || '').trim().replace(/^["']|["']$/g, '');
const pool = new Pool({
  connectionString: dbUrl,
  ssl: dbUrl && !dbUrl.includes('localhost')
    ? { rejectUnauthorized: false }
    : false,
  max: 10,
  idleTimeoutMillis: 30000
});

module.exports = pool;
