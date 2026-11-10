-- Preserve fractional media duration for timestamp editing; quota uses integer seconds separately.
ALTER TABLE "lesson_transcripts" ADD COLUMN "duration_exact_sec" DOUBLE PRECISION;
