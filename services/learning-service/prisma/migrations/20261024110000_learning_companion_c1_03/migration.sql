-- Companion conversations and turns are isolated from Operator task rows.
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
    CONSTRAINT "learning_companion_turns_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "learning_companion_turns_conversationId_fkey"
      FOREIGN KEY ("conversationId") REFERENCES "learning_companion_conversations"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "learning_companion_conversations_ownerId_requestId_key"
  ON "learning_companion_conversations"("ownerId", "requestId");
CREATE INDEX "learning_companion_conversations_ownerId_acceptedAt_idx"
  ON "learning_companion_conversations"("ownerId", "acceptedAt" DESC);
CREATE INDEX "learning_companion_conversations_status_payloadExpiresAt_idx"
  ON "learning_companion_conversations"("status", "payloadExpiresAt");
CREATE INDEX "learning_companion_conversations_metadataExpiresAt_idx"
  ON "learning_companion_conversations"("metadataExpiresAt");

CREATE UNIQUE INDEX "learning_companion_turns_workerSlot_key" ON "learning_companion_turns"("workerSlot");
CREATE UNIQUE INDEX "learning_companion_turns_ownerId_requestId_key"
  ON "learning_companion_turns"("ownerId", "requestId");
CREATE UNIQUE INDEX "learning_companion_turns_conversationId_sequence_key"
  ON "learning_companion_turns"("conversationId", "sequence");
CREATE INDEX "learning_companion_turns_status_acceptedAt_idx"
  ON "learning_companion_turns"("status", "acceptedAt");
CREATE INDEX "learning_companion_turns_ownerId_status_acceptedAt_idx"
  ON "learning_companion_turns"("ownerId", "status", "acceptedAt");
CREATE INDEX "learning_companion_turns_leaseUntil_idx" ON "learning_companion_turns"("leaseUntil");
CREATE INDEX "learning_companion_turns_payloadExpiresAt_idx" ON "learning_companion_turns"("payloadExpiresAt");
CREATE INDEX "learning_companion_turns_metadataExpiresAt_idx" ON "learning_companion_turns"("metadataExpiresAt");

ALTER TABLE "learning_companion_conversations" ADD CONSTRAINT "companion_conversation_bounds"
  CHECK ("revision" > 0 AND "nextSequence" > 0 AND "status" IN ('ACTIVE', 'DELETED', 'EXPIRED'));
ALTER TABLE "learning_companion_turns" ADD CONSTRAINT "companion_turn_bounds"
  CHECK ("sequence" > 0 AND "conversationRevision" > 0 AND "revision" > 0 AND "leaseToken" >= 0
    AND ("workerSlot" IS NULL OR "workerSlot" IN (1, 2))
    AND "status" IN ('QUEUED', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED', 'UNKNOWN')
    AND "dispatchState" IN ('NOT_SENT', 'SENT', 'UNKNOWN'));
