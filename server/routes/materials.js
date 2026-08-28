const express = require('express');
const pool = require('../db');
const authMiddleware = require('../middleware/authMiddleware');
const { getSupabaseClient, getStorageBucket } = require('../config/supabase');

const router = express.Router();

router.get('/file', authMiddleware, async (req, res) => {
  const storageKey = String(req.query.key || '');
  if (!storageKey) return res.status(400).json({ message: 'A material key is required.' });
  try {
    const material = await pool.query(
      "SELECT storage_key FROM study_materials WHERE storage_key = $1 AND status = 'active' LIMIT 1",
      [storageKey]
    );
    if (!material.rows[0]) return res.status(404).json({ message: 'Material not found.' });
    const { data, error } = await getSupabaseClient().storage.from(getStorageBucket()).createSignedUrl(storageKey, 10 * 60);
    if (error || !data?.signedUrl) {
      console.error(`Unable to create material URL: ${error?.message || 'no URL returned'}`);
      return res.status(502).json({ message: 'Unable to create a secure material link.' });
    }
    return res.json({ signedUrl: data.signedUrl, expiresIn: 600 });
  } catch (error) {
    console.error(`Unable to load material file: ${error.message}`);
    return res.status(500).json({ message: 'Unable to retrieve the material.' });
  }
});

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
