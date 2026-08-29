-- Refunds revoke learner entitlement without deleting learning or credential evidence.
ALTER TABLE "enrollments"
  ADD COLUMN "revoked_at" TIMESTAMP(3),
  ADD COLUMN "revocation_reason" TEXT;

CREATE INDEX "enrollments_revoked_at_idx" ON "enrollments"("revoked_at");
