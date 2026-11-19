CREATE TABLE "ai_workspace_drafts" (
  "id" UUID NOT NULL DEFAULT gen_random_uuid(),
  "ownerId" TEXT NOT NULL,
  "mode" TEXT NOT NULL,
  "revision" INTEGER NOT NULL DEFAULT 1,
  "content" JSONB,
  "lastRequestId" TEXT NOT NULL,
  "lastRequestHash" TEXT NOT NULL,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "expiresAt" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ai_workspace_drafts_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "ai_workspace_drafts_mode_check" CHECK ("mode" IN ('COMPANION', 'OPERATOR')),
  CONSTRAINT "ai_workspace_drafts_revision_check" CHECK ("revision" > 0),
  CONSTRAINT "ai_workspace_drafts_request_hash_check" CHECK ("lastRequestHash" ~ '^[a-f0-9]{64}$')
);

CREATE UNIQUE INDEX "ai_workspace_drafts_ownerId_mode_key" ON "ai_workspace_drafts"("ownerId", "mode");
CREATE INDEX "ai_workspace_drafts_expiresAt_idx" ON "ai_workspace_drafts"("expiresAt");

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'nexedu_ai_runtime') THEN
    GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.ai_workspace_drafts TO nexedu_ai_runtime;
  END IF;
END;
$$;
