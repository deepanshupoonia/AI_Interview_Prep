# AI Interview Prep

AI Interview Prep is a full-stack interview practice workspace. Students can prepare by subject, run timed AI mock interviews, save interview history, track preparation progress, upload a resume, and receive a study path based on interview performance and DSA progress.
## What It Includes

- JWT authentication, registration, profile and account settings.
- Timed mock interviews for core subjects, mixed interviews, and resume-based interviews.
- AI question generation and answer evaluation with a local fallback when an AI provider is unavailable.
- Follow-up questions, per-answer scores, feedback, strengths, improvements, and coding questions with visible test cases.
- Persistent interview sessions, questions, answers, completion scores, and interview history in PostgreSQL.
- Preparation sections for DSA, HR, OOPS, OS, and DBMS, with local completion tracking.
- Company-wise DSA question lists for Google, Arista, Amazon, Flipkart, Apple, Meesho, Intel, Nvidia, and Salesforce.
- Weakness analytics combining interview scores, subject/topic signals, and preparation-sheet progress.
- A persisted, structured study path that prioritizes weak topics and links back to the relevant preparation section.
- Resume upload, parsing, storage, and resume-based interview questions.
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

Required backend configuration includes `DATABASE_URL` and `JWT_SECRET`. Set `OPENAI_API_KEY` to enable AI generation and evaluation; local question and evaluation fallbacks remain available without it. Frontend API configuration uses `VITE_API_BASE_URL` when set.

RabbitMQ is optional for local startup and is enabled when the backend has these variables:

```env
RABBITMQ_URL=amqps://username:password@host/vhost
RABBITMQ_QUEUE=interview-jobs
```

The backend connects to RabbitMQ during startup and declares the durable queue automatically. For Render, add `RABBITMQ_URL` and `RABBITMQ_QUEUE` under the backend service's environment variables. If the configured broker cannot be reached, the backend exits during startup with the connection error instead of starting without a working queue.

To seed the first admin account, set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and optional `ADMIN_NAME` before starting the backend. Admin APIs are available under `/api/admin` and the UI is available at `/admin`.

## Frontend Checks

```bash
npm run lint
npm run build
```
