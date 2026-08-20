-- CreateTable
CREATE TABLE "repair_preview_audits" (
    "id" TEXT NOT NULL,
    "anomaly_id" TEXT NOT NULL,
    "actor_user_id" TEXT NOT NULL,
    "trace_id" TEXT,
    "status" TEXT NOT NULL,
    "operation" TEXT,
    "expected_fingerprint" TEXT NOT NULL,
    "blocked_reasons" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "repair_preview_audits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "repair_preview_audits_anomaly_id_created_at_idx" ON "repair_preview_audits"("anomaly_id", "created_at");

-- CreateIndex
CREATE INDEX "repair_preview_audits_actor_user_id_created_at_idx" ON "repair_preview_audits"("actor_user_id", "created_at");

-- AddForeignKey
ALTER TABLE "repair_preview_audits" ADD CONSTRAINT "repair_preview_audits_anomaly_id_fkey" FOREIGN KEY ("anomaly_id") REFERENCES "anomalies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
