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

-- CreateIndex
CREATE UNIQUE INDEX "ai_transcription_requests_caller_service_request_id_key" ON "ai_transcription_requests"("caller_service", "request_id");

-- CreateIndex
CREATE INDEX "ai_transcription_requests_status_updated_at_idx" ON "ai_transcription_requests"("status", "updated_at");

-- CreateIndex
CREATE INDEX "ai_transcription_requests_cleanup_file_idx" ON "ai_transcription_requests"("cleanup_file");
