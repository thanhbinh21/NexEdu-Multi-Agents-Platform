-- The EnrollmentSignal model predates the versioned-course migration but its
-- table was missing from the migration history. Create the additive owner
-- table before migrations add course_version_id to it.
CREATE TABLE IF NOT EXISTS "enrollment_signals" (
  "id" TEXT NOT NULL,
  "order_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "course_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "enrollment_signals_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "enrollment_signals_order_id_key"
  ON "enrollment_signals"("order_id");
CREATE INDEX IF NOT EXISTS "enrollment_signals_course_id_idx"
  ON "enrollment_signals"("course_id");
CREATE INDEX IF NOT EXISTS "enrollment_signals_user_id_idx"
  ON "enrollment_signals"("user_id");
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'enrollment_signals_course_id_fkey'
      AND conrelid = 'enrollment_signals'::regclass
  ) THEN
    ALTER TABLE "enrollment_signals" ADD CONSTRAINT "enrollment_signals_course_id_fkey"
      FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
