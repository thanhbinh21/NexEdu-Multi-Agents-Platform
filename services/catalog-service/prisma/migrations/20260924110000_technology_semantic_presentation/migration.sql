-- AlterTable technology_opportunities
ALTER TABLE "technology_opportunities"
  ADD COLUMN IF NOT EXISTS "release_channel" TEXT,
  ADD COLUMN IF NOT EXISTS "significance" TEXT NOT NULL DEFAULT 'MEDIUM',
  ADD COLUMN IF NOT EXISTS "affected_areas" JSONB NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS "source_title" TEXT,
  ADD COLUMN IF NOT EXISTS "display_title" TEXT,
  ADD COLUMN IF NOT EXISTS "source_summary" TEXT,
  ADD COLUMN IF NOT EXISTS "display_summary" TEXT,
  ADD COLUMN IF NOT EXISTS "release_group_key" TEXT,
  ADD COLUMN IF NOT EXISTS "aggregated_versions" JSONB NOT NULL DEFAULT '[]';

-- CreateIndex
CREATE INDEX IF NOT EXISTS "technology_opportunities_release_group_key_idx" ON "technology_opportunities"("release_group_key");
CREATE INDEX IF NOT EXISTS "technology_opportunities_significance_idx" ON "technology_opportunities"("significance");
