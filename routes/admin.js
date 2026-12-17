const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../db/pool');
const { signAdminToken, requireAdmin } = require('../middleware/auth');
const { previewUpload, digitalFileUpload } = require('../middleware/upload');

const router = express.Router();

router.post('/login', (req, res) => {
  const { email, password } = req.body || {};
  const expectedEmail = (process.env.ADMIN_EMAIL || '').trim().toLowerCase();
  const expectedHash = process.env.ADMIN_PASSWORD_HASH || '';
  if (!expectedEmail || !expectedHash) {
    return res.status(503).json({ error: 'Set ADMIN_EMAIL and ADMIN_PASSWORD_HASH in Render Environment first.' });
  }
  if (String(email || '').trim().toLowerCase() !== expectedEmail || !bcrypt.compareSync(String(password || ''), expectedHash)) {
    return res.status(401).json({ error: 'Invalid admin credentials' });
  }
  const token = signAdminToken(expectedEmail);
  res.cookie('cx_admin_token', token, {
    httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 12 * 60 * 60 * 1000
  });
  res.json({ ok: true, email: expectedEmail });
});

router.get('/me', requireAdmin, (req, res) => {
  res.json({ authenticated: true, email: req.admin.email });
});

router.post('/logout', (_req, res) => {
  res.clearCookie('cx_admin_token', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production'
  });
  res.json({ ok: true });
});

