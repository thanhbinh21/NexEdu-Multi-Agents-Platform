ALTER TABLE "learning_operator_tasks"
  ADD COLUMN "background_revision" INTEGER NOT NULL DEFAULT 0,
  ADD CONSTRAINT "operator_background_revision_nonnegative" CHECK ("background_revision" >= 0);
ALTER TABLE "learning_companion_turns"
  ADD COLUMN "background_revision" INTEGER NOT NULL DEFAULT 0,
  ADD CONSTRAINT "companion_background_revision_nonnegative" CHECK ("background_revision" >= 0);

ALTER TABLE "ai_agent_job_outbox"
  ADD COLUMN "schema_version" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "delivery_revision" INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN "publish_attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "execution_attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "delivery_state" TEXT,
  ADD COLUMN "last_delivered_at" TIMESTAMP(3),
  ADD COLUMN "dead_lettered_at" TIMESTAMP(3),
  ADD COLUMN "bound_lease_token" INTEGER,
  ADD COLUMN "bound_writer_generation" INTEGER,
  ADD COLUMN "active_deadline_at" TIMESTAMP(3),
  ADD CONSTRAINT "ai_job_version_state" CHECK (
    ("schema_version" = 1 AND "delivery_state" IS NULL)
    OR ("schema_version" = 2 AND "status" = 'V2' AND "delivery_state" IS NOT NULL
      AND "delivery_state" IN ('PENDING', 'CLAIMED', 'DELIVERED', 'RETRY_WAIT', 'DEAD_LETTER', 'COMPLETE'))),
  ADD CONSTRAINT "ai_job_delivery_counters" CHECK (
    "delivery_revision" > 0 AND "publish_attempts" >= 0 AND "execution_attempts" >= 0
    AND ("bound_lease_token" IS NULL OR "bound_lease_token" >= 0)
    AND ("bound_writer_generation" IS NULL OR "bound_writer_generation" > 0));

CREATE INDEX "ai_job_delivery_due_idx"
  ON "ai_agent_job_outbox"("schema_version", "delivery_state", "next_attempt_at", "id");

CREATE TABLE "ai_background_job_replays" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "job_id" TEXT NOT NULL,
  "actor_id" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "request_hash" TEXT NOT NULL,
  "from_revision" INTEGER NOT NULL,
  "to_revision" INTEGER NOT NULL,
  "reason_code" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_background_job_replays_job_id_fkey" FOREIGN KEY ("job_id")
    REFERENCES "ai_agent_job_outbox"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "ai_replay_revisions" CHECK ("from_revision" > 0 AND "to_revision" = "from_revision" + 1)
);
CREATE UNIQUE INDEX "ai_background_job_replays_actor_id_idempotency_key_key"
  ON "ai_background_job_replays"("actor_id", "idempotency_key");
CREATE INDEX "ai_background_job_replays_job_id_created_at_idx"
  ON "ai_background_job_replays"("job_id", "created_at");

CREATE TABLE "ai_job_quarantines" (
  "id" TEXT NOT NULL PRIMARY KEY,
  "source_topic" TEXT NOT NULL,
  "source_partition" INTEGER NOT NULL,
  "source_offset" TEXT NOT NULL,
  "payload_hash" TEXT NOT NULL,
  "reason_code" TEXT NOT NULL,
  "trace_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "published_at" TIMESTAMP(3),
  "publish_attempts" INTEGER NOT NULL DEFAULT 0,
  "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "claim_token" TEXT,
  "locked_until" TIMESTAMP(3),
  CONSTRAINT "ai_quarantine_counters" CHECK ("source_partition" >= 0 AND "publish_attempts" >= 0)
);
CREATE UNIQUE INDEX "ai_quarantine_source_key"
  ON "ai_job_quarantines"("source_topic", "source_partition", "source_offset");
CREATE INDEX "ai_job_quarantines_published_at_next_attempt_at_idx"
  ON "ai_job_quarantines"("published_at", "next_attempt_at");

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexedu_ai_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON TABLE "ai_background_job_replays", "ai_job_quarantines" TO nexedu_ai_runtime;
  END IF;
END;
$$;
