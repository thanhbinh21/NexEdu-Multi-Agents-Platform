-- R2/R3: Payment outbox exact-lookup indexes, failure_version CAS counter, and durable command receipts.
ALTER TABLE "outbox_events"
  ADD COLUMN IF NOT EXISTS "failure_version" INTEGER NOT NULL DEFAULT 0;

UPDATE "outbox_events"
  SET "failure_version" = 1
  WHERE "status" = 'FAILED' AND "failure_version" = 0;

CREATE INDEX IF NOT EXISTS "outbox_events_event_key_idx"
  ON "outbox_events" ("event_key");

CREATE INDEX IF NOT EXISTS "outbox_events_trace_id_idx"
  ON "outbox_events" ("trace_id");

CREATE INDEX IF NOT EXISTS "outbox_events_updated_cursor_idx"
  ON "outbox_events" ("updated_at" DESC, "id" DESC);

CREATE TABLE IF NOT EXISTS "outbox_recovery_commands" (
  "id" TEXT NOT NULL,
  "command_id" TEXT NOT NULL,
  "outbox_id" TEXT NOT NULL,
  "topic" TEXT NOT NULL,
  "actor_id" TEXT NOT NULL,
  "actor_role" TEXT NOT NULL,
  "expected_failure_version" INTEGER NOT NULL,
  "resulting_failure_version" INTEGER NOT NULL,
  "request_hash" TEXT NOT NULL,
  "reason_code" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "outcome" TEXT NOT NULL,
  "previous_status" TEXT NOT NULL,
  "resulting_status" TEXT NOT NULL,
  "audit_delivered" BOOLEAN,
  "trace_id" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "outbox_recovery_commands_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "outbox_recovery_commands_outbox_id_fkey"
    FOREIGN KEY ("outbox_id") REFERENCES "outbox_events" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS "outbox_recovery_commands_command_id_key"
  ON "outbox_recovery_commands" ("command_id");

CREATE UNIQUE INDEX IF NOT EXISTS "outbox_recovery_commands_outbox_id_expected_failure_version_key"
  ON "outbox_recovery_commands" ("outbox_id", "expected_failure_version");

CREATE INDEX IF NOT EXISTS "outbox_recovery_commands_outbox_id_created_at_idx"
  ON "outbox_recovery_commands" ("outbox_id", "created_at" DESC);

CREATE INDEX IF NOT EXISTS "outbox_recovery_commands_actor_id_created_at_idx"
  ON "outbox_recovery_commands" ("actor_id", "created_at" DESC);
