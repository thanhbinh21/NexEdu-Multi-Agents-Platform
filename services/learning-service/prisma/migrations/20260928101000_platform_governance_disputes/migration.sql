ALTER TABLE "community_moderation_actions"
  ADD COLUMN "command_id" TEXT,
  ADD COLUMN "policy_version" TEXT NOT NULL DEFAULT 'platform-governance.v1',
  ADD COLUMN "evidence_hash" TEXT;
CREATE UNIQUE INDEX "community_moderation_actions_command_id_key" ON "community_moderation_actions"("command_id");

CREATE TABLE "practical_disputes" (
  "id" TEXT NOT NULL,
  "submission_id" TEXT NOT NULL,
  "reporter_id" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "resolution" TEXT,
  "resolved_by_id" TEXT,
  "resolved_at" TIMESTAMP(3),
  "linked_review_id" TEXT,
  "evidence_hash" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "practical_disputes_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "practical_disputes_status_created_at_idx" ON "practical_disputes"("status", "created_at");
CREATE INDEX "practical_disputes_submission_id_created_at_idx" ON "practical_disputes"("submission_id", "created_at");
ALTER TABLE "practical_disputes" ADD CONSTRAINT "practical_disputes_submission_id_fkey"
  FOREIGN KEY ("submission_id") REFERENCES "practical_submissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
