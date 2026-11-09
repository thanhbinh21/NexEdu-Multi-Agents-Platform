-- AlterTable technology_opportunities
ALTER TABLE "technology_opportunities"
  ADD COLUMN IF NOT EXISTS "item_type" TEXT NOT NULL DEFAULT 'ARTICLE',
  ADD COLUMN IF NOT EXISTS "external_key" TEXT,
  ADD COLUMN IF NOT EXISTS "content_hash" TEXT,
  ADD COLUMN IF NOT EXISTS "vendor" TEXT,
  ADD COLUMN IF NOT EXISTS "repository" TEXT,
  ADD COLUMN IF NOT EXISTS "use_cases" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS "limitations" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS "stars" INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "stars_delta_24h" INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "stars_delta_7d" INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "forks" INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "primary_language" TEXT,
  ADD COLUMN IF NOT EXISTS "readme_hash" TEXT,
  ADD COLUMN IF NOT EXISTS "what_it_does" TEXT,
  ADD COLUMN IF NOT EXISTS "why_trending" TEXT,
  ADD COLUMN IF NOT EXISTS "key_features" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS "release_type" TEXT,
  ADD COLUMN IF NOT EXISTS "notable_changes" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS "primary_finding" TEXT,
  ADD COLUMN IF NOT EXISTS "relevance_score" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "trend_score" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "rank_score" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS "last_seen_at" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "technology_opportunities_external_key_key" ON "technology_opportunities"("external_key");
CREATE INDEX IF NOT EXISTS "technology_opportunities_status_is_hidden_rank_score_idx" ON "technology_opportunities"("status", "is_hidden", "rank_score" DESC);
CREATE INDEX IF NOT EXISTS "technology_opportunities_item_type_status_is_hidden_idx" ON "technology_opportunities"("item_type", "status", "is_hidden");
CREATE INDEX IF NOT EXISTS "technology_opportunities_last_seen_at_idx" ON "technology_opportunities"("last_seen_at");

-- AlterTable technology_sources
ALTER TABLE "technology_sources"
  ADD COLUMN IF NOT EXISTS "base_url" TEXT,
  ADD COLUMN IF NOT EXISTS "trust_level" TEXT NOT NULL DEFAULT 'SECONDARY',
  ADD COLUMN IF NOT EXISTS "refresh_interval_minutes" INTEGER NOT NULL DEFAULT 60,
  ADD COLUMN IF NOT EXISTS "last_error_code" TEXT,
  ADD COLUMN IF NOT EXISTS "consecutive_failures" INTEGER NOT NULL DEFAULT 0;
