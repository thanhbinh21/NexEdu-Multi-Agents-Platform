-- CreateEnum
CREATE TYPE "public"."AuditKind" AS ENUM ('CREATE_URL', 'RETURN', 'IPN');

-- AlterTable
ALTER TABLE "public"."outbox_events" ADD COLUMN     "aggregate_id" TEXT,
ADD COLUMN     "aggregate_type" TEXT,
ADD COLUMN     "error_message" TEXT,
ADD COLUMN     "event_type" TEXT,
ADD COLUMN     "processed_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "public"."vnpay_audits" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "kind" "public"."AuditKind" NOT NULL,
    "payload" JSONB NOT NULL,
    "signature" TEXT,
    "valid" BOOLEAN NOT NULL DEFAULT false,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vnpay_audits_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "vnpay_audits_kind_idx" ON "public"."vnpay_audits"("kind" ASC);

-- CreateIndex
CREATE INDEX "vnpay_audits_order_id_idx" ON "public"."vnpay_audits"("order_id" ASC);

-- AddForeignKey
ALTER TABLE "public"."vnpay_audits" ADD CONSTRAINT "vnpay_audits_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "public"."orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- RenameIndex
ALTER INDEX "public"."payment_provider_transactions_provider_provider_transaction_key" RENAME TO "payment_provider_transactions_provider_provider_transaction_id_";

-- RenameIndex
ALTER INDEX "public"."payment_reconciliation_items_provider_provider_transaction__key" RENAME TO "payment_reconciliation_items_provider_provider_transaction_id_k";

-- RenameIndex
ALTER INDEX "public"."notification_outbox_source_service_source_resource_type_sou_idx" RENAME TO "notification_outbox_source_service_source_resource_type_source_";
