ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'CREATOR_APPLICATION';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'CREATOR_CREDENTIAL';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'EARNING_AVAILABLE';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'PAYOUT_UPDATED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'SUPPORT_CASE_UPDATED';
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'MODERATION_DECISION';

ALTER TABLE "notifications"
  ADD COLUMN "source_service" TEXT,
  ADD COLUMN "source_resource_type" TEXT,
  ADD COLUMN "source_resource_id" TEXT,
  ADD COLUMN "attempt_count" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "last_error" TEXT,
  ADD COLUMN "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

CREATE INDEX "notifications_status_created_at_idx" ON "notifications"("status", "created_at");
CREATE INDEX "notifications_source_service_source_resource_type_source_resource_id_idx"
  ON "notifications"("source_service", "source_resource_type", "source_resource_id");
