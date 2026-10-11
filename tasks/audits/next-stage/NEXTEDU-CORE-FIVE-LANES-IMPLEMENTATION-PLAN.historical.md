# NexEdu Core — Five Lanes Implementation Plan

> **STATUS: SUPERSEDED FOR PRODUCT DIRECTION (2026-10-10)**  
> **Authority mới:** [`docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md`](../../../docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md) & [`tasks/audits/roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md`](../roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md).  
> **Lưu ý:** Kế hoạch 5 lanes này đã bị **SUPERSEDED** bởi định hướng Roadmap-Centric. Giữ lại như **HISTORICAL EVIDENCE**.

> **Forward reconciliation — 2026-10-08:** [M6 register](M6-product-optimization-register.md) và M6-1–M6-6 thay five-lane grouping làm execution backlog hiện hành. F01–F25/value/invariants carry-forward ở register §§3–5; exactly-five-lanes assignments bên dưới giữ checkpoint trước Cover Note mới. **M6 planning authorized; implementation NOT AUTHORIZED / NOT STARTED; STOP AFTER PLANS.**

> **PLAN ONLY — NO IMPLEMENTATION IN THIS TURN.** The user's latest instruction stops execution at the plans. A later explicit implementation request is required before source/test/schema/ENV changes. When executing, apply `subagent-driven-development` or `executing-plans` task-by-task; do not commit automatically.

**Goal:** Learner, approved Creator and Admin complete the existing core journeys with truthful acknowledgement, current owner authorization and preserved historical obligations.

**Architecture:** Reuse Kong, six owner services, their existing commands and versioned contracts. Correct producer/consumer contracts before connecting UI. Keep immutable content, exact pins, grading/evidence, payment receipts and owner-specific outboxes; no AI/Agent/RAG/new service.

**Tech stack:** Next.js/React, NestJS, Prisma/PostgreSQL, Kong, Kafka, Vitest and Playwright.

**Baseline:** [Frozen audit result/register](NEXTEDU-CORE-AUDIT-RESULT-REGISTER.md), F01–F25, source/runtime/data artifacts at revision `f17b29a4b92633ead769db39529aaa4ffb2bb5ce`. The user stopped further audit enumeration and accepted these findings as sufficient to plan implementation, then explicitly limited this turn to plans. Audit §12 remains PENDING; this plan is not a retroactive whole-source audit PASS. Findings below derive lanes under the user's revised instruction, not an assertion that the original completion gate passed. Already-collected source facts from closing audit agents refine an existing lane, never create a sixth lane.

## Constraints and execution contract

- Every finding has exactly one primary lane below. Cross-lane consumers are dependencies, not co-ownership. Severity/evidence remain as recorded in the audit; a planned correction is not an observed defect fix.
- Test only for a concrete implementation decision, invariant, fix, regression or runtime/E2E acceptance. Do not extend the historical test catalog.
- Reuse existing development services/Kong/Neon and stable identities. Do not reset historical fixtures or run default E2E seed. Bounded task-owned scenarios must clean up exact IDs.
- No real provider-money operation, generative provider experiment, production/shared-data mutation or human PASS. No M6/M7 opening.
- No ghost-table/index removal without sufficient consumer/reference proof. UNKNOWN is retained as a limitation; preserving it is a completed disposition decision, not a reason to invent a fix.
- Use focused regression tests first, then owner suites/typechecks and relevant runtime journeys. Observe meaningful failure before behavior fixes; no tests mirroring the implementation.
- Work in the current shared checkout to preserve the existing runtime and untracked audit artifacts. No unsolicited worktree/dependency installation/commit.
- Retain frozen audit callbacks/results and historical raw hashes. New implementation test results live in this plan's progress ledger, not rewritten audit evidence.

## Finding allocation — exactly five lanes

