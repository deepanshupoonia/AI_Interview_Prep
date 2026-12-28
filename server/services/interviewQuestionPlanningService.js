const CORE_SUBJECTS = ['OOP', 'OS', 'DBMS', 'DSA'];

const countCoreQuestions = (interviewType, counts) => {
  if (interviewType === 'Resume-Based') return 0;
  return CORE_SUBJECTS.reduce((total, subject) => total + counts[subject], 0);
};

module.exports = { countCoreQuestions };
