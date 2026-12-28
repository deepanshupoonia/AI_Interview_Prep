const test = require('node:test');
const assert = require('node:assert/strict');

const {
  createChatModel,
  getLlmProvider,
  getLlmModel,
  getOpenAiBaseUrl,
  getLlmTemperature,
  isLlmConfigured
} = require('../config/llm');
const { ChatGoogleGenerativeAI } = require('@langchain/google-genai');

test('LLM model prefers LLM_MODEL and falls back safely', () => {
  const previous = process.env.LLM_MODEL;
  const previousProvider = process.env.LLM_PROVIDER;
  const previousOpenAiModel = process.env.OPENAI_MODEL;
  process.env.LLM_PROVIDER = 'google';
  process.env.LLM_MODEL = 'gpt-4.1-mini';
  assert.equal(getLlmModel(), 'gpt-4.1-mini');

  if (previous === undefined) delete process.env.LLM_MODEL;
  else process.env.LLM_MODEL = previous;
  if (previousProvider === undefined) delete process.env.LLM_PROVIDER;
  else process.env.LLM_PROVIDER = previousProvider;
  if (previousOpenAiModel === undefined) delete process.env.OPENAI_MODEL;
  else process.env.OPENAI_MODEL = previousOpenAiModel;
});

test('OpenAI base URL removes chat-completions suffixes', () => {
  const previous = process.env.OPENAI_API_BASE_URL;
  process.env.OPENAI_API_BASE_URL = 'https://api.openai.com/v1/chat/completions';
  assert.equal(getOpenAiBaseUrl(), 'https://api.openai.com/v1');

  if (previous === undefined) delete process.env.OPENAI_API_BASE_URL;
  else process.env.OPENAI_API_BASE_URL = previous;
});

test('LLM configuration reports whether an API key exists', () => {
  const previous = process.env.OPENAI_API_KEY;
  const previousProvider = process.env.LLM_PROVIDER;
  process.env.LLM_PROVIDER = 'openai';
  delete process.env.OPENAI_API_KEY;
  assert.equal(isLlmConfigured(), false);

  if (previous === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = previous;
  if (previousProvider === undefined) delete process.env.LLM_PROVIDER;
  else process.env.LLM_PROVIDER = previousProvider;
});

test('Google provider uses the configured Gemini model and temperature', () => {
  const previousProvider = process.env.LLM_PROVIDER;
  const previousKey = process.env.GOOGLE_API_KEY;
  const previousModel = process.env.LLM_MODEL;
  const previousTemperature = process.env.LLM_TEMPERATURE;
  process.env.LLM_PROVIDER = 'google';
  process.env.GOOGLE_API_KEY = 'test-google-key';
  process.env.LLM_MODEL = 'gemini-3.8-flash';
  process.env.LLM_TEMPERATURE = '1.8';

  assert.equal(getLlmProvider(), 'google');
  assert.equal(getLlmModel(), 'gemini-3.8-flash');
  assert.equal(getLlmTemperature(), 1.8);
  assert.equal(isLlmConfigured(), true);
  assert.ok(createChatModel() instanceof ChatGoogleGenerativeAI);

  if (previousProvider === undefined) delete process.env.LLM_PROVIDER;
  else process.env.LLM_PROVIDER = previousProvider;
  if (previousKey === undefined) delete process.env.GOOGLE_API_KEY;
  else process.env.GOOGLE_API_KEY = previousKey;
  if (previousModel === undefined) delete process.env.LLM_MODEL;
  else process.env.LLM_MODEL = previousModel;
  if (previousTemperature === undefined) delete process.env.LLM_TEMPERATURE;
  else process.env.LLM_TEMPERATURE = previousTemperature;
});
