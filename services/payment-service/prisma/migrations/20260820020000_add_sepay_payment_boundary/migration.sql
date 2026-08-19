-- Add SePay without rewriting immutable VNPay history. Runtime field names are
-- provider-neutral in Prisma while the legacy order-column names are preserved
-- temporarily through @map for a zero-copy transition.
ALTER TYPE "PaymentMethod" ADD VALUE IF NOT EXISTS 'SEPAY';
ALTER TABLE "orders" ALTER COLUMN "payment_method" SET DEFAULT 'SEPAY';

CREATE TABLE IF NOT EXISTS "payment_webhook_audits" (
  "id" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "provider_transaction_id" TEXT,
  "order_id" TEXT,
  "signature_valid" BOOLEAN NOT NULL DEFAULT false,
  "outcome" TEXT NOT NULL,
  "payload" JSONB NOT NULL,
  "note" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payment_webhook_audits_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "payment_webhook_audits_order_id_idx" ON "payment_webhook_audits"("order_id");
CREATE INDEX IF NOT EXISTS "payment_webhook_audits_provider_provider_transaction_id_idx" ON "payment_webhook_audits"("provider", "provider_transaction_id");
CREATE INDEX IF NOT EXISTS "payment_webhook_audits_created_at_idx" ON "payment_webhook_audits"("created_at");
ALTER TABLE "payment_webhook_audits" ADD CONSTRAINT "payment_webhook_audits_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "payment_provider_transactions" (
  "id" TEXT NOT NULL,
  "provider" TEXT NOT NULL,
  "provider_transaction_id" TEXT NOT NULL,
  "order_id" TEXT NOT NULL,
  "amount" DECIMAL(12,2) NOT NULL,
  "account_number" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "payment_provider_transactions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "payment_provider_transactions_provider_provider_transaction_id_key"
  ON "payment_provider_transactions"("provider", "provider_transaction_id");
CREATE INDEX IF NOT EXISTS "payment_provider_transactions_order_id_idx" ON "payment_provider_transactions"("order_id");
ALTER TABLE "payment_provider_transactions" ADD CONSTRAINT "payment_provider_transactions_order_id_fkey"
  FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
