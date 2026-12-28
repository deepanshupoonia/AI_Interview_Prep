# AI Interview Prep

AI Interview Prep is a full-stack interview practice workspace. Students can prepare by subject, run timed AI mock interviews, save interview history, track preparation progress, upload a resume, and receive a study path based on interview performance and DSA progress.
## What It Includes

- JWT authentication, registration, profile and account settings.
- Timed mock interviews for core subjects, mixed interviews, and resume-based interviews.
- AI question generation and answer evaluation with a local fallback when an AI provider is unavailable.
- Contextual follow-up questions checked against the session's earlier prompts, per-answer feedback, and coding questions with visible test cases.
- Persistent interview sessions, questions, answers, completion scores, and interview history in PostgreSQL.
- Preparation sections for DSA, HR, OOPS, OS, and DBMS, with local completion tracking.
- Company-wise DSA question lists for Google, Arista, Amazon, Flipkart, Apple, Meesho, Intel, Nvidia, and Salesforce.
- Weakness analytics combining interview scores, subject/topic signals, and preparation-sheet progress while distinguishing missing data from zero progress.
- A persisted, structured study path that prioritizes weak topics and links back to the relevant preparation section.
- Resume upload, parsing, storage, an in-site PDF/text preview, and questions grounded in saved resume details.
- Role-protected admin dashboard for subjects, prompts, study materials, question banks, settings, and jobs.
## Project Structure

- `src/`: React and Vite frontend.
- `src/pages/`: dashboard, interview, history, analytics, resume, auth, and admin screens.
- `server/`: Express API, PostgreSQL access, authentication middleware, interview routes, DSA routes, resume routes, materials routes, and admin routes.
- `server/init.sql`: database schema and indexes. The server applies it at startup.
- `server/data/`: bundled company question data.
## Learning Recommendation Flow

1. Each submitted mock-interview answer is evaluated and stored with its subject, keywords, score, feedback, strengths, and improvements.
2. After the session is complete, analytics combines those scores with preparation-sheet progress, including DSA progress.
3. Topic and subject ratings identify weak areas and generate an ordered study path with a reason, next action, score signals, and frontend route.
4. The latest path is persisted per student in PostgreSQL and shown on the dashboard. The full breakdown remains available at `/analytics`.

## Study Material Ingestion

Study material files remain stored in private Supabase Storage. The backend can extract PDF, DOCX, TXT, and Markdown text and split it into configurable chunks using LangChain's `RecursiveCharacterTextSplitter`.

The ingestion status is stored on `study_materials` and exposed by material APIs:

- `pending`: not yet processed
- `processing`: extraction or chunking is active
- `completed`: text was extracted and chunks were generated
- `failed`: extraction or chunking failed
- `deleted`: the study material was deleted

PDF extraction preserves page numbers. DOCX and text files do not provide page numbers. Ingestion details include extracted character count and chunk count.

An administrator can re-run ingestion with:

```bash
POST /api/admin/materials/:id/ingest
```
## Running Locally

Install frontend dependencies and start Vite:
```bash
cd interview_prep_project
npm install
npm run dev
```

In a second terminal, install backend dependencies and start the API:
```bash
cd server
npm install
npm start
```

Required backend configuration includes `DATABASE_URL`, `JWT_SECRET`, and `GOOGLE_API_KEY`. Gemini is the default provider for question generation, answer evaluation, hints, and study-material embeddings. Local question and evaluation fallbacks remain available when the Google API key is unavailable.

The configured Gemini chat model is `gemini-3.8-flash` with a default temperature of `1.8`; selected interview tasks continue to use their own lower temperatures for more consistent structured outputs. RAG uses `gemini-embedding-001` with 1536 dimensions to match the existing pgvector column. `OPENAI_API_KEY` is not required with the Google providers enabled. Set `LLM_PROVIDER=openai` and `EMBEDDING_PROVIDER=openai` only if you intentionally want to use the OpenAI integrations.

## Email-Verified Signup

New signups request a six-digit email code before an account is created. The code is HMAC-hashed in PostgreSQL, expires after five minutes, permits five verification attempts, and can be resent after a 45-second cooldown. Signup, resend, verification, and login routes also have IP-based rate limits; per-email OTP attempts and resend cooldowns are enforced in PostgreSQL across backend instances. EmailJS delivers the code through the configured Gmail service; OTP generation and verification remain in this backend.

Connect Gmail in EmailJS, create a template that sends to `{{to_email}}` and includes `{{to_name}}`, `{{otp}}`, `{{expiry_minutes}}`, and `{{app_name}}`, and select server-side or hybrid API access. Configure the following in `server/.env` locally and in the backend service's environment settings for deployment:

