CREATE TABLE "creator_invitation_outbox" (
  "id" TEXT NOT NULL,
  "request_id" TEXT NOT NULL,
  "invitation_version" INTEGER NOT NULL,
  "encrypted_code" TEXT,
  "trace_id" TEXT,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "attempt_count" INTEGER NOT NULL DEFAULT 0,
  "next_attempt_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "lease_token" TEXT,
  "lease_expires_at" TIMESTAMP(3),
  "last_error" TEXT,
  "delivered_at" TIMESTAMP(3),
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "creator_invitation_outbox_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "creator_invitation_outbox_request_id_invitation_version_key"
  ON "creator_invitation_outbox"("request_id", "invitation_version");
CREATE INDEX "creator_invitation_outbox_status_next_attempt_at_idx"
  ON "creator_invitation_outbox"("status", "next_attempt_at");

ALTER TABLE "creator_invitation_outbox"
  ADD CONSTRAINT "creator_invitation_outbox_request_id_fkey"
  FOREIGN KEY ("request_id") REFERENCES "creator_access_requests"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
