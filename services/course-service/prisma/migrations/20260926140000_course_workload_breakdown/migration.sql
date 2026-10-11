ALTER TABLE "course_versions"
ADD COLUMN "workload_breakdown" JSONB NOT NULL DEFAULT '{}'::jsonb;
