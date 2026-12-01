ALTER TABLE "users" ADD COLUMN "ai_access_revision" INTEGER NOT NULL DEFAULT 0;

CREATE TYPE "AiAccessGrantStatus" AS ENUM ('ACTIVE', 'REVOKED', 'PENDING');

CREATE TABLE "ai_access_grants" (
  "id" TEXT NOT NULL,
  "normalized_email" TEXT NOT NULL,
  "canonical_user_id" TEXT,
  "capability_key" TEXT NOT NULL,
  "status" "AiAccessGrantStatus" NOT NULL DEFAULT 'PENDING',
  "revision" INTEGER NOT NULL DEFAULT 1,
  "created_by" TEXT NOT NULL,
  "updated_by" TEXT NOT NULL,
  "reason" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ai_access_grants_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ai_access_grants_email_capability_key" ON "ai_access_grants"("normalized_email", "capability_key");
CREATE UNIQUE INDEX "ai_access_grants_bound_user_capability_key" ON "ai_access_grants"("canonical_user_id", "capability_key") WHERE "canonical_user_id" IS NOT NULL AND "status" = 'ACTIVE';
CREATE INDEX "ai_access_grants_canonical_user_id_status_idx" ON "ai_access_grants"("canonical_user_id", "status");
CREATE INDEX "ai_access_grants_normalized_email_status_idx" ON "ai_access_grants"("normalized_email", "status");

CREATE TABLE "ai_access_mutations" (
  "id" TEXT NOT NULL,
  "idempotency_key" TEXT NOT NULL,
  "request_hash" TEXT NOT NULL,
  "response" JSONB NOT NULL,
  "actor_id" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_access_mutations_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ai_access_mutations_idempotency_key_key" ON "ai_access_mutations"("idempotency_key");
CREATE INDEX "ai_access_mutations_actor_id_created_at_idx" ON "ai_access_mutations"("actor_id", "created_at" DESC);