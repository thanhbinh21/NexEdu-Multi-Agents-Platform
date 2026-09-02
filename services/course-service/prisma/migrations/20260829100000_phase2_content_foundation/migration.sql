-- Phase 2 content foundation: skill taxonomy, curated paths and freshness metadata.
CREATE TABLE "skill_domains" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "skill_domains_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "skill_domains_key_key" ON "skill_domains"("key");

CREATE TABLE "skills" (
  "id" TEXT NOT NULL,
  "domain_id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "prerequisite_keys" JSONB NOT NULL DEFAULT '[]',
  "order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "skills_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "skills_domain_id_fkey" FOREIGN KEY ("domain_id") REFERENCES "skill_domains"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "skills_key_key" ON "skills"("key");
CREATE INDEX "skills_domain_id_order_idx" ON "skills"("domain_id", "order");

CREATE TABLE "course_skills" (
  "id" TEXT NOT NULL,
  "course_id" TEXT NOT NULL,
  "skill_id" TEXT NOT NULL,
  "relation_type" TEXT NOT NULL,
  "level" TEXT,
  "evidence_types" JSONB NOT NULL DEFAULT '[]',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "course_skills_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "course_skills_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "course_skills_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skills"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "course_skills_course_id_skill_id_relation_type_key" ON "course_skills"("course_id", "skill_id", "relation_type");
CREATE INDEX "course_skills_skill_id_relation_type_idx" ON "course_skills"("skill_id", "relation_type");

CREATE TABLE "learning_paths" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "goal_id" TEXT NOT NULL,
  "topic_key" TEXT,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "version" INTEGER NOT NULL DEFAULT 1,
  "owner_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "learning_paths_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "learning_paths_key_key" ON "learning_paths"("key");
CREATE INDEX "learning_paths_goal_id_status_idx" ON "learning_paths"("goal_id", "status");
CREATE INDEX "learning_paths_topic_key_status_idx" ON "learning_paths"("topic_key", "status");

CREATE TABLE "learning_path_items" (
  "id" TEXT NOT NULL,
  "path_id" TEXT NOT NULL,
  "course_id" TEXT NOT NULL,
  "order" INTEGER NOT NULL DEFAULT 0,
  "purpose" TEXT,
  "skill_keys" JSONB NOT NULL DEFAULT '[]',
  "prerequisite_keys" JSONB NOT NULL DEFAULT '[]',
  "outcomes" JSONB NOT NULL DEFAULT '[]',
  "evidence_mapping" JSONB NOT NULL DEFAULT '[]',
  CONSTRAINT "learning_path_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "learning_path_items_path_id_fkey" FOREIGN KEY ("path_id") REFERENCES "learning_paths"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "learning_path_items_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "learning_path_items_path_id_order_key" ON "learning_path_items"("path_id", "order");
CREATE INDEX "learning_path_items_course_id_idx" ON "learning_path_items"("course_id");

CREATE TABLE "content_freshness_records" (
  "id" TEXT NOT NULL,
  "course_id" TEXT,
  "lesson_id" TEXT,
  "technology_version" TEXT,
  "last_reviewed_at" TIMESTAMP(3),
  "owner_id" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'UNKNOWN',
  "change_note" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "content_freshness_records_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "content_freshness_records_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "content_freshness_records_lesson_id_fkey" FOREIGN KEY ("lesson_id") REFERENCES "lessons"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "content_freshness_records_course_id_lesson_id_key" ON "content_freshness_records"("course_id", "lesson_id");
CREATE INDEX "content_freshness_records_status_last_reviewed_at_idx" ON "content_freshness_records"("status", "last_reviewed_at");
CREATE INDEX "content_freshness_records_owner_id_idx" ON "content_freshness_records"("owner_id");
