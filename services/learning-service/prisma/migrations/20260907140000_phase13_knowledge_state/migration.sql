-- Phase 13: pin active goals to a published pack snapshot and store canonical claim projections.
ALTER TABLE "goal_plans" ADD COLUMN "pack_version_id" TEXT;
ALTER TABLE "goal_plans" ADD COLUMN "requirement_version" TEXT;
ALTER TABLE "goal_plans" ADD COLUMN "requirement_hash" TEXT;
ALTER TABLE "goal_plans" ADD COLUMN "requirement_snapshot" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "goal_plans" ADD COLUMN "knowledge_state_policy_version" TEXT;
CREATE INDEX "goal_plans_pack_version_id_idx" ON "goal_plans"("pack_version_id");

CREATE TABLE "knowledge_state_projections" (
  "id" TEXT NOT NULL,
  "goal_plan_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "claim_key" TEXT NOT NULL,
  "claim_description" TEXT NOT NULL,
  "achievement" TEXT NOT NULL,
  "evidence_sufficiency" TEXT NOT NULL,
  "freshness" TEXT NOT NULL,
  "state" TEXT NOT NULL,
  "confidence" TEXT NOT NULL,
  "evidence_refs" JSONB NOT NULL DEFAULT '[]',
  "excluded_evidence" JSONB NOT NULL DEFAULT '[]',
  "reason_codes" JSONB NOT NULL DEFAULT '[]',
  "missing_criteria" JSONB NOT NULL DEFAULT '[]',
  "verified" BOOLEAN NOT NULL DEFAULT false,
  "policy_version" TEXT NOT NULL,
  "input_fingerprint" TEXT NOT NULL,
  "computed_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "knowledge_state_projections_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "knowledge_state_projections_goal_plan_id_claim_key_policy_version_key" ON "knowledge_state_projections"("goal_plan_id", "claim_key", "policy_version");
CREATE INDEX "knowledge_state_projections_user_id_state_idx" ON "knowledge_state_projections"("user_id", "state");
CREATE INDEX "knowledge_state_projections_goal_plan_id_computed_at_idx" ON "knowledge_state_projections"("goal_plan_id", "computed_at");
ALTER TABLE "knowledge_state_projections" ADD CONSTRAINT "knowledge_state_projections_goal_plan_id_fkey" FOREIGN KEY ("goal_plan_id") REFERENCES "goal_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE;
