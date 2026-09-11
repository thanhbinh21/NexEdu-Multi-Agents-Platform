-- Phase 13: structured published requirements are additive to legacy target_claims.
ALTER TABLE "goal_learning_pack_versions" ADD COLUMN "requirements" JSONB NOT NULL DEFAULT '[]';
