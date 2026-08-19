-- Additive Phase 2 learning evidence plus the bounded Phase 3 Q&A tables.
CREATE TYPE "AssessmentStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'RETIRED');
CREATE TYPE "AttemptStatus" AS ENUM ('CREATED', 'IN_PROGRESS', 'SUBMITTED', 'GRADED', 'EXPIRED');
CREATE TYPE "CompletionOutcome" AS ENUM ('COMPLETED', 'INELIGIBLE');
CREATE TYPE "CertificateStatus" AS ENUM ('ISSUED', 'REVOKED', 'SUPERSEDED');

ALTER TABLE "enrollments" ADD COLUMN "course_version_id" TEXT;
CREATE INDEX "enrollments_course_version_id_idx" ON "enrollments"("course_version_id");

CREATE TABLE "lesson_resume_states" (
  "id" TEXT NOT NULL,
  "enrollment_id" TEXT NOT NULL,
  "lesson_version_id" TEXT NOT NULL,
  "stable_lesson_key" TEXT NOT NULL,
  "position_sec" INTEGER NOT NULL DEFAULT 0,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "lesson_resume_states_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "lesson_completion_evidences" (
  "id" TEXT NOT NULL,
  "enrollment_id" TEXT NOT NULL,
  "lesson_version_id" TEXT NOT NULL,
  "stable_lesson_key" TEXT NOT NULL,
  "rule_type" TEXT NOT NULL,
  "evidence_snapshot" JSONB NOT NULL,
  "evidence_hash" TEXT NOT NULL,
  "completed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "lesson_completion_evidences_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "assessments" (
  "id" TEXT NOT NULL,
  "course_id" TEXT NOT NULL,
  "scope" TEXT NOT NULL DEFAULT 'FINAL_COURSE',
  "lesson_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "assessments_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "assessment_versions" (
  "id" TEXT NOT NULL,
  "assessment_id" TEXT NOT NULL,
  "version_number" INTEGER NOT NULL,
  "status" "AssessmentStatus" NOT NULL DEFAULT 'DRAFT',
  "title" TEXT NOT NULL,
  "description" TEXT,
  "pass_score" INTEGER NOT NULL DEFAULT 80,
  "attempt_limit" INTEGER NOT NULL DEFAULT 3,
  "retry_delay_sec" INTEGER NOT NULL DEFAULT 0,
  "time_limit_sec" INTEGER,
  "feedback_policy" TEXT NOT NULL DEFAULT 'ON_SUBMIT',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "assessment_versions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "assessment_item_versions" (
  "id" TEXT NOT NULL,
  "assessment_version_id" TEXT NOT NULL,
  "item_key" TEXT NOT NULL,
  "order" INTEGER NOT NULL DEFAULT 0,
  "prompt" TEXT NOT NULL,
  "choices" JSONB NOT NULL,
  "correct_key" TEXT NOT NULL,
  "rationale" TEXT,
  "points" INTEGER NOT NULL DEFAULT 10,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "assessment_item_versions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "assessment_attempts" (
  "id" TEXT NOT NULL,
  "enrollment_id" TEXT NOT NULL,
  "assessment_version_id" TEXT NOT NULL,
  "attempt_number" INTEGER NOT NULL,
  "status" "AttemptStatus" NOT NULL DEFAULT 'CREATED',
  "score_earned" INTEGER,
  "total_points" INTEGER,
  "percentage" INTEGER,
  "is_passed" BOOLEAN,
  "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "submitted_at" TIMESTAMP(3),
  "expires_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "assessment_attempts_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "attempt_answers" (
  "id" TEXT NOT NULL,
  "attempt_id" TEXT NOT NULL,
  "item_key" TEXT NOT NULL,
  "selected_key" TEXT NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "saved_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "attempt_answers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "grading_decisions" (
  "id" TEXT NOT NULL,
  "attempt_id" TEXT NOT NULL,
  "total_points" INTEGER NOT NULL,
  "score_earned" INTEGER NOT NULL,
  "percentage" INTEGER NOT NULL,
  "is_passed" BOOLEAN NOT NULL,
  "graded_by" TEXT NOT NULL DEFAULT 'SYSTEM_DETERMINISTIC',
  "supersedes_decision_id" TEXT,
  "item_results" JSONB NOT NULL,
  "graded_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "grading_decisions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "completion_decisions" (
  "id" TEXT NOT NULL,
  "enrollment_id" TEXT NOT NULL,
  "course_id" TEXT NOT NULL,
  "course_version_id" TEXT NOT NULL,
  "outcome" "CompletionOutcome" NOT NULL,
  "decision_fingerprint" TEXT NOT NULL,
  "policy_snapshot" JSONB NOT NULL,
  "evidence_summary" JSONB NOT NULL,
  "missing_requirements" JSONB NOT NULL DEFAULT '[]',
  "evaluated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "completion_decisions_pkey" PRIMARY KEY ("id")
);

ALTER TABLE "certificates"
  ADD COLUMN "course_version_id" TEXT,
  ADD COLUMN "completion_decision_id" TEXT,
  ADD COLUMN "status" "CertificateStatus" NOT NULL DEFAULT 'ISSUED',
  ADD COLUMN "recipient_name" TEXT,
  ADD COLUMN "course_title" TEXT,
  ADD COLUMN "revoked_at" TIMESTAMP(3),
  ADD COLUMN "revoke_reason" TEXT;

-- Preserve historical certificates without inventing native watch/answer evidence.
INSERT INTO "completion_decisions" (
  "id", "enrollment_id", "course_id", "course_version_id", "outcome",
  "decision_fingerprint", "policy_snapshot", "evidence_summary", "missing_requirements", "evaluated_at"
)
SELECT
  'legacy-' || c."id", c."enrollment_id", c."course_id", 'legacy-unpinned:' || c."course_id",
  'COMPLETED'::"CompletionOutcome", 'legacy-certificate:' || c."id",
  '{"schemaVersion":1,"evaluatorVersion":"legacy","evidenceQuality":"LEGACY_PARTIAL"}'::jsonb,
  '{"evidenceQuality":"LEGACY_PARTIAL"}'::jsonb, '[]'::jsonb, c."completed_at"
FROM "certificates" c;

UPDATE "certificates"
SET "course_version_id" = 'legacy-unpinned:' || "course_id",
    "completion_decision_id" = 'legacy-' || "id";

ALTER TABLE "certificates" ALTER COLUMN "course_version_id" SET NOT NULL;
ALTER TABLE "certificates" ALTER COLUMN "completion_decision_id" SET NOT NULL;
DROP INDEX IF EXISTS "certificates_user_id_course_id_key";

CREATE TABLE "questions" (
  "id" TEXT NOT NULL,
  "course_id" TEXT NOT NULL,
  "course_version_id" TEXT,
  "lesson_id" TEXT,
  "enrollment_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "content" TEXT NOT NULL,
  "is_answered" BOOLEAN NOT NULL DEFAULT false,
  "is_hidden" BOOLEAN NOT NULL DEFAULT false,
  "hidden_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "questions_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "answers" (
  "id" TEXT NOT NULL,
  "question_id" TEXT NOT NULL,
  "enrollment_id" TEXT,
  "user_id" TEXT NOT NULL,
  "user_role" TEXT NOT NULL DEFAULT 'STUDENT',
  "content" TEXT NOT NULL,
  "is_instructor" BOOLEAN NOT NULL DEFAULT false,
  "is_hidden" BOOLEAN NOT NULL DEFAULT false,
  "hidden_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "answers_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "support_action_audits" (
  "id" TEXT NOT NULL,
  "actor_id" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "resource_type" TEXT NOT NULL,
  "resource_id" TEXT,
  "reason" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "request" JSONB NOT NULL,
  "result" JSONB NOT NULL,
  "trace_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "support_action_audits_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "lesson_resume_states_enrollment_id_lesson_version_id_key" ON "lesson_resume_states"("enrollment_id", "lesson_version_id");
CREATE INDEX "lesson_resume_states_enrollment_id_idx" ON "lesson_resume_states"("enrollment_id");
CREATE UNIQUE INDEX "lesson_completion_evidences_enrollment_id_lesson_version_id_key" ON "lesson_completion_evidences"("enrollment_id", "lesson_version_id");
CREATE INDEX "lesson_completion_evidences_enrollment_id_idx" ON "lesson_completion_evidences"("enrollment_id");
CREATE INDEX "assessments_course_id_idx" ON "assessments"("course_id");
CREATE INDEX "assessments_lesson_id_idx" ON "assessments"("lesson_id");
CREATE UNIQUE INDEX "assessment_versions_assessment_id_version_number_key" ON "assessment_versions"("assessment_id", "version_number");
CREATE INDEX "assessment_versions_assessment_id_status_idx" ON "assessment_versions"("assessment_id", "status");
CREATE UNIQUE INDEX "assessment_item_versions_assessment_version_id_item_key_key" ON "assessment_item_versions"("assessment_version_id", "item_key");
CREATE INDEX "assessment_item_versions_assessment_version_id_idx" ON "assessment_item_versions"("assessment_version_id");
CREATE UNIQUE INDEX "assessment_attempts_enrollment_id_assessment_version_id_attempt_number_key" ON "assessment_attempts"("enrollment_id", "assessment_version_id", "attempt_number");
CREATE INDEX "assessment_attempts_enrollment_id_idx" ON "assessment_attempts"("enrollment_id");
CREATE INDEX "assessment_attempts_assessment_version_id_idx" ON "assessment_attempts"("assessment_version_id");
CREATE UNIQUE INDEX "attempt_answers_attempt_id_item_key_key" ON "attempt_answers"("attempt_id", "item_key");
CREATE INDEX "attempt_answers_attempt_id_idx" ON "attempt_answers"("attempt_id");
CREATE INDEX "grading_decisions_attempt_id_idx" ON "grading_decisions"("attempt_id");
CREATE UNIQUE INDEX "completion_decisions_decision_fingerprint_key" ON "completion_decisions"("decision_fingerprint");
CREATE INDEX "completion_decisions_enrollment_id_idx" ON "completion_decisions"("enrollment_id");
CREATE INDEX "completion_decisions_course_id_idx" ON "completion_decisions"("course_id");
CREATE UNIQUE INDEX "certificates_completion_decision_id_key" ON "certificates"("completion_decision_id");
CREATE INDEX "certificates_certificate_number_idx" ON "certificates"("certificate_number");
CREATE INDEX "questions_course_id_idx" ON "questions"("course_id");
CREATE INDEX "questions_lesson_id_idx" ON "questions"("lesson_id");
CREATE INDEX "questions_user_id_idx" ON "questions"("user_id");
CREATE INDEX "answers_question_id_idx" ON "answers"("question_id");
CREATE INDEX "answers_user_id_idx" ON "answers"("user_id");
CREATE UNIQUE INDEX "support_action_audits_idempotency_key_key" ON "support_action_audits"("idempotency_key");
CREATE INDEX "support_action_audits_actor_id_idx" ON "support_action_audits"("actor_id");
CREATE INDEX "support_action_audits_action_idx" ON "support_action_audits"("action");
CREATE INDEX "support_action_audits_created_at_idx" ON "support_action_audits"("created_at" DESC);

ALTER TABLE "lesson_resume_states" ADD CONSTRAINT "lesson_resume_states_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "lesson_completion_evidences" ADD CONSTRAINT "lesson_completion_evidences_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "assessment_versions" ADD CONSTRAINT "assessment_versions_assessment_id_fkey" FOREIGN KEY ("assessment_id") REFERENCES "assessments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "assessment_item_versions" ADD CONSTRAINT "assessment_item_versions_assessment_version_id_fkey" FOREIGN KEY ("assessment_version_id") REFERENCES "assessment_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "assessment_attempts" ADD CONSTRAINT "assessment_attempts_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "assessment_attempts" ADD CONSTRAINT "assessment_attempts_assessment_version_id_fkey" FOREIGN KEY ("assessment_version_id") REFERENCES "assessment_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "attempt_answers" ADD CONSTRAINT "attempt_answers_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "assessment_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "grading_decisions" ADD CONSTRAINT "grading_decisions_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "assessment_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "completion_decisions" ADD CONSTRAINT "completion_decisions_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_completion_decision_id_fkey" FOREIGN KEY ("completion_decision_id") REFERENCES "completion_decisions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "questions" ADD CONSTRAINT "questions_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "answers" ADD CONSTRAINT "answers_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "answers" ADD CONSTRAINT "answers_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE SET NULL ON UPDATE CASCADE;
