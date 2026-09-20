-- Phase 22: reusable producer-owned retrieval definitions.
-- Learner-bound spaced_review_items remain separate and are provisioned
-- idempotently only after a learner selects a published goal pack.
CREATE TABLE "retrieval_definitions" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "goal_id" TEXT,
    "claim_key" TEXT,
    "skill_key" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "expected_answer" TEXT NOT NULL,
    "source_type" TEXT NOT NULL DEFAULT 'GOAL_PACK',
    "source_id" TEXT NOT NULL,
    "item_version" TEXT NOT NULL DEFAULT 'v1',
    "scheduler_version" TEXT NOT NULL DEFAULT 'fixed-v2',
    "grading_policy_version" TEXT NOT NULL DEFAULT 'deterministic-v1',
    "purpose" TEXT NOT NULL DEFAULT 'DELAYED_RECALL',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "retrieval_definitions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "retrieval_definitions_key_version_key" ON "retrieval_definitions"("key", "version");
CREATE INDEX "retrieval_definitions_status_purpose_idx" ON "retrieval_definitions"("status", "purpose");
CREATE INDEX "retrieval_definitions_goal_id_status_idx" ON "retrieval_definitions"("goal_id", "status");
