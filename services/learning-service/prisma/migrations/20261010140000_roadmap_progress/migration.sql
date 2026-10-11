CREATE TABLE "roadmap_progress_states" (
  "user_id" TEXT NOT NULL,
  "catalog_revision" INTEGER NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "roadmap_progress_states_pkey" PRIMARY KEY ("user_id", "catalog_revision"),
  CONSTRAINT "roadmap_progress_states_revision_check" CHECK ("catalog_revision" > 0 AND "revision" >= 0)
);
CREATE INDEX "roadmap_progress_states_user_id_updated_at_idx"
  ON "roadmap_progress_states"("user_id", "updated_at" DESC);

CREATE TABLE "roadmap_item_progress" (
  "user_id" TEXT NOT NULL,
  "catalog_revision" INTEGER NOT NULL,
  "item_id" TEXT NOT NULL,
  "status" TEXT NOT NULL,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "roadmap_item_progress_pkey" PRIMARY KEY ("user_id", "catalog_revision", "item_id"),
  CONSTRAINT "roadmap_item_progress_status_check" CHECK ("status" IN ('LEARNING', 'REVIEWED', 'COMPLETED')),
  CONSTRAINT "roadmap_item_progress_revision_check" CHECK ("catalog_revision" > 0)
);
CREATE INDEX "roadmap_item_progress_user_id_catalog_revision_updated_at_idx"
  ON "roadmap_item_progress"("user_id", "catalog_revision", "updated_at" DESC);

CREATE TABLE "roadmap_cursors" (
  "user_id" TEXT NOT NULL,
  "catalog_revision" INTEGER NOT NULL,
  "roadmap_id" TEXT NOT NULL,
  "cursor_item_id" TEXT,
  "choices" JSONB NOT NULL DEFAULT '{}'::jsonb,
  "revision" INTEGER NOT NULL DEFAULT 0,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "roadmap_cursors_pkey" PRIMARY KEY ("user_id", "catalog_revision", "roadmap_id"),
  CONSTRAINT "roadmap_cursors_revision_check" CHECK ("catalog_revision" > 0 AND "revision" >= 0),
  CONSTRAINT "roadmap_cursors_choices_check" CHECK (jsonb_typeof("choices") = 'object')
);
CREATE INDEX "roadmap_cursors_user_id_updated_at_idx"
  ON "roadmap_cursors"("user_id", "updated_at" DESC);
