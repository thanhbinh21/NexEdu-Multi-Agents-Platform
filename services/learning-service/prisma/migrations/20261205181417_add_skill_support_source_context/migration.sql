-- DropIndex
DROP INDEX "answers_question_id_idx";

-- DropIndex
DROP INDEX "questions_creator_path_id_state_last_activity_at_idx";

-- AlterTable
ALTER TABLE "skill_support_requests" ADD COLUMN     "context_json" JSONB,
ADD COLUMN     "requester_name" TEXT,
ADD COLUMN     "source" TEXT;

-- CreateIndex
CREATE INDEX "questions_creator_path_id_creator_path_revision_state_last__idx" ON "questions"("creator_path_id", "creator_path_revision", "state", "last_activity_at" DESC);

-- CreateIndex
CREATE INDEX "skill_support_requests_source_status_created_at_idx" ON "skill_support_requests"("source", "status", "created_at");

-- CreateIndex
CREATE INDEX "skill_support_requests_created_at_idx" ON "skill_support_requests"("created_at");

-- RenameIndex
ALTER INDEX "creator_practice_submissions_course_id_status_submitted_at_id_i" RENAME TO "creator_practice_submissions_course_id_status_submitted_at__idx";
