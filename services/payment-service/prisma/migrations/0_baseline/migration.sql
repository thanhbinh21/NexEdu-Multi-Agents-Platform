-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "OrderStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'EXPIRED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "OrderProductType" AS ENUM ('COURSE', 'CREATOR_PATH');

-- CreateEnum
CREATE TYPE "PaymentMethod" AS ENUM ('SEPAY');

-- CreateEnum
CREATE TYPE "EarningStatus" AS ENUM ('HELD', 'PENDING', 'AVAILABLE', 'WITHDRAWN', 'REFUNDED');

-- CreateEnum
CREATE TYPE "PayoutStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'PAID');

-- CreateEnum
CREATE TYPE "OutboxStatus" AS ENUM ('PENDING', 'PROCESSING', 'PUBLISHED', 'FAILED');

-- CreateTable
CREATE TABLE "orders" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "product_type" "OrderProductType" NOT NULL DEFAULT 'COURSE',
    "course_id" TEXT,
    "course_version_id" TEXT,
    "creator_path_id" TEXT,
    "product_title" TEXT,
    "purchase_manifest" JSONB,
    "instructor_id" TEXT NOT NULL,
    "course_title" TEXT,
    "amount" DECIMAL(12,2) NOT NULL,
    "revenue_share_pct" DECIMAL(5,4) NOT NULL DEFAULT 0.7000,
    "platform_fee_pct" DECIMAL(5,4) NOT NULL DEFAULT 0.3000,
    "commercial_policy_id" TEXT,
    "commercial_policy_version" TEXT,
    "commercial_policy_snapshot" JSONB,
    "currency" TEXT NOT NULL DEFAULT 'VND',
    "status" "OrderStatus" NOT NULL DEFAULT 'PENDING',
    "payment_method" "PaymentMethod" NOT NULL DEFAULT 'SEPAY',
    "payment_code" TEXT NOT NULL,
    "payment_qr_url" TEXT,
    "provider_transaction_id" TEXT,
    "provider_bank_code" TEXT,
    "provider_response_code" TEXT,
    "failure_reason" TEXT,
    "paid_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3),
    "trace_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "orders_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_lines" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "line_id" TEXT NOT NULL,
    "content_id" TEXT NOT NULL,
    "course_version_id" TEXT NOT NULL,
    "content_title" TEXT NOT NULL,
    "content_slug" TEXT,
    "unit_price" DECIMAL(12,2) NOT NULL,
    "charged_amount" DECIMAL(12,2) NOT NULL,
    "access_at_quote" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_lines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_path_purchase_quotes" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "path_id" TEXT NOT NULL,
    "path_revision" INTEGER NOT NULL,
    "path_fingerprint" TEXT NOT NULL,
    "manifest" JSONB NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'VND',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "order_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creator_path_purchase_quotes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "order_events" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "payload" JSONB NOT NULL,
    "metadata" JSONB,
    "occurred_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "order_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_webhook_audits" (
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

