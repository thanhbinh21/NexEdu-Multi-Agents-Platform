ALTER TABLE "technology_opportunities"
  ALTER COLUMN "impact_summary" DROP NOT NULL,
  ALTER COLUMN "affected_audience" DROP NOT NULL,
  ALTER COLUMN "learning_need" DROP NOT NULL,
  ALTER COLUMN "owner_id" DROP NOT NULL;

ALTER TABLE "technology_opportunities"
  ADD COLUMN "content_type" TEXT NOT NULL DEFAULT 'EDITORIAL',
  ADD COLUMN "source_kind" TEXT NOT NULL DEFAULT 'MANUAL',
  ADD COLUMN "external_id" TEXT,
  ADD COLUMN "canonical_url" TEXT,
  ADD COLUMN "provenance" JSONB NOT NULL DEFAULT '{}',
  ADD COLUMN "last_fetched_at" TIMESTAMP(3),
  ADD COLUMN "is_hidden" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "ingestion_error" TEXT;

CREATE INDEX "technology_opportunities_content_type_is_hidden_published_at_idx"
  ON "technology_opportunities"("content_type", "is_hidden", "published_at" DESC);
CREATE INDEX "technology_opportunities_source_kind_external_id_idx"
  ON "technology_opportunities"("source_kind", "external_id");
CREATE INDEX "technology_opportunities_canonical_url_idx"
  ON "technology_opportunities"("canonical_url");

CREATE TABLE "technology_sources" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "kind" TEXT NOT NULL,
  "endpoint" TEXT NOT NULL,
  "enabled" BOOLEAN NOT NULL DEFAULT true,
  "config" JSONB NOT NULL DEFAULT '{}',
  "last_fetched_at" TIMESTAMP(3),
  "last_success_at" TIMESTAMP(3),
  "last_error" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "technology_sources_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "technology_sources_key_key" ON "technology_sources"("key");
CREATE INDEX "technology_sources_enabled_kind_idx" ON "technology_sources"("enabled", "kind");
