CREATE TABLE "creator_credentials" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'ACTIVE',
  "version" INTEGER NOT NULL DEFAULT 1,
  "policy_version" TEXT NOT NULL DEFAULT 'platform-governance.v1',
  "reason" TEXT,
  "effective_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "reviewed_by" TEXT,
  "appeal_status" TEXT NOT NULL DEFAULT 'NONE',
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "creator_credentials_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "creator_credential_decisions" (
  "id" TEXT NOT NULL,
  "credential_id" TEXT NOT NULL,
  "command_id" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "action" TEXT NOT NULL,
  "from_status" TEXT NOT NULL,
  "to_status" TEXT NOT NULL,
  "actor_id" TEXT NOT NULL,
  "actor_role" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "policy_version" TEXT NOT NULL,
  "trace_id" TEXT,
  "evidence_hash" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "creator_credential_decisions_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "creator_credentials_user_id_key" ON "creator_credentials"("user_id");
CREATE INDEX "creator_credentials_status_idx" ON "creator_credentials"("status");
CREATE INDEX "creator_credentials_effective_at_idx" ON "creator_credentials"("effective_at");
CREATE UNIQUE INDEX "creator_credential_decisions_command_id_key" ON "creator_credential_decisions"("command_id");
CREATE UNIQUE INDEX "creator_credential_decisions_idempotency_key_key" ON "creator_credential_decisions"("idempotency_key");
CREATE INDEX "creator_credential_decisions_credential_id_created_at_idx" ON "creator_credential_decisions"("credential_id", "created_at" DESC);
CREATE INDEX "creator_credential_decisions_action_created_at_idx" ON "creator_credential_decisions"("action", "created_at" DESC);

ALTER TABLE "creator_credentials"
  ADD CONSTRAINT "creator_credentials_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

ALTER TABLE "creator_credential_decisions"
  ADD CONSTRAINT "creator_credential_decisions_credential_id_fkey"
  FOREIGN KEY ("credential_id") REFERENCES "creator_credentials"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

INSERT INTO "creator_credentials" ("id", "user_id", "status", "version", "policy_version", "effective_at", "created_at", "updated_at")
SELECT gen_random_uuid()::text, u."id",
  CASE WHEN u."status" = 'SUSPENDED' THEN 'SUSPENDED' WHEN u."status" = 'BANNED' THEN 'REVOKED' ELSE 'ACTIVE' END,
  1, 'platform-governance.v1', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM "users" u
WHERE u."role" IN ('CREATOR', 'INSTRUCTOR')
  AND EXISTS (
    SELECT 1 FROM "instructor_requests" ir
    WHERE ir."user_id" = u."id" AND ir."request_type" = 'APPLICATION' AND ir."status" = 'approved'
  )
ON CONFLICT ("user_id") DO NOTHING;
