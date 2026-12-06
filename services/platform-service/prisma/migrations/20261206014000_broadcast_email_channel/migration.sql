-- CreateEnum
CREATE TYPE "NotificationBroadcastChannel" AS ENUM ('IN_APP', 'EMAIL', 'BOTH');

-- DropIndex
DROP INDEX "notification_broadcast_recipients_broadcast_id_user_id_key";

-- AlterTable
ALTER TABLE "notification_broadcast_recipients" ADD COLUMN     "channel" "NotificationChannel" NOT NULL DEFAULT 'IN_APP';

-- AlterTable
ALTER TABLE "notification_broadcasts" ADD COLUMN     "channel" "NotificationBroadcastChannel" NOT NULL DEFAULT 'IN_APP';

-- CreateIndex
CREATE UNIQUE INDEX "notification_broadcast_recipients_broadcast_id_user_id_chan_key" ON "notification_broadcast_recipients"("broadcast_id", "user_id", "channel");
