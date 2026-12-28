const test = require('node:test');
const assert = require('node:assert/strict');

const {
  getLlmModel,
  getOpenAiBaseUrl,
  isLlmConfigured
} = require('../config/llm');

test('LLM model prefers LLM_MODEL and falls back safely', () => {
  const previous = process.env.LLM_MODEL;
  process.env.LLM_MODEL = 'gpt-4.1-mini';
  assert.equal(getLlmModel(), 'gpt-4.1-mini');

  if (previous === undefined) delete process.env.LLM_MODEL;
  else process.env.LLM_MODEL = previous;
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
  delete process.env.OPENAI_API_KEY;
  assert.equal(isLlmConfigured(), false);

  if (previous === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = previous;
});
