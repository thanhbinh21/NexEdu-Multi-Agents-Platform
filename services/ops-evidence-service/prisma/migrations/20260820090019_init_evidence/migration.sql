-- CreateEnum
CREATE TYPE "EvidenceQuality" AS ENUM ('FRESH', 'STALE', 'PARTIAL', 'UNKNOWN');

-- CreateTable
CREATE TABLE "evidence_items" (
    "id" TEXT NOT NULL,
    "evidence_type" TEXT NOT NULL,
    "schema_version" INTEGER NOT NULL DEFAULT 1,
    "source_service" TEXT NOT NULL,
    "source_resource_type" TEXT NOT NULL,
    "source_resource_id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "trace_id" TEXT,
    "correlation_id" TEXT,
    "causation_id" TEXT,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "observed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "fresh_until" TIMESTAMP(3),
    "quality" "EvidenceQuality" NOT NULL DEFAULT 'UNKNOWN',
    "redaction_class" TEXT NOT NULL DEFAULT 'INTERNAL',
    "payload_hash" TEXT NOT NULL,
    "payload" JSONB NOT NULL,

    CONSTRAINT "evidence_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "evidence_items_correlation_id_idx" ON "evidence_items"("correlation_id");

-- CreateIndex
CREATE INDEX "evidence_items_source_resource_type_source_resource_id_idx" ON "evidence_items"("source_resource_type", "source_resource_id");

-- CreateIndex
CREATE INDEX "evidence_items_observed_at_idx" ON "evidence_items"("observed_at");

-- CreateIndex
CREATE UNIQUE INDEX "evidence_items_source_service_event_id_key" ON "evidence_items"("source_service", "event_id");
