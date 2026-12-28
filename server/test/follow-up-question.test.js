const test = require('node:test');
const assert = require('node:assert/strict');
const { getFollowUpFocus } = require('../services/followUpQuestionService');
const { isRepeatedQuestion } = require('../services/questionSimilarityService');

test('fallback follow-up targets a gap in the evaluated answer', () => {
  const followUp = getFollowUpFocus({
    question: { subject: 'DSA' },
    evaluation: { missing_points: ['the loop invariant'] }
  });

  assert.match(followUp.prompt, /loop invariant/);
});

test('fallback avoids the repeated generic complexity prompt and prior follow-ups', () => {
  const repeated = 'You discussed complexity. Can you justify the time and space complexity, including best, average, and worst cases where they differ?';
  const followUp = getFollowUpFocus({
    question: { subject: 'DSA' },
    evaluation: { missing_points: [], improvements: [] },
    previousQuestions: [repeated]
  });

  assert.ok(followUp);
  assert.equal(isRepeatedQuestion(followUp.prompt, [repeated]), false);
  assert.notEqual(followUp.prompt, repeated);
});
