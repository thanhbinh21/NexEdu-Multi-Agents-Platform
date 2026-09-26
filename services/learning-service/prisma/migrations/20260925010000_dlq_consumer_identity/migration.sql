ALTER TABLE "failed_events"
  ADD COLUMN "consumer_id" TEXT NOT NULL DEFAULT 'unknown';

UPDATE "failed_events"
SET "event_id" = 'legacy:' || md5("id")
WHERE "event_id" IS NULL;

ALTER TABLE "failed_events"
  ALTER COLUMN "event_id" SET NOT NULL;

ALTER TABLE "failed_events"
  DROP CONSTRAINT IF EXISTS "failed_events_topic_event_id_key";

CREATE UNIQUE INDEX "failed_events_topic_consumer_id_event_id_key"
  ON "failed_events"("topic", "consumer_id", "event_id");
