CREATE TABLE "creator_practice_submissions" (
    "id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "course_version_id" TEXT NOT NULL,
    "lesson_version_id" TEXT NOT NULL,
    "practice_key" TEXT NOT NULL,
    "creator_id" TEXT NOT NULL,
    "course_title" TEXT NOT NULL,
    "practice_title" TEXT NOT NULL,
    "practice_prompt" TEXT NOT NULL,
    "practice_success_criteria" JSONB NOT NULL DEFAULT '[]',
    "attempt_number" INTEGER NOT NULL DEFAULT 1,
    "text_content" TEXT,
    "link_url" TEXT,
    "request_hash" TEXT NOT NULL,
    "submission_idempotency_key" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "reviewer_id" TEXT,
    "review_notes" TEXT,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_practice_submissions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "creator_practice_submissions_submission_idempotency_key_key"
ON "creator_practice_submissions"("submission_idempotency_key");

CREATE UNIQUE INDEX "creator_practice_submissions_attempt_key"
ON "creator_practice_submissions"("enrollment_id", "course_version_id", "lesson_version_id", "practice_key", "attempt_number");

CREATE INDEX "creator_practice_submissions_course_id_status_submitted_at_id_idx"
ON "creator_practice_submissions"("course_id", "status", "submitted_at", "id");

ALTER TABLE "creator_practice_submissions"
ADD CONSTRAINT "creator_practice_submissions_enrollment_id_fkey"
FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id")
ON DELETE CASCADE ON UPDATE CASCADE;
