-- Catalog selections are distinct from legacy course-based pathVersionId pins.
ALTER TABLE "goal_plans" ADD COLUMN "catalog_selection" JSONB;
