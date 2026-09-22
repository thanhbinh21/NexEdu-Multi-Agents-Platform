# NexEdu full-system inventory

**Audit revision:** `e4c1b47` + development working tree fixes  
**Audit date:** 2026-09-22  
**Latest evidence:** [`full-system-audit-2026-09-22.md`](../evidence/full-system-audit-2026-09-22.md)

## System shape

NexEdu gồm Next.js Web, Kong Gateway, bảy NestJS service, bảy Prisma database owner, Kafka/outbox workers, shared packages và ops-evidence service. Inventory static đã quét 14 workspace, 7 backend service, 46 controller, 280 route declaration, 99 Prisma model, 85 migration directory, 16 Kafka topic, 79 page file, 10 compatibility/redirect page và 146 test file.

```text
Web -> Kong JWT/route policy -> owner service -> service database
                                      |
                                      +-> transactional outbox -> Kafka
                                               -> enrollment, notification,
                                                  certificate, evidence, DLQ
```

Các boundary chính:

- **Auth:** user, session, role, OAuth/reset, Creator application, support identity và audit.
- **Course:** catalog, chapter/lesson, immutable version, goal pack/unit, skill/path, Creator authoring, discovery và moderation.
- **Learning:** enrollment/progress, assessment, objective/practical/retrieval evidence, knowledge state, mastery, next action, certificate và Q&A.
- **Payment:** order, SePay boundary, entitlement facts, refund, earnings/payout safe-off.
- **Media:** storage abstraction, protected delivery, attachment authorization.
- **Notification:** in-app/mail delivery boundary.
- **Ops evidence:** projection, anomaly, replay/quarantine preview; workers safe-off trong development config.

## Capability inventory

| Capability | Purpose → implementation → integration | Runtime/UI evidence | Data/logic risk | Disposition |
|---|---|---|---|---|
| Identity/session/account | Auth owns credentials, JWT/refresh, role and support identity; Kong injects identity headers | Pilot login and all role journeys pass; anonymous protected redirect pass | Revoked-session/direct-service checks remain a boundary regression to keep | KEEP |
| Authorization/ownership | Shared guards, owner policies, internal-secret guard; media role normalization | Pilot Creator/Admin/learner isolation; media uppercase `ADMIN` regression | Header trust assumes Kong deployment boundary | KEEP |
| Course/content/version | Course owns draft/publish/version/lesson and completion policy | Pilot I1/A2; Phase 72 published path/admin surfaces | Legacy and goal-unit routes need consistent vocabulary | KEEP |
| Goal/gap/minimal learning | Goal plan pins pack/version, projects skill gaps and learner path | Phase 72 goal journey through Kong and persisted pack version | Keep version/producer references immutable | KEEP |
| Objective assessment | Versioned item, attempt, deterministic grading, correction lineage | Pilot S4 wrong answer → retry → pass; learning suite 255 tests | Attempt state must remain idempotent under retry | KEEP |
| Practical review | Task/rubric/submission/reviewer approval create evidence | Phase 72 learner → Creator queue → review → mastery | Human effectiveness is separate `HUMAN VALIDATION PENDING` | KEEP |
| Retrieval/spaced review | Purpose-aware item, server grading and deterministic scheduler | Phase 72 queue/review/recommendation pass | Preserve producer/version and revoke semantics | KEEP |
| Mastery/next action | Knowledge state projection, evidence aggregation, lexicographic recommendation | Phase 72 mastery evidence and recommendation pass after READY early-return fix | Projection freshness and supersession need ongoing regression | KEEP |
| Commerce/entitlement/refund | Payment order/outbox, enrollment signal, refund/revocation and access checks | Pilot S2/A1/S5; Phase 18 5/5; seeded paid/refunded fixtures | Real provider webhook needs external credential; fixture does not claim settlement | KEEP |
| Completion/certificate | Completion policy, decision and certificate verification/detail | Pilot S4 certificate pass and detail route verified | Preserve courseVersion and decision lineage | KEEP |
| Creator publishing | Authoring, preflight, provenance, review and publish through Instructor compatibility shell | Pilot I1 and Phase 72 instructor/admin surfaces | Merge vocabulary; keep owner boundary | MERGE / FIX |
| Admin/operations | Support, moderation, orders, learner report, audit and bounded ops | Pilot S5/I2/A1/A2; ops startup safe-off | Replay/quarantine workers remain explicitly disabled | KEEP |
| Media/protected access | Storage provider, signed/local delivery and enrollment/owner/admin policy | 53 media tests; service runtime startup | Provider delivery outside local fixture still needs credential | KEEP |
| Q&A/support/notification | Learner question, Creator answer, support context/reply/resolution, event notification | Pilot S3/S5 and Q&A axe pass; dashboard notification list absent | Notification surfacing is P2 disconnected UI | IMPROVE |
| Technology discovery/provenance | Source-backed opportunity maps to goal/concept/learning unit | Phase 18 responsive route; canonical/Phase 22 fixtures | No generic trend feed by design | KEEP |
| Kafka/outbox/retry/DLQ | Transactional outbox, retry topics, idempotent consumers and DLQ contracts | Kafka/Kong healthy; service consumers/outbox start; smoke 16/16; architecture/unit pass | Failure injection/DLQ replay remains operational debt, not core user capability | KEEP |
| AI-assisted capability | Practice Coach/Draft Assistance with deterministic fallback/provider gates | Provider flags safe-off; deterministic/fallback tests only | No measured task value, grounding, cost or latency | DEFER |
| UI/UX system | Shared shells, loading/error/empty states, responsive and accessibility primitives | Pilot/Phase 72 keyboard, 200% zoom, responsive and axe checks pass | 226 lint warnings, notification surfacing and terminology polish | IMPROVE targeted |

