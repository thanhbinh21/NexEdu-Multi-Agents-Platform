# Learning, Notification, Shared Contracts and Events Audit

**Disposition: bounded source/runtime/test audit complete for this shard; root audit gate remains PENDING.** No source, test, schema, ENV, runtime or historical data was changed. No five-lane synthesis is proposed here.

Evidence is from source and audit captures dated **2026-10-07**. Current product authority is the Master Product Roadmap and linked M-registers. M2 remains CLOSED in its accepted O1–O4 scope, M3 remains CLOSED, and M4 remains CLOSED in selected development scope; this shard does not reopen those dispositions. Relevant preserved boundaries include ADR-006–010 for versioned content, evidence, assessment, completion/certificates and media; ADR-014/015/018 for retrieval, knowledge state and bounded assistance. Source/runtime evidence below describes current behavior, not additional product authorization.

## Domain ownership and contracts

| Concern | Current owner and boundary | Evidence / limit |
|---|---|---|
| Goal, foundation practice, retrieval, observation and knowledge-state projections | Learning owns GoalPlan, self-check attempts, learner evidence/projections, journey events and local assessment attempts. Foundation content/version snapshots and completion policy come from Course through owner APIs. A free self-check remains practice evidence; it is not formal grading, mastery or certificate authority. | `services/learning-service/prisma/schema.prisma`; `foundation.controller.ts`; `observation.controller.ts`; `assessment.controller.ts`; M2/M3 current register dispositions. This is not a new semantic/content quality claim. |
| Enrollment, assessment and course completion | Learning owns learner enrollment pins, attempts, deterministic grading evidence, completion decisions and certificate lifecycle. Course supplies the pinned version and completion policy snapshot; Auth owns account status and Payment owns paid-order truth. | `enrollment.controller.ts`; `assessment.controller.ts`; `completion.service.ts`; `outbox.ts`. One bounded Learning DB completion case exists; its Course/Auth calls are mocked. |
| Q&A and community | Learning owns question/answer privacy, mutation, moderation state and event intent. Notification stores a recipient-facing projection; it does not decide thread access or answer ownership. | `learning.controller.ts`, `community.controller.ts`, `outbox.ts`, `notification-events.service.ts`. Unit assertions use synthetic actors/mocks. |
| Notification | Notification owns its rows, recipient/read state and email delivery state. A unique `event_id` is the consumer idempotency key. User status is re-read from Auth before private listing/read mutations. | `notification.controller.ts`, `notification-events.service.ts`, `notification/schema.prisma`. No cross-service foreign keys are present in the captured Notification catalog. |
| Shared API and identity contracts | `packages/types` supplies shared DTO/policy helpers such as `ApiResponse<T>`; `packages/nestjs-common` supplies gateway-injected identity/role and internal guards/scopes. A valid identity header does not itself check fresh account status or prove resource ownership. | Shared unit tests use helper/ExecutionContext fixtures; Kong and every consumer are outside those unit assertions. |
| Shared event transport | `packages/kafka-client` owns envelope/topic schemas, route dispatch and retry/DLQ helpers. Domain services retain event production truth, local transactional outboxes, dedupe identity and replay authority. | Learning validates its outbox payload and identity before publish/requeue. Notification validates event schemas when replaying. Captured tests mock broker/Prisma; no live delivery is claimed. |

The present owner boundary is compatible with the roadmap and ADR direction: Course publishes content/version facts, Learning makes learner progress and completion decisions, Payment owns order/refund facts, Auth owns current account state, and Notification projects delivery. No service in this shard reads another service's database.

## Learning account-status and route guard inventory

The routes below are grouped by their controller-level guard contract. A guard does not replace service-level actor/resource checks.

