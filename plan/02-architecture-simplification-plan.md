# NexEdu Architecture Simplification Plan

> **SUPERSEDED 2026-08-19:** giữ làm provenance. Current topology và roadmap nằm tại [`docs/discovery`](../docs/discovery/README.md).

> Mục tiêu: giảm distributed complexity trước khi xây deterministic assessment core và agent experiment.  
> Tiền điều kiện: Cleanup Plan exit gate đã đạt hoặc mọi exception được chấp nhận.  
> Nguyên tắc: preserve behavior/contracts, migrate incrementally, rollback được, không big-bang.

## 1. Decision summary

### Service boundary decision

| Component | Decision | Rationale |
|---|---|---|
| Auth | Keep | Identity, token, governance và admin/support là security boundary riêng. |
| Course | Keep, simplify internals | Content/catalog/transcript là bounded context lớn; bỏ self-Kafka read model, không gộp Learning. |
| Learning | Keep and absorb AI/assessment | Enrollment, progress, assessment, completion, certificate cùng tạo learning outcome invariant. |
| AI service | Merge into Learning, then retire | Chỉ 1 model/6 route, không provider call/Kafka/frontend producer; sync certificate coupling cho thấy boundary không độc lập. |
| Payment | Keep | Payment trust boundary, VNPay, accounting/audit và transactional outbox cần isolation. |
| Media | Keep | Object storage/upload lifecycle có operational boundary riêng. |
| Notification | Keep | Async provider/failure isolation và event fan-out hợp lý dù service nhỏ. |
| Community | Keep, optional deployment | Cohesive social domain với 5 models/21 routes; merge không giúp thesis hay core reliability. |
| Kong | Keep | Single ingress, JWT verification và injected identity headers. |
| Web BFF/server actions | Keep, constrain | Không chứa business invariant; chỉ adapt UI-to-Gateway contracts. |

Target: **7 backend services**, không phải modular monolith toàn hệ. Việc giảm từ 8 xuống 7 giải quyết boundary yếu nhất mà không trộn payment/media/notification/auth vào một deployable khó vận hành.

## 2. Pattern decision register

| Pattern/technology | Decision | Target use |
|---|---|---|
| Microservices | Simplify | Giữ cho bounded/operational boundaries thật; không tách service chỉ vì một model. |
| Synchronous REST | Keep | Authoritative reads/commands cần immediate response; typed client, timeout, error mapping. |
| Kafka | Narrow | Chỉ integration events thật sự async: payment->enrollment, notification fan-out, lifecycle events có external consumer. |
| Transactional outbox | Keep | Payment/Learning critical state + event trong cùng transaction. |
| Retry/DLQ | Keep, standardize | Consumer retry có bounded backoff, idempotency, DLQ ownership và replay policy; tránh sleep dài trong message handler. |
| Inbox/deduplication | Use selectively | Event ID/business unique key tại consumer quan trọng; không xây generic framework trước nhu cầu. |
| Redis | Narrow | Auth/session và measured cache-aside; bỏ unused AI Redis và Course self-maintained read model. |
| CQRS | Remove as architecture claim | Prisma query + command methods là đủ; không có reason cho separate event-driven read model hiện tại. |
| Event Sourcing | Remove as architecture claim | `Order` là operational state; giữ `OrderEvent` như immutable lifecycle/audit history và reconciliation evidence. |
| Saga | Do not introduce | Payment-to-enrollment choreography + reconciliation đáp ứng flow hiện tại; thêm saga chỉ khi có multi-step compensation thật. |
| Generic command/query bus | Do not introduce | Nest service/module methods rõ hơn cho quy mô hiện tại. |
| Repository abstraction over Prisma | Do not introduce globally | Chỉ dùng khi aggregate/testing requirement cụ thể chứng minh lợi ích. |
| DDD | Use lightly | Bounded context, invariant, aggregate ownership, ubiquitous language; tránh ceremony tactical layers. |
| Workers | Keep only async work | Transcript processing, outbox relay, Kafka consumers; remove Course read-model worker. |
| MCP | Later | Stable internal capability contracts first; optional adapter after interoperability/security readiness gates. |

## 3. Current and target architecture

### Current critical path

```text
Web -> Kong -> Course ---------> Course DB
            -> Payment --------> Payment DB --outbox/Kafka--+
            -> Learning -------> Learning DB <-------------+
                  | synchronous /internal/quiz/check
                  v
               AI service -----> AI DB

Course mutation -> Kafka course.* -> Course read-model worker -> Redis
Course mutation ------------------------------ direct cache invalidation
```

