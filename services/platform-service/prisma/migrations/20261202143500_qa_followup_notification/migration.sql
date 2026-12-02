-- Additive notification category; preserve all existing notification history.
ALTER TYPE "NotificationType" ADD VALUE IF NOT EXISTS 'QA_FOLLOW_UP_CREATED';
