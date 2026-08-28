/* Uploads the checked-in OS DOCX files and creates their Neon metadata rows. */
require('dotenv').config();

const fs = require('fs/promises');
const path = require('path');
const pool = require('../db');
const { getSupabaseClient, getStorageBucket } = require('../config/supabase');
const { osMaterials } = require('../config/bundledMaterials');

const run = async () => {
  const subjectResult = await pool.query("SELECT id FROM subjects WHERE slug = 'os' LIMIT 1");
  if (!subjectResult.rows[0]) throw new Error('The OS subject does not exist. Start the backend once to initialize the database schema.');
  const subjectId = subjectResult.rows[0].id;
  const storage = getSupabaseClient().storage.from(getStorageBucket());

  for (const material of osMaterials) {
    const filePath = path.join(__dirname, '..', 'data', material.fileName);
    const buffer = await fs.readFile(filePath);
    const { error: uploadError } = await storage.upload(material.storageKey, buffer, {
      contentType: material.mimeType,
      upsert: true
    });
    if (uploadError) throw new Error(`${material.fileName}: ${uploadError.message}`);

    const existing = await pool.query('SELECT id FROM study_materials WHERE storage_key = $1 LIMIT 1', [material.storageKey]);
    if (existing.rows[0]) {
      console.log(`${material.fileName}: already registered.`);
      continue;
    }
    await pool.query(
      `INSERT INTO study_materials
       (subject_id, topic, subtopic, title, description, material_type, tags, difficulty, visibility, storage_key, mime_type, status, job_status, embedding_status)
       VALUES ($1, $2, $3, $4, '', $5, '[]'::jsonb, $6, 'public', $7, $8, 'active', 'completed', 'completed')`,
      [subjectId, material.topic, material.subtopic, material.title, material.materialType, material.difficulty, material.storageKey, material.mimeType]
    );
    console.log(`${material.fileName}: uploaded and registered.`);
  }
};

run()
  .catch((error) => { console.error(`Material migration failed: ${error.message}`); process.exitCode = 1; })
  .finally(() => pool.end());
