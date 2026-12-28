const STOP_WORDS = new Set([
  'a', 'about', 'after', 'an', 'and', 'are', 'as', 'at', 'be', 'can', 'could',
  'describe', 'discussed', 'do', 'explain', 'for', 'from', 'go', 'how', 'if', 'in',
  'into', 'is', 'it', 'level', 'let', 'me', 'mentioned', 'of', 'on', 'or', 'please',
  'share', 'suppose', 'that', 'the', 'their', 'this', 'through', 'to', 'today',
  'walk', 'what', 'when', 'where', 'which', 'why', 'with', 'would', 'you', 'your'
]);

const questionTokens = (question) => String(question || '')
  .toLowerCase()
  .replace(/[^a-z0-9+#.]+/g, ' ')
  .split(/\s+/)
  .filter((token) => token.length > 2 && !STOP_WORDS.has(token));

const questionSimilarity = (first, second) => {
  const firstTokens = new Set(questionTokens(first));
  const secondTokens = new Set(questionTokens(second));
  if (!firstTokens.size || !secondTokens.size) return 0;

  const shared = [...firstTokens].filter((token) => secondTokens.has(token)).length;
  return shared / (firstTokens.size + secondTokens.size - shared);
};

const isRepeatedQuestion = (candidate, previousQuestions, threshold = 0.62) => {
  const normalizedCandidate = questionTokens(candidate).join(' ');
  if (!normalizedCandidate) return true;

  return previousQuestions.some((previous) => {
    const normalizedPrevious = questionTokens(previous).join(' ');
    return normalizedCandidate === normalizedPrevious
      || questionSimilarity(candidate, previous) >= threshold;
  });
};

module.exports = { isRepeatedQuestion, questionSimilarity };
