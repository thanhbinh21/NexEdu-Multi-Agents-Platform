CREATE TABLE "creator_question_notes" (
  "id" TEXT NOT NULL,
  "creator_id" TEXT NOT NULL,
  "question_id" TEXT NOT NULL,
  "course_id" TEXT NOT NULL,
  "course_version_id" TEXT NOT NULL,
  "note" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "creator_question_notes_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "creator_question_notes_question_id_fkey"
    FOREIGN KEY ("question_id") REFERENCES "questions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "creator_question_notes_creator_id_question_id_key"
  ON "creator_question_notes"("creator_id", "question_id");
CREATE INDEX "creator_question_notes_creator_id_course_id_course_version_id_idx"
  ON "creator_question_notes"("creator_id", "course_id", "course_version_id");
