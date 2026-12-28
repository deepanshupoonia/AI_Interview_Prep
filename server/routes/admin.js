const express = require('express');
const crypto = require('crypto');
const path = require('path');
const pool = require('../db');
const authMiddleware = require('../middleware/authMiddleware');
const { getSupabaseClient, getStorageBucket } = require('../config/supabase');
const { ingestStudyMaterial } = require('../services/documentIngestionService');

const router = express.Router();

const PROMPT_TYPES = ['system', 'interview', 'follow-up', 'evaluation', 'support'];
const MATERIAL_TYPES = ['pdf', 'docx', 'ppt', 'image', 'video-link', 'website-link', 'markdown', 'text'];
const VISIBILITIES = ['public', 'internal', 'private'];
const JOB_STATUSES = ['pending', 'processing', 'completed', 'failed'];
const SUBJECT_STATUSES = ['active', 'inactive'];
const DSA_COMPANY_TABLES = {
  Google: 'google_questions', Arista: 'arista_questions', Amazon: 'amazon_questions',
  Flipkart: 'flipkart_questions', Apple: 'apple_questions', Meesho: 'meesho_questions',
  Intel: 'intel_questions', Nvidia: 'nvidia_questions', Salesforce: 'salesforce_questions'
};

const parseJson = (value, fallback) => {
  if (value === null || value === undefined || value === '') {
    return fallback;
  }

  if (typeof value === 'object') {
    return value;
  }

  try {
    return JSON.parse(value);
  } catch {
    return fallback;
  }
};

const parseTags = (value) => {
  const parsed = parseJson(value, []);
  if (Array.isArray(parsed)) {
    return parsed.filter(Boolean).map((tag) => String(tag).trim()).filter(Boolean);
  }

  if (typeof parsed === 'string') {
    return parsed.split(',').map((tag) => tag.trim()).filter(Boolean);
  }

  return [];
};

const slugify = (value) => String(value || '')
  .trim()
  .toLowerCase()
  .replace(/[^a-z0-9]+/g, '-')
  .replace(/^-+|-+$/g, '');

const toInteger = (value, fallback = 0) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const MAX_PDF_BYTES = 7 * 1024 * 1024;

const withAdminAccess = [authMiddleware, async (req, res, next) => {
  try {
    const userResult = await pool.query('SELECT id, role, status FROM users WHERE id = $1', [req.user.id]);

    if (userResult.rows.length === 0) {
      return res.status(401).json({ message: 'User not found.' });
    }

    const user = userResult.rows[0];
    if (user.status !== 'active') {
      return res.status(403).json({ message: 'Account is inactive.' });
    }

    if (user.role !== 'admin') {
      return res.status(403).json({ message: 'Admin access required.' });
    }

    return next();
  } catch (error) {
    console.error(error.message);
    return res.status(500).json({ message: 'Unable to verify admin access.' });
  }
}];

router.use(...withAdminAccess);

// PDFs are stored privately in Supabase; access is granted through signed URLs.
router.post('/materials/upload', async (req, res) => {
  const { fileName, dataBase64 } = req.body || {};
  const safeName = path.basename(String(fileName || ''));

  if (!safeName.toLowerCase().endsWith('.pdf') || !dataBase64) {
    return res.status(400).json({ message: 'Please choose a PDF file.' });
  }

  const base64 = String(dataBase64).replace(/^data:application\/pdf;base64,/, '');
  let fileBuffer;
  try {
    fileBuffer = Buffer.from(base64, 'base64');
  } catch {
    return res.status(400).json({ message: 'The PDF upload could not be read.' });
  }

  if (!fileBuffer.length || fileBuffer.length > MAX_PDF_BYTES || fileBuffer.subarray(0, 4).toString() !== '%PDF') {
    return res.status(400).json({ message: 'Upload a valid PDF smaller than 7 MB.' });
  }

  const storageKey = `materials/admin/${crypto.randomUUID()}-${safeName.replace(/[^a-zA-Z0-9._-]/g, '-')}`;
  try {
    const { error } = await getSupabaseClient().storage.from(getStorageBucket()).upload(storageKey, fileBuffer, {
      contentType: 'application/pdf', upsert: false
    });
    if (error) throw error;
    return res.status(201).json({
      sourceUrl: '',
      storageKey,
      mimeType: 'application/pdf',
      fileName: safeName
    });
  } catch (error) {
    console.error(error.message);
    return res.status(500).json({ message: 'Unable to save the PDF.' });
  }
});

