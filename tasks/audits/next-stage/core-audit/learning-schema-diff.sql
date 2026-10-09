-- DropIndex
DROP INDEX "public"."questions_course_id_visibility_created_at_idx";

-- DropIndex
DROP INDEX "public"."questions_topic_key_created_at_idx";

-- DropIndex
DROP INDEX "public"."questions_context_type_context_id_created_at_idx";

-- DropIndex
DROP INDEX "public"."community_reports_status_created_at_idx";

-- DropIndex
DROP INDEX "public"."community_reports_question_id_created_at_idx";

-- DropIndex
DROP INDEX "public"."community_reports_answer_id_created_at_idx";

-- DropIndex
DROP INDEX "public"."community_moderation_actions_question_id_created_at_idx";

-- DropIndex
DROP INDEX "public"."community_moderation_actions_actor_id_created_at_idx";

-- AlterTable
ALTER TABLE "public"."community_reports" ALTER COLUMN "updated_at" SET DEFAULT CURRENT_TIMESTAMP;

-- CreateIndex
CREATE INDEX "failed_events_status_created_at_idx" ON "public"."failed_events"("status" ASC, "created_at" ASC);

-- CreateIndex
CREATE INDEX "questions_context_type_context_id_created_at_idx" ON "public"."questions"("context_type" ASC, "context_id" ASC, "created_at" DESC);

-- CreateIndex
CREATE INDEX "questions_course_id_idx" ON "public"."questions"("course_id" ASC);

-- CreateIndex
CREATE INDEX "questions_course_id_visibility_created_at_idx" ON "public"."questions"("course_id" ASC, "visibility" ASC, "created_at" DESC);

-- CreateIndex
CREATE INDEX "questions_topic_key_created_at_idx" ON "public"."questions"("topic_key" ASC, "created_at" DESC);

-- CreateIndex
CREATE INDEX "community_reports_answer_id_created_at_idx" ON "public"."community_reports"("answer_id" ASC, "created_at" DESC);

-- CreateIndex
CREATE INDEX "community_reports_question_id_created_at_idx" ON "public"."community_reports"("question_id" ASC, "created_at" DESC);

-- CreateIndex
CREATE INDEX "community_reports_status_created_at_idx" ON "public"."community_reports"("status" ASC, "created_at" DESC);

-- CreateIndex
CREATE INDEX "community_moderation_actions_actor_id_created_at_idx" ON "public"."community_moderation_actions"("actor_id" ASC, "created_at" DESC);

-- CreateIndex
CREATE INDEX "community_moderation_actions_question_id_created_at_idx" ON "public"."community_moderation_actions"("question_id" ASC, "created_at" DESC);

-- RenameIndex
ALTER INDEX "public"."assessment_attempts_enrollment_id_assessment_version_id_att_key" RENAME TO "assessment_attempts_enrollment_id_assessment_version_id_attempt";

-- RenameIndex
ALTER INDEX "public"."foundation_practice_attempts_pack_version_id_unit_key_attem_idx" RENAME TO "foundation_practice_attempts_pack_version_id_unit_key_attempted";

-- RenameIndex
ALTER INDEX "public"."knowledge_state_projections_goal_plan_id_claim_key_policy_v_key" RENAME TO "knowledge_state_projections_goal_plan_id_claim_key_policy_versi";
