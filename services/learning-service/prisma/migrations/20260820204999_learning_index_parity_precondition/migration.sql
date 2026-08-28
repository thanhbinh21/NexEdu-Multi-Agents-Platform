-- Additive precondition for the immutable parity migration that follows.
-- PostgreSQL truncates identifiers to 63 bytes, so the historical 63-byte
-- name and the 74-byte target name are the same physical relation. Move the
-- unique index to a short holding name only for a not-yet-applied parity
-- migration; the postcondition recreates the canonical Prisma name.
DO $$
BEGIN
  IF to_regclass('public.assessment_attempts_enrollment_id_assessment_version_id_attempt') IS NOT NULL
     AND to_regclass('public.assessment_attempts_phase5_parity_hold_idx') IS NULL THEN
    ALTER INDEX "assessment_attempts_enrollment_id_assessment_version_id_attempt"
      RENAME TO "assessment_attempts_phase5_parity_hold_idx";
  END IF;
END
$$;