const normaliseAppearances = (appearances) => (Array.isArray(appearances) ? appearances : [])
  .filter((appearance) => DSA_COMPANY_TABLES[appearance.company])
  .map((appearance, index) => ({
    company: appearance.company,
    frequency: Number(appearance.frequency) || 0,
    priorityOrder: Math.max(1, toInteger(appearance.priorityOrder, index + 1))
  }));

router.get('/dsa/questions', async (req, res) => {
  try {
    const queries = Object.entries(DSA_COMPANY_TABLES).map(([company, table]) => `
      SELECT '${company}' AS company, q.leetcode_id, q.title, q.acceptance, q.difficulty,
             q.problem_url, cq.frequency, cq.priority_order
      FROM ${table} cq JOIN leetcode_questions q ON q.id = cq.question_id
    `).join(' UNION ALL ');
    const result = await pool.query(`${queries} ORDER BY company, priority_order`);
    res.json({ questions: result.rows });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Unable to load DSA questions.' });
  }
});

const saveDsaQuestion = async (req, res, isUpdate = false) => {
  const { leetcodeId, title, difficulty, acceptance = '', problemUrl, appearances } = req.body || {};
  const questionId = toInteger(leetcodeId);
  const selectedAppearances = normaliseAppearances(appearances);
  if (!questionId || !title || !difficulty || !problemUrl || !selectedAppearances.length) {
    return res.status(400).json({ message: 'LeetCode ID, title, difficulty, link, and at least one company are required.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const question = await client.query(`
      INSERT INTO leetcode_questions (leetcode_id, title, acceptance, difficulty, problem_url)
      VALUES ($1, $2, $3, $4, $5)
      ON CONFLICT (leetcode_id) DO UPDATE SET title = EXCLUDED.title, acceptance = EXCLUDED.acceptance,
        difficulty = EXCLUDED.difficulty, problem_url = EXCLUDED.problem_url
      RETURNING id, leetcode_id
    `, [questionId, title.trim(), acceptance, difficulty, problemUrl.trim()]);

    if (isUpdate) {
      await Promise.all(Object.values(DSA_COMPANY_TABLES).map((table) => client.query(`DELETE FROM ${table} WHERE question_id = $1`, [question.rows[0].id])));
    }
    for (const appearance of selectedAppearances) {
      const table = DSA_COMPANY_TABLES[appearance.company];
      await client.query(`
        INSERT INTO ${table} (question_id, priority_order, frequency) VALUES ($1, $2, $3)
        ON CONFLICT (question_id) DO UPDATE SET priority_order = EXCLUDED.priority_order, frequency = EXCLUDED.frequency
      `, [question.rows[0].id, appearance.priorityOrder, appearance.frequency]);
    }
    await client.query('COMMIT');
    res.status(isUpdate ? 200 : 201).json({ question: question.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error(error.message);
    res.status(500).json({ message: 'Unable to save the DSA question.' });
  } finally {
    client.release();
  }
};

router.post('/dsa/questions', (req, res) => saveDsaQuestion(req, res));
router.put('/dsa/questions/:leetcodeId', (req, res) => {
  req.body.leetcodeId = req.params.leetcodeId;
  return saveDsaQuestion(req, res, true);
});
router.delete('/dsa/questions/:leetcodeId', async (req, res) => {
  const leetcodeId = toInteger(req.params.leetcodeId);
  try {
    const result = await pool.query('DELETE FROM leetcode_questions WHERE leetcode_id = $1 RETURNING id', [leetcodeId]);
    if (!result.rows.length) return res.status(404).json({ message: 'DSA question not found.' });
    return res.json({ message: 'DSA question deleted.' });
  } catch (error) {
    console.error(error.message);
    return res.status(500).json({ message: 'Unable to delete the DSA question.' });
  }
});

router.get('/summary', async (req, res) => {
  try {
    const [usersCount, interviewsCount, subjectsCount, materialsCount, jobsCount, recentUploads, jobStatusCounts] = await Promise.all([
      pool.query('SELECT COUNT(*)::int AS total_users FROM users'),
      pool.query('SELECT COUNT(*)::int AS total_interviews FROM interviews'),
      pool.query("SELECT COUNT(*)::int AS active_subjects FROM subjects WHERE status = 'active'"),
      pool.query("SELECT COUNT(*)::int AS uploaded_materials FROM study_materials WHERE status <> 'deleted'"),
      pool.query('SELECT status, COUNT(*)::int AS total FROM admin_jobs GROUP BY status'),
      pool.query(`
        SELECT m.id, m.title, m.material_type, m.job_status, m.created_at, s.name AS subject_name
        FROM study_materials m
        JOIN subjects s ON s.id = m.subject_id
        ORDER BY m.created_at DESC
        LIMIT 5
      `),
      pool.query(`
        SELECT status, COUNT(*)::int AS total
        FROM admin_jobs
        GROUP BY status
      `)
    ]);

    res.json({
      totals: {
        users: usersCount.rows[0].total_users,
        interviews: interviewsCount.rows[0].total_interviews,
        activeSubjects: subjectsCount.rows[0].active_subjects,
        materials: materialsCount.rows[0].uploaded_materials,
        jobs: jobsCount.rows.reduce((sum, row) => sum + row.total, 0)
      },
      recentUploads: recentUploads.rows,
      jobStatusCounts: jobStatusCounts.rows.reduce((accumulator, row) => {
        accumulator[row.status] = row.total;
        return accumulator;
      }, { pending: 0, processing: 0, completed: 0, failed: 0 })
    });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Unable to load admin summary.' });
  }
});

router.get('/subjects', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT
        s.*,
        COALESCE(settings.max_questions, 0) AS max_questions,
        COALESCE(settings.time_limit_minutes, 0) AS time_limit_minutes,
        COALESCE(settings.ai_model, 'gpt-5.4-mini') AS ai_model,
        COALESCE(settings.temperature, 0.70) AS temperature,
        COALESCE(settings.difficulty_distribution, '{}'::jsonb) AS difficulty_distribution,
        COALESCE(settings.retrieval_settings, '{}'::jsonb) AS retrieval_settings,
        COALESCE(prompt_counts.total_prompts, 0) AS total_prompts,
        COALESCE(material_counts.total_materials, 0) AS total_materials,
        COALESCE(question_counts.total_questions, 0) AS total_questions
      FROM subjects s
      LEFT JOIN subject_settings settings ON settings.subject_id = s.id
      LEFT JOIN (
        SELECT subject_id, COUNT(*)::int AS total_prompts
        FROM subject_prompt_versions
        GROUP BY subject_id
      ) prompt_counts ON prompt_counts.subject_id = s.id
      LEFT JOIN (
        SELECT subject_id, COUNT(*)::int AS total_materials
        FROM study_materials
        WHERE status <> 'deleted'
        GROUP BY subject_id
      ) material_counts ON material_counts.subject_id = s.id
      LEFT JOIN (
        SELECT subject_id, COUNT(*)::int AS total_questions
        FROM question_bank
        WHERE status <> 'deleted'
        GROUP BY subject_id
      ) question_counts ON question_counts.subject_id = s.id
      ORDER BY s.display_order ASC, s.name ASC
    `);

    res.json({ subjects: result.rows });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Unable to load subjects.' });
  }
});

