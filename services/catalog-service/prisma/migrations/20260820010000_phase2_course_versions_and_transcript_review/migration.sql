-- Phase 2 additive course-version and transcript-review foundation.
-- This migration intentionally preserves legacy Course/Chapter/Lesson rows.

CREATE TYPE "CourseVersionStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'RETIRED');
CREATE TYPE "LessonType" AS ENUM ('VIDEO', 'ARTICLE');

CREATE TABLE "course_versions" (
  "id" TEXT NOT NULL,
  "course_id" TEXT NOT NULL,
  "version_number" INTEGER NOT NULL,
  "status" "CourseVersionStatus" NOT NULL DEFAULT 'DRAFT',
  "title" TEXT NOT NULL,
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
  "language" TEXT NOT NULL DEFAULT 'vi',
  "completion_summary" TEXT,
  "accessibility_summary" TEXT,
  "completion_policy" JSONB NOT NULL DEFAULT '{}',
  "published_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "course_versions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "section_versions" (
  "id" TEXT NOT NULL,
  "course_version_id" TEXT NOT NULL,
  "stable_section_key" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "section_versions_pkey" PRIMARY KEY ("id")
);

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
  "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "lesson_versions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "course_versions_course_id_version_number_key" ON "course_versions"("course_id", "version_number");
CREATE UNIQUE INDEX "course_versions_course_id_source_fingerprint_key" ON "course_versions"("course_id", "source_fingerprint");
CREATE INDEX "course_versions_course_id_status_idx" ON "course_versions"("course_id", "status");
CREATE INDEX "section_versions_course_version_id_idx" ON "section_versions"("course_version_id");
CREATE INDEX "lesson_versions_section_version_id_idx" ON "lesson_versions"("section_version_id");

ALTER TABLE "course_versions" ADD CONSTRAINT "course_versions_course_id_fkey"
  FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "section_versions" ADD CONSTRAINT "section_versions_course_version_id_fkey"
  FOREIGN KEY ("course_version_id") REFERENCES "course_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lesson_versions" ADD CONSTRAINT "lesson_versions_section_version_id_fkey"
  FOREIGN KEY ("section_version_id") REFERENCES "section_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "lesson_transcripts"
  ADD COLUMN "review_status" TEXT NOT NULL DEFAULT 'PENDING',
  ADD COLUMN "reviewed_by" TEXT,
  ADD COLUMN "reviewed_at" TIMESTAMP(3),
  ADD COLUMN "lesson_version_id" TEXT;
CREATE INDEX "lesson_transcripts_lesson_version_id_idx" ON "lesson_transcripts"("lesson_version_id");
CREATE INDEX "lesson_transcripts_review_status_idx" ON "lesson_transcripts"("review_status");

ALTER TABLE "lessons" ADD COLUMN "media_asset_id" TEXT;
CREATE INDEX "lessons_media_asset_id_idx" ON "lessons"("media_asset_id");

ALTER TABLE "enrollment_signals" ADD COLUMN "course_version_id" TEXT;
CREATE INDEX "enrollment_signals_user_id_course_id_course_version_id_idx"
  ON "enrollment_signals"("user_id", "course_id", "course_version_id");

-- Existing READY verbatim artifacts remain non-deliverable until an instructor reviews them.
UPDATE "lesson_transcripts"
SET "review_status" = CASE WHEN "content_kind" = 'AI_CONTEXT' THEN 'NOT_REQUIRED' ELSE 'PENDING' END;
