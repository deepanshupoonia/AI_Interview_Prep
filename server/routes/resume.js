const express = require('express');
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { execFile } = require('child_process');
const multer = require('multer');
const pool = require('../db');
const authMiddleware = require('../middleware/authMiddleware');
const { getSupabaseClient, getStorageBucket } = require('../config/supabase');

const router = express.Router();

const MAX_RESUME_SIZE = 8 * 1024 * 1024;
const allowedMimeTypes = new Set([
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
]);
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_RESUME_SIZE, files: 1 } });

const execFileAsync = (file, args, options = {}) => new Promise((resolve) => {
  execFile(file, args, { timeout: 10000, windowsHide: true, ...options }, (error, stdout, stderr) => {
    resolve({ ok: !error, stdout: String(stdout || ''), stderr: String(stderr || ''), error });
  });
});

const normalizeLines = (text) => String(text || '')
  .replace(/\r/g, '\n')
  .replace(/[ \t]+/g, ' ')
  .replace(/\n{3,}/g, '\n\n')
  .trim();

const getFileExtension = (file) => path.extname(file.originalname || '').toLowerCase();

const validateResumeFile = (file) => {
  if (!file || !file.buffer?.length) return 'A resume file is required.';
  const extension = getFileExtension(file);
  if (!['.pdf', '.docx'].includes(extension) || !allowedMimeTypes.has(file.mimetype)) {
    return 'Upload a PDF or DOCX resume.';
  }
  if (file.size > MAX_RESUME_SIZE) return 'Resume file must be under 8 MB.';
  return null;
};

const buildStoragePath = (userId, file) => `resumes/${userId}/${crypto.randomUUID()}${getFileExtension(file)}`;

const extractPdfText = (buffer) => {
  const text = buffer.toString('latin1');
  const chunks = [];
  const literalMatches = text.matchAll(/\(([^()]{2,})\)\s*Tj/g);
  const arrayMatches = text.matchAll(/\[((?:\([^()]*\)\s*)+)\]\s*TJ/g);

  for (const match of literalMatches) {
    chunks.push(match[1]);
  }

  for (const match of arrayMatches) {
    chunks.push(...Array.from(match[1].matchAll(/\(([^()]*)\)/g)).map((item) => item[1]));
  }

  return normalizeLines(chunks.join(' ')
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\n')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')'));
};

const extractDocxText = async (buffer) => {
  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'resume-docx-'));
  const filePath = path.join(tempDir, 'resume.docx');

  try {
    fs.writeFileSync(filePath, buffer);
    const command = `
Add-Type -AssemblyName System.IO.Compression.FileSystem;
$zip = [System.IO.Compression.ZipFile]::OpenRead('${filePath.replace(/'/g, "''")}');
$entry = $zip.GetEntry('word/document.xml');
$reader = New-Object System.IO.StreamReader($entry.Open());
$xml = $reader.ReadToEnd();
$reader.Close();
$zip.Dispose();
$text = [regex]::Replace($xml, '<[^>]+>', ' ');
$text = [System.Net.WebUtility]::HtmlDecode($text);
$text = [regex]::Replace($text, '\\s+', ' ').Trim();
Write-Output $text;
`;
    const result = await execFileAsync('powershell.exe', ['-NoProfile', '-Command', command]);
    return result.ok ? normalizeLines(result.stdout) : '';
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
};

const extractResumeText = async ({ buffer, fileName, mimeType }) => {
  const lowerName = String(fileName || '').toLowerCase();

  if (lowerName.endsWith('.docx') || mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
    return extractDocxText(buffer);
  }

  if (lowerName.endsWith('.pdf') || mimeType === 'application/pdf') {
    return extractPdfText(buffer);
  }

  return normalizeLines(buffer.toString('utf8'));
};

const sectionAliases = {
  education: ['education', 'academic background', 'academics'],
  skills: ['skills', 'technical skills', 'technologies', 'tools'],
  projects: ['projects', 'academic projects', 'personal projects'],
  experience: ['experience', 'work experience', 'internship', 'internships', 'professional experience'],
  achievements: ['achievements', 'awards', 'certifications', 'accomplishments']
};

const allHeadings = Object.values(sectionAliases).flat();

