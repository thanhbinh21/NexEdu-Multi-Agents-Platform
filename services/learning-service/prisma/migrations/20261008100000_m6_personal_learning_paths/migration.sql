ALTER TABLE "goal_plans"
  ADD COLUMN "personal_path" JSONB,
  ADD COLUMN "personal_path_revision" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "foundation_practice_attempts"
  ADD COLUMN "personal_path_revision" INTEGER;