| Lane | End-to-end problem and primary findings | Target / disposition |
|---|---|---|
| L1 Identity, current capability and session recovery | F01, F02, F19, F24 | Learner-first signup; approved Creator writes only; stale suspended/banned tokens deny owner operations; password reset invalidates refresh sessions; professional evidence represented truthfully and privately. FIX/MERGE existing owner policy. |
| L2 Editorial operation and immutable content lifecycle | F16, F17, F22 | Admin manages catalog through normal Web/API; guide survives draft round-trip; previously published content cannot hard-delete. FIX/FINISH owner commands and editor. Legacy curriculum initiation SAFE-OFF/LEGACY-ONLY where existing read/history obligations remain. |
| L3 Truthful UI acknowledgement, support and notification | F05, F06, F11, F12, F20 | Failure keeps retryable state; stale recipient responses cannot overwrite current context; avatar/profile/settings display only real capabilities. MERGE duplicate notification semantics; SIMPLIFY/SAFE-OFF inert controls. |
| L4 Commercial access, media retention and reconciliation | F03, F04, F23, F25 | Retained published/retired asset references survive deletion; sale pause reaches Payment; foreign revenue denied; scans only clear checked records. FIX existing owner boundaries; preserve payment/entitlement/support ledgers and safe-off money flags. |
| L5 Reliable development/runtime and bounded compatibility | F07, F08, F09, F10, F13, F14, F15, F18, F21 | Startup respects operator configuration; real handler regressions and normal test discovery; verified TLS; safe deployment contract. UPDATE stale tests, KEEP immutable fixture/history, LEGACY-ONLY frozen experiments, defer unproven physical removal. F15 is closed as an explicitly accepted baseline limitation, not an audit PASS. |

## L1 plan

**Owner files:** Auth registration/Admin password/application evidence; Course `src/lib/auth-client.ts` and eligibility-only guards/Chapter entry gates; Learning assessment/coach/current-account guards. L2 owns FoundationController/Module and Course controller lifecycle edits; L1 supplies current-authority helpers and required contract.

- [ ] **1.1 Learner-first and current Creator capability.** Change `AuthService.register` to persist LEARNER regardless of legacy `accountType`; preserve DTO compatibility. Remove credential-null preapproval draft allowance from Course `getCreatorMutationEligibility`. Update wrong-direction tests to assert LEARNER and denial before approval; keep approved/restricted/outage and same-ID history tests. Check Chapter/legacy mutation entry gates identified by audit, enforce existing active-account and Creator policy without opening new legacy initiation.
- [ ] **1.2 Current account on private Learning entry points.** Add the existing active-account guard to assessment and coach authenticated routes that currently rely on JWT identity only. Tests assert ACTIVE allowed, SUSPENDED/BANNED403, authority outage503, unchanged owner/version/evidence behavior. For the 13 already-inventoried internal route instances without `InternalScopes`, specify operation scopes on existing controllers and update legitimate Course/Payment callers together. Keep shared secret/known-caller/HMAC checks; absence of operation scope is a source policy gap, not an unauthenticated-exposure claim. Exact routes and caller limits: [route-scope review](core-audit/learning-route-scope-review.json).
- [ ] **1.3 Admin password recovery.** `AdminService.updateUserPassword` changes password and deletes refresh tokens atomically, then clears the existing Redis session with the same helper as public reset. Regression: old refresh denied, new credentials accepted, ID/history unchanged. Do not claim immediate stateless access-JWT revocation.
- [ ] **1.4 Evidence contract.** Remove Auth's unsuccessful unauthenticated `{sourceUrl}` call to public YouTube registration. Preserve submitted professional-evidence references as private Auth application evidence with accurate UI wording/validation; no public rehosting. Keep existing authorized Admin reads and evidence-update hashes. Tests assert no unsupported Media call and preserved private reference.

**Verification:** focused Auth/Course/Learning Vitest tests, owner typechecks; existing signup/application/revoke/history scenario and exact new-user Admin reset runtime. **STOP:** do not invent evidence storage/provider credentials or modify existing identity/history to qualify a scenario.

## L2 plan

**Owner files:** Course catalog commands/validation, Course lifecycle/delete portions, Web Admin catalog actions/page, `goal-pack-structured-editor.tsx` and its direct consumers. No changes to commercial internal Course projection owned by L4.

