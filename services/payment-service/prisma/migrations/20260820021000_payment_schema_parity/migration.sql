-- Additive parity repair for fields/models present in the current Prisma
-- schema but absent from the historical payout migration chain.
ALTER TABLE "instructor_earnings"
  ADD COLUMN IF NOT EXISTS "revenue_share_pct" DECIMAL(5,4) NOT NULL DEFAULT 0.7000,
  ADD COLUMN IF NOT EXISTS "platform_fee_pct" DECIMAL(5,4) NOT NULL DEFAULT 0.3000;

CREATE TABLE IF NOT EXISTS "instructor_payout_profiles" (
  "id" TEXT NOT NULL,
  "instructor_id" TEXT NOT NULL,
  "bank_name" TEXT NOT NULL,
  "bank_account" TEXT NOT NULL,
  "bank_account_masked" TEXT NOT NULL,
  "account_holder" TEXT NOT NULL,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMP(3) NOT NULL,
  CONSTRAINT "instructor_payout_profiles_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "instructor_payout_profiles_instructor_id_key"
  ON "instructor_payout_profiles"("instructor_id");
CREATE INDEX IF NOT EXISTS "instructor_payout_profiles_updated_at_idx"
  ON "instructor_payout_profiles"("updated_at" DESC);
