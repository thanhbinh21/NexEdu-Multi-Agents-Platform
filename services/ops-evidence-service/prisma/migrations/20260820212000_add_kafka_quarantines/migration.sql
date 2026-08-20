CREATE TYPE "KafkaQuarantineState" AS ENUM ('ACTIVE', 'EXPIRED');

CREATE TABLE "kafka_quarantines" (
    "id" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "source_service" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "trace_id" TEXT,
    "raw_payload_hash" TEXT NOT NULL,
    "state" "KafkaQuarantineState" NOT NULL DEFAULT 'ACTIVE',
    "delivery_count" INTEGER NOT NULL DEFAULT 1,
    "first_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(3) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "kafka_quarantines_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "kafka_quarantines_source_service_topic_raw_payload_hash_key" ON "kafka_quarantines"("source_service", "topic", "raw_payload_hash");
CREATE INDEX "kafka_quarantines_state_expires_at_idx" ON "kafka_quarantines"("state", "expires_at");
CREATE INDEX "kafka_quarantines_topic_last_seen_at_idx" ON "kafka_quarantines"("topic", "last_seen_at");