| Route family | Guard/status behavior | Audit observation |
|---|---|---|
| Foundation and GoalPlan routes, including `/api/goal-plans/history` | Controller uses `AuthGuard`; `FoundationFeatureInterceptor` checks current Auth status for private routes and denies missing/restricted accounts with 403; Auth dependency or malformed owner data fails closed with 503. Public Foundation paths bypass that private-account lookup. | Fresh stale-token scenario returned 403 for GoalPlan history. Source: `foundation.controller.ts:197-230,363-364`. |
| Observation heartbeat/exposure | `AuthGuard` plus the same `FoundationFeatureInterceptor`. | Source: `observation.controller.ts:43-49,246-247`; no separate stale-token runtime assertion. |
| Learning, enrollment, certificates and Q&A | Personal Learning and Enrollment routes apply `AuthGuard` plus `ActiveAccountGuard`; the guard obtains current Auth status and fails closed on lookup errors. Q&A mutations and selected reads also check actor/resource policy in the owner path. | `learning.controller.ts:147-148,314-315,477-478,761-802,1866-2331`; `enrollment.controller.ts:34-39`; `active-account.guard.ts`. Community mutations use the same active-account guard; public read routes are separately exposed. |
| Versioned assessment attempts | `AuthGuard` at the controller; source does not attach `ActiveAccountGuard`. | `assessment.controller.ts:35-89`. No stale-account attempt was executed. |
| Legacy Quiz and alias routes | `AuthGuard` only; includes submit, history, lesson and course-status reads. | `assessment.controller.ts:189-236`. The exact history route is finding F02 below. |
| Practice Coach | `AuthGuard` only on hint and benchmark. | `practice-coach.controller.ts:34-62`; source/config status is not equivalent to live provider qualification. |
| Assessment authoring / retrieval authoring | `AuthGuard` plus `InstructorGuard`. Internal version/producer reads use `InternalGuard`. Admin assessment support uses `AdminGuard`. | `assessment.controller.ts:95-96,246-278,320-321`; `retrieval-definition.controller.ts:22-63`. |
| Learning support, internal commands and reconciliation | Human Admin actions use `AdminGuard`; service-to-service actions use `InternalGuard` with route scopes where declared. | `learning.controller.ts:881-905,1040-1041,1132-1152,1358-1360,1438-1523`; `reconciliation.controller.ts:17-23`. |
| Learning DLQ and operations | DLQ routes use `AuthGuard` + `RoleGuard`; internal metrics use `InternalGuard`. Health and public certificate verification are public by design. | `dlq.controller.ts:100-102`; `operations-metrics.controller.ts:14-19`; `health.controller.ts`; `learning.controller.ts:845-846`. |

### F02 — stale token can read legacy Quiz history

**HIGH, exact route/runtime finding.** The development capture at `direct-signup-results.json` on 2026-10-07 shows `/api/quiz/history` returning 200 for a suspended account's still-valid token while `/api/goal-plans/history` returns 403. The generated user was cleaned up. Source confirms `AssessmentQuizController` has `AuthGuard` only, while Foundation's interceptor performs a current Auth status check. This proves a private-history access mismatch for the observed endpoint. It does not prove that every Assessment or Learning route has the same runtime outcome. Versioned assessment-attempt and Practice Coach routes also lack `ActiveAccountGuard` in source, but remain source-only observations here. No implementation change was made.

## Event and shared contract flows

| Event family | Owner intent and consumer behavior | Contract / recovery boundary |
|---|---|---|
| `payment.order.completed` and retry topics | Payment is authoritative for the paid order. Learning consumes completed/refunded events through its local consumer and updates Learning-owned enrollment state. Notification consumes completion for payment email. | Kafka schemas live in `packages/kafka-client`; Learning owns its local dedupe/transaction and local failed events. No live broker or settlement proof in this shard. |
| `learning.enrollment.created` and retry topics | Learning produces enrollment intent from its outbox; Notification creates an email projection. | Learning validates payload and identity before publishing; delivery/read row remains Notification-owned. |
| `learning.completion.decided.v1` and `learning.certificate.issued.v1` | Learning emits completion/certificate lifecycle facts after its owner decision; Notification creates in-app recipient projections. | Learning pins the completion fingerprint/certificate identity to its local outbox dedupe key; Notification uses event ID upsert. Learning does not delegate grading or certificate issuance to Notification. |
| `learning.qa.question.created.v1` and `learning.qa.answer.created.v1` | Learning produces recipient-specific Q&A intent; Notification stores a private in-app projection with route metadata. | Recipient and event identity are carried by the shared schema; Q&A access remains a Learning authorization decision. |
| Dead-letter/replay | Each consumer is replayed by its owner endpoint; Learning requeue validates local domain preconditions, and Notification replay rebuilds its registered route table then validates envelope and topic payload. | Internal secret/scope and consumer identity are checked. The shared transport helper does not own domain replay authorization. |

