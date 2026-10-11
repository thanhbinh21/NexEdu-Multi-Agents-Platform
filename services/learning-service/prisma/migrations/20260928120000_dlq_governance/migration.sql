ALTER TYPE "FailedEventStatus" ADD VALUE IF NOT EXISTS 'CLAIMED';
ALTER TYPE "FailedEventStatus" ADD VALUE IF NOT EXISTS 'FAILED_AGAIN';
ALTER TYPE "FailedEventStatus" ADD VALUE IF NOT EXISTS 'REPLAYED';

ALTER TABLE "failed_events"
  ADD COLUMN "claimed_at" TIMESTAMP(3),
  ADD COLUMN "claimed_by" TEXT,
  ADD COLUMN "last_failure_reason" TEXT,
  ADD COLUMN "resolved_by" TEXT,
  ADD COLUMN "resolution_reason" TEXT;

CREATE INDEX "failed_events_status_created_at_idx" ON "failed_events"("status", "created_at");
