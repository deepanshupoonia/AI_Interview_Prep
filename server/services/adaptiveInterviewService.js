const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];

const adaptLevel = (baseLevel, score) => {
  const baseIndex = LEVELS.indexOf(baseLevel);
  if (baseIndex === -1) return 'Intermediate';

  if (score >= 9 && baseIndex < LEVELS.length - 1) {
    return LEVELS[baseIndex + 1];
  }
  if (score <= 4 && baseIndex > 0) {
    return LEVELS[baseIndex - 1];
  }
  return baseLevel;
};

const getCoveredTopics = (history) => {
  const topics = new Set();
  for (const row of history) {
    String(row.question_text || '')
      .split(/[,?.;]/)
      .map((part) => part.trim().toLowerCase())
      .filter((part) => part.length >= 4 && part.length <= 40)
      .slice(0, 3)
      .forEach((part) => topics.add(part));
  }
  return [...topics];
};

const buildAdaptiveContext = ({ baseLevel, score, history, summary, currentSubject }) => {
  const level = adaptLevel(baseLevel, score);
  const direction = level !== baseLevel
    ? `Adapt difficulty from ${baseLevel} to ${level}.`
    : `Maintain ${level} difficulty.`;

  return [
    direction,
    `Current subject: ${currentSubject || 'General'}.`,
    `Conversation summary: ${summary || 'No summary available yet.'}`,
    `Avoid these already covered topics or concepts: ${getCoveredTopics(history).join(', ') || 'None yet.'}`
  ].join('\n');
};

module.exports = {
  adaptLevel,
  getCoveredTopics,
  buildAdaptiveContext
};