### Target critical path

```text
Web -> Kong -> Auth / Course / Learning / Payment / Media / Community
                                      |
                                      +--> Notification (via integration events)

Payment DB --transactional outbox--> Kafka --> Learning consumer --> Learning DB
                                                       |
                                                       +--> enrollment/progress
                                                       +--> assessment attempt
                                                       +--> completion/certificate
                                                       +--> outbox/recovery audit

Course: Prisma authoritative reads + optional cache-aside Redis
Learning: local deterministic invariant evaluation; no AI-service HTTP hop
```

### Ownership after simplification

- Course owns course/chapter/lesson, transcript, publish state, required curriculum metadata and certificate template configuration.
- Learning owns enrollment, progress, assessment session/attempt state, completion and issued certificate.
- Payment owns price-trusted order/payment/payout/audit.
- Integration uses public/internal API or versioned event; never another service's database at runtime.

## 4. Architecture invariants

1. Gateway remains the only normal external ingress; protected routes consume gateway-injected identity.
2. `/internal/*` requires `x-internal-secret` during this plan; stronger workload identity is future hardening.
3. Public response stays `ApiResponse<T>` with numeric `code`.
4. Each database has one owning service; cross-database copy is an offline migration job, never runtime access.
5. Integration events have versioned schema, `eventId`, `occurredAt`, trace/correlation metadata and explicit owner.
6. Critical consumers are idempotent and verify business end state, not only message delivery.
7. Every phase supports coexistence and rollback until the old path is explicitly retired.

## Phase 0 — Architecture contracts and measurement

### ARC-001 — Write ADRs for the target boundaries

- **WHY:** service merge/pattern removal affects long-lived contracts and must not live only in an implementation diff.
- **WHAT:** ADRs for AI->Learning merge, Course read-model removal, Kafka scope, Payment audit-history terminology and MCP-LATER.
- **AFFECTED AREA:** `docs/decisions/`, architecture docs.
- **RISK:** ADR describes desired future as current state.
- **DEPENDENCY:** Cleanup exit gate.
- **VERIFICATION:** each ADR has context/options/decision/consequences/status/rollback and links to source evidence.

### ARC-002 — Freeze compatibility contracts and SLO-like baselines

- **WHY:** simplification must prove no product regression and quantify whether removed components earned their cost.
- **WHAT:** snapshot Kong routes, AI quiz bodies/statuses, Learning certificate behavior, Course query results/cache hit/latency, Kafka lag/error and process/resource counts.
- **AFFECTED AREA:** contract tests, observability dashboards/scripts, plan evidence.
- **RISK:** insufficient production-like traffic makes performance comparison weak.
- **DEPENDENCY:** ARC-001.
- **VERIFICATION:** replayable smoke/contract suite; documented p50/p95/error baseline in a controlled environment.

### ARC-003 — Define rollback and migration controls

- **WHY:** DB/service consolidation and routing changes are high-risk even with little current data.
- **WHAT:** feature/routing flags, read-only maintenance window rules, backup/restore command, per-phase rollback owner and stop conditions.
- **AFFECTED AREA:** deployment/runbook/config documentation.
- **RISK:** flag itself creates divergent behavior.
- **DEPENDENCY:** ARC-002.
- **VERIFICATION:** rehearse rollback on the normal development runtime; use an isolated environment only if the current runtime cannot provide the required clean state. No production migration in this work item.

## Phase 1 — Consolidate AI/assessment into Learning

### ARC-110 — Characterize and freeze current AI behavior

- **WHY:** current AI service is incomplete but its existing `/ai` contract and certificate check must be preserved during merge.
- **WHAT:** contract tests for quiz submit/status/check, expiry, scoring threshold, authorization and error paths; document absence of create-session producer as a known gap, not silently fix it.
- **AFFECTED AREA:** AI, Learning client, Kong route tests.
- **RISK:** codifying a defect as final domain behavior.
- **DEPENDENCY:** ARC-002.
- **VERIFICATION:** tests pass against existing service; known gaps have explicit expected-failure/issue IDs.

### ARC-111 — Design the Learning assessment module boundary

