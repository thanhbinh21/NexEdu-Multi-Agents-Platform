-- AlterTable
ALTER TABLE "commercial_policies"
ADD COLUMN IF NOT EXISTS "approved_at" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "approved_by" TEXT,
ADD COLUMN IF NOT EXISTS "base_policy_id" TEXT,
ADD COLUMN IF NOT EXISTS "proposed_by" TEXT,
ADD COLUMN IF NOT EXISTS "rejected_at" TIMESTAMP(3),
ADD COLUMN IF NOT EXISTS "rejected_by" TEXT,
ADD COLUMN IF NOT EXISTS "rejected_reason" TEXT;
