const pool = require('../db');
const { getSupabaseClient, getStorageBucket } = require('../config/supabase');
const { extractText } = require('./textExtractionService');
const { splitPagesIntoChunks } = require('./textChunkingService');
const { replaceDocumentEmbeddings } = require('./vectorStoreService');
const { getEmbeddingProvider, isEmbeddingConfigured } = require('./embeddingService');

const getMaterial = async (materialId) => {
  const result = await pool.query(
    `SELECT m.*, s.slug AS subject_slug
     FROM study_materials m
     JOIN subjects s ON s.id = m.subject_id
     WHERE m.id = $1`,
    [materialId]
  );
  return result.rows[0] || null;
};

const setIngestionStatus = async (materialId, status, fields = {}) => {
  await pool.query(
    `UPDATE study_materials
     SET ingestion_status = $1,
         job_status = $2,
         ingestion_error = $3,
         extracted_text_chars = $4,
         chunk_count = $5,
         ingested_at = $6,
         updated_at = NOW()
     WHERE id = $7`,
    [
      status,
      fields.jobStatus || status,
      fields.error || null,
      fields.extractedTextChars || 0,
      fields.chunkCount || 0,
      fields.ingestedAt || null,
      materialId
    ]
  );
};

const ingestStudyMaterial = async (materialId) => {
  const material = await getMaterial(materialId);
  if (!material) throw new Error('Study material not found.');
  if (!material.storage_key) throw new Error('Study material has no stored file.');

  await setIngestionStatus(materialId, 'processing', { jobStatus: 'processing' });

  try {
    const storage = getSupabaseClient().storage.from(getStorageBucket());
    const { data, error } = await storage.download(material.storage_key);
    if (error) throw error;

    const buffer = Buffer.from(await data.arrayBuffer());
    const fileName = material.storage_key.split('/').pop()
      || String(material.title || 'document');
    const extracted = await extractText({
      buffer,
      mimeType: material.mime_type,
      fileName
    });

    const chunks = await splitPagesIntoChunks({
      pages: extracted.pages,
      metadata: {
        text: extracted.text,
        userId: material.user_id || null,
        documentId: material.id,
        subject: material.subject_slug,
        filename: material.storage_key.split('/').pop()
      }
    });

    await setIngestionStatus(materialId, 'completed', {
      jobStatus: 'completed',
      extractedTextChars: extracted.text.length,
      chunkCount: chunks.length,
      ingestedAt: new Date()
    });

    let embedding = null;
    if (isEmbeddingConfigured()) {
      try {
        await replaceDocumentEmbeddings({ material, chunks });
        embedding = { status: 'completed', chunkCount: chunks.length };
      } catch (embeddingError) {
        console.error(`Embedding ingestion failed for ${materialId}: ${embeddingError.message}`);
        embedding = { status: 'failed', error: embeddingError.message };
      }
    } else {
      await pool.query('DELETE FROM document_chunks WHERE document_id = $1', [materialId]);
      await pool.query(
        `UPDATE study_materials SET embedding_status = 'pending', updated_at = NOW() WHERE id = $1`,
        [materialId]
      );
      embedding = { status: 'pending', message: `${getEmbeddingProvider()} embeddings are not configured.` };
    }

    return {
      materialId,
      pageCount: extracted.pageCount,
      textChars: extracted.text.length,
      chunkCount: chunks.length,
      embedding,
      chunks: chunks.slice(0, 20)
    };
  } catch (error) {
    await setIngestionStatus(materialId, 'failed', {
      jobStatus: 'failed',
      error: error.message
    });
    throw error;
  }
};

module.exports = {
  getMaterial,
  ingestStudyMaterial
};
