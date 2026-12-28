# Database Schema Reference

Source: `server/init.sql`. This document describes the tables declared by the
project schema; it does not connect to or inspect a live database.

**Legend:** PK = primary key, FK = foreign key, UQ = unique, `NULL` means nullable.
Unspecified defaults are not declared in the schema.

## Accounts and interviews

### `users`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | `SERIAL` | PK |
| `name` | `VARCHAR(100)` | NULL |
| `email` | `VARCHAR(255)` | NOT NULL, UQ |
| `password_hash` | `VARCHAR(255)` | NOT NULL |
| `role` | `VARCHAR(20)` | NOT NULL, default `'student'` |
| `status` | `VARCHAR(20)` | NOT NULL, default `'active'` |
| `created_at` | `TIMESTAMP` | default `NOW()` |

### `interviews`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | `SERIAL` | PK |
| `user_id` | `INT` | FK → `users.id`, NULL |
| `type` | `VARCHAR(50)` | NULL |
| `score` | `DECIMAL(4,2)` | NULL |
| `status` | `VARCHAR(20)` | default `'active'` |
| `created_at` | `TIMESTAMP` | default `NOW()` |

### `interview_sessions`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | `SERIAL` | PK |
| `user_id` | `INT` | NOT NULL, FK → `users.id` ON DELETE CASCADE |
| `interview_id` | `INT` | FK → `interviews.id` ON DELETE SET NULL |
| `type` | `VARCHAR(50)` | default `'Mixed'` |
| `level` | `VARCHAR(30)` | NOT NULL |
| `status` | `VARCHAR(20)` | default `'active'` |
| `total_questions` | `INT` | NOT NULL, default `0` |
| `average_score` | `DECIMAL(4,2)` | NULL |
| `started_at` | `TIMESTAMP` | default `NOW()` |
| `completed_at` | `TIMESTAMP` | NULL |

### `interview_questions`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | `SERIAL` | PK |
| `session_id` | `INT` | NOT NULL, FK → `interview_sessions.id` ON DELETE CASCADE |
| `subject` | `VARCHAR(30)` | NOT NULL |
| `subject_label` | `VARCHAR(100)` | NULL |
| `question_text` | `TEXT` | NOT NULL |
| `level` | `VARCHAR(30)` | NULL |
| `position` | `INT` | NOT NULL |
| `keywords` | `JSONB` | default `'[]'` |
| `created_at` | `TIMESTAMP` | default `NOW()` |

### `interview_answers`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | `SERIAL` | PK |
| `question_id` | `INT` | NOT NULL, FK → `interview_questions.id` ON DELETE CASCADE |
| `user_id` | `INT` | NOT NULL, FK → `users.id` ON DELETE CASCADE |
| `answer_text` | `TEXT` | NOT NULL |
| `score` | `DECIMAL(4,2)` | NOT NULL |
| `feedback` | `TEXT` | NULL |
| `strengths` | `JSONB` | default `'[]'` |
| `improvements` | `JSONB` | default `'[]'` |
| `answered_at` | `TIMESTAMP` | default `NOW()` |

## Recommendations and resumes

### `learning_recommendations`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | `SERIAL` | PK |
| `user_id` | `INT` | NOT NULL, UQ, FK → `users.id` ON DELETE CASCADE |
| `summary` | `TEXT` | NOT NULL |
| `study_path` | `JSONB` | NOT NULL, default `'[]'` |
| `source_session_id` | `INT` | FK → `interview_sessions.id` ON DELETE SET NULL |
| `updated_at` | `TIMESTAMP` | default `NOW()` |

### `resumes`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | `SERIAL` | PK |
| `user_id` | `INT` | NOT NULL, UQ, FK → `users.id` ON DELETE CASCADE |
| `file_name` | `VARCHAR(255)` | NOT NULL |
| `mime_type` | `VARCHAR(120)` | NULL |
| `file_data` | `BYTEA` | NULL; retained for migration compatibility |
| `raw_text` | `TEXT` | NULL |
| `parsed` | `JSONB` | default `'{}'` |
| `created_at` | `TIMESTAMP` | default `NOW()` |
| `updated_at` | `TIMESTAMP` | default `NOW()` |
| `storage_path` | `TEXT` | NULL; added by `ALTER TABLE` |
| `file_size` | `BIGINT` | NULL; added by `ALTER TABLE` |

