-- CreateEnum
CREATE TYPE "AnomalyState" AS ENUM ('OPEN', 'RESOLVED');

-- CreateTable
CREATE TABLE "anomalies" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "detector_version" TEXT NOT NULL,
    "business_key" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "state" "AnomalyState" NOT NULL DEFAULT 'OPEN',
    "first_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolved_at" TIMESTAMP(3),
    "snapshot" JSONB NOT NULL,

    CONSTRAINT "anomalies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "anomaly_occurrences" (
    "id" TEXT NOT NULL,
    "anomaly_id" TEXT NOT NULL,
    "observed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "snapshot" JSONB NOT NULL,

    CONSTRAINT "anomaly_occurrences_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "anomalies_fingerprint_key" ON "anomalies"("fingerprint");

-- CreateIndex
CREATE INDEX "anomalies_state_last_seen_at_idx" ON "anomalies"("state", "last_seen_at");

-- CreateIndex
CREATE INDEX "anomalies_code_business_key_idx" ON "anomalies"("code", "business_key");

-- CreateIndex
CREATE INDEX "anomaly_occurrences_anomaly_id_observed_at_idx" ON "anomaly_occurrences"("anomaly_id", "observed_at");

-- AddForeignKey
ALTER TABLE "anomaly_occurrences" ADD CONSTRAINT "anomaly_occurrences_anomaly_id_fkey" FOREIGN KEY ("anomaly_id") REFERENCES "anomalies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
