CREATE TYPE "NotificationBroadcastAudience" AS ENUM ('ALL_USERS', 'LEARNERS', 'CREATORS');
CREATE TYPE "NotificationBroadcastStatus" AS ENUM ('QUEUED', 'PROCESSING', 'COMPLETED', 'PARTIAL_FAILURE');
CREATE TYPE "NotificationBroadcastRecipientStatus" AS ENUM ('PENDING', 'PROCESSING', 'SENT', 'FAILED');

CREATE TABLE "notification_broadcasts" (
  "id" TEXT NOT NULL,
  "command_id" TEXT NOT NULL,
  "audience" "NotificationBroadcastAudience" NOT NULL,
  "title" VARCHAR(120) NOT NULL,
  "body" TEXT NOT NULL,
  "status" "NotificationBroadcastStatus" NOT NULL DEFAULT 'QUEUED',
  "created_by" TEXT NOT NULL,
  "recipient_count" INTEGER NOT NULL DEFAULT 0,
  "trace_id" TEXT,
  "completed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "notification_broadcasts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "notification_broadcast_recipients" (
  "id" TEXT NOT NULL,
  "broadcast_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "status" "NotificationBroadcastRecipientStatus" NOT NULL DEFAULT 'PENDING',
  "attempt_count" INTEGER NOT NULL DEFAULT 0,
  "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "claim_token" TEXT,
  "claimed_at" TIMESTAMP(3),
  "delivered_at" TIMESTAMP(3),
  "last_error_code" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "notification_broadcast_recipients_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "notification_broadcasts_command_id_key" ON "notification_broadcasts"("command_id");
CREATE INDEX "notification_broadcasts_created_at_idx" ON "notification_broadcasts"("created_at" DESC);
CREATE INDEX "notification_broadcasts_status_updated_at_idx" ON "notification_broadcasts"("status", "updated_at");
CREATE UNIQUE INDEX "notification_broadcast_recipients_broadcast_id_user_id_key" ON "notification_broadcast_recipients"("broadcast_id", "user_id");
CREATE INDEX "notification_broadcast_recipients_status_next_attempt_at_created_at_idx" ON "notification_broadcast_recipients"("status", "next_attempt_at", "created_at");
CREATE INDEX "notification_broadcast_recipients_claim_token_idx" ON "notification_broadcast_recipients"("claim_token");
CREATE INDEX "notification_broadcast_recipients_broadcast_id_status_idx" ON "notification_broadcast_recipients"("broadcast_id", "status");
ALTER TABLE "notification_broadcast_recipients" ADD CONSTRAINT "notification_broadcast_recipients_broadcast_id_fkey" FOREIGN KEY ("broadcast_id") REFERENCES "notification_broadcasts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
