# M6-6 — Runtime, Regression & Cleanup Implementation Plan

> **STATUS: HISTORICAL EVIDENCE & RUNTIME ACCEPTANCE (SUPERSEDED FOR PRODUCT DIRECTION)**  
> **Lưu ý:** Ghi nhận bằng chứng kiểm thử tích hợp và kiểm soát an toàn runtime. Target product direction chuyển sang **Roadmap-Centric Product Direction**. Giữ lại làm **HISTORICAL EVIDENCE**.

> **Implementation authorized 2026-10-08.** Current implementation/evidence/dispositions tại [M6 register §8](M6-product-optimization-register.md#8-authorized-implementation-tracking--2026-10-08). Checklist và các bảng PLANNED/NOT RUN bên dưới giữ baseline planning, không phải current acceptance. Không commit tự động, không M6 CLOSED/M7.

**Goal:** Normal development/test path kiểm chứng các M6 flows thật, operator config ổn định qua restart và cleanup giảm complexity có chứng cứ mà giữ history/compatibility.

**Architecture:** Reuse current six owners, Docker/Compose/Kong/Neon, pnpm/Turbo/Vitest/Playwright và safety allowlists. Package discovery/common runtime checks ở đây; source behavior/regressions vẫn từng owner plan. Không test harness/stack/database mới, không full audit lại inventory.

**Tech stack:** Node24/pnpm workspace, Vitest/Turbo, Playwright MCP/@playwright/test; existing Prisma migrations/development-target wrappers.

**Spec:** [M6 register](M6-product-optimization-register.md), F07/F08/F09/F13/F14/F15/F18/F21, [root ledger](core-audit/root-source-ledger.md), [independent review snapshot](core-audit/independent-review.md), `core-audit/*-schema-diff.sql` read-only artifacts. M6-1–5 integrated outcomes trước final gate.

## 1. Current gaps và trạng thái mong muốn

Technology startup upsert overwrites source name/endpoint/trust/interval dù scheduled flagOFF. Web/Kafka/env-validator tests thiếu normal discovery; Notification test-local branches không exercise registered handler. Old E2E stale locators/slug/fixture assertions, teardown ENV/global/temp residue; không mọi observed E2E failure là product failure. Production deploy calls development-only migration wrapper và Node20 image lệch engine24.

Historical GoalPlan residual chưa có old full row; physical schema/index differences và dynamic/external/rawSQL consumers UNKNOWN. Không source/table removal đủ proof. Đích là reliable normal path, few meaningful regressions, no state contamination, explicit tool target và conservative compatibility. Audit PENDING không gate bắt buộc reread 1,512 cases trước implementation.

## 2. Files và work units

### 6A. Normal test discovery và meaningful coverage — làm sớm

**Files:** root `package.json`/Turbo/Vitest configs; `apps/web-client/package.json` và existing colocated tests; `packages/kafka-client`/`packages/env-validator` manifests/configs; actual handler `services/notification-service/src/notification/notification-events.service.ts` và `test/notification/notification-events.service.test.ts`; test setup/fixtures đã named tại F08.

- [ ] Add package normal `test` scripts/config discovery cho retained Web/Kafka/env cases; root Turbo test discovers them, no ad-hoc runner. Keep frozen M5 runner excluded/default SAFE-OFF, no provider execution.
- [ ] Update only stale tests touched by current accepted flow: Home/return origin/copy, slug vs UUID, ambiguous headings, stable role fixture precondition, hidden development Pack public404. Do not expose hidden fixture to PASS; authorized exact immutable owner read/history giữ.
- [ ] Replace Notification local branching tests bằng real registered handler invocation, recipient privacy, duplicate delivery/idempotency/retry assertions. Course backfill transformer update chỉ khi actual callable owner function và consumer chứng minh; no copy implementation vào test để simulate PASS.
- [ ] Restore exact ENV/fetch mocks/cwd/temp dirs named F08 in teardown; payout/storage/Google/load-local-env tests isolation thật. Không blanket clear process ENV hay delete directories ngoài exact task paths.
- [ ] Protect few important journeys: Admin editorial, personalized path revision/history, Creator exact resource access, owner failure/negative recovery. Existing meaningful cases merge/reuse; no expanded catalog JSON/source-accounting scripts.

### 6B. Operator startup và explicit tooling targets

**Files:** Course Technology `src/technology/technology-ingestion.service.ts` và ingestion tests, `scripts/deploy-lightsail.sh`, affected Dockerfile(s), owner manifests/migration retry entrypoints; existing `scripts/lib/development-targets.mjs` protections keep.

- [ ] Startup regression existing operator source name/kind/endpoint/trust/refresh survives reinitialization; disabled scheduled/boot behavior rõ. Bootstrap creates missing defaults only under explicit bounded path; no unconditional update existing config.
- [ ] Keep stable source IDs/retention/reference jobs; restart normal service verifies current config, no feed expansion/population/AI ingestion. Admin normal source operation verify only changed lifecycle.
- [ ] Align Node24 image to root engine/`.nvmrc`; production deploy cannot silently route to development migrations. Chosen minimal disposition: deploy script fails clearly unless an explicitly authorized production migration step exists; remove development-only migration call from production path, no permissive target fallback.
- [ ] Static/dry command validation protects rejection/fail-closed and version consistency; never execute production deploy/migration or weaken allowlist. Development migration wrappers normal scripts remain functional; no machine-wide Node/config changes.

### 6C. Bounded cleanup và unresolved history/schema

**Files:** current scripts/package consumers modified by M6; legacy compatibility boundaries và current source ledgers; no mutation of frozen evidence/SQL diff artifacts.

- [ ] F14 KEEP/no repair: residual GoalPlan `5ee279f7-4981-4a95-852b-7f9586d9c086`, cause UNKNOWN. Current task cannot fabricate old row/normalize timestamp/hash. If original semantic prior evidence later available, investigate exact residual, không blanket audit/history rewrite.
- [ ] F18 schema/ghost/index candidates KEEP: read migration intent/rawSQL/query usage **chỉ khi concrete proposed removal needs decision**; current plan không DROP/rename long-name aliases từ schema diff. Existing index/default behavior compatibility retain.
- [ ] F15 source/testing coverage limit recorded; no full source/external caller inventory gate. Orphan meaningful test registration FIX, legacy models/current obligations KEEP, frozen experiments LEGACY-ONLY. UI inert cleanup delegated M6-5; source security fixes không hidden dưới cleanup.
- [ ] Task artifact/temp/browser trace cleanup exact workspace-owned paths; retain all `core-audit` raw evidence and old manifests/history baseline. Published development scenarios retain/withdraw/hide via owner, no trigger disabling hoặc accepted fixture deletion.

## 3. Final integrated technical acceptance — chỉ sau M6-1–5

Reuse development accounts từ existing ENV/`pnpm dev:seed:accounts` khi cần idempotent account setup, không log passwords. No default E2E reset: set **`E2E_SKIP_SEED=true`** per process. Scenario-specific actor/content IDs track và cleanup/retention at register. Runtime mutations serialize by owner; build shared trước owner checks; Windows stop normal watcher before affected build nếu dist lock, restart same normal service path sau.

| Scenario | Flow/assertion | Primary source plan |
|---|---|---|
| T1 Learner knowledge | Guest browse source→credentials return→recommend knowledge template→save→add/drop/reorder→reload/edit→practice→remove/readd→history/resume | M6-2/3/5 |
| T2 Interview | Role template dùng shared exact lesson, flexible focus/order, source/explanation prompts; no job/mastery claim; planned nodes truthful | M6-2/3/5 |
| T3 Optional Creator | Same-ID approved Creator video/tips/resource normal authoring→publish/update→Learner chèn correct position; locked paid optional; exact entitlement/resource/version mismatch/revoked/outage deny | M6-1/3/4 |
| T4 Admin operation | Knowledge lesson/practice/source/module/path create/edit/distinct technical review/publish/revision/withdraw; Creator reject/resubmit/approve/revoke; formal assessment stale publish409 | M6-1/2/4 |
| T5 Trust/recovery | Direct Learner signup, stale suspended tokens, old refresh after reset, foreign revenue, archived delete/media reference deny; two-tab CAS/lost response and support/notification/profile/config failure | M6-1/3/4/5 |
| T6 Commercial/history | Sale PAUSED blocks new initiation/continue, completed receipt unchanged; bounded scan doesn't clear unscanned findings; exact old pins/attempts/completion/certificate/orders retained | M6-1/4 |

**Freeze measurable criteria trước measurement** trong execution register; không sửa thresholds sau FAIL để qualify:

- Security/history: 0 unauthorized access trên named negative scenarios; 0 lost committed revision/attempt/receipt; 0 duplicate side effect với same command; no known critical active-flow defect. Deletion safe-off M6-1 accepted explicit restriction.
- UI: 390px/desktop primary flows no horizontal overflow; keyboard interaction/focus recovery complete; 0 serious/critical axe findings trên changed journeys. Human usefulness chưa đo.
- Performance bounded dev: common personal path **50 items** và max **200 items**, three warmed sequential reads và một cold read giữ riêng; cold không quyết production SLA. Request không gửi per-item browser API fan-out; owner batch/cache per exact unique ref. 3 warm normal path read/save samples đều **≤5 seconds**, không repeated command vì timeout; nếu vượt, fix measured bottleneck hoặc ghi gate failed, không infer p95/load capacity từ 3 samples. No broad benchmark/platform optimization pass.
- Recovery: dependency unavailable hiển thị retry/unknown, input/context preserved; retry same command/revision produces one outcome; startup operator config unchanged. Quota/cost AI không đo lại vì M5 safe-off, không provider experiment.
- Compatibility: compare current task's before/after exact semantic version fields và references; historical raw mismatch F14 giữ. Additive-column-aware comparison ghi riêng, không overwrite original hashes hoặc claim all historical groups PASS khi residual chưa giải thích.

## 4. Planned commands và evidence limits

Focused owner tests M6-1–5 trước; broaden only changed owners/contracts. `pnpm.cmd build:shared` khi shared DTO/helpers đổi; owner normal test/typecheck scripts; Web `pnpm.cmd --filter web-client exec tsc --noEmit`/affected lint, build khi necessary. M6-6 package discovery uses normal `test` scripts, không toàn `pnpm test` default nếu reset fixture risk.

Maintained browser command: `pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts <targeted-files>` với `E2E_SKIP_SEED=true`; explicit process ENV, no mutation secrets in output. Playwright MCP normal service UI để verify direct flow/degraded/recovery; no custom browser runner. No fresh tests/API/DB/runtime measurements chạy trong planning này.

Provider-specific upload bước thật khi dependency active cần existing config; agent kiểm trước/hỏi missing value nếu cần. Google live consent theo inherited defer; credentials journey không được qualify thành Google PASS. Payment checkout/payout/refund confirm vẫn safe-off; no real settlement claim. Fixtures/Agent review là DEVELOPMENT TECHNICAL evidence, human validation PENDING.

## 5. Completion, cleanup và review

- [ ] Record each implemented unit exact checks/results/date/owner/API/browser assertion ở M6 register, not frozen audit artifacts; unchecked units chưa complete. Failed experiments/checks retain actual result, fix scoped delta và rerun affected checks.
- [ ] Review integrated contracts/history permissions against brief/ADRs và findings allocation, independently khi execution method có reviewer. No task model binding inherited từ old Pre-M6 orchestration; use actual chosen runtime method, no automatic commits.
- [ ] Cleanup own temp artifacts/fixtures hoặc preserve immutable technical scenarios có reason/owner; confirm no secret output/commit. Retained history/schema UNKNOWN có owner/trigger/restriction, no speculative cleanup.
- [ ] All essential gates pass hoặc explicitly safe-off capability không nằm active promise; không safe-off core editable path/Admin lifecycle để call M6 complete. Record technical outcome, HUMAN VALIDATION PENDING, production restrictions.

M6 completion/closure cần separate PO approval theo roadmap; six plans reconciled không technical PASS và không authorize M7/AI/Agent/new stage. **Planning turn STOP.**
