const test = require('node:test');
const assert = require('node:assert/strict');
const { isRepeatedQuestion, questionSimilarity } = require('../services/questionSimilarityService');

test('question similarity catches a repeated follow-up with altered wording', () => {
  const earlier = 'What edge cases can break a binary search implementation, and how would you avoid an infinite loop?';
  const repeated = 'Walk me through the edge cases that can break binary search and explain how to avoid an infinite loop.';

  assert.ok(questionSimilarity(earlier, repeated) >= 0.62);
  assert.equal(isRepeatedQuestion(repeated, [earlier]), true);
});

test('question similarity allows a distinct question about the same broad subject', () => {
  const earlier = 'What are the differences between clustered and non-clustered database indexes?';
  const distinct = 'How would you measure the effect of adding an index on write latency?';

  assert.equal(isRepeatedQuestion(distinct, [earlier]), false);
});

test('empty or non-substantive candidate questions are rejected', () => {
  assert.equal(isRepeatedQuestion('', []), true);
  assert.equal(isRepeatedQuestion('Why?', []), true);
});
