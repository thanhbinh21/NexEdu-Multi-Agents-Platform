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

## AI background-job scope clarification — A0 planning, 2026-11-02

The PO-approved Kafka Background AI Jobs target in [System Architecture §4.1](../architecture/NEXEDU-SYSTEM-ARCHITECTURE.md#41-kafka-background-ai-jobs--po-strategic-target-triển-khai-tại-g3) includes durable AI task delivery, beyond the original cross-service fact examples above. The bounded [A0 recovery/resume plan §9.8–§9.14](../ai-agent/implementation/A0-IMPLEMENTATION-PLAN.md#98-remediation-baseline-authority-và-quyết-định-thiết-kế) may adopt that G3 pattern early when separately authorized for implementation. This does not restore Course's retired self-consumed catalog read model or require Kafka for ordinary CRUD/chat tokens. AI owns its job outbox, failed delivery/requeue and task reconciliation; Learning retains native commands/receipts and its integration-event DLQ. Reuse shared Kafka/outbox conventions, not a second recovery engine or another service's database. Task/checkpoint/receipt authority remains in its owner DB, delivery does not grant a second provider dispatch or business effect. This clarification records planning only; no runtime/source change or G3 stage authorization.

## Implementation update — 2026-11-06

The development implementation standardizes automatic consumer delivery to three total processing attempts: the initial attempt and two durable retries, each delayed by 30 seconds. Retry handoff is persisted before the source offset is committed; the main business partition is not held by a sleeping handler. Invalid non-retryable payloads go directly to the owner DLQ. Consumer-specific inbox/business keys protect database effects from Kafka redelivery. A stopped consumer leaves messages pending and does not consume an attempt.

Learning owns failed integration event replay; Payment owns failed outbox dispatch and requeue. Admin recovery is an audited, owner-scoped command. Payment outbox dispatch failures and Learning DLQ failures remain separate states and recovery paths. Event payloads carry correlation/idempotency metadata and must not include full bank account data or provider credentials. The 30-second retry schedule applies to internal consumer processing, not SePay webhook redelivery.

## Multi-Agent Collaboration V1 capacity-extension amendment — 2026-12-01

Multi-Agent Collaboration V1 ([NEXEDU-MULTI-AGENT-V1-MASTER-PLAN.md](../ai-agent/NEXEDU-MULTI-AGENT-V1-MASTER-PLAN.md)) extends AI background execution inside the existing `ai.background.jobs.v2*` topic family and V3 outbox envelope without widening Kafka scope, adding topics, or introducing a second workflow engine:

1. **Isolated lane capacity (`I2/R2`):** `ai_runtime_authorities.capacity_policy` / `capacity_revision` coordinate separate interactive (`INTERACTIVE`, slots `1..interactiveReservedSlots`, default `2`) and background Research (`RESEARCH`, slots `0..researchSlots-1`, default `2`, `1` active per actor) lanes across PostgreSQL `allocateExecutionSlot` and Redis Lua permits (`nexedu:ai:background-worker-permits:v2:{gen:X:cap:Y}:*`). Research concurrency never consumes reserved interactive slots.
2. **Decoupled Research Kafka ACK:** `BackgroundJobWorkerService` commits the Kafka offset after durable PostgreSQL claim/defer and tracks in-flight Research runs in bounded `activeResearchHandles` with `try/finally` permit/lease release and graceful `onModuleDestroy` drain, preventing partition head-of-line blocking during multi-minute research.
3. **Local delivery decoupling (`deliveryUntil`):** Terminal Research artifacts enqueue `JOIN_RESEARCH` with `deliveryUntil` decoupled from the 30-minute model-dispatch deadline. Stranded terminal artifacts across a `writerGeneration` bump are locally rebound to current-generation `JOIN_RESEARCH` delivery (`rebindStrandedResearchJoin`) without mutating terminal `task.writerGeneration` or reactivating model inference.
4. **Post-SSRC Adaptive Bounds V7 — 2026-12-03:** Adding `RESEARCH_QUALITY_BOUNDS_V7` (`research-quality-bounds-v7-adaptive`) and live `criterion-evidence-v2` SSRC execution on `binhdevk4` stays strictly within `ai.background.jobs.v2*` and existing `ResearchTask` / `ResearchDelegation` leasing; no new Kafka topics, engines, or outbox envelopes are introduced.
