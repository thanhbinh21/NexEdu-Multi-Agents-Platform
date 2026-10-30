CREATE TABLE "agent_owner_task_fences" (
    "task_id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'ADMITTED',
    "controls" JSONB NOT NULL DEFAULT '{}',
    "current_proposal_revision" INTEGER NOT NULL DEFAULT 0,
    "control_epoch" INTEGER NOT NULL DEFAULT 1,
    "consent_terms_version" TEXT,
    "consent_profile_version" TEXT,
    "consent_expires_at" TIMESTAMP(3),
    "profile_version" TEXT NOT NULL,
    "manifest_version" TEXT NOT NULL,
    "policy_version" TEXT NOT NULL,
    "current_operation_id" TEXT,
    "accepted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_owner_task_fences_pkey" PRIMARY KEY ("task_id")
);

CREATE TABLE "agent_owner_commands" (
    "id" TEXT NOT NULL,
    "task_id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "operation_id" TEXT NOT NULL,
    "proposal_revision" INTEGER NOT NULL,
    "command_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "recipe" JSONB NOT NULL,
    "projection" JSONB NOT NULL,
    "source_fingerprint" TEXT NOT NULL,
    "recipe_hash" TEXT NOT NULL,
    "effective_hash" TEXT NOT NULL,
    "document_hash" TEXT NOT NULL,
    "init_state_hash" TEXT NOT NULL,
    "confirmation_request_id" TEXT,
    "confirmation_request_hash" TEXT,
    "state" TEXT NOT NULL DEFAULT 'PREPARED',
    "grant_at" TIMESTAMP(3),
    "grant_expires_at" TIMESTAMP(3),
    "grant_control_epoch" INTEGER,
    "native_receipt_ref" TEXT,
    "commit_proof" JSONB,
    "readback" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_owner_commands_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "agent_owner_commands_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "agent_owner_task_fences"("task_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "agent_owner_task_fences_owner_id_request_id_key" ON "agent_owner_task_fences"("owner_id", "request_id");
CREATE INDEX "agent_owner_task_fences_owner_id_status_idx" ON "agent_owner_task_fences"("owner_id", "status");
CREATE INDEX "agent_owner_task_fences_status_expires_at_idx" ON "agent_owner_task_fences"("status", "expires_at");
CREATE UNIQUE INDEX "agent_owner_commands_owner_id_command_id_key" ON "agent_owner_commands"("owner_id", "command_id");
CREATE UNIQUE INDEX "agent_owner_commands_task_id_proposal_revision_key" ON "agent_owner_commands"("task_id", "proposal_revision");
CREATE INDEX "agent_owner_commands_task_id_state_idx" ON "agent_owner_commands"("task_id", "state");
CREATE INDEX "agent_owner_commands_task_id_operation_id_idx" ON "agent_owner_commands"("task_id", "operation_id");
CREATE INDEX "agent_owner_commands_owner_id_state_idx" ON "agent_owner_commands"("owner_id", "state");
