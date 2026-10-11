CREATE TABLE "payment_reconciliation_items" (
  "id" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "provider_transaction_id" TEXT NOT NULL,
  "order_id" TEXT,
  "payment_code" TEXT,
  "amount" DECIMAL(12,2) NOT NULL,
  "currency" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "reason" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "resolution" TEXT,
  "resolved_by" TEXT,
  "resolved_at" TIMESTAMP(3),
  "evidence_hash" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "payment_reconciliation_items_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "payment_reconciliation_items_idempotency_key_key" ON "payment_reconciliation_items"("idempotency_key");
CREATE UNIQUE INDEX "payment_reconciliation_items_provider_provider_transaction_id_key" ON "payment_reconciliation_items"("provider", "provider_transaction_id");
CREATE INDEX "payment_reconciliation_items_status_created_at_idx" ON "payment_reconciliation_items"("status", "created_at");
CREATE INDEX "payment_reconciliation_items_order_id_idx" ON "payment_reconciliation_items"("order_id");

ALTER TABLE "payment_reconciliation_items"
  ADD CONSTRAINT "payment_reconciliation_items_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;
