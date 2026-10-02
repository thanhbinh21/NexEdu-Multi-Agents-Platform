CREATE TABLE "reconciliation_findings" (
  "id" TEXT NOT NULL,
  "invariant_key" TEXT NOT NULL,
  "invariant_type" TEXT NOT NULL,
  "owner_service" TEXT NOT NULL,
  "severity" TEXT NOT NULL,
  "classification" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'OPEN',
  "evidence_hash" TEXT NOT NULL,
  "snapshot" JSONB NOT NULL,
  "first_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "resolved_at" TIMESTAMP(3),
  "resolved_by" TEXT,
  "resolution" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "reconciliation_findings_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "reconciliation_findings_invariant_key_key" ON "reconciliation_findings"("invariant_key");
CREATE INDEX "reconciliation_findings_status_severity_last_seen_at_idx" ON "reconciliation_findings"("status", "severity", "last_seen_at");
CREATE INDEX "reconciliation_findings_invariant_type_classification_idx" ON "reconciliation_findings"("invariant_type", "classification");
