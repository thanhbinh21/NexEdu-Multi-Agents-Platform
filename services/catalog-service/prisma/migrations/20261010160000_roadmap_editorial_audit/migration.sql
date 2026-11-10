ALTER TABLE "roadmap_catalog_publications"
  ADD COLUMN "editorial_audit" JSONB NOT NULL DEFAULT '{}'::jsonb;
