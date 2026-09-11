-- Phase 16 R1: keep retries of one logical practical submission idempotent.
ALTER TABLE "practical_submissions" ADD COLUMN "submission_idempotency_key" TEXT;
CREATE UNIQUE INDEX "practical_submissions_submission_idempotency_key_key" ON "practical_submissions"("submission_idempotency_key");
