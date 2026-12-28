const { OpenAIEmbeddings } = require('@langchain/openai');
const { GoogleGenerativeAIEmbeddings } = require('@langchain/google-genai');

const getEmbeddingProvider = () => {
  const configured = String(process.env.EMBEDDING_PROVIDER || '').trim().toLowerCase();
  if (configured) return configured;
  if (process.env.GOOGLE_API_KEY) return 'google';
  return 'openai';
};

const getEmbeddingConfig = () => {
  const provider = getEmbeddingProvider();
  return {
    provider,
    model: process.env.EMBEDDING_MODEL || (provider === 'google' ? 'gemini-embedding-001' : 'text-embedding-3-small'),
    dimensions: Number.parseInt(process.env.VECTOR_DIMENSIONS || '1536', 10),
    timeout: Number.parseInt(process.env.LLM_TIMEOUT_MS || '30000', 10)
  };
};

const isEmbeddingConfigured = () => getEmbeddingProvider() === 'google'
  ? Boolean(process.env.GOOGLE_API_KEY)
  : getEmbeddingProvider() === 'openai' && Boolean(process.env.OPENAI_API_KEY);

const createEmbeddingModel = (taskType = 'RETRIEVAL_DOCUMENT') => {
  if (!isEmbeddingConfigured()) return null;

  const config = getEmbeddingConfig();
  if (config.provider === 'google') {
    return new GoogleGenerativeAIEmbeddings({
      apiKey: process.env.GOOGLE_API_KEY,
      modelName: config.model,
      taskType,
      outputDimensionality: config.dimensions,
      maxBatchSize: 100
    });
  }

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
  if (!model) throw new Error(`${getEmbeddingConfig().provider} embeddings are not configured.`);
  if (!Array.isArray(texts) || !texts.length) return [];
  return model.embedDocuments(texts);
};

const embedQuery = async (text) => {
  const model = createEmbeddingModel('RETRIEVAL_QUERY');
  if (!model) throw new Error(`${getEmbeddingConfig().provider} embeddings are not configured.`);
  return model.embedQuery(String(text || '').trim());
};

module.exports = {
  getEmbeddingConfig,
  getEmbeddingProvider,
  isEmbeddingConfigured,
  createEmbeddingModel,
  embedTexts,
  embedQuery
};
