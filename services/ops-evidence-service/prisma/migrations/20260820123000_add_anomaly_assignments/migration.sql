-- AlterTable
ALTER TABLE "anomalies"
    ADD COLUMN "assigned_to_user_id" TEXT,
    ADD COLUMN "assigned_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "anomaly_assignments" (
    "id" TEXT NOT NULL,
    "anomaly_id" TEXT NOT NULL,
    "assignee_user_id" TEXT,
    "assigned_by_user_id" TEXT NOT NULL,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "anomaly_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "anomalies_assigned_to_user_id_state_idx" ON "anomalies"("assigned_to_user_id", "state");

-- CreateIndex
CREATE INDEX "anomaly_assignments_anomaly_id_assigned_at_idx" ON "anomaly_assignments"("anomaly_id", "assigned_at");

-- CreateIndex
CREATE INDEX "anomaly_assignments_assignee_user_id_assigned_at_idx" ON "anomaly_assignments"("assignee_user_id", "assigned_at");

-- AddForeignKey
ALTER TABLE "anomaly_assignments" ADD CONSTRAINT "anomaly_assignments_anomaly_id_fkey" FOREIGN KEY ("anomaly_id") REFERENCES "anomalies"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
