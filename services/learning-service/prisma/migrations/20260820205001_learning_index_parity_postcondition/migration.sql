-- Recreate the Prisma canonical unique index after the immutable parity step.
-- IF NOT EXISTS is safe because PostgreSQL truncates the canonical identifier
-- to the same physical name as the historical one.
CREATE UNIQUE INDEX IF NOT EXISTS "assessment_attempts_enrollment_id_assessment_version_id_attempt_number_key"
  ON "assessment_attempts"("enrollment_id", "assessment_version_id", "attempt_number");

DROP INDEX IF EXISTS "assessment_attempts_phase5_parity_hold_idx";
