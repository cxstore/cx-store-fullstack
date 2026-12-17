const express = require('express');
const pool = require('../db/pool');
const router = express.Router();

router.post('/', async (req, res, next) => {
  try {
    const { name, contact, orderId, message } = req.body || {};
    if (!name || !contact || !message) return res.status(400).json({ error: 'Name, contact, and message are required.' });
    await pool.query(
      'INSERT INTO support_messages (name, contact, order_id, message) VALUES ($1, $2, $3, $4)',
      [String(name).trim(), String(contact).trim(), orderId ? String(orderId).trim() : null, String(message).trim()]
    );
    res.status(201).json({ ok: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
