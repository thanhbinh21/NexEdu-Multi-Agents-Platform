ALTER TABLE "personal_roadmap_proposals"
  ALTER COLUMN "source_roadmap_id" DROP NOT NULL,
  ALTER COLUMN "source_fingerprint" DROP NOT NULL;
