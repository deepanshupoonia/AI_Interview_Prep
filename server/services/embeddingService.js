const { OpenAIEmbeddings } = require('@langchain/openai');

const getEmbeddingConfig = () => ({
  model: process.env.EMBEDDING_MODEL || 'text-embedding-3-small',
  dimensions: Number.parseInt(process.env.VECTOR_DIMENSIONS || '1536', 10),
  timeout: Number.parseInt(process.env.LLM_TIMEOUT_MS || '30000', 10)
});

const isEmbeddingConfigured = () => Boolean(process.env.OPENAI_API_KEY);

const createEmbeddingModel = () => {
  if (!isEmbeddingConfigured()) return null;

  const config = getEmbeddingConfig();
  return new OpenAIEmbeddings({
    apiKey: process.env.OPENAI_API_KEY,
    model: config.model,
    dimensions: config.dimensions,
    timeout: Number.isFinite(config.timeout) ? config.timeout : 30000,
    batchSize: 100,
    configuration: {
      baseURL: String(process.env.OPENAI_API_BASE_URL || 'https://api.openai.com/v1')
        .replace(/\/chat\/completions\/?$/i, '')
        .replace(/\/+$/, '')
    }
  });
};

const embedTexts = async (texts) => {
  const model = createEmbeddingModel();
  if (!model) throw new Error('OpenAI embeddings are not configured.');
  if (!Array.isArray(texts) || !texts.length) return [];
  return model.embedDocuments(texts);
};

const embedQuery = async (text) => {
  const model = createEmbeddingModel();
  if (!model) throw new Error('OpenAI embeddings are not configured.');
  return model.embedQuery(String(text || '').trim());
};

module.exports = {
  getEmbeddingConfig,
  isEmbeddingConfigured,
  createEmbeddingModel,
  embedTexts,
  embedQuery
};
