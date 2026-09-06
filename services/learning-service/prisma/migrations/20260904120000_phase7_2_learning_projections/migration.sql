-- Phase 7.2: goal context, evidence-aware projections, and replayable recommendations.
-- Additive migration. Existing Phase 2 records remain readable.
ALTER TABLE "goal_plans" ADD COLUMN "topic_key" TEXT;
ALTER TABLE "goal_plans" ADD COLUMN "target_outcome" TEXT;
ALTER TABLE "goal_plans" ADD COLUMN "weekly_budget_minutes" INTEGER;
ALTER TABLE "goal_plans" ADD COLUMN "implementation_obstacle" TEXT;
ALTER TABLE "goal_plans" ADD COLUMN "implementation_action" TEXT;
ALTER TABLE "goal_plans" ADD COLUMN "policy_version" TEXT;
ALTER TABLE "goal_plans" ADD COLUMN "path_version_id" TEXT;

ALTER TABLE "mastery_evidence" ADD COLUMN "claim_level" INTEGER;
ALTER TABLE "mastery_evidence" ADD COLUMN "evidence_level" INTEGER;
ALTER TABLE "mastery_evidence" ADD COLUMN "confidence" TEXT;
ALTER TABLE "mastery_evidence" ADD COLUMN "policy_version" TEXT;
ALTER TABLE "mastery_evidence" ADD COLUMN "evidence_hash" TEXT;

ALTER TABLE "spaced_review_items" ADD COLUMN "item_version" TEXT NOT NULL DEFAULT 'v1';
ALTER TABLE "spaced_review_items" ADD COLUMN "scheduler_version" TEXT NOT NULL DEFAULT 'fixed-v1';
ALTER TABLE "spaced_review_items" ADD COLUMN "grading_policy_version" TEXT NOT NULL DEFAULT 'deterministic-v1';
ALTER TABLE "spaced_review_items" ADD COLUMN "outcome_item" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "spaced_review_attempts" ADD COLUMN "idempotency_key" TEXT;
ALTER TABLE "spaced_review_attempts" ADD COLUMN "grader_version" TEXT NOT NULL DEFAULT 'deterministic-v1';
ALTER TABLE "spaced_review_attempts" ADD COLUMN "server_graded" BOOLEAN NOT NULL DEFAULT true;
CREATE UNIQUE INDEX "spaced_review_attempts_idempotency_key_key" ON "spaced_review_attempts"("idempotency_key");

CREATE TABLE "skill_gap_projections" (
  "id" TEXT NOT NULL,
  "goal_plan_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "skill_key" TEXT NOT NULL,
  "required_level" INTEGER NOT NULL,
  "observed_level" INTEGER,
  "confidence" TEXT NOT NULL,
  "gap_status" TEXT NOT NULL,
  "evidence_refs" JSONB NOT NULL DEFAULT '[]',
  "policy_version" TEXT NOT NULL,
  "computed_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "skill_gap_projections_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "skill_gap_projections_goal_plan_id_fkey" FOREIGN KEY ("goal_plan_id") REFERENCES "goal_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "skill_gap_projections_goal_plan_id_skill_key_policy_version_key" ON "skill_gap_projections"("goal_plan_id", "skill_key", "policy_version");
CREATE INDEX "skill_gap_projections_user_id_gap_status_idx" ON "skill_gap_projections"("user_id", "gap_status");
CREATE INDEX "skill_gap_projections_user_id_skill_key_computed_at_idx" ON "skill_gap_projections"("user_id", "skill_key", "computed_at");

CREATE TABLE "learner_path_snapshots" (
  "id" TEXT NOT NULL,
  "goal_plan_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "path_version_id" TEXT NOT NULL,
  "path_version" INTEGER NOT NULL,
  "framework_version_id" TEXT,
  "snapshot" JSONB NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "computed_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "learner_path_snapshots_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "learner_path_snapshots_goal_plan_id_fkey" FOREIGN KEY ("goal_plan_id") REFERENCES "goal_plans"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "learner_path_snapshots_goal_plan_id_path_version_id_key" ON "learner_path_snapshots"("goal_plan_id", "path_version_id");
CREATE INDEX "learner_path_snapshots_user_id_status_idx" ON "learner_path_snapshots"("user_id", "status");
CREATE INDEX "learner_path_snapshots_path_version_id_idx" ON "learner_path_snapshots"("path_version_id");

CREATE TABLE "mastery_projections" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "skill_key" TEXT NOT NULL,
  "state" TEXT NOT NULL,
  "observed_level" INTEGER,
  "confidence" TEXT NOT NULL,
  "evidence_refs" JSONB NOT NULL DEFAULT '[]',
  "policy_version" TEXT NOT NULL,
  "computed_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "mastery_projections_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "mastery_projections_user_id_skill_key_policy_version_key" ON "mastery_projections"("user_id", "skill_key", "policy_version");
CREATE INDEX "mastery_projections_user_id_state_idx" ON "mastery_projections"("user_id", "state");

CREATE TABLE "recommendation_snapshots" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "goal_plan_id" TEXT,
  "action" TEXT NOT NULL,
  "target_type" TEXT NOT NULL,
  "target_id" TEXT,
  "reason_code" TEXT NOT NULL,
  "blocking_skill_ids" JSONB NOT NULL DEFAULT '[]',
  "alternatives" JSONB NOT NULL DEFAULT '[]',
  "policy_version" TEXT NOT NULL,
  "definition_versions" JSONB NOT NULL DEFAULT '[]',
  "generated_at" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "recommendation_snapshots_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "recommendation_snapshots_goal_plan_id_fkey" FOREIGN KEY ("goal_plan_id") REFERENCES "goal_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "recommendation_snapshots_user_id_generated_at_idx" ON "recommendation_snapshots"("user_id", "generated_at");
CREATE INDEX "recommendation_snapshots_goal_plan_id_generated_at_idx" ON "recommendation_snapshots"("goal_plan_id", "generated_at");

-- Enforce the server-side active-state invariants under concurrent writes.
DROP INDEX IF EXISTS "goal_plans_user_id_status_key";
CREATE UNIQUE INDEX "goal_plans_one_active_per_user_idx" ON "goal_plans"("user_id") WHERE "status" = 'ACTIVE';
CREATE UNIQUE INDEX "learner_path_snapshots_one_active_per_goal_idx" ON "learner_path_snapshots"("goal_plan_id") WHERE "status" = 'ACTIVE';
