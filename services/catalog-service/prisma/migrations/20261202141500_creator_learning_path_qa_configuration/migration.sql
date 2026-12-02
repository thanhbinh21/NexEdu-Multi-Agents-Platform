-- Keep existing Creator Paths on the prior per-Content Q&A behavior.
-- New paths receive a conservative disabled override unless the Creator enables it.
ALTER TABLE "creator_learning_paths"
  ADD COLUMN "qa_enabled" BOOLEAN,
  ADD COLUMN "qa_configuration_revision" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "creator_learning_paths"
  ALTER COLUMN "qa_enabled" SET DEFAULT false;
