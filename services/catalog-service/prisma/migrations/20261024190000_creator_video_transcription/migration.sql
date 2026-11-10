ALTER TABLE "lessons" ADD COLUMN "transcript_selections" JSONB;
ALTER TABLE "lesson_transcripts"
  ADD COLUMN "model" TEXT,
  ADD COLUMN "media_asset_id" TEXT,
  ADD COLUMN "parent_transcript_id" TEXT;
ALTER TABLE "transcript_jobs"
  ADD COLUMN "model" TEXT,
  ADD COLUMN "actor_id" TEXT,
  ADD COLUMN "media_asset_id" TEXT,
  ADD COLUMN "language" TEXT NOT NULL DEFAULT 'auto',
  ADD COLUMN "phase" TEXT NOT NULL DEFAULT 'QUEUED',
  ADD COLUMN "lease_token" TEXT,
  ADD COLUMN "dispatched_at" TIMESTAMP(3),
  ADD COLUMN "quota_date" TEXT,
  ADD COLUMN "reserved_seconds" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "transcript_id" TEXT,
  ADD COLUMN "cleanup_file" TEXT;
CREATE INDEX "transcript_jobs_actor_id_quota_date_idx" ON "transcript_jobs"("actor_id", "quota_date");
-- Legacy queued jobs are not authorized Creator commands and must never dispatch.
UPDATE "transcript_jobs" SET "status" = 'STALE', "phase" = 'LEGACY_NOT_AUTHORIZED'
WHERE "status" IN ('QUEUED', 'PROCESSING') AND "actor_id" IS NULL;
CREATE UNIQUE INDEX "transcript_jobs_one_active_lesson" ON "transcript_jobs"("lesson_id")
WHERE "status" IN ('QUEUED', 'PROCESSING');
