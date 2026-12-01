# C10 payout reconciliation implementation

## Delivered

Payment now accepts a manual bank-evidence attestation from an independent active Admin with the existing finance.payout.settle capability and PAYOUT_SETTLE reauthentication. For a new decision the server binds the canonical payout, original attempt, command ID, amount, opaque destination fingerprint, exact outcome, reason, bank instruction, document locator and SHA-256, observation time, final bank result, and SENT transfer reference. The external document and its finality remain the reviewing Admin’s responsibility. No bank API participates.

NOT_SENT requires affirmative final non-execution with no pending instruction. It closes the original attempt as FAILED and retains the reservation. SENT claims the unique bank reference immediately and records VERIFIED_SENT on the original attempt. It fences start and reject. Only settlement with the matching reference can mark the original transfer and allocations settled. The initiation actor and both the original approval and settlement separation survive recovery. Both the canonical route and legacy NOT_SENT route require the same scoped proof. The legacy route also rejects the SENT decision.

The independent reviewer, original initiator, consumed proof ID, server timestamp, original command and outcome are retained on the immutable attempt decision. Exact repeats by the same authorized actor return the saved outcome even after proof expiry or later settlement. Conflicting repeats and reuse of the same bank instruction or settlement reference cannot clear another transfer. A separately consumed Auth proof can be spent if the Payment transaction subsequently rolls back. A new reauthentication for the same command can proceed after reading its durable status.

The Admin drawer accepts the evidence and outcome, binds the reauth dialog to the exact command, shows recorded manual evidence in history, and offers settlement for a verified debit. The transaction ledger classifies a recorded manual reference as manual. The API returns an attempt-specific keyed destination fingerprint. It omits raw account numbers, proof IDs, reason text from the new reconciliation record, and document contents from ordinary attempt details.

### Owner files

- [Payout controller](../../../services/payment-service/src/payout/payout.controller.ts), [Payment transaction ledger](../../../services/payment-service/src/reconciliation/admin-transactions.controller.ts), [Prisma schema](../../../services/payment-service/prisma/schema.prisma) and [additive migration](../../../services/payment-service/prisma/migrations/20261128000100_payout_attempt_reconciliation/migration.sql).
- [Admin payout actions](../../../apps/web-client/src/app/actions/admin/payouts.ts), [payout drawer](../../../apps/web-client/src/app/(admin)/admin/(finance)/payouts/page.tsx) and [transaction evidence label](../../../apps/web-client/src/app/(admin)/admin/(finance)/transactions/page.tsx).
- [Owner unit regressions](../../../services/payment-service/test/payout/payout.controller.test.ts) and [guarded Payment DB regression](../../../services/payment-service/test/payout/payout-uncertainty.database.test.ts).

## Verification on 2026-11-28 ICT

- RED on the old controller and ledger. Three tests demonstrated reason-only adjudication, false provider attribution and overwritten initiation identity. A separate valid-evidence case showed zero scoped proof consumption. A further RED showed an original approver could settle if only the later payout snapshot was checked.
- The guarded full Payment suite passed **259/259 across 30 files** with exit 0. The command from services/payment-service was `node ../../scripts/with-development-database.mjs --service payment -- pnpm exec vitest run --exclude "dist/**" --maxWorkers=1 --reporter=dot`. It included the new cross-payout unique-reference collision and same-row concurrency case on nexedu_payment/public. The test was subsequently renamed to the plan’s payout-uncertainty.database.test.ts path and gated on Development to preserve ordinary offline unit runs. Its execution still independently guards the configured and connected DB identity.
- The DB regression verified that the competing rejected write leaves its attempt UNKNOWN, and that start/reject/wrong-reference calls preserve a VERIFIED_SENT reservation. Concurrent settlement produced one settled allocation, one outbox entry and the original attempt. It also verified stored receipt replay, identity/payload conflicts, two simultaneous NOT_SENT receipts and only one successful new start. Both isolated synthetic Creator payouts reached PAID. The test used in-process Auth grant/proof and audit adapters, real Payment transactions and a real transactional outbox. The expected unique-constraint conflict was visible in the Prisma test log.
- The final targeted owner suite passed **37/37**, exit 0, including an additional expired committed-receipt readback. Payment `pnpm exec prisma generate`, Payment `pnpm exec nest build`, Web `pnpm exec tsc --noEmit` and `git diff --check` all exited 0. An earlier Web typecheck observed concurrent Public/Studio edits in progress. The final run passed.
- The root coordinator reported successful guarded application of migration 20261128000100 on the approved Payment Development database before the DB verification. The migration adds three nullable columns, a unique command ID and a unique expression index for the original bank instruction. The existing unique payout settlement reference protects the bank debit across different payout locks.

### Retained synthetic financial records

The run retains both fixture payout histories and their settlement evidence. All identities were freshly generated for this run. Shared trace ID `2f8dff49-35e4-4fb3-bd84-39d4ca33d4cc`.

| Payout ID | Original attempt ID | Synthetic Creator ID | Earning ID |
|---|---|---|---|
| 2a9f0d66-c730-46c2-9829-802fda19c71c | 048ed0df-d78e-4cff-bacb-969cdde89f03 | b2f555db-4251-4baa-bcdc-df37d985e8d8 | 8d0bbbfe-1e92-4335-97e8-956cc150e3ed |
| c259244a-4b5f-430e-8952-e8cfcba3eb5a | c05ba737-6a20-4801-8ad4-d506601415c5 | e51e6041-ac84-4a63-9daa-16312731b925 | 1915fcf1-9ec2-4e76-acdc-86d3da1fe71c |

Development database verification covers Payment ownership, transactional behavior and replay. Browser/real Auth/Kong verification and an independent implementation review belong to the coordinated integration step. This worktree implementation did not send money, contact a bank, change Auth credentials, restart a shared process, commit or push.
