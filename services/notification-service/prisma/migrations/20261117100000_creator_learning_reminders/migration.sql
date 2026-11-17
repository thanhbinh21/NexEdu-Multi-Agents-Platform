ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'CREATOR_LEARNING_REMINDER';

CREATE TYPE "CreatorLearningReminderOutcome" AS ENUM ('SENT', 'OPTED_OUT', 'COOLDOWN');

CREATE TABLE "creator_learning_reminder_preferences" (
    "learner_id" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creator_learning_reminder_preferences_pkey" PRIMARY KEY ("learner_id")
);

CREATE TABLE "creator_learning_reminder_commands" (
    "command_id" TEXT NOT NULL,
    "payload_hash" CHAR(64) NOT NULL,
    "outcome" "CreatorLearningReminderOutcome" NOT NULL,
    "notification_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creator_learning_reminder_commands_pkey" PRIMARY KEY ("command_id")
);

CREATE INDEX "creator_learning_reminder_commands_created_at_idx"
    ON "creator_learning_reminder_commands"("created_at" DESC);

CREATE TABLE "creator_learning_reminder_cooldowns" (
    "creator_id" TEXT NOT NULL,
    "learner_id" TEXT NOT NULL,
    "last_sent_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creator_learning_reminder_cooldowns_pkey" PRIMARY KEY ("creator_id", "learner_id")
);

CREATE INDEX "creator_learning_reminder_cooldowns_last_sent_at_idx"
    ON "creator_learning_reminder_cooldowns"("last_sent_at");