- [ ] **2.1 Preserve study guide.** Add `studyGuide` to draft↔editor↔input conversion using current DTO, render/edit existing fields or preserve untouched data explicitly. Regression uses a nonempty guide and verifies unrelated edit plus serialization retain exact fields; no immutable published-row update.
- [ ] **2.2 History-safe deletion.** Hard-delete only never-published DRAFT Course with no published/retired versions/signals. Serialize against the same Course publication transaction/row lock. Regression rejects ARCHIVED previously-published Course, preserves snapshot/signal; fresh disposable draft remains deletable. Generic owner status mutation must not bypass Admin moderation or publish command.
- [ ] **2.3 Normal Admin catalog operation.** Add a focused Admin page/actions using existing `learning-path-catalog.controller.ts` create/update/review/publish/withdraw commands, exact timestamps/UUID command IDs and distinct-reviewer rules. Include topic/role/composition/source/quiz references already in owner DTO; no new taxonomy entity. Use existing UI components and honest BACKEND validation/error state. Failed/stale/lost response reload exact state; never auto-replay a new publish identity. Link from existing Admin navigation.
- [ ] **2.4 Legacy initiation.** Keep pinned Course/framework/path reads and recovery. Source-confirmed Foundation `createPath` accepts `PUBLISHED` directly under Auth/role-only gates; framework/path-version publish lacks the current account/Creator checks in reviewed sections. Restrict legacy new-write/publish operations to existing Admin maintenance authority; Creator authoring uses approved current-capability content commands. Preserve reads/pins and reasoned existing lifecycle recovery; no broad model deletion or repin. Do not treat a JWT role as current Creator authority. Any untraced boundary remains LEGACY-ONLY candidate, not forced REMOVE. L1 supplies current-authority helper contract; L2 owns FoundationController/Module edits.
- [ ] **2.5 Close the existing Creator authoring journey.** After 1.1/2.1/2.2/4.1, verify approved Creator single-video→tips/resources→Free or Paid draft→reload→existing preflight/publish→new version→retire through normal Web/owner API. Fix only reproducible missing wiring in the existing authoring/media/publish components; no new curriculum, completion or review engine. Existing paid checkout may remain SAFE-OFF while Free/private serving and version-bound offer disclosures work. Revoked Creator retains Learner/history and cannot start new authoring. Record upload/provider-dependent steps UNKNOWN if unavailable rather than qualifying them from existing seeded assets.

**Verification:** editor round-trip regression, Course lifecycle/concurrency tests, catalog owner suite, Web typecheck; Admin create→distinct review→publish→new version→retire/withdraw runtime using exact own IDs. **STOP:** no trigger disabling or history deletion as routine cleanup; retained immutable scenario versions can remain explicitly labeled development evidence if owner cleanup cannot safely delete.

## L3 plan

**Owner files:** Web ProfileSettings/panels, NotificationsPanel/Bell reusable recipient/request handling, shared Dialog confirm contract, Admin SystemConfig UI/actions. Auth's session/application changes stay L1.

- [ ] **3.1 Notification acknowledgement.** Reuse Bell's owner/sequence guards in profile panel; await owner success before marking read/count. Reject stale filter/account results and preserve previous unread state on failure. Cover failure/stale responses using focused behavioral tests; no producer/outbox merge.
- [ ] **3.2 Confirm contract.** Define `onConfirm` result `void | boolean | Promise<void | boolean>` with explicit `false` meaning keep dialog open; existing successful void callbacks stay compatible. Config caller returns false on failed owner response. Error text/value and retry remain; check all confirm consumers for intentional close behavior.
- [ ] **3.3 Truthful profile and entry status.** Avatar owner failure cannot update Redux or show saved. Remove unsupported name timer-save/avatar-delete controls; render unsupported profile fields read-only rather than adding a new persistence endpoint. Success copy identifies actual saved operation; reset links use existing password reset. Studio application-load failure gets an explicit retryable error instead of `not_submitted`/draft guidance; rejected/pending states display their actual status, with current owner authorization still supplied by L1.
- [ ] **3.4 Remove inert options.** Remove/disable inert display/security/session/email/IP config controls with accurate unavailable/configuration wording. For repository-visible SystemConfig keys without an effective owner reader, block new editing in the Web UI and label any retained values as historical stored configuration, not current policy. Retain effective controls and existing SystemConfig audit history; fee keys remain Payment-owned read-only. No theme/security engine, SMTP rewrite or financial policy in Auth.

**Verification:** direct consumer regression, Web typecheck, focused Playwright MCP profile/notification/config failure and retry/mobile/keyboard. **STOP:** no success receipt from local timer or failure, no human usefulness claim.

## L4 plan

**Owner files:** Course internal media-reference/availability projection; Media delete/authorization; Payment Order revenue/create/continue, course-client, reconciliation scan; focused tests. Course publication/delete L2 uses existing serialized owner contract.

