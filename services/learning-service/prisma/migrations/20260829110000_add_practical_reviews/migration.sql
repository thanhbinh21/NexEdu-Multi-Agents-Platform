-- Phase 2 gate evidence: preserve independent reviewer decisions per submission.
CREATE TABLE "practical_reviews" (
  "id" TEXT NOT NULL,
  "submission_id" TEXT NOT NULL,
  "reviewer_id" TEXT NOT NULL,
  "score" INTEGER NOT NULL,
  "review_notes" TEXT,
  "rubric_result" JSONB NOT NULL DEFAULT '{}',
  "reviewed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "practical_reviews_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "practical_reviews_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "practical_submissions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "practical_reviews_submission_id_reviewer_id_key" ON "practical_reviews"("submission_id", "reviewer_id");
CREATE INDEX "practical_reviews_submission_id_reviewed_at_idx" ON "practical_reviews"("submission_id", "reviewed_at");
CREATE INDEX "practical_reviews_reviewer_id_reviewed_at_idx" ON "practical_reviews"("reviewer_id", "reviewed_at");
