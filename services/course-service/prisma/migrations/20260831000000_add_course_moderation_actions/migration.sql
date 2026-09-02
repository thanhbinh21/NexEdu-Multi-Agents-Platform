CREATE TABLE "course_moderation_actions" (
  "id" TEXT NOT NULL,
  "course_id" TEXT NOT NULL,
  "actor_id" TEXT NOT NULL,
  "actor_role" TEXT NOT NULL,
  "from_status" "CourseStatus" NOT NULL,
  "to_status" "CourseStatus" NOT NULL,
  "reason" TEXT NOT NULL,
  "trace_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "course_moderation_actions_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "course_moderation_actions_course_id_created_at_idx" ON "course_moderation_actions"("course_id", "created_at" DESC);
CREATE INDEX "course_moderation_actions_actor_id_idx" ON "course_moderation_actions"("actor_id");

ALTER TABLE "course_moderation_actions"
  ADD CONSTRAINT "course_moderation_actions_course_id_fkey"
  FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
