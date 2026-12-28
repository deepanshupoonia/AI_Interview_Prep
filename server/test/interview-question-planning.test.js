const test = require('node:test');
const assert = require('node:assert/strict');
const { countCoreQuestions } = require('../services/interviewQuestionPlanningService');

const counts = { OOP: 2, OS: 2, DBMS: 2, DSA: 2 };

test('resume-based interviews do not count hidden core-subject questions', () => {
  assert.equal(countCoreQuestions('Resume-Based', counts), 0);
});

test('core and mixed interviews retain their selected core-subject question count', () => {
  assert.equal(countCoreQuestions('Core Subjects', counts), 8);
  assert.equal(countCoreQuestions('Mixed', counts), 8);
});
