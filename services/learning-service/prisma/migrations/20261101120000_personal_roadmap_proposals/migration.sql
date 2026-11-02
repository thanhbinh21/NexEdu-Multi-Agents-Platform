CREATE TABLE "personal_roadmap_proposals" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "source_roadmap_id" TEXT NOT NULL,
    "source_fingerprint" TEXT NOT NULL,
    "selected_choices" JSONB NOT NULL DEFAULT '{}',
    "originating_turn_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'READY',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "plan_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "personal_roadmap_proposals_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "personal_roadmap_proposals_owner_id_status_expires_at_idx"
ON "personal_roadmap_proposals"("owner_id", "status", "expires_at");

CREATE UNIQUE INDEX "personal_roadmap_proposals_owner_id_originating_turn_id_key"
ON "personal_roadmap_proposals"("owner_id", "originating_turn_id");
