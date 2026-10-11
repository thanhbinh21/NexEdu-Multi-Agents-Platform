ALTER TABLE "goal_learning_packs"
  ADD COLUMN "is_foundation" BOOLEAN NOT NULL DEFAULT false;

ALTER TABLE "goal_learning_pack_versions"
  ADD COLUMN "change_summary" TEXT,
  ADD COLUMN "internal_review" JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN "lifecycle_events" JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN "replacement_version_id" TEXT,
  ADD COLUMN "withdrawal_reason" TEXT;

CREATE INDEX "goal_learning_pack_versions_replacement_version_id_idx"
  ON "goal_learning_pack_versions"("replacement_version_id");

ALTER TABLE "goal_learning_pack_versions"
  ADD CONSTRAINT "goal_learning_pack_versions_replacement_version_id_fkey"
  FOREIGN KEY ("replacement_version_id")
  REFERENCES "goal_learning_pack_versions"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "learning_units"
  ADD COLUMN "worked_example" JSONB,
  ADD COLUMN "practice_items" JSONB NOT NULL DEFAULT '[]'::jsonb;
