-- Additive forward migration for Multi-Agent Collaboration V1 (WP2/WP3)
-- No drops, no resets, no fabricated backfill for historical rows.

-- AlterTable: ai_runtime_authorities
ALTER TABLE "ai_runtime_authorities"
  ADD COLUMN "capacity_policy" JSONB,
  ADD COLUMN "capacity_revision" INTEGER NOT NULL DEFAULT 1;

-- CreateTable: research_delegations
CREATE TABLE "research_delegations" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "origin_turn_id" TEXT NOT NULL,
    "origin_request_id" TEXT NOT NULL,
    "decision_ordinal" INTEGER NOT NULL DEFAULT 0,
    "capability" TEXT NOT NULL DEFAULT 'research.advisor',
    "capability_version" INTEGER NOT NULL DEFAULT 1,
    "proposal_revision" INTEGER NOT NULL DEFAULT 1,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "state" TEXT NOT NULL DEFAULT 'PROPOSED',
    "brief" JSONB,
    "context_packet" JSONB,
    "packet_hash" TEXT NOT NULL,
    "proposal_hash" TEXT NOT NULL,
    "consent" JSONB,
    "completion_request_id" TEXT NOT NULL,
    "research_request_id" TEXT NOT NULL,
    "consent_request_id" TEXT,
    "consent_request_hash" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "payload_expires_at" TIMESTAMP(3) NOT NULL,
    "metadata_expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "research_delegations_pkey" PRIMARY KEY ("id")
);

-- AlterTable: research_tasks (additive nullable columns only)
ALTER TABLE "research_tasks"
  ADD COLUMN "delegation_id" TEXT,
  ADD COLUMN "last_scheduled_at" TIMESTAMP(3),
  ADD COLUMN "delivery_until" TIMESTAMP(3),
  ADD COLUMN "delivery_reason" TEXT;

-- CreateIndex: research_delegations
CREATE UNIQUE INDEX "research_delegations_completion_request_id_key" ON "research_delegations"("completion_request_id");
CREATE UNIQUE INDEX "research_delegations_research_request_id_key" ON "research_delegations"("research_request_id");
CREATE UNIQUE INDEX "research_delegations_origin_turn_id_decision_ordinal_key" ON "research_delegations"("origin_turn_id", "decision_ordinal");
CREATE UNIQUE INDEX "research_delegations_owner_id_consent_request_id_key" ON "research_delegations"("owner_id", "consent_request_id");
CREATE INDEX "research_delegations_owner_id_conversation_id_created_at_idx" ON "research_delegations"("owner_id", "conversation_id", "created_at" DESC);
CREATE INDEX "research_delegations_conversation_id_origin_turn_id_idx" ON "research_delegations"("conversation_id", "origin_turn_id");
CREATE INDEX "research_delegations_state_expires_at_idx" ON "research_delegations"("state", "expires_at");

-- CreateIndex: research_tasks
CREATE UNIQUE INDEX "research_tasks_delegation_id_key" ON "research_tasks"("delegation_id");
CREATE INDEX "research_tasks_status_last_scheduled_at_accepted_at_id_idx" ON "research_tasks"("status", "last_scheduled_at", "accepted_at", "id");
CREATE INDEX "research_tasks_handoff_status_delivery_until_idx" ON "research_tasks"("handoff_status", "delivery_until");

-- AddForeignKey: research_tasks -> research_delegations (Restrict, never cascade)
ALTER TABLE "research_tasks"
  ADD CONSTRAINT "research_tasks_delegation_id_fkey"
  FOREIGN KEY ("delegation_id") REFERENCES "research_delegations"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
