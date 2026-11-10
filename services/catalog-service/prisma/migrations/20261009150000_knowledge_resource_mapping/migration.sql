CREATE TABLE "knowledge_resource_mappings" (
    "id" TEXT NOT NULL,
    "course_id" TEXT NOT NULL,
    "course_version_id" TEXT NOT NULL,
    "creator_id" TEXT NOT NULL,
    "source_kind" TEXT NOT NULL,
    "source_key" TEXT NOT NULL,
    "section_version_id" TEXT,
    "lesson_version_id" TEXT,
    "resource_key" TEXT,
    "target_node_id" TEXT NOT NULL,
    "target_kind" TEXT NOT NULL,
    "coverage" TEXT NOT NULL,
    "context" TEXT NOT NULL,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "status" TEXT NOT NULL DEFAULT 'PROPOSED',
    "review_reason" TEXT,
    "reviewed_by" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "knowledge_resource_mappings_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "knowledge_resource_mappings_source_check" CHECK (
      ("source_kind" = 'COURSE' AND "section_version_id" IS NULL AND "lesson_version_id" IS NULL AND "resource_key" IS NULL) OR
      ("source_kind" = 'SECTION' AND "section_version_id" IS NOT NULL AND "lesson_version_id" IS NULL AND "resource_key" IS NULL) OR
      ("source_kind" = 'LESSON' AND "section_version_id" IS NULL AND "lesson_version_id" IS NOT NULL AND "resource_key" IS NULL) OR
      ("source_kind" = 'RESOURCE' AND "section_version_id" IS NULL AND "lesson_version_id" IS NULL AND "resource_key" IS NOT NULL)
    ),
    CONSTRAINT "knowledge_resource_mappings_target_check" CHECK ("target_kind" IN ('MODULE', 'UNIT')),
    CONSTRAINT "knowledge_resource_mappings_coverage_check" CHECK ("coverage" IN ('PARTIAL', 'COMPREHENSIVE')),
    CONSTRAINT "knowledge_resource_mappings_status_check" CHECK ("status" IN ('PROPOSED', 'APPROVED', 'REJECTED', 'WITHDRAWN')),
    CONSTRAINT "knowledge_resource_mappings_revision_check" CHECK ("revision" > 0),
    CONSTRAINT "knowledge_resource_mappings_context_check" CHECK (length(btrim("context")) > 0),
    CONSTRAINT "knowledge_resource_mappings_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "knowledge_resource_mappings_course_version_id_fkey" FOREIGN KEY ("course_version_id") REFERENCES "course_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "knowledge_resource_mappings_section_version_id_fkey" FOREIGN KEY ("section_version_id") REFERENCES "section_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "knowledge_resource_mappings_lesson_version_id_fkey" FOREIGN KEY ("lesson_version_id") REFERENCES "lesson_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "knowledge_resource_mappings_target_node_id_fkey" FOREIGN KEY ("target_node_id") REFERENCES "knowledge_nodes"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "knowledge_resource_mappings_target_node_id_source_key_key"
ON "knowledge_resource_mappings"("target_node_id", "source_key");
CREATE INDEX "knowledge_resource_mappings_creator_id_course_version_id_status_idx"
ON "knowledge_resource_mappings"("creator_id", "course_version_id", "status");
CREATE INDEX "knowledge_resource_mappings_target_node_id_status_idx"
ON "knowledge_resource_mappings"("target_node_id", "status");