```env
EMAILJS_SERVICE_ID=
EMAILJS_TEMPLATE_ID=
EMAILJS_PUBLIC_KEY=
EMAILJS_PRIVATE_KEY=
```

EmailJS's private key must remain on the backend; do not add it to Vite/Vercel frontend variables. `OTP_HASH_SECRET` is optional and should be a long random secret; when omitted, the existing `JWT_SECRET` is used to HMAC OTPs.

The backend applies the registration schema on startup through `server/init.sql` (`../server/init.sql` relative to this README). It creates `pending_registrations` and a case-insensitive unique index on user email. Before deploying to a database that may contain case-variant duplicate addresses, check and resolve them first:

```sql
SELECT LOWER(email), COUNT(*)
FROM users
GROUP BY LOWER(email)
HAVING COUNT(*) > 1;
```

`TRUST_PROXY_HOPS` defaults to `1` for a backend behind one trusted reverse proxy (such as Render); set it to the actual trusted proxy hop count for your deployment so IP rate limits use the right client address.

The backend supports these LLM settings:

```env
LLM_PROVIDER=google
LLM_MODEL=gemini-3.8-flash
LLM_TEMPERATURE=1.8
GOOGLE_API_KEY=
EMBEDDING_PROVIDER=google
EMBEDDING_MODEL=gemini-embedding-001
VECTOR_DIMENSIONS=1536
OPENAI_API_KEY=
OPENAI_API_BASE_URL=https://api.openai.com/v1
OPENAI_MODEL=gpt-4.1-mini
LLM_TIMEOUT_MS=30000
TOP_K=5
RAG_SIMILARITY_THRESHOLD=0.75
CHUNK_SIZE=1000
CHUNK_OVERLAP=200
```

The OpenAI settings are optional and are only used when the corresponding provider is explicitly selected. Frontend API configuration uses `VITE_API_BASE_URL` when set.

## Phase 4 Embedding Status

When `GOOGLE_API_KEY` is configured, document ingestion generates `gemini-embedding-001` embeddings in batches and stores them in Neon `document_chunks` using pgvector with 1536 dimensions. Re-ingesting a material transactionally replaces the material's previous chunks.

Set `EMBEDDING_MODEL` and `VECTOR_DIMENSIONS` only together. The selected model dimensions must match the pgvector column and the environment configuration. After switching embedding providers or models, re-ingest each active study material so its chunks are embedded in the new model's vector space; retrieval ignores chunks stored under a different embedding model.

## Phase 5 RAG Retrieval

Interview question generation and answer evaluation construct retrieval queries against Neon pgvector. Retrieval applies the authenticated user, selected subject, and optional document filters. Shared public admin materials are available to users, while private or user-owned chunks remain isolated.

Cosine similarity is used with `TOP_K` and `RAG_SIMILARITY_THRESHOLD` environment settings. Retrieved text is inserted with source filename and page metadata, and uploaded document content is explicitly marked as untrusted reference data.

## Phase 6 Persistent Interview Memory

Active interview state is reconstructed from PostgreSQL after browser refresh or backend restart. The backend exposes `GET /api/interview/:id/state` for resume operations and stores interview summaries on `interview_sessions`.

Answers are unique per question. Retried submissions return the saved result instead of creating duplicate answers. An optional `Idempotency-Key` header is also stored for retry protection.

The frontend stores the active interview ID locally and reloads the database-backed state on startup. Completed or manually ended interviews clear the resume token.

## Phase 7 Structured Interview Outputs

Initial questions, answer evaluations, and follow-up questions use reusable prompt templates and Zod schema validation through LangChain structured output. Invalid or unavailable provider responses fall back to the existing local question and evaluation logic.

Answer evaluations include score, correctness, strengths, missing points, incorrect statements, suggestions, ideal answer, follow-up recommendation, and feedback.

## Phase 8 Adaptive Interviews

The dashboard provides Normal and Adaptive interview modes. Adaptive interviews raise or lower the follow-up level based on answer scores while considering persisted history, summaries, already covered topics, and RAG context.

The `POST /api/interview/:id/hint` endpoint provides a concise hint without revealing the complete answer. Hints are stored as question metadata and returned after browser refresh.

To seed the first admin account, set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and optional `ADMIN_NAME` before starting the backend. Admin APIs are available under `/api/admin` and the UI is available at `/admin`.

## Frontend Checks

```bash
npm run lint
npm run build
```
