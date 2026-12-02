CREATE TABLE "qa_reply_suggestions" (
  "request_id" TEXT NOT NULL,
  "creator_id" TEXT NOT NULL,
  "question_id" TEXT NOT NULL,
  "source_last_activity_at" TIMESTAMP(3) NOT NULL,
  "profile_version" TEXT NOT NULL,
  "terms_version" TEXT NOT NULL,
  "request_snapshot" JSONB NOT NULL,
  "deadline_at" TIMESTAMP(3) NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'GENERATING',
  "content" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "qa_reply_suggestions_pkey" PRIMARY KEY ("request_id"),
  CONSTRAINT "qa_reply_suggestions_question_id_fkey" FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "qa_reply_suggestions_status_check" CHECK ("status" IN ('GENERATING', 'READY', 'FAILED', 'UNKNOWN')),
  CONSTRAINT "qa_reply_suggestions_ready_content_check" CHECK (("status" = 'READY') = ("content" IS NOT NULL))
);
CREATE INDEX "qa_reply_suggestions_creator_id_question_id_created_at_idx" ON "qa_reply_suggestions"("creator_id", "question_id", "created_at" DESC);
CREATE UNIQUE INDEX "qa_reply_suggestions_active_question_idx" ON "qa_reply_suggestions"("creator_id", "question_id") WHERE "status" IN ('GENERATING', 'UNKNOWN');
