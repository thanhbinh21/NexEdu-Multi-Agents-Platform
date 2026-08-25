-- AlterTable
ALTER TABLE "anomalies"
    ADD COLUMN "evidence_quality" "EvidenceQuality" NOT NULL DEFAULT 'UNKNOWN',
    ADD COLUMN "evidence_observed_at" TIMESTAMP(3),
    ADD COLUMN "evidence_fresh_until" TIMESTAMP(3),
    ADD COLUMN "evidence_provenance" JSONB;

-- CreateIndex
CREATE INDEX "anomalies_evidence_quality_evidence_fresh_until_idx" ON "anomalies"("evidence_quality", "evidence_fresh_until");
