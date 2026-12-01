BEGIN;

ALTER TABLE "payout_attempts"
  ADD COLUMN "reconciliation_command_id" TEXT,
  ADD COLUMN "reconciliation_request_hash" TEXT,
  ADD COLUMN "reconciliation_evidence" JSONB;

CREATE UNIQUE INDEX "payout_attempts_reconciliation_command_id_key"
  ON "payout_attempts" ("reconciliation_command_id");

-- One bank instruction can resolve at most one original attempt, across payouts.
CREATE UNIQUE INDEX "payout_attempts_reconciliation_instruction_key"
  ON "payout_attempts" (("reconciliation_evidence" #>> '{evidence,instructionReference}'))
  WHERE "reconciliation_evidence" IS NOT NULL;

COMMIT;
