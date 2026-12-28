const pool = require('../db');
const { embedQuery, getEmbeddingConfig, isEmbeddingConfigured } = require('./embeddingService');

const getPositiveInteger = (value, fallback) => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
};

const getSimilarityThreshold = () => {
  const parsed = Number.parseFloat(process.env.RAG_SIMILARITY_THRESHOLD || '0.75');
  return Number.isFinite(parsed) ? Math.max(-1, Math.min(1, parsed)) : 0.75;
};

const getTopK = () => getPositiveInteger(process.env.TOP_K, 5);

const normalizeSubject = (subject) => String(subject || '')
  .trim()
  .toLowerCase();

const retrieveRelevantChunks = async ({
  userId,
  subject,
  documentId = null,
  query,
  topK = getTopK(),
  threshold = getSimilarityThreshold()
}) => {
  if (!userId) throw new Error('An authenticated user is required for retrieval.');
  if (!String(query || '').trim()) return [];
  if (!isEmbeddingConfigured()) return [];

  const embedding = await embedQuery(query);
  const vectorLiteral = `[${embedding.map((value) => Number(value)).join(',')}]`;
  const filters = [
    'c.embedding IS NOT NULL',
    'm.status = \'active\'',
    '(c.user_id = $1 OR (c.user_id IS NULL AND m.visibility = \'public\'))'
  ];
  const values = [userId, vectorLiteral, getEmbeddingConfig().model];
  filters.push(`c.metadata->>'embeddingModel' = $${values.length}`);

  if (subject) {
    const subjects = (Array.isArray(subject) ? subject : String(subject).split(/[\s,]+/))
      .map(normalizeSubject)
      .filter(Boolean);
    if (subjects.length) {
      values.push(subjects);
      filters.push(`LOWER(c.subject) = ANY($${values.length}::text[])`);
    }
  }

  if (documentId) {
    values.push(Number(documentId));
    filters.push(`c.document_id = $${values.length}`);
  }

  values.push(threshold);
  const thresholdIndex = values.length;
  values.push(getPositiveInteger(topK, getTopK()));
  const topKIndex = values.length;

  const result = await pool.query(
    `SELECT c.id,
            c.document_id,
            c.subject,
            c.chunk_text,
            c.metadata,
            c.chunk_index,
            m.title AS document_title,
            m.storage_key,
            1 - (c.embedding <=> $2::vector) AS similarity
     FROM document_chunks c
     JOIN study_materials m ON m.id = c.document_id
     WHERE ${filters.join(' AND ')}
       AND (1 - (c.embedding <=> $2::vector)) >= $${thresholdIndex}
     ORDER BY c.embedding <=> $2::vector ASC
     LIMIT $${topKIndex}`,
    values
  );

  return result.rows.map((row) => ({
    chunkId: row.id,
    documentId: row.document_id,
    documentTitle: row.document_title,
    subject: row.subject,
    text: row.chunk_text,
    chunkIndex: row.chunk_index,
    metadata: row.metadata || {},
    similarity: Number(row.similarity)
  }));
};

const formatRetrievedContext = (chunks) => {
  if (!chunks.length) return 'No relevant uploaded study material was retrieved.';

  return chunks.map((chunk, index) => {
    const page = chunk.metadata?.pageNumber
      ? `, page ${chunk.metadata.pageNumber}`
      : '';
    return `[Source ${index + 1}: ${chunk.documentTitle || 'Study material'}${page}]
${chunk.text}`;
  }).join('\n\n');
};

module.exports = {
  getTopK,
  getSimilarityThreshold,
  retrieveRelevantChunks,
  formatRetrievedContext
};
