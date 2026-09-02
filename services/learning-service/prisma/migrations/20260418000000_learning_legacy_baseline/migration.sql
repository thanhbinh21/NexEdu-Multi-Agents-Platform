-- Idempotent predecessor for the legacy Learning schema.
-- Existing databases already contain these objects; an empty database needs
-- them before the later additive outbox and Phase 2 migrations can run.
DO $$ BEGIN
  CREATE TYPE "FailedEventStatus" AS ENUM ('PENDING', 'RETRIED', 'RESOLVED', 'IGNORED');
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS "enrollments" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "course_id" TEXT NOT NULL,
  "order_id" TEXT NOT NULL,
  "enrolled_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "enrollments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE IF NOT EXISTS "lesson_progress" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "lesson_id" TEXT NOT NULL,
  "course_id" TEXT NOT NULL,
  "enrollment_id" TEXT,
  "is_completed" BOOLEAN NOT NULL DEFAULT false,
  "last_watched" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "lesson_progress_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "lesson_progress_enrollment_id_fkey"
    FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id")
    ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "certificates" (
  "id" TEXT NOT NULL,
  "certificate_number" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "course_id" TEXT NOT NULL,
  "enrollment_id" TEXT NOT NULL,
  "template_id" TEXT,
  "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "certificates_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "certificates_enrollment_id_fkey"
    FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id")
    ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "failed_events" (
  "id" TEXT NOT NULL,
  "topic" TEXT NOT NULL,
  "original_key" TEXT,
  "payload" JSONB NOT NULL,
  "error_message" TEXT NOT NULL,
  "retry_count" INTEGER NOT NULL DEFAULT 0,
  "status" "FailedEventStatus" NOT NULL DEFAULT 'PENDING',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "retried_at" TIMESTAMP(3),
  CONSTRAINT "failed_events_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "enrollments_order_id_key"
  ON "enrollments"("order_id");
CREATE UNIQUE INDEX IF NOT EXISTS "enrollments_user_id_course_id_key"
  ON "enrollments"("user_id", "course_id");
CREATE INDEX IF NOT EXISTS "enrollments_user_id_idx"
  ON "enrollments"("user_id");
CREATE INDEX IF NOT EXISTS "enrollments_course_id_idx"
  ON "enrollments"("course_id");

CREATE UNIQUE INDEX IF NOT EXISTS "lesson_progress_user_id_lesson_id_key"
  ON "lesson_progress"("user_id", "lesson_id");
CREATE INDEX IF NOT EXISTS "lesson_progress_user_id_idx"
  ON "lesson_progress"("user_id");
CREATE INDEX IF NOT EXISTS "lesson_progress_course_id_idx"
  ON "lesson_progress"("course_id");

CREATE UNIQUE INDEX IF NOT EXISTS "certificates_certificate_number_key"
  ON "certificates"("certificate_number");
CREATE UNIQUE INDEX IF NOT EXISTS "certificates_user_id_course_id_key"
  ON "certificates"("user_id", "course_id");
CREATE INDEX IF NOT EXISTS "certificates_user_id_issued_at_idx"
  ON "certificates"("user_id", "issued_at" DESC);
CREATE INDEX IF NOT EXISTS "certificates_course_id_idx"
  ON "certificates"("course_id");

CREATE INDEX IF NOT EXISTS "failed_events_status_idx"
  ON "failed_events"("status");
CREATE INDEX IF NOT EXISTS "failed_events_topic_idx"
  ON "failed_events"("topic");
