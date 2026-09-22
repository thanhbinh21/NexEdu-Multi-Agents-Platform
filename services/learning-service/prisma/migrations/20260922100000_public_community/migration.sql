-- Public Community is an additive extension of the existing Q&A tables.
-- Course Q&A remains course-scoped; only rows with visibility = 'PUBLIC'
-- participate in the independent Community surface.

ALTER TABLE "questions"
  ALTER COLUMN "course_id" DROP NOT NULL,
  ALTER COLUMN "enrollment_id" DROP NOT NULL;

ALTER TABLE "questions"
  ADD COLUMN IF NOT EXISTS "kind" TEXT NOT NULL DEFAULT 'QUESTION',
  ADD COLUMN IF NOT EXISTS "visibility" TEXT NOT NULL DEFAULT 'COURSE',
  ADD COLUMN IF NOT EXISTS "topic_key" TEXT,
  ADD COLUMN IF NOT EXISTS "tags" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS "context_type" TEXT,
  ADD COLUMN IF NOT EXISTS "context_id" TEXT,
  ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "deleted_reason" TEXT,
  ADD COLUMN IF NOT EXISTS "locked_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "locked_reason" TEXT;

ALTER TABLE "answers"
  ADD COLUMN IF NOT EXISTS "deleted_at" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "deleted_reason" TEXT;

CREATE INDEX IF NOT EXISTS "questions_course_id_visibility_created_at_idx"
  ON "questions"("course_id", "visibility", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "questions_topic_key_created_at_idx"
  ON "questions"("topic_key", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "questions_context_type_context_id_created_at_idx"
  ON "questions"("context_type", "context_id", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "community_reports" (
  "id" TEXT NOT NULL,
  "question_id" TEXT NOT NULL,
  "answer_id" TEXT,
  "reporter_id" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "resolved_by_id" TEXT,
  "resolved_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_reports_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "community_reports_question_id_fkey"
    FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "community_moderation_actions" (
  "id" TEXT NOT NULL,
  "question_id" TEXT NOT NULL,
  "actor_id" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "community_moderation_actions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "community_moderation_actions_question_id_fkey"
    FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "community_reports_status_created_at_idx"
  ON "community_reports"("status", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "community_reports_question_id_created_at_idx"
  ON "community_reports"("question_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "community_reports_answer_id_created_at_idx"
  ON "community_reports"("answer_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "community_moderation_actions_question_id_created_at_idx"
  ON "community_moderation_actions"("question_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "community_moderation_actions_actor_id_created_at_idx"
  ON "community_moderation_actions"("actor_id", "created_at" DESC);
