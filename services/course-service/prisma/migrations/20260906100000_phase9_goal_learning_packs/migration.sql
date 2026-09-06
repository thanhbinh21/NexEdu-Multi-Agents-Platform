-- Phase 9: versioned goal packs and direct learning units.
-- Additive migration. Learner evidence and entitlement remain in learning_db.
CREATE TABLE "goal_learning_packs" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "owner_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "goal_learning_packs_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "goal_learning_packs_key_key" ON "goal_learning_packs"("key");
CREATE INDEX "goal_learning_packs_owner_id_idx" ON "goal_learning_packs"("owner_id");

CREATE TABLE "goal_learning_pack_versions" (
  "id" TEXT NOT NULL,
  "pack_id" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "goal_id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "description" TEXT,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "target_claims" JSONB NOT NULL DEFAULT '[]',
  "prerequisites" JSONB NOT NULL DEFAULT '[]',
  "source_references" JSONB NOT NULL DEFAULT '[]',
  "owner_id" TEXT NOT NULL,
  "published_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "goal_learning_pack_versions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "goal_learning_pack_versions_pack_id_fkey" FOREIGN KEY ("pack_id") REFERENCES "goal_learning_packs"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "goal_learning_pack_versions_pack_id_version_key" ON "goal_learning_pack_versions"("pack_id", "version");
CREATE INDEX "goal_learning_pack_versions_goal_id_status_idx" ON "goal_learning_pack_versions"("goal_id", "status");
CREATE INDEX "goal_learning_pack_versions_status_published_at_idx" ON "goal_learning_pack_versions"("status", "published_at");

CREATE TABLE "learning_units" (
  "id" TEXT NOT NULL,
  "pack_version_id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "order" INTEGER NOT NULL DEFAULT 0,
  "concept_key" TEXT NOT NULL,
  "summary" TEXT NOT NULL,
  "mental_model" TEXT NOT NULL,
  "examples" JSONB NOT NULL DEFAULT '[]',
  "counterexamples" JSONB NOT NULL DEFAULT '[]',
  "misconceptions" JSONB NOT NULL DEFAULT '[]',
  "tradeoffs" JSONB NOT NULL DEFAULT '[]',
  "verification_cues" JSONB NOT NULL DEFAULT '[]',
  "prerequisite_keys" JSONB NOT NULL DEFAULT '[]',
  "assessment_blueprint" JSONB NOT NULL DEFAULT '{}',
  "source_references" JSONB NOT NULL DEFAULT '[]',
  "freshness_at" TIMESTAMP(3),
  "estimated_minutes" INTEGER NOT NULL DEFAULT 15,
  "course_id" TEXT,
  "course_version_id" TEXT,
  "lesson_version_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "learning_units_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "learning_units_pack_version_id_fkey" FOREIGN KEY ("pack_version_id") REFERENCES "goal_learning_pack_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "learning_units_course_id_fkey" FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "learning_units_course_version_id_fkey" FOREIGN KEY ("course_version_id") REFERENCES "course_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "learning_units_lesson_version_id_fkey" FOREIGN KEY ("lesson_version_id") REFERENCES "lesson_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "learning_units_pack_version_id_key_key" ON "learning_units"("pack_version_id", "key");
CREATE UNIQUE INDEX "learning_units_pack_version_id_order_key" ON "learning_units"("pack_version_id", "order");
CREATE INDEX "learning_units_course_id_idx" ON "learning_units"("course_id");
CREATE INDEX "learning_units_course_version_id_idx" ON "learning_units"("course_version_id");
CREATE INDEX "learning_units_lesson_version_id_idx" ON "learning_units"("lesson_version_id");
