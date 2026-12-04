-- Additive unified AI foundation. Legacy rows read as LEGACY_V1 without rewriting their payloads.
ALTER TABLE "learning_companion_conversations" ADD COLUMN "engine_version" TEXT NOT NULL DEFAULT 'LEGACY_V1';

-- CreateTable
CREATE TABLE "ai_unified_runs" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "turn_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "engine_version" TEXT NOT NULL DEFAULT 'UNIFIED_V1',
    "purpose" TEXT NOT NULL,
    "phase" TEXT NOT NULL DEFAULT 'MAIN_INVOKE_V1',
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "workflow_epoch" INTEGER NOT NULL DEFAULT 1,
    "writer_generation" INTEGER NOT NULL DEFAULT 1,
    "goal_hash" TEXT NOT NULL,
    "context_hash" TEXT NOT NULL,
    "context_packet" JSONB,
    "profile_version" TEXT NOT NULL,
    "terms_version" TEXT NOT NULL,
    "policy_version" TEXT NOT NULL,
    "consent_revision" INTEGER NOT NULL,
    "max_generates" INTEGER NOT NULL DEFAULT 6,
    "reserved_generates" INTEGER NOT NULL DEFAULT 0,
    "used_generates" INTEGER NOT NULL DEFAULT 0,
    "max_corrective_rounds" INTEGER NOT NULL DEFAULT 2,
    "corrective_rounds" INTEGER NOT NULL DEFAULT 0,
    "session_id" TEXT,
    "session_revision" INTEGER,
    "session_stage" TEXT,
    "source_packet_hash" TEXT,
    "deadline_at" TIMESTAMP(3) NOT NULL,
    "payload_expires_at" TIMESTAMP(3) NOT NULL,
    "metadata_expires_at" TIMESTAMP(3) NOT NULL,
    "tombstoned_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_unified_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_run_step_reservations" (
    "id" TEXT NOT NULL,
    "run_id" TEXT NOT NULL,
    "logical_step_id" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "generate_count" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'RESERVED',
    "provider_request_id" TEXT,
    "provider_attempt_id" TEXT,
    "settled_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_run_step_reservations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_study_sessions" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "goal_hash" TEXT NOT NULL,
    "source_packet_hash" TEXT NOT NULL,
    "goal" TEXT,
    "source_refs" JSONB,
    "stage" TEXT NOT NULL DEFAULT 'QUESTION',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "writer_generation" INTEGER NOT NULL DEFAULT 1,
    "question" JSONB,
    "feedback" TEXT,
    "hint" TEXT,
    "explanation" TEXT,
    "summary" TEXT,
    "pending_turn_id" TEXT,
    "open_question_id" TEXT,
    "response_count" INTEGER NOT NULL DEFAULT 0,
    "max_responses" INTEGER NOT NULL DEFAULT 12,
    "reserved_generates" INTEGER NOT NULL DEFAULT 0,
    "used_generates" INTEGER NOT NULL DEFAULT 0,
    "max_generates" INTEGER NOT NULL DEFAULT 24,
    "profile_version" TEXT NOT NULL,
    "terms_version" TEXT NOT NULL,
    "policy_version" TEXT NOT NULL,
    "consent_revision" INTEGER NOT NULL,
    "payload_expires_at" TIMESTAMP(3) NOT NULL,
    "metadata_expires_at" TIMESTAMP(3) NOT NULL,
    "tombstoned_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_study_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_study_session_commands" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "expected_revision" INTEGER NOT NULL,
    "result_revision" INTEGER NOT NULL,
    "turn_id" TEXT,
    "run_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_study_session_commands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_child_tasks" (
    "id" TEXT NOT NULL,
    "parent_run_id" TEXT NOT NULL,
    "session_id" TEXT,
    "session_revision" INTEGER,
    "session_stage" TEXT,
    "owner_id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "contract_version" INTEGER NOT NULL DEFAULT 1,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "parent_epoch" INTEGER NOT NULL DEFAULT 1,
    "workflow_epoch" INTEGER NOT NULL DEFAULT 1,
    "writer_generation" INTEGER NOT NULL DEFAULT 1,
    "goal_hash" TEXT NOT NULL,
    "input_hash" TEXT NOT NULL,
    "context_hash" TEXT NOT NULL,
    "binding" JSONB NOT NULL,
    "allocation_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "cancel_request_id" TEXT,
    "cancel_request_hash" TEXT,
    "profile_version" TEXT NOT NULL,
    "background_revision" INTEGER NOT NULL DEFAULT 0,
    "lease_token" INTEGER NOT NULL DEFAULT 0,
    "lease_until" TIMESTAMP(3),
    "heartbeat_at" TIMESTAMP(3),
    "deadline_at" TIMESTAMP(3) NOT NULL,
    "delivery_until" TIMESTAMP(3) NOT NULL,
    "result" JSONB,
    "result_hash" TEXT,
    "result_revision" INTEGER,
    "joined_at" TIMESTAMP(3),
    "payload_expires_at" TIMESTAMP(3) NOT NULL,
    "metadata_expires_at" TIMESTAMP(3) NOT NULL,
    "tombstoned_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_child_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_unified_artifacts" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "conversation_id" TEXT NOT NULL,
    "parent_run_id" TEXT NOT NULL,
    "child_task_id" TEXT,
    "session_id" TEXT,
    "kind" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "result_revision" INTEGER NOT NULL,
    "result_hash" TEXT NOT NULL,
    "goal_hash" TEXT NOT NULL,
    "context_hash" TEXT NOT NULL,
    "payload" JSONB,
    "source_refs" JSONB,
    "delete_request_id" TEXT,
    "delete_request_hash" TEXT,
    "payload_expires_at" TIMESTAMP(3) NOT NULL,
    "metadata_expires_at" TIMESTAMP(3) NOT NULL,
    "tombstoned_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_unified_artifacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_learner_preferences" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "value" JSONB,
    "request_id" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "consent_version" TEXT NOT NULL,
    "confirmed_at" TIMESTAMP(3) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "tombstoned_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ai_learner_preferences_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_learner_preference_commands" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "preference_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "expected_revision" INTEGER NOT NULL,
    "result_revision" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ai_learner_preference_commands_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ai_unified_runs_turn_id_key" ON "ai_unified_runs"("turn_id");

-- CreateIndex
CREATE INDEX "ai_unified_runs_owner_id_conversation_id_created_at_idx" ON "ai_unified_runs"("owner_id", "conversation_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "ai_unified_runs_session_id_session_revision_idx" ON "ai_unified_runs"("session_id", "session_revision");

-- CreateIndex
CREATE INDEX "ai_unified_runs_status_deadline_at_idx" ON "ai_unified_runs"("status", "deadline_at");

-- CreateIndex
CREATE INDEX "ai_unified_runs_payload_expires_at_idx" ON "ai_unified_runs"("payload_expires_at");

-- CreateIndex
CREATE INDEX "ai_unified_runs_metadata_expires_at_idx" ON "ai_unified_runs"("metadata_expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "ai_unified_runs_owner_id_request_id_key" ON "ai_unified_runs"("owner_id", "request_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_unified_runs_id_owner_id_conversation_id_key" ON "ai_unified_runs"("id", "owner_id", "conversation_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_unified_runs_id_session_id_key" ON "ai_unified_runs"("id", "session_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_unified_runs_id_session_id_turn_id_key" ON "ai_unified_runs"("id", "session_id", "turn_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_run_step_reservations_provider_request_id_key" ON "ai_run_step_reservations"("provider_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_run_step_reservations_provider_attempt_id_key" ON "ai_run_step_reservations"("provider_attempt_id");

-- CreateIndex
CREATE INDEX "ai_run_step_reservations_status_created_at_idx" ON "ai_run_step_reservations"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "ai_run_step_reservations_run_id_logical_step_id_key" ON "ai_run_step_reservations"("run_id", "logical_step_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_run_step_reservations_id_run_id_key" ON "ai_run_step_reservations"("id", "run_id");

-- CreateIndex
CREATE INDEX "ai_study_sessions_owner_id_conversation_id_created_at_idx" ON "ai_study_sessions"("owner_id", "conversation_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "ai_study_sessions_status_payload_expires_at_idx" ON "ai_study_sessions"("status", "payload_expires_at");

-- CreateIndex
CREATE INDEX "ai_study_sessions_metadata_expires_at_idx" ON "ai_study_sessions"("metadata_expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "ai_study_sessions_owner_id_request_id_key" ON "ai_study_sessions"("owner_id", "request_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_study_sessions_id_owner_id_conversation_id_key" ON "ai_study_sessions"("id", "owner_id", "conversation_id");

-- CreateIndex
CREATE INDEX "ai_study_session_commands_session_id_expected_revision_idx" ON "ai_study_session_commands"("session_id", "expected_revision");

-- CreateIndex
CREATE UNIQUE INDEX "ai_study_session_commands_owner_id_request_id_key" ON "ai_study_session_commands"("owner_id", "request_id");

-- CreateIndex
CREATE INDEX "ai_child_tasks_owner_id_conversation_id_created_at_idx" ON "ai_child_tasks"("owner_id", "conversation_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "ai_child_tasks_parent_run_id_status_idx" ON "ai_child_tasks"("parent_run_id", "status");

-- CreateIndex
CREATE INDEX "ai_child_tasks_session_id_session_revision_idx" ON "ai_child_tasks"("session_id", "session_revision");

-- CreateIndex
CREATE INDEX "ai_child_tasks_status_deadline_at_idx" ON "ai_child_tasks"("status", "deadline_at");

-- CreateIndex
CREATE INDEX "ai_child_tasks_lease_until_idx" ON "ai_child_tasks"("lease_until");

-- CreateIndex
CREATE INDEX "ai_child_tasks_payload_expires_at_idx" ON "ai_child_tasks"("payload_expires_at");

-- CreateIndex
CREATE INDEX "ai_child_tasks_metadata_expires_at_idx" ON "ai_child_tasks"("metadata_expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "ai_child_tasks_owner_id_request_id_key" ON "ai_child_tasks"("owner_id", "request_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_child_tasks_owner_id_cancel_request_id_key" ON "ai_child_tasks"("owner_id", "cancel_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_child_tasks_allocation_id_parent_run_id_key" ON "ai_child_tasks"("allocation_id", "parent_run_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_child_tasks_id_parent_run_id_key" ON "ai_child_tasks"("id", "parent_run_id");

-- CreateIndex
CREATE INDEX "ai_unified_artifacts_owner_id_conversation_id_created_at_idx" ON "ai_unified_artifacts"("owner_id", "conversation_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "ai_unified_artifacts_parent_run_id_idx" ON "ai_unified_artifacts"("parent_run_id");

-- CreateIndex
CREATE INDEX "ai_unified_artifacts_status_payload_expires_at_idx" ON "ai_unified_artifacts"("status", "payload_expires_at");

-- CreateIndex
CREATE INDEX "ai_unified_artifacts_metadata_expires_at_idx" ON "ai_unified_artifacts"("metadata_expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "ai_unified_artifacts_child_task_id_result_revision_key" ON "ai_unified_artifacts"("child_task_id", "result_revision");

-- CreateIndex
CREATE UNIQUE INDEX "ai_unified_artifacts_session_id_result_revision_kind_key" ON "ai_unified_artifacts"("session_id", "result_revision", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "ai_unified_artifacts_owner_id_delete_request_id_key" ON "ai_unified_artifacts"("owner_id", "delete_request_id");

-- CreateIndex
CREATE INDEX "ai_learner_preferences_expires_at_idx" ON "ai_learner_preferences"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "ai_learner_preferences_owner_id_kind_key" ON "ai_learner_preferences"("owner_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "ai_learner_preferences_owner_id_request_id_key" ON "ai_learner_preferences"("owner_id", "request_id");

-- CreateIndex
CREATE UNIQUE INDEX "ai_learner_preferences_id_owner_id_key" ON "ai_learner_preferences"("id", "owner_id");

-- CreateIndex
CREATE INDEX "ai_learner_preference_commands_preference_id_expected_revis_idx" ON "ai_learner_preference_commands"("preference_id", "expected_revision");

-- CreateIndex
CREATE UNIQUE INDEX "ai_learner_preference_commands_owner_id_request_id_key" ON "ai_learner_preference_commands"("owner_id", "request_id");

-- AddForeignKey
ALTER TABLE "ai_unified_runs" ADD CONSTRAINT "ai_unified_runs_session_id_owner_id_conversation_id_fkey" FOREIGN KEY ("session_id", "owner_id", "conversation_id") REFERENCES "ai_study_sessions"("id", "owner_id", "conversation_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ai_run_step_reservations" ADD CONSTRAINT "ai_run_step_reservations_run_id_fkey" FOREIGN KEY ("run_id") REFERENCES "ai_unified_runs"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ai_study_session_commands" ADD CONSTRAINT "ai_study_session_commands_session_id_owner_id_conversation_fkey" FOREIGN KEY ("session_id", "owner_id", "conversation_id") REFERENCES "ai_study_sessions"("id", "owner_id", "conversation_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ai_study_session_commands" ADD CONSTRAINT "ai_study_session_commands_run_id_session_id_turn_id_fkey" FOREIGN KEY ("run_id", "session_id", "turn_id") REFERENCES "ai_unified_runs"("id", "session_id", "turn_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ai_child_tasks" ADD CONSTRAINT "ai_child_tasks_parent_run_id_owner_id_conversation_id_fkey" FOREIGN KEY ("parent_run_id", "owner_id", "conversation_id") REFERENCES "ai_unified_runs"("id", "owner_id", "conversation_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ai_child_tasks" ADD CONSTRAINT "ai_child_tasks_session_id_owner_id_conversation_id_fkey" FOREIGN KEY ("session_id", "owner_id", "conversation_id") REFERENCES "ai_study_sessions"("id", "owner_id", "conversation_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ai_child_tasks" ADD CONSTRAINT "ai_child_tasks_parent_run_id_session_id_fkey" FOREIGN KEY ("parent_run_id", "session_id") REFERENCES "ai_unified_runs"("id", "session_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ai_child_tasks" ADD CONSTRAINT "ai_child_tasks_allocation_id_parent_run_id_fkey" FOREIGN KEY ("allocation_id", "parent_run_id") REFERENCES "ai_run_step_reservations"("id", "run_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ai_unified_artifacts" ADD CONSTRAINT "ai_unified_artifacts_parent_run_id_owner_id_conversation_i_fkey" FOREIGN KEY ("parent_run_id", "owner_id", "conversation_id") REFERENCES "ai_unified_runs"("id", "owner_id", "conversation_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ai_unified_artifacts" ADD CONSTRAINT "ai_unified_artifacts_child_task_id_parent_run_id_fkey" FOREIGN KEY ("child_task_id", "parent_run_id") REFERENCES "ai_child_tasks"("id", "parent_run_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ai_unified_artifacts" ADD CONSTRAINT "ai_unified_artifacts_session_id_owner_id_conversation_id_fkey" FOREIGN KEY ("session_id", "owner_id", "conversation_id") REFERENCES "ai_study_sessions"("id", "owner_id", "conversation_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ai_unified_artifacts" ADD CONSTRAINT "ai_unified_artifacts_parent_run_id_session_id_fkey" FOREIGN KEY ("parent_run_id", "session_id") REFERENCES "ai_unified_runs"("id", "session_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ai_learner_preference_commands" ADD CONSTRAINT "ai_learner_preference_commands_preference_id_owner_id_fkey" FOREIGN KEY ("preference_id", "owner_id") REFERENCES "ai_learner_preferences"("id", "owner_id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- Prisma cannot represent these counter, retention, and partial-index constraints.
ALTER TABLE "ai_unified_runs" ADD CONSTRAINT "ai_unified_runs_bounds_check" CHECK (
    "max_generates" BETWEEN 0 AND 6 AND "reserved_generates" >= 0 AND "used_generates" >= 0
    AND "reserved_generates" + "used_generates" <= "max_generates"
    AND "max_corrective_rounds" BETWEEN 0 AND 2 AND "corrective_rounds" BETWEEN 0 AND "max_corrective_rounds"
    AND "deadline_at" <= "created_at" + INTERVAL '180 seconds'
    AND "payload_expires_at" <= LEAST("metadata_expires_at", "created_at" + INTERVAL '7 days')
    AND "metadata_expires_at" <= "created_at" + INTERVAL '30 days'
);
ALTER TABLE "ai_unified_runs" ADD CONSTRAINT "ai_unified_runs_session_binding_check" CHECK (
    ("session_id" IS NULL AND "session_revision" IS NULL AND "session_stage" IS NULL AND "source_packet_hash" IS NULL)
    OR ("session_id" IS NOT NULL AND "session_revision" > 0 AND "session_revision" IS NOT NULL
        AND "session_stage" IS NOT NULL AND "source_packet_hash" IS NOT NULL)
);
ALTER TABLE "ai_run_step_reservations" ADD CONSTRAINT "ai_run_step_reservations_count_check" CHECK ("generate_count" BETWEEN 1 AND 6);

ALTER TABLE "ai_study_sessions" ADD CONSTRAINT "ai_study_sessions_bounds_check" CHECK (
    "max_generates" BETWEEN 0 AND 24 AND "reserved_generates" >= 0 AND "used_generates" >= 0
    AND "reserved_generates" + "used_generates" <= "max_generates"
    AND "max_responses" BETWEEN 0 AND 12 AND "response_count" BETWEEN 0 AND "max_responses"
    AND "payload_expires_at" <= LEAST("metadata_expires_at", "created_at" + INTERVAL '7 days')
    AND "metadata_expires_at" <= "created_at" + INTERVAL '30 days'
);
ALTER TABLE "ai_study_session_commands" ADD CONSTRAINT "ai_study_session_commands_invocation_binding_check" CHECK (
    ("run_id" IS NULL) = ("turn_id" IS NULL)
);
CREATE UNIQUE INDEX "ai_study_session_commands_active_revision_key"
    ON "ai_study_session_commands"("session_id", "expected_revision") WHERE "kind" <> 'START';

ALTER TABLE "ai_child_tasks" ADD CONSTRAINT "ai_child_tasks_bounds_check" CHECK (
    "deadline_at" <= LEAST("delivery_until", "created_at" + INTERVAL '180 seconds')
    AND "delivery_until" <= "metadata_expires_at"
    AND "payload_expires_at" <= LEAST("metadata_expires_at", "created_at" + INTERVAL '7 days')
    AND "metadata_expires_at" <= "created_at" + INTERVAL '30 days'
    AND ("cancel_request_id" IS NULL) = ("cancel_request_hash" IS NULL)
    AND ("result_revision" IS NULL) = ("result_hash" IS NULL)
);
ALTER TABLE "ai_child_tasks" ADD CONSTRAINT "ai_child_tasks_session_binding_check" CHECK (
    ("session_id" IS NULL) = ("session_revision" IS NULL)
    AND ("session_id" IS NULL) = ("session_stage" IS NULL)
);
CREATE UNIQUE INDEX "ai_child_tasks_one_active_per_run_key"
    ON "ai_child_tasks"("parent_run_id") WHERE "status" IN ('QUEUED', 'RUNNING', 'UNKNOWN');

ALTER TABLE "ai_unified_artifacts" ADD CONSTRAINT "ai_unified_artifacts_bounds_check" CHECK (
    "result_revision" > 0
    AND "payload_expires_at" <= LEAST("metadata_expires_at", "created_at" + INTERVAL '7 days')
    AND "metadata_expires_at" <= "created_at" + INTERVAL '30 days'
    AND ("delete_request_id" IS NULL) = ("delete_request_hash" IS NULL)
);
ALTER TABLE "ai_learner_preferences" ADD CONSTRAINT "ai_learner_preferences_expiry_check" CHECK (
    "expires_at" <= "confirmed_at" + INTERVAL '90 days'
);

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexedu_ai_runtime') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE
      public.ai_unified_runs, public.ai_run_step_reservations, public.ai_study_sessions,
      public.ai_child_tasks, public.ai_unified_artifacts, public.ai_learner_preferences
      TO nexedu_ai_runtime;
    GRANT SELECT, INSERT, DELETE ON TABLE public.ai_study_session_commands, public.ai_learner_preference_commands TO nexedu_ai_runtime;
  END IF;
END $$;
