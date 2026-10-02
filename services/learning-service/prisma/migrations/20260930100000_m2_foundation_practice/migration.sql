CREATE TABLE "foundation_practice_attempts" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "goal_plan_id" TEXT,
  "pack_version_id" TEXT NOT NULL,
  "unit_id" TEXT NOT NULL,
  "unit_key" TEXT NOT NULL,
  "practice_key" TEXT NOT NULL,
  "response" TEXT NOT NULL,
  "is_correct" BOOLEAN NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "attempted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "foundation_practice_attempts_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "foundation_practice_attempts_user_id_idempotency_key_key"
  ON "foundation_practice_attempts"("user_id", "idempotency_key");
CREATE INDEX "foundation_practice_attempts_user_id_attempted_at_idx"
  ON "foundation_practice_attempts"("user_id", "attempted_at" DESC);
CREATE INDEX "foundation_practice_attempts_pack_version_id_unit_key_attempted_at_idx"
  ON "foundation_practice_attempts"("pack_version_id", "unit_key", "attempted_at" DESC);
CREATE INDEX "foundation_practice_attempts_goal_plan_id_attempted_at_idx"
  ON "foundation_practice_attempts"("goal_plan_id", "attempted_at" DESC);

ALTER TABLE "foundation_practice_attempts"
  ADD CONSTRAINT "foundation_practice_attempts_goal_plan_id_fkey"
  FOREIGN KEY ("goal_plan_id") REFERENCES "goal_plans"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
