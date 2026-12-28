const { z } = require('zod');

const evaluationSchema = z.object({
  score: z.number().min(1).max(10),
  correctness: z.string(),
  strengths: z.array(z.string()).default([]),
  missing_points: z.array(z.string()).default([]),
  incorrect_statements: z.array(z.string()).default([]),
  suggestions: z.array(z.string()).default([]),
  ideal_answer: z.string().default(''),
  follow_up_recommended: z.boolean(),
  feedback: z.string()
});

const initialQuestionSchema = z.object({
  questions: z.array(z.object({
    subject: z.enum(['OOP', 'OS', 'DBMS', 'DSA']),
    subtopic: z.string(),
    questionText: z.string().min(10),
    keywords: z.array(z.string()).default([]),
    questionType: z.enum(['text', 'coding']).default('text')
  })).min(1)
});

const followUpSchema = z.object({
  questionText: z.string().min(10),
  keywords: z.array(z.string()).default([])
});

const hintSchema = z.object({
  hint: z.string().min(5)
});

module.exports = {
  evaluationSchema,
  initialQuestionSchema,
  followUpSchema,
  hintSchema
};
