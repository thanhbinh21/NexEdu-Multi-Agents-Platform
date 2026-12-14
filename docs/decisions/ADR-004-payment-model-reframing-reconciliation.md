# ADR-004: Payment Model Reframing and Reconciliation Strategy
## Product owner amendment — 2026-12-15

PO decision of 2026-12-15 supersedes earlier refund and seven-day hold instructions. New confirmed purchases credit the Creator immediately as AVAILABLE using the order snapshot (70% Creator and 30% platform under the current policy). Only the availability notification is emitted. Payment has no refund command, event consumer, hold timer or release job. Historical refunds, statuses, provider evidence, policy snapshots and audit events remain read-only for reconciliation. An internal historical status alone does not prove bank settlement.

Back up and reconcile legacy earnings before conversion. Require a unique verified receipt, matching completed order and split, no refund dispute, no allocations and no earlier availability event. Update the existing earning once and enqueue its availability event atomically. Isolate unmatched demo or disputed records for review. This transition never initiates a payout.


## Status
Accepted

## Date
2026-08-15

## Context
The documentation previously claimed full Event Sourcing for `payment-service`. In practice, the implementation uses an operational `Order` relational state alongside an append-only `OrderEvent` table and provider-neutral webhook audit logs.

## Decision
1. Explicitly reframe the architecture: `Order` is the operational aggregate, while `OrderEvent` provides immutable lifecycle, dispute, and audit history.
2. Establish deterministic reconciliation between Payment orders and Learning enrollments to handle any edge-case divergence.

## Consequences
- Documentation and terminology match real code capabilities.
- Audit history remains intact and immutable without the overhead of event-sourced state reconstruction engines.

## Implementation update — 2026-11-06

For the development implementation, an authenticated payment confirmation commits the provider receipt, order completion, available Creator earning, order history, and Payment outbox atomically in the Payment database. Cross-service Learning fulfillment and Course/Notification projections are asynchronous and idempotent; a completed payment and a fulfilled learning entitlement are distinct learner-visible states. Payment reconciliation detects absent or mismatched Creator earnings. Admin may repair an absent earning through an audited idempotent owner command; mismatched amounts remain for investigation instead of being silently overwritten.

Payment owns the Creator earnings ledger and payout reservations. Eligible earnings become available once at confirmation. Withdrawal reserves an amount using FIFO partial allocations, a request-time bank snapshot, and idempotency. Admin approval does not mean money has been paid: a claimed manual transfer must be confirmed with a unique bank reference before settlement is recorded. Rejection releases only its reservation. These are technical workflow decisions; local synthetic settlement is not evidence of a real bank transfer or production/provider operation.

## Manual payout approval — 2026-11-07

With manual approval enabled, the Admin approves after transferring funds outside NexEdu. This approval attests the transfer, settles reserved allocations, marks the request paid, and queues the Creator notification in one idempotent command. Admin can also finalize previously approved requests through this command. The legacy reference-based confirmation retains its bank reference requirement.
