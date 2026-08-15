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

-- CreateIndex
CREATE INDEX "assessment_sessions_user_id_idx" ON "assessment_sessions"("user_id");

-- CreateIndex
CREATE INDEX "assessment_sessions_lesson_id_idx" ON "assessment_sessions"("lesson_id");

-- CreateIndex
CREATE INDEX "assessment_sessions_user_id_course_id_quiz_type_status_idx" ON "assessment_sessions"("user_id", "course_id", "quiz_type", "status");
