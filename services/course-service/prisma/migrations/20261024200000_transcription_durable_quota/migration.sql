-- Usage must survive deletion/archive of a development lesson or job.
CREATE TABLE "transcript_quota_usage" (
  "job_id" TEXT PRIMARY KEY,
  "actor_id" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "quota_date" TEXT NOT NULL,
  "seconds" INTEGER NOT NULL CHECK ("seconds" > 0),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX "transcript_quota_usage_provider_quota_date_idx" ON "transcript_quota_usage" ("provider", "quota_date");
CREATE INDEX "transcript_quota_usage_actor_id_quota_date_idx" ON "transcript_quota_usage" ("actor_id", "quota_date");
