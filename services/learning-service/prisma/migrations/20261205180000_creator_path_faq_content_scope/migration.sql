-- Add optional Content scope while preserving existing whole-Path and legacy FAQ rows.
ALTER TABLE "course_faqs" ADD COLUMN "target_content_id" TEXT;

CREATE INDEX "course_faqs_path_target_published_hidden_order_idx"
  ON "course_faqs"("creator_path_id", "target_content_id", "is_published", "hidden_at", "display_order");
