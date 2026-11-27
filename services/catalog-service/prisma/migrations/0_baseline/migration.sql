-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "CourseStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "CourseVersionStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'RETIRED');

-- CreateEnum
CREATE TYPE "CourseLevel" AS ENUM ('BEGINNER', 'INTERMEDIATE', 'ADVANCED');

-- CreateEnum
CREATE TYPE "LessonType" AS ENUM ('VIDEO', 'ARTICLE');

-- CreateEnum
CREATE TYPE "LessonSourceType" AS ENUM ('UPLOAD', 'YOUTUBE');

-- CreateEnum
CREATE TYPE "FailedEventStatus" AS ENUM ('PENDING', 'RETRIED', 'RESOLVED', 'IGNORED');

-- CreateTable
CREATE TABLE "categories" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "courses" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "creator_resource_kind" TEXT NOT NULL DEFAULT 'COURSE',
    "description" TEXT,
    "thumbnail" TEXT,
    "price" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "draft_price" DECIMAL(10,2),
    "authoring_draft" JSONB,
    "level" "CourseLevel" NOT NULL DEFAULT 'BEGINNER',
    "status" "CourseStatus" NOT NULL DEFAULT 'DRAFT',
    "discovery_status" TEXT NOT NULL DEFAULT 'VISIBLE',
    "sale_status" TEXT NOT NULL DEFAULT 'OPEN',
    "serving_status" TEXT NOT NULL DEFAULT 'AVAILABLE',
    "moderation_version" INTEGER NOT NULL DEFAULT 1,
    "moderation_reason" TEXT,
    "category_id" TEXT,
    "instructor_id" TEXT NOT NULL,
    "total_lessons" INTEGER NOT NULL DEFAULT 0,
    "total_duration" INTEGER NOT NULL DEFAULT 0,
    "average_rating" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "rating_count" INTEGER NOT NULL DEFAULT 0,
    "enrollment_count" INTEGER NOT NULL DEFAULT 0,
    "draft_revision" INTEGER NOT NULL DEFAULT 0,
    "draft_editor_ids" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "courses_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_learning_paths" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "creator_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "moderation_status" TEXT NOT NULL DEFAULT 'VISIBLE',
    "moderation_version" INTEGER NOT NULL DEFAULT 0,
    "moderation_reason" TEXT,
    "moderated_by" TEXT,
    "moderated_at" TIMESTAMP(3),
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

