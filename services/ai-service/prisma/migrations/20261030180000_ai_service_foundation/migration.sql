-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "AiProviderAttemptPhase" AS ENUM ('COUNT_TOKENS', 'GENERATE');

-- CreateEnum
CREATE TYPE "AiProviderDispatchState" AS ENUM ('NOT_SENT', 'RESERVED', 'DISPATCHING', 'SETTLED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "AiRuntimeAuthorityState" AS ENUM ('ACTIVE', 'DRAINING', 'FROZEN');

-- CreateTable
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

    CONSTRAINT "career_ai_usage_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "career_ai_daily_usage" (
    "id" TEXT NOT NULL,
    "scope_key" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "reserved_usd_micros" BIGINT NOT NULL,
    "actual_usd_micros" BIGINT NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "career_ai_daily_usage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_operator_tasks" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "taskRevision" INTEGER NOT NULL DEFAULT 1,
    "executionMode" TEXT NOT NULL DEFAULT 'OPERATOR',
    "evalBatchId" TEXT,
    "evalBatchStartDay" DATE,
    "payload" JSONB,
    "checkpoint" JSONB,
    "controls" JSONB NOT NULL DEFAULT '{}',
    "consentVersion" TEXT NOT NULL,
    "profileVersion" TEXT NOT NULL,
    "manifestVersion" TEXT NOT NULL,
    "policyVersion" TEXT NOT NULL,
    "currentOperationId" TEXT,
    "leaseToken" INTEGER NOT NULL DEFAULT 0,
    "leaseUntil" TIMESTAMP(3),
    "heartbeatAt" TIMESTAMP(3),
    "workerSlot" INTEGER,
    "activeUsedMs" INTEGER NOT NULL DEFAULT 0,
    "segmentStartedAt" TIMESTAMP(3),
    "decisionCount" INTEGER NOT NULL DEFAULT 0,
    "toolCount" INTEGER NOT NULL DEFAULT 0,
    "reservedUsdMicros" BIGINT NOT NULL DEFAULT 0,
    "actualUsdMicros" BIGINT NOT NULL DEFAULT 0,
    "outcome" JSONB,
    "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "workingExpiresAt" TIMESTAMP(3) NOT NULL,
    "metadataExpiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "learning_operator_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_operator_operations" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "proposalRevision" INTEGER NOT NULL,
    "kind" TEXT NOT NULL,
    "payload" JSONB,
    "projection" JSONB,
    "recipeHash" TEXT NOT NULL,
    "effectiveHash" TEXT NOT NULL,
    "sourceFingerprint" TEXT NOT NULL,
    "documentHash" TEXT NOT NULL,
    "initStateHash" TEXT NOT NULL,
    "commandId" TEXT NOT NULL,
    "grantAt" TIMESTAMP(3),
    "grantExpiresAt" TIMESTAMP(3),
    "grantFence" INTEGER,
    "grantPolicy" TEXT,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "proof" JSONB,
    "receiptKey" TEXT,
    "planId" TEXT,
    "readback" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "learning_operator_operations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_operator_usage_attempts" (
    "id" TEXT NOT NULL,
    "taskId" TEXT NOT NULL,
    "attemptNumber" INTEGER NOT NULL,
    "requestId" TEXT NOT NULL,
    "profileVersion" TEXT NOT NULL,
    "pricingVersion" TEXT NOT NULL,
    "dispatchDay" DATE NOT NULL,
    "reservedUsdMicros" BIGINT NOT NULL,
    "actualUsdMicros" BIGINT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "deadlineAt" TIMESTAMP(3) NOT NULL,
    "outcome" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "settledAt" TIMESTAMP(3),

    CONSTRAINT "learning_operator_usage_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_operator_daily_usage" (
    "id" TEXT NOT NULL,
    "scopeKey" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "reservedUsdMicros" BIGINT NOT NULL DEFAULT 0,
    "actualUsdMicros" BIGINT NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "learning_operator_daily_usage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_companion_conversations" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "nextSequence" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "termsVersion" TEXT NOT NULL,
    "profileVersion" TEXT NOT NULL,
    "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "payloadExpiresAt" TIMESTAMP(3) NOT NULL,
    "metadataExpiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "learning_companion_conversations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_companion_turns" (
    "id" TEXT NOT NULL,
    "conversationId" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "sequence" INTEGER NOT NULL,
    "conversationRevision" INTEGER NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "input" JSONB,
    "result" JSONB,
    "reason" TEXT,
    "usageJournal" JSONB,
    "dispatchState" TEXT NOT NULL DEFAULT 'NOT_SENT',
    "cancelReceipt" JSONB,
    "leaseToken" INTEGER NOT NULL DEFAULT 0,
    "leaseUntil" TIMESTAMP(3),
    "heartbeatAt" TIMESTAMP(3),
    "workerSlot" INTEGER,
    "acceptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "payloadExpiresAt" TIMESTAMP(3) NOT NULL,
    "metadataExpiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "learning_companion_turns_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_provider_requests" (
    "id" TEXT NOT NULL,
    "caller_service" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "input_hash" TEXT NOT NULL,
    "capability" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "profile_version" TEXT NOT NULL,
    "owner_resource_ref" TEXT,
    "policy_version" TEXT NOT NULL,
    "provider" TEXT,
    "project_id" TEXT,
    "model" TEXT,
    "deadline_at" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ADMITTED',
    "result_ref" TEXT,
    "result" JSONB,
    "result_expires_at" TIMESTAMP(3),
    "dispatch_generation" INTEGER NOT NULL DEFAULT 1,
    "legacy_source_ref" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_provider_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_provider_attempts" (
    "id" TEXT NOT NULL,
    "request_row_id" TEXT NOT NULL,
    "attempt_number" INTEGER NOT NULL,
    "attempt_id" TEXT NOT NULL,
    "phase" "AiProviderAttemptPhase" NOT NULL,
    "dispatch_state" "AiProviderDispatchState" NOT NULL DEFAULT 'NOT_SENT',
    "reservation_id" TEXT,
    "quota_pool" TEXT,
    "policy_version" TEXT NOT NULL,
    "reserved_input_tokens" INTEGER,
    "observed_input_tokens" INTEGER,
    "reserved_output_tokens" INTEGER,
    "observed_output_tokens" INTEGER,
    "reserved_usd_micros" BIGINT NOT NULL DEFAULT 0,
    "observed_usd_micros" BIGINT,
    "deadline_at" TIMESTAMP(3) NOT NULL,
    "outcome" TEXT,
    "provider_request_id" TEXT,
    "response_hash" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "settled_at" TIMESTAMP(3),

    CONSTRAINT "ai_provider_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_provider_daily_usage" (
    "id" TEXT NOT NULL,
    "scope_key" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "reserved_usd_micros" BIGINT NOT NULL DEFAULT 0,
    "actual_usd_micros" BIGINT NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_provider_daily_usage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_runtime_authorities" (
    "id" TEXT NOT NULL DEFAULT 'ai',
    "generation" INTEGER NOT NULL DEFAULT 1,
    "epoch" INTEGER NOT NULL DEFAULT 1,
    "state" "AiRuntimeAuthorityState" NOT NULL DEFAULT 'FROZEN',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_runtime_authorities_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "career_ai_usage_receipts_owner_id_created_at_idx" ON "career_ai_usage_receipts"("owner_id", "created_at");

-- CreateIndex
CREATE INDEX "career_ai_usage_receipts_created_at_idx" ON "career_ai_usage_receipts"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "career_ai_usage_receipts_owner_id_request_id_key" ON "career_ai_usage_receipts"("owner_id", "request_id");

-- CreateIndex
CREATE INDEX "career_ai_daily_usage_day_idx" ON "career_ai_daily_usage"("day");

-- CreateIndex
CREATE UNIQUE INDEX "career_ai_daily_usage_scope_key_day_key" ON "career_ai_daily_usage"("scope_key", "day");

-- CreateIndex
CREATE UNIQUE INDEX "learning_operator_tasks_workerSlot_key" ON "learning_operator_tasks"("workerSlot");

-- CreateIndex
CREATE INDEX "learning_operator_tasks_status_acceptedAt_idx" ON "learning_operator_tasks"("status", "acceptedAt");

-- CreateIndex
CREATE INDEX "learning_operator_tasks_leaseUntil_idx" ON "learning_operator_tasks"("leaseUntil");

-- CreateIndex
CREATE INDEX "learning_operator_tasks_expiresAt_idx" ON "learning_operator_tasks"("expiresAt");

-- CreateIndex
CREATE INDEX "learning_operator_tasks_workingExpiresAt_idx" ON "learning_operator_tasks"("workingExpiresAt");

-- CreateIndex
CREATE INDEX "learning_operator_tasks_metadataExpiresAt_idx" ON "learning_operator_tasks"("metadataExpiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "learning_operator_tasks_ownerId_requestId_key" ON "learning_operator_tasks"("ownerId", "requestId");

-- CreateIndex
CREATE INDEX "learning_operator_operations_taskId_status_idx" ON "learning_operator_operations"("taskId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "learning_operator_operations_ownerId_commandId_key" ON "learning_operator_operations"("ownerId", "commandId");

-- CreateIndex
CREATE UNIQUE INDEX "learning_operator_operations_taskId_proposalRevision_key" ON "learning_operator_operations"("taskId", "proposalRevision");

-- CreateIndex
CREATE UNIQUE INDEX "learning_operator_usage_attempts_requestId_key" ON "learning_operator_usage_attempts"("requestId");

-- CreateIndex
CREATE INDEX "learning_operator_usage_attempts_status_deadlineAt_idx" ON "learning_operator_usage_attempts"("status", "deadlineAt");

-- CreateIndex
CREATE UNIQUE INDEX "learning_operator_usage_attempts_taskId_attemptNumber_key" ON "learning_operator_usage_attempts"("taskId", "attemptNumber");

-- CreateIndex
CREATE INDEX "learning_operator_daily_usage_day_idx" ON "learning_operator_daily_usage"("day");

-- CreateIndex
CREATE UNIQUE INDEX "learning_operator_daily_usage_scopeKey_day_key" ON "learning_operator_daily_usage"("scopeKey", "day");

-- CreateIndex
CREATE INDEX "learning_companion_conversations_ownerId_acceptedAt_idx" ON "learning_companion_conversations"("ownerId", "acceptedAt" DESC);

-- CreateIndex
CREATE INDEX "learning_companion_conversations_status_payloadExpiresAt_idx" ON "learning_companion_conversations"("status", "payloadExpiresAt");

-- CreateIndex
CREATE INDEX "learning_companion_conversations_metadataExpiresAt_idx" ON "learning_companion_conversations"("metadataExpiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "learning_companion_conversations_ownerId_requestId_key" ON "learning_companion_conversations"("ownerId", "requestId");

-- CreateIndex
CREATE UNIQUE INDEX "learning_companion_turns_workerSlot_key" ON "learning_companion_turns"("workerSlot");

-- CreateIndex
CREATE INDEX "learning_companion_turns_status_acceptedAt_idx" ON "learning_companion_turns"("status", "acceptedAt");

-- CreateIndex
CREATE INDEX "learning_companion_turns_ownerId_status_acceptedAt_idx" ON "learning_companion_turns"("ownerId", "status", "acceptedAt");

-- CreateIndex
CREATE INDEX "learning_companion_turns_leaseUntil_idx" ON "learning_companion_turns"("leaseUntil");

-- CreateIndex
CREATE INDEX "learning_companion_turns_payloadExpiresAt_idx" ON "learning_companion_turns"("payloadExpiresAt");

-- CreateIndex
CREATE INDEX "learning_companion_turns_metadataExpiresAt_idx" ON "learning_companion_turns"("metadataExpiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "learning_companion_turns_ownerId_requestId_key" ON "learning_companion_turns"("ownerId", "requestId");

-- CreateIndex
CREATE UNIQUE INDEX "learning_companion_turns_conversationId_sequence_key" ON "learning_companion_turns"("conversationId", "sequence");

-- CreateIndex
CREATE INDEX "ai_provider_requests_status_deadline_at_idx" ON "ai_provider_requests"("status", "deadline_at");

-- CreateIndex
CREATE INDEX "ai_provider_requests_owner_resource_ref_idx" ON "ai_provider_requests"("owner_resource_ref");

-- CreateIndex
CREATE UNIQUE INDEX "ai_provider_requests_caller_service_request_id_key" ON "ai_provider_requests"("caller_service", "request_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_provider_attempts_attempt_id_key" ON "ai_provider_attempts"("attempt_id");

-- CreateIndex
CREATE INDEX "ai_provider_attempts_dispatch_state_deadline_at_idx" ON "ai_provider_attempts"("dispatch_state", "deadline_at");

-- CreateIndex
CREATE UNIQUE INDEX "ai_provider_attempts_request_row_id_attempt_number_key" ON "ai_provider_attempts"("request_row_id", "attempt_number");

-- CreateIndex
CREATE INDEX "ai_provider_daily_usage_day_idx" ON "ai_provider_daily_usage"("day");

-- CreateIndex
CREATE UNIQUE INDEX "ai_provider_daily_usage_scope_key_day_key" ON "ai_provider_daily_usage"("scope_key", "day");

-- AddForeignKey
ALTER TABLE "learning_operator_operations" ADD CONSTRAINT "learning_operator_operations_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "learning_operator_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_operator_usage_attempts" ADD CONSTRAINT "learning_operator_usage_attempts_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "learning_operator_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_companion_turns" ADD CONSTRAINT "learning_companion_turns_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "learning_companion_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_provider_attempts" ADD CONSTRAINT "ai_provider_attempts_request_row_id_fkey" FOREIGN KEY ("request_row_id") REFERENCES "ai_provider_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "ai_runtime_authorities" ("id", "generation", "epoch", "state", "updated_at") VALUES ('ai', 1, 1, 'FROZEN', CURRENT_TIMESTAMP);
