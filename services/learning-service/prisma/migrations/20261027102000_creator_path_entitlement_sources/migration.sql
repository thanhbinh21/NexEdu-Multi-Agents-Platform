ALTER TABLE "enrollments"
  ALTER COLUMN "order_id" DROP NOT NULL;

CREATE TABLE "enrollment_entitlement_sources" (
  "id" TEXT NOT NULL,
  "enrollment_id" TEXT NOT NULL,
  "source_type" TEXT NOT NULL,
  "source_id" TEXT NOT NULL,
  "source_line_id" TEXT NOT NULL,
  "course_version_id" TEXT,
  "granted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "revoked_at" TIMESTAMP(3),
  "revocation_reason" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "enrollment_entitlement_sources_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "enrollment_entitlement_sources_enrollment_id_fkey"
    FOREIGN KEY ("enrollment_id") REFERENCES "enrollments"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "enrollment_entitlement_sources_source_type_source_id_source_line_id_key"
  ON "enrollment_entitlement_sources"("source_type", "source_id", "source_line_id");
CREATE INDEX "enrollment_entitlement_sources_enrollment_id_revoked_at_idx"
  ON "enrollment_entitlement_sources"("enrollment_id", "revoked_at");
CREATE INDEX "enrollment_entitlement_sources_source_type_source_id_idx"
  ON "enrollment_entitlement_sources"("source_type", "source_id");

CREATE TABLE "creator_path_enrollment_manifests" (
  "id" TEXT NOT NULL,
  "request_key" TEXT NOT NULL,
  "request_hash" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "path_id" TEXT NOT NULL,
  "path_revision" INTEGER NOT NULL,
  "path_fingerprint" TEXT NOT NULL,
  "source_order_id" TEXT,
  "manifest" JSONB NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "creator_path_enrollment_manifests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "creator_path_enrollment_manifests_request_key_key"
  ON "creator_path_enrollment_manifests"("request_key");
CREATE UNIQUE INDEX "creator_path_enrollment_manifests_source_order_id_key"
  ON "creator_path_enrollment_manifests"("source_order_id");
CREATE INDEX "creator_path_enrollment_manifests_user_id_created_at_idx"
  ON "creator_path_enrollment_manifests"("user_id", "created_at" DESC);
CREATE INDEX "creator_path_enrollment_manifests_path_id_created_at_idx"
  ON "creator_path_enrollment_manifests"("path_id", "created_at" DESC);
