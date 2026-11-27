-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "MediaType" AS ENUM ('VIDEO', 'IMAGE', 'DOCUMENT');

-- CreateEnum
CREATE TYPE "UploadStatus" AS ENUM ('PENDING', 'UPLOADED', 'PROCESSED', 'FAILED');

-- CreateEnum
CREATE TYPE "MediaAccessClass" AS ENUM ('PUBLIC_CATALOG', 'COURSE_CONTENT', 'PRIVATE_DRAFT', 'CREATOR_APPLICATION_EVIDENCE', 'COMPANION_PRIVATE');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('PAYMENT_SUCCESS', 'ENROLLMENT_CREATED', 'COURSE_COMPLETED', 'CERTIFICATE_ISSUED', 'QA_QUESTION_CREATED', 'QA_ANSWER_CREATED', 'LESSON_COMPLETED', 'CREATOR_APPLICATION', 'CREATOR_CREDENTIAL', 'CREATOR_PATH_SUBMITTED', 'EARNING_AVAILABLE', 'EARNING_HELD', 'PAYOUT_UPDATED', 'SUPPORT_CASE_UPDATED', 'MODERATION_DECISION', 'CREATOR_LEARNING_REMINDER', 'ADMIN_BROADCAST', 'SYSTEM');

-- CreateEnum
CREATE TYPE "CreatorLearningReminderOutcome" AS ENUM ('SENT', 'OPTED_OUT', 'COOLDOWN');

-- CreateEnum
CREATE TYPE "NotificationBroadcastAudience" AS ENUM ('ALL_USERS', 'LEARNERS', 'CREATORS');

-- CreateEnum
CREATE TYPE "NotificationBroadcastStatus" AS ENUM ('QUEUED', 'PROCESSING', 'COMPLETED', 'PARTIAL_FAILURE');

-- CreateEnum
CREATE TYPE "NotificationBroadcastRecipientStatus" AS ENUM ('PENDING', 'PROCESSING', 'SENT', 'FAILED');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('IN_APP', 'EMAIL');

-- CreateEnum
CREATE TYPE "DeliveryStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'MOCKED');

