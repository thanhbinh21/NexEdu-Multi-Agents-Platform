-- Additive session_version and study_state columns on ai_study_sessions for Multi-Concept Coach V2.
ALTER TABLE "ai_study_sessions" ADD COLUMN IF NOT EXISTS "session_version" INTEGER NOT NULL DEFAULT 1;
ALTER TABLE "ai_study_sessions" ADD COLUMN IF NOT EXISTS "study_state" JSONB;
