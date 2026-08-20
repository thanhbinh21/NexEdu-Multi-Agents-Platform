-- CreateTable
CREATE TABLE "journey_projections" (
    "id" TEXT NOT NULL,
    "journey_type" TEXT NOT NULL,
    "business_key" TEXT NOT NULL,
    "correlation_id" TEXT,
    "checksum" TEXT NOT NULL,
    "quality" "EvidenceQuality" NOT NULL DEFAULT 'UNKNOWN',
    "latest_occurred_at" TIMESTAMP(3),
    "fresh_until" TIMESTAMP(3),
    "projection" JSONB NOT NULL,
    "observed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "journey_projections_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "journey_projections_journey_type_business_key_key" ON "journey_projections"("journey_type", "business_key");

-- CreateIndex
CREATE INDEX "journey_projections_correlation_id_idx" ON "journey_projections"("correlation_id");

-- CreateIndex
CREATE INDEX "journey_projections_quality_observed_at_idx" ON "journey_projections"("quality", "observed_at");
