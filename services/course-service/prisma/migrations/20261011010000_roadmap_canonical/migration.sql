-- Roadmap-only development reset authorized for the canonical model.
DROP TABLE IF EXISTS "roadmap_catalog_publications";
DROP TABLE IF EXISTS "roadmap_items";
DROP TABLE IF EXISTS "roadmaps";
DROP TABLE IF EXISTS "roadmap_catalog_state";
CREATE TABLE "roadmap_catalog_state" (
 "id" TEXT PRIMARY KEY DEFAULT 'canonical',
 "revision" INTEGER NOT NULL DEFAULT 0,
 "status" TEXT NOT NULL DEFAULT 'DRAFT',
 "draft_dataset" JSONB NOT NULL,
 "published_dataset" JSONB,
 "reviewed_by" TEXT,
 "review_note" TEXT,
 "reviewed_hash" TEXT,
 "edited_by" JSONB NOT NULL DEFAULT '[]',
 "published_by" TEXT,
 "published_at" TIMESTAMP(3),
 "updated_at" TIMESTAMP(3) NOT NULL
);
