-- CreateTable
CREATE TABLE IF NOT EXISTS "admin_capability_grants" (
    "id" TEXT NOT NULL,
    "grantee_id" TEXT NOT NULL,
    "capability" TEXT NOT NULL,
    "scope" TEXT NOT NULL DEFAULT 'GLOBAL',
    "valid_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3),
    "revoked_at" TIMESTAMP(3),
    "revoked_by" TEXT,
    "granted_by" TEXT NOT NULL,
    "approval_ref" TEXT NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_capability_grants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "admin_reauth_proofs" (
    "id" TEXT NOT NULL,
    "actor_id" TEXT NOT NULL,
    "session_id" TEXT,
    "operation" TEXT NOT NULL,
    "target_id" TEXT NOT NULL,
    "payload_hash" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_reauth_proofs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "admin_capability_grants_grantee_id_capability_revoked_at_idx" ON "admin_capability_grants"("grantee_id", "capability", "revoked_at");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "admin_capability_grants_expires_at_idx" ON "admin_capability_grants"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "admin_reauth_proofs_token_hash_key" ON "admin_reauth_proofs"("token_hash");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "admin_reauth_proofs_actor_id_operation_expires_at_idx" ON "admin_reauth_proofs"("actor_id", "operation", "expires_at");

-- AddForeignKey
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admin_capability_grants_grantee_id_fkey') THEN
    ALTER TABLE "admin_capability_grants" ADD CONSTRAINT "admin_capability_grants_grantee_id_fkey" FOREIGN KEY ("grantee_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'admin_reauth_proofs_actor_id_fkey') THEN
    ALTER TABLE "admin_reauth_proofs" ADD CONSTRAINT "admin_reauth_proofs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
  END IF;
END $$;
