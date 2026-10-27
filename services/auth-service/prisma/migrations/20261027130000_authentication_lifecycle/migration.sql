ALTER TYPE "OAuthIntent" ADD VALUE IF NOT EXISTS 'REAUTH';

CREATE TYPE "OAuthHandoffIntent" AS ENUM ('LOGIN', 'LINK', 'REAUTH');
CREATE TYPE "AuthChallengePurpose" AS ENUM ('REGISTER', 'EMAIL_VERIFY', 'REAUTH');
CREATE TYPE "PasswordResetPurpose" AS ENUM ('PASSWORD_RESET', 'PASSWORD_SETUP');
CREATE TYPE "SessionPersistence" AS ENUM ('SESSION', 'PERSISTENT');

ALTER TABLE "users"
  ADD COLUMN "email_verified_at" TIMESTAMP(3),
  ADD COLUMN "password_set_at" TIMESTAMP(3),
  ADD COLUMN "legacy_auth_allowed" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "auth_version" INTEGER NOT NULL DEFAULT 0;

WITH password_audits AS (
  SELECT "resource_id", MAX("created_at") AS "password_set_at"
  FROM "audit_logs"
  WHERE "action" = 'USER_PASSWORD_RESET' AND "resource_type" = 'USER'
  GROUP BY "resource_id"
)
UPDATE "users" AS u
SET "legacy_auth_allowed" = true,
    "password_set_at" = CASE
      WHEN u."source_type" = 'CREDENTIALS' THEN COALESCE(a."password_set_at", u."created_at")
      WHEN u."source_type" = 'GOOGLE' THEN a."password_set_at"
      ELSE NULL
    END
FROM (SELECT u2."id", a2."password_set_at" FROM "users" AS u2
      LEFT JOIN password_audits AS a2 ON a2."resource_id" = u2."id") AS a
WHERE u."id" = a."id";

INSERT INTO "audit_logs" (
  "id", "actor_id", "actor_role", "action", "resource_type", "resource_id",
  "target_label", "payload", "created_at"
)
SELECT
  md5(u."id" || ':auth-password-metadata-v1'),
  u."id",
  u."role"::text,
  'USER_PASSWORD_METADATA_BACKFILLED',
  'USER',
  u."id",
  u."id",
  jsonb_build_object(
    'provenance', CASE
      WHEN u."source_type" = 'GOOGLE' THEN 'LEGACY_PASSWORD_RESET_AUDIT'
      ELSE 'LEGACY_CREDENTIALS_OR_RESET_AUDIT'
    END,
    'passwordSetAt', u."password_set_at"
  ),
  CURRENT_TIMESTAMP
FROM "users" AS u
WHERE u."password_set_at" IS NOT NULL;

ALTER TABLE "oauth_states"
  ADD COLUMN "remember_me" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "session_expires_at" TIMESTAMP(3),
  ADD COLUMN "auth_version" INTEGER,
  ADD COLUMN "session_revision" TEXT,
  ADD COLUMN "reauth_challenge_id" TEXT;

ALTER TABLE "oauth_handoffs"
  ADD COLUMN "intent" "OAuthHandoffIntent" NOT NULL DEFAULT 'LOGIN',
  ADD COLUMN "remember_me" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN "session_expires_at" TIMESTAMP(3),
  ADD COLUMN "auth_version" INTEGER,
  ADD COLUMN "session_revision" TEXT,
  ADD COLUMN "reauth_challenge_id" TEXT,
  ADD COLUMN "provider_subject" TEXT,
  ADD COLUMN "provider_email" TEXT;

ALTER TABLE "password_reset_tokens"
  ADD COLUMN "purpose" "PasswordResetPurpose" NOT NULL DEFAULT 'PASSWORD_RESET';

ALTER TABLE "refresh_tokens"
  ADD COLUMN "persistence" "SessionPersistence";

CREATE TABLE "auth_challenges" (
  "id" TEXT NOT NULL,
  "ticket_hash" TEXT NOT NULL,
  "purpose" "AuthChallengePurpose" NOT NULL,
  "email" TEXT NOT NULL,
  "user_id" TEXT,
  "otp_hash" TEXT,
  "code_version" INTEGER NOT NULL DEFAULT 1,
  "attempt_count" INTEGER NOT NULL DEFAULT 0,
  "resend_count" INTEGER NOT NULL DEFAULT 0,
  "auth_version" INTEGER,
  "session_revision" TEXT,
  "payload" JSONB,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "consumed_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "auth_challenges_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "auth_challenges_user_id_fkey" FOREIGN KEY ("user_id")
    REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE UNIQUE INDEX "auth_challenges_ticket_hash_key" ON "auth_challenges"("ticket_hash");
CREATE INDEX "auth_challenges_user_id_purpose_idx" ON "auth_challenges"("user_id", "purpose");
CREATE INDEX "auth_challenges_email_purpose_idx" ON "auth_challenges"("email", "purpose");
CREATE INDEX "auth_challenges_expires_at_idx" ON "auth_challenges"("expires_at");

CREATE UNIQUE INDEX "users_normalized_email_key" ON "users" (lower(btrim("email")));
