ALTER TABLE "notifications" ALTER COLUMN "updated_at" SET DEFAULT CURRENT_TIMESTAMP;

DO $$
BEGIN
  IF to_regclass('public."notifications_source_service_source_resource_type_source_re_idx"') IS NOT NULL
    AND to_regclass('public."notifications_source_service_source_resource_type_source_resour"') IS NULL THEN
    ALTER INDEX "notifications_source_service_source_resource_type_source_re_idx"
      RENAME TO "notifications_source_service_source_resource_type_source_resour";
  END IF;

  IF to_regclass('public."notification_broadcast_recipients_status_next_attempt_at_cr_idx"') IS NOT NULL
    AND to_regclass('public."notification_broadcast_recipients_status_next_attempt_at_create"') IS NULL THEN
    ALTER INDEX "notification_broadcast_recipients_status_next_attempt_at_cr_idx"
      RENAME TO "notification_broadcast_recipients_status_next_attempt_at_create";
  END IF;
END $$;
