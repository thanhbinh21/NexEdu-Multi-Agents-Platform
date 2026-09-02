-- Additive parity repair for certificate template models present in the
-- current schema but absent from the historical migration chain.
CREATE TABLE IF NOT EXISTS "certificate_templates" (
  "id" TEXT NOT NULL,
  "instructor_id" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "description" TEXT,
  "preview_url" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "certificate_templates_pkey" PRIMARY KEY ("id")
);
CREATE TABLE IF NOT EXISTS "course_certificate_templates" (
  "id" TEXT NOT NULL,
  "course_id" TEXT NOT NULL,
  "template_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "course_certificate_templates_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "certificate_templates_instructor_id_idx"
  ON "certificate_templates"("instructor_id");
CREATE INDEX IF NOT EXISTS "course_certificate_templates_template_id_idx"
  ON "course_certificate_templates"("template_id");
CREATE UNIQUE INDEX IF NOT EXISTS "course_certificate_templates_course_id_template_id_key"
  ON "course_certificate_templates"("course_id", "template_id");
DO $$ BEGIN
  ALTER TABLE "course_certificate_templates" ADD CONSTRAINT "course_certificate_templates_course_id_fkey"
    FOREIGN KEY ("course_id") REFERENCES "courses"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER TABLE "course_certificate_templates" ADD CONSTRAINT "course_certificate_templates_template_id_fkey"
    FOREIGN KEY ("template_id") REFERENCES "certificate_templates"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
