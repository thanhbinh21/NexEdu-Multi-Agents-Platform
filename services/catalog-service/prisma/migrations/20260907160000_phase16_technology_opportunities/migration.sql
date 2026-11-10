CREATE TABLE "technology_opportunities" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "source_name" TEXT NOT NULL,
    "source_url" TEXT NOT NULL,
    "published_at" TIMESTAMP(3) NOT NULL,
    "technology_keys" JSONB NOT NULL DEFAULT '[]',
    "goal_keys" JSONB NOT NULL DEFAULT '[]',
    "concept_keys" JSONB NOT NULL DEFAULT '[]',
    "learning_unit_ids" JSONB NOT NULL DEFAULT '[]',
    "impact_summary" TEXT NOT NULL,
    "affected_audience" TEXT NOT NULL,
    "learning_need" TEXT NOT NULL,
    "action_label" TEXT,
    "action_url" TEXT,
    "editorial_label" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "owner_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "technology_opportunities_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "technology_opportunities_slug_key" ON "technology_opportunities"("slug");
CREATE INDEX "technology_opportunities_status_published_at_idx" ON "technology_opportunities"("status", "published_at" DESC);
CREATE INDEX "technology_opportunities_owner_id_status_idx" ON "technology_opportunities"("owner_id", "status");
