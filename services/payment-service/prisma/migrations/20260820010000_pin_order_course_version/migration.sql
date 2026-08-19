ALTER TABLE "orders" ADD COLUMN "course_version_id" TEXT;
CREATE INDEX "orders_course_version_id_idx" ON "orders"("course_version_id");

-- Nullable during the legacy-order retention window. New orders always set this field.
