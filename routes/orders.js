const crypto = require('crypto');
const express = require('express');
const pool = require('../db/pool');
const { createDownloadToken, readOptionalUser } = require('../middleware/auth');
const router = express.Router();

function makeOrderId() {
  const d = new Date();
  const ymd = `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return `CXS-${ymd}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

router.post('/', async (req, res, next) => {
  const client = await pool.connect();
  try {
    const user = readOptionalUser(req);
    const body = req.body || {};
    const customerName = String(user ? user.name : (body.customerName || '')).trim();
    const customerEmail = String(user ? user.email : (body.customerEmail || '')).trim().toLowerCase();
    const customerPhone = String(body.customerPhone || 'N/A').trim();
    const method = body.paymentMethod === 'CRYPTO' ? 'CRYPTO' : 'UPI';
    const items = body.items;
    if (!customerName || !customerEmail || !Array.isArray(items) || !items.length) {
      return res.status(400).json({ error: 'Please sign in with your account and select at least one template.' });
    }
    const resolved = [];
    let totalUsd = 0;
    let totalInr = 0;

    for (const item of items) {
      const qty = Math.max(1, Math.min(5, Number(item.qty || 1)));
      const { rows } = await client.query('SELECT id, title, price_usd, price_inr, file_name FROM products WHERE id = $1', [item.productId]);
      if (!rows.length) return res.status(400).json({ error: `Invalid product ID: ${item.productId}` });
      const prod = rows[0];
      totalUsd += Number(prod.price_usd) * qty;
      totalInr += Number(prod.price_inr) * qty;
      resolved.push({ prod, qty });
    }

    const orderId = makeOrderId();
    await client.query('BEGIN');
    await client.query(
      `INSERT INTO orders (order_id, user_id, customer_name, customer_email, customer_phone, payment_method, total_usd, total_inr, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'PENDING_PAYMENT')`,
      [orderId, user ? user.id : null, customerName.trim(), customerEmail.trim().toLowerCase(), customerPhone.trim(), method, Number(totalUsd.toFixed(2)), Math.round(totalInr)]
    );
    for (const r of resolved) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, title, unit_price_usd, unit_price_inr, qty, file_name)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [orderId, r.prod.id, r.prod.title, r.prod.price_usd, r.prod.price_inr, r.qty, r.prod.file_name]
      );
    }
    await client.query('COMMIT');

    res.status(201).json({ orderId, paymentMethod: method, totalUsd: Number(totalUsd.toFixed(2)), totalInr: Math.round(totalInr), status: 'PENDING_PAYMENT' });
  } catch (err) {
    await client.query('ROLLBACK').catch(() => {});
    next(err);
  } finally {
    client.release();
  }
});

router.get('/lookup', async (req, res, next) => {
  try {
    const q = String(req.query.q || '').trim().toLowerCase();
    if (!q) return res.json({ orders: [] });
    const { rows: orders } = await pool.query(
      `SELECT * FROM orders WHERE LOWER(order_id) = $1 OR LOWER(customer_email) = $1 OR LOWER(customer_phone) = $1
       ORDER BY created_at DESC LIMIT 25`,
      [q]
    );
    const enriched = [];
    for (const o of orders) {
      const { rows: items } = await pool.query(
        'SELECT product_id AS "productId", title, unit_price_usd AS "priceUsd", unit_price_inr AS "priceInr", qty, file_name AS "fileName" FROM order_items WHERE order_id = $1',
        [o.order_id]
      );
      enriched.push({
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
        createdAt: o.created_at,
        items: items.map((it) => ({
          ...it,
          downloadUrl: o.status === 'PAID' && o.verified_at
            ? `/api/downloads/${encodeURIComponent(o.order_id)}/${encodeURIComponent(it.productId)}?token=${createDownloadToken(o.order_id, it.productId)}`
            : null
        }))
      });
    }
    res.json({ orders: enriched });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
