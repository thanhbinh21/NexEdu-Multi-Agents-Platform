# Backend Feature Disposition and Historical Obligations

**Purpose:** lock the refactor's treatment of current features before moves or culling. The classifications below are grounded in the current product plan, refactor plan, and registered service modules. They do not authorize a database migration, data deletion, production action, or product behavior change.

`KEEP` preserves current behavior and contract. `REFACTOR` permits behavior-preserving structural work. `MERGE` moves still-used behavior into its active owner. `RETIRE-COMPAT` means stop expanding the legacy path and prove callers/compatibility before removing active code. `REMOVE` applies only to active code/routes after the caller and historical-obligation gates. `DATA-RETAIN` protects stored history; it is not an active-code disposition by itself.

**PO amendment (2026-11-27).** The six legacy product slices are REMOVE in the candidate. Special-purpose source, public entrypoints and data producers retire after current dependencies are detached. Development disposition follows the protected allowlist and single-pass reconstruction. Media and Notification MERGE into Platform while preserving their active contracts. This supersedes the affected historical classifications below. [Owner and data contracts](../roadmap/NEXEDU-DATABASE-ARCHITECTURE-AND-DATA-LIFECYCLE-MASTER-PLAN.md#3-ma-tr?n-as-is--to-be-cho-schema-v?-code)

## Feature classifications

| Feature / current evidence | Disposition | Authority / approver state | Scope and gate |
|---|---|---|---|
| Authentication, sessions, OAuth, Creator credential | KEEP; future REFACTOR direction | PO refactor baseline; Auth implementation is outside Stage 1 except required compatibility wiring | Auth remains the owner. Preserve identity, credential history, security state, and existing routes/contracts. |
| Course, Skill, Creator Path, published versions and media references | KEEP + REFACTOR | User authorizes P2 rename/Catalog; manager review complete for this baseline; removal remains gate-pending | Course owner, later directory name `catalog-service`. Preserve domain names, owner checks, publish command, immutable versions, IDs, entitlement independence, and media readiness policy. |
| Canonical Role/Skill/Item catalog, public roadmap/discovery and editorial mappings | KEEP + REFACTOR | User authorizes P2 Catalog structural work; manager review complete for this baseline | Course owns canonical published catalog/editorial decisions; Learning owns personal roadmap progress. Preserve stable IDs, dataset/fingerprint and public reads. |
| GoalPack, legacy Learning Path/Skill Framework/Knowledge Graph/Platform Learning Path and Technology ingestion | REMOVE | Current PO decision | Detach current Creator Item mapping, canonical catalog and Creator Paths first. |
| Learning legacy Foundation/Knowledge overlap and G0 Companion/Operator residue | MERGE + RETIRE-COMPAT + DATA-RETAIN | User authorizes behavior-preserving Learning work in P3; each removal requires owner/caller/history gate PENDING | Move only helpers still used by active Agent owner/facade before removing retired code. Preserve task/history/proof/receipt and migration provenance. AI/Agent never owns grading, mastery, payment, entitlement, certificates or publishing. |
| Community/feed/social | REMOVE active behavior candidate; DATA-RETAIN applicable history | PO disposition candidate; owner/caller/history and product-scope gates PENDING | First prove no active route, Q&A/FAQ dependency, moderation/appeal obligation, or retained-history reader. Q&A/FAQ is separate Learning capability. |
| Career Intelligence and career/trend workflows | KEEP current behavior | PO refactor baseline; KEEP is default; retirement decision PENDING | `CareerIntelligenceModule` is registered in Learning. Preserve existing workflows; no CV/JD/radar/trend retirement or product-scope reinterpretation. Structural P3 refactoring does not need a new product decision. |
| Enrollment, progress/evidence, assessment/grading, completion/certificates, PersonalRoadmap and retrieval/knowledge | KEEP + REFACTOR | User authorizes behavior-preserving Learning work in P3; manager review complete for this baseline | Learning owns these decisions and histories. Preserve pinned version, append-only evidence/graded history, deterministic completion, certificate privacy/revocation, IDs, CAS/archive/restore and owner fences. |
| Orders, receipts, refunds, earnings/payout and Payment outbox | KEEP; future REFACTOR direction | PO refactor baseline; Payment implementation is outside Stage 1 | Payment owns financial facts/audit. Preserve signature, amount, receipt uniqueness, idempotency, refund/payout history and reconciliation. Learning remains entitlement owner. |
| AI capabilities, Companion/Operator, provider management and owner action protocol | KEEP; future REFACTOR direction | PO refactor baseline; AI implementation is outside Stage 1 except Learning-owner compatibility wiring | AI owns provider execution and AI state; Learning owns native action/receipt. Preserve confirmation, fencing, idempotency, uncertainty/recovery, readback, usage history and partial status. |
| Media assets, private delivery, upload and transcript/caption provenance | KEEP; future REFACTOR direction | PO refactor baseline; Media implementation is outside Stage 1 except compatibility wiring | Media owns asset/storage/delivery lifecycle. Preserve ownership checks, signed URL limits, binding and transcript provenance. No provider change is implied. |
| Notification inbox, templates, email, broadcasts and event consumers | KEEP; future REFACTOR direction | PO refactor baseline; Notification implementation is outside Stage 1 except compatibility wiring | Notification owns delivery; source services own business decisions/audience authorization. Preserve retry, recipient snapshot, idempotency and delivery history. |

The earlier authorization covered Stage 1 P0–P3 in the execution checkpoint. The 2026-11-10 reduced structural closeout supersedes its sequencing: deep P3–P8 work is DEFERRED, and this register does not authorize a new phase or blanket feature/data removal. Removal candidates require their owner, caller, historical-obligation, and product-scope gates. Where scope is open (Career), KEEP current behavior remains the disposition.

## Critical contract baseline

| Journey | Owner boundary | Frozen invariants for structural WPs |
|---|---|---|
| Login, OAuth, Creator credential | Auth; identity verified by Kong | Preserve existing routes, token/session semantics, role and credential checks, inactive-account denial, and `x-user-id` / `x-user-role` trust boundary. |
| Create/edit/publish Course or Skill | Course | Preserve DTO/status/response behavior, ownership and readiness checks, explicit idempotent publish, CAS where used, and immutable published snapshots. |
| Public catalog/roadmap and My Roadmap | Course publishes canonical data; Learning owns personal state | Public reads only published canonical data. Preserve stable Item IDs, dataset/fingerprint and compatibility mapping; personal edits/progress/receipts remain Learning-owned and CAS/fence protected. |
| Enrollment, progress, assessment, completion, certificate | Learning; Course supplies published version; Payment supplies financial facts | Keep pinned `courseVersionId`, evidence/attempt/grading history, deterministic decisions, idempotent grant/revoke/restore, certificate verification/privacy/revocation. No AI grading or mastery authority. |
| Payment, webhook and refund | Payment | Preserve raw-body signature verification, exact amount, unique receipt/idempotency, failure status, append-only audit/outbox and reconciliation. Entitlement remains a Learning projection/decision. |
| Media upload and delivery | Media; Course binds content; Learning authorizes learner access | Preserve asset ownership/binding, private delivery and entitlement checks, short-lived signed access, and transcript/caption source/version provenance. |
| Agent owner action | AI proposes/orchestrates; Learning executes native owner command | Preserve exact confirmation, actor/consent checks, fencing, idempotency, receipt/proof/readback and unknown-outcome recovery. AI cannot write owner DBs. |
| Notifications and Admin operations | Notification delivers; originating owner controls business data | Preserve role/ownership checks, audience snapshot, response envelope, retry/idempotency and durable delivery/audit state. |

Journeys retain the repository `ApiResponse<T>` envelope except for existing protocol-specific responses such as SePay's minimal webhook acknowledgement, raw-body endpoints, and streaming/download responses. Preserve each existing response and safe user-facing error policy. The `course-service` → `catalog-service` rename is path/config-only: keep `/api/courses`, public route behavior, event names/payloads, Course DB/schema, IDs, Redis keys and business identifiers. Any intentional contract delta is a separately scoped and approved change.

## Retained historical obligations

Treat these as protected history during structural work. No candidate is eligible for deletion solely because its writer or UI is no longer active.

- Payment orders, webhook/provider receipts, refunds, append-only order/audit events, earnings/payout reservations and settlement/reconciliation history.
- Enrollment/entitlement records and pinned versions; learner progress and completion evidence; assessment versions/attempts/graded decisions; completion decisions and certificate issue/revoke/verification records.
- Published Course/Lesson versions, canonical IDs and fingerprints, source mappings, media bindings, transcript/caption provenance, and migration provenance.
- Owner outbox/event delivery state, idempotency/replay/DLQ records, notification delivery/audience history, and their recovery/reconciliation evidence.
- Auth session/security and Creator credential audit where required for current access or audit obligations.
- Agent task/turn/checkpoint/lease/budget/usage, confirmation fences, receipts/proofs and recovery history; keep recorded partial/unknown outcomes accurate.
- Legacy Foundation/GoalPack/Catalog/Knowledge/Community/G0 rows until the owning service proves no compatibility, audit, replay, restore or historical-read obligation and a separately approved migration addresses them.

## Change and removal gate

Classify source-only move/extract, API/event contract change, data/schema migration, and provider/operational change separately. Before active-code removal, inspect routes and clients, Kong/runtime config, workers and schedules, events/outboxes, tests/fixtures, historical reads, restore/replay paths and data obligations. Prefer stop-new-write/deprecate, then switch/verify readers, then remove active code. Data/schema archival or deletion is a separate owner-approved migration with backup/recovery proof. Never reset, drop, truncate, broadly delete, or silently rewrite historical data as refactor setup or cleanup.

## Reduced closeout disposition ? 2026-11-10

Removed only the unused Web `hasPinnedGoalPack` helper and its sole implementation assertion (no callers); the navigation/context regression remains. Creator Learning Path/Pack, My Roadmap, Foundation/Knowledge and G0 compatibility helpers retain active callers or history obligations. No route, worker, table, historical data or business invariant test was removed. Further detachment/culling WPs are DEFERRED, not acceptance requirements for this reduced refactor.
