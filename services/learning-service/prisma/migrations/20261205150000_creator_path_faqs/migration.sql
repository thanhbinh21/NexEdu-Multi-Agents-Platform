-- Keep historical Course/Content FAQ records; new FAQs belong to Creator Paths.
ALTER TABLE "course_faqs"
  ALTER COLUMN "course_id" DROP NOT NULL,
  ALTER COLUMN "course_version_id" DROP NOT NULL,
  ADD COLUMN "creator_path_id" TEXT,
  ADD COLUMN "creator_path_revision" INTEGER;

ALTER TABLE "course_faqs" ADD CONSTRAINT "course_faqs_scope_check" CHECK (
  ("creator_path_id" IS NULL AND "creator_path_revision" IS NULL AND "course_id" IS NOT NULL AND "course_version_id" IS NOT NULL)
  OR
  ("creator_path_id" IS NOT NULL AND "creator_path_revision" > 0 AND "creator_path_revision" IS NOT NULL AND "course_id" IS NULL AND "course_version_id" IS NULL AND "lesson_id" IS NULL)
);

CREATE INDEX "course_faqs_path_revision_published_hidden_order_idx"
  ON "course_faqs"("creator_path_id", "creator_path_revision", "is_published", "hidden_at", "display_order");
