-- Phase 11: pin practical definitions and preserve review/evidence lineage.
-- Additive migration. Existing tasks/submissions/reviews remain readable with v1 defaults.
ALTER TABLE "practical_tasks" ADD COLUMN "definition_version" TEXT NOT NULL DEFAULT 'v1';
ALTER TABLE "practical_tasks" ADD COLUMN "rubric_version" TEXT NOT NULL DEFAULT 'v1';

ALTER TABLE "practical_submissions" ADD COLUMN "task_definition_version" TEXT NOT NULL DEFAULT 'v1';
ALTER TABLE "practical_submissions" ADD COLUMN "rubric_version" TEXT NOT NULL DEFAULT 'v1';
ALTER TABLE "practical_submissions" ADD COLUMN "skill_keys_snapshot" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "practical_submissions" ADD COLUMN "rubric_snapshot" JSONB NOT NULL DEFAULT '[]';

ALTER TABLE "practical_reviews" ADD COLUMN "review_version" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "practical_reviews" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "practical_reviews" ADD COLUMN "supersedes_review_id" TEXT;
DROP INDEX "practical_reviews_submission_id_reviewer_id_key";
CREATE UNIQUE INDEX "practical_reviews_submission_id_reviewer_id_review_version_key" ON "practical_reviews"("submission_id", "reviewer_id", "review_version");
CREATE INDEX "practical_reviews_submission_id_status_idx" ON "practical_reviews"("submission_id", "status");

ALTER TABLE "mastery_evidence" ADD COLUMN "status" TEXT NOT NULL DEFAULT 'ACTIVE';
ALTER TABLE "mastery_evidence" ADD COLUMN "supersedes_evidence_id" TEXT;
CREATE INDEX "mastery_evidence_source_submission_id_status_idx" ON "mastery_evidence"("source_submission_id", "status");
CREATE INDEX "mastery_evidence_supersedes_evidence_id_idx" ON "mastery_evidence"("supersedes_evidence_id");
