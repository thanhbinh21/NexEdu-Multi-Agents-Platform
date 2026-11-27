-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "FailedEventStatus" AS ENUM ('PENDING', 'CLAIMED', 'FAILED_AGAIN', 'REPLAYED', 'RETRIED', 'RESOLVED', 'IGNORED');

-- CreateEnum
CREATE TYPE "OutboxStatus" AS ENUM ('PENDING', 'PROCESSING', 'PUBLISHED', 'FAILED');

-- CreateEnum
CREATE TYPE "AssessmentStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'RETIRED');

-- CreateEnum
CREATE TYPE "AttemptStatus" AS ENUM ('CREATED', 'IN_PROGRESS', 'SUBMITTED', 'GRADED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "CompletionOutcome" AS ENUM ('COMPLETED', 'INELIGIBLE');

-- CreateEnum
CREATE TYPE "CertificateStatus" AS ENUM ('ISSUED', 'REVOKED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "CertificateType" AS ENUM ('COURSE', 'CREATOR_PATH');

-- CreateTable
CREATE TABLE "enrollments" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "course_version_id" TEXT,
    "order_id" TEXT,
    "enrolled_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMP(3),
    "revocation_reason" TEXT,

    CONSTRAINT "enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enrollment_entitlement_sources" (
    "id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "source_type" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,
    "source_line_id" TEXT NOT NULL,
    "course_version_id" TEXT,
    "granted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMP(3),
    "revocation_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "enrollment_entitlement_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_path_enrollment_manifests" (
    "id" TEXT NOT NULL,
    "request_key" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "path_id" TEXT NOT NULL,
    "path_revision" INTEGER NOT NULL,
    "path_fingerprint" TEXT NOT NULL,
    "source_order_id" TEXT,
    "manifest" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "creator_path_enrollment_manifests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_practice_self_checks" (
    "id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "lesson_version_id" TEXT NOT NULL,
    "practice_key" TEXT NOT NULL,
    "self_checked" BOOLEAN NOT NULL DEFAULT false,
    "solution_viewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_practice_self_checks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson_progress" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "lesson_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "enrollment_id" TEXT,
    "is_completed" BOOLEAN NOT NULL DEFAULT false,
    "last_watched" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lesson_progress_pkey" PRIMARY KEY ("id")
);

-- CreateTable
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

-- CreateTable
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

-- CreateTable
CREATE TABLE "assessments" (
    "id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "scope" TEXT NOT NULL DEFAULT 'FINAL_COURSE',
    "lesson_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assessments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assessment_versions" (
    "id" TEXT NOT NULL,
    "assessment_id" TEXT NOT NULL,
    "version_number" INTEGER NOT NULL,
    "status" "AssessmentStatus" NOT NULL DEFAULT 'DRAFT',
    "purpose" TEXT NOT NULL DEFAULT 'COURSE_COMPLETION',
    "content_unit_key" TEXT,
    "concept_keys" JSONB NOT NULL DEFAULT '[]',
    "skill_keys" JSONB NOT NULL DEFAULT '[]',
    "definition_version" TEXT NOT NULL DEFAULT 'v1',
    "source_references" JSONB NOT NULL DEFAULT '[]',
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

-- CreateTable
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

-- CreateTable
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

-- CreateTable
CREATE TABLE "attempt_answers" (
    "id" TEXT NOT NULL,
    "attempt_id" TEXT NOT NULL,
    "item_key" TEXT NOT NULL,
    "selected_key" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "saved_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "attempt_answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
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

-- CreateTable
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

    CONSTRAINT "objective_assessment_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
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

-- CreateTable
CREATE TABLE "certificates" (
    "id" TEXT NOT NULL,
    "certificate_number" TEXT NOT NULL,
    "certificate_type" "CertificateType" NOT NULL DEFAULT 'COURSE',
    "user_id" TEXT NOT NULL,
    "course_id" TEXT,
    "course_version_id" TEXT,
    "enrollment_id" TEXT,
    "completion_decision_id" TEXT,
    "creator_path_enrollment_manifest_id" TEXT,
    "creator_path_id" TEXT,
    "creator_path_revision" INTEGER,
    "creator_path_fingerprint" TEXT,
    "creator_path_slug" TEXT,
    "completion_evidence_hash" TEXT,
    "completion_evidence" JSONB,
    "template_id" TEXT,
    "status" "CertificateStatus" NOT NULL DEFAULT 'ISSUED',
    "recipient_name" TEXT,
    "course_title" TEXT,
    "revoked_at" TIMESTAMP(3),
    "revoke_reason" TEXT,
    "issued_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "certificates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "failed_events" (
    "id" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "consumer_id" TEXT NOT NULL DEFAULT 'unknown',
    "event_id" TEXT NOT NULL,
    "trace_id" TEXT,
    "original_key" TEXT,
    "payload" JSONB NOT NULL,
    "error_message" TEXT NOT NULL,
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "status" "FailedEventStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "retried_at" TIMESTAMP(3),
    "claimed_at" TIMESTAMP(3),
    "claimed_by" TEXT,
    "last_failure_reason" TEXT,
    "resolved_by" TEXT,
    "resolution_reason" TEXT,

    CONSTRAINT "failed_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "outbox_events" (
    "id" TEXT NOT NULL,
    "topic" TEXT NOT NULL,
    "event_key" TEXT,
    "dedupe_key" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "trace_id" TEXT,
    "traceparent" TEXT,
    "causation_id" TEXT,
    "status" "OutboxStatus" NOT NULL DEFAULT 'PENDING',
    "retry_count" INTEGER NOT NULL DEFAULT 0,
    "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_error" TEXT,
    "published_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "outbox_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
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

-- CreateTable
CREATE TABLE "assessment_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "lesson_id" TEXT,
    "quiz_type" TEXT NOT NULL DEFAULT 'LESSON',
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "questions_client" JSONB NOT NULL,
    "correct_data" JSONB NOT NULL,
    "context_snapshot" JSONB,
    "quality_report" JSONB,
    "score" INTEGER,
    "total_questions" INTEGER NOT NULL,
    "correct_answers" INTEGER,
    "submitted_at" TIMESTAMP(3),
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "assessment_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "questions" (
    "id" TEXT NOT NULL,
    "course_id" TEXT,
    "course_version_id" TEXT,
    "lesson_id" TEXT,
    "enrollment_id" TEXT,
    "user_id" TEXT NOT NULL,
    "client_request_id" TEXT,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "kind" TEXT NOT NULL DEFAULT 'QUESTION',
    "visibility" TEXT NOT NULL DEFAULT 'COURSE',
    "topic_key" TEXT,
    "tags" JSONB NOT NULL DEFAULT '[]',
    "context_type" TEXT,
    "context_id" TEXT,
    "is_answered" BOOLEAN NOT NULL DEFAULT false,
    "is_hidden" BOOLEAN NOT NULL DEFAULT false,
    "hidden_reason" TEXT,
    "deleted_at" TIMESTAMP(3),
    "deleted_reason" TEXT,
    "locked_at" TIMESTAMP(3),
    "locked_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "questions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "creator_question_notes" (
    "id" TEXT NOT NULL,
    "creator_id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "course_version_id" TEXT NOT NULL,
    "note" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "creator_question_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "answers" (
    "id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "enrollment_id" TEXT,
    "user_id" TEXT NOT NULL,
    "client_request_id" TEXT,
    "user_role" TEXT NOT NULL DEFAULT 'STUDENT',
    "content" TEXT NOT NULL,
    "is_instructor" BOOLEAN NOT NULL DEFAULT false,
    "is_hidden" BOOLEAN NOT NULL DEFAULT false,
    "hidden_reason" TEXT,
    "deleted_at" TIMESTAMP(3),
    "deleted_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "answers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_faqs" (
    "id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "course_version_id" TEXT NOT NULL,
    "lesson_id" TEXT,
    "question" TEXT NOT NULL,
    "answer" TEXT NOT NULL,
    "source_question_id" TEXT,
    "source_answer_id" TEXT,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "published_by_id" TEXT,
    "published_at" TIMESTAMP(3),
    "hidden_by_id" TEXT,
    "hidden_at" TIMESTAMP(3),
    "hidden_reason" TEXT,
    "client_request_id" TEXT NOT NULL,
    "created_by_id" TEXT NOT NULL,
    "updated_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "course_faqs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "course_faq_reports" (
    "id" TEXT NOT NULL,
    "faq_id" TEXT NOT NULL,
    "reporter_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "resolution_reason" TEXT,
    "resolved_by_id" TEXT,
    "resolved_at" TIMESTAMP(3),
    "idempotency_key" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "course_faq_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_reports" (
    "id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "answer_id" TEXT,
    "reporter_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "resolved_by_id" TEXT,
    "resolved_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "community_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "community_moderation_actions" (
    "id" TEXT NOT NULL,
    "question_id" TEXT NOT NULL,
    "command_id" TEXT,
    "actor_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "policy_version" TEXT NOT NULL DEFAULT 'platform-governance.v1',
    "evidence_hash" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "community_moderation_actions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "learning_journey_events" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "event_type" TEXT NOT NULL,
    "entity_type" TEXT,
    "entity_id" TEXT,
    "dedupe_key" TEXT NOT NULL,
    "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "metadata" JSONB NOT NULL DEFAULT '{}',

    CONSTRAINT "learning_journey_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "practical_tasks" (
    "id" TEXT NOT NULL,
    "course_id" TEXT,
    "title" TEXT NOT NULL,
    "brief" TEXT NOT NULL,
    "skill_keys" JSONB NOT NULL DEFAULT '[]',
    "rubric" JSONB NOT NULL DEFAULT '[]',
    "evidence_mapping" JSONB NOT NULL DEFAULT '[]',
    "definition_version" TEXT NOT NULL DEFAULT 'v1',
    "rubric_version" TEXT NOT NULL DEFAULT 'v1',
    "estimated_minutes" INTEGER NOT NULL DEFAULT 30,
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "practical_tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "practical_submissions" (
    "id" TEXT NOT NULL,
    "task_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "attempt_number" INTEGER NOT NULL DEFAULT 1,
    "text_content" TEXT,
    "link_url" TEXT,
    "file_url" TEXT,
    "task_definition_version" TEXT NOT NULL DEFAULT 'v1',
    "rubric_version" TEXT NOT NULL DEFAULT 'v1',
    "skill_keys_snapshot" JSONB NOT NULL DEFAULT '[]',
    "rubric_snapshot" JSONB NOT NULL DEFAULT '[]',
    "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
    "score" INTEGER,
    "reviewer_id" TEXT,
    "review_notes" TEXT,
    "rubric_result" JSONB,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "submission_idempotency_key" TEXT,

    CONSTRAINT "practical_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "practical_reviews" (
    "id" TEXT NOT NULL,
    "submission_id" TEXT NOT NULL,
    "reviewer_id" TEXT NOT NULL,
    "review_version" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "supersedes_review_id" TEXT,
    "score" INTEGER NOT NULL,
    "review_notes" TEXT,
    "rubric_result" JSONB NOT NULL DEFAULT '{}',
    "reviewed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "practical_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "practical_disputes" (
    "id" TEXT NOT NULL,
    "submission_id" TEXT NOT NULL,
    "reporter_id" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "resolution" TEXT,
    "resolved_by_id" TEXT,
    "resolved_at" TIMESTAMP(3),
    "linked_review_id" TEXT,
    "evidence_hash" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "practical_disputes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mastery_evidence" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "skill_key" TEXT NOT NULL,
    "source_type" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,
    "score" INTEGER,
    "claim_level" INTEGER,
    "evidence_level" INTEGER,
    "confidence" TEXT,
    "policy_version" TEXT,
    "evidence_hash" TEXT,
    "evidence" JSONB NOT NULL DEFAULT '{}',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "supersedes_evidence_id" TEXT,
    "verified_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "source_task_id" TEXT,
    "source_submission_id" TEXT,

    CONSTRAINT "mastery_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retrieval_definitions" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "version" TEXT NOT NULL,
    "claim_key" TEXT,
    "skill_key" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "expected_answer" TEXT NOT NULL,
    "source_type" TEXT NOT NULL DEFAULT 'COURSE',
    "source_id" TEXT NOT NULL,
    "item_version" TEXT NOT NULL DEFAULT 'v1',
    "scheduler_version" TEXT NOT NULL DEFAULT 'fixed-v2',
    "grading_policy_version" TEXT NOT NULL DEFAULT 'deterministic-v1',
    "purpose" TEXT NOT NULL DEFAULT 'DELAYED_RECALL',
    "status" TEXT NOT NULL DEFAULT 'DRAFT',
    "created_by" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "retrieval_definitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "spaced_review_items" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "cohort_id" TEXT,
    "skill_key" TEXT NOT NULL,
    "prompt" TEXT NOT NULL,
    "expected_answer" TEXT,
    "source_type" TEXT NOT NULL,
    "source_id" TEXT NOT NULL,
    "item_version" TEXT NOT NULL DEFAULT 'v1',
    "scheduler_version" TEXT NOT NULL DEFAULT 'fixed-v2',
    "grading_policy_version" TEXT NOT NULL DEFAULT 'deterministic-v1',
    "purpose" TEXT NOT NULL DEFAULT 'TRAINING',
    "outcome_item" BOOLEAN NOT NULL DEFAULT false,
    "interval_days" INTEGER NOT NULL DEFAULT 1,
    "repetitions" INTEGER NOT NULL DEFAULT 0,
    "ease_factor" DOUBLE PRECISION NOT NULL DEFAULT 2.5,
    "due_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_correct" BOOLEAN,
    "last_reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "spaced_review_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "spaced_review_cohorts" (
    "id" TEXT NOT NULL,
    "experiment_key" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "arm" TEXT NOT NULL,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "delayed_recall_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "spaced_review_cohorts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "spaced_review_attempts" (
    "id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "purpose" TEXT NOT NULL DEFAULT 'TRAINING',
    "item_version" TEXT NOT NULL DEFAULT 'v1',
    "scheduler_version" TEXT NOT NULL DEFAULT 'fixed-v2',
    "is_correct" BOOLEAN NOT NULL,
    "response" TEXT,
    "attempt_type" TEXT NOT NULL DEFAULT 'TRAINING',
    "idempotency_key" TEXT,
    "grader_version" TEXT NOT NULL DEFAULT 'deterministic-v1',
    "server_graded" BOOLEAN NOT NULL DEFAULT true,
    "due_at" TIMESTAMP(3),
    "reviewed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "spaced_review_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "personal_roadmaps" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "source_roadmap_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "revision" INTEGER NOT NULL DEFAULT 1,
    "document" JSONB NOT NULL,
    "learning_state" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "archived_at" TIMESTAMP(3),

    CONSTRAINT "personal_roadmaps_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "personal_roadmap_commands" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "command_id" TEXT NOT NULL,
    "plan_id" TEXT NOT NULL,
    "operation" TEXT NOT NULL,
    "payload_hash" TEXT NOT NULL,
    "result" JSONB NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "personal_roadmap_commands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "personal_roadmap_proposals" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "source_roadmap_id" TEXT,
    "source_fingerprint" TEXT,
    "selected_choices" JSONB NOT NULL DEFAULT '{}',
    "originating_turn_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'READY',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "plan_id" TEXT,
    "confirmed_command_id" TEXT,
    "confirmed_payload_hash" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "personal_roadmap_proposals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "skill_support_requests" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "command_id" TEXT NOT NULL,
    "payload_hash" TEXT NOT NULL,
    "normalized_label" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPEN',
    "resolved_canonical_item_ids" JSONB,
    "admin_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "skill_support_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "skill_support_request_commands" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "command_id" TEXT NOT NULL,
    "payload_hash" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "skill_support_request_commands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "career_ai_usage_receipts" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "model" TEXT NOT NULL,
    "policy_version" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "reserved_usd_micros" BIGINT NOT NULL,
    "actual_usd_micros" BIGINT,
    "outcome" TEXT,
    "deadline_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "settled_at" TIMESTAMP(3),

    CONSTRAINT "career_ai_usage_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "career_ai_daily_usage" (
    "id" TEXT NOT NULL,
    "scope_key" TEXT NOT NULL,
    "day" DATE NOT NULL,
    "reserved_usd_micros" BIGINT NOT NULL,
    "actual_usd_micros" BIGINT NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "career_ai_daily_usage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roadmap_progress_states" (
    "user_id" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "roadmap_progress_states_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "agent_owner_task_fences" (
    "task_id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "source_task_id" TEXT,
    "status" TEXT NOT NULL DEFAULT 'ADMITTED',
    "controls" JSONB NOT NULL DEFAULT '{}',
    "current_proposal_revision" INTEGER NOT NULL DEFAULT 0,
    "control_epoch" INTEGER NOT NULL DEFAULT 1,
    "consent_terms_version" TEXT,
    "consent_profile_version" TEXT,
    "consent_expires_at" TIMESTAMP(3),
    "profile_version" TEXT NOT NULL,
    "manifest_version" TEXT NOT NULL,
    "policy_version" TEXT NOT NULL,
    "current_operation_id" TEXT,
    "writer_generation" INTEGER NOT NULL DEFAULT 0,
    "writer_lease_token" INTEGER NOT NULL DEFAULT 0,
    "writer_permit_id" TEXT,
    "writer_permit_expires_at" TIMESTAMP(3),
    "accepted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_owner_task_fences_pkey" PRIMARY KEY ("task_id")
);

-- CreateTable
CREATE TABLE "agent_owner_writer_permit_requests" (
    "id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "task_id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "writer_generation" INTEGER NOT NULL,
    "lease_token" INTEGER NOT NULL,
    "permit_id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "agent_owner_writer_permit_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agent_owner_commands" (
    "id" TEXT NOT NULL,
    "task_id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "operation_id" TEXT NOT NULL,
    "proposal_revision" INTEGER NOT NULL,
    "command_id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "recipe" JSONB NOT NULL,
    "projection" JSONB NOT NULL,
    "source_fingerprint" TEXT NOT NULL,
    "recipe_hash" TEXT NOT NULL,
    "effective_hash" TEXT NOT NULL,
    "document_hash" TEXT NOT NULL,
    "init_state_hash" TEXT NOT NULL,
    "confirmation_request_id" TEXT,
    "confirmation_request_hash" TEXT,
    "state" TEXT NOT NULL DEFAULT 'PREPARED',
    "grant_at" TIMESTAMP(3),
    "grant_expires_at" TIMESTAMP(3),
    "grant_control_epoch" INTEGER,
    "native_receipt_ref" TEXT,
    "commit_proof" JSONB,
    "readback" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "agent_owner_commands_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roadmap_item_progress" (
    "user_id" TEXT NOT NULL,
    "item_id" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "roadmap_item_progress_pkey" PRIMARY KEY ("user_id","item_id")
);

-- CreateTable
CREATE TABLE "roadmap_cursors" (
    "user_id" TEXT NOT NULL,
    "roadmap_id" TEXT NOT NULL,
    "cursor_item_id" TEXT,
    "choices" JSONB NOT NULL DEFAULT '{}',
    "context" JSONB NOT NULL DEFAULT '{}',
    "revision" INTEGER NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "roadmap_cursors_pkey" PRIMARY KEY ("user_id","roadmap_id")
);

-- CreateIndex
CREATE UNIQUE INDEX "enrollments_order_id_key" ON "enrollments"("order_id");

-- CreateIndex
CREATE INDEX "enrollments_user_id_idx" ON "enrollments"("user_id");

-- CreateIndex
CREATE INDEX "enrollments_course_id_idx" ON "enrollments"("course_id");

-- CreateIndex
CREATE INDEX "enrollments_course_version_id_idx" ON "enrollments"("course_version_id");

-- CreateIndex
CREATE INDEX "enrollments_revoked_at_idx" ON "enrollments"("revoked_at");

-- CreateIndex
CREATE UNIQUE INDEX "enrollments_user_id_course_id_key" ON "enrollments"("user_id", "course_id");

-- CreateIndex
CREATE INDEX "enrollment_entitlement_sources_enrollment_id_revoked_at_idx" ON "enrollment_entitlement_sources"("enrollment_id", "revoked_at");

-- CreateIndex
CREATE INDEX "enrollment_entitlement_sources_source_type_source_id_idx" ON "enrollment_entitlement_sources"("source_type", "source_id");

-- CreateIndex
CREATE UNIQUE INDEX "enrollment_entitlement_sources_source_type_source_id_source_key" ON "enrollment_entitlement_sources"("source_type", "source_id", "source_line_id");

-- CreateIndex
CREATE UNIQUE INDEX "creator_path_enrollment_manifests_request_key_key" ON "creator_path_enrollment_manifests"("request_key");

-- CreateIndex
CREATE UNIQUE INDEX "creator_path_enrollment_manifests_source_order_id_key" ON "creator_path_enrollment_manifests"("source_order_id");

-- CreateIndex
CREATE INDEX "creator_path_enrollment_manifests_user_id_created_at_idx" ON "creator_path_enrollment_manifests"("user_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "creator_path_enrollment_manifests_path_id_created_at_idx" ON "creator_path_enrollment_manifests"("path_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "creator_practice_self_checks_enrollment_id_lesson_version_i_idx" ON "creator_practice_self_checks"("enrollment_id", "lesson_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "creator_practice_self_checks_enrollment_id_lesson_version_i_key" ON "creator_practice_self_checks"("enrollment_id", "lesson_version_id", "practice_key");

-- CreateIndex
CREATE INDEX "lesson_progress_user_id_idx" ON "lesson_progress"("user_id");

-- CreateIndex
CREATE INDEX "lesson_progress_course_id_idx" ON "lesson_progress"("course_id");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_progress_user_id_lesson_id_key" ON "lesson_progress"("user_id", "lesson_id");

-- CreateIndex
CREATE INDEX "lesson_resume_states_enrollment_id_idx" ON "lesson_resume_states"("enrollment_id");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_resume_states_enrollment_id_lesson_version_id_key" ON "lesson_resume_states"("enrollment_id", "lesson_version_id");

-- CreateIndex
CREATE INDEX "lesson_completion_evidences_enrollment_id_idx" ON "lesson_completion_evidences"("enrollment_id");

-- CreateIndex
CREATE UNIQUE INDEX "lesson_completion_evidences_enrollment_id_lesson_version_id_key" ON "lesson_completion_evidences"("enrollment_id", "lesson_version_id");

-- CreateIndex
CREATE INDEX "assessments_course_id_idx" ON "assessments"("course_id");

-- CreateIndex
CREATE INDEX "assessments_lesson_id_idx" ON "assessments"("lesson_id");

-- CreateIndex
CREATE INDEX "assessment_versions_assessment_id_status_idx" ON "assessment_versions"("assessment_id", "status");

-- CreateIndex
CREATE INDEX "assessment_versions_purpose_content_unit_key_status_idx" ON "assessment_versions"("purpose", "content_unit_key", "status");

-- CreateIndex
CREATE UNIQUE INDEX "assessment_versions_assessment_id_version_number_key" ON "assessment_versions"("assessment_id", "version_number");

-- CreateIndex
CREATE INDEX "assessment_item_versions_assessment_version_id_idx" ON "assessment_item_versions"("assessment_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "assessment_item_versions_assessment_version_id_item_key_key" ON "assessment_item_versions"("assessment_version_id", "item_key");

-- CreateIndex
CREATE INDEX "assessment_attempts_enrollment_id_idx" ON "assessment_attempts"("enrollment_id");

-- CreateIndex
CREATE INDEX "assessment_attempts_assessment_version_id_idx" ON "assessment_attempts"("assessment_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "assessment_attempts_enrollment_id_assessment_version_id_att_key" ON "assessment_attempts"("enrollment_id", "assessment_version_id", "attempt_number");

-- CreateIndex
CREATE INDEX "attempt_answers_attempt_id_idx" ON "attempt_answers"("attempt_id");

-- CreateIndex
CREATE UNIQUE INDEX "attempt_answers_attempt_id_item_key_key" ON "attempt_answers"("attempt_id", "item_key");

-- CreateIndex
CREATE INDEX "grading_decisions_attempt_id_idx" ON "grading_decisions"("attempt_id");

-- CreateIndex
CREATE UNIQUE INDEX "objective_assessment_evidence_grading_decision_id_key" ON "objective_assessment_evidence"("grading_decision_id");

-- CreateIndex
CREATE INDEX "objective_assessment_evidence_user_id_purpose_status_idx" ON "objective_assessment_evidence"("user_id", "purpose", "status");

-- CreateIndex
CREATE INDEX "objective_assessment_evidence_attempt_id_created_at_idx" ON "objective_assessment_evidence"("attempt_id", "created_at");

-- CreateIndex
CREATE INDEX "objective_assessment_evidence_supersedes_evidence_id_idx" ON "objective_assessment_evidence"("supersedes_evidence_id");

-- CreateIndex
CREATE INDEX "completion_decisions_enrollment_id_idx" ON "completion_decisions"("enrollment_id");

-- CreateIndex
CREATE INDEX "completion_decisions_course_id_idx" ON "completion_decisions"("course_id");

-- CreateIndex
CREATE UNIQUE INDEX "completion_decisions_decision_fingerprint_key" ON "completion_decisions"("decision_fingerprint");

-- CreateIndex
CREATE UNIQUE INDEX "certificates_certificate_number_key" ON "certificates"("certificate_number");

-- CreateIndex
CREATE INDEX "certificates_user_id_issued_at_idx" ON "certificates"("user_id", "issued_at" DESC);

-- CreateIndex
CREATE INDEX "certificates_course_id_idx" ON "certificates"("course_id");

-- CreateIndex
CREATE INDEX "certificates_certificate_number_idx" ON "certificates"("certificate_number");

-- CreateIndex
CREATE INDEX "certificates_completion_decision_id_idx" ON "certificates"("completion_decision_id");

-- CreateIndex
CREATE INDEX "certificates_creator_path_id_creator_path_revision_idx" ON "certificates"("creator_path_id", "creator_path_revision");

-- CreateIndex
CREATE UNIQUE INDEX "certificates_user_id_creator_path_id_creator_path_revision_key" ON "certificates"("user_id", "creator_path_id", "creator_path_revision");

-- CreateIndex
CREATE INDEX "failed_events_status_idx" ON "failed_events"("status");

-- CreateIndex
CREATE INDEX "failed_events_topic_idx" ON "failed_events"("topic");

-- CreateIndex
CREATE UNIQUE INDEX "failed_events_topic_consumer_id_event_id_key" ON "failed_events"("topic", "consumer_id", "event_id");

-- CreateIndex
CREATE UNIQUE INDEX "outbox_events_dedupe_key_key" ON "outbox_events"("dedupe_key");

-- CreateIndex
CREATE INDEX "outbox_events_status_next_attempt_at_idx" ON "outbox_events"("status", "next_attempt_at");

-- CreateIndex
CREATE INDEX "outbox_events_topic_idx" ON "outbox_events"("topic");

-- CreateIndex
CREATE UNIQUE INDEX "support_action_audits_idempotency_key_key" ON "support_action_audits"("idempotency_key");

-- CreateIndex
CREATE INDEX "support_action_audits_actor_id_idx" ON "support_action_audits"("actor_id");

-- CreateIndex
CREATE INDEX "support_action_audits_action_idx" ON "support_action_audits"("action");

-- CreateIndex
CREATE INDEX "support_action_audits_created_at_idx" ON "support_action_audits"("created_at" DESC);

-- CreateIndex
CREATE INDEX "assessment_sessions_user_id_idx" ON "assessment_sessions"("user_id");

-- CreateIndex
CREATE INDEX "assessment_sessions_lesson_id_idx" ON "assessment_sessions"("lesson_id");

-- CreateIndex
CREATE INDEX "assessment_sessions_user_id_course_id_quiz_type_status_idx" ON "assessment_sessions"("user_id", "course_id", "quiz_type", "status");

-- CreateIndex
CREATE INDEX "questions_course_id_visibility_created_at_idx" ON "questions"("course_id", "visibility", "created_at");

-- CreateIndex
CREATE INDEX "questions_lesson_id_idx" ON "questions"("lesson_id");

-- CreateIndex
CREATE INDEX "questions_user_id_idx" ON "questions"("user_id");

-- CreateIndex
CREATE INDEX "questions_topic_key_created_at_idx" ON "questions"("topic_key", "created_at");

-- CreateIndex
CREATE INDEX "questions_context_type_context_id_created_at_idx" ON "questions"("context_type", "context_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "questions_user_id_course_id_client_request_id_key" ON "questions"("user_id", "course_id", "client_request_id");

-- CreateIndex
CREATE INDEX "creator_question_notes_creator_id_course_id_course_version__idx" ON "creator_question_notes"("creator_id", "course_id", "course_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "creator_question_notes_creator_id_question_id_key" ON "creator_question_notes"("creator_id", "question_id");

-- CreateIndex
CREATE INDEX "answers_question_id_idx" ON "answers"("question_id");

-- CreateIndex
CREATE INDEX "answers_user_id_idx" ON "answers"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "answers_user_id_question_id_client_request_id_key" ON "answers"("user_id", "question_id", "client_request_id");

-- CreateIndex
CREATE UNIQUE INDEX "course_faqs_client_request_id_key" ON "course_faqs"("client_request_id");

-- CreateIndex
CREATE INDEX "course_faqs_course_id_course_version_id_is_published_hidden_idx" ON "course_faqs"("course_id", "course_version_id", "is_published", "hidden_at", "display_order");

-- CreateIndex
CREATE INDEX "course_faqs_source_question_id_source_answer_id_idx" ON "course_faqs"("source_question_id", "source_answer_id");

-- CreateIndex
CREATE UNIQUE INDEX "course_faq_reports_idempotency_key_key" ON "course_faq_reports"("idempotency_key");

-- CreateIndex
CREATE INDEX "course_faq_reports_status_created_at_idx" ON "course_faq_reports"("status", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "course_faq_reports_faq_id_reporter_id_key" ON "course_faq_reports"("faq_id", "reporter_id");

-- CreateIndex
CREATE INDEX "community_reports_status_created_at_idx" ON "community_reports"("status", "created_at");

-- CreateIndex
CREATE INDEX "community_reports_question_id_created_at_idx" ON "community_reports"("question_id", "created_at");

-- CreateIndex
CREATE INDEX "community_reports_answer_id_created_at_idx" ON "community_reports"("answer_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "community_moderation_actions_command_id_key" ON "community_moderation_actions"("command_id");

-- CreateIndex
CREATE INDEX "community_moderation_actions_question_id_created_at_idx" ON "community_moderation_actions"("question_id", "created_at");

-- CreateIndex
CREATE INDEX "community_moderation_actions_actor_id_created_at_idx" ON "community_moderation_actions"("actor_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "learning_journey_events_dedupe_key_key" ON "learning_journey_events"("dedupe_key");

-- CreateIndex
CREATE INDEX "learning_journey_events_user_id_occurred_at_idx" ON "learning_journey_events"("user_id", "occurred_at");

-- CreateIndex
CREATE INDEX "learning_journey_events_event_type_occurred_at_idx" ON "learning_journey_events"("event_type", "occurred_at");

-- CreateIndex
CREATE INDEX "practical_tasks_course_id_idx" ON "practical_tasks"("course_id");

-- CreateIndex
CREATE UNIQUE INDEX "practical_submissions_submission_idempotency_key_key" ON "practical_submissions"("submission_idempotency_key");

-- CreateIndex
CREATE INDEX "practical_submissions_user_id_status_idx" ON "practical_submissions"("user_id", "status");

-- CreateIndex
CREATE INDEX "practical_submissions_task_id_status_idx" ON "practical_submissions"("task_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "practical_submissions_task_id_user_id_attempt_number_key" ON "practical_submissions"("task_id", "user_id", "attempt_number");

-- CreateIndex
CREATE INDEX "practical_reviews_submission_id_reviewed_at_idx" ON "practical_reviews"("submission_id", "reviewed_at");

-- CreateIndex
CREATE INDEX "practical_reviews_reviewer_id_reviewed_at_idx" ON "practical_reviews"("reviewer_id", "reviewed_at");

-- CreateIndex
CREATE INDEX "practical_reviews_submission_id_status_idx" ON "practical_reviews"("submission_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "practical_reviews_submission_id_reviewer_id_review_version_key" ON "practical_reviews"("submission_id", "reviewer_id", "review_version");

-- CreateIndex
CREATE INDEX "practical_disputes_status_created_at_idx" ON "practical_disputes"("status", "created_at");

-- CreateIndex
CREATE INDEX "practical_disputes_submission_id_created_at_idx" ON "practical_disputes"("submission_id", "created_at");

-- CreateIndex
CREATE INDEX "mastery_evidence_user_id_skill_key_idx" ON "mastery_evidence"("user_id", "skill_key");

-- CreateIndex
CREATE INDEX "mastery_evidence_source_type_source_id_idx" ON "mastery_evidence"("source_type", "source_id");

-- CreateIndex
CREATE INDEX "mastery_evidence_source_submission_id_status_idx" ON "mastery_evidence"("source_submission_id", "status");

-- CreateIndex
CREATE INDEX "mastery_evidence_supersedes_evidence_id_idx" ON "mastery_evidence"("supersedes_evidence_id");

-- CreateIndex
CREATE UNIQUE INDEX "mastery_evidence_user_id_source_type_source_id_skill_key_key" ON "mastery_evidence"("user_id", "source_type", "source_id", "skill_key");

-- CreateIndex
CREATE INDEX "retrieval_definitions_status_purpose_idx" ON "retrieval_definitions"("status", "purpose");

-- CreateIndex
CREATE UNIQUE INDEX "retrieval_definitions_key_version_key" ON "retrieval_definitions"("key", "version");

-- CreateIndex
CREATE INDEX "spaced_review_items_user_id_due_at_idx" ON "spaced_review_items"("user_id", "due_at");

-- CreateIndex
CREATE INDEX "spaced_review_items_skill_key_due_at_idx" ON "spaced_review_items"("skill_key", "due_at");

-- CreateIndex
CREATE UNIQUE INDEX "spaced_review_items_user_id_source_type_source_id_key" ON "spaced_review_items"("user_id", "source_type", "source_id");

-- CreateIndex
CREATE UNIQUE INDEX "spaced_review_items_cohort_id_key" ON "spaced_review_items"("cohort_id");

-- CreateIndex
CREATE INDEX "spaced_review_cohorts_experiment_key_arm_delayed_recall_at_idx" ON "spaced_review_cohorts"("experiment_key", "arm", "delayed_recall_at");

-- CreateIndex
CREATE UNIQUE INDEX "spaced_review_cohorts_experiment_key_user_id_key" ON "spaced_review_cohorts"("experiment_key", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "spaced_review_attempts_idempotency_key_key" ON "spaced_review_attempts"("idempotency_key");

-- CreateIndex
CREATE INDEX "spaced_review_attempts_user_id_reviewed_at_idx" ON "spaced_review_attempts"("user_id", "reviewed_at");

-- CreateIndex
CREATE INDEX "spaced_review_attempts_item_id_reviewed_at_idx" ON "spaced_review_attempts"("item_id", "reviewed_at");

-- CreateIndex
CREATE INDEX "spaced_review_attempts_item_id_attempt_type_reviewed_at_idx" ON "spaced_review_attempts"("item_id", "attempt_type", "reviewed_at");

-- CreateIndex
CREATE INDEX "personal_roadmaps_owner_id_status_updated_at_id_idx" ON "personal_roadmaps"("owner_id", "status", "updated_at" DESC, "id");

-- CreateIndex
CREATE INDEX "personal_roadmap_commands_plan_id_created_at_idx" ON "personal_roadmap_commands"("plan_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "personal_roadmap_commands_owner_id_command_id_key" ON "personal_roadmap_commands"("owner_id", "command_id");

-- CreateIndex
CREATE INDEX "personal_roadmap_proposals_owner_id_status_expires_at_idx" ON "personal_roadmap_proposals"("owner_id", "status", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "personal_roadmap_proposals_owner_id_originating_turn_id_key" ON "personal_roadmap_proposals"("owner_id", "originating_turn_id");

-- CreateIndex
CREATE UNIQUE INDEX "personal_roadmap_proposals_owner_id_confirmed_command_id_key" ON "personal_roadmap_proposals"("owner_id", "confirmed_command_id");

-- CreateIndex
CREATE INDEX "skill_support_requests_status_updated_at_idx" ON "skill_support_requests"("status", "updated_at");

-- CreateIndex
CREATE UNIQUE INDEX "skill_support_requests_owner_id_command_id_key" ON "skill_support_requests"("owner_id", "command_id");

-- CreateIndex
CREATE UNIQUE INDEX "skill_support_requests_owner_id_normalized_label_key" ON "skill_support_requests"("owner_id", "normalized_label");

-- CreateIndex
CREATE INDEX "skill_support_request_commands_request_id_idx" ON "skill_support_request_commands"("request_id");

-- CreateIndex
CREATE UNIQUE INDEX "skill_support_request_commands_owner_id_command_id_key" ON "skill_support_request_commands"("owner_id", "command_id");

-- CreateIndex
CREATE INDEX "career_ai_usage_receipts_owner_id_created_at_idx" ON "career_ai_usage_receipts"("owner_id", "created_at");

-- CreateIndex
CREATE INDEX "career_ai_usage_receipts_created_at_idx" ON "career_ai_usage_receipts"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "career_ai_usage_receipts_owner_id_request_id_key" ON "career_ai_usage_receipts"("owner_id", "request_id");

-- CreateIndex
CREATE INDEX "career_ai_daily_usage_day_idx" ON "career_ai_daily_usage"("day");

-- CreateIndex
CREATE UNIQUE INDEX "career_ai_daily_usage_scope_key_day_key" ON "career_ai_daily_usage"("scope_key", "day");

-- CreateIndex
CREATE INDEX "roadmap_progress_states_user_id_updated_at_idx" ON "roadmap_progress_states"("user_id", "updated_at" DESC);

-- CreateIndex
CREATE INDEX "agent_owner_task_fences_owner_id_status_idx" ON "agent_owner_task_fences"("owner_id", "status");

-- CreateIndex
CREATE INDEX "agent_owner_task_fences_status_expires_at_idx" ON "agent_owner_task_fences"("status", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "agent_owner_task_fences_owner_id_request_id_key" ON "agent_owner_task_fences"("owner_id", "request_id");

-- CreateIndex
CREATE INDEX "agent_owner_writer_permit_requests_task_id_created_at_idx" ON "agent_owner_writer_permit_requests"("task_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "agent_owner_writer_permit_requests_owner_id_request_id_key" ON "agent_owner_writer_permit_requests"("owner_id", "request_id");

-- CreateIndex
CREATE INDEX "agent_owner_commands_task_id_state_idx" ON "agent_owner_commands"("task_id", "state");

-- CreateIndex
CREATE INDEX "agent_owner_commands_task_id_operation_id_idx" ON "agent_owner_commands"("task_id", "operation_id");

-- CreateIndex
CREATE INDEX "agent_owner_commands_owner_id_state_idx" ON "agent_owner_commands"("owner_id", "state");

-- CreateIndex
CREATE UNIQUE INDEX "agent_owner_commands_owner_id_command_id_key" ON "agent_owner_commands"("owner_id", "command_id");

-- CreateIndex
CREATE UNIQUE INDEX "agent_owner_commands_task_id_proposal_revision_key" ON "agent_owner_commands"("task_id", "proposal_revision");

-- CreateIndex
CREATE INDEX "roadmap_item_progress_user_id_updated_at_idx" ON "roadmap_item_progress"("user_id", "updated_at" DESC);

-- CreateIndex
CREATE INDEX "roadmap_cursors_user_id_updated_at_idx" ON "roadmap_cursors"("user_id", "updated_at" DESC);

-- AddForeignKey
ALTER TABLE "enrollment_entitlement_sources" ADD CONSTRAINT "enrollment_entitlement_sources_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_practice_self_checks" ADD CONSTRAINT "creator_practice_self_checks_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_progress" ADD CONSTRAINT "lesson_progress_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_resume_states" ADD CONSTRAINT "lesson_resume_states_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_completion_evidences" ADD CONSTRAINT "lesson_completion_evidences_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_versions" ADD CONSTRAINT "assessment_versions_assessment_id_fkey" FOREIGN KEY ("assessment_id") REFERENCES "assessments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_item_versions" ADD CONSTRAINT "assessment_item_versions_assessment_version_id_fkey" FOREIGN KEY ("assessment_version_id") REFERENCES "assessment_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_attempts" ADD CONSTRAINT "assessment_attempts_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assessment_attempts" ADD CONSTRAINT "assessment_attempts_assessment_version_id_fkey" FOREIGN KEY ("assessment_version_id") REFERENCES "assessment_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attempt_answers" ADD CONSTRAINT "attempt_answers_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "assessment_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "grading_decisions" ADD CONSTRAINT "grading_decisions_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "assessment_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "objective_assessment_evidence" ADD CONSTRAINT "objective_assessment_evidence_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "assessment_attempts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "objective_assessment_evidence" ADD CONSTRAINT "objective_assessment_evidence_assessment_version_id_fkey" FOREIGN KEY ("assessment_version_id") REFERENCES "assessment_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "objective_assessment_evidence" ADD CONSTRAINT "objective_assessment_evidence_grading_decision_id_fkey" FOREIGN KEY ("grading_decision_id") REFERENCES "grading_decisions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "completion_decisions" ADD CONSTRAINT "completion_decisions_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_completion_decision_id_fkey" FOREIGN KEY ("completion_decision_id") REFERENCES "completion_decisions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_creator_path_enrollment_manifest_id_fkey" FOREIGN KEY ("creator_path_enrollment_manifest_id") REFERENCES "creator_path_enrollment_manifests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "questions" ADD CONSTRAINT "questions_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "creator_question_notes" ADD CONSTRAINT "creator_question_notes_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answers" ADD CONSTRAINT "answers_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "answers" ADD CONSTRAINT "answers_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "course_faq_reports" ADD CONSTRAINT "course_faq_reports_faq_id_fkey" FOREIGN KEY ("faq_id") REFERENCES "course_faqs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_reports" ADD CONSTRAINT "community_reports_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "community_moderation_actions" ADD CONSTRAINT "community_moderation_actions_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practical_submissions" ADD CONSTRAINT "practical_submissions_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "practical_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practical_reviews" ADD CONSTRAINT "practical_reviews_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "practical_submissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "practical_disputes" ADD CONSTRAINT "practical_disputes_submission_id_fkey" FOREIGN KEY ("submission_id") REFERENCES "practical_submissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mastery_evidence" ADD CONSTRAINT "mastery_evidence_source_task_id_fkey" FOREIGN KEY ("source_task_id") REFERENCES "practical_tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mastery_evidence" ADD CONSTRAINT "mastery_evidence_source_submission_id_fkey" FOREIGN KEY ("source_submission_id") REFERENCES "practical_submissions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "spaced_review_items" ADD CONSTRAINT "spaced_review_items_cohort_id_fkey" FOREIGN KEY ("cohort_id") REFERENCES "spaced_review_cohorts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "spaced_review_attempts" ADD CONSTRAINT "spaced_review_attempts_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "spaced_review_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "personal_roadmap_commands" ADD CONSTRAINT "personal_roadmap_commands_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "personal_roadmaps"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "skill_support_request_commands" ADD CONSTRAINT "skill_support_request_commands_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "skill_support_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_owner_writer_permit_requests" ADD CONSTRAINT "agent_owner_writer_permit_requests_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "agent_owner_task_fences"("task_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agent_owner_commands" ADD CONSTRAINT "agent_owner_commands_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "agent_owner_task_fences"("task_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Native SQL invariants (Phase 2 clean baseline)
ALTER TABLE "personal_roadmaps"
  ADD CONSTRAINT "personal_roadmaps_status_check"
  CHECK ("status" IN ('ACTIVE', 'ARCHIVED')),
  ADD CONSTRAINT "personal_roadmaps_revision_check"
  CHECK ("revision" > 0);

ALTER TABLE "skill_support_requests"
  ADD CONSTRAINT "skill_support_requests_status_check"
  CHECK ("status" IN ('OPEN', 'RESOLVED', 'CLOSED'));

ALTER TABLE "career_ai_usage_receipts"
  ADD CONSTRAINT "career_ai_usage_receipts_status_check"
  CHECK ("status" IN ('RESERVED', 'SUCCEEDED', 'FAILED', 'UNKNOWN'));
