-- Preserve reviewed Course category on each immutable version.
-- Historical rows remain NULL; no category is inferred or backfilled.
ALTER TABLE "course_versions" ADD COLUMN IF NOT EXISTS "category_id" TEXT;
