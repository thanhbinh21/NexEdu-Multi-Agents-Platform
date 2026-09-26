DROP INDEX IF EXISTS "certificates_completion_decision_id_key";

CREATE INDEX IF NOT EXISTS "certificates_completion_decision_id_idx"
ON "certificates"("completion_decision_id");
