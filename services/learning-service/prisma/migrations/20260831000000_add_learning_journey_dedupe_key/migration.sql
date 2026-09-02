ALTER TABLE "learning_journey_events"
  ADD COLUMN "dedupe_key" TEXT;

UPDATE "learning_journey_events"
SET "dedupe_key" = 'legacy:' || "id"
WHERE "dedupe_key" IS NULL;

ALTER TABLE "learning_journey_events"
  ALTER COLUMN "dedupe_key" SET NOT NULL;

CREATE UNIQUE INDEX "learning_journey_events_dedupe_key_key" ON "learning_journey_events"("dedupe_key");
