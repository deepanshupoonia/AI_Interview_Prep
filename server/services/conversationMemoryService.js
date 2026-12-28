const pool = require('../db');

const loadConversationHistory = async (sessionId, userId, limit = 12) => {
  const result = await pool.query(
    `SELECT q.id AS question_id,
            q.question_text,
            q.position,
            q.subject,
            a.answer_text,
            a.score,
            a.feedback,
            a.strengths,
            a.improvements,
            a.missing_points,
            a.incorrect_statements,
            a.suggestions,
            a.ideal_answer,
            a.follow_up_recommended,
            q.created_at
     FROM interview_questions q
     LEFT JOIN interview_answers a
       ON a.question_id = q.id
      AND a.user_id = $2
     WHERE q.session_id = $1
     ORDER BY q.position ASC, q.id ASC
     LIMIT $3`,
    [sessionId, userId, Number(limit)]
  );

  return result.rows;
};

const loadSessionSummary = async (sessionId, userId) => {
  const result = await pool.query(
    `SELECT summary
     FROM interview_sessions
     WHERE id = $1 AND user_id = $2`,
    [sessionId, userId]
  );
  return result.rows[0]?.summary || '';
};

const formatConversationHistory = (history) => history.map((row) => [
  `Question ${row.position}: ${row.question_text}`,
  row.answer_text
    ? `Candidate answer: ${row.answer_text}\nEvaluation score: ${row.score}/10\nFeedback: ${row.feedback || ''}`
    : 'Candidate answer: not submitted yet'
].join('\n')).join('\n\n');

const updateSessionSummary = async (sessionId, userId, summary) => {
  await pool.query(
    `UPDATE interview_sessions
     SET summary = $1,
         summary_updated_at = NOW(),
         updated_at = NOW()
     WHERE id = $2 AND user_id = $3`,
    [summary, sessionId, userId]
  );
};

module.exports = {
  loadConversationHistory,
  loadSessionSummary,
  formatConversationHistory,
  updateSessionSummary
};
