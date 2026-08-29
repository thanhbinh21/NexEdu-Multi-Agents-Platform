-- Phase 2 learning foundation: goals, practical evidence and spaced retrieval.
CREATE TABLE "goal_plans" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "goal_id" TEXT NOT NULL,
  "timeframe" TEXT NOT NULL,
  "experience" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "activated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "completed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "goal_plans_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "goal_plans_user_id_status_key" ON "goal_plans"("user_id", "status");
CREATE INDEX "goal_plans_user_id_status_idx" ON "goal_plans"("user_id", "status");
CREATE INDEX "goal_plans_goal_id_status_idx" ON "goal_plans"("goal_id", "status");

CREATE TABLE "learning_journey_events" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "goal_plan_id" TEXT,
  "event_type" TEXT NOT NULL,
  "entity_type" TEXT,
  "entity_id" TEXT,
  "occurred_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "metadata" JSONB NOT NULL DEFAULT '{}',
  CONSTRAINT "learning_journey_events_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "learning_journey_events_goal_plan_id_fkey" FOREIGN KEY ("goal_plan_id") REFERENCES "goal_plans"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "learning_journey_events_user_id_occurred_at_idx" ON "learning_journey_events"("user_id", "occurred_at");
CREATE INDEX "learning_journey_events_goal_plan_id_event_type_idx" ON "learning_journey_events"("goal_plan_id", "event_type");
CREATE INDEX "learning_journey_events_event_type_occurred_at_idx" ON "learning_journey_events"("event_type", "occurred_at");

CREATE TABLE "practical_tasks" (
  "id" TEXT NOT NULL,
  "course_id" TEXT,
  "path_item_id" TEXT,
  "goal_id" TEXT,
  "title" TEXT NOT NULL,
  "brief" TEXT NOT NULL,
  "skill_keys" JSONB NOT NULL DEFAULT '[]',
  "rubric" JSONB NOT NULL DEFAULT '[]',
  "evidence_mapping" JSONB NOT NULL DEFAULT '[]',
  "estimated_minutes" INTEGER NOT NULL DEFAULT 30,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "created_by" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "practical_tasks_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "practical_tasks_course_id_idx" ON "practical_tasks"("course_id");
CREATE INDEX "practical_tasks_path_item_id_idx" ON "practical_tasks"("path_item_id");
CREATE INDEX "practical_tasks_goal_id_status_idx" ON "practical_tasks"("goal_id", "status");

CREATE TABLE "practical_submissions" (
  "id" TEXT NOT NULL,
  "task_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "attempt_number" INTEGER NOT NULL DEFAULT 1,
  "text_content" TEXT,
  "link_url" TEXT,
  "file_url" TEXT,
  "status" TEXT NOT NULL DEFAULT 'SUBMITTED',
  "score" INTEGER,
  "reviewer_id" TEXT,
  "review_notes" TEXT,
  "rubric_result" JSONB,
  "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "practical_submissions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "practical_submissions_task_id_fkey" FOREIGN KEY ("task_id") REFERENCES "practical_tasks"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "practical_submissions_task_id_user_id_attempt_number_key" ON "practical_submissions"("task_id", "user_id", "attempt_number");
CREATE INDEX "practical_submissions_user_id_status_idx" ON "practical_submissions"("user_id", "status");
CREATE INDEX "practical_submissions_task_id_status_idx" ON "practical_submissions"("task_id", "status");

CREATE TABLE "mastery_evidence" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "skill_key" TEXT NOT NULL,
  "source_type" TEXT NOT NULL,
  "source_id" TEXT NOT NULL,
  "score" INTEGER,
  "evidence" JSONB NOT NULL DEFAULT '{}',
  "verified_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "source_task_id" TEXT,
  "source_submission_id" TEXT,
  CONSTRAINT "mastery_evidence_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "mastery_evidence_source_task_id_fkey" FOREIGN KEY ("source_task_id") REFERENCES "practical_tasks"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "mastery_evidence_source_submission_id_fkey" FOREIGN KEY ("source_submission_id") REFERENCES "practical_submissions"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "mastery_evidence_user_id_source_type_source_id_skill_key_key" ON "mastery_evidence"("user_id", "source_type", "source_id", "skill_key");
CREATE INDEX "mastery_evidence_user_id_skill_key_idx" ON "mastery_evidence"("user_id", "skill_key");
CREATE INDEX "mastery_evidence_source_type_source_id_idx" ON "mastery_evidence"("source_type", "source_id");

CREATE TABLE "spaced_review_items" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "skill_key" TEXT NOT NULL,
  "prompt" TEXT NOT NULL,
  "expected_answer" TEXT,
  "source_type" TEXT NOT NULL,
  "source_id" TEXT NOT NULL,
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
CREATE UNIQUE INDEX "spaced_review_items_user_id_source_type_source_id_key" ON "spaced_review_items"("user_id", "source_type", "source_id");
CREATE INDEX "spaced_review_items_user_id_due_at_idx" ON "spaced_review_items"("user_id", "due_at");
CREATE INDEX "spaced_review_items_skill_key_due_at_idx" ON "spaced_review_items"("skill_key", "due_at");

CREATE TABLE "spaced_review_attempts" (
  "id" TEXT NOT NULL,
  "item_id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "is_correct" BOOLEAN NOT NULL,
  "response" TEXT,
  "reviewed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "spaced_review_attempts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "spaced_review_attempts_item_id_fkey" FOREIGN KEY ("item_id") REFERENCES "spaced_review_items"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX "spaced_review_attempts_user_id_reviewed_at_idx" ON "spaced_review_attempts"("user_id", "reviewed_at");
CREATE INDEX "spaced_review_attempts_item_id_reviewed_at_idx" ON "spaced_review_attempts"("item_id", "reviewed_at");
