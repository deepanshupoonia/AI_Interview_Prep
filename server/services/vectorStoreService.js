const pool = require('../db');
const { getEmbeddingConfig, embedTexts } = require('./embeddingService');

const toVectorLiteral = (embedding) => {
  if (!Array.isArray(embedding)) throw new Error('Invalid embedding returned by the provider.');
  return `[${embedding.map((value) => Number(value)).join(',')}]`;
};

const validateEmbeddingDimensions = (embeddings) => {
  const expected = getEmbeddingConfig().dimensions;
  for (const embedding of embeddings) {
    if (!Array.isArray(embedding) || embedding.length !== expected) {
      throw new Error(`Embedding dimension mismatch: expected ${expected}, received ${embedding?.length}.`);
    }
  }
};

const replaceDocumentEmbeddings = async ({ material, chunks }) => {
  if (!chunks.length) throw new Error('Cannot embed a document with no text chunks.');

  const embeddings = await embedTexts(chunks.map((chunk) => chunk.text));
  validateEmbeddingDimensions(embeddings);

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM document_chunks WHERE document_id = $1', [material.id]);

    for (let index = 0; index < chunks.length; index += 1) {
      const chunk = chunks[index];
      await client.query(
        `INSERT INTO document_chunks
          (user_id, document_id, subject_id, subject, chunk_text, embedding, metadata, chunk_index)
         VALUES ($1, $2, $3, $4, $5, $6::vector, $7::jsonb, $8)
         ON CONFLICT (document_id, chunk_index)
         DO UPDATE SET
           user_id = EXCLUDED.user_id,
           subject_id = EXCLUDED.subject_id,
           subject = EXCLUDED.subject,
           chunk_text = EXCLUDED.chunk_text,
           embedding = EXCLUDED.embedding,
           metadata = EXCLUDED.metadata`,
        [
          material.user_id || null,
          material.id,
          material.subject_id,
          material.subject_slug,
          chunk.text,
          toVectorLiteral(embeddings[index]),
          JSON.stringify({
            ...chunk.metadata,
            embeddingModel: getEmbeddingConfig().model
          }),
          chunk.chunkIndex
        ]
      );
    }

    await client.query(
      `UPDATE study_materials
       SET embedding_status = 'completed', chunk_count = $1, updated_at = NOW()
       WHERE id = $2`,
      [chunks.length, material.id]
    );
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    await pool.query(
      `UPDATE study_materials
       SET embedding_status = 'failed', ingestion_error = $1, updated_at = NOW()
       WHERE id = $2`,
      [error.message, material.id]
    );
    throw error;
  } finally {
    client.release();
  }
};

module.exports = {
  toVectorLiteral,
  validateEmbeddingDimensions,
  replaceDocumentEmbeddings
};
