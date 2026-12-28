const { isRepeatedQuestion } = require('./questionSimilarityService');

const FALLBACK_QUESTIONS = {
  OOP: [
    'Which part of this design is most likely to change as requirements grow, and how would you isolate that change?',
    'How would you extend this design with a second implementation without changing existing callers?',
    'What invariant should this design enforce, and which component should own it?'
  ],
  OS: [
    'What concurrency interleaving could break this behavior, and how would you prevent it?',
    'What resource could become the bottleneck under concurrent load, and how would you detect it?',
    'If this operation failed midway, how should the system recover safely?'
  ],
  DBMS: [
    'What invariant must hold if two transactions update this data at the same time, and how would you enforce it?',
    'How would you validate that this query or schema still performs well as the data grows?',
    'What consistency trade-off would matter most for this design, and why?'
  ],
  DSA: [
    'Which boundary input is most likely to break the approach you described, and how would you handle it?',
    'What invariant should remain true at each step of your algorithm, and how would you verify it?',
    'What input pattern would make this approach do the most work?'
  ],
  RESUME: [
    'What measurable result best demonstrates your personal impact on this work?',
    'Which decision would you make differently if you repeated this project, and why?',
    'What alternative did you consider, and why did you choose your approach?'
  ],
  DEFAULT: [
    'What assumption in your answer would you validate first, and how would you test it?',
    'What trade-off matters most in the approach you described, and why?',
    'What concrete scenario would cause you to change your approach?'
  ]
};

const getFollowUpFocus = ({ question, evaluation, previousQuestions = [] }) => {
  const uncoveredPoints = [
    ...(Array.isArray(evaluation?.missing_points) ? evaluation.missing_points : []),
    ...(Array.isArray(evaluation?.improvements) ? evaluation.improvements : [])
  ].filter((point) => typeof point === 'string' && point.trim());

  const targetedQuestions = uncoveredPoints.slice(0, 3).map((point) => ({
    prompt: `Your answer did not address ${point.trim()}. How does it affect the specific question you answered?`,
    keywords: ['missing point', 'reasoning', 'application']
  }));
  const subjectQuestions = FALLBACK_QUESTIONS[question?.subject] || FALLBACK_QUESTIONS.DEFAULT;
  const startIndex = Math.floor(Math.random() * subjectQuestions.length);
  const rotatedQuestions = [
    ...subjectQuestions.slice(startIndex),
    ...subjectQuestions.slice(0, startIndex)
  ].map((prompt) => ({ prompt, keywords: [] }));

  return [...targetedQuestions, ...rotatedQuestions]
    .find(({ prompt }) => !isRepeatedQuestion(prompt, previousQuestions)) || null;
};

module.exports = { getFollowUpFocus };
