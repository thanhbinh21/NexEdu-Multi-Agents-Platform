CREATE TABLE "auth_sessions" (
  "id" TEXT NOT NULL,
  "user_id" TEXT NOT NULL,
  "method" TEXT NOT NULL,
  "persistence" "SessionPersistence" NOT NULL,
  "device_label" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "last_seen_at" TIMESTAMP(3) NOT NULL,
  "expires_at" TIMESTAMP(3) NOT NULL,
  "revoked_at" TIMESTAMP(3),
  CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "auth_sessions_user_id_fkey" FOREIGN KEY ("user_id")
    REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE INDEX "auth_sessions_user_id_created_at_idx" ON "auth_sessions"("user_id", "created_at" DESC);
CREATE INDEX "auth_sessions_user_id_revoked_at_expires_at_idx" ON "auth_sessions"("user_id", "revoked_at", "expires_at");

ALTER TABLE "refresh_tokens"
  ADD COLUMN "session_id" TEXT,
  ADD COLUMN "consumed_at" TIMESTAMP(3),
  ADD CONSTRAINT "refresh_tokens_session_id_fkey" FOREIGN KEY ("session_id")
    REFERENCES "auth_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "refresh_tokens_session_id_idx" ON "refresh_tokens"("session_id");

ALTER TABLE "auth_challenges"
  ADD COLUMN "session_id" TEXT,
  ADD CONSTRAINT "auth_challenges_session_id_fkey" FOREIGN KEY ("session_id")
    REFERENCES "auth_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "auth_challenges_session_id_idx" ON "auth_challenges"("session_id");

ALTER TABLE "oauth_states"
  ADD COLUMN "session_id" TEXT,
  ADD CONSTRAINT "oauth_states_session_id_fkey" FOREIGN KEY ("session_id")
    REFERENCES "auth_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "oauth_states_session_id_idx" ON "oauth_states"("session_id");

ALTER TABLE "oauth_handoffs"
  ADD COLUMN "session_id" TEXT,
  ADD CONSTRAINT "oauth_handoffs_session_id_fkey" FOREIGN KEY ("session_id")
    REFERENCES "auth_sessions"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "oauth_handoffs_session_id_idx" ON "oauth_handoffs"("session_id");
