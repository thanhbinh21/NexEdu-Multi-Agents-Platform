-- Additive only: historical versions remain null and dispatch to legacy policies.
ALTER TABLE "course_versions" ADD COLUMN "creator_content" JSONB;
ALTER TABLE "learning_units" ADD COLUMN "study_guide" JSONB;
