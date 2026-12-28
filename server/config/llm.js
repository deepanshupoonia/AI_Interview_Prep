const { ChatOpenAI } = require('@langchain/openai');
const { ChatGoogleGenerativeAI } = require('@langchain/google-genai');
const { SystemMessage, HumanMessage, AIMessage } = require('@langchain/core/messages');

const DEFAULT_LLM_MODEL = 'gemini-3.8-flash';
const DEFAULT_OPENAI_MODEL = 'gpt-4.1-mini';

const getLlmProvider = () => {
  const configured = String(process.env.LLM_PROVIDER || '').trim().toLowerCase();
  if (configured) return configured;
  if (process.env.GOOGLE_API_KEY) return 'google';
  if (process.env.OPENAI_API_KEY) return 'openai';
  return 'google';
};

const getOpenAiBaseUrl = () => {
  const configured = String(process.env.OPENAI_API_BASE_URL || 'https://api.openai.com/v1').trim();
  return configured
    .replace(/\/chat\/completions\/?$/i, '')
    .replace(/\/+$/, '');
};

const getLlmModel = () => {
  if (getLlmProvider() === 'openai') {
    const configuredOpenAiModel = process.env.OPENAI_MODEL
      || (process.env.LLM_MODEL?.startsWith('gpt-') ? process.env.LLM_MODEL : '');
    return (configuredOpenAiModel || DEFAULT_OPENAI_MODEL).trim();
  }
  return (process.env.LLM_MODEL || DEFAULT_LLM_MODEL).trim();
};

const getLlmTemperature = () => {
  const configured = Number.parseFloat(process.env.LLM_TEMPERATURE || '1.8');
  return Number.isFinite(configured) && configured >= 0 && configured <= 2 ? configured : 1.8;
};

const getLlmTimeout = () => {
  const timeout = Number.parseInt(process.env.LLM_TIMEOUT_MS || '30000', 10);
  return Number.isFinite(timeout) && timeout > 0 ? timeout : 30000;
};

const isLlmConfigured = () => getLlmProvider() === 'google'
  ? Boolean(process.env.GOOGLE_API_KEY)
  : getLlmProvider() === 'openai' && Boolean(process.env.OPENAI_API_KEY);

const createChatModel = ({ temperature = getLlmTemperature() } = {}) => {
  if (!isLlmConfigured()) return null;

  if (getLlmProvider() === 'google') {
    return new ChatGoogleGenerativeAI({
      apiKey: process.env.GOOGLE_API_KEY,
      model: getLlmModel(),
      temperature,
      maxRetries: 2
    });
  }

  return new ChatOpenAI({
    apiKey: process.env.OPENAI_API_KEY,
    model: getLlmModel(),
    temperature,
    timeout: getLlmTimeout(),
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

const invokeText = async (messages, { temperature = getLlmTemperature() } = {}) => {
  const model = createChatModel({ temperature });
  if (!model) return null;

  const response = await model.invoke(messages.map(toLangChainMessage), {
    signal: AbortSignal.timeout(getLlmTimeout())
  });
  return contentToText(response.content).trim() || null;
};

const invokeStructured = async (messages, schema, { temperature = getLlmTemperature() } = {}) => {
  const model = createChatModel({ temperature });
  if (!model) return null;

  const structuredModel = model.withStructuredOutput(schema, {
    name: 'interview_output'
  });
  return structuredModel.invoke(messages.map(toLangChainMessage), {
    signal: AbortSignal.timeout(getLlmTimeout())
  });
};

module.exports = {
  createChatModel,
  getLlmProvider,
  getLlmModel,
  getLlmTemperature,
  getLlmTimeout,
  getOpenAiBaseUrl,
  invokeText,
  invokeStructured,
  isLlmConfigured
};
