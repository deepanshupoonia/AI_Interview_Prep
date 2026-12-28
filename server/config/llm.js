const { ChatOpenAI } = require('@langchain/openai');
const { SystemMessage, HumanMessage, AIMessage } = require('@langchain/core/messages');

const DEFAULT_LLM_MODEL = 'gpt-4.1-mini';

const getOpenAiBaseUrl = () => {
  const configured = String(process.env.OPENAI_API_BASE_URL || 'https://api.openai.com/v1').trim();
  return configured
    .replace(/\/chat\/completions\/?$/i, '')
    .replace(/\/+$/, '');
};

const getLlmModel = () => (
  process.env.LLM_MODEL
  || process.env.OPENAI_MODEL
  || DEFAULT_LLM_MODEL
).trim();

const isLlmConfigured = () => Boolean(process.env.OPENAI_API_KEY);

const createChatModel = ({ temperature = 0.4 } = {}) => {
  if (!isLlmConfigured()) return null;

  const timeout = Number.parseInt(process.env.LLM_TIMEOUT_MS || '30000', 10);

  return new ChatOpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    model: getLlmModel(),
    temperature,
    timeout: Number.isFinite(timeout) ? timeout : 30000,
    configuration: {
      baseURL: getOpenAiBaseUrl()
    }
  });
};

const toLangChainMessage = (message) => {
  if (message.role === 'system') return new SystemMessage(message.content);
  if (message.role === 'assistant') return new AIMessage(message.content);
  return new HumanMessage(message.content);
};

const contentToText = (content) => {
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => typeof part === 'string'
        ? part
        : typeof part?.text === 'string'
          ? part.text
          : '')
      .filter(Boolean)
      .join('');
  }
  return '';
};

const invokeText = async (messages, { temperature = 0.4 } = {}) => {
  const model = createChatModel({ temperature });
  if (!model) return null;

  const response = await model.invoke(messages.map(toLangChainMessage));
  return contentToText(response.content).trim() || null;
};

const invokeStructured = async (messages, schema, { temperature = 0.4 } = {}) => {
  const model = createChatModel({ temperature });
  if (!model) return null;

  const structuredModel = model.withStructuredOutput(schema, {
    name: 'interview_output'
  });
  return structuredModel.invoke(messages.map(toLangChainMessage));
};

module.exports = {
  createChatModel,
  getLlmModel,
  getOpenAiBaseUrl,
  invokeText,
  invokeStructured,
  isLlmConfigured
};
