CREATE TABLE "notification_outbox" (
  "id" TEXT NOT NULL,
  "event_id" TEXT NOT NULL,
  "recipient_user_id" TEXT NOT NULL,
  "recipient_role" TEXT,
  "type" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "metadata" JSONB NOT NULL DEFAULT '{}',
  "source_service" TEXT NOT NULL,
  "source_resource_type" TEXT NOT NULL,
  "source_resource_id" TEXT NOT NULL,
  "trace_id" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "attempt_count" INTEGER NOT NULL DEFAULT 0,
  "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_error" TEXT,
  "delivered_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "notification_outbox_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "notification_outbox_event_id_key" ON "notification_outbox"("event_id");
CREATE INDEX "notification_outbox_status_next_attempt_at_idx" ON "notification_outbox"("status", "next_attempt_at");
CREATE INDEX "notification_outbox_source_service_source_resource_type_source_resource_id_idx"
  ON "notification_outbox"("source_service", "source_resource_type", "source_resource_id");
