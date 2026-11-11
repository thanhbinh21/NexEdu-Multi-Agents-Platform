ALTER TABLE "ai_runtime_authorities"
  ADD COLUMN "background_transport_lane" TEXT NOT NULL DEFAULT 'DATABASE',
  ADD CONSTRAINT "ai_runtime_authority_background_transport_lane"
    CHECK ("background_transport_lane" IN ('DATABASE', 'KAFKA'));
