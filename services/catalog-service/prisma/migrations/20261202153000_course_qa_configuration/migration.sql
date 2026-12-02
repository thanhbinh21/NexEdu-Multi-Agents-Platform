-- Current Creator Paths are Course products containing private Content snapshots.
-- Null retains the published support policy until the Creator explicitly changes it.
ALTER TABLE "courses"
  ADD COLUMN "qa_enabled" BOOLEAN,
  ADD COLUMN "qa_configuration_revision" INTEGER NOT NULL DEFAULT 0;
