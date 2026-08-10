const express = require('express');
const pool = require('../db');
const authMiddleware = require('../middleware/authMiddleware');

const router = express.Router();

router.get('/:subjectSlug', authMiddleware, async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT m.id, m.topic, m.subtopic, m.title, m.description, m.material_type,
              m.difficulty, m.source_url, m.storage_key, m.mime_type, m.tags
       FROM study_materials m
       JOIN subjects s ON s.id = m.subject_id
       WHERE s.slug = $1 AND s.status = 'active' AND m.status = 'active'
       ORDER BY m.topic, m.subtopic, m.created_at DESC`,
      [req.params.subjectSlug]
    );
    return res.json({ materials: result.rows });
  } catch (error) {
    console.error(`Unable to load materials: ${error.message}`);
    return res.status(500).json({ message: 'Unable to load study materials.' });
  }
});

module.exports = router;
