ALTER TABLE "questions"
  ADD COLUMN "creator_path_id" TEXT,
  ADD COLUMN "creator_path_revision" INTEGER,
  ADD COLUMN "qa_configuration_revision" INTEGER,
  ADD COLUMN "video_timestamp_seconds" INTEGER,
  ADD COLUMN "state" TEXT NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "last_activity_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

ALTER TABLE "answers"
  ADD COLUMN "is_official_answer" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "video_timestamp_seconds" INTEGER;

ALTER TABLE "questions"
  ADD CONSTRAINT "questions_state_check"
  CHECK ("state" IN ('PENDING', 'ANSWERED', 'FOLLOW_UP', 'RESOLVED', 'CLOSED')),
  ADD CONSTRAINT "questions_video_timestamp_seconds_check"
  CHECK ("video_timestamp_seconds" IS NULL OR "video_timestamp_seconds" >= 0);

ALTER TABLE "answers"
  ADD CONSTRAINT "answers_video_timestamp_seconds_check"
  CHECK ("video_timestamp_seconds" IS NULL OR "video_timestamp_seconds" >= 0),
  ADD CONSTRAINT "answers_official_creator_check"
  CHECK (NOT "is_official_answer" OR ("user_role" = 'CREATOR' AND "is_instructor"));

-- Historical CREATOR replies were created only after the Course owner check.
-- ADMIN and learner replies are deliberately not promoted to official answers.
UPDATE "answers"
SET "is_official_answer" = true
WHERE "user_role" = 'CREATOR'
  AND "is_instructor" = true
  AND "is_hidden" = false
  AND "deleted_at" IS NULL
  AND EXISTS (
    SELECT 1
    FROM "questions" AS question
    WHERE question."id" = "answers"."question_id"
      AND question."visibility" = 'COURSE'
  );

UPDATE "questions" AS question
SET "state" = CASE
      WHEN EXISTS (
        SELECT 1
        FROM "answers" AS answer
        WHERE answer."question_id" = question."id"
          AND answer."is_official_answer" = true
          AND answer."is_hidden" = false
          AND answer."deleted_at" IS NULL
      ) THEN 'ANSWERED'
      ELSE 'PENDING'
    END,
    "is_answered" = EXISTS (
      SELECT 1
      FROM "answers" AS answer
      WHERE answer."question_id" = question."id"
        AND answer."is_official_answer" = true
        AND answer."is_hidden" = false
        AND answer."deleted_at" IS NULL
    ),
    "last_activity_at" = GREATEST(
      question."created_at",
      COALESCE((
        SELECT MAX(answer."created_at")
        FROM "answers" AS answer
        WHERE answer."question_id" = question."id"
          AND answer."is_hidden" = false
          AND answer."deleted_at" IS NULL
      ), question."created_at")
    )
WHERE question."visibility" = 'COURSE';

CREATE INDEX "questions_course_id_state_last_activity_at_idx"
  ON "questions"("course_id", "state", "last_activity_at" DESC);
CREATE INDEX "questions_creator_path_id_state_last_activity_at_idx"
  ON "questions"("creator_path_id", "state", "last_activity_at" DESC);
CREATE INDEX "answers_question_id_is_official_answer_created_at_idx"
  ON "answers"("question_id", "is_official_answer", "created_at");

CREATE TABLE "creator_question_reads" (
  "id" TEXT NOT NULL,
  "creator_id" TEXT NOT NULL,
  "question_id" TEXT NOT NULL,
  "is_unread" BOOLEAN NOT NULL DEFAULT true,
  "read_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "creator_question_reads_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "creator_question_reads_creator_id_question_id_key"
  ON "creator_question_reads"("creator_id", "question_id");
CREATE INDEX "creator_question_reads_creator_id_read_at_idx"
  ON "creator_question_reads"("creator_id", "read_at");
ALTER TABLE "creator_question_reads"
  ADD CONSTRAINT "creator_question_reads_question_id_fkey"
  FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "qa_question_activities" (
  "id" TEXT NOT NULL,
  "question_id" TEXT NOT NULL,
  "actor_id" TEXT NOT NULL,
  "event_type" TEXT NOT NULL,
  "from_state" TEXT,
  "to_state" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "qa_question_activities_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "qa_question_activities_from_state_check"
    CHECK ("from_state" IS NULL OR "from_state" IN ('PENDING', 'ANSWERED', 'FOLLOW_UP', 'RESOLVED', 'CLOSED')),
  CONSTRAINT "qa_question_activities_to_state_check"
    CHECK ("to_state" IS NULL OR "to_state" IN ('PENDING', 'ANSWERED', 'FOLLOW_UP', 'RESOLVED', 'CLOSED'))
);
CREATE INDEX "qa_question_activities_question_id_created_at_idx"
  ON "qa_question_activities"("question_id", "created_at");
ALTER TABLE "qa_question_activities"
  ADD CONSTRAINT "qa_question_activities_question_id_fkey"
  FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "creator_qa_reply_templates" (
  "id" TEXT NOT NULL,
  "creator_id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "creator_qa_reply_templates_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "creator_qa_reply_templates_creator_id_updated_at_idx"
  ON "creator_qa_reply_templates"("creator_id", "updated_at");
