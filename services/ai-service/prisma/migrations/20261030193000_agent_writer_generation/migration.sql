ALTER TABLE "learning_operator_tasks"
  ADD COLUMN "writer_generation" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "learning_companion_turns"
  ADD COLUMN "writer_generation" INTEGER NOT NULL DEFAULT 1;

ALTER TABLE "ai_provider_attempts"
  ADD COLUMN "quota_minute_window" BIGINT,
  ADD COLUMN "quota_pacific_day" VARCHAR(10);

ALTER TABLE "ai_runtime_authorities"
  ADD COLUMN "quota_checkpoint" JSONB NOT NULL DEFAULT '{"version":1,"pools":{}}'::jsonb;