- **WHY:** moving files/database without a domain boundary would only create a larger controller.
- **WHAT:** define `AssessmentSession` application API preserving current semantics, ownership rules and error codes; separate pure scoring/check functions from HTTP adapter and persistence. Do not add LLM generation, item bank or thesis agents.
- **AFFECTED AREA:** Learning module/spec, shared contract types if truly shared.
- **RISK:** premature full assessment redesign expands scope.
- **DEPENDENCY:** ARC-110.
- **VERIFICATION:** design review maps every current AI operation to exactly one target operation; no unrelated feature requirement.

### ARC-112 — Add target schema with additive migration

- **WHY:** Learning must own assessment state before runtime routing can move.
- **WHAT:** add equivalent session table/model in Learning via migration; preserve source IDs/timestamps/status/json fields and constraints. Development migration history may be edited, squashed, or recreated when needed to establish the Neon baseline.
- **AFFECTED AREA:** Learning Prisma schema/migration/generated client.
- **RISK:** name collision, JSON/enum/default mismatch, deploy ordering.
- **DEPENDENCY:** ARC-111; use the existing Neon development database. Production/shared migration is out of scope.
- **VERIFICATION:** migration on Neon development; schema diff; round-trip fixture parity; `prisma generate`; use a separate database only when the existing target cannot provide required isolation or clean state.

### ARC-113 — Implement a one-off audited data-copy utility

- **WHY:** runtime cross-service DB reads are forbidden, but existing AI rows must be preserved.
- **WHAT:** offline utility reads source export and writes target idempotently in batches; checkpoint, dry-run, row count/hash/reject report; never logs answer data/secrets.
- **AFFECTED AREA:** migration scripts/runbook, no normal service path.
- **RISK:** data loss, duplicate IDs, sensitive assessment leakage.
- **DEPENDENCY:** ARC-112.
- **VERIFICATION:** synthetic and sanitized copy; source/target counts plus field-level checksum; rerun is no-op; restore rehearsal.

### ARC-114 — Run Learning-owned API in shadow/compatibility mode

- **WHY:** target behavior must be compared before switching callers.
- **WHAT:** implement current AI operations in Learning; for read/check operations optionally shadow both paths and compare structured result without double-writing. Mutation shadow uses fixture or explicit dual-write migration design only—never blind double submit.
- **AFFECTED AREA:** Learning assessment module, internal diagnostics.
- **RISK:** divergent scoring/status or sensitive comparison logs.
- **DEPENDENCY:** ARC-112, ARC-110.
- **VERIFICATION:** golden contract suite and shadow mismatch rate zero on approved dataset; logs redact question/answer content.

### ARC-115 — Remove Learning's synchronous AI HTTP dependency

- **WHY:** certificate invariant currently crosses service/database and has a lost-trigger gap.
- **WHAT:** switch certificate eligibility check to local assessment application service behind a reversible flag; preserve unavailable/error semantics during rollout, then simplify once stable.
- **AFFECTED AREA:** Learning controller/service/env, AI internal route caller.
- **RISK:** certificate issued/withheld incorrectly.
- **DEPENDENCY:** ARC-114, completed data copy, invariant tests.
- **VERIFICATION:** matrices for before/after lesson-first and quiz-first ordering, duplicate requests, expiry and unavailable simulation; zero duplicate certificate.

### ARC-116 — Move external `/ai` routes without breaking clients

- **WHY:** Kong exposes `/ai`; even without repo UI callers, external/manual clients may exist.
- **WHAT:** route `/ai` compatibility paths to Learning adapter or proxy, retain request/response/status, emit deprecation headers/telemetry if a future route rename is chosen.
- **AFFECTED AREA:** Kong, Learning HTTP adapter, deploy config.
- **RISK:** authentication/health exemption drift and unexpected callers.
- **DEPENDENCY:** ARC-115.
- **VERIFICATION:** black-box old-route contract tests through Kong; auth negative tests; access telemetry confirms target handles traffic.

### ARC-117 — Retire AI service and database safely

- **WHY:** merge yields value only after eliminating its deployable, Redis/env/routing and DB operational burden.
- **WHAT:** observe no calls/writes for agreed soak period; take final export when retention needs it; disable then remove service from compose/workspaces/Kong. Development database cleanup follows the task scope; production/shared database retention or deletion requires explicit approval.
- **AFFECTED AREA:** AI workspace, compose, root scripts, Kong, env examples, deployment/runbook.
- **RISK:** hidden caller or late write; irreversible data loss.
- **DEPENDENCY:** ARC-113–116, rollback criteria satisfied.
- **VERIFICATION:** no traffic, target counts/checksums, root build/test, compose/Kong validation, rollback route tested before final deletion.

