const test = require('node:test');
const assert = require('node:assert/strict');

const { normalizeText, extractText } = require('../services/textExtractionService');
const { splitTextIntoChunks, splitPagesIntoChunks } = require('../services/textChunkingService');
const {
  getEmbeddingConfig,
  getEmbeddingProvider,
  createEmbeddingModel,
  isEmbeddingConfigured
} = require('../services/embeddingService');
const { GoogleGenerativeAIEmbeddings } = require('@langchain/google-genai');
const { toVectorLiteral } = require('../services/vectorStoreService');
const {
  getTopK,
  getSimilarityThreshold,
  formatRetrievedContext
} = require('../services/retrievalService');
const {
  formatConversationHistory
} = require('../services/conversationMemoryService');
const {
  evaluationSchema,
  initialQuestionSchema,
  followUpSchema
} = require('../schemas/interviewSchemas');
const {
  adaptLevel,
  getCoveredTopics,
  buildAdaptiveContext
} = require('../services/adaptiveInterviewService');

test('normalizeText cleans whitespace', () => {
  assert.equal(
    normalizeText('  Process\n\n\nScheduling   page  '),
    'Process\n\nScheduling page'
  );
});

test('text extraction rejects an empty text document', async () => {
  await assert.rejects(
    extractText({ buffer: Buffer.alloc(0), mimeType: 'text/plain', fileName: 'empty.txt' }),
    /No extractable text/
  );
});

test('text extraction rejects invalid PDF data', async () => {
  await assert.rejects(
    extractText({ buffer: Buffer.from('not a pdf'), mimeType: 'application/pdf', fileName: 'invalid.pdf' }),
    /PDF|pdf|Invalid|invalid/
  );
});

test('recursive chunking preserves metadata and chunk indexes', async () => {
  const previousSize = process.env.CHUNK_SIZE;
  const previousOverlap = process.env.CHUNK_OVERLAP;
  process.env.CHUNK_SIZE = '80';
  process.env.CHUNK_OVERLAP = '20';

  const chunks = await splitTextIntoChunks({
    text: 'Indexing improves database query performance. B-trees organize sorted keys. Transactions preserve consistency.',
    metadata: { userId: 12, documentId: 34, subject: 'dbms', filename: 'notes.pdf' }
  });

  assert.ok(chunks.length >= 1);
  assert.equal(chunks[0].chunkIndex, 0);
  assert.equal(chunks[0].metadata.documentId, 34);
  assert.equal(chunks[0].metadata.subject, 'dbms');
  assert.equal(chunks[0].metadata.filename, 'notes.pdf');

  if (previousSize === undefined) delete process.env.CHUNK_SIZE;
  else process.env.CHUNK_SIZE = previousSize;
  if (previousOverlap === undefined) delete process.env.CHUNK_OVERLAP;
  else process.env.CHUNK_OVERLAP = previousOverlap;
});

test('page-aware chunking uses global indexes', async () => {
  const chunks = await splitPagesIntoChunks({
    pages: [
      { pageNumber: 1, text: 'A short first page.' },
      { pageNumber: 2, text: 'A short second page.' }
    ],
    metadata: { documentId: 7, subject: 'os', filename: 'os.pdf' }
  });

  assert.equal(chunks.length, 2);
  assert.deepEqual(chunks.map((chunk) => chunk.chunkIndex), [0, 1]);
  assert.deepEqual(chunks.map((chunk) => chunk.metadata.pageNumber), [1, 2]);
});

test('Gemini embeddings use a 1536-dimensional retrieval vector', () => {
  const previousModel = process.env.EMBEDDING_MODEL;
  const previousDimensions = process.env.VECTOR_DIMENSIONS;
  const previousProvider = process.env.EMBEDDING_PROVIDER;
  const previousKey = process.env.GOOGLE_API_KEY;
  process.env.EMBEDDING_PROVIDER = 'google';
  process.env.GOOGLE_API_KEY = 'test-google-key';
  process.env.EMBEDDING_MODEL = 'gemini-embedding-001';
  process.env.VECTOR_DIMENSIONS = '1536';

  assert.equal(getEmbeddingProvider(), 'google');
  assert.equal(getEmbeddingConfig().model, 'gemini-embedding-001');
  assert.equal(getEmbeddingConfig().dimensions, 1536);
  assert.ok(createEmbeddingModel() instanceof GoogleGenerativeAIEmbeddings);
  assert.ok(createEmbeddingModel('RETRIEVAL_QUERY') instanceof GoogleGenerativeAIEmbeddings);

  if (previousModel === undefined) delete process.env.EMBEDDING_MODEL;
  else process.env.EMBEDDING_MODEL = previousModel;
  if (previousDimensions === undefined) delete process.env.VECTOR_DIMENSIONS;
  else process.env.VECTOR_DIMENSIONS = previousDimensions;
  if (previousProvider === undefined) delete process.env.EMBEDDING_PROVIDER;
  else process.env.EMBEDDING_PROVIDER = previousProvider;
  if (previousKey === undefined) delete process.env.GOOGLE_API_KEY;
  else process.env.GOOGLE_API_KEY = previousKey;
});

