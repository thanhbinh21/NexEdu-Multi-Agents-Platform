-- Additive PRIVATE personal composition; canonical and historical tables are untouched.
CREATE TABLE "personal_roadmaps" (
  "id" TEXT NOT NULL,
  "owner_id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "source_roadmap_id" TEXT,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "revision" INTEGER NOT NULL DEFAULT 1,
  "document" JSONB NOT NULL,
  "learning_state" JSONB NOT NULL DEFAULT '{}',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  "archived_at" TIMESTAMP(3),
  CONSTRAINT "personal_roadmaps_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "personal_roadmaps_status_check" CHECK ("status" IN ('ACTIVE', 'ARCHIVED')),
  CONSTRAINT "personal_roadmaps_revision_check" CHECK ("revision" > 0)
);
CREATE TABLE "personal_roadmap_commands" (
  "id" TEXT NOT NULL,
  "owner_id" TEXT NOT NULL,
  "command_id" TEXT NOT NULL,
  "plan_id" TEXT NOT NULL,
  "operation" TEXT NOT NULL,
  "payload_hash" TEXT NOT NULL,
  "result" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "personal_roadmap_commands_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "personal_roadmap_commands_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "personal_roadmaps"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "personal_roadmaps_owner_id_status_updated_at_id_idx" ON "personal_roadmaps"("owner_id", "status", "updated_at" DESC, "id");
CREATE UNIQUE INDEX "personal_roadmap_commands_owner_id_command_id_key" ON "personal_roadmap_commands"("owner_id", "command_id");
CREATE INDEX "personal_roadmap_commands_plan_id_created_at_idx" ON "personal_roadmap_commands"("plan_id", "created_at");
