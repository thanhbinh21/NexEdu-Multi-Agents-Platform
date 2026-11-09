-- Allow the existing creator mapping review workflow's request-changes state.
ALTER TABLE "knowledge_resource_mappings"
  DROP CONSTRAINT IF EXISTS "knowledge_resource_mappings_status_check";

ALTER TABLE "knowledge_resource_mappings"
  ADD CONSTRAINT "knowledge_resource_mappings_status_check"
  CHECK ("status" IN ('PROPOSED', 'APPROVED', 'CHANGES_REQUESTED', 'REJECTED', 'WITHDRAWN'));
