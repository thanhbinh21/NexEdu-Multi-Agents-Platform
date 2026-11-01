CREATE TABLE "creator_access_requests" (
  "id" TEXT NOT NULL,
  "email" TEXT NOT NULL,
  "status" TEXT NOT NULL DEFAULT 'PENDING',
  "reviewed_by" TEXT,
  "reviewed_at" TIMESTAMP(3),
  "rejection_reason" TEXT,
  "invitation_code_hash" TEXT,
  "invitation_version" INTEGER NOT NULL DEFAULT 0,
  "invitation_attempt_count" INTEGER NOT NULL DEFAULT 0,
  "invitation_expires_at" TIMESTAMP(3),
  "invitation_used_at" TIMESTAMP(3),
  "email_delivery_status" TEXT NOT NULL DEFAULT 'NOT_SENT',
  "email_delivery_message_id" TEXT,
  "email_delivery_error" TEXT,
  "user_id" TEXT,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "creator_access_requests_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "creator_access_requests_email_key" ON "creator_access_requests"("email");
CREATE UNIQUE INDEX "creator_access_requests_user_id_key" ON "creator_access_requests"("user_id");
CREATE INDEX "creator_access_requests_status_created_at_idx" ON "creator_access_requests"("status", "created_at" DESC);
CREATE INDEX "creator_access_requests_email_delivery_status_updated_at_idx" ON "creator_access_requests"("email_delivery_status", "updated_at");
ALTER TABLE "creator_access_requests" ADD CONSTRAINT "creator_access_requests_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
