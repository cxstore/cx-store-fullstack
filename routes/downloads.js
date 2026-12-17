const fs = require('fs');
const path = require('path');
const express = require('express');
const pool = require('../db/pool');
const { verifyDownloadToken } = require('../middleware/auth');
const router = express.Router();

router.get('/:orderId/:productId', async (req, res, next) => {
  try {
    const { orderId, productId } = req.params;
    if (!verifyDownloadToken(orderId, productId, req.query.token)) {
      return res.status(403).json({ error: 'Invalid or missing download token.' });
    }
    const { rows: oRows } = await pool.query('SELECT status, verified_at FROM orders WHERE order_id = $1', [orderId]);
    if (!oRows.length || oRows[0].status !== 'PAID' || !oRows[0].verified_at) {
      return res.status(403).json({ error: 'Download locked: server-side payment verification required.' });
    }
    const { rows: iRows } = await pool.query(
      'SELECT p.file_path, p.file_name, p.drive_download_url FROM order_items oi JOIN products p ON p.id = oi.product_id WHERE oi.order_id = $1 AND oi.product_id = $2',
      [orderId, productId]
    );
    if (!iRows.length) return res.status(404).json({ error: 'Purchased file not found.' });
    if (iRows[0].drive_download_url && /^https?:\/\//i.test(iRows[0].drive_download_url)) {
      return res.redirect(302, iRows[0].drive_download_url);
    }
    const absPath = path.resolve(iRows[0].file_path);
    if (!fs.existsSync(absPath)) return res.status(404).json({ error: 'Download file or Google Drive link not set by admin yet.' });
    return res.download(absPath, iRows[0].file_name);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
