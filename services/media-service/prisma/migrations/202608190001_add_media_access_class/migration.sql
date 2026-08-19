-- Add explicit media visibility. Existing assets remain private until they are
-- deliberately classified by a follow-up operational migration.
CREATE TYPE "MediaAccessClass" AS ENUM ('PUBLIC_CATALOG', 'COURSE_CONTENT', 'PRIVATE_DRAFT');

ALTER TABLE "media_assets"
  ADD COLUMN "access_class" "MediaAccessClass" NOT NULL DEFAULT 'PRIVATE_DRAFT';

CREATE INDEX "media_assets_access_class_idx" ON "media_assets"("access_class");
