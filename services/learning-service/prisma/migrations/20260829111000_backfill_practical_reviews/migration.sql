-- Preserve the legacy single-review fields as the first independent review.
INSERT INTO "practical_reviews" (
  "id",
  "submission_id",
  "reviewer_id",
  "score",
  "review_notes",
  "rubric_result",
  "reviewed_at",
  "created_at",
  "updated_at"
)
SELECT
  'legacy-review-' || "id",
  "id",
  "reviewer_id",
  "score",
  "review_notes",
  COALESCE("rubric_result", '{}'::jsonb),
  COALESCE("reviewed_at", "updated_at"),
  COALESCE("created_at", "updated_at"),
  "updated_at"
FROM "practical_submissions"
WHERE "reviewer_id" IS NOT NULL
  AND "score" IS NOT NULL
ON CONFLICT ("submission_id", "reviewer_id") DO NOTHING;