-- CreateTable
CREATE TABLE "media_assets" (
    "id" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "storage_key" TEXT NOT NULL,
    "mime_type" TEXT NOT NULL,
    "size" INTEGER NOT NULL DEFAULT 0,
    "type" "MediaType" NOT NULL DEFAULT 'VIDEO',
    "status" "UploadStatus" NOT NULL DEFAULT 'PENDING',
    "access_class" "MediaAccessClass" NOT NULL DEFAULT 'PRIVATE_DRAFT',
    "uploader_id" TEXT NOT NULL,
    "course_id" TEXT,
    "lesson_id" TEXT,
    "creator_path_id" TEXT,
    "url" TEXT,
    "presigned_url" TEXT,
    "presigned_exp" TIMESTAMP(3),
    "private_delivery_provenance" JSONB,
    "companion_conversation_id" TEXT,
    "companion_request_id" TEXT,
    "companion_request_hash" TEXT,
    "companion_validation" JSONB,
    "payload_expires_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "purged_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "media_assets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "type" "NotificationType" NOT NULL,
    "channel" "NotificationChannel" NOT NULL DEFAULT 'IN_APP',
    "status" "DeliveryStatus" NOT NULL DEFAULT 'MOCKED',
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "event_id" TEXT,
    "trace_id" TEXT,
    "source_service" TEXT,
    "source_resource_type" TEXT,
    "source_resource_id" TEXT,
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "read_at" TIMESTAMP(3),
    "sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_learning_reminder_preferences" (
    "learner_id" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creator_learning_reminder_preferences_pkey" PRIMARY KEY ("learner_id")
);

-- CreateTable
CREATE TABLE "creator_learning_reminder_commands" (
    "command_id" TEXT NOT NULL,
    "payload_hash" CHAR(64) NOT NULL,
    "outcome" "CreatorLearningReminderOutcome" NOT NULL,
    "notification_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creator_learning_reminder_commands_pkey" PRIMARY KEY ("command_id")
);

-- CreateTable
CREATE TABLE "creator_learning_reminder_cooldowns" (
    "creator_id" TEXT NOT NULL,
    "learner_id" TEXT NOT NULL,
    "last_sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creator_learning_reminder_cooldowns_pkey" PRIMARY KEY ("creator_id","learner_id")
);

-- CreateTable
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

-- CreateTable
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

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_storage_key_key" ON "media_assets"("storage_key");

-- CreateIndex
CREATE INDEX "media_assets_uploader_id_idx" ON "media_assets"("uploader_id");

-- CreateIndex
CREATE INDEX "media_assets_course_id_idx" ON "media_assets"("course_id");

-- CreateIndex
CREATE INDEX "media_assets_lesson_id_idx" ON "media_assets"("lesson_id");

-- CreateIndex
CREATE INDEX "media_assets_creator_path_id_idx" ON "media_assets"("creator_path_id");

-- CreateIndex
CREATE INDEX "media_assets_status_idx" ON "media_assets"("status");

-- CreateIndex
CREATE INDEX "media_assets_access_class_idx" ON "media_assets"("access_class");

-- CreateIndex
CREATE INDEX "media_assets_access_class_payload_expires_at_idx" ON "media_assets"("access_class", "payload_expires_at");

-- CreateIndex
CREATE INDEX "media_assets_access_class_revoked_at_purged_at_idx" ON "media_assets"("access_class", "revoked_at", "purged_at");

-- CreateIndex
CREATE UNIQUE INDEX "media_assets_uploader_id_companion_request_id_key" ON "media_assets"("uploader_id", "companion_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "notifications_event_id_key" ON "notifications"("event_id");

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_idx" ON "notifications"("user_id", "read_at");

-- CreateIndex
CREATE INDEX "notifications_type_idx" ON "notifications"("type");

-- CreateIndex
CREATE INDEX "notifications_status_created_at_idx" ON "notifications"("status", "created_at");

-- CreateIndex
CREATE INDEX "notifications_source_service_source_resource_type_source_resour" ON "notifications"("source_service", "source_resource_type", "source_resource_id");

-- CreateIndex
CREATE INDEX "creator_learning_reminder_commands_created_at_idx" ON "creator_learning_reminder_commands"("created_at" DESC);

-- CreateIndex
CREATE INDEX "creator_learning_reminder_cooldowns_last_sent_at_idx" ON "creator_learning_reminder_cooldowns"("last_sent_at");

-- CreateIndex
CREATE UNIQUE INDEX "notification_broadcasts_command_id_key" ON "notification_broadcasts"("command_id");

-- CreateIndex
CREATE INDEX "notification_broadcasts_created_at_idx" ON "notification_broadcasts"("created_at" DESC);

-- CreateIndex
CREATE INDEX "notification_broadcasts_status_updated_at_idx" ON "notification_broadcasts"("status", "updated_at");

-- CreateIndex
CREATE INDEX "notification_broadcast_recipients_status_next_attempt_at_create" ON "notification_broadcast_recipients"("status", "next_attempt_at", "created_at");

-- CreateIndex
CREATE INDEX "notification_broadcast_recipients_claim_token_idx" ON "notification_broadcast_recipients"("claim_token");

-- CreateIndex
CREATE INDEX "notification_broadcast_recipients_broadcast_id_status_idx" ON "notification_broadcast_recipients"("broadcast_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "notification_broadcast_recipients_broadcast_id_user_id_key" ON "notification_broadcast_recipients"("broadcast_id", "user_id");

-- AddForeignKey
ALTER TABLE "notification_broadcast_recipients" ADD CONSTRAINT "notification_broadcast_recipients_broadcast_id_fkey" FOREIGN KEY ("broadcast_id") REFERENCES "notification_broadcasts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Consolidated Platform Service baseline (Media + Notification tables unified under 1 owner schema)
