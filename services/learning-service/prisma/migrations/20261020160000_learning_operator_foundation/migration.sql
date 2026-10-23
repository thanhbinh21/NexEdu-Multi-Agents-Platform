-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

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

-- AddForeignKey
ALTER TABLE "learning_operator_operations" ADD CONSTRAINT "learning_operator_operations_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "learning_operator_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "learning_operator_usage_attempts" ADD CONSTRAINT "learning_operator_usage_attempts_taskId_fkey" FOREIGN KEY ("taskId") REFERENCES "learning_operator_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "learning_operator_tasks" ADD CONSTRAINT "operator_task_bounds" CHECK (
  ("workerSlot" IS NULL OR "workerSlot" IN (1, 2)) AND "taskRevision" > 0 AND "leaseToken" >= 0
  AND "activeUsedMs" >= 0 AND "decisionCount" >= 0 AND "toolCount" >= 0
  AND "reservedUsdMicros" >= 0 AND "actualUsdMicros" >= 0
);
ALTER TABLE "learning_operator_usage_attempts" ADD CONSTRAINT "operator_usage_nonnegative" CHECK (
  "reservedUsdMicros" >= 0 AND ("actualUsdMicros" IS NULL OR "actualUsdMicros" >= 0)
);
ALTER TABLE "learning_operator_daily_usage" ADD CONSTRAINT "operator_daily_nonnegative" CHECK (
  "reservedUsdMicros" >= 0 AND "actualUsdMicros" >= 0
);