## Subjects, prompts, and study content

### `questions`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | `SERIAL` | PK |
| `category` | `VARCHAR(50)` | NULL |
| `question_text` | `TEXT` | NULL |

### `subjects`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | `SERIAL` | PK |
| `slug` | `VARCHAR(80)` | NOT NULL, UQ |
| `name` | `VARCHAR(120)` | NOT NULL |
| `description` | `TEXT` | NULL |
| `icon` | `VARCHAR(40)` | NULL |
| `display_order` | `INT` | NOT NULL, default `0` |
| `difficulties` | `JSONB` | NOT NULL, default `["Beginner","Intermediate","Advanced"]` |
| `status` | `VARCHAR(20)` | NOT NULL, default `'active'` |
| `created_at` | `TIMESTAMP` | default `NOW()` |
| `updated_at` | `TIMESTAMP` | default `NOW()` |

### `subject_prompt_versions`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | `SERIAL` | PK |
| `subject_id` | `INT` | NOT NULL, FK → `subjects.id` ON DELETE CASCADE |
| `prompt_type` | `VARCHAR(30)` | NOT NULL |
| `version_number` | `INT` | NOT NULL |
| `content` | `TEXT` | NOT NULL |
| `is_active` | `BOOLEAN` | NOT NULL, default `TRUE` |
| `created_by` | `INT` | FK → `users.id` ON DELETE SET NULL |
| `created_at` | `TIMESTAMP` | default `NOW()` |
| `updated_at` | `TIMESTAMP` | default `NOW()` |

**Additional constraint:** UNIQUE (`subject_id`, `prompt_type`, `version_number`).

### `subject_settings`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | `SERIAL` | PK |
| `subject_id` | `INT` | NOT NULL, UQ, FK → `subjects.id` ON DELETE CASCADE |
| `max_questions` | `INT` | NOT NULL, default `5` |
| `time_limit_minutes` | `INT` | NOT NULL, default `30` |
| `difficulty_distribution` | `JSONB` | NOT NULL, default `{"Beginner":30,"Intermediate":50,"Advanced":20}` |
| `ai_model` | `VARCHAR(80)` | NOT NULL, default `'gpt-5.4-mini'` |
| `temperature` | `NUMERIC(3,2)` | NOT NULL, default `0.70` |
| `retrieval_settings` | `JSONB` | NOT NULL, default `{"topK":5,"similarityThreshold":0.75}` |
| `updated_at` | `TIMESTAMP` | default `NOW()` |

### `study_materials`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | `SERIAL` | PK |
| `subject_id` | `INT` | NOT NULL, FK → `subjects.id` ON DELETE CASCADE |
| `topic` | `VARCHAR(120)` | NOT NULL, default `'General'` |
| `subtopic` | `VARCHAR(120)` | NOT NULL, default `'General'` |
| `title` | `VARCHAR(255)` | NOT NULL |
| `description` | `TEXT` | NULL |
| `material_type` | `VARCHAR(40)` | NOT NULL |
| `tags` | `JSONB` | NOT NULL, default `'[]'` |
| `difficulty` | `VARCHAR(30)` | NOT NULL, default `'Intermediate'` |
| `visibility` | `VARCHAR(20)` | NOT NULL, default `'private'` |
| `storage_key` | `TEXT` | NULL |
| `source_url` | `TEXT` | NULL |
| `mime_type` | `VARCHAR(120)` | NULL |
| `status` | `VARCHAR(20)` | NOT NULL, default `'active'` |
| `job_status` | `VARCHAR(20)` | NOT NULL, default `'pending'` |
| `embedding_status` | `VARCHAR(20)` | NOT NULL, default `'pending'` |
| `created_at` | `TIMESTAMP` | default `NOW()` |
| `updated_at` | `TIMESTAMP` | default `NOW()` |

