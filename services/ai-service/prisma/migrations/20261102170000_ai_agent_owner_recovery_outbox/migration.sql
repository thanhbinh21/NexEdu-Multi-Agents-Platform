ALTER TABLE "learning_operator_tasks"
  ADD COLUMN "recovery_revision" INTEGER NOT NULL DEFAULT 1;

CREATE TABLE "ai_agent_job_outbox" (
  "id" TEXT NOT NULL,
  "dedupe_key" TEXT NOT NULL,
  "job" JSONB NOT NULL,
  "trace_id" TEXT,
  "causation_id" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "retry_count" INTEGER NOT NULL DEFAULT 0,
  "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "claim_token" TEXT,
  "locked_until" TIMESTAMP(3),
  "published_at" TIMESTAMP(3),
  "last_error_code" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "ai_agent_job_outbox_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "ai_agent_job_outbox_dedupe_key_key"
  ON "ai_agent_job_outbox"("dedupe_key");
CREATE INDEX "ai_agent_job_outbox_status_next_attempt_at_idx"
  ON "ai_agent_job_outbox"("status", "next_attempt_at");
CREATE INDEX "ai_agent_job_outbox_locked_until_idx"
  ON "ai_agent_job_outbox"("locked_until");
