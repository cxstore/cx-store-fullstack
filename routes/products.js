const express = require('express');
const pool = require('../db/pool');
const router = express.Router();

router.get('/', async (req, res, next) => {
  try {
    const { category, search, featured, isNew } = req.query;
    const clauses = [];
    const params = [];
    if (category && category !== 'all') { params.push(category); clauses.push(`cat = $${params.length}`); }
    if (featured === '1') clauses.push('featured = TRUE');
    if (isNew === '1') clauses.push('is_new = TRUE');
    if (search) {
      params.push(`%${String(search).toLowerCase()}%`);
      clauses.push(`(LOWER(title) LIKE $${params.length} OR LOWER(description) LIKE $${params.length})`);
    }
    const where = clauses.length ? `WHERE ${clauses.join(' AND ')}` : '';
    const { rows } = await pool.query(
      `SELECT id, title, cat, price_usd AS "priceUsd", price_inr AS "priceInr", was_usd AS "wasUsd", was_inr AS "wasInr",
        featured, is_new AS "isNew", rating, reviews, sales, format, compatibility, resolution,
        file_name AS "fileName", file_size AS "fileSize", preview_type AS "previewType", preview_url AS "previewUrl",
        demo_youtube_url AS "demoYoutubeUrl", tags,
        description AS desc, updated, pop
       FROM products ${where} ORDER BY pop DESC, created_at DESC`,
      params
    );
    res.json({ products: rows });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