## Phase 2 — Simplify Course read architecture

### ARC-210 — Prove Course catalog events are self-consumed only

- **WHY:** source shows Course produces `COURSE_*` and its own read-model worker consumes them, but external consumers must be ruled out.
- **WHAT:** inventory topic producers/consumers in repo and runtime consumer groups; measure Redis benefit, lag and stale-read incidents.
- **AFFECTED AREA:** Course event publisher/consumer, Kafka topics, observability.
- **RISK:** untracked external analytics/integration consumer.
- **DEPENDENCY:** ARC-002.
- **VERIFICATION:** code + broker metadata + owner sign-off; do not remove topics on repo search alone.

### ARC-211 — Establish a simple authoritative Course read path

- **WHY:** current mutation can commit DB then fail Kafka publish, while direct cache invalidation already exists.
- **WHAT:** make Prisma authoritative; use cache-aside with bounded TTL/explicit invalidation only if measurements justify Redis; add consistency/latency characterization tests.
- **AFFECTED AREA:** Course query/read-store/cache modules.
- **RISK:** latency regression or cache stampede.
- **DEPENDENCY:** ARC-210.
- **VERIFICATION:** result parity, p95 within accepted threshold, stale-read tests, Redis-down behavior degrades to DB safely.

### ARC-212 — Stop producing self-read-model events

- **WHY:** self-Kafka adds non-transactional failure and deployment complexity without service decoupling.
- **WHAT:** behind flag, stop publish for events with no external consumer; keep any true integration event and give it explicit owner/version/outbox decision.
- **AFFECTED AREA:** Course mutation controllers/services, topic constants.
- **RISK:** hidden consumer loses updates.
- **DEPENDENCY:** ARC-210, ARC-211.
- **VERIFICATION:** shadow/soak comparison, broker traffic, query correctness, mutation success when Kafka unavailable.

### ARC-213 — Retire read-model consumer, warmup and process mode

- **WHY:** worker/process flags/scripts become dead after authoritative read cutover.
- **WHAT:** remove read-model worker/consumer/warmup, related Redis indexes/keys and compose process; preserve transcript and enrollment workers.
- **AFFECTED AREA:** Course source/scripts/package/compose/env/runbook.
- **RISK:** accidentally remove unrelated worker bootstrap or shared cache.
- **DEPENDENCY:** ARC-212 soak period.
- **VERIFICATION:** process topology contains only required workers; course CRUD/list/search contract and performance suite; Kafka-down Course smoke.

### ARC-214 — Decommission unused topics and Redis structures

- **WHY:** unused infrastructure artifacts continue operational ambiguity.
- **WHAT:** deprecate topic names, wait retention/consumer window, then remove config; delete only namespaced Course read-model keys through explicit dry-run list.
- **AFFECTED AREA:** Kafka config/shared topic constants, Redis data/runbook.
- **RISK:** destructive broad key deletion or late consumer.
- **DEPENDENCY:** ARC-213 and explicit infrastructure approval.
- **VERIFICATION:** resolved key prefix, backup if material, no active consumer groups, post-change health/metrics.

## Phase 3 — Make integration reliability explicit and small

### ARC-310 — Define the minimal event catalog

- **WHY:** event-driven architecture should express cross-boundary facts, not internal implementation steps.
- **WHAT:** catalog active topic, producer, consumer, schema/version, business key, delivery expectation, outbox source, retry/DLQ owner and retention. Delete no event yet.
- **AFFECTED AREA:** Payment, Learning, Notification, Course, Kafka package/docs.
- **RISK:** undocumented consumers.
- **DEPENDENCY:** ARC-210.
- **VERIFICATION:** every configured topic has at least one justified producer/consumer or a deprecation task.

### ARC-311 — Standardize idempotency by use case

- **WHY:** paid enrollment is protected well, but there is no consistent proof for every critical consumer.
- **WHAT:** choose event ID, source business ID or unique domain key per consumer; add atomic check+mutation tests. Add inbox table only where existing aggregate uniqueness cannot prove safety.
- **AFFECTED AREA:** Learning/Notification/Payment consumers and schemas only where necessary.
- **RISK:** generic inbox over-engineering or non-atomic dedupe.
- **DEPENDENCY:** ARC-310.
- **VERIFICATION:** duplicate, reordered and replayed event tests result in identical end state.

