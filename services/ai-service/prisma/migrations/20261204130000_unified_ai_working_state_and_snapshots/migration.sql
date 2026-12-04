-- Additive working state on conversations and immutable step input snapshots on reservations.
ALTER TABLE "learning_companion_conversations" ADD COLUMN "working_state" JSONB;
ALTER TABLE "ai_run_step_reservations" ADD COLUMN "input_snapshot" JSONB;