-- CreateTable
CREATE TABLE "creator_learning_path_publications" (
    "id" TEXT NOT NULL,
    "path_id" TEXT NOT NULL,
    "revision" INTEGER NOT NULL,
    "draft_revision" INTEGER NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "snapshot" JSONB NOT NULL,
    "published_by" TEXT NOT NULL,
    "published_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_learning_path_publications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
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

    CONSTRAINT "creator_learning_path_moderation_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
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

    CONSTRAINT "creator_path_feedback_threads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_path_feedback_messages" (
    "id" TEXT NOT NULL,
    "thread_id" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "author_role" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "report_updated" BOOLEAN NOT NULL DEFAULT false,
    "updated_public_revision" INTEGER,
    "command_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creator_path_feedback_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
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

-- CreateTable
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

-- CreateTable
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

-- CreateTable
CREATE TABLE "course_moderation_actions" (
    "id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "actor_role" TEXT NOT NULL,
    "from_status" "CourseStatus" NOT NULL,
    "to_status" "CourseStatus" NOT NULL,
    "reason" TEXT NOT NULL,
    "command_id" TEXT,
    "action" TEXT NOT NULL DEFAULT 'ARCHIVE',
    "policy_version" TEXT NOT NULL DEFAULT 'platform-governance.v1',
    "evidence_hash" TEXT,
    "trace_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_moderation_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chapters" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "course_id" TEXT NOT NULL,
    "draft_removed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chapters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lessons" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "video_url" TEXT,
    "media_asset_id" TEXT,
    "transcript_selections" JSONB,
    "source_type" "LessonSourceType" NOT NULL DEFAULT 'UPLOAD',
    "content" TEXT,
    "duration" INTEGER NOT NULL DEFAULT 0,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "is_free" BOOLEAN NOT NULL DEFAULT false,
    "chapter_id" TEXT NOT NULL,
    "draft_removed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lessons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_versions" (
    "id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "version_number" INTEGER NOT NULL,
    "creator_resource_kind" TEXT NOT NULL DEFAULT 'COURSE',
    "status" "CourseVersionStatus" NOT NULL DEFAULT 'DRAFT',
    "title" TEXT NOT NULL,
    "category_id" TEXT,
    "description" TEXT,
    "thumbnail" TEXT,
    "price" DECIMAL(10,2) NOT NULL DEFAULT 0,
    "level" "CourseLevel" NOT NULL DEFAULT 'BEGINNER',
    "source_fingerprint" TEXT NOT NULL,
    "definition_quality" TEXT NOT NULL DEFAULT 'NATIVE_V2',
    "outcomes" JSONB NOT NULL DEFAULT '[]',
    "target_learners" JSONB NOT NULL DEFAULT '[]',
    "prerequisites" JSONB NOT NULL DEFAULT '[]',
    "workload" TEXT,
    "workload_breakdown" JSONB NOT NULL DEFAULT '{}',
    "language" TEXT NOT NULL DEFAULT 'vi',
    "completion_summary" TEXT,
    "accessibility_summary" TEXT,
    "completion_policy" JSONB NOT NULL DEFAULT '{}',
    "creator_content" JSONB,
    "creator_content_document" JSONB,
    "creator_composition" JSONB,
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "course_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "section_versions" (
    "id" TEXT NOT NULL,
    "course_version_id" TEXT NOT NULL,
    "stable_section_key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "section_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson_versions" (
    "id" TEXT NOT NULL,
    "section_version_id" TEXT NOT NULL,
    "stable_lesson_key" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "order" INTEGER NOT NULL DEFAULT 0,
    "type" "LessonType" NOT NULL DEFAULT 'VIDEO',
    "video_source" "LessonSourceType",
    "media_asset_id" TEXT,
    "video_url" TEXT,
    "content" TEXT,
    "duration" INTEGER NOT NULL DEFAULT 0,
    "is_required" BOOLEAN NOT NULL DEFAULT true,
    "is_free" BOOLEAN NOT NULL DEFAULT false,
    "completion_rule" JSONB NOT NULL DEFAULT '{"type":"WATCH_THRESHOLD","thresholdPercent":80}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lesson_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson_transcripts" (
    "id" TEXT NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "source_type" TEXT NOT NULL,
    "content_kind" TEXT NOT NULL DEFAULT 'VERBATIM_TRANSCRIPT',
    "provider" TEXT,
    "model" TEXT,
    "media_asset_id" TEXT,
    "parent_transcript_id" TEXT,
    "language" TEXT NOT NULL DEFAULT 'vi',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "full_text" TEXT,
    "review_status" TEXT NOT NULL DEFAULT 'PENDING',
    "reviewed_by" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "lesson_version_id" TEXT,
    "segments" JSONB,
    "duration_sec" INTEGER,
    "duration_exact_sec" DOUBLE PRECISION,
    "file_size_mb" INTEGER,
    "confidence" DOUBLE PRECISION,
    "content_hash" TEXT,
    "video_hash" TEXT,
    "job_id" TEXT,
    "error_code" TEXT,
    "error_message" TEXT,
    "generated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lesson_transcripts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "transcript_quota_usage" (
    "job_id" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "quota_date" TEXT NOT NULL,
    "seconds" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "transcript_quota_usage_pkey" PRIMARY KEY ("job_id")
);

-- CreateTable
CREATE TABLE "transcript_jobs" (
    "id" TEXT NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "source_type" TEXT NOT NULL,
    "source_url" TEXT,
    "video_hash" TEXT,
    "provider" TEXT,
    "model" TEXT,
    "actor_id" TEXT,
    "media_asset_id" TEXT,
    "language" TEXT NOT NULL DEFAULT 'auto',
    "phase" TEXT NOT NULL DEFAULT 'QUEUED',
    "lease_token" TEXT,
    "dispatched_at" TIMESTAMP(3),
    "quota_date" TEXT,
    "reserved_seconds" INTEGER NOT NULL DEFAULT 0,
    "transcript_id" TEXT,
    "cleanup_file" TEXT,
    "status" TEXT NOT NULL DEFAULT 'QUEUED',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "last_error" TEXT,
    "locked_at" TIMESTAMP(3),
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "transcript_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enrollment_signals" (
    "id" TEXT NOT NULL,
    "order_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "course_version_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enrollment_signals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "certificate_templates" (
    "id" TEXT NOT NULL,
    "instructor_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "preview_url" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "certificate_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_certificate_templates" (
    "id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "template_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "course_certificate_templates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reviews" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "is_flagged" BOOLEAN NOT NULL DEFAULT false,
    "moderation_status" TEXT NOT NULL DEFAULT 'VISIBLE',
    "moderation_version" INTEGER NOT NULL DEFAULT 1,
    "moderation_reason" TEXT,
    "hidden_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "review_moderation_actions" (
    "id" TEXT NOT NULL,
    "review_id" TEXT NOT NULL,
    "command_id" TEXT,
    "action" TEXT NOT NULL,
    "from_status" TEXT NOT NULL,
    "to_status" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "actor_role" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "policy_version" TEXT NOT NULL DEFAULT 'platform-governance.v1',
    "evidence_hash" TEXT,
    "trace_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "review_moderation_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "failed_events" (
    "id" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "original_key" TEXT,
    "payload" JSONB NOT NULL,
    "error_message" TEXT NOT NULL,
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "status" "FailedEventStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retried_at" TIMESTAMP(3),

    CONSTRAINT "failed_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_outbox" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "recipient_role" TEXT NOT NULL DEFAULT 'ADMIN',
    "recipient_user_id" TEXT,
    "type" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "source_service" TEXT NOT NULL,
    "source_resource_type" TEXT NOT NULL,
    "source_resource_id" TEXT NOT NULL,
    "trace_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_error" TEXT,
    "delivered_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "notification_outbox_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "instructor_profiles" (
    "id" TEXT NOT NULL,
    "instructor_id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "headline" TEXT,
    "bio" TEXT,
    "avatar" TEXT,
    "social_links" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "instructor_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_review_submissions" (
    "id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "course_version_id" TEXT NOT NULL,
    "submitted_by" TEXT NOT NULL,
    "editor_ids" JSONB NOT NULL DEFAULT '[]',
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

-- CreateTable
CREATE TABLE "creator_workflow_commands" (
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

-- CreateTable
CREATE TABLE "course_metadata_proposals" (
    "id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "base_draft_revision" INTEGER NOT NULL,
    "source_hash" TEXT NOT NULL,
    "source_context" TEXT NOT NULL,
    "targets" JSONB NOT NULL,
    "base_values" JSONB NOT NULL,
    "patch" JSONB NOT NULL,
    "mode" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "prompt_version" TEXT NOT NULL,
    "schema_version" TEXT NOT NULL,
    "usage" JSONB NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'PROPOSED',
    "selected_targets" JSONB,
    "applied_draft_revision" INTEGER,
    "applied_at" TIMESTAMP(3),
    "rejected_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "course_metadata_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_item_resource_proposals" (
    "id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "course_version_id" TEXT NOT NULL,
    "creator_id" TEXT NOT NULL,
    "source_kind" TEXT NOT NULL,
    "source_key" TEXT NOT NULL,
    "section_version_id" TEXT,
    "lesson_version_id" TEXT,
    "resource_key" TEXT,
    "target_item_id" TEXT NOT NULL,
    "coverage" TEXT NOT NULL,
    "context" TEXT NOT NULL,
    "outcome_ids" JSONB NOT NULL DEFAULT '[]',
    "additional_value" TEXT,
    "rights_basis" TEXT,
    "editor_ids" JSONB NOT NULL DEFAULT '[]',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'PROPOSED',
    "review_reason" TEXT,
    "reviewed_by" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_item_resource_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roadmap_catalog_state" (
    "id" TEXT NOT NULL DEFAULT 'canonical',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "draft_dataset" JSONB NOT NULL,
    "published_dataset" JSONB,
    "reviewed_by" TEXT,
    "review_note" TEXT,
    "reviewed_hash" TEXT,
    "edited_by" JSONB NOT NULL DEFAULT '[]',
    "published_by" TEXT,
    "published_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "roadmap_catalog_state_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "categories_name_key" ON "categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX "categories_slug_key" ON "categories"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "courses_slug_key" ON "courses"("slug");

-- CreateIndex
CREATE INDEX "courses_instructor_id_idx" ON "courses"("instructor_id");

-- CreateIndex
CREATE INDEX "courses_instructor_id_creator_resource_kind_status_idx" ON "courses"("instructor_id", "creator_resource_kind", "status");

-- CreateIndex
CREATE INDEX "courses_status_idx" ON "courses"("status");

-- CreateIndex
CREATE INDEX "courses_category_id_idx" ON "courses"("category_id");

-- CreateIndex
CREATE INDEX "courses_average_rating_enrollment_count_idx" ON "courses"("average_rating" DESC, "enrollment_count" DESC);

-- CreateIndex
CREATE INDEX "courses_price_idx" ON "courses"("price");

-- CreateIndex
CREATE INDEX "courses_created_at_idx" ON "courses"("created_at" DESC);

-- CreateIndex
CREATE INDEX "courses_status_category_id_idx" ON "courses"("status", "category_id");

-- CreateIndex
CREATE INDEX "courses_status_level_idx" ON "courses"("status", "level");

-- CreateIndex
CREATE INDEX "courses_status_created_at_idx" ON "courses"("status", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "creator_learning_paths_slug_key" ON "creator_learning_paths"("slug");

-- CreateIndex
CREATE INDEX "creator_learning_paths_creator_id_updated_at_idx" ON "creator_learning_paths"("creator_id", "updated_at" DESC);

-- CreateIndex
CREATE INDEX "creator_learning_paths_status_published_at_idx" ON "creator_learning_paths"("status", "published_at" DESC);

-- CreateIndex
CREATE INDEX "creator_learning_paths_moderation_status_published_at_idx" ON "creator_learning_paths"("moderation_status", "published_at" DESC);

-- CreateIndex
CREATE INDEX "creator_learning_path_publications_path_id_published_at_idx" ON "creator_learning_path_publications"("path_id", "published_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "creator_learning_path_publications_path_id_revision_key" ON "creator_learning_path_publications"("path_id", "revision");

-- CreateIndex
CREATE UNIQUE INDEX "creator_learning_path_publications_id_path_id_key" ON "creator_learning_path_publications"("id", "path_id");

-- CreateIndex
CREATE UNIQUE INDEX "creator_learning_path_moderation_actions_command_id_key" ON "creator_learning_path_moderation_actions"("command_id");

-- CreateIndex
CREATE INDEX "creator_learning_path_moderation_actions_path_id_created_at_idx" ON "creator_learning_path_moderation_actions"("path_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "creator_path_feedback_threads_status_updated_at_idx" ON "creator_path_feedback_threads"("status", "updated_at" DESC);

-- CreateIndex
CREATE INDEX "creator_path_feedback_threads_path_id_public_revision_creat_idx" ON "creator_path_feedback_threads"("path_id", "public_revision", "created_at" DESC);

-- CreateIndex
CREATE INDEX "creator_path_feedback_threads_creator_id_updated_at_idx" ON "creator_path_feedback_threads"("creator_id", "updated_at" DESC);

-- CreateIndex
CREATE INDEX "creator_path_feedback_messages_thread_id_created_at_id_idx" ON "creator_path_feedback_messages"("thread_id", "created_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "creator_path_feedback_messages_author_id_command_id_key" ON "creator_path_feedback_messages"("author_id", "command_id");

-- CreateIndex
CREATE INDEX "creator_learning_path_submissions_path_id_created_at_idx" ON "creator_learning_path_submissions"("path_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "creator_learning_path_submissions_status_created_at_id_idx" ON "creator_learning_path_submissions"("status", "created_at", "id");

-- CreateIndex
CREATE INDEX "creator_learning_path_commands_path_id_created_at_id_idx" ON "creator_learning_path_commands"("path_id", "created_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "creator_learning_path_commands_actor_id_command_id_key" ON "creator_learning_path_commands"("actor_id", "command_id");

-- CreateIndex
CREATE INDEX "creator_learning_path_audits_path_id_created_at_id_idx" ON "creator_learning_path_audits"("path_id", "created_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "course_moderation_actions_command_id_key" ON "course_moderation_actions"("command_id");

-- CreateIndex
CREATE INDEX "course_moderation_actions_course_id_created_at_idx" ON "course_moderation_actions"("course_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "course_moderation_actions_actor_id_idx" ON "course_moderation_actions"("actor_id");

-- CreateIndex
CREATE INDEX "chapters_course_id_idx" ON "chapters"("course_id");

-- CreateIndex
CREATE INDEX "lessons_chapter_id_idx" ON "lessons"("chapter_id");

-- CreateIndex
CREATE INDEX "lessons_media_asset_id_idx" ON "lessons"("media_asset_id");

-- CreateIndex
CREATE INDEX "course_versions_course_id_status_idx" ON "course_versions"("course_id", "status");

-- CreateIndex
CREATE INDEX "course_versions_creator_content_document_idx" ON "course_versions" USING GIN ("creator_content_document" jsonb_ops);

-- CreateIndex
CREATE UNIQUE INDEX "course_versions_course_id_version_number_key" ON "course_versions"("course_id", "version_number");

-- CreateIndex
CREATE UNIQUE INDEX "course_versions_course_id_source_fingerprint_key" ON "course_versions"("course_id", "source_fingerprint");

-- CreateIndex
CREATE INDEX "section_versions_course_version_id_idx" ON "section_versions"("course_version_id");

-- CreateIndex
CREATE INDEX "lesson_versions_section_version_id_idx" ON "lesson_versions"("section_version_id");

-- CreateIndex
CREATE INDEX "lesson_transcripts_lesson_id_idx" ON "lesson_transcripts"("lesson_id");

-- CreateIndex
CREATE INDEX "lesson_transcripts_status_idx" ON "lesson_transcripts"("status");

-- CreateIndex
CREATE INDEX "lesson_transcripts_source_type_status_idx" ON "lesson_transcripts"("source_type", "status");

-- CreateIndex
CREATE INDEX "lesson_transcripts_lesson_version_id_idx" ON "lesson_transcripts"("lesson_version_id");

-- CreateIndex
CREATE INDEX "lesson_transcripts_review_status_idx" ON "lesson_transcripts"("review_status");

-- CreateIndex
CREATE INDEX "lesson_transcripts_video_hash_idx" ON "lesson_transcripts"("video_hash");

-- CreateIndex
CREATE INDEX "transcript_quota_usage_provider_quota_date_idx" ON "transcript_quota_usage"("provider", "quota_date");

-- CreateIndex
CREATE INDEX "transcript_quota_usage_actor_id_quota_date_idx" ON "transcript_quota_usage"("actor_id", "quota_date");

-- CreateIndex
CREATE INDEX "transcript_jobs_status_created_at_idx" ON "transcript_jobs"("status", "created_at");

-- CreateIndex
CREATE INDEX "transcript_jobs_lesson_id_idx" ON "transcript_jobs"("lesson_id");

-- CreateIndex
CREATE INDEX "transcript_jobs_video_hash_idx" ON "transcript_jobs"("video_hash");

-- CreateIndex
CREATE INDEX "transcript_jobs_actor_id_quota_date_idx" ON "transcript_jobs"("actor_id", "quota_date");

-- CreateIndex
CREATE INDEX "enrollment_signals_course_id_idx" ON "enrollment_signals"("course_id");

-- CreateIndex
CREATE INDEX "enrollment_signals_user_id_idx" ON "enrollment_signals"("user_id");

-- CreateIndex
CREATE INDEX "enrollment_signals_user_id_course_id_course_version_id_idx" ON "enrollment_signals"("user_id", "course_id", "course_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "enrollment_signals_order_id_course_id_key" ON "enrollment_signals"("order_id", "course_id");

-- CreateIndex
CREATE INDEX "certificate_templates_instructor_id_idx" ON "certificate_templates"("instructor_id");

-- CreateIndex
CREATE INDEX "course_certificate_templates_template_id_idx" ON "course_certificate_templates"("template_id");

-- CreateIndex
CREATE UNIQUE INDEX "course_certificate_templates_course_id_template_id_key" ON "course_certificate_templates"("course_id", "template_id");

-- CreateIndex
CREATE INDEX "reviews_course_id_idx" ON "reviews"("course_id");

-- CreateIndex
CREATE INDEX "reviews_is_flagged_idx" ON "reviews"("is_flagged");

-- CreateIndex
CREATE UNIQUE INDEX "reviews_user_id_course_id_key" ON "reviews"("user_id", "course_id");

-- CreateIndex
CREATE UNIQUE INDEX "review_moderation_actions_command_id_key" ON "review_moderation_actions"("command_id");

-- CreateIndex
CREATE INDEX "review_moderation_actions_review_id_created_at_idx" ON "review_moderation_actions"("review_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "review_moderation_actions_action_created_at_idx" ON "review_moderation_actions"("action", "created_at" DESC);

-- CreateIndex
CREATE INDEX "failed_events_status_idx" ON "failed_events"("status");

-- CreateIndex
CREATE INDEX "failed_events_topic_idx" ON "failed_events"("topic");

-- CreateIndex
CREATE UNIQUE INDEX "notification_outbox_event_id_key" ON "notification_outbox"("event_id");

-- CreateIndex
CREATE INDEX "notification_outbox_status_next_attempt_at_idx" ON "notification_outbox"("status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "notification_outbox_source_service_source_resource_type_sou_idx" ON "notification_outbox"("source_service", "source_resource_type", "source_resource_id");

-- CreateIndex
CREATE UNIQUE INDEX "instructor_profiles_instructor_id_key" ON "instructor_profiles"("instructor_id");

-- CreateIndex
CREATE UNIQUE INDEX "instructor_profiles_slug_key" ON "instructor_profiles"("slug");

-- CreateIndex
CREATE INDEX "instructor_profiles_slug_idx" ON "instructor_profiles"("slug");

-- CreateIndex
CREATE INDEX "course_review_submissions_course_id_created_at_idx" ON "course_review_submissions"("course_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "course_review_submissions_status_created_at_id_idx" ON "course_review_submissions"("status", "created_at", "id");

-- CreateIndex
CREATE INDEX "creator_workflow_commands_course_id_created_at_id_idx" ON "creator_workflow_commands"("course_id", "created_at", "id");

-- CreateIndex
CREATE INDEX "creator_workflow_commands_subject_type_subject_id_created_a_idx" ON "creator_workflow_commands"("subject_type", "subject_id", "created_at", "id");

-- CreateIndex
CREATE UNIQUE INDEX "creator_workflow_commands_actor_id_command_id_key" ON "creator_workflow_commands"("actor_id", "command_id");

-- CreateIndex
CREATE INDEX "course_metadata_proposals_course_id_created_at_idx" ON "course_metadata_proposals"("course_id", "created_at");

-- CreateIndex
CREATE INDEX "course_metadata_proposals_actor_id_status_created_at_idx" ON "course_metadata_proposals"("actor_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "course_metadata_proposals_actor_id_mode_created_at_idx" ON "course_metadata_proposals"("actor_id", "mode", "created_at");

-- CreateIndex
CREATE INDEX "creator_item_resource_proposals_creator_id_course_version_i_idx" ON "creator_item_resource_proposals"("creator_id", "course_version_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "creator_item_resource_proposals_target_item_id_source_key_key" ON "creator_item_resource_proposals"("target_item_id", "source_key");

-- AddForeignKey
ALTER TABLE "courses" ADD CONSTRAINT "courses_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_learning_path_publications" ADD CONSTRAINT "creator_learning_path_publications_path_id_fkey" FOREIGN KEY ("path_id") REFERENCES "creator_learning_paths"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_learning_path_moderation_actions" ADD CONSTRAINT "creator_learning_path_moderation_actions_path_id_fkey" FOREIGN KEY ("path_id") REFERENCES "creator_learning_paths"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_path_feedback_threads" ADD CONSTRAINT "creator_path_feedback_threads_path_id_fkey" FOREIGN KEY ("path_id") REFERENCES "creator_learning_paths"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_path_feedback_threads" ADD CONSTRAINT "creator_path_feedback_threads_publication_id_path_id_fkey" FOREIGN KEY ("publication_id", "path_id") REFERENCES "creator_learning_path_publications"("id", "path_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_path_feedback_messages" ADD CONSTRAINT "creator_path_feedback_messages_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "creator_path_feedback_threads"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_learning_path_submissions" ADD CONSTRAINT "creator_learning_path_submissions_path_id_fkey" FOREIGN KEY ("path_id") REFERENCES "creator_learning_paths"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_learning_path_commands" ADD CONSTRAINT "creator_learning_path_commands_path_id_fkey" FOREIGN KEY ("path_id") REFERENCES "creator_learning_paths"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_learning_path_audits" ADD CONSTRAINT "creator_learning_path_audits_path_id_fkey" FOREIGN KEY ("path_id") REFERENCES "creator_learning_paths"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_moderation_actions" ADD CONSTRAINT "course_moderation_actions_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chapters" ADD CONSTRAINT "chapters_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lessons" ADD CONSTRAINT "lessons_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "chapters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_versions" ADD CONSTRAINT "course_versions_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "section_versions" ADD CONSTRAINT "section_versions_course_version_id_fkey" FOREIGN KEY ("course_version_id") REFERENCES "course_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_versions" ADD CONSTRAINT "lesson_versions_section_version_id_fkey" FOREIGN KEY ("section_version_id") REFERENCES "section_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_transcripts" ADD CONSTRAINT "lesson_transcripts_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "transcript_jobs" ADD CONSTRAINT "transcript_jobs_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollment_signals" ADD CONSTRAINT "enrollment_signals_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_certificate_templates" ADD CONSTRAINT "course_certificate_templates_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_certificate_templates" ADD CONSTRAINT "course_certificate_templates_template_id_fkey" FOREIGN KEY ("template_id") REFERENCES "certificate_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "review_moderation_actions" ADD CONSTRAINT "review_moderation_actions_review_id_fkey" FOREIGN KEY ("review_id") REFERENCES "reviews"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_review_submissions" ADD CONSTRAINT "course_review_submissions_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_review_submissions" ADD CONSTRAINT "course_review_submissions_course_version_id_fkey" FOREIGN KEY ("course_version_id") REFERENCES "course_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_workflow_commands" ADD CONSTRAINT "creator_workflow_commands_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_metadata_proposals" ADD CONSTRAINT "course_metadata_proposals_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_item_resource_proposals" ADD CONSTRAINT "creator_item_resource_proposals_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_item_resource_proposals" ADD CONSTRAINT "creator_item_resource_proposals_course_version_id_fkey" FOREIGN KEY ("course_version_id") REFERENCES "course_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_item_resource_proposals" ADD CONSTRAINT "creator_item_resource_proposals_section_version_id_fkey" FOREIGN KEY ("section_version_id") REFERENCES "section_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_item_resource_proposals" ADD CONSTRAINT "creator_item_resource_proposals_lesson_version_id_fkey" FOREIGN KEY ("lesson_version_id") REFERENCES "lesson_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Native SQL invariants (Phase 2 clean baseline)
CREATE UNIQUE INDEX "course_review_submissions_active_course_idx"
  ON "course_review_submissions"("course_id")
  WHERE "status" IN ('SUBMITTED', 'APPROVED');

CREATE UNIQUE INDEX "transcript_jobs_one_active_lesson"
  ON "transcript_jobs"("lesson_id")
  WHERE "status" IN ('QUEUED', 'PROCESSING');

ALTER TABLE "creator_item_resource_proposals"
  ADD CONSTRAINT "creator_item_resource_proposals_source_check"
  CHECK (
    ("source_kind" = 'COURSE' AND "section_version_id" IS NULL AND "lesson_version_id" IS NULL AND "resource_key" IS NULL) OR
    ("source_kind" = 'SECTION' AND "section_version_id" IS NOT NULL AND "lesson_version_id" IS NULL AND "resource_key" IS NULL) OR
    ("source_kind" = 'LESSON' AND "section_version_id" IS NULL AND "lesson_version_id" IS NOT NULL AND "resource_key" IS NULL) OR
    ("source_kind" = 'RESOURCE' AND "section_version_id" IS NULL AND "lesson_version_id" IS NULL AND "resource_key" IS NOT NULL)
  ),
  ADD CONSTRAINT "creator_item_resource_proposals_coverage_check"
  CHECK ("coverage" IN ('FULL', 'PARTIAL', 'CONTEXT', 'COMPREHENSIVE')),
  ADD CONSTRAINT "creator_item_resource_proposals_status_check"
  CHECK ("status" IN ('PROPOSED', 'APPROVED', 'CHANGES_REQUESTED', 'REJECTED', 'WITHDRAWN')),
  ADD CONSTRAINT "creator_item_resource_proposals_revision_check"
  CHECK ("revision" > 0),
  ADD CONSTRAINT "creator_item_resource_proposals_context_check"
  CHECK (length(btrim("context")) > 0);

ALTER TABLE "course_metadata_proposals"
  ADD CONSTRAINT "course_metadata_proposals_status_check"
  CHECK ("status" IN ('GENERATING', 'FAILED', 'PROPOSED', 'APPLIED', 'REJECTED'));

ALTER TABLE "transcript_quota_usage"
  ADD CONSTRAINT "transcript_quota_usage_seconds_check"
  CHECK ("seconds" > 0);
