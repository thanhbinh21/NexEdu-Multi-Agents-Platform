# ADR-002: Simplify Course Read Architecture and Remove Self-Kafka Read-Model Worker

## Status
Accepted

## Date
2026-08-15

## Context
`course-service` maintained a separate read model in Redis powered by publishing Kafka events (`COURSE_CATALOG_*`) to itself and running an internal `read-model.worker.ts`.
Audit findings showed:
1. No other service in the repository consumed these course catalog events.
2. Direct cache invalidation was already executed alongside event publishing.
3. Mutations could commit to Postgres but fail Kafka publishing, causing inconsistency between Postgres and the Redis read model.
4. An extra process/worker was required just to sync data within the same service boundary.

## Decision
1. Retire the self-maintained Kafka read-model worker in `course-service`.
2. Establish Postgres/Prisma as the single authoritative source of truth.
3. Use simple cache-aside in Redis where necessary for hot course queries, with explicit direct cache invalidation on mutations.
4. Stop producing internal self-consumed Kafka events.

## Consequences
- Eliminates 1 background worker process and duplicate mutation paths.
- Guarantees immediate read consistency after catalog updates.
- Simplifies docker-compose and production deployment topologies.
- Retains external integration events (such as enrollment count updates).
