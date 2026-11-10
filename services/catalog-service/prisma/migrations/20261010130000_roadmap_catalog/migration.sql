CREATE TABLE "roadmap_catalog_state" (
  "id" TEXT NOT NULL DEFAULT 'canonical',
  "catalog_id" TEXT NOT NULL DEFAULT 'nexedu-roadmaps',
  "revision" INTEGER NOT NULL DEFAULT 0,
  "published_revision" INTEGER,
  "reviewed_revision" INTEGER,
  "reviewed_by" TEXT,
  "review_note" TEXT,
  "edited_by" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "sources" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "resources" JSONB NOT NULL DEFAULT '[]'::jsonb,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "roadmap_catalog_state_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "roadmap_catalog_state_revision_check" CHECK (
    "revision" >= 0 AND
    ("published_revision" IS NULL OR "published_revision" <= "revision") AND
    ("reviewed_revision" IS NULL OR "reviewed_revision" <= "revision")
  )
);

CREATE TABLE "roadmaps" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "document" JSONB NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "archived" BOOLEAN NOT NULL DEFAULT false,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "roadmaps_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "roadmaps_kind_check" CHECK ("kind" IN ('ROLE_BASED', 'SKILL_BASED')),
  CONSTRAINT "roadmaps_revision_check" CHECK ("revision" > 0)
);

CREATE INDEX "roadmaps_kind_archived_idx" ON "roadmaps"("kind", "archived");
CREATE INDEX "roadmaps_slug_archived_idx" ON "roadmaps"("slug", "archived");

CREATE TABLE "roadmap_items" (
  "id" TEXT NOT NULL,
  "document" JSONB NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "archived" BOOLEAN NOT NULL DEFAULT false,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "roadmap_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "roadmap_items_revision_check" CHECK ("revision" > 0)
);

CREATE INDEX "roadmap_items_archived_updated_at_idx" ON "roadmap_items"("archived", "updated_at");

CREATE TABLE "roadmap_catalog_publications" (
  "id" TEXT NOT NULL,
  "catalog_revision" INTEGER NOT NULL,
  "dataset" JSONB NOT NULL,
  "content_hash" TEXT NOT NULL,
  "published_by" TEXT NOT NULL,
  "published_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "roadmap_catalog_publications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "roadmap_catalog_publications_revision_check" CHECK ("catalog_revision" > 0),
  CONSTRAINT "roadmap_catalog_publications_hash_check" CHECK (length("content_hash") = 64)
);

CREATE UNIQUE INDEX "roadmap_catalog_publications_catalog_revision_key"
  ON "roadmap_catalog_publications"("catalog_revision");
CREATE INDEX "roadmap_catalog_publications_published_at_idx"
  ON "roadmap_catalog_publications"("published_at" DESC);

INSERT INTO "roadmap_catalog_state" ("id", "revision", "updated_at")
VALUES ('canonical', 0, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;
