-- Phase 16: retain the due boundary used when a delayed recall was answered.
-- Historical attempts remain readable with a null snapshot and are not promoted to verified evidence.
ALTER TABLE "spaced_review_attempts" ADD COLUMN "due_at" TIMESTAMP(3);
