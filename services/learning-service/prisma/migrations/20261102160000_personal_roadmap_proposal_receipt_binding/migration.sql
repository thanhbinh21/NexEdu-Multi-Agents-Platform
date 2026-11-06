ALTER TABLE "personal_roadmap_proposals"
ADD COLUMN "confirmed_command_id" TEXT,
ADD COLUMN "confirmed_payload_hash" TEXT;

CREATE UNIQUE INDEX "personal_roadmap_proposals_owner_id_confirmed_command_id_key"
ON "personal_roadmap_proposals"("owner_id", "confirmed_command_id");
