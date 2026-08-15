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
1. Kafka is strictly reserved for true asynchronous cross-service integration events:
   - `payment.order.completed` (Payment -> Learning, Payment Earnings, Notification)
   - `learning.enrollment.created` (Learning -> Course, Notification)
2. Retain Transactional Outbox pattern in `payment-service` and `learning-service`.
3. Standardize DLQ ownership: `learning-service` acts as the primary Dead Letter Queue persistence engine for system failure handling.

## Consequences
- Clean, auditable message flows with verified consumers for every topic.
- Unnecessary Kafka dependencies removed from non-event services.
- Reliable, idempotent event processing with Dead Letter Queue visibility.
