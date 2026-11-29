ALTER TABLE "learning_companion_conversations"
ADD COLUMN "consent_scope" TEXT NOT NULL DEFAULT 'CHAT_ONLY';

ALTER TABLE "learning_companion_conversations"
ADD COLUMN "operator_consent_terms_version" TEXT,
ADD COLUMN "operator_consent_profile_version" TEXT;