Source evidence: `services/learning-service/src/lib/outbox.ts:29-71,110-221,260-424`; `services/learning-service/src/lib/kafka-consumer.ts:290-317`; `services/notification-service/src/notification/notification-events.service.ts:120-145,153-398`; `packages/kafka-client/src/index.ts:233-260,341-375,644-708`; `services/notification-service/src/notification/notification.controller.ts:74-91`. The catalog in `workspace-routes-events.json` lists the Learning and Payment topic families. The event table is a slice-level trace, not a claim that all workspace consumers/callers have been reconciled.

### F03 — Notification event-handler tests are synthetic

`notification-events.service.test.ts` contains two declarations. The completion test directly calls `prismaMock.notification.upsert`; the duplicate-payment case manually performs the upsert and emulates the `status === 'SENT'` conditional. Neither calls a registered route handler, `replayDeadLetter`, or the real `NotificationEventsService` consumer setup. In source, the service registers Payment, Enrollment, Completion, Certificate, Q&A-question and Q&A-answer handler families and applies schemas/retry routes during startup. The full test shard reports 13/13 Notification variants passing, but these two cases do not establish handler registration, schema behavior at the handler boundary, retry/replay semantics, recipient lookup or broker delivery. This is a coverage gap; no test or production code was changed.

## Test inventory and evidence strength

The durable per-declaration mapping is [learning-test-map.json](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/blob/82063e0514db9204f2cad6ca9295ab0351a5b9c0/tasks/audits/next-stage/core-audit/learning-test-map.json). It retains each registration/title template, callback, exact assertions, source imports, setup hooks, runner variants/results, and semantic overlay.

| Owner | Declarations | Runner variants | Captured result |
|---|---:|---:|---|
| Learning | 395 | 446 | 446 passed |
| Notification | 13 | 13 | 13 passed |
| `packages/types` | 87 | 144 | 144 passed |
| `packages/nestjs-common` | 18 | 18 | 18 passed |
| `packages/kafka-client` | 7 | 7 | 7 passed |
| `packages/env-validator` | 3 | 3 | 3 passed |
| **Total** | **523** | **631** | **631 passed; 0 declarations unmatched** |

Runner reports are dated 2026-10-07. One parameterized Quiz threshold title was joined to its runner expansion using source `QUIZ_PASS_SCORE=70`; all other joins use owner + file + suite + exact title/title-template. This mapping reconciles declarations to the captured reports. It does not constitute a rerun or proof beyond the retained callbacks/assertions. The Learning completion database test uses unique generated development IDs, a development-target guard and `afterAll` cleanup; Course/Auth calls are mocked. The other cases are mainly service/helper mocks. No live Kafka, email provider, human participant or provider-money operation is represented.

The map records tests as evidence of their assertions, not blanket domain acceptance. In particular, shared helper tests cannot prove every API consumer, Nest guard unit tests cannot prove every gateway route, and Kafka helper tests with a mock broker cannot establish live partitioning/retry/DLQ delivery.

## Schema and captured data

Initial snapshot `data-before.json` was captured at 2026-10-07 16:04:04Z; `data-final.json` at 17:21:49Z. Static comparison found 38 Learning Prisma models against 39 physical tables (including the migration table), and 1 Notification model against 2 physical tables. It reported no missing model tables or columns. Initial catalogs contained 33 Learning foreign keys / 162 indexes and 0 Notification foreign keys / 8 indexes. Foreign-key and index catalogs were unchanged between the initial and final snapshot. The comparison parser explicitly does not prove full semantic drift.

The supplied Prisma-to-live SQL diff has these distinct classes; it is not authorization to run destructive DDL:

