CREATE TABLE "skill_support_requests" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "command_id" TEXT NOT NULL,
    "payload_hash" TEXT NOT NULL,
    "normalized_label" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "resolved_canonical_item_ids" JSONB,
    "admin_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "skill_support_requests_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "skill_support_requests_status_check" CHECK ("status" IN ('OPEN', 'RESOLVED', 'CLOSED'))
);

CREATE UNIQUE INDEX "skill_support_requests_owner_id_command_id_key"
    ON "skill_support_requests"("owner_id", "command_id");
CREATE UNIQUE INDEX "skill_support_requests_owner_id_normalized_label_key"
    ON "skill_support_requests"("owner_id", "normalized_label");
CREATE INDEX "skill_support_requests_status_updated_at_idx"
    ON "skill_support_requests"("status", "updated_at");

CREATE TABLE "career_ai_usage_receipts" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "policy_version" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "reserved_usd_micros" BIGINT NOT NULL,
    "actual_usd_micros" BIGINT,
    "outcome" TEXT,
    "deadline_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "settled_at" TIMESTAMP(3),
    CONSTRAINT "career_ai_usage_receipts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "career_ai_usage_receipts_status_check" CHECK ("status" IN ('RESERVED', 'SUCCEEDED', 'FAILED', 'UNKNOWN'))
);

CREATE UNIQUE INDEX "career_ai_usage_receipts_owner_id_request_id_key"
    ON "career_ai_usage_receipts"("owner_id", "request_id");
CREATE INDEX "career_ai_usage_receipts_owner_id_created_at_idx"
    ON "career_ai_usage_receipts"("owner_id", "created_at");

CREATE TABLE "career_ai_daily_usage" (
    "id" TEXT NOT NULL,
    "scope_key" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "reserved_usd_micros" BIGINT NOT NULL,
    "actual_usd_micros" BIGINT NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "career_ai_daily_usage_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "career_ai_daily_usage_scope_key_day_key"
    ON "career_ai_daily_usage"("scope_key", "day");
