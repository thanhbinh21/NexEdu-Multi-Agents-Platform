ALTER TYPE "MediaAccessClass" ADD VALUE 'COMPANION_PRIVATE';

ALTER TABLE "media_assets"
  ADD COLUMN "companion_conversation_id" TEXT,
  ADD COLUMN "companion_request_id" TEXT,
  ADD COLUMN "companion_request_hash" TEXT,
  ADD COLUMN "companion_validation" JSONB,
  ADD COLUMN "payload_expires_at" TIMESTAMP(3),
  ADD COLUMN "revoked_at" TIMESTAMP(3),
  ADD COLUMN "purged_at" TIMESTAMP(3);

CREATE UNIQUE INDEX "media_assets_uploader_id_companion_request_id_key"
  ON "media_assets"("uploader_id", "companion_request_id");
CREATE INDEX "media_assets_access_class_payload_expires_at_idx"
  ON "media_assets"("access_class", "payload_expires_at");
CREATE INDEX "media_assets_access_class_revoked_at_purged_at_idx"
  ON "media_assets"("access_class", "revoked_at", "purged_at");