### `question_bank`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | `SERIAL` | PK |
| `subject_id` | `INT` | NOT NULL, FK → `subjects.id` ON DELETE CASCADE |
| `question_text` | `TEXT` | NOT NULL |
| `difficulty` | `VARCHAR(30)` | NOT NULL, default `'Intermediate'` |
| `topic` | `VARCHAR(120)` | NULL |
| `tags` | `JSONB` | NOT NULL, default `'[]'` |
| `answer_hint` | `TEXT` | NULL |
| `status` | `VARCHAR(20)` | NOT NULL, default `'active'` |
| `bulk_source` | `VARCHAR(120)` | NULL |
| `created_at` | `TIMESTAMP` | default `NOW()` |
| `updated_at` | `TIMESTAMP` | default `NOW()` |

### `admin_jobs`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | `SERIAL` | PK |
| `job_type` | `VARCHAR(60)` | NOT NULL |
| `status` | `VARCHAR(20)` | NOT NULL, default `'pending'` |
| `related_entity_type` | `VARCHAR(60)` | NULL |
| `related_entity_id` | `INT` | NULL |
| `payload` | `JSONB` | NOT NULL, default `'{}'` |
| `attempts` | `INT` | NOT NULL, default `0` |
| `last_error` | `TEXT` | NULL |
| `created_at` | `TIMESTAMP` | default `NOW()` |
| `updated_at` | `TIMESTAMP` | default `NOW()` |
| `completed_at` | `TIMESTAMP` | NULL |

## DSA questions

### `leetcode_questions`

| Column | Type | Constraints / default |
|---|---|---|
| `id` | `SERIAL` | PK |
| `leetcode_id` | `INT` | NOT NULL, UQ |
| `title` | `VARCHAR(255)` | NOT NULL |
| `acceptance` | `VARCHAR(20)` | NULL |
| `difficulty` | `VARCHAR(20)` | NULL |
| `problem_url` | `TEXT` | NOT NULL |
| `created_at` | `TIMESTAMP` | default `NOW()` |
| `updated_at` | `TIMESTAMP` | default `NOW()` |

### Company question tables

The following **nine tables share the same schema**:
`google_questions`, `amazon_questions`, `arista_questions`,
`flipkart_questions`, `apple_questions`, `meesho_questions`, `intel_questions`,
`nvidia_questions`, and `salesforce_questions`.

| Column | Type | Constraints / default |
|---|---|---|
| `question_id` | `INT` | PK, FK → `leetcode_questions.id` ON DELETE CASCADE |
| `priority_order` | `INT` | NOT NULL |
| `frequency` | `DECIMAL(12,8)` | NULL |
| `created_at` | `TIMESTAMP` | default `NOW()` |
| `updated_at` | `TIMESTAMP` | default `NOW()` |

## Relationships at a glance

| Parent | Child | Relationship |
|---|---|---|
| `users` | `interview_sessions` | One user can have many sessions |
| `interviews` | `interview_sessions` | Session reference; set to NULL if interview is deleted |
| `interview_sessions` | `interview_questions` | One session has many questions |
| `interview_questions` | `interview_answers` | A question can have saved answer rows |
| `users` | `interview_answers` | Answers belong to a user |
| `users` | `resumes` | At most one resume per user |
| `users` | `learning_recommendations` | At most one recommendation record per user |
| `subjects` | `subject_prompt_versions` | A subject can have multiple prompt versions |
| `subjects` | `subject_settings` | At most one settings row per subject |
| `subjects` | `study_materials` | A subject can have many materials |
| `subjects` | `question_bank` | A subject can have many bank questions |
| `leetcode_questions` | Company question tables | A LeetCode problem can appear for multiple companies |

**Note:** `embedding_status` and `retrieval_settings` fields exist in the schema,
but their presence alone does not mean vector embeddings or RAG retrieval are
implemented.
