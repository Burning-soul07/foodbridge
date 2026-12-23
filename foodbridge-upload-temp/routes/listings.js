const express = require('express');
const db = require('../db');
const auth = require('../middleware/auth');

const router = express.Router();

router.get('/stats', async (req, res) => {
  try {
    const [[meals]] = await db.query("SELECT COALESCE(SUM(servings), 0) AS total FROM listings WHERE status = 'completed'");
    const [[active]] = await db.query("SELECT COUNT(*) AS count FROM listings WHERE status = 'available'");
    const [[ngos]] = await db.query("SELECT COUNT(*) AS count FROM users WHERE role = 'ngo'");
    res.json({
      mealsRescued: Number(meals.total),
      activeListings: active.count,
      partnerNgos: ngos.count
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/', async (req, res) => {
  try {
    let query = `
      SELECT l.*, d.name AS donor_name, d.organization AS donor_org, d.phone AS donor_phone,
             n.name AS ngo_name, n.organization AS ngo_org
      FROM listings l
      JOIN users d ON l.donor_id = d.id
      LEFT JOIN users n ON l.claimed_by = n.id
    `;
    const params = [];
    if (req.query.status) {
      query += ' WHERE l.status = ?';
      params.push(req.query.status);
    }
    query += ' ORDER BY l.created_at DESC';

    const [rows] = await db.query(query, params);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/', auth, async (req, res) => {
  try {
    if (req.user.role !== 'donor') return res.status(403).json({ error: 'Only donors can post listings' });
    const { foodTitle, category, servings, pickupAddress, expiresAt } = req.body;
    const [result] = await db.query(
      'INSERT INTO listings (donor_id, food_title, category, servings, pickup_address, expires_at) VALUES (?, ?, ?, ?, ?, ?)',
      [req.user.id, foodTitle, category, servings, pickupAddress, expiresAt]
    );
    res.status(201).json({ id: result.insertId, foodTitle, category, servings, pickupAddress, expiresAt, status: 'available' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:id/claim', auth, async (req, res) => {
  try {
    if (req.user.role !== 'ngo') return res.status(403).json({ error: 'Only NGOs can claim listings' });
    const [result] = await db.query(
      "UPDATE listings SET status = 'claimed', claimed_by = ? WHERE id = ? AND status = 'available'",
      [req.user.id, req.params.id]
    );
    if (result.affectedRows === 0) return res.status(400).json({ error: 'Listing unavailable' });
    res.json({ message: 'Listing claimed' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.patch('/:id/complete', auth, async (req, res) => {
  try {
    const [result] = await db.query(
      "UPDATE listings SET status = 'completed' WHERE id = ?",
      [req.params.id]
    );
    if (result.affectedRows === 0) return res.status(404).json({ error: 'Listing not found' });
    res.json({ message: 'Listing completed' });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;