DROP TABLE IF EXISTS "roadmap_cursors";
DROP TABLE IF EXISTS "roadmap_item_progress";
DROP TABLE IF EXISTS "roadmap_progress_states";
CREATE TABLE "roadmap_progress_states" (
 "user_id" TEXT PRIMARY KEY,
 "revision" INTEGER NOT NULL DEFAULT 0,
 "updated_at" TIMESTAMP(3) NOT NULL
);
CREATE INDEX "roadmap_progress_states_user_id_updated_at_idx" ON "roadmap_progress_states"("user_id", "updated_at" DESC);
CREATE TABLE "roadmap_item_progress" (
 "user_id" TEXT NOT NULL,
 "item_id" TEXT NOT NULL,
 "status" TEXT NOT NULL,
 "updated_at" TIMESTAMP(3) NOT NULL,
 PRIMARY KEY ("user_id", "item_id")
);
CREATE INDEX "roadmap_item_progress_user_id_updated_at_idx" ON "roadmap_item_progress"("user_id", "updated_at" DESC);
CREATE TABLE "roadmap_cursors" (
 "user_id" TEXT NOT NULL,
 "roadmap_id" TEXT NOT NULL,
 "cursor_item_id" TEXT,
 "choices" JSONB NOT NULL DEFAULT '{}',
 "revision" INTEGER NOT NULL DEFAULT 0,
 "updated_at" TIMESTAMP(3) NOT NULL,
 PRIMARY KEY ("user_id", "roadmap_id")
);
CREATE INDEX "roadmap_cursors_user_id_updated_at_idx" ON "roadmap_cursors"("user_id", "updated_at" DESC);
