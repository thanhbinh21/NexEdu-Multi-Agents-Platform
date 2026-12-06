CREATE TABLE "ai_historical_usage_requests" (
  "source_request_id" TEXT NOT NULL,
  "request_id" TEXT NOT NULL,
  "caller_service" TEXT NOT NULL,
  "capability" TEXT NOT NULL,
  "purpose" TEXT,
  "provider" TEXT,
  "model" TEXT,
  "status" TEXT NOT NULL,
  "routing_snapshot" JSONB,
  "created_at" TIMESTAMP(3) NOT NULL,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "latency_ms" INTEGER,
  "source" TEXT NOT NULL,
  "source_hash" CHAR(64) NOT NULL,
  CONSTRAINT "ai_historical_usage_requests_pkey" PRIMARY KEY ("source_request_id")
);

CREATE TABLE "ai_historical_usage_attempts" (
  "source_attempt_id" TEXT NOT NULL,
  "source_request_id" TEXT NOT NULL,
  "attempt_number" INTEGER NOT NULL,
  "attempt_id" TEXT NOT NULL,
  "phase" TEXT NOT NULL,
  "dispatch_state" TEXT NOT NULL,
  "observed_input_tokens" INTEGER,
  "observed_output_tokens" INTEGER,
  "observed_usd_micros" BIGINT,
  "deadline_at" TIMESTAMP(3) NOT NULL,
  "outcome" TEXT,
  "provider_request_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL,
  "settled_at" TIMESTAMP(3),
  "latency_ms" INTEGER,
  "source" TEXT NOT NULL,
  "source_hash" CHAR(64) NOT NULL,
  CONSTRAINT "ai_historical_usage_attempts_pkey" PRIMARY KEY ("source_attempt_id"),
  CONSTRAINT "ai_historical_usage_attempts_request_number_key" UNIQUE ("source_request_id", "attempt_number"),
  CONSTRAINT "ai_historical_usage_attempts_request_fkey" FOREIGN KEY ("source_request_id")
    REFERENCES "ai_historical_usage_requests"("source_request_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "ai_historical_usage_requests_created_capability_idx"
  ON "ai_historical_usage_requests"("created_at", "capability");
CREATE INDEX "ai_historical_usage_attempts_state_created_idx"
  ON "ai_historical_usage_attempts"("dispatch_state", "created_at");
