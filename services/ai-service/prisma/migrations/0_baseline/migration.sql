-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "AiProviderAttemptPhase" AS ENUM ('COUNT_TOKENS', 'GENERATE');

-- CreateEnum
CREATE TYPE "AiProviderDispatchState" AS ENUM ('NOT_SENT', 'RESERVED', 'DISPATCHING', 'SETTLED', 'UNKNOWN');

-- CreateEnum
CREATE TYPE "AiRuntimeAuthorityState" AS ENUM ('ACTIVE', 'DRAINING', 'FROZEN');

-- CreateTable
CREATE TABLE "learning_operator_tasks" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "requestHash" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "taskRevision" INTEGER NOT NULL DEFAULT 1,
    "background_revision" INTEGER NOT NULL DEFAULT 0,
    "recovery_revision" INTEGER NOT NULL DEFAULT 1,
    "writer_generation" INTEGER NOT NULL DEFAULT 1,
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
CREATE TABLE "ai_workspace_drafts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "ownerId" TEXT NOT NULL,
    "mode" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "content" JSONB,
    "lastRequestId" TEXT NOT NULL,
    "lastRequestHash" TEXT NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_workspace_drafts_pkey" PRIMARY KEY ("id")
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
    "background_revision" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "input" JSONB,
    "result" JSONB,
    "reason" TEXT,
    "usageJournal" JSONB,
    "dispatchState" TEXT NOT NULL DEFAULT 'NOT_SENT',
    "cancelReceipt" JSONB,
    "leaseToken" INTEGER NOT NULL DEFAULT 0,
    "writer_generation" INTEGER NOT NULL DEFAULT 1,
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
    "routing_snapshot" JSONB,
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
    "quota_minute_window" BIGINT,
    "quota_pacific_day" VARCHAR(10),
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
CREATE TABLE "ai_transcription_requests" (
    "id" TEXT NOT NULL,
    "caller_service" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "input_hash" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DISPATCHING',
    "result" JSONB,
    "result_expires_at" TIMESTAMP(3),
    "cleanup_file" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_transcription_requests_pkey" PRIMARY KEY ("id")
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
    "background_transport_lane" TEXT NOT NULL DEFAULT 'DATABASE',
    "quota_checkpoint" JSONB NOT NULL DEFAULT '{"version":1,"pools":{}}',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_runtime_authorities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_agent_job_outbox" (
    "id" TEXT NOT NULL,
    "dedupe_key" TEXT NOT NULL,
    "job" JSONB NOT NULL,
    "trace_id" TEXT,
    "causation_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "schema_version" INTEGER NOT NULL DEFAULT 1,
    "delivery_revision" INTEGER NOT NULL DEFAULT 1,
    "publish_attempts" INTEGER NOT NULL DEFAULT 0,
    "execution_attempts" INTEGER NOT NULL DEFAULT 0,
    "delivery_state" TEXT,
    "last_delivered_at" TIMESTAMP(3),
    "dead_lettered_at" TIMESTAMP(3),
    "bound_lease_token" INTEGER,
    "bound_writer_generation" INTEGER,
    "active_deadline_at" TIMESTAMP(3),
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claim_token" TEXT,
    "locked_until" TIMESTAMP(3),
    "published_at" TIMESTAMP(3),
    "last_error_code" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_agent_job_outbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_background_job_replays" (
    "id" TEXT NOT NULL,
    "job_id" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "from_revision" INTEGER NOT NULL,
    "to_revision" INTEGER NOT NULL,
    "reason_code" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_background_job_replays_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_job_quarantines" (
    "id" TEXT NOT NULL,
    "source_topic" TEXT NOT NULL,
    "source_partition" INTEGER NOT NULL,
    "source_offset" TEXT NOT NULL,
    "payload_hash" TEXT NOT NULL,
    "reason_code" TEXT NOT NULL,
    "trace_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "published_at" TIMESTAMP(3),
    "publish_attempts" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "claim_token" TEXT,
    "locked_until" TIMESTAMP(3),

    CONSTRAINT "ai_job_quarantines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "research_tasks" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "parent_request_id" TEXT,
    "conversation_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "phase" TEXT NOT NULL DEFAULT 'QUEUED',
    "writer_generation" INTEGER NOT NULL DEFAULT 1,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "background_revision" INTEGER NOT NULL DEFAULT 0,
    "workflow_epoch" INTEGER NOT NULL DEFAULT 1,
    "lease_token" INTEGER NOT NULL DEFAULT 0,
    "lease_until" TIMESTAMP(3),
    "heartbeat_at" TIMESTAMP(3),
    "worker_slot" INTEGER,
    "deadline_at" TIMESTAMP(3) NOT NULL,
    "working_expires_at" TIMESTAMP(3) NOT NULL,
    "metadata_expires_at" TIMESTAMP(3) NOT NULL,
    "policy_version" TEXT NOT NULL,
    "profile_version" TEXT NOT NULL,
    "terms_version" TEXT NOT NULL,
    "source_policy_version" TEXT NOT NULL,
    "input" JSONB,
    "plan" JSONB,
    "evidence" JSONB,
    "result" JSONB,
    "result_hash" TEXT,
    "handoff" JSONB,
    "handoff_status" TEXT NOT NULL DEFAULT 'NONE',
    "handoff_revision" INTEGER NOT NULL DEFAULT 0,
    "usage_journal" JSONB,
    "reason" TEXT,
    "accepted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "research_tasks_pkey" PRIMARY KEY ("id")
);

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
CREATE INDEX "ai_workspace_drafts_expiresAt_idx" ON "ai_workspace_drafts"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "ai_workspace_drafts_ownerId_mode_key" ON "ai_workspace_drafts"("ownerId", "mode");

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
CREATE INDEX "ai_transcription_requests_status_updated_at_idx" ON "ai_transcription_requests"("status", "updated_at");

