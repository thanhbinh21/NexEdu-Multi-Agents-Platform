ALTER TABLE "questions" ADD COLUMN "client_request_id" TEXT;
ALTER TABLE "answers" ADD COLUMN "client_request_id" TEXT;

CREATE UNIQUE INDEX "questions_user_id_course_id_client_request_id_key"
  ON "questions"("user_id", "course_id", "client_request_id");
CREATE UNIQUE INDEX "answers_user_id_question_id_client_request_id_key"
  ON "answers"("user_id", "question_id", "client_request_id");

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

CREATE UNIQUE INDEX "course_faqs_client_request_id_key"
  ON "course_faqs"("client_request_id");
CREATE INDEX "course_faqs_course_id_course_version_id_is_published_hidden_at_display_order_idx"
  ON "course_faqs"("course_id", "course_version_id", "is_published", "hidden_at", "display_order");
CREATE INDEX "course_faqs_source_question_id_source_answer_id_idx"
  ON "course_faqs"("source_question_id", "source_answer_id");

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
  CONSTRAINT "course_faq_reports_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "course_faq_reports_faq_id_fkey" FOREIGN KEY ("faq_id")
    REFERENCES "course_faqs"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "course_faq_reports_idempotency_key_key"
  ON "course_faq_reports"("idempotency_key");
CREATE UNIQUE INDEX "course_faq_reports_faq_id_reporter_id_key"
  ON "course_faq_reports"("faq_id", "reporter_id");
CREATE INDEX "course_faq_reports_status_created_at_idx"
  ON "course_faq_reports"("status", "created_at" DESC);
