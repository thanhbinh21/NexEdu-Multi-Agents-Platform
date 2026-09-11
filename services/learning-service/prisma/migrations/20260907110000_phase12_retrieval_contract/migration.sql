-- Phase 12: make retrieval purpose and attempt policy provenance explicit.
-- Existing item/attempt rows remain readable; legacy fixed-v1 rows are not rewritten.
ALTER TABLE "spaced_review_items" ADD COLUMN "purpose" TEXT NOT NULL DEFAULT 'TRAINING';
ALTER TABLE "spaced_review_items" ALTER COLUMN "scheduler_version" SET DEFAULT 'fixed-v2';
UPDATE "spaced_review_items" SET "purpose" = 'OUTCOME' WHERE "outcome_item" = true;
UPDATE "spaced_review_items" SET "purpose" = 'DELAYED_RECALL' WHERE "outcome_item" = false AND "cohort_id" IS NOT NULL;

ALTER TABLE "spaced_review_attempts" ADD COLUMN "purpose" TEXT NOT NULL DEFAULT 'TRAINING';
ALTER TABLE "spaced_review_attempts" ADD COLUMN "item_version" TEXT NOT NULL DEFAULT 'v1';
ALTER TABLE "spaced_review_attempts" ADD COLUMN "scheduler_version" TEXT NOT NULL DEFAULT 'fixed-v2';
UPDATE "spaced_review_attempts" AS attempts
SET
  "purpose" = items."purpose",
  "item_version" = items."item_version",
  "scheduler_version" = items."scheduler_version"
FROM "spaced_review_items" AS items
WHERE attempts."item_id" = items."id";
CREATE INDEX "spaced_review_attempts_item_id_attempt_type_reviewed_at_idx" ON "spaced_review_attempts"("item_id", "attempt_type", "reviewed_at");
