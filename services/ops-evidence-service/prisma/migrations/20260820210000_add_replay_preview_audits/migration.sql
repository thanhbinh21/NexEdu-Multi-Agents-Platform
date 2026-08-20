CREATE TABLE "replay_preview_audits" (
    "id" TEXT NOT NULL,
    "actor_user_id" TEXT NOT NULL,
    "trace_id" TEXT,
    "idempotency_key" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "correlation_id" TEXT,
    "from_occurred_at" TIMESTAMP(3),
    "to_occurred_at" TIMESTAMP(3),
    "requested_limit" INTEGER NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "candidate_count" INTEGER NOT NULL,
    "truncated" BOOLEAN NOT NULL DEFAULT false,
    "candidate_event_ids" JSONB NOT NULL,
    "candidate_correlations" JSONB NOT NULL,
    "candidate_occurred_at" JSONB NOT NULL,
    "blocked_reasons" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "replay_preview_audits_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "replay_preview_audits_actor_user_id_idempotency_key_key" ON "replay_preview_audits"("actor_user_id", "idempotency_key");
CREATE INDEX "replay_preview_audits_topic_created_at_idx" ON "replay_preview_audits"("topic", "created_at");
CREATE INDEX "replay_preview_audits_actor_user_id_created_at_idx" ON "replay_preview_audits"("actor_user_id", "created_at");