## Verification matrix

Status vocabulary: `PASS / FAIL / BLOCKED / NOT VERIFIED / NOT APPLICABLE`. `PASS` below is scoped to the active development path and evidence named; safe-off/external provider rows are not silently promoted to active capability.

| Capability | Status | Evidence / limit |
|---|---|---|
| Identity and sessions | PASS | Smoke, pilot role logins, anonymous redirect; disposable accounts only |
| Authorization and ownership | PASS | Pilot cross-role/owner paths; media admin regression; internal guards in architecture tests |
| Goal, gap, learning path | PASS | Phase 72 goal-to-next-action flow through Web → Kong → services → DB |
| Objective/practical/retrieval evidence | PASS | Phase 72 practical approval/mastery/retrieval; Pilot S4 assessment retry; 255 learning tests |
| Mastery/next action | PASS | Evidence visible after READY projection; recommendation endpoint asserted |
| Course/content/publishing | PASS | Pilot I1/A2 and Phase 72 role surfaces; version/publish data persisted |
| Payment/entitlement/access | PASS | Pilot S2/A1/S5, Phase 18 revoke/access recovery, seeded completed/refunded states |
| Completion/certificate | PASS | Pilot S4 assessment pass → certificate detail verification |
| Creator/Admin operations | PASS | Pilot S3/I1/I2/S5/A1/A2; Phase 72 admin/instructor surfaces |
| Media delivery | PASS | 53 media tests and service startup; external storage provider not claimed |
| Q&A/support | PASS | Pilot Q&A answer and support reply/resolution; Q&A axe pass |
| Notification surfacing | NOT VERIFIED / P2 | Event boundary exists; dashboard bell/list is not connected |
| Kafka/outbox normal startup | PASS | Kafka/Kong healthy, all consumers/outbox workers started, smoke 16/16 |
| Kafka failure injection/DLQ replay | NOT VERIFIED / DEFER | Ops workers safe-off; no new runtime harness added |
| Technology discovery/provenance | PASS | Phase 18 responsive surface and canonical/Phase 22 source-backed fixtures |
| UI/UX core | PASS with P2 debt | Pilot/Phase 72 axe, keyboard, 200% zoom and viewport checks; targeted polish remains |
| AI provider/value | NOT APPLICABLE for core | Provider is intentionally safe-off; no Agent implementation authorized |

## State classification

- **Active and accepted:** identity, authorization, course/version, learning evidence/mastery/next action, assessment/practical/retrieval, commerce/access/refund, certificate, Creator/Admin, media, Q&A/support and technology discovery.
- **Implemented with bounded P2:** notification dashboard surfacing, terminology/compatibility copy, lint/design cleanup.
- **Safe-off/provider-gated:** payout creation, anomaly sweep, evidence consumer, quarantine expiry, transcript provider, optional storage providers and AI provider paths.
- **Retired/compatibility:** Community redirects to Support; `/creator` and Instructor names share the compatibility tree; legacy course routes remain alongside canonical goal paths.
- **No essential orphan:** every active capability has an owner, data authority, normal UI/API path and current disposition. No capability is added from a missing micro-feature.

## Development stop decision

Core acceptance is complete with no open P0/P1. Keep the inventory and evidence report as the current status record; defer P2 cleanup and do not create a new roadmap phase. Any future AI/Agent research must be a separate evidence-gated decision with a deterministic baseline and explicit stop criteria.

## Retest status 2026-09-22

Runtime hiện có đã được khôi phục và kiểm tra lại: Docker/Kafka/Kong, bảy service database/migration, sáu owner service, ops-evidence và Web đều chạy theo topology repository. Evidence mới nhất là `pnpm test:smoke` 16/16, full workspace test pass sau khi ổn định test CLI process, architecture 8/8, Phase 7.2 6/6, Phase 7.1 pilot 13/13 và Phase 18 5/5. Web lint có 0 lỗi (226 warning hiện hữu) và production build tạo đủ 68 route.

Một lỗi upstream login paid learner chỉ xuất hiện một lần trong lượt pilot đầu, sau đó targeted/full rerun trên seed sạch đều pass; không có reproduction deterministic để sửa business code. Đây là runtime flake cần quan sát, không làm thay đổi disposition của capability. Không có P0/P1 mới; trạng thái core vẫn `PASS`, UI vẫn `PASS with P2 debt`, notification surfacing vẫn `NOT VERIFIED / P2`, AI provider vẫn `NOT APPLICABLE for core` và không được mở rộng trong lượt này.
