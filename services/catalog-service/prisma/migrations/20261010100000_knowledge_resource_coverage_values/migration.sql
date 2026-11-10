ALTER TABLE "knowledge_resource_mappings"
DROP CONSTRAINT "knowledge_resource_mappings_coverage_check";

ALTER TABLE "knowledge_resource_mappings"
ADD CONSTRAINT "knowledge_resource_mappings_coverage_check"
CHECK ("coverage" IN ('FULL', 'PARTIAL', 'CONTEXT', 'COMPREHENSIVE'));
