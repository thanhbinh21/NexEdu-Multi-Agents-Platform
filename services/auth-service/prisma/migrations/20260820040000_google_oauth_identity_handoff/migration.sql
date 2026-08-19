CREATE TYPE "OAuthProvider" AS ENUM ('GOOGLE');
CREATE TYPE "OAuthIntent" AS ENUM ('LOGIN', 'LINK');

CREATE TABLE "oauth_identities" (
  "id" TEXT NOT NULL,
  "provider" "OAuthProvider" NOT NULL,
  "provider_subject" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "oauth_identities_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "oauth_states" (
  "id" TEXT NOT NULL,
  "state_hash" TEXT NOT NULL,
  "nonce_hash" TEXT NOT NULL,
  "code_verifier_hash" TEXT NOT NULL,
  "intent" "OAuthIntent" NOT NULL,
  "user_id" TEXT,
  "return_to" TEXT,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "consumed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "oauth_states_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "oauth_handoffs" (
  "id" TEXT NOT NULL,
  "code_hash" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "return_to" TEXT,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "consumed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "oauth_handoffs_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "oauth_identities_provider_provider_subject_key" ON "oauth_identities"("provider", "provider_subject");
CREATE UNIQUE INDEX "oauth_identities_provider_user_id_key" ON "oauth_identities"("provider", "user_id");
CREATE INDEX "oauth_identities_user_id_idx" ON "oauth_identities"("user_id");
CREATE UNIQUE INDEX "oauth_states_state_hash_key" ON "oauth_states"("state_hash");
CREATE INDEX "oauth_states_expires_at_idx" ON "oauth_states"("expires_at");
CREATE INDEX "oauth_states_user_id_idx" ON "oauth_states"("user_id");
CREATE UNIQUE INDEX "oauth_handoffs_code_hash_key" ON "oauth_handoffs"("code_hash");
CREATE INDEX "oauth_handoffs_user_id_idx" ON "oauth_handoffs"("user_id");
CREATE INDEX "oauth_handoffs_expires_at_idx" ON "oauth_handoffs"("expires_at");

ALTER TABLE "oauth_identities" ADD CONSTRAINT "oauth_identities_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "oauth_states" ADD CONSTRAINT "oauth_states_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "oauth_handoffs" ADD CONSTRAINT "oauth_handoffs_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
