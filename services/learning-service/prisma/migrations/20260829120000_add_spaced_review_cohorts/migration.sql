-- Phase 2 gate evidence: pre-register treatment/control arms and delayed recall windows.
CREATE TABLE "spaced_review_cohorts" (
  "id" TEXT NOT NULL,
  "experiment_key" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "arm" TEXT NOT NULL,
  "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "delayed_recall_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "spaced_review_cohorts_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "spaced_review_cohorts_experiment_key_user_id_key" ON "spaced_review_cohorts"("experiment_key", "user_id");
CREATE INDEX "spaced_review_cohorts_experiment_key_arm_delayed_recall_at_idx" ON "spaced_review_cohorts"("experiment_key", "arm", "delayed_recall_at");

ALTER TABLE "spaced_review_items" ADD COLUMN "cohort_id" TEXT;
CREATE UNIQUE INDEX "spaced_review_items_cohort_id_key" ON "spaced_review_items"("cohort_id");
ALTER TABLE "spaced_review_items" ADD CONSTRAINT "spaced_review_items_cohort_id_fkey" FOREIGN KEY ("cohort_id") REFERENCES "spaced_review_cohorts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "spaced_review_attempts" ADD COLUMN "attempt_type" TEXT NOT NULL DEFAULT 'TRAINING';
