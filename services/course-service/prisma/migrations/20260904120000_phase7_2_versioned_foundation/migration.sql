-- Phase 7.2: versioned skill language and version-pinned curated paths.
-- Additive migration. Legacy taxonomy/path tables remain available to existing clients.
CREATE TABLE "skill_frameworks" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "owner_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "skill_frameworks_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "skill_frameworks_key_key" ON "skill_frameworks"("key");
CREATE INDEX "skill_frameworks_owner_id_idx" ON "skill_frameworks"("owner_id");

CREATE TABLE "skill_framework_versions" (
  "id" TEXT NOT NULL,
  "framework_id" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "owner_id" TEXT NOT NULL,
  "published_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "skill_framework_versions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "skill_framework_versions_framework_id_fkey" FOREIGN KEY ("framework_id") REFERENCES "skill_frameworks"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "skill_framework_versions_framework_id_version_key" ON "skill_framework_versions"("framework_id", "version");
CREATE INDEX "skill_framework_versions_status_published_at_idx" ON "skill_framework_versions"("status", "published_at");

CREATE TABLE "skill_definitions" (
  "id" TEXT NOT NULL,
  "framework_version_id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "external_uri" TEXT,
  "order" INTEGER NOT NULL DEFAULT 0,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "skill_definitions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "skill_definitions_framework_version_id_fkey" FOREIGN KEY ("framework_version_id") REFERENCES "skill_framework_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "skill_definitions_framework_version_id_key_key" ON "skill_definitions"("framework_version_id", "key");
CREATE INDEX "skill_definitions_key_idx" ON "skill_definitions"("key");

CREATE TABLE "skill_level_descriptors" (
  "id" TEXT NOT NULL,
  "skill_id" TEXT NOT NULL,
  "level" INTEGER NOT NULL,
  "label" TEXT NOT NULL,
  "behavior" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "skill_level_descriptors_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "skill_level_descriptors_skill_id_fkey" FOREIGN KEY ("skill_id") REFERENCES "skill_definitions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "skill_level_descriptors_skill_id_level_key" ON "skill_level_descriptors"("skill_id", "level");

CREATE TABLE "skill_associations" (
  "id" TEXT NOT NULL,
  "framework_version_id" TEXT NOT NULL,
  "from_skill_id" TEXT NOT NULL,
  "to_skill_id" TEXT NOT NULL,
  "relation_type" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "skill_associations_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "skill_associations_framework_version_id_fkey" FOREIGN KEY ("framework_version_id") REFERENCES "skill_framework_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "skill_associations_from_skill_id_fkey" FOREIGN KEY ("from_skill_id") REFERENCES "skill_definitions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "skill_associations_to_skill_id_fkey" FOREIGN KEY ("to_skill_id") REFERENCES "skill_definitions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "skill_associations_framework_version_id_from_skill_id_to_skill_id_relation_type_key" ON "skill_associations"("framework_version_id", "from_skill_id", "to_skill_id", "relation_type");
CREATE INDEX "skill_associations_framework_version_id_relation_type_idx" ON "skill_associations"("framework_version_id", "relation_type");

CREATE TABLE "course_skill_version_mappings" (
  "id" TEXT NOT NULL,
  "course_id" TEXT NOT NULL,
  "skill_definition_id" TEXT NOT NULL,
  "relation_type" TEXT NOT NULL,
  "level" INTEGER,
  "evidence_types" JSONB NOT NULL DEFAULT '[]',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "course_skill_version_mappings_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "course_skill_version_mappings_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "course_skill_version_mappings_skill_definition_id_fkey" FOREIGN KEY ("skill_definition_id") REFERENCES "skill_definitions"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "course_skill_version_mappings_course_id_skill_definition_id_relation_type_key" ON "course_skill_version_mappings"("course_id", "skill_definition_id", "relation_type");
CREATE INDEX "course_skill_version_mappings_skill_definition_id_relation_type_idx" ON "course_skill_version_mappings"("skill_definition_id", "relation_type");

CREATE TABLE "learning_path_versions" (
  "id" TEXT NOT NULL,
  "path_key" TEXT NOT NULL,
  "framework_version_id" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "goal_id" TEXT NOT NULL,
  "topic_key" TEXT,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "owner_id" TEXT NOT NULL,
  "published_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "learning_path_versions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "learning_path_versions_framework_version_id_fkey" FOREIGN KEY ("framework_version_id") REFERENCES "skill_framework_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "learning_path_versions_path_key_version_key" ON "learning_path_versions"("path_key", "version");
CREATE INDEX "learning_path_versions_goal_id_status_idx" ON "learning_path_versions"("goal_id", "status");
CREATE INDEX "learning_path_versions_topic_key_status_idx" ON "learning_path_versions"("topic_key", "status");

CREATE TABLE "learning_path_version_items" (
  "id" TEXT NOT NULL,
  "path_version_id" TEXT NOT NULL,
  "course_id" TEXT NOT NULL,
  "course_version_id" TEXT,
  "order" INTEGER NOT NULL DEFAULT 0,
  "purpose" TEXT,
  "skill_keys" JSONB NOT NULL DEFAULT '[]',
  "prerequisite_keys" JSONB NOT NULL DEFAULT '[]',
  "outcomes" JSONB NOT NULL DEFAULT '[]',
  "evidence_mapping" JSONB NOT NULL DEFAULT '[]',
  "estimated_minutes" INTEGER NOT NULL DEFAULT 30,
  CONSTRAINT "learning_path_version_items_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "learning_path_version_items_path_version_id_fkey" FOREIGN KEY ("path_version_id") REFERENCES "learning_path_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "learning_path_version_items_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "learning_path_version_items_course_version_id_fkey" FOREIGN KEY ("course_version_id") REFERENCES "course_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "learning_path_version_items_path_version_id_order_key" ON "learning_path_version_items"("path_version_id", "order");
CREATE INDEX "learning_path_version_items_course_id_idx" ON "learning_path_version_items"("course_id");
CREATE INDEX "learning_path_version_items_course_version_id_idx" ON "learning_path_version_items"("course_version_id");
