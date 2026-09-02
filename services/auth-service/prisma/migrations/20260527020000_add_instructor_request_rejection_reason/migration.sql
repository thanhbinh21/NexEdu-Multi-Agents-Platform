-- The instructor request model predates this migration in some environments,
-- but the original init migration did not create its table. Keep this repair
-- idempotent so a clean database can reach the current schema as well.
CREATE TABLE IF NOT EXISTS "instructor_requests" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "phone" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "date_of_birth" TIMESTAMP(3),
    "address" TEXT,
    "expertise" TEXT NOT NULL,
    "specialization" TEXT NOT NULL,
    "experience_years" INTEGER NOT NULL,
    "current_job" TEXT,
    "bio" TEXT NOT NULL,
    "github" TEXT,
    "linkedin" TEXT,
    "website" TEXT,
    "youtube" TEXT,
    "cv_file" TEXT,
    "certificate_file" TEXT,
    "identity_card" TEXT,
    "avatar" TEXT,
    "course_title" TEXT NOT NULL,
    "course_category" TEXT NOT NULL,
    "course_description" TEXT NOT NULL,
    "target_students" TEXT,
    "status" TEXT NOT NULL DEFAULT 'pending',
    "reviewed_by" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "instructor_requests_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "instructor_requests_user_id_idx"
  ON "instructor_requests"("user_id");
CREATE INDEX IF NOT EXISTS "instructor_requests_status_idx"
  ON "instructor_requests"("status");

ALTER TABLE "instructor_requests"
ADD COLUMN IF NOT EXISTS "rejection_reason" TEXT;
