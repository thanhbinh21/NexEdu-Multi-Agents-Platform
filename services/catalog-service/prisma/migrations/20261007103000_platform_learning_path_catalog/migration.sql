-- Platform-owned Learning Path manifests are versioned independently from
-- legacy Course-backed paths. Exact pack/Unit references live in composition.
CREATE TABLE "platform_learning_paths" (
  "id" TEXT NOT NULL,
  "key" TEXT NOT NULL,
  "owner_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "platform_learning_paths_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "platform_learning_paths_key_key" ON "platform_learning_paths"("key");

CREATE TABLE "platform_learning_path_versions" (
  "id" TEXT NOT NULL,
  "path_id" TEXT NOT NULL,
  "version" INTEGER NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'DRAFT',
  "owner_id" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "title_vi" TEXT,
  "description" TEXT NOT NULL,
  "aliases" JSONB NOT NULL DEFAULT '[]',
  "audience" JSONB NOT NULL DEFAULT '[]',
  "prerequisites" JSONB NOT NULL DEFAULT '[]',
  "outcomes" JSONB NOT NULL DEFAULT '[]',
  "technology_keys" JSONB NOT NULL DEFAULT '[]',
  "coverage" JSONB NOT NULL DEFAULT '{}',
  "composition" JSONB NOT NULL DEFAULT '{}',
  "content_hash" TEXT,
  "review_status" TEXT NOT NULL DEFAULT 'PENDING',
  "reviewed_by" TEXT,
  "reviewed_at" TIMESTAMP(3),
  "review_note" TEXT,
  "review_content_hash" TEXT,
  "lifecycle_notice" TEXT,
  "replacement_version_id" TEXT,
  "published_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "platform_learning_path_versions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "platform_learning_path_versions_path_id_fkey"
    FOREIGN KEY ("path_id") REFERENCES "platform_learning_paths"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "platform_learning_path_versions_replacement_version_id_fkey"
    FOREIGN KEY ("replacement_version_id") REFERENCES "platform_learning_path_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "platform_learning_path_versions_positive_version_check" CHECK ("version" > 0),
  CONSTRAINT "platform_learning_path_versions_status_check" CHECK ("status" IN ('DRAFT', 'PUBLISHED', 'RETIRED', 'WITHDRAWN')),
  CONSTRAINT "platform_learning_path_versions_review_status_check" CHECK ("review_status" IN ('PENDING', 'APPROVED', 'REJECTED'))
);
CREATE UNIQUE INDEX "platform_learning_path_versions_path_id_version_key"
  ON "platform_learning_path_versions"("path_id", "version");
CREATE INDEX "platform_learning_path_versions_status_published_at_idx"
  ON "platform_learning_path_versions"("status", "published_at");
CREATE INDEX "platform_learning_path_versions_replacement_version_id_idx"
  ON "platform_learning_path_versions"("replacement_version_id");

CREATE FUNCTION "protect_published_learning_path_version"() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD."status" <> 'DRAFT' THEN
      RAISE EXCEPTION 'Published Learning Path versions are immutable';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD."status" <> 'DRAFT' AND (
    NEW."path_id" IS DISTINCT FROM OLD."path_id" OR
    NEW."version" IS DISTINCT FROM OLD."version" OR
    NEW."owner_id" IS DISTINCT FROM OLD."owner_id" OR
    NEW."title" IS DISTINCT FROM OLD."title" OR
    NEW."title_vi" IS DISTINCT FROM OLD."title_vi" OR
    NEW."description" IS DISTINCT FROM OLD."description" OR
    NEW."aliases" IS DISTINCT FROM OLD."aliases" OR
    NEW."audience" IS DISTINCT FROM OLD."audience" OR
    NEW."prerequisites" IS DISTINCT FROM OLD."prerequisites" OR
    NEW."outcomes" IS DISTINCT FROM OLD."outcomes" OR
    NEW."technology_keys" IS DISTINCT FROM OLD."technology_keys" OR
    NEW."coverage" IS DISTINCT FROM OLD."coverage" OR
    NEW."composition" IS DISTINCT FROM OLD."composition" OR
    NEW."content_hash" IS DISTINCT FROM OLD."content_hash" OR
    NEW."review_status" IS DISTINCT FROM OLD."review_status" OR
    NEW."reviewed_by" IS DISTINCT FROM OLD."reviewed_by" OR
    NEW."reviewed_at" IS DISTINCT FROM OLD."reviewed_at" OR
    NEW."review_note" IS DISTINCT FROM OLD."review_note" OR
    NEW."review_content_hash" IS DISTINCT FROM OLD."review_content_hash" OR
    NEW."published_at" IS DISTINCT FROM OLD."published_at" OR
    (NEW."lifecycle_notice" IS DISTINCT FROM OLD."lifecycle_notice" AND NOT (OLD."status" = 'PUBLISHED' AND NEW."status" = 'WITHDRAWN')) OR
    (NEW."replacement_version_id" IS DISTINCT FROM OLD."replacement_version_id" AND NOT (OLD."status" = 'PUBLISHED' AND NEW."status" IN ('RETIRED', 'WITHDRAWN'))) OR
    (NEW."status" IS DISTINCT FROM OLD."status" AND NEW."status" NOT IN ('RETIRED', 'WITHDRAWN'))
  ) THEN
    RAISE EXCEPTION 'Published Learning Path versions are immutable';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER "platform_learning_path_versions_immutable"
  BEFORE UPDATE OR DELETE ON "platform_learning_path_versions"
  FOR EACH ROW EXECUTE FUNCTION "protect_published_learning_path_version"();

-- Singleton/partitioned owner-token lease rows make ingestion coordination
-- independent of pooled-session advisory-lock behavior.
CREATE TABLE "technology_ingestion_leases" (
  "key" TEXT NOT NULL,
  "owner_token" TEXT NOT NULL,
  "lease_until" TIMESTAMP(3) NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "technology_ingestion_leases_pkey" PRIMARY KEY ("key")
);