-- CreateIndex
CREATE INDEX "ai_transcription_requests_cleanup_file_idx" ON "ai_transcription_requests"("cleanup_file");

-- CreateIndex
CREATE UNIQUE INDEX "ai_transcription_requests_caller_service_request_id_key" ON "ai_transcription_requests"("caller_service", "request_id");

-- CreateIndex
CREATE INDEX "ai_provider_daily_usage_day_idx" ON "ai_provider_daily_usage"("day");

-- CreateIndex
CREATE UNIQUE INDEX "ai_provider_daily_usage_scope_key_day_key" ON "ai_provider_daily_usage"("scope_key", "day");

-- CreateIndex
CREATE UNIQUE INDEX "ai_agent_job_outbox_dedupe_key_key" ON "ai_agent_job_outbox"("dedupe_key");

-- CreateIndex
CREATE INDEX "ai_agent_job_outbox_status_next_attempt_at_idx" ON "ai_agent_job_outbox"("status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "ai_job_delivery_due_idx" ON "ai_agent_job_outbox"("schema_version", "delivery_state", "next_attempt_at", "id");

-- CreateIndex
CREATE INDEX "ai_agent_job_outbox_locked_until_idx" ON "ai_agent_job_outbox"("locked_until");

-- CreateIndex
CREATE INDEX "ai_background_job_replays_job_id_created_at_idx" ON "ai_background_job_replays"("job_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "ai_background_job_replays_actor_id_idempotency_key_key" ON "ai_background_job_replays"("actor_id", "idempotency_key");

-- CreateIndex
CREATE INDEX "ai_job_quarantines_published_at_next_attempt_at_idx" ON "ai_job_quarantines"("published_at", "next_attempt_at");

-- CreateIndex
CREATE UNIQUE INDEX "ai_quarantine_source_key" ON "ai_job_quarantines"("source_topic", "source_partition", "source_offset");

-- CreateIndex
CREATE UNIQUE INDEX "research_tasks_parent_request_id_key" ON "research_tasks"("parent_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "research_tasks_worker_slot_key" ON "research_tasks"("worker_slot");

-- CreateIndex
CREATE INDEX "research_tasks_owner_id_accepted_at_idx" ON "research_tasks"("owner_id", "accepted_at" DESC);

-- CreateIndex
CREATE INDEX "research_tasks_conversation_id_accepted_at_idx" ON "research_tasks"("conversation_id", "accepted_at" DESC);

-- CreateIndex
CREATE INDEX "research_tasks_status_accepted_at_idx" ON "research_tasks"("status", "accepted_at");

-- CreateIndex
CREATE INDEX "research_tasks_lease_until_idx" ON "research_tasks"("lease_until");

-- CreateIndex
CREATE INDEX "research_tasks_working_expires_at_idx" ON "research_tasks"("working_expires_at");

-- CreateIndex
CREATE INDEX "research_tasks_metadata_expires_at_idx" ON "research_tasks"("metadata_expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "research_tasks_owner_id_request_id_key" ON "research_tasks"("owner_id", "request_id");

-- AddForeignKey
ALTER TABLE "learning_operator_operations" ADD CONSTRAINT "learning_operator_operations_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "learning_operator_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_operator_usage_attempts" ADD CONSTRAINT "learning_operator_usage_attempts_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "learning_operator_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_companion_turns" ADD CONSTRAINT "learning_companion_turns_conversationId_fkey" FOREIGN KEY ("conversationId") REFERENCES "learning_companion_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_provider_attempts" ADD CONSTRAINT "ai_provider_attempts_request_row_id_fkey" FOREIGN KEY ("request_row_id") REFERENCES "ai_provider_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_background_job_replays" ADD CONSTRAINT "ai_background_job_replays_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "ai_agent_job_outbox"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Native SQL invariants, FROZEN runtime authority initialization, and least-privilege runtime grants
ALTER TABLE "learning_companion_turns"
  ADD CONSTRAINT "companion_background_revision_nonnegative"
  CHECK ("background_revision" >= 0);

ALTER TABLE "learning_operator_tasks"
  ADD CONSTRAINT "operator_background_revision_nonnegative"
  CHECK ("background_revision" >= 0);

ALTER TABLE "ai_agent_job_outbox"
  ADD CONSTRAINT "ai_job_version_state"
  CHECK (
    ("schema_version" = 1 AND "delivery_state" IS NULL)
    OR ("schema_version" IN (2, 3) AND "status" = ('V' || "schema_version"::text) AND "delivery_state" IS NOT NULL
      AND "delivery_state" IN ('PENDING', 'CLAIMED', 'DELIVERED', 'RETRY_WAIT', 'DEAD_LETTER', 'COMPLETE'))
  ),
  ADD CONSTRAINT "ai_job_delivery_counters"
  CHECK (
    "delivery_revision" > 0 AND "publish_attempts" >= 0 AND "execution_attempts" >= 0
    AND ("bound_lease_token" IS NULL OR "bound_lease_token" >= 0)
    AND ("bound_writer_generation" IS NULL OR "bound_writer_generation" > 0)
  );

ALTER TABLE "ai_background_job_replays"
  ADD CONSTRAINT "ai_replay_revisions"
  CHECK ("from_revision" > 0 AND "to_revision" = "from_revision" + 1);

ALTER TABLE "ai_job_quarantines"
  ADD CONSTRAINT "ai_quarantine_counters"
  CHECK ("source_partition" >= 0 AND "publish_attempts" >= 0);

ALTER TABLE "ai_runtime_authorities"
  ADD CONSTRAINT "ai_runtime_authority_background_transport_lane"
  CHECK ("background_transport_lane" IN ('DATABASE', 'KAFKA'));

ALTER TABLE "ai_workspace_drafts"
  ADD CONSTRAINT "ai_workspace_drafts_mode_check" CHECK ("mode" IN ('COMPANION', 'OPERATOR')),
  ADD CONSTRAINT "ai_workspace_drafts_revision_check" CHECK ("revision" > 0),
  ADD CONSTRAINT "ai_workspace_drafts_request_hash_check" CHECK ("lastRequestHash" ~ '^[a-f0-9]{64}$');

INSERT INTO "ai_runtime_authorities" ("id", "updated_at")
VALUES ('ai', CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexedu_ai_runtime') THEN
    GRANT SELECT, INSERT, UPDATE ON TABLE public.ai_transcription_requests TO nexedu_ai_runtime;
    GRANT SELECT, INSERT, UPDATE ON TABLE "ai_background_job_replays", "ai_job_quarantines" TO nexedu_ai_runtime;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ai_workspace_drafts TO nexedu_ai_runtime;
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.research_tasks TO nexedu_ai_runtime;
  END IF;
END $$;
