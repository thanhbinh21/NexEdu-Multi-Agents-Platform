CREATE TABLE "ai_account_consents" (
  "owner_id" TEXT NOT NULL,
  "terms_version" TEXT,
  "profile_version" TEXT,
  "consent_scope" TEXT NOT NULL DEFAULT 'CHAT_ONLY',
  "accepted_at" TIMESTAMP(3) DEFAULT CURRENT_TIMESTAMP,
  "revoked_at" TIMESTAMP(3),
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "ai_account_consents_pkey" PRIMARY KEY ("owner_id")
);
