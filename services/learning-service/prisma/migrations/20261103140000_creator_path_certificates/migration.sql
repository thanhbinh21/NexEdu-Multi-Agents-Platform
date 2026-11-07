CREATE TYPE "CertificateType" AS ENUM ('COURSE', 'CREATOR_PATH');

ALTER TABLE "certificates"
  ADD COLUMN "certificate_type" "CertificateType" NOT NULL DEFAULT 'COURSE',
  ADD COLUMN "creator_path_enrollment_manifest_id" TEXT,
  ADD COLUMN "creator_path_id" TEXT,
  ADD COLUMN "creator_path_revision" INTEGER,
  ADD COLUMN "creator_path_fingerprint" TEXT,
  ADD COLUMN "creator_path_slug" TEXT,
  ADD COLUMN "completion_evidence_hash" TEXT,
  ADD COLUMN "completion_evidence" JSONB;

ALTER TABLE "certificates"
  ALTER COLUMN "course_id" DROP NOT NULL,
  ALTER COLUMN "course_version_id" DROP NOT NULL,
  ALTER COLUMN "enrollment_id" DROP NOT NULL,
  ALTER COLUMN "completion_decision_id" DROP NOT NULL;

CREATE INDEX "certificates_creator_path_id_creator_path_revision_idx"
  ON "certificates"("creator_path_id", "creator_path_revision");

CREATE UNIQUE INDEX "certificates_user_id_creator_path_id_creator_path_revision_key"
  ON "certificates"("user_id", "creator_path_id", "creator_path_revision");

ALTER TABLE "certificates"
  ADD CONSTRAINT "certificates_creator_path_enrollment_manifest_id_fkey"
  FOREIGN KEY ("creator_path_enrollment_manifest_id")
  REFERENCES "creator_path_enrollment_manifests"("id")
  ON DELETE RESTRICT ON UPDATE CASCADE;
