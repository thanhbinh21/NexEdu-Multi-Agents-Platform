-- Relax arbitrary 7/30/90-day UX expiration and multi-stage child deadline caps
-- while preserving all counter, binding, and ownership integrity invariants.

ALTER TABLE "ai_unified_runs" DROP CONSTRAINT IF EXISTS "ai_unified_runs_bounds_check";
ALTER TABLE "ai_unified_runs" ADD CONSTRAINT "ai_unified_runs_bounds_check" CHECK (
    "max_generates" BETWEEN 0 AND 6 AND "reserved_generates" >= 0 AND "used_generates" >= 0
    AND "reserved_generates" + "used_generates" <= "max_generates"
    AND "max_corrective_rounds" BETWEEN 0 AND 2 AND "corrective_rounds" BETWEEN 0 AND "max_corrective_rounds"
    AND "deadline_at" <= "created_at" + INTERVAL '600 seconds'
    AND "payload_expires_at" <= LEAST("metadata_expires_at", "created_at" + INTERVAL '365 days')
    AND "metadata_expires_at" <= "created_at" + INTERVAL '365 days'
);

ALTER TABLE "ai_study_sessions" DROP CONSTRAINT IF EXISTS "ai_study_sessions_bounds_check";
ALTER TABLE "ai_study_sessions" ADD CONSTRAINT "ai_study_sessions_bounds_check" CHECK (
    "max_generates" BETWEEN 0 AND 24 AND "reserved_generates" >= 0 AND "used_generates" >= 0
    AND "reserved_generates" + "used_generates" <= "max_generates"
    AND "max_responses" BETWEEN 0 AND 12 AND "response_count" BETWEEN 0 AND "max_responses"
    AND "payload_expires_at" <= LEAST("metadata_expires_at", "created_at" + INTERVAL '365 days')
    AND "metadata_expires_at" <= "created_at" + INTERVAL '365 days'
);

ALTER TABLE "ai_child_tasks" DROP CONSTRAINT IF EXISTS "ai_child_tasks_bounds_check";
ALTER TABLE "ai_child_tasks" ADD CONSTRAINT "ai_child_tasks_bounds_check" CHECK (
    "deadline_at" <= LEAST("delivery_until", "created_at" + INTERVAL '300 seconds')
    AND "delivery_until" <= "metadata_expires_at"
    AND "payload_expires_at" <= LEAST("metadata_expires_at", "created_at" + INTERVAL '365 days')
    AND "metadata_expires_at" <= "created_at" + INTERVAL '365 days'
    AND ("cancel_request_id" IS NULL) = ("cancel_request_hash" IS NULL)
    AND ("result_revision" IS NULL) = ("result_hash" IS NULL)
);

ALTER TABLE "ai_unified_artifacts" DROP CONSTRAINT IF EXISTS "ai_unified_artifacts_bounds_check";
ALTER TABLE "ai_unified_artifacts" ADD CONSTRAINT "ai_unified_artifacts_bounds_check" CHECK (
    "result_revision" > 0
    AND "payload_expires_at" <= LEAST("metadata_expires_at", "created_at" + INTERVAL '365 days')
    AND "metadata_expires_at" <= "created_at" + INTERVAL '365 days'
    AND ("delete_request_id" IS NULL) = ("delete_request_hash" IS NULL)
);

ALTER TABLE "ai_learner_preferences" DROP CONSTRAINT IF EXISTS "ai_learner_preferences_expiry_check";
ALTER TABLE "ai_learner_preferences" ADD CONSTRAINT "ai_learner_preferences_expiry_check" CHECK (
    "expires_at" <= "confirmed_at" + INTERVAL '365 days'
);