### ARC-312 — Replace blocking retry behavior

- **WHY:** sleeping inside Kafka message handler can hold partitions and amplify lag.
- **WHAT:** define bounded immediate retries and broker/topic-based delayed retry or explicit requeue; preserve headers/trace/attempt; DLQ after policy limit.
- **AFFECTED AREA:** shared Kafka client, service consumers, retry topics/config.
- **RISK:** message loss, retry storm, ordering changes.
- **DEPENDENCY:** ARC-310, characterization tests.
- **VERIFICATION:** fault tests for transient/permanent errors, lag observation, exactly one business effect, DLQ payload/trace intact.

### ARC-313 — Establish one DLQ ownership model

- **WHY:** Learning has actual DLQ persistence; Course exposes `FailedEvent` without visible writer.
- **WHAT:** choose central operational view or service-local ownership explicitly; preserve domain replay handlers, auth and audit; migrate/retire Course model via Cleanup migration procedure.
- **AFFECTED AREA:** Learning/Course admin APIs, schemas, UI, runbooks.
- **RISK:** loss of incident visibility or unsafe generic replay.
- **DEPENDENCY:** CLN-030/031, ARC-310.
- **VERIFICATION:** injected poison event visible once, authorized replay follows supported handler, resolve/audit lifecycle works.

### ARC-314 — Consolidate outbox runtime primitives, not domain policy

- **WHY:** Payment/Learning outbox workers are structurally similar; duplicate infrastructure fixes can drift.
- **WHAT:** extract only stable lease/poll/publish/mark/retry telemetry primitive after characterization; event construction and transaction stay in owner service.
- **AFFECTED AREA:** Kafka/shared package, Payment/Learning workers.
- **RISK:** shared abstraction couples Prisma schemas or transactions.
- **DEPENDENCY:** ARC-310–312.
- **VERIFICATION:** both worker suites, crash-after-publish test, concurrent poller test, no domain imports in shared package.

## Phase 4 — Clarify Payment architecture without weakening controls

### ARC-410 — Reframe `OrderEvent` as lifecycle/audit history

- **WHY:** current source has operational `Order` plus append-only events; calling this full Event Sourcing overstates reconstruction guarantees.
- **WHAT:** ADR/document naming and invariants; retain immutable events, VNPay audit, projection consistency check and outbox. No data deletion.
- **AFFECTED AREA:** Payment docs, event-history API labels, code comments.
- **RISK:** cosmetic rename breaks clients or auditors misunderstand history.
- **DEPENDENCY:** ARC-001.
- **VERIFICATION:** contract unchanged; audit/reconciliation tests demonstrate history completeness.

### ARC-411 — Define Payment-Learning reconciliation

- **WHY:** delivery retry alone cannot prove every completed order has exactly one enrollment.
- **WHAT:** deterministic report/command compares Payment-owned completed orders via authorized API/export with Learning enrollments, classifies mismatch and re-emits/repairs through idempotent supported paths.
- **AFFECTED AREA:** internal APIs, operational job/runbook, audit.
- **RISK:** cross-service bulk load, privacy leakage, duplicate enrollment.
- **DEPENDENCY:** ARC-311, contract/security review.
- **VERIFICATION:** fixtures for missing/duplicate/out-of-order events; no direct cross-DB runtime access; rerun no-op.

## Phase 5 — Prepare the deterministic thesis substrate

This phase prepares contracts only after simplification; it does not implement agents.

### ARC-510 — Formalize learning-state invariants and version ownership

- **WHY:** agent evidence and recovery are meaningless without deterministic expected state.
- **WHAT:** approve INV-01..INV-10, identify current gaps, owner and data needed for curriculum/assessment versioning; write executable-test plan.
- **AFFECTED AREA:** Learning/Course/Payment domain specs and ADRs.
- **RISK:** invariant conflicts with current product policy.
- **DEPENDENCY:** ARC-117, Course ownership stable.
- **VERIFICATION:** product/architecture review; each invariant maps to data owner and at least one planned test/oracle.

### ARC-511 — Define transport-neutral capability contracts

- **WHY:** fixed workflow and agents must use the same safe substrate; binding to MCP now biases architecture.
- **WHAT:** schemas for `inspect`, `evaluate`, `simulate`, `execute`, `verify`; classify read-only/idempotent/destructive, scope, provenance, error and audit. Implementations are later thesis work.
- **AFFECTED AREA:** spec/types only.
- **RISK:** tool contract leaks raw DB or becomes generic framework.
- **DEPENDENCY:** ARC-510.
- **VERIFICATION:** contract review against hero scenario and negative authorization cases; no transport-specific field required.

