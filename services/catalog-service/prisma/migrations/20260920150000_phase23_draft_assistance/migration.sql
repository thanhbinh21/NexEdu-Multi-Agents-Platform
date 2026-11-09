CREATE TABLE "draft_assistance_proposals" (
    "id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "pack_version_id" TEXT NOT NULL,
    "unit_id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "base_draft_updated_at" TIMESTAMP(3) NOT NULL,
    "source_bundle_hash" TEXT NOT NULL,
    "source_bundle" JSONB NOT NULL,
    "fields" JSONB NOT NULL,
    "citations" JSONB NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'PROPOSED',
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "prompt_version" TEXT NOT NULL,
    "schema_version" TEXT NOT NULL,
    "usage" JSONB NOT NULL DEFAULT '{}',
    "applied_at" TIMESTAMP(3),
    "applied_updated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "draft_assistance_proposals_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "draft_assistance_proposals_request_id_key" ON "draft_assistance_proposals"("request_id");
CREATE INDEX "draft_assistance_proposals_pack_version_id_created_at_idx" ON "draft_assistance_proposals"("pack_version_id", "created_at");
CREATE INDEX "draft_assistance_proposals_unit_id_created_at_idx" ON "draft_assistance_proposals"("unit_id", "created_at");
CREATE INDEX "draft_assistance_proposals_owner_id_status_idx" ON "draft_assistance_proposals"("owner_id", "status");

ALTER TABLE "draft_assistance_proposals" ADD CONSTRAINT "draft_assistance_proposals_pack_version_id_fkey" FOREIGN KEY ("pack_version_id") REFERENCES "goal_learning_pack_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "draft_assistance_proposals" ADD CONSTRAINT "draft_assistance_proposals_unit_id_fkey" FOREIGN KEY ("unit_id") REFERENCES "learning_units"("id") ON DELETE CASCADE ON UPDATE CASCADE;