router.post('/subjects', async (req, res) => {
  const {
    name,
    slug,
    description = '',
    icon = '',
    displayOrder = 0,
    difficulties = ['Beginner', 'Intermediate', 'Advanced'],
    status = 'active'
  } = req.body;

  if (!name) {
    return res.status(400).json({ message: 'Subject name is required.' });
  }

  if (!SUBJECT_STATUSES.includes(status)) {
    return res.status(400).json({ message: 'Invalid subject status.' });
  }

  const nextSlug = slugify(slug || name);

  try {
    const result = await pool.query(
      `
        INSERT INTO subjects (slug, name, description, icon, display_order, difficulties, status)
        VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7)
        RETURNING *
      `,
      [nextSlug, name, description, icon, toInteger(displayOrder), JSON.stringify(parseJson(difficulties, [])), status]
    );

    await pool.query(
      `
        INSERT INTO subject_settings (subject_id)
        VALUES ($1)
        ON CONFLICT (subject_id) DO NOTHING
      `,
      [result.rows[0].id]
    );

    res.status(201).json({ subject: result.rows[0] });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Unable to create subject.' });
  }
});

router.put('/subjects/:id', async (req, res) => {
  const subjectId = toInteger(req.params.id);
  const {
    name,
    slug,
    description = '',
    icon = '',
    displayOrder = 0,
    difficulties = ['Beginner', 'Intermediate', 'Advanced'],
    status = 'active'
  } = req.body;

  if (!name) {
    return res.status(400).json({ message: 'Subject name is required.' });
  }

  if (!SUBJECT_STATUSES.includes(status)) {
    return res.status(400).json({ message: 'Invalid subject status.' });
  }

  try {
    const result = await pool.query(
      `
        UPDATE subjects
        SET slug = $1, name = $2, description = $3, icon = $4, display_order = $5, difficulties = $6::jsonb, status = $7, updated_at = NOW()
        WHERE id = $8
        RETURNING *
      `,
      [slugify(slug || name), name, description, icon, toInteger(displayOrder), JSON.stringify(parseJson(difficulties, [])), status, subjectId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Subject not found.' });
    }

    res.json({ subject: result.rows[0] });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Unable to update subject.' });
  }
});

router.delete('/subjects/:id', async (req, res) => {
  const subjectId = toInteger(req.params.id);

  try {
    const result = await pool.query(
      `
        UPDATE subjects
        SET status = 'inactive', updated_at = NOW()
        WHERE id = $1
        RETURNING *
      `,
      [subjectId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Subject not found.' });
    }

    res.json({ subject: result.rows[0] });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Unable to delete subject.' });
  }
});

router.get('/prompts', async (req, res) => {
  const subjectId = req.query.subjectId ? toInteger(req.query.subjectId) : null;
  const promptType = req.query.promptType || null;

  try {
    const filters = [];
    const values = [];

    if (subjectId) {
      values.push(subjectId);
      filters.push(`subject_id = $${values.length}`);
    }

    if (promptType) {
      values.push(promptType);
      filters.push(`prompt_type = $${values.length}`);
    }

    const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const result = await pool.query(`
      SELECT p.*, s.name AS subject_name, s.slug AS subject_slug
      FROM subject_prompt_versions p
      JOIN subjects s ON s.id = p.subject_id
      ${whereClause}
      ORDER BY p.subject_id ASC, p.prompt_type ASC, p.version_number DESC
    `, values);

    res.json({ prompts: result.rows });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Unable to load prompts.' });
  }
});

router.post('/prompts', async (req, res) => {
  const { subjectId, promptType, content } = req.body;
  const nextSubjectId = toInteger(subjectId);

  if (!nextSubjectId || !PROMPT_TYPES.includes(promptType)) {
    return res.status(400).json({ message: 'Subject and prompt type are required.' });
  }

  if (!content || !content.trim()) {
    return res.status(400).json({ message: 'Prompt content is required.' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const versionResult = await client.query(
      `
        SELECT COALESCE(MAX(version_number), 0) + 1 AS next_version
        FROM subject_prompt_versions
        WHERE subject_id = $1 AND prompt_type = $2
      `,
      [nextSubjectId, promptType]
    );

    await client.query(
      `
        UPDATE subject_prompt_versions
        SET is_active = FALSE, updated_at = NOW()
        WHERE subject_id = $1 AND prompt_type = $2
      `,
      [nextSubjectId, promptType]
    );

    const result = await client.query(
      `
        INSERT INTO subject_prompt_versions (subject_id, prompt_type, version_number, content, is_active, created_by)
        VALUES ($1, $2, $3, $4, TRUE, $5)
        RETURNING *
      `,
      [nextSubjectId, promptType, versionResult.rows[0].next_version, content.trim(), req.user.id]
    );

    await client.query('COMMIT');
    res.status(201).json({ prompt: result.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error(error.message);
    res.status(500).json({ message: 'Unable to save prompt version.' });
  } finally {
    client.release();
  }
});

router.post('/prompts/:id/rollback', async (req, res) => {
  const promptId = toInteger(req.params.id);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const promptResult = await client.query(
      'SELECT id, subject_id, prompt_type FROM subject_prompt_versions WHERE id = $1',
      [promptId]
    );

    if (promptResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ message: 'Prompt version not found.' });
    }

    const prompt = promptResult.rows[0];

    await client.query(
      `
        UPDATE subject_prompt_versions
        SET is_active = FALSE, updated_at = NOW()
        WHERE subject_id = $1 AND prompt_type = $2
      `,
      [prompt.subject_id, prompt.prompt_type]
    );

    const result = await client.query(
      `
        UPDATE subject_prompt_versions
        SET is_active = TRUE, updated_at = NOW()
        WHERE id = $1
        RETURNING *
      `,
      [promptId]
    );

    await client.query('COMMIT');
    res.json({ prompt: result.rows[0] });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error(error.message);
    res.status(500).json({ message: 'Unable to rollback prompt version.' });
  } finally {
    client.release();
  }
});

router.get('/materials', async (req, res) => {
  const subjectId = req.query.subjectId ? toInteger(req.query.subjectId) : null;

  try {
    const values = [];
    const filters = ["m.status <> 'deleted'"];

    if (subjectId) {
      values.push(subjectId);
      filters.push(`m.subject_id = $${values.length}`);
    }

    const result = await pool.query(`
      SELECT m.*, s.name AS subject_name, s.slug AS subject_slug
      FROM study_materials m
      JOIN subjects s ON s.id = m.subject_id
      WHERE ${filters.join(' AND ')}
      ORDER BY m.created_at DESC
    `, values);

    res.json({ materials: result.rows });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Unable to load study materials.' });
  }
});

router.post('/materials', async (req, res) => {
  const {
    subjectId,
    topic = 'General',
    subtopic = 'General',
    title,
    description = '',
    materialType,
    tags = [],
    difficulty = 'Intermediate',
    visibility = 'private',
    storageKey = '',
    sourceUrl = '',
    mimeType = ''
  } = req.body;

  if (!subjectId || !title || !materialType) {
    return res.status(400).json({ message: 'Subject, title, and material type are required.' });
  }

  if (!MATERIAL_TYPES.includes(materialType)) {
    return res.status(400).json({ message: 'Unsupported material type.' });
  }

  if (!VISIBILITIES.includes(visibility)) {
    return res.status(400).json({ message: 'Invalid visibility.' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const materialResult = await client.query(
      `
        INSERT INTO study_materials (
          subject_id, topic, subtopic, title, description, material_type, tags, difficulty, visibility, storage_key, source_url, mime_type, status, job_status, embedding_status
        ) VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8, $9, $10, $11, $12, 'active', 'pending', 'pending')
        RETURNING *
      `,
      [
        toInteger(subjectId),
        String(topic || 'General').trim(),
        String(subtopic || 'General').trim(),
        title,
        description,
        materialType,
        JSON.stringify(parseTags(tags)),
        difficulty,
        visibility,
        storageKey,
        sourceUrl,
        mimeType
      ]
    );

    const jobResult = await client.query(
      `
        INSERT INTO admin_jobs (job_type, status, related_entity_type, related_entity_id, payload)
        VALUES ('material-processing', 'pending', 'study_material', $1, $2::jsonb)
        RETURNING *
      `,
      [
        materialResult.rows[0].id,
        JSON.stringify({ subjectId: toInteger(subjectId), storageKey, sourceUrl, mimeType, materialType })
      ]
    );

    await client.query('COMMIT');
    const material = materialResult.rows[0];

    let ingestion = null;
    if (storageKey) {
      try {
        ingestion = await ingestStudyMaterial(material.id);
      } catch (ingestionError) {
        console.error(`Material ingestion failed for ${material.id}: ${ingestionError.message}`);
      }
    }

    res.status(201).json({ material: material, job: jobResult.rows[0], ingestion });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error(error.message);
    res.status(500).json({ message: 'Unable to create material.' });
  } finally {
    client.release();
  }
});

router.put('/materials/:id', async (req, res) => {
  const materialId = toInteger(req.params.id);
  const {
    subjectId,
    topic = 'General',
    subtopic = 'General',
    title,
    description = '',
    materialType,
    tags = [],
    difficulty = 'Intermediate',
    visibility = 'private',
    storageKey = '',
    sourceUrl = '',
    mimeType = '',
    status = 'active',
    jobStatus = 'pending',
    embeddingStatus = 'pending'
  } = req.body;

  if (!title || !materialType) {
    return res.status(400).json({ message: 'Title and material type are required.' });
  }

  if (!MATERIAL_TYPES.includes(materialType)) {
    return res.status(400).json({ message: 'Unsupported material type.' });
  }

  if (!VISIBILITIES.includes(visibility)) {
    return res.status(400).json({ message: 'Invalid visibility.' });
  }

  try {
    const result = await pool.query(
      `
        UPDATE study_materials
        SET subject_id = COALESCE($1, subject_id),
            topic = $2,
            subtopic = $3,
            title = $4,
            description = $5,
            material_type = $6,
            tags = $7::jsonb,
            difficulty = $8,
            visibility = $9,
            storage_key = $10,
            source_url = $11,
            mime_type = $12,
            status = $13,
            job_status = $14,
            embedding_status = $15,
            updated_at = NOW()
        WHERE id = $16
        RETURNING *
      `,
      [
        subjectId ? toInteger(subjectId) : null,
        String(topic || 'General').trim(),
        String(subtopic || 'General').trim(),
        title,
        description,
        materialType,
        JSON.stringify(parseTags(tags)),
        difficulty,
        visibility,
        storageKey,
        sourceUrl,
        mimeType,
        status,
        jobStatus,
        embeddingStatus,
        materialId
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Material not found.' });
    }

    res.json({ material: result.rows[0] });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Unable to update material.' });
  }
});

router.delete('/materials/:id', async (req, res) => {
  const materialId = toInteger(req.params.id);

  try {
    const result = await pool.query(
      `
        UPDATE study_materials
        SET status = 'deleted',
            ingestion_status = 'deleted',
            ingestion_error = NULL,
            updated_at = NOW()
        WHERE id = $1
        RETURNING *
      `,
      [materialId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Material not found.' });
    }

    if (result.rows[0].storage_key) {
      const { error } = await getSupabaseClient()
        .storage
        .from(getStorageBucket())
        .remove([result.rows[0].storage_key]);
      if (error) console.error(`Unable to remove deleted material storage object: ${error.message}`);
    }

    res.json({ material: result.rows[0] });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Unable to delete material.' });
  }
});

router.post('/materials/:id/ingest', async (req, res) => {
  const materialId = toInteger(req.params.id);
  try {
    const ingestion = await ingestStudyMaterial(materialId);
    res.json({ ingestion });
  } catch (error) {
    console.error(`Unable to ingest material ${materialId}: ${error.message}`);
    res.status(422).json({ message: error.message || 'Unable to ingest the study material.' });
  }
});

router.get('/questions', async (req, res) => {
  const subjectId = req.query.subjectId ? toInteger(req.query.subjectId) : null;

  try {
    const values = [];
    const filters = ["status <> 'deleted'"];

    if (subjectId) {
      values.push(subjectId);
      filters.push(`subject_id = $${values.length}`);
    }

    const result = await pool.query(`
      SELECT q.*, s.name AS subject_name, s.slug AS subject_slug
      FROM question_bank q
      JOIN subjects s ON s.id = q.subject_id
      WHERE ${filters.join(' AND ')}
      ORDER BY q.created_at DESC
    `, values);

    res.json({ questions: result.rows });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Unable to load questions.' });
  }
});

router.post('/questions', async (req, res) => {
  const {
    subjectId,
    questionText,
    difficulty = 'Intermediate',
    topic = '',
    tags = [],
    answerHint = '',
    status = 'active',
    bulkSource = 'admin'
  } = req.body;

  if (!subjectId || !questionText) {
    return res.status(400).json({ message: 'Subject and question text are required.' });
  }

  try {
    const result = await pool.query(
      `
        INSERT INTO question_bank (subject_id, question_text, difficulty, topic, tags, answer_hint, status, bulk_source)
        VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8)
        RETURNING *
      `,
      [
        toInteger(subjectId),
        questionText,
        difficulty,
        topic,
        JSON.stringify(parseTags(tags)),
        answerHint,
        status,
        bulkSource
      ]
    );

    res.status(201).json({ question: result.rows[0] });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Unable to create question.' });
  }
});

router.put('/questions/:id', async (req, res) => {
  const questionId = toInteger(req.params.id);
  const {
    subjectId,
    questionText,
    difficulty = 'Intermediate',
    topic = '',
    tags = [],
    answerHint = '',
    status = 'active',
    bulkSource = 'admin'
  } = req.body;

  if (!questionText) {
    return res.status(400).json({ message: 'Question text is required.' });
  }

  try {
    const result = await pool.query(
      `
        UPDATE question_bank
        SET subject_id = COALESCE($1, subject_id),
            question_text = $2,
            difficulty = $3,
            topic = $4,
            tags = $5::jsonb,
            answer_hint = $6,
            status = $7,
            bulk_source = $8,
            updated_at = NOW()
        WHERE id = $9
        RETURNING *
      `,
      [
        subjectId ? toInteger(subjectId) : null,
        questionText,
        difficulty,
        topic,
        JSON.stringify(parseTags(tags)),
        answerHint,
        status,
        bulkSource,
        questionId
      ]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Question not found.' });
    }

    res.json({ question: result.rows[0] });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Unable to update question.' });
  }
});

router.delete('/questions/:id', async (req, res) => {
  const questionId = toInteger(req.params.id);

  try {
    const result = await pool.query(
      `
        UPDATE question_bank
        SET status = 'deleted', updated_at = NOW()
        WHERE id = $1
        RETURNING *
      `,
      [questionId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Question not found.' });
    }

    res.json({ question: result.rows[0] });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Unable to delete question.' });
  }
});

router.post('/questions/import', async (req, res) => {
  const { questions } = req.body;

  if (!Array.isArray(questions) || questions.length === 0) {
    return res.status(400).json({ message: 'Provide an array of questions to import.' });
  }

  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const imported = [];

    for (const question of questions) {
      if (!question.subjectId || !question.questionText) {
        continue;
      }

      const result = await client.query(
        `
          INSERT INTO question_bank (subject_id, question_text, difficulty, topic, tags, answer_hint, status, bulk_source)
          VALUES ($1, $2, $3, $4, $5::jsonb, $6, $7, $8)
          RETURNING *
        `,
        [
          toInteger(question.subjectId),
          question.questionText,
          question.difficulty || 'Intermediate',
          question.topic || '',
          JSON.stringify(parseTags(question.tags)),
          question.answerHint || '',
          question.status || 'active',
          question.bulkSource || 'bulk-import'
        ]
      );

      imported.push(result.rows[0]);
    }

    await client.query('COMMIT');
    res.status(201).json({ importedCount: imported.length, questions: imported });
  } catch (error) {
    await client.query('ROLLBACK');
    console.error(error.message);
    res.status(500).json({ message: 'Unable to import questions.' });
  } finally {
    client.release();
  }
});

router.get('/settings', async (req, res) => {
  const subjectId = req.query.subjectId ? toInteger(req.query.subjectId) : null;

  try {
    const values = [];
    const filters = [];

    if (subjectId) {
      values.push(subjectId);
      filters.push(`subject_id = $${values.length}`);
    }

    const whereClause = filters.length ? `WHERE ${filters.join(' AND ')}` : '';
    const result = await pool.query(`
      SELECT settings.*, s.name AS subject_name, s.slug AS subject_slug
      FROM subject_settings settings
      JOIN subjects s ON s.id = settings.subject_id
      ${whereClause}
      ORDER BY s.display_order ASC
    `, values);

    res.json({ settings: result.rows });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Unable to load settings.' });
  }
});

router.put('/settings/:subjectId', async (req, res) => {
  const subjectId = toInteger(req.params.subjectId);
  const {
    maxQuestions = 5,
    timeLimitMinutes = 30,
    difficultyDistribution = {},
    aiModel = 'gpt-5.4-mini',
    temperature = 0.7,
    retrievalSettings = {}
  } = req.body;

  try {
    const result = await pool.query(
      `
        INSERT INTO subject_settings (subject_id, max_questions, time_limit_minutes, difficulty_distribution, ai_model, temperature, retrieval_settings, updated_at)
        VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7::jsonb, NOW())
        ON CONFLICT (subject_id)
        DO UPDATE SET
          max_questions = EXCLUDED.max_questions,
          time_limit_minutes = EXCLUDED.time_limit_minutes,
          difficulty_distribution = EXCLUDED.difficulty_distribution,
          ai_model = EXCLUDED.ai_model,
          temperature = EXCLUDED.temperature,
          retrieval_settings = EXCLUDED.retrieval_settings,
          updated_at = NOW()
        RETURNING *
      `,
      [
        subjectId,
        toInteger(maxQuestions, 5),
        toInteger(timeLimitMinutes, 30),
        JSON.stringify(parseJson(difficultyDistribution, {})),
        aiModel,
        Number.isFinite(Number(temperature)) ? Number(temperature) : 0.7,
        JSON.stringify(parseJson(retrievalSettings, {}))
      ]
    );

    res.json({ setting: result.rows[0] });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Unable to update settings.' });
  }
});

router.get('/jobs', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT j.*, s.name AS subject_name, m.title AS material_title
      FROM admin_jobs j
      LEFT JOIN study_materials m ON m.id = j.related_entity_id AND j.related_entity_type = 'study_material'
      LEFT JOIN subjects s ON s.id = m.subject_id
      ORDER BY j.created_at DESC
    `);

    res.json({ jobs: result.rows });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Unable to load jobs.' });
  }
});

router.post('/jobs/:id/retry', async (req, res) => {
  const jobId = toInteger(req.params.id);

  try {
    const result = await pool.query(
      `
        UPDATE admin_jobs
        SET status = 'pending',
            attempts = attempts + 1,
            last_error = NULL,
            updated_at = NOW(),
            completed_at = NULL
        WHERE id = $1
        RETURNING *
      `,
      [jobId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ message: 'Job not found.' });
    }

    res.json({ job: result.rows[0] });
  } catch (error) {
    console.error(error.message);
    res.status(500).json({ message: 'Unable to retry job.' });
  }
});

module.exports = router;