const findSection = (text, aliases) => {
  const lower = text.toLowerCase();
  const starts = aliases
    .map((alias) => {
      const match = lower.match(new RegExp(`(^|\\n)\\s*${alias.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*:?`, 'i'));
      return match ? { index: match.index + match[0].length, alias } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.index - b.index);

  if (!starts.length) return '';

  const start = starts[0].index;
  const endCandidates = allHeadings
    .filter((heading) => !aliases.includes(heading))
    .map((heading) => {
      const match = lower.slice(start).match(new RegExp(`\\n\\s*${heading.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*:?`, 'i'));
      return match ? start + match.index : null;
    })
    .filter((index) => index !== null);
  const end = endCandidates.length ? Math.min(...endCandidates) : text.length;

  return text.slice(start, end);
};

const splitItems = (sectionText) => normalizeLines(sectionText)
  .split(/\n|•|- |\u2022|;|\|/)
  .map((item) => item.trim())
  .filter((item) => item.length > 2)
  .slice(0, 18);

const inferSkills = (text) => {
  const known = ['Java', 'Python', 'C++', 'C', 'JavaScript', 'React', 'Node', 'Express', 'SQL', 'PostgreSQL', 'MongoDB', 'HTML', 'CSS', 'AWS', 'Docker', 'Git', 'Machine Learning', 'DSA', 'Operating Systems', 'DBMS', 'OOP'];
  const lower = text.toLowerCase();
  return known.filter((skill) => lower.includes(skill.toLowerCase()));
};

const parseResumeText = (text) => {
  const normalized = normalizeLines(text);
  const parsed = {
    education: splitItems(findSection(normalized, sectionAliases.education)),
    skills: splitItems(findSection(normalized, sectionAliases.skills)),
    projects: splitItems(findSection(normalized, sectionAliases.projects)),
    experience: splitItems(findSection(normalized, sectionAliases.experience)),
    achievements: splitItems(findSection(normalized, sectionAliases.achievements))
  };

  if (parsed.skills.length === 0) {
    parsed.skills = inferSkills(normalized);
  }

  return parsed;
};

const serializeResume = (row) => row ? ({
  id: row.id,
  fileName: row.file_name,
  mimeType: row.mime_type,
  fileSize: row.file_size,
  parsed: row.parsed || {},
  rawText: row.raw_text || '',
  updatedAt: row.updated_at,
  createdAt: row.created_at
}) : null;

router.get('/', authMiddleware, async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM resumes WHERE user_id = $1', [req.user.id]);
    return res.json({ resume: serializeResume(result.rows[0]) });
  } catch (error) {
    console.error(`Unable to load resume: ${error.message}`);
    return res.status(500).json({ message: 'Unable to load your saved resume. Please try again.' });
  }
});

router.get('/file', authMiddleware, async (req, res) => {
  try {
    const result = await pool.query(
      'SELECT storage_path FROM resumes WHERE user_id = $1',
      [req.user.id]
    );
    const resume = result.rows[0];

    if (!resume?.storage_path) {
      return res.status(404).json({ message: 'No migrated resume file is available yet. Upload the file again, then try viewing it.' });
    }

    const { data, error } = await getSupabaseClient()
      .storage
      .from(getStorageBucket())
      .createSignedUrl(resume.storage_path, 10 * 60);
    if (error || !data?.signedUrl) {
      console.error(`Unable to create signed resume URL: ${error?.message || 'no URL returned'}`);
      return res.status(502).json({ message: 'Unable to create a secure resume link. Please try again.' });
    }
    return res.json({ signedUrl: data.signedUrl, expiresIn: 600 });
  } catch (error) {
    console.error(`Unable to load resume file: ${error.message}`);
    return res.status(500).json({ message: 'Unable to retrieve the saved resume file. Please upload it again and retry.' });
  }
});

router.post('/parse', authMiddleware, upload.single('file'), async (req, res) => {
  const validationError = validateResumeFile(req.file);
  if (validationError) return res.status(400).json({ message: validationError });

  const rawText = await extractResumeText({ buffer: req.file.buffer, fileName: req.file.originalname, mimeType: req.file.mimetype });
  const parsed = parseResumeText(rawText);

  res.json({ fileName: req.file.originalname, mimeType: req.file.mimetype, rawText, parsed });
});

