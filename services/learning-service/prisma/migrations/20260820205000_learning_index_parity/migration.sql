-- Prisma generated a shorter historical index name; normalize it to the
-- current schema name without changing indexed data.
ALTER INDEX IF EXISTS "assessment_attempts_enrollment_id_assessment_version_id_attempt"
  RENAME TO "assessment_attempts_enrollment_id_assessment_version_id_attempt_number_key";
