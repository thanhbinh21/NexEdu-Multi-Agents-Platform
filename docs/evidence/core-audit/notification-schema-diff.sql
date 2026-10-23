-- AlterTable
ALTER TABLE "public"."notifications" ALTER COLUMN "updated_at" SET DEFAULT CURRENT_TIMESTAMP;

-- RenameIndex
ALTER INDEX "public"."notifications_source_service_source_resource_type_source_re_idx" RENAME TO "notifications_source_service_source_resource_type_source_resour";