test('vector literals use pgvector array syntax', () => {
  assert.equal(toVectorLiteral([0.25, -1, 3]), '[0.25,-1,3]');
});

test('embedding configuration requires an API key', () => {
  const previousKey = process.env.OPENAI_API_KEY;
  const previousProvider = process.env.EMBEDDING_PROVIDER;
  process.env.EMBEDDING_PROVIDER = 'openai';
  delete process.env.OPENAI_API_KEY;
  assert.equal(isEmbeddingConfigured(), false);
  if (previousKey === undefined) delete process.env.OPENAI_API_KEY;
  else process.env.OPENAI_API_KEY = previousKey;
  if (previousProvider === undefined) delete process.env.EMBEDDING_PROVIDER;
  else process.env.EMBEDDING_PROVIDER = previousProvider;
});

test('retrieval settings use safe defaults', () => {
  const previousTopK = process.env.TOP_K;
  const previousThreshold = process.env.RAG_SIMILARITY_THRESHOLD;
  delete process.env.TOP_K;
  delete process.env.RAG_SIMILARITY_THRESHOLD;

  assert.equal(getTopK(), 5);
  assert.equal(getSimilarityThreshold(), 0.75);

  if (previousTopK === undefined) delete process.env.TOP_K;
  else process.env.TOP_K = previousTopK;
  if (previousThreshold === undefined) delete process.env.RAG_SIMILARITY_THRESHOLD;
  else process.env.RAG_SIMILARITY_THRESHOLD = previousThreshold;
});

test('retrieved context includes source metadata', () => {
  const context = formatRetrievedContext([
    {
      documentTitle: 'DBMS Notes',
      metadata: { pageNumber: 4 },
      text: 'A B+ tree stores keys and pointers.'
    }
  ]);

  assert.match(context, /Source 1/);
  assert.match(context, /DBMS Notes/);
  assert.match(context, /page 4/);
  assert.match(context, /B\+ tree/);
});

test('conversation history format preserves question, answer, and score', () => {
  const text = formatConversationHistory([
    {
      position: 1,
      question_text: 'What is indexing?',
      answer_text: 'It improves lookup speed.',
      score: 8,
      feedback: 'Clear and relevant.'
    }
  ]);

  assert.match(text, /Question 1: What is indexing/);
  assert.match(text, /Candidate answer: It improves lookup speed/);
  assert.match(text, /Evaluation score: 8\/10/);
});

test('evaluation schema validates and rejects out-of-range scores', () => {
  const parsed = evaluationSchema.parse({
    score: 8,
    correctness: 'Mostly correct',
    strengths: ['Clear explanation'],
    missing_points: [],
    incorrect_statements: [],
    suggestions: [],
    ideal_answer: 'Indexing improves lookup speed.',
    follow_up_recommended: true,
    feedback: 'Strong answer.'
  });
  assert.equal(parsed.score, 8);
  assert.throws(() => evaluationSchema.parse({
    ...parsed,
    score: 11
  }));
});

test('initial question schema validates supported subjects', () => {
  const parsed = initialQuestionSchema.parse({
    questions: [{
      subject: 'DBMS',
      subtopic: 'Indexing',
      questionText: 'How does a B+ tree improve range queries?',
      keywords: ['b+ tree', 'range'],
      questionType: 'text'
    }]
  });
  assert.equal(parsed.questions[0].subject, 'DBMS');
});

test('follow-up schema requires a substantive question', () => {
  assert.throws(() => followUpSchema.parse({ questionText: 'Why?', keywords: [] }));
  assert.equal(followUpSchema.parse({
    questionText: 'How would indexing affect write performance?',
    keywords: ['index', 'write']
  }).keywords.length, 2);
});

test('adaptive level increases on excellent answers', () => {
  assert.equal(adaptLevel('Beginner', 9), 'Intermediate');
  assert.equal(adaptLevel('Advanced', 9), 'Advanced');
});

test('adaptive level decreases on weak answers', () => {
  assert.equal(adaptLevel('Advanced', 4), 'Intermediate');
  assert.equal(adaptLevel('Beginner', 3), 'Beginner');
});

test('adaptive context includes summary and covered topics', () => {
  const context = buildAdaptiveContext({
    baseLevel: 'Intermediate',
    score: 8,
    history: [{ question_text: 'Explain database indexing and B-trees.' }],
    summary: 'Candidate understands indexing basics.',
    currentSubject: 'DBMS'
  });

  assert.match(context, /Maintain Intermediate difficulty/);
  assert.match(context, /Candidate understands indexing basics/);
  assert.match(context, /DBMS/);
  assert.ok(getCoveredTopics([{ question_text: 'Explain database indexing and B-trees.' }]).length > 0);
});
