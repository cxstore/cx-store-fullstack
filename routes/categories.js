const express = require('express');
const pool = require('../db/pool');
const router = express.Router();

router.get('/', async (_req, res, next) => {
  try {
    const { rows } = await pool.query(
      `SELECT c.id, c.name, c.short, c.icon, c.c1, c.c2, COUNT(p.id)::int AS count
       FROM categories c LEFT JOIN products p ON p.cat = c.id
       GROUP BY c.id ORDER BY c.created_at ASC`
    );
    res.json({ categories: rows });
  } catch (err) {
    next(err);
  }
});

module.exports = router;
