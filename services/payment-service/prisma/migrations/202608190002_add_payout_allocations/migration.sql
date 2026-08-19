-- Links each earning to at most one payout. Existing payout/earning history is
-- intentionally not backfilled: it requires a separately reviewed reconciliation.
CREATE TABLE "payout_allocations" (
  "id" TEXT NOT NULL,
  "payout_id" TEXT NOT NULL,
  "earning_id" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payout_allocations_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "payout_allocations_earning_id_key" ON "payout_allocations"("earning_id");
CREATE UNIQUE INDEX "payout_allocations_payout_id_earning_id_key" ON "payout_allocations"("payout_id", "earning_id");
CREATE INDEX "payout_allocations_payout_id_idx" ON "payout_allocations"("payout_id");

ALTER TABLE "payout_allocations"
  ADD CONSTRAINT "payout_allocations_payout_id_fkey"
  FOREIGN KEY ("payout_id") REFERENCES "payouts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "payout_allocations"
  ADD CONSTRAINT "payout_allocations_earning_id_fkey"
  FOREIGN KEY ("earning_id") REFERENCES "instructor_earnings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
