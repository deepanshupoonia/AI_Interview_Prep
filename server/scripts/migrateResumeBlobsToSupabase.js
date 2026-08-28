/*
 * Migrates legacy resume BYTEA values to private Supabase Storage.
 * It never touches local files. By default it retains file_data as a rollback
 * copy; use --clear-legacy-data only after verifying every migrated object.
 */
require('dotenv').config();

const path = require('path');
const pool = require('../db');
const { getSupabaseClient, getStorageBucket } = require('../config/supabase');

const clearLegacyData = process.argv.includes('--clear-legacy-data');

const extensionFor = (fileName, mimeType) => {
  const extension = path.extname(fileName || '').toLowerCase();
  if (extension === '.pdf' || extension === '.docx') return extension;
  return mimeType === 'application/pdf' ? '.pdf' : '.docx';
};

const run = async () => {
  const legacyFilter = clearLegacyData
    ? 'storage_path IS NOT NULL AND file_data IS NOT NULL'
    : 'storage_path IS NULL AND file_data IS NOT NULL';
  const rows = (await pool.query(
    `SELECT id, user_id, file_name, mime_type, file_data
     FROM resumes WHERE ${legacyFilter}`
  )).rows;
  const storage = getSupabaseClient().storage.from(getStorageBucket());
  console.log(`Found ${rows.length} legacy resume record(s) to migrate.`);

  for (const resume of rows) {
    const storagePath = `resumes/${resume.user_id}/legacy-${resume.id}${extensionFor(resume.file_name, resume.mime_type)}`;
    const { error: uploadError } = await storage.upload(storagePath, resume.file_data, {
      contentType: resume.mime_type || 'application/octet-stream',
      upsert: true
    });
    if (uploadError) {
      console.error(`Resume ${resume.id}: upload failed: ${uploadError.message}`);
      continue;
    }

    const query = clearLegacyData
      ? `UPDATE resumes SET storage_path = $1, file_size = $2, file_data = NULL, updated_at = NOW() WHERE id = $3 AND storage_path = $1 AND file_data IS NOT NULL`
      : `UPDATE resumes SET storage_path = $1, file_size = $2, updated_at = NOW() WHERE id = $3 AND storage_path IS NULL`;
    const result = await pool.query(query, [storagePath, resume.file_data.length, resume.id]);
    if (result.rowCount !== 1) console.error(`Resume ${resume.id}: database record changed while migrating; retained the uploaded object at ${storagePath}.`);
    else console.log(`Resume ${resume.id}: migrated to ${storagePath}${clearLegacyData ? ' and legacy bytes cleared.' : '.'}`);
  }
};

run()
  .catch((error) => { console.error(`Migration failed: ${error.message}`); process.exitCode = 1; })
  .finally(() => pool.end());