### ARC-512 — Record MCP adoption gate

- **WHY:** future teams should not re-open protocol choice without evidence.
- **WHAT:** ADR status `later`; adapter may be added only for multiple clients/interoperability after tool/security tests, with domain contract unchanged.
- **AFFECTED AREA:** ADR/thesis docs.
- **RISK:** accidental permanent ban or premature adoption.
- **DEPENDENCY:** ARC-511.
- **VERIFICATION:** demonstrate direct runner and hypothetical MCP adapter can share the same application interface; no MCP package/deployable added.

## Phase 6 — Architecture exit gate

### ARC-600 — End-to-end verification and failure drills

- **WHY:** fewer components are only an improvement if correctness and recovery remain demonstrable.
- **WHAT:** run old-route compatibility, enrollment flows, course queries, assessment check, certificate gate, payment replay, notification, Kafka/Redis/service outage drills and rollback rehearsal.
- **AFFECTED AREA:** whole platform/test environment.
- **RISK:** test environment hides production topology issues.
- **DEPENDENCY:** all implemented phases.
- **VERIFICATION:** fresh build/lint/test/smoke/Prisma/config checks; pass documented correctness and latency thresholds; zero unauthorized internal route.

### ARC-601 — Remove compatibility layer only after evidence

- **WHY:** proxy/flags/dual paths left indefinitely recreate complexity.
- **WHAT:** after agreed soak and caller telemetry, remove old AI upstream, deprecated flags/routes/scripts/topics; update diagrams/runbooks/inventory.
- **AFFECTED AREA:** Kong, Learning, root scripts, compose, docs.
- **RISK:** late client breaks.
- **DEPENDENCY:** ARC-600 plus owner approval.
- **VERIFICATION:** zero old-path traffic, consumer/client sign-off, rollback release retained for defined window.

## 5. Recommended execution waves

| Wave | Tasks | Deliverable | Safe stopping point |
|---|---|---|---|
| W0 | ARC-001..003 | ADRs, contracts, metrics, rollback | Current system unchanged. |
| W1 | ARC-110..114 | Learning can reproduce AI behavior in shadow | Old AI remains authoritative. |
| W2 | ARC-115..117 | Learning owns assessment; AI retired | Compatibility route still preserved as needed. |
| W3 | ARC-210..214 | Course authoritative simple read path | Redis cache-aside can remain. |
| W4 | ARC-310..314 | Minimal reliable Kafka/outbox/DLQ | Each event has explicit owner/policy. |
| W5 | ARC-410..411 | Honest Payment model + reconciliation | Payment isolation/audit preserved. |
| W6 | ARC-510..512 | Deterministic thesis contracts | No agent/MCP runtime yet. |
| W7 | ARC-600..601 | Verified target and retired compatibility debt | Ready for thesis core implementation. |

## 6. Rollback principles

- Route switch: revert Kong/upstream flag to old AI while both stores are within defined sync window.
- Data migration: never delete source until target count/checksum + soak complete; restore from versioned export.
- Course read path: keep feature flag to old read store until parity/performance gates pass; do not remove worker in same release as first cutover.
- Kafka changes: producer stop precedes consumer/topic deletion by retention + consumer-observation window.
- Schema drop: separate release and explicit approval after application no longer references object.
- If an invariant or contract test fails, stop the wave; do not compensate bằng manual DB edit.

## 7. Architecture definition of done

- Seven service target is running; `ai-service` has no route, process, Redis, DB write or deployment ownership.
- Learning evaluates existing assessment/certificate eligibility locally with preserved compatibility and tests.
- Course no longer publishes Kafka events solely to update its own Redis read model; read-model worker is gone.
- Kafka catalog contains only justified cross-boundary events; critical consumers prove idempotency/retry/DLQ behavior.
- Payment remains isolated and auditable without claiming unnecessary full Event Sourcing.
- No cross-service runtime DB access, generic saga/repository/bus framework or premature agent platform was introduced.
- Transport-neutral deterministic tool contracts and MCP-LATER gate are documented.
- Full verification and failure drills pass, docs reflect actual target, and compatibility debt is either removed or time-boxed with owner.
