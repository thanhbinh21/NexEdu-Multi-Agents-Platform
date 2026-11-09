ALTER TABLE "courses"
  ADD COLUMN "creator_resource_kind" TEXT NOT NULL DEFAULT 'COURSE';

ALTER TABLE "course_versions"
  ADD COLUMN "creator_resource_kind" TEXT NOT NULL DEFAULT 'COURSE',
  ADD COLUMN "creator_composition" JSONB;

CREATE INDEX "courses_instructor_id_creator_resource_kind_status_idx"
  ON "courses"("instructor_id", "creator_resource_kind", "status");
