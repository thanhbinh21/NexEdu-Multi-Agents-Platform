# ADR-004: Payment Model Reframing and Reconciliation Strategy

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
