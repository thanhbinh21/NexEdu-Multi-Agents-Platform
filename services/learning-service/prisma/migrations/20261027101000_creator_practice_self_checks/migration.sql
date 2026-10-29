CREATE TABLE "creator_practice_self_checks" (
    "id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "lesson_version_id" TEXT NOT NULL,
    "practice_key" TEXT NOT NULL,
    "self_checked" BOOLEAN NOT NULL DEFAULT false,
    "solution_viewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_practice_self_checks_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "creator_practice_self_checks_enrollment_id_lesson_version_id_practice_key_key"
ON "creator_practice_self_checks"("enrollment_id", "lesson_version_id", "practice_key");

CREATE INDEX "creator_practice_self_checks_enrollment_id_lesson_version_id_idx"
ON "creator_practice_self_checks"("enrollment_id", "lesson_version_id");

ALTER TABLE "creator_practice_self_checks"
ADD CONSTRAINT "creator_practice_self_checks_enrollment_id_fkey"
FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
