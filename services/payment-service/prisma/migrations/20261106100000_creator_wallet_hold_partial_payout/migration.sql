ALTER TYPE "EarningStatus" ADD VALUE IF NOT EXISTS 'HELD';

ALTER TABLE "commercial_policies"
  ADD COLUMN "earning_hold_hours" INTEGER NOT NULL DEFAULT 168,
  ADD COLUMN "payout_minimum" DECIMAL(12,2) NOT NULL DEFAULT 50000,
  ADD COLUMN "payout_maximum" DECIMAL(12,2) NOT NULL DEFAULT 10000000;

ALTER TABLE "instructor_earnings"
  ADD COLUMN "available_at" TIMESTAMPTZ;

ALTER TABLE "payouts"
  ADD COLUMN "minimum_amount" DECIMAL(12,2),
  ADD COLUMN "maximum_amount" DECIMAL(12,2),
  ADD COLUMN "idempotency_key" TEXT,
  ADD COLUMN "request_hash" TEXT,
  ADD COLUMN "settlement_idempotency_key" TEXT,
  ADD COLUMN "settlement_request_hash" TEXT,
  ADD COLUMN "transfer_started_at" TIMESTAMPTZ,
  ADD COLUMN "transfer_started_by" TEXT;

ALTER TABLE "payout_allocations"
  ADD COLUMN "status" TEXT NOT NULL DEFAULT 'RESERVED';

ALTER TABLE "payout_attempts"
  ADD COLUMN "idempotency_key" TEXT,
  ADD COLUMN "request_hash" TEXT;

UPDATE "payout_allocations" AS allocation
SET "status" = CASE payout."status"
  WHEN 'PAID' THEN 'SETTLED'
  WHEN 'REJECTED' THEN 'RELEASED'
  ELSE 'RESERVED'
END
FROM "payouts" AS payout
WHERE payout."id" = allocation."payout_id";

DROP INDEX IF EXISTS "payout_allocations_earning_id_key";
CREATE INDEX "payout_allocations_payout_id_status_idx"
  ON "payout_allocations"("payout_id", "status");
CREATE INDEX "payout_allocations_earning_id_status_idx"
  ON "payout_allocations"("earning_id", "status");
CREATE UNIQUE INDEX "payouts_idempotency_key_key"
  ON "payouts"("idempotency_key");
CREATE UNIQUE INDEX "payouts_settlement_idempotency_key_key"
  ON "payouts"("settlement_idempotency_key");
CREATE UNIQUE INDEX "payout_attempts_idempotency_key_key"
  ON "payout_attempts"("idempotency_key");
CREATE UNIQUE INDEX "payouts_one_open_request_per_creator_key"
  ON "payouts"("instructor_id")
  WHERE "status" IN ('PENDING', 'APPROVED');