| Owner | Difference | Classification and disposition |
|---|---|---|
| Learning | Eight existing Q&A/community indexes are dropped/recreated with `created_at DESC` ordering. | Query-plan/performance semantics may differ even though names and indexed columns remain. Reconcile intended query ordering and migration history; do not drop blindly. |
| Learning | Live `questions_course_id_idx` has no Prisma declaration. | Additional index; possible leading-column overlap with the course/visibility/date index is not sufficient proof that it is unused. Keep pending query/cascade consumer review. |
| Learning | Live `failed_events_status_created_at_idx` was added by migration but is absent from Prisma schema. | Migration/schema drift; inspect DLQ query consumers and desired declarative representation before cleanup. Preserve. |
| Learning | `community_reports.updated_at` has a `CURRENT_TIMESTAMP` database default in SQL while Prisma declares `@updatedAt`. | Semantic default drift that can affect direct SQL/insert behavior; reconcile owner intent. |
| Learning | Three long generated index names are renamed, with the same indexed definitions. | Naming-only difference; no row/data change implied. Keep compatibility until migration and diagnostics consumers are reconciled. |
| Notification | `notifications.updated_at` has a `CURRENT_TIMESTAMP` database default in SQL while Prisma declares `@updatedAt`. | Semantic default drift; reconcile owner intent. |
| Notification | One long source-resource index is renamed with the same indexed columns. | Naming-only difference; no row/data change implied. |

The exact captured SQL is in `learning-schema-diff.sql` and `notification-schema-diff.sql`; the schemas are `services/learning-service/prisma/schema.prisma` and `services/notification-service/prisma/schema.prisma`. No schema or migration was changed.

Across the captured history comparisons, core counts/hashes remained stable for GoalPlan (26), FoundationPracticeAttempt (28), AssessmentAttempt (8), CompletionDecision (12), Certificate (5) and MasteryEvidence (2). Learning journey events changed 293 → 294 → 295; Notification rows changed 108 → 109 → 111. Attribution for those additive rows is **unknown**; this audit does not claim no database writes. The direct-signup scenario's unique user was removed. The row changes are not attributed to it without matching evidence.

Parent diagnostics report `PRACTICE_COACH_ENABLED` and `GEMINI_API_KEY` absent from Learning `.env`; effective process overrides are unknown. Thus the configuration capture does not prove the provider is disabled in every running process, and this shard makes no live-generation claim.

## Findings for root reconciliation

| ID | Finding | Evidence status / disposition |
|---|---|---|
| F02 | Suspended stale-token Quiz history returned 200 while GoalPlan history returned 403. | Runtime verified for those two reads; root must reconcile exact route disposition against current-account policy. No fix in this read-only audit. |
| F03 | Notification event tests do not invoke real handlers. | Source and callback verified; the 13 passing variants do not close the handler-path gap. |
| F05 | Credentials registration accepted requested `CREATOR` role in one bounded scenario. | Development observation; signup/application/approval source and test reconciliation belongs to root. Do not infer durable eligibility. |
| Data attribution | Learning events and Notification row counts increased in audit snapshots. | Values verified; cause is unknown. No historical row was edited or deleted. |
| Schema disposition | Prisma/live SQL differ in index direction, extra indexes, defaults and index names. | Captured diff verified; semantics and deprecation cutoffs remain unresolved. Preserve indexes and records. |

## Reviewed-file ledger and remaining boundary

The JSON map's `reviewedFileLedger.directlyReviewedSections` records each file and the exact scope inspected. That scope includes the complete `ActiveAccountGuard`, selected Assessment/Quiz controller classes, the Foundation status interceptor and Observation guard declarations, Learning completion entry/outbox recovery paths, Notification event registration/private reads and both synthetic event-test callbacks, the relevant Prisma models/indexes, and Kafka topic/schema/dispatch helpers. It does not describe every listed source file as fully reviewed.

Route-decorator/registration inventory only (not full controller semantics): Learning `learning.controller.ts`, `enrollment.controller.ts`, `community.controller.ts`, `practice-coach.controller.ts`, `dlq.controller.ts`, `operations-metrics.controller.ts`, `reconciliation.controller.ts`, `retrieval-definition.controller.ts`, and `health.controller.ts`; Notification `notification.module.ts` and `health.controller.ts`; shared `packages/nestjs-common` guard files. Per-test-file imports and test declarations are enumerated in the JSON map; enumeration is not a deep review of every imported helper or the full workspace caller graph.

This shard leaves the root audit gate PENDING for source-wide caller/orphan accounting, exact event consumer joins beyond the reviewed paths, and integrated signup/schema/data-attribution reconciliation. It provides no five-lane proposal and does not mark M6 or another stage open. Human usefulness, actual reviewer workload/SLA and learning effectiveness remain separate human-validation evidence; technical tests here do not claim them.
