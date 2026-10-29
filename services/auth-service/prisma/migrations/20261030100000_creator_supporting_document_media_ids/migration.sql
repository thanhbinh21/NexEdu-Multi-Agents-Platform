ALTER TABLE "instructor_requests"
  ADD COLUMN "supporting_document_media_ids" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
