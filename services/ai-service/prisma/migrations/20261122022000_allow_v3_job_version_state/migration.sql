ALTER TABLE "ai_agent_job_outbox" DROP CONSTRAINT IF EXISTS "ai_job_version_state";

ALTER TABLE "ai_agent_job_outbox"
  ADD CONSTRAINT "ai_job_version_state" CHECK (
    ("schema_version" = 1 AND "delivery_state" IS NULL)
    OR ("schema_version" IN (2, 3) AND "status" = ('V' || "schema_version"::text) AND "delivery_state" IS NOT NULL
      AND "delivery_state" IN ('PENDING', 'CLAIMED', 'DELIVERED', 'RETRY_WAIT', 'DEAD_LETTER', 'COMPLETE'))
  );
