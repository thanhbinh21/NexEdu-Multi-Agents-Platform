# ADR-004: Payment Model Reframing and Reconciliation Strategy
## Product owner amendment — voluntary Refund removal — 2026-12-12

The voluntary Refund request/approval/execution/management workflow and dedicated dashboard are removed from Development. Preserve the `Refund`, `REFUNDED` order/earning state, append-only order events, audit history, reconciliation checks, and existing event contracts and consumers for historical records. Historical refund records remain read-only in order history. A `REFUNDED` state or event does not prove a provider refund or reversal settled. Existing provider reversal/chargeback safety and reconciliation behavior remains unchanged; this amendment does not assert that reversal consistency is achieved.

No new voluntary-refund event producer remains. Do not replay, mutate, or clean up historical outbox/broker records under this decision. Pre-existing queued `payment.creator-path.order.refunded.v1` events for `PATH_FIXED` may still publish, and the known completion/refund race for already queued events remains unresolved. No historical replay or queue disposition was authorized. Customer-facing refund terms require legal owner confirmation before publication; the current Terms page remains unpublished. SePay purchase confirmation, completion events, earnings, and payouts remain unchanged; no outbound provider refund or real-money operation is authorized.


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

For the development implementation, an authenticated payment confirmation commits the provider receipt, order completion, Creator earning hold, order history, and Payment outbox atomically in the Payment database. Cross-service Learning fulfillment and Course/Notification projections are asynchronous and idempotent; a completed payment and a fulfilled learning entitlement are distinct learner-visible states. Payment reconciliation detects absent or mismatched Creator earnings. Admin may repair an absent earning through an audited idempotent owner command; mismatched amounts remain for investigation instead of being silently overwritten.

Payment owns the Creator earnings ledger and payout reservations. New eligible earnings are held for seven days from payment confirmation, then made available once. Withdrawal reserves an amount using FIFO partial allocations, a request-time bank snapshot, and idempotency. Admin approval does not mean money has been paid: a claimed manual transfer must be confirmed with a unique bank reference before settlement is recorded. Rejection releases only its reservation. These are technical workflow decisions; local synthetic settlement is not evidence of a real bank transfer or production/provider operation.

## Manual payout approval — 2026-11-07

With manual approval enabled, the Admin approves after transferring funds outside NexEdu. This approval attests the transfer, settles reserved allocations, marks the request paid, and queues the Creator notification in one idempotent command. Admin can also finalize previously approved requests through this command. The legacy reference-based confirmation retains its bank reference requirement.