- [ ] **4.1 Reference-safe asset deletion.** Before any provider byte deletion, query existing scoped Course reference resolver including PUBLISHED/RETIRED lesson+resource snapshots; deny409 when referenced, authority outage503. Use existing Course publication/media checks to prevent attach/delete race; no cross-service DB. Regression checks retained lesson and JSON resource, outage, unreferenced own draft, race policy. If atomic cross-owner deletion cannot be guaranteed with present contracts, SAFE-OFF COURSE_CONTENT deletion rather than claim a race-safe preflight.
- [ ] **4.2 Sale pause contract.** Add `saleStatus` to Course internal projection and Payment CourseLite. New create/continue requires OPEN; snapshots already paid remain immutable and webhook/receipt handling remains active. Tests cover PAUSED rejection and already-completed receipt acceptance, dev checkout flags remain OFF.
- [ ] **4.3 Revenue privacy.** Require existing Admin or current eligible Creator + active account; scope query to actor instructorId for Creator, validate bounded courseIds/date range. Learner/foreign Creator denied or receives only own permitted rows. Keep route compatibility until external deprecation proof; never remove order/earning data. Tests exercise actual controller authorization/query.
- [ ] **4.4 Scoped reconciliation clear.** Collect exact checked order IDs; query/clear findings only within those IDs and invariant types. Orders outside limit remain OPEN/DOCUMENTED. Regression has more orders/findings than bounded scan plus unrelated finding; preserves idempotent repair and explicit failed verification.

**Verification:** Media/Payment/Course focused owner tests and typechecks; read-only foreign revenue probe denies access, payment historical snapshots unchanged; no real checkout/refund/settlement. **STOP:** provider activation remains safe-off; no destructive retained-asset test.

## L5 plan

**Owner files:** Technology startup bootstrap, root/package test scripts/config, Notification real event handler tests, TLS adapters/cache, deploy script/Dockerfile. Other lane tests belong their source owner; L5 coordinates discovery only.

- [ ] **5.1 Startup configuration.** Existing Technology source rows are not overwritten; create missing defaults only with explicit bounded bootstrap behavior. Test operator name/endpoint/trust/refresh survives reinitialization and scheduled OFF does not create an unexpected updater.
- [ ] **5.2 Targeted test maintenance.** Register Web/Kafka/env-validator tests through package normal scripts/config; fix only stale E2E cases needed for core regression. Correct env/global teardown in payout/storage/Google mocks and `load-local-env.test.ts` (import-time ENV fill, cleanup exact temp directories). Replace Notification self-reproducing tests with actual registered handler/idempotency/privacy assertions. Keep frozen M5 excluded, hidden fixture public404 expected. Do not catalog more old tests.
- [ ] **5.3 Verified TLS.** Enable peer verification for rediss clients and Auth PostgreSQL adapter, preserve root CA/default driver validation. Do not mutate real credentials or machine trust. Test invalid peer/config contract; existing owner readiness must still pass. Coordinate Auth restart after L1.
- [ ] **5.4 Safe deploy contract.** Align service image Node24 to root engine. Remove silent use of development-only migration scripts from production deploy; fail with an explicit required production migration step or an existing authorized explicit target mechanism. Never weaken development allowlist, build/deploy production, or guess production credentials.
- [ ] **5.5 Conservative compatibility.** F14 historical residual and F18 ghost/index candidates stay unchanged with named evidence gaps; no schema cleanup based on rows0. F13 update test expectation to public404. F15 accepted coverage limit frozen. Keep known immutable fixture/legacy reads and remove only proven unused/inert UI/code in the owning lane.

**Verification:** focused package/tooling/Technology/Notification regressions, normal command discovery, shared build and owner readiness; current twelve history groups unchanged. **STOP:** no full historical inventory exercise, no physical DROP, no frozen runner/provider execution.

## Dependencies, shared ownership and integration order

1. L1 authority and L4 retention/privacy fixes precede wider authoring/deletion/commerce activation.
2. L2 owner/editor contracts precede Admin catalog UI; L3 owns shared Dialog only, L2 consumes its result contract.
3. Course shared controller file: L2 owns `course.controller.ts`; L1 sends eligibility requirements to L2 rather than concurrent edits. L4 alone owns `internal.controller.ts`/Payment availability projection. Course `auth-client.ts` belongs L1.
4. Auth `admin.service.ts` belongs L1. L3 simplifies config UI without introducing Auth policy consumption. L5 may modify only TLS helper files in Auth; restart after L1 verification.
5. Web navigation/layout integration belongs root after L2/L3 patches. Shared type/export/package scripts belong root/L5; owners request exact additions.
6. Runtime restart owner after build; build shared packages before owner verification. DB mutation scenarios serialized by root; do not run multiple retained-data writers. No migration currently required by planned fixes.
7. Final integration: authority/session → retention/commerce → editorial → UI acknowledgement → normal test/build/runtime. Run selected Learner/approved Creator/Admin journeys with existing fixtures plus exact bounded actor data and compare retained history.

## Progress ledger

2026-10-08: User accepted current evidence as implementation baseline and stopped further audit expansion. Exactly five lanes assigned; audit acceptance remains PENDING. Subsequent user instruction explicitly limits this turn to plans. All implementation checkboxes remain unchecked; no product source/test/schema/ENV change or new test execution in the planning turn.

