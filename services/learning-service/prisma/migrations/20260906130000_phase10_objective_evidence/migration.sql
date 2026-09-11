-- Phase 10: objective knowledge checks and immutable evidence lineage.
-- Additive migration. Existing course-completion assessments keep their behavior.
ALTER TABLE "assessment_versions" ADD COLUMN "purpose" TEXT NOT NULL DEFAULT 'COURSE_COMPLETION';
ALTER TABLE "assessment_versions" ADD COLUMN "content_unit_key" TEXT;
ALTER TABLE "assessment_versions" ADD COLUMN "concept_keys" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "assessment_versions" ADD COLUMN "skill_keys" JSONB NOT NULL DEFAULT '[]';
ALTER TABLE "assessment_versions" ADD COLUMN "definition_version" TEXT NOT NULL DEFAULT 'v1';
ALTER TABLE "assessment_versions" ADD COLUMN "source_references" JSONB NOT NULL DEFAULT '[]';
CREATE INDEX "assessment_versions_purpose_content_unit_key_status_idx" ON "assessment_versions"("purpose", "content_unit_key", "status");

CREATE TABLE "objective_assessment_evidence" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "attempt_id" TEXT NOT NULL,
  "assessment_version_id" TEXT NOT NULL,
  "grading_decision_id" TEXT NOT NULL,
  "purpose" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "concept_keys" JSONB NOT NULL DEFAULT '[]',
  "skill_keys" JSONB NOT NULL DEFAULT '[]',
  "definition_version" TEXT NOT NULL,
  "score_earned" INTEGER NOT NULL,
  "total_points" INTEGER NOT NULL,
  "percentage" INTEGER NOT NULL,
  "is_passed" BOOLEAN NOT NULL,
  "provenance" JSONB NOT NULL DEFAULT '{}',
  "supersedes_evidence_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "objective_assessment_evidence_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "objective_assessment_evidence_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "assessment_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "objective_assessment_evidence_assessment_version_id_fkey" FOREIGN KEY ("assessment_version_id") REFERENCES "assessment_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "objective_assessment_evidence_grading_decision_id_fkey" FOREIGN KEY ("grading_decision_id") REFERENCES "grading_decisions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "objective_assessment_evidence_grading_decision_id_key" ON "objective_assessment_evidence"("grading_decision_id");
CREATE INDEX "objective_assessment_evidence_user_id_purpose_status_idx" ON "objective_assessment_evidence"("user_id", "purpose", "status");
CREATE INDEX "objective_assessment_evidence_attempt_id_created_at_idx" ON "objective_assessment_evidence"("attempt_id", "created_at");
CREATE INDEX "objective_assessment_evidence_supersedes_evidence_id_idx" ON "objective_assessment_evidence"("supersedes_evidence_id");
