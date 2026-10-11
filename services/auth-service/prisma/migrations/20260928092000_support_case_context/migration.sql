ALTER TABLE "support_tickets"
  ADD COLUMN "context_verified_at" TIMESTAMP(3),
  ADD COLUMN "context_evidence_hash" TEXT,
  ADD COLUMN "case_version" INTEGER NOT NULL DEFAULT 1;

CREATE TABLE "support_case_events" (
  "id" TEXT NOT NULL,
  "ticket_id" TEXT NOT NULL,
  "event_type" TEXT NOT NULL,
  "actor_id" TEXT NOT NULL,
  "actor_role" TEXT NOT NULL,
  "reason" TEXT,
  "evidence_hash" TEXT,
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_case_events_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "support_case_events_ticket_id_created_at_idx" ON "support_case_events"("ticket_id", "created_at");
CREATE INDEX "support_case_events_event_type_created_at_idx" ON "support_case_events"("event_type", "created_at");

ALTER TABLE "support_case_events"
  ADD CONSTRAINT "support_case_events_ticket_id_fkey"
  FOREIGN KEY ("ticket_id") REFERENCES "support_tickets"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
