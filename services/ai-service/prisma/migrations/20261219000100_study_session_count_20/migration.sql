ALTER TABLE "ai_study_sessions" DROP CONSTRAINT "ai_study_sessions_bounds_check",
    ADD CONSTRAINT "ai_study_sessions_bounds_check" CHECK (
    "max_generates" BETWEEN 0 AND 24 AND "reserved_generates" >= 0 AND "used_generates" >= 0
    AND "reserved_generates" + "used_generates" <= "max_generates"
    AND "max_responses" BETWEEN 0 AND 20 AND "response_count" BETWEEN 0 AND "max_responses"
    AND "payload_expires_at" <= LEAST("metadata_expires_at", "created_at" + INTERVAL '365 days')
    AND "metadata_expires_at" <= "created_at" + INTERVAL '365 days'
);
