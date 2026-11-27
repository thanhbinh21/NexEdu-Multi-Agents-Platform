# NexEdu Backend Architecture Standards

**Current owner topology.** Platform hosts the Media and Notification modules. Use the [owner map](SERVICE-OWNERSHIP.md) and [Platform ADR](../decisions/ADR-019-platform-service-ownership.md) for release contracts. Historical deployment references identify the pre-cutover release.

**Version:** 0.1 · **Scope:** authorized Stage 1 backend modularization only
**Authority:** `docs/roadmap/MASTER-PRODUCT-PLAN.md`, accepted ADRs, current source and the scoped refactor plan. This document defines structure; it does not change product or API contracts.

## Service and module structure

Keep the seven existing backend owners. Organize new or moved code by bounded feature under the owning service. Use the existing service composition root (`src/app.module.ts`) to register modules. The optional layered shape is:

```text
services/<owner>/src/
  modules/<feature>/{api,application,domain,infrastructure}/
  infrastructure/{database,messaging,clients,jobs}/
  common/                 # small, owner-local primitives only
```

Learning's final structural consolidation keeps only `modules/`, `infrastructure/`, `common/`, `prisma/`, `generated/` and `scripts/` at the source root. Feature groups are shallow: Learning (progress/completion/practice), Enrollment, Assessment, Roadmap/Knowledge, AgentOwner, Community and Measurement. Technical clients, messaging/runtime, observability and recovery belong in infrastructure. Shared guards/filters remain in common. Prisma/generated/tooling paths stay stable. Do not add four technical layers within each feature by default. Completion and practice share LearningModule; DLQ and reconciliation share the recovery module with their original guards. Independent domain/security boundaries retain separate modules.

The four feature folders are guidance, not a requirement to create empty layers. Controllers map transport to application operations. Application operations own workflow and transaction boundaries. Domain policies hold deterministic rules. Infrastructure implements database, messaging and external-service access. Keep dependencies one-way toward domain policy; do not add cycles or shared business logic across owners. Do not introduce a service or generic abstraction just to move files.

See [NestJS module conventions](NESTJS-MODULE-CONVENTIONS.md) for composition, request-boundary, response, and transport-exception rules.

## Ownership and cross-service boundaries

- A service reads and writes only its own database. Cross-service communication uses the established HTTP/API or event contract; never import another service's Prisma schema, client, or private implementation.
- Kong verifies JWTs and injects `x-user-id` / `x-user-role`. Owners still validate authorization, active account, resource ownership and untrusted input. `/internal/*` also requires the established internal authentication.
- Preserve `ApiResponse<T>` (`success`, `code`, `message`, `data`, `trace_id`) and current failure status/retry/idempotency semantics, except for existing protocol-specific responses such as SePay's minimal webhook acknowledgement, raw-body endpoints, and streaming/download responses.
- Kafka consumers are idempotent. Payment-critical writes keep their owner transaction, outbox, signature/amount checks, and replay/reconciliation boundaries.
- User-facing error and diagnostic handling follows the global policy in root `AGENTS.md`; this standard does not duplicate it.

## Prisma and worker lifecycle

Default to one owner-managed Prisma lifecycle per process. HTTP modules and workers obtain that owner client through NestJS DI; pass transaction context explicitly through the owning workflow. An additional dedicated connection is allowed only with a documented technical need, explicit owner/lifecycle, and focused verification. Do not create an incidental second client/pool in a feature or helper. Repository wrappers are optional; inject the owner Prisma service where it remains clear and testable.

The current Course, Learning, and Payment procedural Prisma callers/parallel pools are known legacy deviations, not approved patterns. Convert them in a scoped WP with caller and shutdown checks; do not combine their conversion with an unrelated move. A worker must stop accepting work, drain/finish its current owner operation, and then close owner resources.

## Contract and change gates

- Structural moves preserve route, DTO, response, status, authorization, event topic/payload, database ownership/schema, IDs, Redis keys, and observable state.
- An intentional API/event contract change needs a named compatibility plan and owner approval. A schema/data migration or provider behavior change is a separate gate; it is not implied by a source refactor.
- Before culling, trace active routes and callers, gateway/Web clients, workers/cron, events/outbox, historical reads, tests, and data obligations. Use the disposition register; never infer that an unused-looking table can be dropped.
- Keep raw-body webhook handling, streaming/download responses, and other transport exceptions only where current contracts require them. Record why in the relevant WP. Existing controller-level SQL and legacy clients are debt to migrate, not new precedents.
- Prefer a small move/extract and focused checks. Keep security, authorization, validation, idempotency, error handling, and valuable regression coverage.
- Roll back a source-only WP with a scoped commit revert. Any future data/schema work requires its own approved migration and recovery plan; no database reset or broad cleanup is a refactor setup step.

## Baseline exceptions

The source currently contains large controllers, direct Prisma usage, legacy modules registered in `AppModule`, and procedural Prisma clients alongside Nest providers in Course/Learning/Payment. These are recorded AS-IS deviations, not evidence that the target rule is already satisfied. A WP may retain an exception temporarily when its callers are outside scope; it must not add new violations and must state the boundary and next gate.
