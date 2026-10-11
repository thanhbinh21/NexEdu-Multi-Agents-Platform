ALTER TABLE "orders"
  ADD COLUMN "commercial_policy_id" TEXT,
  ADD COLUMN "commercial_policy_version" TEXT,
  ADD COLUMN "commercial_policy_snapshot" JSONB;

CREATE TABLE "commercial_policies" (
  "id" TEXT NOT NULL,
  "version" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "revenue_share_pct" DECIMAL(5,4) NOT NULL,
  "platform_fee_pct" DECIMAL(5,4) NOT NULL,
  "currency" TEXT NOT NULL DEFAULT 'VND',
  "effective_from" TIMESTAMP(3) NOT NULL,
  "effective_to" TIMESTAMP(3),
  "reason" TEXT NOT NULL,
  "actor_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "commercial_policies_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "commercial_policies_version_key" ON "commercial_policies"("version");
CREATE INDEX "commercial_policies_status_effective_from_idx" ON "commercial_policies"("status", "effective_from");
CREATE INDEX "orders_commercial_policy_id_idx" ON "orders"("commercial_policy_id");
ALTER TABLE "orders" ADD CONSTRAINT "orders_commercial_policy_id_fkey"
  FOREIGN KEY ("commercial_policy_id") REFERENCES "commercial_policies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "payouts"
  ADD COLUMN "policy_version" TEXT,
  ADD COLUMN "destination_snapshot" JSONB,
  ADD COLUMN "settlement_reference" TEXT,
  ADD COLUMN "settled_at" TIMESTAMP(3),
  ADD COLUMN "attempt_count" INTEGER NOT NULL DEFAULT 0;
CREATE UNIQUE INDEX "payouts_settlement_reference_key" ON "payouts"("settlement_reference");

CREATE TABLE "payout_attempts" (
  "id" TEXT NOT NULL,
  "payout_id" TEXT NOT NULL,
  "attempt_number" INTEGER NOT NULL,
  "status" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "destination_snapshot" JSONB NOT NULL,
  "provider_reference" TEXT,
  "failure_reason" TEXT,
  "actor_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "settled_at" TIMESTAMP(3),
  CONSTRAINT "payout_attempts_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "payout_attempts_payout_id_attempt_number_key" ON "payout_attempts"("payout_id", "attempt_number");
CREATE INDEX "payout_attempts_status_created_at_idx" ON "payout_attempts"("status", "created_at");
ALTER TABLE "payout_attempts" ADD CONSTRAINT "payout_attempts_payout_id_fkey"
  FOREIGN KEY ("payout_id") REFERENCES "payouts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "refunds" (
  "id" TEXT NOT NULL,
  "order_id" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'REQUESTED',
  "amount" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "requested_by" TEXT NOT NULL,
  "provider_reference" TEXT,
  "failure_reason" TEXT,
  "attempt_count" INTEGER NOT NULL DEFAULT 0,
  "requested_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "execution_pending_at" TIMESTAMP(3),
  "confirmed_at" TIMESTAMP(3),
  "failed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "refunds_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "refunds_order_id_key" ON "refunds"("order_id");
CREATE UNIQUE INDEX "refunds_provider_reference_key" ON "refunds"("provider_reference");
CREATE INDEX "refunds_status_created_at_idx" ON "refunds"("status", "created_at");
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE TABLE "refund_events" (
  "id" TEXT NOT NULL,
  "refund_id" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "actor_id" TEXT NOT NULL,
  "actor_role" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "settlement_reference" TEXT,
  "evidence_hash" TEXT,
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "refund_events_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "refund_events_refund_id_created_at_idx" ON "refund_events"("refund_id", "created_at");
ALTER TABLE "refund_events" ADD CONSTRAINT "refund_events_refund_id_fkey"
  FOREIGN KEY ("refund_id") REFERENCES "refunds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
