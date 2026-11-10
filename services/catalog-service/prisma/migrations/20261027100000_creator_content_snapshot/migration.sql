ALTER TABLE "course_versions"
ADD COLUMN "creator_content_document" JSONB;

CREATE INDEX "course_versions_creator_content_document_idx"
ON "course_versions" USING GIN ("creator_content_document");
