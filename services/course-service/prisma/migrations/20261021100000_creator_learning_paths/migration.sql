CREATE TABLE "creator_learning_paths" (
  "id" TEXT NOT NULL,
  "slug" TEXT NOT NULL,
  "creator_id" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "draft_document" JSONB NOT NULL,
  "draft_revision" INTEGER NOT NULL DEFAULT 0,
  "public_snapshot" JSONB,
  "public_revision" INTEGER,
  "public_fingerprint" TEXT,
  "published_at" TIMESTAMP(3),
  "archived_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "creator_learning_paths_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "creator_learning_paths_slug_key" ON "creator_learning_paths"("slug");
CREATE INDEX "creator_learning_paths_creator_id_updated_at_idx" ON "creator_learning_paths"("creator_id", "updated_at" DESC);
CREATE INDEX "creator_learning_paths_status_published_at_idx" ON "creator_learning_paths"("status", "published_at" DESC);
CREATE TABLE "creator_learning_path_submissions" (
  "id" TEXT NOT NULL,
  "path_id" TEXT NOT NULL,
  "submitted_by" TEXT NOT NULL,
  "draft_revision" INTEGER NOT NULL,
  "fingerprint" TEXT NOT NULL,
  "snapshot" JSONB NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
  "reason" TEXT,
  "reviewed_by" TEXT,
  "reviewed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "creator_learning_path_submissions_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "creator_learning_path_submissions_path_id_created_at_idx" ON "creator_learning_path_submissions"("path_id", "created_at" DESC);
CREATE INDEX "creator_learning_path_submissions_status_created_at_id_idx" ON "creator_learning_path_submissions"("status", "created_at", "id");
ALTER TABLE "creator_learning_path_submissions" ADD CONSTRAINT "creator_learning_path_submissions_path_id_fkey" FOREIGN KEY ("path_id") REFERENCES "creator_learning_paths"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "creator_learning_path_commands" (
  "id" TEXT NOT NULL,
  "actor_id" TEXT NOT NULL,
  "command_id" TEXT NOT NULL,
  "operation" TEXT NOT NULL,
  "subject_id" TEXT NOT NULL,
  "path_id" TEXT,
  "request_hash" TEXT NOT NULL,
  "result" JSONB NOT NULL,
  "trace_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "creator_learning_path_commands_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "creator_learning_path_commands_actor_id_command_id_key" ON "creator_learning_path_commands"("actor_id", "command_id");
CREATE INDEX "creator_learning_path_commands_path_id_created_at_id_idx" ON "creator_learning_path_commands"("path_id", "created_at", "id");
ALTER TABLE "creator_learning_path_commands" ADD CONSTRAINT "creator_learning_path_commands_path_id_fkey" FOREIGN KEY ("path_id") REFERENCES "creator_learning_paths"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "creator_learning_path_audits" (
  "id" TEXT NOT NULL,
  "path_id" TEXT NOT NULL,
  "actor_id" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "from_state" TEXT,
  "to_state" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "fingerprint" TEXT,
  "reason" TEXT,
  "trace_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "creator_learning_path_audits_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "creator_learning_path_audits_path_id_created_at_id_idx" ON "creator_learning_path_audits"("path_id", "created_at", "id");
ALTER TABLE "creator_learning_path_audits" ADD CONSTRAINT "creator_learning_path_audits_path_id_fkey" FOREIGN KEY ("path_id") REFERENCES "creator_learning_paths"("id") ON DELETE CASCADE ON UPDATE CASCADE;
