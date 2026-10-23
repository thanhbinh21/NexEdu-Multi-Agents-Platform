-- Extend the existing lifecycle for durable provider dispatch reservations.
-- Existing mock proposals, command receipts and published versions are preserved.
ALTER TABLE "course_metadata_proposals"
  DROP CONSTRAINT "course_metadata_proposals_status_check",
  ADD CONSTRAINT "course_metadata_proposals_status_check"
    CHECK ("status" IN ('GENERATING', 'FAILED', 'PROPOSED', 'APPLIED', 'REJECTED'));

CREATE INDEX "course_metadata_proposals_actor_mode_created_at_idx"
  ON "course_metadata_proposals"("actor_id", "mode", "created_at");
