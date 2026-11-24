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