## Priority and completion rules for a future execution request

| Priority | Work units | Completion evidence |
|---|---|---|
| P0 | L1 1.1–1.3; L2 2.2; L4 4.1,4.3 | Current capability/session enforcement, immutable Course retention, referenced bytes protected and revenue privacy; regression plus bounded owner runtime. |
| P1 | L4 4.2,4.4; L2 2.1,2.3,2.4; L3 3.1–3.4; L1 1.4 | Learner/approved Creator/Admin core journey with honest failure/retry, catalog operation and preserved editorial payloads; normal Web/API evidence. |
| P1 infrastructure prerequisite | L5 5.3 | Verified TLS and owner readiness before integrated serving claims; independent of UI, serialized with Auth changes. |
| P2 | L5 5.1,5.2,5.4,5.5 | Normal focused regression discovery; startup operator config survives; no production migration fallback; explicit legacy/UNKNOWN disposition retained. |

Each executed unit records changed files, meaningful regression, actual command/result, runtime limit and exact fixture cleanup here. A lane is complete only when its mandatory units and relevant journey acceptance pass; deferred physical cleanup/history explanation remains an explicit disposition, never a fabricated test PASS. Final execution review covers each finding's one primary lane and shared-file ownership. This planning turn does not claim any of those acceptance checks have run.

## Concrete check commands and integrated acceptance

Commands below are planned, not executed in this turn. Use `pnpm.cmd` on Windows. Source/test reads during execution are limited to the unit being changed; normal configs/mocks must be preserved.

| Unit | First focused check | Broader check only after source changes justify it |
|---|---|---|
| L1 registration/reset |`pnpm.cmd --filter @lms/auth-service exec vitest run test/auth/auth.service.test.ts test/admin/admin.service.test.ts` |Auth owner test script and typecheck; new-user signup/reset API through Kong, exact cleanup. |
| L1 Creator guards |`pnpm.cmd --filter @lms/course-service exec vitest run test/lib/auth-client.test.ts test/course/creator-eligibility-writes.test.ts` |Course owner test script; Learner→approved→revoked same-ID scenario. |
| L1 Learning account gates |`pnpm.cmd --filter @lms/learning-service exec vitest run test/auth/active-account.guard.test.ts test/assessment/assessment.service.test.ts` plus the new negative route regression |Learning owner tests with guarded DB only if changed invariant requires it; stale suspended-token owner requests. |
| L2 catalog/editor/history |`pnpm.cmd --filter @lms/course-service exec vitest run test/catalog/learning-path-catalog.service.test.ts test/course/course-publish-controller.test.ts` plus new draft serializer/delete cases |Web typecheck and focused Playwright journey; Course publish DB tests only through existing development-target wrapper. |
| L3 Web acknowledgement |New focused consumer failure/stale-response regressions through the registered Web Vitest command added in5.2 |`pnpm.cmd --filter web-client exec tsc --noEmit`; Playwright MCP failure/retry, account/filter change, keyboard/mobile. |
| L4 privacy/reconciliation/media |`pnpm.cmd --filter @lms/payment-service exec vitest run test/order/revenue-analytics.test.ts test/order/order.routes.test.ts` plus bounded-scan regression; `pnpm.cmd --filter @lms/media-service exec vitest run test/media/media.controller.test.ts` |Owner test scripts/typechecks; foreign revenue probe, read-only retained media/history verification. No provider command. |
| L5 startup/normal regression |`pnpm.cmd --filter @lms/course-service exec vitest run test/technology/technology-ingestion.test.ts`; `pnpm.cmd --filter @lms/notification-service exec vitest run test/notification/notification-events.service.test.ts` |New normal Web/Kafka/env scripts, `pnpm.cmd build:shared`, focused tooling checks and development owner readiness. Production deploy NOTRUN. |

Final integrated scenarios use `E2E_SKIP_SEED=true` with the existing Playwright configuration and targeted maintained journeys; never root default reset/reseed. Learner: signup→discovery→exact catalog selection→save/reload/resume→Free private resource/self-check→history plus denied unauthorized actions. Approved Creator: application/review→same-ID capability→single-video draft/publish/update→exact historical serving→revocation denial while Learner continuity holds. Admin: catalog distinct review/version lifecycle→users/reset→support/config failure recovery→read-only ledger/reconciliation receipt. Confirm paused sale, ungranted Q&A, referenced-delete denial, old refresh denial and foreign revenue denial. Synthetic technical acceptance never becomes human usefulness/provider settlement evidence.
