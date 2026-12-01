CREATE TABLE "ai_governance_config" (
  "id" TEXT NOT NULL DEFAULT 'ai', "revision" INTEGER NOT NULL DEFAULT 0,
  "config" JSONB NOT NULL, "updated_by" TEXT NOT NULL, "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ai_governance_config_pkey" PRIMARY KEY ("id")
);
CREATE TABLE "ai_governance_revisions" (
  "id" TEXT NOT NULL, "actor_id" TEXT NOT NULL, "idempotency_key" TEXT NOT NULL,
  "request_hash" TEXT NOT NULL, "reason" TEXT NOT NULL, "revision" INTEGER NOT NULL,
  "before" JSONB NOT NULL, "after" JSONB NOT NULL, "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ai_governance_revisions_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX "ai_governance_revisions_revision_key" ON "ai_governance_revisions"("revision");
CREATE UNIQUE INDEX "ai_governance_revisions_actor_id_idempotency_key_key" ON "ai_governance_revisions"("actor_id", "idempotency_key");
CREATE INDEX "ai_provider_requests_created_at_capability_idx" ON "ai_provider_requests"("created_at", "capability");
