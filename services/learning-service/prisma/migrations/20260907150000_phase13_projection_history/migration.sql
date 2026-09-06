-- Phase 13: preserve prior knowledge-state revisions while keeping recomputation idempotent.
DROP INDEX "knowledge_state_projections_goal_plan_id_claim_key_policy_version_key";
CREATE UNIQUE INDEX "knowledge_state_projections_goal_plan_id_claim_key_policy_version_input_fingerprint_key"
  ON "knowledge_state_projections"("goal_plan_id", "claim_key", "policy_version", "input_fingerprint");
