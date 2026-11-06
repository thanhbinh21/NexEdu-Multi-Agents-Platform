# ADR-003: Narrow Kafka Scope and Standardize Outbox / DLQ Ownership

## Status
Accepted

## Date
2026-08-15

## Context
Kafka was being referenced and configured across multiple services without clear consumer ownership:
1. `community-service` declared Kafka without consuming or producing events.
2. `course-service` had a `FailedEvent` DLQ model with no writer.
3. Critical cross-boundary events (e.g. `payment.order.completed` -> `learning.enrollment.created`) required strict delivery guarantees and idempotency.

## Decision
1. Kafka is reserved for asynchronous cross-service integration events. Initial core flows below are examples, not an exhaustive current topic allowlist:
   - `payment.order.completed` (Payment -> Learning, Payment Earnings, Notification)
   - `learning.enrollment.created` (Learning -> Course, Notification)
2. Retain transactional outbox for critical Payment/Learning facts; Auth/Payment notification-intent outboxes remain owned by their producers.
3. Standardize DLQ ownership: Learning persists failed integration events; Payment owns failed payment outbox/requeue operations. Replay must use the owner command, scoped authorization and audit; a legacy Course DLQ path is not system-wide failure authority.

## Consequences
- Clean, auditable message flows with verified consumers for every topic.
- Unnecessary Kafka dependencies removed from non-event services.
- Reliable, idempotent event processing with Dead Letter Queue visibility.

## Implementation update — 2026-11-06

The development implementation standardizes automatic consumer delivery to three total processing attempts: the initial attempt and two durable retries, each delayed by 30 seconds. Retry handoff is persisted before the source offset is committed; the main business partition is not held by a sleeping handler. Invalid non-retryable payloads go directly to the owner DLQ. Consumer-specific inbox/business keys protect database effects from Kafka redelivery. A stopped consumer leaves messages pending and does not consume an attempt.

Learning owns failed integration event replay; Payment owns failed outbox dispatch and requeue. Admin recovery is an audited, owner-scoped command. Payment outbox dispatch failures and Learning DLQ failures remain separate states and recovery paths. Event payloads carry correlation/idempotency metadata and must not include full bank account data or provider credentials. The 30-second retry schedule applies to internal consumer processing, not SePay webhook redelivery.
