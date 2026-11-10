CREATE TABLE "course_metadata_proposals" (
  "id" TEXT NOT NULL,
  "course_id" TEXT NOT NULL,
  "actor_id" TEXT NOT NULL,
  "base_draft_revision" INTEGER NOT NULL,
  "source_hash" TEXT NOT NULL,
  "source_context" TEXT NOT NULL,
  "targets" JSONB NOT NULL,
  "base_values" JSONB NOT NULL,
  "patch" JSONB NOT NULL,
  "mode" TEXT NOT NULL,
  "model" TEXT NOT NULL,
  "prompt_version" TEXT NOT NULL,
  "schema_version" TEXT NOT NULL,
  "usage" JSONB NOT NULL DEFAULT '{}',
  "status" TEXT NOT NULL DEFAULT 'PROPOSED',
  "selected_targets" JSONB,
  "applied_draft_revision" INTEGER,
  "applied_at" TIMESTAMP(3),
  "rejected_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "course_metadata_proposals_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "course_metadata_proposals_status_check" CHECK ("status" IN ('PROPOSED', 'APPLIED', 'REJECTED')),
  CONSTRAINT "course_metadata_proposals_course_id_fkey" FOREIGN KEY ("course_id")
    REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE INDEX "course_metadata_proposals_course_id_created_at_idx"
  ON "course_metadata_proposals"("course_id", "created_at");
CREATE INDEX "course_metadata_proposals_actor_id_status_created_at_idx"
  ON "course_metadata_proposals"("actor_id", "status", "created_at");
