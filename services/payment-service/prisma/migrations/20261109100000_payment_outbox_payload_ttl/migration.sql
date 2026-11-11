ALTER TABLE "outbox_events"
  ADD COLUMN "payload_pruned_at" TIMESTAMPTZ;

CREATE INDEX "outbox_events_ttl_idx"
  ON "outbox_events" ("status", "payload_pruned_at", "published_at");
