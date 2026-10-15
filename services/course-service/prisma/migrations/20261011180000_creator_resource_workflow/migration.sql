-- Additive Creator Resource Workflow Migration for R5
-- Alter courses: draft_editor_ids
ALTER TABLE "courses" ADD COLUMN IF NOT EXISTS "draft_editor_ids" JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Alter chapters & lessons: draft_removed_at
ALTER TABLE "chapters" ADD COLUMN IF NOT EXISTS "draft_removed_at" TIMESTAMP(3);
ALTER TABLE "lessons" ADD COLUMN IF NOT EXISTS "draft_removed_at" TIMESTAMP(3);

-- Alter knowledge_resource_mappings: nullable target_node_id, new ITEM target columns
ALTER TABLE "knowledge_resource_mappings" ALTER COLUMN "target_node_id" DROP NOT NULL;
ALTER TABLE "knowledge_resource_mappings" ADD COLUMN IF NOT EXISTS "target_item_id" TEXT;
ALTER TABLE "knowledge_resource_mappings" ADD COLUMN IF NOT EXISTS "outcome_ids" JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE "knowledge_resource_mappings" ADD COLUMN IF NOT EXISTS "additional_value" TEXT;
ALTER TABLE "knowledge_resource_mappings" ADD COLUMN IF NOT EXISTS "rights_basis" TEXT;
ALTER TABLE "knowledge_resource_mappings" ADD COLUMN IF NOT EXISTS "editor_ids" JSONB NOT NULL DEFAULT '[]'::jsonb;

-- Indexes for knowledge_resource_mappings
CREATE UNIQUE INDEX IF NOT EXISTS "knowledge_resource_mappings_target_item_id_source_key_key" ON "knowledge_resource_mappings"("target_item_id", "source_key");
CREATE INDEX IF NOT EXISTS "knowledge_resource_mappings_target_item_id_status_idx" ON "knowledge_resource_mappings"("target_item_id", "status");

-- Target check constraint
ALTER TABLE "knowledge_resource_mappings" DROP CONSTRAINT IF EXISTS "knowledge_resource_mappings_target_check";
ALTER TABLE "knowledge_resource_mappings" ADD CONSTRAINT "knowledge_resource_mappings_target_check" CHECK (
  ("target_kind" = 'ITEM' AND "target_item_id" IS NOT NULL AND "target_node_id" IS NULL) OR
  ("target_kind" IN ('MODULE', 'UNIT') AND "target_node_id" IS NOT NULL AND "target_item_id" IS NULL)
);

-- Course Review Submissions
CREATE TABLE IF NOT EXISTS "course_review_submissions" (
    "id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "course_version_id" TEXT NOT NULL,
    "submitted_by" TEXT NOT NULL,
    "editor_ids" JSONB NOT NULL DEFAULT '[]'::jsonb,
    "draft_revision" INTEGER NOT NULL,
    "source_fingerprint" TEXT NOT NULL,
    "publish_input" JSONB NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "reason" TEXT,
    "reviewed_by" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "course_review_submissions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "course_review_submissions_course_id_created_at_idx" ON "course_review_submissions"("course_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "course_review_submissions_status_created_at_id_idx" ON "course_review_submissions"("status", "created_at", "id");
CREATE UNIQUE INDEX IF NOT EXISTS "course_review_submissions_active_course_idx" ON "course_review_submissions"("course_id") WHERE "status" IN ('SUBMITTED', 'APPROVED');

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'course_review_submissions_course_id_fkey') THEN
        ALTER TABLE "course_review_submissions" ADD CONSTRAINT "course_review_submissions_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
    END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'course_review_submissions_course_version_id_fkey') THEN
        ALTER TABLE "course_review_submissions" ADD CONSTRAINT "course_review_submissions_course_version_id_fkey" FOREIGN KEY ("course_version_id") REFERENCES "course_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;

-- Creator Workflow Commands (Audit + Idempotency)
CREATE TABLE IF NOT EXISTS "creator_workflow_commands" (
    "id" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "command_id" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "subject_type" TEXT NOT NULL,
    "subject_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "from_state" JSONB NOT NULL,
    "to_state" JSONB NOT NULL,
    "reason" TEXT,
    "source_fingerprint" TEXT,
    "result" JSONB NOT NULL,
    "trace_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creator_workflow_commands_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "creator_workflow_commands_actor_id_command_id_key" ON "creator_workflow_commands"("actor_id", "command_id");
CREATE INDEX IF NOT EXISTS "creator_workflow_commands_course_id_created_at_id_idx" ON "creator_workflow_commands"("course_id", "created_at", "id");
CREATE INDEX IF NOT EXISTS "creator_workflow_commands_subject_type_subject_id_created_at_id_idx" ON "creator_workflow_commands"("subject_type", "subject_id", "created_at", "id");

DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'creator_workflow_commands_course_id_fkey') THEN
        ALTER TABLE "creator_workflow_commands" ADD CONSTRAINT "creator_workflow_commands_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
    END IF;
END $$;
