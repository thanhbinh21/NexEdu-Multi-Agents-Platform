ALTER TABLE "media_assets"
  ADD COLUMN "creator_path_id" TEXT;

CREATE INDEX "media_assets_creator_path_id_idx"
  ON "media_assets"("creator_path_id");