router.get('/products', requireAdmin, async (_req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT id, title, cat, price_usd AS "priceUsd", price_inr AS "priceInr", was_usd AS "wasUsd", was_inr AS "wasInr",
        featured, is_new AS "isNew", rating, reviews, sales, format, compatibility, resolution,
        file_name AS "fileName", file_size AS "fileSize", preview_type AS "previewType", preview_url AS "previewUrl",
        demo_youtube_url AS "demoYoutubeUrl", drive_download_url AS "driveDownloadUrl", tags,
        description AS desc, updated, pop
       FROM products ORDER BY pop DESC, created_at DESC`
    );
    res.json({ products: rows });
  } catch (err) {
    next(err);
  }
});

router.put('/settings', requireAdmin, async (req, res, next) => {
  try {
    const updates = req.body || {};
    for (const [k, v] of Object.entries(updates)) {
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean') {
        await pool.query(
          'INSERT INTO site_settings (key, value) VALUES ($1, $2) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value',
          [k, String(v)]
        );
      }
    }
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.get('/stats', requireAdmin, async (_req, res, next) => {
  try {
    const [rev, paid, pend, prods, cats, users] = await Promise.all([
      pool.query("SELECT COALESCE(SUM(total_inr),0)::int AS inr, COALESCE(SUM(total_usd),0)::float AS usd FROM orders WHERE status = 'PAID'"),
      pool.query("SELECT COUNT(*)::int AS c FROM orders WHERE status = 'PAID'"),
      pool.query("SELECT COUNT(*)::int AS c FROM orders WHERE status != 'PAID'"),
      pool.query('SELECT COUNT(*)::int AS c FROM products'),
      pool.query('SELECT COUNT(*)::int AS c FROM categories'),
      pool.query('SELECT COUNT(*)::int AS c FROM users')
    ]);
    res.json({
      revInr: rev.rows[0].inr,
      revUsd: rev.rows[0].usd,
      paidOrders: paid.rows[0].c,
      pendingOrders: pend.rows[0].c,
      totalProducts: prods.rows[0].c,
      totalCategories: cats.rows[0].c,
      totalUsers: users.rows[0].c
    });
  } catch (err) {
    next(err);
  }
});

router.get('/orders', requireAdmin, async (_req, res, next) => {
  try {
    const { rows: orders } = await pool.query('SELECT * FROM orders ORDER BY created_at DESC LIMIT 200');
    const out = [];
    for (const o of orders) {
      const { rows: items } = await pool.query(
        'SELECT product_id AS "productId", title, unit_price_usd AS "priceUsd", unit_price_inr AS "priceInr", qty, file_name AS "fileName" FROM order_items WHERE order_id = $1',
        [o.order_id]
      );
      out.push({
        orderId: o.order_id,
        customerName: o.customer_name,
        customerEmail: o.customer_email,
        customerPhone: o.customer_phone,
        paymentMethod: o.payment_method,
        totalUsd: o.total_usd,
        totalInr: o.total_inr,
        status: o.status,
        transactionId: o.transaction_id || o.utr,
        verifiedAt: o.verified_at,
        createdAt: o.created_at ? new Date(o.created_at).toLocaleString('en-IN') : '',
        items
      });
    }
    res.json({ orders: out });
  } catch (err) {
    next(err);
  }
});

router.post('/orders/:orderId/verify-crypto', requireAdmin, async (req, res, next) => {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const { rows } = await client.query("SELECT * FROM orders WHERE order_id = $1 AND payment_method = 'CRYPTO' FOR UPDATE", [req.params.orderId]);
    if (!rows.length) return res.status(404).json({ error: 'Crypto order not found' });
    const order = rows[0];
    if (!order.transaction_id) return res.status(400).json({ error: 'No BSC transaction hash submitted for this order.' });
    if (order.status === 'PAID') { await client.query('COMMIT'); return res.json({ ok: true, status: 'PAID' }); }

    await client.query(
      `INSERT INTO payment_events (event_key, order_id, transaction_id, amount_usd, status, raw_payload)
       VALUES ($1, $2, $3, $4, 'PAID', $5) ON CONFLICT (event_key) DO NOTHING`,
      [`crypto:${order.order_id}:${order.transaction_id}`, order.order_id, order.transaction_id, order.total_usd, JSON.stringify({ verifiedBy: req.admin.email })]
    );
    await client.query("UPDATE orders SET status = 'PAID', verified_at = NOW() WHERE order_id = $1", [order.order_id]);
    const { rows: items } = await client.query('SELECT product_id, qty FROM order_items WHERE order_id = $1', [order.order_id]);
    for (const it of items) {
      await client.query('UPDATE products SET sales = sales + $1 WHERE id = $2', [it.qty, it.product_id]);
    }
    await client.query('COMMIT');
    res.json({ ok: true, status: 'PAID' });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

router.post('/products', requireAdmin, async (req, res, next) => {
  try {
    const b = req.body || {};
    if (!b.title || !b.cat || !b.priceUsd || !b.priceInr || !b.desc) {
      return res.status(400).json({ error: 'title, cat, priceUsd, priceInr, and desc are required' });
    }
    const id = 'cx-' + Date.now().toString(36);
    await pool.query(
      `INSERT INTO products (id, title, cat, price_usd, price_inr, was_usd, was_inr, featured, is_new, format, compatibility, resolution, file_name, file_path, file_size, preview_type, preview_url, demo_youtube_url, drive_download_url, tags, description)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)`,
      [
        id, b.title.trim(), b.cat, Number(b.priceUsd), Number(b.priceInr),
        b.wasUsd ? Number(b.wasUsd) : null, b.wasInr ? Number(b.wasInr) : null,
        Boolean(b.featured), Boolean(b.isNew),
        b.format || '.viz + Guide', b.compatibility || 'Avee Player v1.2+', b.resolution || '1080p / 4K 60fps',
        b.fileName || `${id}.zip`, b.filePath || `storage/files/${id}.zip`, b.fileSize || 'Digital ZIP',
        b.previewType || 'cover', b.previewUrl || '',
        b.demoYoutubeUrl || '', b.driveDownloadUrl || '', b.tags || '', b.desc.trim()
      ]
    );
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
});

router.put('/products/:id', requireAdmin, async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT * FROM products WHERE id = $1', [req.params.id]);
    if (!rows.length) return res.status(404).json({ error: 'Template not found' });
    const ex = rows[0];
    const b = req.body || {};
    await pool.query(
      `UPDATE products SET
        title=$1, cat=$2, price_usd=$3, price_inr=$4, was_usd=$5, was_inr=$6, featured=$7, is_new=$8,
        format=$9, compatibility=$10, resolution=$11, description=$12,
        file_name=$13, file_path=$14, file_size=$15, preview_type=$16, preview_url=$17,
        demo_youtube_url=$18, drive_download_url=$19, tags=$20
       WHERE id=$21`,
      [
        b.title ?? ex.title, b.cat ?? ex.cat,
        Number(b.priceUsd ?? ex.price_usd), Number(b.priceInr ?? ex.price_inr),
        b.wasUsd !== undefined ? (b.wasUsd ? Number(b.wasUsd) : null) : ex.was_usd,
        b.wasInr !== undefined ? (b.wasInr ? Number(b.wasInr) : null) : ex.was_inr,
        b.featured !== undefined ? Boolean(b.featured) : ex.featured,
        b.isNew !== undefined ? Boolean(b.isNew) : ex.is_new,
        b.format ?? ex.format, b.compatibility ?? ex.compatibility, b.resolution ?? ex.resolution,
        b.desc ?? ex.description, b.fileName ?? ex.file_name, b.filePath ?? ex.file_path,
        b.fileSize ?? ex.file_size, b.previewType ?? ex.preview_type, b.previewUrl ?? ex.preview_url,
        b.demoYoutubeUrl ?? ex.demo_youtube_url, b.driveDownloadUrl ?? ex.drive_download_url, b.tags ?? ex.tags,
        req.params.id
      ]
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/products/:id', requireAdmin, async (req, res, next) => {
  try {
    await pool.query('DELETE FROM products WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.post('/upload/preview', requireAdmin, previewUpload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No preview file uploaded' });
  const previewType = req.file.mimetype.startsWith('video/') ? 'video' : 'image';
  res.json({ previewType, previewUrl: `/uploads/previews/${req.file.filename}` });
});

router.post('/upload/digital', requireAdmin, digitalFileUpload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No digital file uploaded' });
  const mb = (req.file.size / (1024 * 1024)).toFixed(1) + ' MB';
  res.json({ fileName: req.file.originalname, filePath: `storage/files/${req.file.filename}`, fileSize: mb });
});

router.post('/categories', requireAdmin, async (req, res, next) => {
  try {
    const { name, short, icon, c1, c2 } = req.body || {};
    if (!name || !short) return res.status(400).json({ error: 'name and short are required' });
    const id = short.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-' + Date.now().toString(36).slice(-3);
    await pool.query('INSERT INTO categories (id, name, short, icon, c1, c2) VALUES ($1,$2,$3,$4,$5,$6)', [id, name.trim(), short.trim(), icon || 'layers', c1 || '#182A6B', c2 || '#2A44D8']);
    res.status(201).json({ id });
  } catch (err) {
    next(err);
  }
});

router.put('/categories/:id', requireAdmin, async (req, res, next) => {
  try {
    const { name, short, c1, c2 } = req.body || {};
    await pool.query(
      'UPDATE categories SET name = COALESCE($1, name), short = COALESCE($2, short), c1 = COALESCE($3, c1), c2 = COALESCE($4, c2) WHERE id = $5',
      [name || null, short || null, c1 || null, c2 || null, req.params.id]
    );
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

router.delete('/categories/:id', requireAdmin, async (req, res, next) => {
  try {
    const { rows } = await pool.query('SELECT COUNT(*)::int AS c FROM products WHERE cat = $1', [req.params.id]);
    if (rows[0].c > 0) return res.status(400).json({ error: 'Cannot delete a category that still has templates.' });
    await pool.query('DELETE FROM categories WHERE id = $1', [req.params.id]);
    res.json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