-- CreateTable
CREATE TABLE "commercial_policies" (
    "id" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "revenue_share_pct" DECIMAL(5,4) NOT NULL,
    "platform_fee_pct" DECIMAL(5,4) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'VND',
    "effective_from" TIMESTAMP(3) NOT NULL,
    "effective_to" TIMESTAMP(3),
    "earning_hold_hours" INTEGER NOT NULL DEFAULT 168,
    "payout_minimum" DECIMAL(12,2) NOT NULL DEFAULT 50000,
    "payout_maximum" DECIMAL(12,2) NOT NULL DEFAULT 10000000,
    "reason" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "base_policy_id" TEXT,
    "proposed_by" TEXT,
    "approved_by" TEXT,
    "approved_at" TIMESTAMP(3),
    "rejected_by" TEXT,
    "rejected_at" TIMESTAMP(3),
    "rejected_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "commercial_policies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_provider_transactions" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_transaction_id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "account_number" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_provider_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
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

-- CreateTable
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

-- CreateTable
CREATE TABLE "instructor_earnings" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "instructor_id" TEXT NOT NULL,
    "course_id" TEXT,
    "creator_path_id" TEXT,
    "gross_amount" DECIMAL(12,2) NOT NULL,
    "platform_fee" DECIMAL(12,2) NOT NULL DEFAULT 0.30,
    "revenue_share_pct" DECIMAL(5,4) NOT NULL DEFAULT 0.7000,
    "platform_fee_pct" DECIMAL(5,4) NOT NULL DEFAULT 0.3000,
    "net_amount" DECIMAL(12,2) NOT NULL,
    "status" "EarningStatus" NOT NULL DEFAULT 'PENDING',
    "available_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "instructor_earnings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "instructor_payout_profiles" (
    "id" TEXT NOT NULL,
    "instructor_id" TEXT NOT NULL,
    "bank_name" TEXT NOT NULL,
    "bank_account" TEXT NOT NULL,
    "bank_account_masked" TEXT NOT NULL,
    "account_holder" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "instructor_payout_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payouts" (
    "id" TEXT NOT NULL,
    "instructor_id" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "minimum_amount" DECIMAL(12,2),
    "maximum_amount" DECIMAL(12,2),
    "bank_account_masked" TEXT NOT NULL,
    "status" "PayoutStatus" NOT NULL DEFAULT 'PENDING',
    "admin_note" TEXT,
    "policy_version" TEXT,
    "destination_snapshot" JSONB,
    "idempotency_key" TEXT,
    "request_hash" TEXT,
    "settlement_reference" TEXT,
    "settlement_idempotency_key" TEXT,
    "settlement_request_hash" TEXT,
    "transfer_started_at" TIMESTAMPTZ(6),
    "transfer_started_by" TEXT,
    "settled_at" TIMESTAMP(3),
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "processed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "payouts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payout_attempts" (
    "id" TEXT NOT NULL,
    "payout_id" TEXT NOT NULL,
    "attempt_number" INTEGER NOT NULL,
    "idempotency_key" TEXT,
    "request_hash" TEXT,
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

-- CreateTable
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

-- CreateTable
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

-- CreateTable
CREATE TABLE "payout_allocations" (
    "id" TEXT NOT NULL,
    "payout_id" TEXT NOT NULL,
    "earning_id" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'RESERVED',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payout_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox_events" (
    "id" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "event_key" TEXT,
    "dedupe_key" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "trace_id" TEXT,
    "status" "OutboxStatus" NOT NULL DEFAULT 'PENDING',
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_error" TEXT,
    "published_at" TIMESTAMP(3),
    "payload_pruned_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_outbox" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "recipient_user_id" TEXT NOT NULL,
    "recipient_role" TEXT,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "source_service" TEXT NOT NULL,
    "source_resource_type" TEXT NOT NULL,
    "source_resource_id" TEXT NOT NULL,
    "trace_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_error" TEXT,
    "delivered_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_outbox_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "orders_payment_code_key" ON "orders"("payment_code");

-- CreateIndex
CREATE INDEX "orders_user_id_idx" ON "orders"("user_id");

-- CreateIndex
CREATE INDEX "orders_course_id_idx" ON "orders"("course_id");

-- CreateIndex
CREATE INDEX "orders_creator_path_id_idx" ON "orders"("creator_path_id");

-- CreateIndex
CREATE INDEX "orders_product_type_user_id_status_idx" ON "orders"("product_type", "user_id", "status");

-- CreateIndex
CREATE INDEX "orders_course_version_id_idx" ON "orders"("course_version_id");

-- CreateIndex
CREATE INDEX "orders_commercial_policy_id_idx" ON "orders"("commercial_policy_id");

-- CreateIndex
CREATE INDEX "orders_status_idx" ON "orders"("status");

-- CreateIndex
CREATE INDEX "orders_created_at_idx" ON "orders"("created_at" DESC);

-- CreateIndex
CREATE INDEX "order_lines_content_id_order_id_idx" ON "order_lines"("content_id", "order_id");

-- CreateIndex
CREATE UNIQUE INDEX "order_lines_order_id_line_id_key" ON "order_lines"("order_id", "line_id");

-- CreateIndex
CREATE INDEX "creator_path_purchase_quotes_user_id_path_id_expires_at_idx" ON "creator_path_purchase_quotes"("user_id", "path_id", "expires_at");

-- CreateIndex
CREATE INDEX "creator_path_purchase_quotes_order_id_idx" ON "creator_path_purchase_quotes"("order_id");

-- CreateIndex
CREATE INDEX "order_events_order_id_idx" ON "order_events"("order_id");

-- CreateIndex
CREATE INDEX "order_events_event_type_idx" ON "order_events"("event_type");

-- CreateIndex
CREATE INDEX "order_events_occurred_at_idx" ON "order_events"("occurred_at");

-- CreateIndex
CREATE UNIQUE INDEX "order_events_order_id_version_key" ON "order_events"("order_id", "version");

-- CreateIndex
CREATE INDEX "payment_webhook_audits_order_id_idx" ON "payment_webhook_audits"("order_id");

-- CreateIndex
CREATE INDEX "payment_webhook_audits_provider_provider_transaction_id_idx" ON "payment_webhook_audits"("provider", "provider_transaction_id");

-- CreateIndex
CREATE INDEX "payment_webhook_audits_created_at_idx" ON "payment_webhook_audits"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "commercial_policies_version_key" ON "commercial_policies"("version");

-- CreateIndex
CREATE INDEX "commercial_policies_status_effective_from_idx" ON "commercial_policies"("status", "effective_from");

-- CreateIndex
CREATE INDEX "payment_provider_transactions_order_id_idx" ON "payment_provider_transactions"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_provider_transactions_provider_provider_transaction_key" ON "payment_provider_transactions"("provider", "provider_transaction_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_reconciliation_items_idempotency_key_key" ON "payment_reconciliation_items"("idempotency_key");

-- CreateIndex
CREATE INDEX "payment_reconciliation_items_status_created_at_idx" ON "payment_reconciliation_items"("status", "created_at");

-- CreateIndex
CREATE INDEX "payment_reconciliation_items_order_id_idx" ON "payment_reconciliation_items"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_reconciliation_items_provider_provider_transaction__key" ON "payment_reconciliation_items"("provider", "provider_transaction_id");

-- CreateIndex
CREATE UNIQUE INDEX "reconciliation_findings_invariant_key_key" ON "reconciliation_findings"("invariant_key");

-- CreateIndex
CREATE INDEX "reconciliation_findings_status_severity_last_seen_at_idx" ON "reconciliation_findings"("status", "severity", "last_seen_at");

-- CreateIndex
CREATE INDEX "reconciliation_findings_invariant_type_classification_idx" ON "reconciliation_findings"("invariant_type", "classification");

-- CreateIndex
CREATE UNIQUE INDEX "instructor_earnings_order_id_key" ON "instructor_earnings"("order_id");

-- CreateIndex
CREATE INDEX "instructor_earnings_instructor_id_idx" ON "instructor_earnings"("instructor_id");

-- CreateIndex
CREATE INDEX "instructor_earnings_course_id_idx" ON "instructor_earnings"("course_id");

-- CreateIndex
CREATE UNIQUE INDEX "instructor_payout_profiles_instructor_id_key" ON "instructor_payout_profiles"("instructor_id");

-- CreateIndex
CREATE INDEX "instructor_payout_profiles_updated_at_idx" ON "instructor_payout_profiles"("updated_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "payouts_idempotency_key_key" ON "payouts"("idempotency_key");

-- CreateIndex
CREATE UNIQUE INDEX "payouts_settlement_reference_key" ON "payouts"("settlement_reference");

-- CreateIndex
CREATE UNIQUE INDEX "payouts_settlement_idempotency_key_key" ON "payouts"("settlement_idempotency_key");

-- CreateIndex
CREATE INDEX "payouts_instructor_id_idx" ON "payouts"("instructor_id");

-- CreateIndex
CREATE INDEX "payouts_status_idx" ON "payouts"("status");

-- CreateIndex
CREATE INDEX "payouts_created_at_idx" ON "payouts"("created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "payout_attempts_idempotency_key_key" ON "payout_attempts"("idempotency_key");

-- CreateIndex
CREATE INDEX "payout_attempts_status_created_at_idx" ON "payout_attempts"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "payout_attempts_payout_id_attempt_number_key" ON "payout_attempts"("payout_id", "attempt_number");

-- CreateIndex
CREATE UNIQUE INDEX "refunds_order_id_key" ON "refunds"("order_id");

-- CreateIndex
CREATE UNIQUE INDEX "refunds_provider_reference_key" ON "refunds"("provider_reference");

-- CreateIndex
CREATE INDEX "refunds_status_created_at_idx" ON "refunds"("status", "created_at");

-- CreateIndex
CREATE INDEX "refund_events_refund_id_created_at_idx" ON "refund_events"("refund_id", "created_at");

-- CreateIndex
CREATE INDEX "payout_allocations_payout_id_status_idx" ON "payout_allocations"("payout_id", "status");

-- CreateIndex
CREATE INDEX "payout_allocations_earning_id_status_idx" ON "payout_allocations"("earning_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "payout_allocations_payout_id_earning_id_key" ON "payout_allocations"("payout_id", "earning_id");

-- CreateIndex
CREATE UNIQUE INDEX "outbox_events_dedupe_key_key" ON "outbox_events"("dedupe_key");

-- CreateIndex
CREATE INDEX "outbox_events_status_next_attempt_at_idx" ON "outbox_events"("status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "outbox_events_ttl_idx" ON "outbox_events"("status", "payload_pruned_at", "published_at");

-- CreateIndex
CREATE INDEX "outbox_events_topic_idx" ON "outbox_events"("topic");

-- CreateIndex
CREATE UNIQUE INDEX "notification_outbox_event_id_key" ON "notification_outbox"("event_id");

-- CreateIndex
CREATE INDEX "notification_outbox_status_next_attempt_at_idx" ON "notification_outbox"("status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "notification_outbox_source_service_source_resource_type_sou_idx" ON "notification_outbox"("source_service", "source_resource_type", "source_resource_id");

-- AddForeignKey
ALTER TABLE "orders" ADD CONSTRAINT "orders_commercial_policy_id_fkey" FOREIGN KEY ("commercial_policy_id") REFERENCES "commercial_policies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "order_lines" ADD CONSTRAINT "order_lines_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_path_purchase_quotes" ADD CONSTRAINT "creator_path_purchase_quotes_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_webhook_audits" ADD CONSTRAINT "payment_webhook_audits_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_provider_transactions" ADD CONSTRAINT "payment_provider_transactions_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_reconciliation_items" ADD CONSTRAINT "payment_reconciliation_items_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_attempts" ADD CONSTRAINT "payout_attempts_payout_id_fkey" FOREIGN KEY ("payout_id") REFERENCES "payouts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refunds" ADD CONSTRAINT "refunds_order_id_fkey" FOREIGN KEY ("order_id") REFERENCES "orders"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refund_events" ADD CONSTRAINT "refund_events_refund_id_fkey" FOREIGN KEY ("refund_id") REFERENCES "refunds"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_allocations" ADD CONSTRAINT "payout_allocations_payout_id_fkey" FOREIGN KEY ("payout_id") REFERENCES "payouts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payout_allocations" ADD CONSTRAINT "payout_allocations_earning_id_fkey" FOREIGN KEY ("earning_id") REFERENCES "instructor_earnings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Native SQL invariants (Phase 2 clean baseline)
CREATE UNIQUE INDEX "payouts_one_open_request_per_creator_key"
  ON "payouts"("instructor_id")
  WHERE "status" IN ('PENDING', 'APPROVED');
