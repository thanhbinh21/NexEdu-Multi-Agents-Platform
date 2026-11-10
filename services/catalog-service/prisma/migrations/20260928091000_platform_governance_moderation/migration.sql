ALTER TABLE "courses"
  ADD COLUMN "discovery_status" TEXT NOT NULL DEFAULT 'VISIBLE',
  ADD COLUMN "sale_status" TEXT NOT NULL DEFAULT 'OPEN',
  ADD COLUMN "serving_status" TEXT NOT NULL DEFAULT 'AVAILABLE',
  ADD COLUMN "moderation_version" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "moderation_reason" TEXT;

ALTER TABLE "course_moderation_actions"
  ADD COLUMN "command_id" TEXT,
  ADD COLUMN "action" TEXT NOT NULL DEFAULT 'ARCHIVE',
  ADD COLUMN "policy_version" TEXT NOT NULL DEFAULT 'platform-governance.v1',
  ADD COLUMN "evidence_hash" TEXT;

ALTER TABLE "reviews"
  ADD COLUMN "moderation_status" TEXT NOT NULL DEFAULT 'VISIBLE',
  ADD COLUMN "moderation_version" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "moderation_reason" TEXT,
  ADD COLUMN "hidden_at" TIMESTAMP(3);

CREATE TABLE "review_moderation_actions" (
  "id" TEXT NOT NULL,
  "review_id" TEXT NOT NULL,
  "command_id" TEXT,
  "action" TEXT NOT NULL,
  "from_status" TEXT NOT NULL,
  "to_status" TEXT NOT NULL,
  "actor_id" TEXT NOT NULL,
  "actor_role" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "policy_version" TEXT NOT NULL DEFAULT 'platform-governance.v1',
  "evidence_hash" TEXT,
  "trace_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "review_moderation_actions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "technology_moderation_actions" (
  "id" TEXT NOT NULL,
  "opportunity_id" TEXT NOT NULL,
  "command_id" TEXT,
  "action" TEXT NOT NULL,
  "from_hidden" BOOLEAN NOT NULL,
  "to_hidden" BOOLEAN NOT NULL,
  "actor_id" TEXT NOT NULL,
  "actor_role" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "policy_version" TEXT NOT NULL DEFAULT 'platform-governance.v1',
  "evidence_hash" TEXT,
  "trace_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "technology_moderation_actions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "course_moderation_actions_command_id_key" ON "course_moderation_actions"("command_id");
CREATE UNIQUE INDEX "review_moderation_actions_command_id_key" ON "review_moderation_actions"("command_id");
CREATE UNIQUE INDEX "technology_moderation_actions_command_id_key" ON "technology_moderation_actions"("command_id");
CREATE INDEX "review_moderation_actions_review_id_created_at_idx" ON "review_moderation_actions"("review_id", "created_at" DESC);
CREATE INDEX "review_moderation_actions_action_created_at_idx" ON "review_moderation_actions"("action", "created_at" DESC);
CREATE INDEX "technology_moderation_actions_opportunity_id_created_at_idx" ON "technology_moderation_actions"("opportunity_id", "created_at" DESC);

ALTER TABLE "review_moderation_actions"
  ADD CONSTRAINT "review_moderation_actions_review_id_fkey"
  FOREIGN KEY ("review_id") REFERENCES "reviews"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "technology_moderation_actions"
  ADD CONSTRAINT "technology_moderation_actions_opportunity_id_fkey"
  FOREIGN KEY ("opportunity_id") REFERENCES "technology_opportunities"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