router.post('/', authMiddleware, upload.single('file'), async (req, res) => {
  const validationError = validateResumeFile(req.file);
  if (validationError) return res.status(400).json({ message: validationError });

  let parsed;
  try { parsed = JSON.parse(req.body.parsed || '{}'); } catch { return res.status(400).json({ message: 'Resume details are invalid.' }); }

  const storagePath = buildStoragePath(req.user.id, req.file);
  let storage;
  try {
    storage = getSupabaseClient().storage.from(getStorageBucket());
  } catch (error) {
    console.error(`Supabase storage configuration error: ${error.message}`);
    return res.status(500).json({ message: 'File storage is not configured. Please contact support.' });
  }
  const { error: uploadError } = await storage.upload(storagePath, req.file.buffer, {
    contentType: req.file.mimetype,
    upsert: false
  });
  if (uploadError) {
    console.error(`Unable to upload resume to Supabase: ${uploadError.message}`);
    return res.status(502).json({ message: 'Unable to store the resume. Please try again.' });
  }

  let oldStoragePath;
  try {
    const result = await pool.query(
      `WITH existing AS (
         SELECT storage_path FROM resumes WHERE user_id = $1
       ), upserted AS (
         INSERT INTO resumes (user_id, file_name, mime_type, storage_path, file_size, file_data, raw_text, parsed, updated_at)
         VALUES ($1, $2, $3, $4, $5, NULL, $6, $7, NOW())
         ON CONFLICT (user_id) DO UPDATE SET file_name = EXCLUDED.file_name, mime_type = EXCLUDED.mime_type,
           storage_path = EXCLUDED.storage_path, file_size = EXCLUDED.file_size, file_data = NULL,
           raw_text = EXCLUDED.raw_text, parsed = EXCLUDED.parsed, updated_at = NOW()
         RETURNING *
       )
       SELECT upserted.*, existing.storage_path AS previous_storage_path FROM upserted LEFT JOIN existing ON TRUE`,
      [req.user.id, req.file.originalname, req.file.mimetype, storagePath, req.file.size, req.body.rawText || '', JSON.stringify(parsed)]
    );
    oldStoragePath = result.rows[0].previous_storage_path;
    if (oldStoragePath === storagePath) oldStoragePath = null;
    const resume = serializeResume(result.rows[0]);
    if (oldStoragePath) {
      const { error } = await storage.remove([oldStoragePath]);
      if (error) console.error(`Unable to remove replaced resume object: ${error.message}`);
    }
    return res.json({ resume });
  } catch (error) {
    console.error(`Unable to save resume metadata: ${error.message}`);
    const { error: cleanupError } = await storage.remove([storagePath]);
    if (cleanupError) console.error(`Unable to clean up orphaned resume object: ${cleanupError.message}`);
    return res.status(500).json({ message: 'Unable to save the resume. Please try again.' });
  }
});

router.put('/', authMiddleware, async (req, res) => {
  const { parsed, rawText } = req.body;
  const result = await pool.query(
    `UPDATE resumes
     SET parsed = $1, raw_text = COALESCE($2, raw_text), updated_at = NOW()
     WHERE user_id = $3
     RETURNING *`,
    [JSON.stringify(parsed || {}), rawText || null, req.user.id]
  );

  if (!result.rows[0]) {
    return res.status(404).json({ message: 'No resume saved yet.' });
  }

  res.json({ resume: serializeResume(result.rows[0]) });
});

router.delete('/', authMiddleware, async (req, res) => {
  try {
    const result = await pool.query('SELECT storage_path FROM resumes WHERE user_id = $1', [req.user.id]);
    const resume = result.rows[0];
    if (!resume) return res.json({ message: 'Resume removed.' });
    if (resume.storage_path) {
      const { error } = await getSupabaseClient().storage.from(getStorageBucket()).remove([resume.storage_path]);
      if (error) {
        console.error(`Unable to remove resume from Supabase: ${error.message}`);
        return res.status(502).json({ message: 'Unable to remove the resume file. Please try again.' });
      }
    }
    await pool.query('DELETE FROM resumes WHERE user_id = $1', [req.user.id]);
    return res.json({ message: 'Resume removed.' });
  } catch (error) {
    console.error(`Unable to delete resume: ${error.message}`);
    return res.status(500).json({ message: 'Unable to remove the resume. Please try again.' });
  }
});

router.use((error, req, res, next) => {
  if (error instanceof multer.MulterError && error.code === 'LIMIT_FILE_SIZE') {
    return res.status(400).json({ message: 'Resume file must be under 8 MB.' });
  }
  return next(error);
});

module.exports = router;
