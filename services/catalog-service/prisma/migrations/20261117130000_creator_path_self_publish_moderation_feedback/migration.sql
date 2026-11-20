ALTER TABLE "creator_learning_paths"
  ADD COLUMN "moderation_status" TEXT NOT NULL DEFAULT 'VISIBLE',
  ADD COLUMN "moderation_version" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "moderation_reason" TEXT,
  ADD COLUMN "moderated_by" TEXT,
  ADD COLUMN "moderated_at" TIMESTAMP(3);

ALTER TABLE "notification_outbox"
  ADD COLUMN "recipient_user_id" TEXT;

CREATE TABLE "creator_learning_path_publications" (
  "id" TEXT NOT NULL,
  "path_id" TEXT NOT NULL,
  "revision" INTEGER NOT NULL,
  "draft_revision" INTEGER NOT NULL,
  "fingerprint" TEXT NOT NULL,
  "snapshot" JSONB NOT NULL,
  "published_by" TEXT NOT NULL,
  "published_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "creator_learning_path_publications_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "creator_learning_path_publications_path_id_fkey" FOREIGN KEY ("path_id")
    REFERENCES "creator_learning_paths"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "creator_learning_path_publications_path_id_revision_key"
  ON "creator_learning_path_publications"("path_id", "revision");
CREATE UNIQUE INDEX "creator_learning_path_publications_id_path_id_key"
  ON "creator_learning_path_publications"("id", "path_id");
CREATE INDEX "creator_learning_path_publications_path_id_published_at_idx"
  ON "creator_learning_path_publications"("path_id", "published_at" DESC);

-- Preserve each path's currently exposed immutable snapshot before future publishes start creating rows.
INSERT INTO "creator_learning_path_publications" (
  "id", "path_id", "revision", "draft_revision", "fingerprint", "snapshot", "published_by", "published_at"
)
SELECT
  'legacy-publication:' || p."id" || ':' || COALESCE(p."public_revision", p."draft_revision", 0)::TEXT,
  p."id",
  COALESCE(p."public_revision", p."draft_revision", 0),
  COALESCE(p."public_revision", p."draft_revision", 0),
  COALESCE(p."public_fingerprint", md5(p."public_snapshot"::TEXT)),
  p."public_snapshot",
  p."creator_id",
  p."published_at"
FROM "creator_learning_paths" p
WHERE p."public_snapshot" IS NOT NULL
  AND p."published_at" IS NOT NULL;

CREATE TABLE "creator_learning_path_moderation_actions" (
  "id" TEXT NOT NULL,
  "path_id" TEXT NOT NULL,
  "command_id" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "from_status" TEXT NOT NULL,
  "to_status" TEXT NOT NULL,
  "moderation_version" INTEGER NOT NULL,
  "actor_id" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "trace_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "creator_learning_path_moderation_actions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "creator_learning_path_moderation_actions_path_id_fkey" FOREIGN KEY ("path_id")
    REFERENCES "creator_learning_paths"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "creator_learning_path_moderation_actions_command_id_key"
  ON "creator_learning_path_moderation_actions"("command_id");
CREATE INDEX "creator_learning_path_moderation_actions_path_id_created_at_idx"
  ON "creator_learning_path_moderation_actions"("path_id", "created_at" DESC);

CREATE TABLE "creator_path_feedback_threads" (
  "id" TEXT NOT NULL,
  "path_id" TEXT NOT NULL,
  "publication_id" TEXT NOT NULL,
  "creator_id" TEXT NOT NULL,
  "public_revision" INTEGER NOT NULL,
  "public_fingerprint" TEXT NOT NULL,
  "subject" VARCHAR(120) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'WAITING_CREATOR',
  "created_by" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "creator_path_feedback_threads_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "creator_path_feedback_threads_path_id_fkey" FOREIGN KEY ("path_id")
    REFERENCES "creator_learning_paths"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "creator_path_feedback_threads_publication_id_path_id_fkey" FOREIGN KEY ("publication_id", "path_id")
    REFERENCES "creator_learning_path_publications"("id", "path_id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "creator_path_feedback_threads_status_updated_at_idx"
  ON "creator_path_feedback_threads"("status", "updated_at" DESC);
CREATE INDEX "creator_path_feedback_threads_path_id_public_revision_created_at_idx"
  ON "creator_path_feedback_threads"("path_id", "public_revision", "created_at" DESC);
CREATE INDEX "creator_path_feedback_threads_creator_id_updated_at_idx"
  ON "creator_path_feedback_threads"("creator_id", "updated_at" DESC);

CREATE TABLE "creator_path_feedback_messages" (
  "id" TEXT NOT NULL,
  "thread_id" TEXT NOT NULL,
  "author_id" TEXT NOT NULL,
  "author_role" TEXT NOT NULL,
  "message" TEXT NOT NULL,
  "report_updated" BOOLEAN NOT NULL DEFAULT FALSE,
  "updated_public_revision" INTEGER,
  "command_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "creator_path_feedback_messages_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "creator_path_feedback_messages_thread_id_fkey" FOREIGN KEY ("thread_id")
    REFERENCES "creator_path_feedback_threads"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "creator_path_feedback_messages_author_id_command_id_key"
  ON "creator_path_feedback_messages"("author_id", "command_id");
CREATE INDEX "creator_path_feedback_messages_thread_id_created_at_id_idx"
  ON "creator_path_feedback_messages"("thread_id", "created_at", "id");

CREATE INDEX "creator_learning_paths_moderation_status_published_at_idx"
  ON "creator_learning_paths"("moderation_status", "published_at" DESC);
