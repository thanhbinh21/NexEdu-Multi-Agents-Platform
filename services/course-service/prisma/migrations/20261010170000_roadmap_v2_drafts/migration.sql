ALTER TABLE "roadmap_catalog_state"
  ADD COLUMN "schema_version" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "draft_dataset" JSONB;
