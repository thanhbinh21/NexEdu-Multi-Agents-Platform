# G1 System Consolidation & Technical Closure — Implementation Plan

> **For agentic workers:** PO approved WP0–WP5 execution on 2026-11-10. Use this plan with the execution ledger in §15 of the 2026-10-30 G1 plan; do not start another planning cycle.

**Ngày:** 2026-11-10. **Plan approval:** RECORDED. **Execution authorization:** GRANTED for WP0–WP5. **Decision status:** D2, D3 and D4 responses are recorded in the 2026-11-10 execution ledger (§15 of the 2026-10-30 G1 plan). **G1 verdict:** PARTIAL — NOT CLOSED.
> **Execution status update (2026-11-11):** This file preserves the pre-execution plan. PO approved WP0-WP5 and supplied D2-D4 answers; the active decision and evidence record is in ledger section 15 of the 2026-10-30 G1 plan. Planning-only restrictions and pending-approval labels below are historical. Follow the approved scope and root `AGENTS.md`.
**Goal:** Đóng delta consolidation và technical acceptance G1 trên Agent Core v1 hiện có, không xây lại Agent.
**Architecture:** Web/BFF → Kong → Learning façade → AI; AI gọi owner APIs có authentication. AI-owned Neon giữ orchestration/provider journal; Learning giữ atomic native effect/receipt; Redis giữ admission, Kafka slice hiện có chỉ reconcile owner.
**Tech Stack:** TypeScript, NestJS, Next.js, Prisma/PostgreSQL/Neon, Redis, Kafka, Kong, Docker, Vitest, Playwright.
**Spec:** yêu cầu PO trong lượt planning 10/11; `docs/roadmap/MASTER-PRODUCT-PLAN.md`; `docs/architecture/NEXEDU-SYSTEM-ARCHITECTURE.md` §11; Accepted ADR-001/003/018 và Agent Architecture Standards §10.

## A. Executive Summary và constraints

G1 **PARTIAL — NOT CLOSED**. Independent AI owner, central providers, owner confirmation/fencing/receipt và composed READ→CLONE đã có. Handoff 06/11 ghi scoped Development E2E Technical PASS; không có cơ sở viết lại harness, dispatcher hoặc domain command. Phần còn thiếu là security disposition S1/S2/S3 và bằng chứng system recovery, cutover/rollback, deployment/drain, fixed-workload qualification. Một failure UI recovery ngày 01/11 chưa được isolate giữa behavior và assertion; không coi lỗi đó chắc chắn còn tồn tại trên HEAD hiện tại.

Đề xuất tối thiểu: security remediation được owner authorize; xác minh các gate còn mở bằng infrastructure hiện có; sửa nhỏ tại boundary nếu test tái hiện defect; review/handoff. Không mở Agent A0–A7, Agent v2, G2/G3/G4, feature mới hoặc pipeline recovery song song. Không đòi human participants để đạt technical acceptance.

Tài liệu này là **proposal hợp nhất duy nhất cho lần thực thi kế tiếp**. Trước PO approval, plan 30/10 chỉ giữ authority/history đã có và không cấp quyền tiếp tục từ stop checkpoints; proposal này chưa operative. PO approval rõ ràng cho remaining G1 scope đồng thời chọn WP0–5 dưới đây làm execution queue duy nhất, thay các prospective checklist còn mở của plan 30/10. Không yêu cầu thêm một vòng duyệt hoặc sửa Master Plan/ADR để bắt đầu WP0: approval được ghi trong execution ledger hiện có khi execution được authorize. Plan 30/10 §12–14 và Final Review giữ nguyên historical results. Không có hai execution queues và không viết lại lịch sử.

### Global constraints

- Lượt này chỉ đọc file/git và viết tài liệu này. Không test, DB connection/mutation, provider dispatch, runtime/browser/fault injection, ENV/config/source edit, commit/push/deploy.
- Thực thi tương lai phải đọc root `AGENTS.md`, Development Runtime và Testing Environment & Evidence Policy; chỉ dùng checkout/stack/approved owner Development targets hiện có. Không worktree/clone/DB thay thế, không reset/truncate/drop.
- Không tự rotate secret shared, đổi machine-wide config hoặc làm ngoài scope. Không in key/token/DSN/prompt/private payload. Owner-approved credential remediation là dependency riêng ở WP1.
- Giữ `ApiResponse<T>` và public BFF/Kong routes, immutable receipts/history, idempotency keys, exact proposal/source binding, role/account/resource authorization.
- Hai Gemini Projects, project-local HOLD/accounting/recovery, immutable assignment của logical request; UNKNOWN không retry project khác/refund. Không Learner daily chat/Agent quota. Capacity shortage báo PO, không cắt lượt learner.
- Không dự kiến schema/API/event migration mới. Nếu defect thực tế cần contract change: dừng bước phụ thuộc, trình delta/compatibility và additive migration trước; không tự mở scope.

### Review focus

1. Owner đã commit nhưng AI mất ACK/persist: phục hồi cùng receipt, không effect thứ hai (WP2).
2. Stale writer sau restart/rollback: Learning từ chối ngay trong effect transaction (WP2/WP4).
3. Provider UNKNOWN/Redis mất continuity: fail closed, debt được giữ, không redispatch (WP3).
4. Credential cũ vẫn dùng được hoặc signer/verifier lệch: negative runtime rejection bắt buộc (WP1).
5. UI error/reload bị hiểu thành retry/complete: copy an toàn và không POST mới (WP2/WP4).

> **Execution status update (2026-11-10):** The decision register and readiness verdict below are the pre-execution planning snapshot. PO approval and D2–D4 responses are recorded in the active execution ledger; those entries describe proposed decisions at planning time and must not be read as current pending approvals.

## Authority, chronology và reconciliation

Thứ tự: Master Product Plan (product/authorization) → System Architecture (topology/G objectives) → Accepted ADR (technical invariants) → source (AS-IS) → dated acceptance (đã kiểm chứng). Source không chứng minh runtime PASS; evidence cũ không chứng minh HEAD đang PASS.

| Nguồn/ngày | Phát biểu | Reconciliation cho lần này |
|---|---|---|
| `docs/roadmap/MASTER-PRODUCT-PLAN.md` §0, 01–06/11 updates | G1 PARTIAL; Agent finalization và các bounded acceptance riêng | Giữ product authority; planning này không đóng phase |
| `docs/architecture/NEXEDU-SYSTEM-ARCHITECTURE.md` §11, 30/10 + 01/11 | G1 completion/separation; G1→G2→G3→G4→G5→G6 | Tên “System Consolidation” là remaining G1 scope, không đổi phase objectives/sequence |
| G1 plan `2026-10-30-nexedu-g1-agent-1-ai-service-master-plan.md` §13–14; Final Review 01/11 | Có IMPLEMENTED/VERIFIED checkpoint nhưng final G1 PARTIAL; 2 PASS/1 FAIL browser | Checkpoint implementation/unit không override A–G; không lặp lại original extraction |
| `docs/ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md` §10, 03/11 | Multi-project; no Learner daily quota | Supersede wording actor/day caps ở finding F12 30/10; không restore cap cũ |
| Agent Standards và Audit Master Plan top notices, 05/11 | A4 PARTIAL, latest UNKNOWN, proposed administrative closure | Giữ historical scope; không dùng notice này phủ nhận campaign sau |
| `docs/ai-agent/AGENT-V1-FINAL-ACCEPTANCE-AND-HANDOFF.md`, Final E2E campaign 06/11 | READ→Compare→Select→Preview→Confirm→CLONE→Owner readback/replay PASS; đề xuất PO closure | Scoped Development PASS, không blanket A0–A7/security/routing/production PASS; PO closure chưa được suy từ đề xuất |
| ADR-001/003 02/11 bounded recovery clarification vs System Architecture original “no AI Kafka in G1” | Cho phép planning slice recovery sớm; source hiện có jobs/outbox | Source đã có primitive; reuse, không claim full G3 đã làm hoặc cần xóa primitive để hợp wording cũ |
| `services/ai-service/README.md` 04/11 và source HEAD 10/11 | Layout mới; Course path cũ không còn | Path map bên dưới quyết định nơi làm; không recreate module cũ |
| Handoff 06/11 security section vs A0 evidence cũ | S1/S2 OWNER DEFERRED; S3 SECURITY PENDING, exposed key map considered compromised | Security closure blocker, chưa có rejection/remediation proof; không dùng A0 cũ làm Security PASS |
| Handoff 06/11 Web typecheck vs 01/11 typecheck | `.next/dev/types/validator.ts` artifact làm Web check PARTIAL | Khác source/runtime snapshot; không sửa product types để né generated artifact |

### Audit provenance và giới hạn

Read-only audit tại HEAD `c66992e8940c06227957a9ff54d4136393aeea7b`; `git status --short` ban đầu rỗng. Đã đọc authority sections, G1 plan/review, AI README, source composition, schema, owner execute/writer/reconcile, provider/accounting/quota, service-auth, recovery outbox và test gates. Không semantic-audit toàn bộ repository hoặc kiểm cloud dashboards. Không đọc giá trị secrets/ENV. Mọi runtime hiện tại **NOT VERIFIED**; các số PASS dưới đây chỉ là recorded dated evidence.

Các references source trong tài liệu là repository-root paths; symbols dùng để tìm lại khi line numbers đổi. Service README ngoài AI không được dùng làm bằng chứng behavior; schema/tests/config liên quan chỉ đủ xác định design/verification boundary.

## B. AS-IS Architecture và source inventory

| Owner/boundary | Source hiện hành / symbols | Status và bằng chứng |
|---|---|---|
| Web/BFF/Kong/Auth | `apps/web-client/src/lib/server/learning-companion-bff.ts`, `learning-operator-bff.ts`; `kong.yml`; `services/auth-service/src/lib/jwt.ts`; `auth/current-account.guard.ts` | DONE source ingress pattern; PARTIAL security effective trust chain (S2). Browser không được tự chọn trusted actor |
| Learning façade | `services/learning-service/src/app.module.ts`; `src/modules/agent-owner/agent-facade.module.ts`, `agent-facade.controller.ts`, `ai-service-client.ts` | DONE source: AppModule dùng façade, façade imports AgentOwnerModule. Dormant implementations cùng folder không là active runner chỉ vì tồn tại |
| Learning domain | `src/modules/agent-owner/agent-owner.service.ts`: `admit`, `prepare`, `confirm`, `execute`, `resolveDispatch`, `mutateWriterPermit`; `src/modules/roadmap-knowledge/personal-roadmap.service.ts`; owner Prisma schema | DONE foundation; PARTIAL process acceptance. Execute authorization kiểm current writer permit trong native effect transaction; proof/receipt ở Learning, không AI DB |
| Course logical owner = catalog-service physical folder | `services/catalog-service/src/modules/creator-assistance/course-metadata/creator-metadata-assistance.service.ts`; `draft-assistance/draft-assistance.service.ts`; `src/infrastructure/clients/ai-client.ts`; catalog Prisma schema | DONE ownership source; keyless central capability client; proposal/CAS/Apply/publish không chuyển sang AI. Full metadata runtime delta NOT VERIFIED |
| AI composition | `services/ai-service/src/app.module.ts`; `agent-core/policies/`, `agent-core/tools/`; `learning-companion/companion.service.ts`; `learning-operator/operator-runner.service.ts` | DONE foundation: Capabilities/Operator/Companion cùng AI, bounded runner/checkpoint; 06/11 functional slice PASS recorded |
| Provider authority | `src/capabilities/ai-capability.service.ts`: `AiCapabilityService`, `initializePoolBaselineFromJournal`; `infrastructure/llm/provider-registry.ts`, `gemini-quota.store.ts`: `RedisGeminiQuotaStore.reserveCall`; `gemini-transport.ts` | DONE source request/attempt/admission; PARTIAL operational qualification. Project/window keys + Lua, journal certainty và project assignment; current capacity NOT VERIFIED |
| AI durable state | `services/ai-service/prisma/schema.prisma`: `LearningOperatorTask`, `LearningOperatorOperation`, `LearningCompanionTurn`, `AiProviderRequest`, `AiProviderAttempt`, `AiRuntimeAuthority`, `AiAgentJobOutbox` | DONE source uniqueness actor/request, command/revision và caller/request; names Learning-prefixed có chủ ý, không đổi tên để “clean” |
| Recovery delivery | `src/learning-operator/jobs/agent-job-outbox.service.ts`: `AgentJobOutboxService.handleJob`; `agent-job-outbox.ts`; migration `20261102170000_ai_agent_owner_recovery_outbox` | DONE primitive: broker-config gated worker, group `ai-agent-recovery-v1`, canonical outbox payload/hash/revision/command binding rồi owner resolve/reconcile. PARTIAL process qualification; không full background inference engine |
| Service authentication | `packages/nestjs-common/src/http/service-auth.ts`: `createServiceAuthHeaders`, `createUserIntentProof`, `serviceBodyHash`; `src/guards/service-token.guard.ts`; corresponding tests | DONE signing/body/method/path/purpose/time contract source; NOT VERIFIED effective credential rejection/rotation |
| Infrastructure | `docker-compose.yml`, `docker-compose.production.yml`, `Dockerfile.service`, `scripts/dev-services.mjs`; owner DB guards; `packages/kafka-client` | PARTIAL: config/build history không chứng minh current container connectivity/drain. Redis session/cache/quota chia namespaces, không mặc định thêm Redis instance |

Data flow: AI quyết định/read/propose → signed owner prepare → exact learner confirm → Learning grant/writer permit → native command + receipt/proof atomic → AI receipt/readback projection. Lost ACK phải lookup cùng command; Kafka recovery mang locator, không cấp quyền dispatch/effect mới. AI không sở hữu grading/mastery/payment/entitlement/certificate/publish. PostgreSQL durable authority; Redis không thay receipt journal.

## C. Target và component disposition

| Disposition | Thành phần | Delta G1 |
|---|---|---|
| KEEP | Unified harness, public contracts, provider manager, AI DB, Learning/Catalog owners, Redis, DB runner, reconciliation outbox | Reuse nguyên trạng trừ defect được tái hiện; không extraction lần hai |
| FIX | Security effective credentials/trust chain và defect được tái hiện trong open gates | Small owner-scoped changes, TDD regression trước source edit |
| REFACTOR conditional | Error projection/diagnostics hoặc boundary helper có root cause confirmed | Chỉ shared root cause, grep callers trước; không generic repository/engine |
| REMOVE conditional | Task-owned artifacts/temporary verification code | Không remove dormant Learning source/test, table hoặc history trong G1 chỉ để gọn |
| DEFER | Legacy residue P2, format-quality study, routing 3.8/3.6 qualification, partial-UNKNOWN answer projection, async full traces, images/practice/memory | Không blocker scoped G1 nếu safe-off/accepted limitation không ảnh hưởng required safety gate |
| DEFER | Full OTel/deadline/breaker standardization G2; full Kafka inference workers G3; research Agent G4; tree G5 | Baseline auth/correlation/receipt không được defer theo các mục này |

Target G1 là cùng topology có verified safe failure/recovery, scoped credential isolation và repeatable deploy/rollback evidence. Không có confirmed need cho microservice/framework/database/queue mới.

## D. Gap & Dependency Matrix

Severity là planning priority/risk, không khẳng định exploit/defect nếu chưa có bằng chứng.

| ID/status | Current evidence / root cause | Expected / impact | Dependency → resolution / acceptance |
|---|---|---|---|
| GSEC / BLOCKED (security closure) | Handoff Security section: S1 shared Upstash credential, S2 signer/verifier pair owner-deferred, S3 exposed `SERVICE_CLIENT_AUTH_KEYS` map; exposure recorded, effective remediation unknown | P1 security: old compromised trust material phải rejected; scope isolation không mất session/account controls | Owner authorization → WP1; runtime old-key rejection và current-key positive, no secret output |
| GREC / PARTIAL | Final Review gates B/D; source owner writer/resolve/outbox có; full process campaign missing, root cause unknown | P1 integrity: no duplicate effect, receipt recoverable qua crash/lost ACK | WP0 + usable approved development trust chain → WP2; WP1 chỉ chặn Security Pass, không safe technical work |
| GUI / NOT VERIFIED | 01/11 synthetic 503 safe message not visible; 06/11 happy path PASS không cover 503. Cause unknown UI vs assertion | P1 acceptance risk: truthful failure/reload, không tự gửi lại | WP2 reproduce existing test → fix only confirmed cause → browser fail/reload/no new POST |
| GPRO / PARTIAL | 06/11 settled 6 GENERATE/6 COUNT_TOKENS campaign; current Redis capacity unknown; CUTOVER baseline historical unit-qualified | P1 admission integrity: project-local continuity, no UNKNOWN refund/retry; store failure khác exhausted capacity | WP0 → WP3 fixtures; live cần D3 riêng; security closure WP1 độc lập |
| GDEP / PARTIAL | Review E; config/build snapshots, current app image network/drain not qualified | P1 operability: readiness truthful, graceful stop/fenced recovery, manual Learning khi AI down | WP2/3 → WP4; existing stack container/restart/drain verification |
| GPERF / MISSING (comparison evidence) | Review F không có original fixed-workload baseline; không chứng minh performance defect | P2 acceptance gap: đo cùng workload, không bịa historical p95 hoặc SLA | PO approve alternative baseline → WP4; frozen workload/metrics + explicit comparison disposition |
| GOBS / PARTIAL | Journal/correlation/outbox error codes có; full E2E async spans chưa qualified | P2: G1 phải liên kết request→attempt→command→receipt với redacted diagnostics | WP2–4 capture existing IDs/metrics; fix missing G1 correlation only; full OTel G2 |
| GLIMIT / DEFERRED | Handoff accepted limits: search_owned page 100, conjunction fallback, citation-only block; routing safe-off; P2 legacy residue | Không confirmed core safety defect; không reopen Agent packages | Keep limitations/owner dispositions; escalate only if required gate thực tế fails |
| GCORE / DONE (scoped historical) | 06/11 campaign conversation `86882753-79d2-4ad4-84bf-db7b488cb467`; committed plan `0185e2d3-607b-48d8-9c1a-6cd52a4d5077`, replay same plan/revision | Reuse functionality; không rerun catalog/model benchmark để chứng minh lại tất cả | WP4 narrow changed-boundary regression; không mutate historical evidence plan |

Chưa có bằng chứng cho một production code defect mới cần implementation vô điều kiện. Các WP2–4 là qualification + conditional minimal repair, không backlog feature trá hình.

## E. Ordered Work Packages

Effort S=1–2, M=3–5, L=5–8 developer-days **PROPOSED**, không gồm chờ owner/budget/provider. Không cộng thành deadline cam kết. Thứ tự xử lý WP0→WP1 disposition→WP2→WP3→WP4→WP5; remediation WP1 và technical scope an toàn có thể tiến độc lập theo bảng entry/exit dưới đây. Không chặn toàn bộ development vì security closure pending; không chạy real credential probes/live dispatch ngoài approval riêng.

### Entry/exit và ownership

| WP / accountable implementer | Entry | Exit và dependency chính xác |
|---|---|---|
| WP0 / execution lead | PO authorize remaining G1 scope | Baseline manifest, target map, flags/fixtures/approval inputs; runtime preflight failure chỉ block run tương ứng, không mở planning phase mới |
| WP1 / credential owners + Auth/Gateway engineer | Approved credential scope; S1/S2 deferral được PO thay đổi rõ ràng trước rotation | Từng S1/S2/S3 có verdict riêng; security closure cần all resolved, không prerequisite cho offline unit/source hoặc approved bounded dev flows |
| WP2 / AI + Learning engineer, Web chỉ khi GUI fail | WP0; offline/unit được tiếp tục; real owner flow cần ordinary development authorization và usable trust chain, không mặc định bắt rotation toàn bộ | V2–V7 process/UI evidence hoặc explicit missing gate; defects confirmed được sửa, không renew Agent program |
| WP3 / AI/provider engineer | WP0; WP2 chỉ là dependency cho owner-effect scenarios, quota fixtures không phụ thuộc WP2 | V8–V10 theo evidence class; live substep cần D3 riêng, offline/fixture work không cần provider budget |
| WP4 / runtime lead | WP2/3 relevant checks; deployment test không cần live provider PASS; performance criteria frozen trước run | V11–V13, rollback rehearsal, comparison disposition; không chờ human study |
| WP5 / independent reviewer + execution lead | Evidence matrix có đủ results/pending và scoped diff | Independent gate verdict; chỉ đủ all required gates mới đề nghị PO technical closure |

Khi một external input chưa có, tiếp tục phần không phụ thuộc; không gán BLOCKED cho implementation toàn G1. Các historical SECURITY PENDING không tự revoke bounded development authorization đã có; cũng không được dùng development exception để claim Security Pass.

### WP0 — Freeze execution baseline và acceptance inputs (S)

**Objective/rationale:** không test sai target hoặc lặp checklist Agent cũ. **Preconditions:** PO authorize G1 scope; đọc current policies và changed files. **In:** delta HEAD, source map, exact commands/fixture IDs, security owner/test budget và performance baseline choice. **Out:** source/schema/API edits, provider calls trước budget.

**Reuse/files:** plan này; existing G1 plan/review làm evidence record; `scripts/assert-development-env.mjs`, `scripts/with-development-database.mjs`; package scripts/test setup; không tạo master plan khác.

- [ ] Capture HEAD/dirty diff/policy fingerprints và verify path map; không rewrite historical claims.
- [ ] Chốt từng test boundary, exact opt-in flags, cleanup predicates/IDs và real service targets. Guard từng owner bằng `node scripts/assert-development-env.mjs --service <owner> --connect` ở execution phase; resolve owner name từ tooling, không suy physical catalog folder = guard name.
- [ ] Freeze required matrix F; phân nguồn historical/source/mock/process/provider; xác định actual process env bằng wrapper/guard, không dựa shell khác.
- [ ] Chốt WP1 owner actions và provider ceiling/cost; nếu chưa approve, làm unit/non-provider scope độc lập, live gate pending.

**Compatibility/invariants:** không API/event/schema change, không credentials/log secrets. **Acceptance:** mọi run có target/boundary/fixture ownership và rollback rõ; pending external inputs ghi đúng gate. **Rollback/safe-off:** chưa đổi runtime, giữ current safe-off. **Deliverable:** execution baseline trong ledger hiện hữu sau authorization, không document campaign mới. **Dependency:** entry cho WP1–4.

### WP1 — Security owner disposition và bounded remediation (M; external owner dependency)

**Objective:** xử lý blocker S1/S2/S3, không coi safe-off là thu hồi credential. **Preconditions:** owner approve target key/ACL/trust-chain changes; privileged account action nếu cần do owner thực hiện. **In:** effective Redis access isolation, Gateway/Auth signer-verifier alignment, exposed service-map revocation/replacement. **Out:** arbitrary secret rotation, toàn-system auth redesign, production operation.

**Reuse/affected files (chỉ nếu root cause cần source/config delta):** `packages/nestjs-common/src/http/service-auth.ts`, `src/guards/service-token.guard.ts`; tests tương ứng; `services/auth-service/src/lib/jwt.ts`; `kong.yml` và existing runtime renderer tìm từ callers; AI `src/config.ts`, `src/integrations/*`; deployment credential wiring hiện có. Secret values chỉ trong approved private channel, không plan/git.

- [ ] Inventory issuer/audience/scopes/purposes/key IDs và affected clients từ loaders/callers, không dump values. S1 xác định actual Upstash credential capability/ACL owner có hỗ trợ, không giả định namespace = permission isolation.
- [ ] Owner chọn/authorize exact Redis isolation/credential disposition; S2 xác minh signer và effective Kong verifier cùng generation; S3 coi exposed map compromised và thu hồi keys liên quan.
- [ ] Nếu source defect: thêm regression vào `packages/nestjs-common/test/http/service-auth.test.ts` / `test/guards/service-token.guard.test.ts`, chạy RED, sửa tối thiểu rồi GREEN. Không RED bằng live exploit trên dữ liệu người dùng.
- [ ] Apply approved development trust-material change theo dependency clients→verifiers được owner chọn, giới hạn overlap; verify current positive + old-key rejection sau overlap, wrong audience/scope/purpose/body/time và forged actor denied.
- [ ] Kiểm session/account/manual flows, redacted diagnostics và restart effective config; independent security review.

**Compatibility:** giữ auth header/envelope/public URLs; key overlap là bounded transition, không acceptance nếu exposed key vẫn usable. **Concurrency/failure:** revoke sai có thể outage; fail closed, không bypass verifier. **Tests:** unit signing/guard; real Gateway/Auth/internal requests; Redis allowed/denied namespace/command theo approved isolation design, không flush. **AC:** S1/S2/S3 từng mục có owner disposition + actual rejection proof; risk acceptance chỉ ghi residual, không rename Security PASS. **Rollback:** dùng known-safe replacement generation; không khôi phục compromised material; provider-off nhưng status/manual paths hoạt động. **Deliverables:** sanitized key IDs/generation/time, owner approval, positive/negative results, security verdict. **Dependency:** required cho Security Pass/System Technical Closure; bounded technical flows theo entry table, credential probes theo D2 và live calls theo D3. Thiếu owner action giữ đúng security gate pending.

### WP2 — Owner durability, uncertainty và UI recovery closure (L)

**Objective:** qualify atomic owner effect qua network/process failure; isolate GUI historical fail. **Preconditions:** WP0, usable existing development trust chain và approval theo entry table; task-owned fixtures. WP1 completion chỉ bắt buộc cho Security Pass. **In:** existing prepare/admit/bind, grants, permits, receipt/reconcile, browser failure. **Out:** new write tools, partial-UNKNOWN answer, Agent redesign.

**Reuse/files:** `services/learning-service/src/modules/agent-owner/agent-owner.service.ts` (`execute`, `resolveDispatch`, writer permits); `modules/roadmap-knowledge/personal-roadmap.service.ts`; AI `learning-operator/{operator-task.service.ts,operator-runner.service.ts,remote-operator-write.boundary.ts}`, `jobs/agent-job-outbox*.ts`; `integrations/learning/remote-owner.client.ts`; Web `learning-companion-panel.tsx`, existing BFFs only if confirmed projection bug. Tests: `services/learning-service/test/agent-owner/agent-owner.database.test.ts`, AI `test/learning-operator/jobs/agent-job-recovery.test.ts`, `test/integrations/learning/remote-owner.client.test.ts`, `tests/e2e/roadmap/learning-companion.spec.ts`.

- [ ] Inspect existing tests/setup; reproduce 503 recovery mismatch on current UI via maintained scenario. Distinguish expected-copy selector vs rendered behavior before editing.
- [ ] For confirmed defect, extend closest existing regression: stale proposal no write; same command same payload same receipt; changed payload same key conflict; lost ACK reuses command; owner failure never projects COMPLETED. Verify RED for intended cause.
- [ ] Minimal fix at root shared caller/boundary, then GREEN focused unit/contract. Preserve HTTP failure status and approved Vietnamese message mapping; no raw provider/backend message or browser console leak.
- [ ] Guarded real Learning/AI DB component assertions; label mocked remote ports explicitly. Then real-process checkpoints: before admit/bind; owner commit before ACK; ACK before AI persistence; expired lease/stale writer; confirm/cancel race; recovery after restart.
- [ ] Reconcile via same `resolveDispatch`/receipt/readback and existing outbox. Kafka duplicate/outage only within existing reconciliation slice: no inference re-dispatch or parallel reconciler.
- [ ] Browser MCP verify stale confirm, safe failure, reload/no fresh POST, exact confirm, one receipt/readback; task-owned fixtures only, preserve uncertainty until reconciled.

**Compatibility:** request/command/task IDs và hashes stable; không rekey uncertain write; no cross-owner SQL. **Security/concurrency:** current account/ownership/fence kiểm tại owner transaction, cancel sau commit không giả undo. **Fault tests:** distinguish process kill thật từ mocked exception; fault windows chỉ task-owned operation, không shared DB outage phá user data. **AC:** matrix V1–V7 bên dưới, each no duplicate business effect và recoverable receipt; GUI failure resolved hoặc acceptance remains PARTIAL. **Rollback:** dispatch safe-off, retain journals/outbox/proofs, receipt-first reconcile; không xóa committed plan để rollback. **Deliverables:** window→task/command/receipt→observed state record, focused diff/tests và independent review. **Dependency:** feeds WP4; no new schema planned.

### WP3 — Provider admission/accounting continuity qualification (M)

**Objective:** verify existing central manager qua two-process/race/UNKNOWN failure windows. **Preconditions:** WP0; usable development dependencies; WP2 owner uncertainty semantics retained cho owner-related cases; provider budget only for final live substep. **In:** request dedupe/project pinning/journal/Redis restore; **Out:** new routing/model qualification, quota burning, Learner limits, reset baseline/counters.

**Reuse/files:** AI `capabilities/ai-capability.service.ts`, `infrastructure/llm/{gemini-quota.store.ts,provider-registry.ts,gemini-transport.ts}`, `agent-core/policies/ai-policy.ts`; existing tests `test/capabilities/ai-capability.service.test.ts`, `ai-capability.database.test.ts`, `test/infrastructure/llm/gemini-quota.store.test.ts`, `gemini-quota.recovery.database.test.ts`. Schema `AiProviderRequest/Attempt/RuntimeAuthority` unchanged.

- [ ] Assert existing fixtures use task-owned pool/window namespace; no fault injection on live project counters. Record request→physical COUNT_TOKENS/GENERATE attempts→project assignment.
- [ ] Add only missing regression: reserve succeeded/DB update failed, uncertain dispatch, Redis unavailable vs quota denial, concurrent restore/settle and stale authority; RED then minimal fix then GREEN if defect exists.
- [ ] Run real approved AI DB/Redis cases and two-process admission; request replay returns same assignment/attempt lineage; restore floors nondecreasing, uncertain debt preserved, unrelated project not held.
- [ ] Verify provider-off stops new dispatch but not status/owner reconcile. Healthy independent requests follow approved multi-project policy; no arbitrary fairness sample threshold.
- [ ] After PO budget approval only, preflight privately and run bounded real count/generate/settle on current approved model profile. Stop on UNKNOWN; reconcile existing result, do not create replacement attempt to “finish” evidence. No requirement force 429/503 from real provider.

**Compatibility:** no profile/model/API/event change; COUNT_TOKENS and GENERATE physical accounting distinct. **AC:** V8–V10; actual dispatch evidence distinct from functional answer; live absent means provider gate NOT VERIFIED. **Rollback:** provider-off/HOLD scoped to affected pool; never zero counters/refund UNKNOWN or use another project to evade uncertainty. **Deliverables:** sanitized journal/counter snapshot IDs, actual call/token/cost totals and uncertainty disposition, test counts/skips. **Effort:** M excluding provider availability; no new infrastructure.

### WP4 — Deployment, failure isolation và fixed-workload acceptance (M/L)

**Objective:** satisfy G1 E/F và changed-boundary functional regression, không standardize toàn G2. **Preconditions:** relevant WP2/3 checks (không cần live provider verdict cho container/manual tests), normal development restart authority, PO comparison baseline disposition cho measurement gate. **In:** existing AI image/profile, DNS/network/start/stop/drain, manual owner paths, baseline correlation/metrics. **Out:** production deploy, new stack, full OTel/breaker rollout/load campaign.

**Reuse/files:** `Dockerfile.service`, `docker-compose.yml`, `docker-compose.production.yml`, `scripts/dev-services.mjs`; AI `main.ts`, runner/jobs lifecycle, `health/health.controller.ts`; `tests/tooling/deployment-runtime-contract.test.ts`, `runtime-environment.test.ts`, `tests/architecture/service-database-isolation.test.ts`; existing browser suite. Inspect package scripts before commands, don't recreate service folders from old plan.

- [ ] Build existing candidate image; verify no secrets in image context/layers/output; config parsing/unit deployment test riêng với actual network run.
- [ ] On existing approved dev stack/profile (no second stack), verify AI↔Auth/Learning/Catalog DNS/auth; public client vẫn BFF/Kong; AI internal ingress không public accidentally.
- [ ] Stop/restart task-owned service process có bounded window; readiness/drain reflect actual admission. Verify stale writer denied; pending task/receipt recover; manual roadmap/progress và status available theo intended isolation khi AI/provider down.
- [ ] Run narrow changed-boundary browser journey, including error/reload and exact owner receipt; reuse 06/11 evidence for unaffected behavior, no need repeat broad model matrix.
- [ ] Freeze workload/input/concurrency/warm-cache/model/profile/regions/metric definitions **before** candidate run. Recover original baseline if valid; otherwise PO approve new current pre-change baseline and explicitly waive/replace historical comparison requirement, never fabricate old numbers.
- [ ] Capture p50/p95/p99 only with sample count stated, queue wait, DB/pool/Redis ops and calls/tokens/cost where observable. Missing cloud telemetry marked NOT VERIFIED. Numeric acceptance target absent → PROPOSED requiring PO agreement; observational smoke không tự satisfy frozen comparison gate.

**Compatibility:** additive deployment fix only if failure reproduced; owner data/receipts unchanged. **Tests:** unit/tooling, real-process/container, browser MCP; mock UI tests remain synthetic. **AC:** V11–V13 và gate E/F with explicit baseline decision; no unresolved safety regression. **Rollback:** prior compatible image/config with current generation/fences; never revive old writer or drop schema. **Deliverables:** image/source IDs, sanitized effective topology, restart/drain times/outcomes, fixed-workload table và limitations. **Dependency:** WP5; effort M/L phụ thuộc existing runtime reproducibility.

### WP5 — Independent acceptance review và handoff (S)

**Objective:** verdict đúng từng gate. **Preconditions:** previous evidence available, unresolved items explicit. **In:** review touched diff, invariants, test scope/count/skip/target/version, cleanup ownership. **Out:** auto CLOSED/production/R8/R9/human PASS.

- [ ] Reviewer độc lập đọc root policies, plan, source diff và evidence; map A–G; reject mock/skipped/build evidence dùng thay process/provider gate.
- [ ] Resolve confirmed must-fix qua narrow TDD; không mở broad audit khi không có risk mới.
- [ ] Clean task-owned temporary artifacts/fixtures only after uncertainty resolution; retain journals/receipts/historical evidence và stable dev accounts.
- [ ] Record implementation/development/security/system/production/human verdict riêng; bàn giao pending owner decisions và G2/G3 dependency inventory. PO quyết định phase disposition, không agent tự đóng.

**Files/deliverables:** existing G1 execution ledger/Final Review sau execution được authorize, source/test paths thực tế trong diff; không new master plan. **Compatibility/security/recovery:** review không mutation business. **AC:** gate G complete nhưng không waive A–F. **Rollback:** nếu chưa đủ evidence, giữ G1 PARTIAL và safe-off appropriate capability; không rollback bằng xóa evidence.

### E.1. Technical decisions đã chọn cho execution

Các lựa chọn dưới đây là thiết kế của plan, không cần lập research/design plan mới. Runtime preflight chỉ xác minh input/target khả dụng, không thay quyết định kiến trúc.

**Security sequence:** S1/S2 giữ OWNER DEFERRED đến khi PO thay quyết định; không “fix” S2 chỉ vì hai ENV at-rest khác nhau. Verify effective signer/verifier trước. S3 dùng cơ chế multi-key hiện có: inventory các consumers và `SERVICE_INTENT_KEYS` reuse còn NOT VERIFIED → owner cấp unique replacement key IDs → add new receiver verifiers → switch affected clients → positive non-mutating signed reads → hết max signed-request lifetime 60s (và kiểm clock skew 5s từ `service-auth.ts`) → remove old verifiers → old-signature rejection. Chờ TTL theo timestamp/clock thực tế, không chỉ sleep rồi suy PASS. Nếu shared user-intent key bị ảnh hưởng, đưa đúng consumer vào cùng cutover; không suy client map đã đủ inventory. Không mở rộng S3 sang Redis/JWT rotation. S1 namespace prefix không chứng minh ACL: owner phải xác nhận scope credential thật, chọn least-privilege credential trên existing instance nếu supported; unsupported capability là owner decision, không tự dựng Redis khác.

**Fault mechanism:** không có existing deterministic full-process injector được xác minh. Chọn maintained, opt-in **test worker** trên cùng approved DB/Redis/owner HTTP, không thêm app stack/proxy/network chaos service. Khi thực thi WP2, chỉ tạo nếu existing suites không đủ: `services/ai-service/test/learning-operator/owner-recovery.process.test.ts` (parent Vitest orchestration/assertions) và `services/ai-service/test/learning-operator/fixtures/owner-recovery.worker.ts` (Node child qua root installed `tsx`, imports production boundary/client/Prisma). Đây là test fixtures có owner, không production debug endpoints/ENV failpoints. Worker không HTTP listener, không bootstrap second Nest app, không gọi provider, không poll/claim global task queue. AI chỉ dùng own Prisma; Learning effects/readback qua real signed owner API. Seed task-owned AI orchestration rows được phép; owner grant/confirm/effect/receipt phải đi real owner flows, không chèn receipt/proof giả vào Learning.

Parent/child protocol test-only: input `{runId, taskId, operationId, mode}` được bind với fixture allowlist; child gửi `{stage, taskId, operationId}` qua IPC, không payload/secret. Parent dùng deadline từ existing lease/HTTP timeout/retry constants cộng bounded test tolerance (không acceptance SLO). Timeout phải FAIL và giữ unresolved IDs. Injection wrappers chỉ trong child: outgoing real `RemoteOwnerClient.execute` gọi server thật; sau ACK thật thì discard/throw để mô phỏng lost ACK; Prisma transaction wrapper chỉ fail đúng AI post-ACK persistence transaction bằng operation ID. Các case này ghi **real-process integration + injected client failure**, không gọi là transport outage thật. Parent IPC barrier cho kill/restart ở windows xác định; fresh child reconcile cùng IDs qua production paths. Không override owner authorization, `assertOperatorLease`, generation hoặc receipt validation để PASS. Parent chỉ ghi AI fixture lease với bounded CAS/task ID; không gọi global `claim()` chiếm unrelated task. Nếu không thể tạo valid lease từ current production constraints, test FAIL và sửa test fixture theo invariant, không đổi controls production.

WP3 reuse cùng child mechanism cho `RedisGeminiQuotaStore` admission fixture pools: hai PID riêng, chung exact fixture request/pool/window, actual Redis + AI journal; không claim existing two-store-objects test là two-process. Shared constants và scripts hiện có, không build generic test framework. App lifecycle/container qualification WP4 vẫn chạy trên **existing real AI app**, tách khỏi test-worker qualification. Để dừng AI riêng, kiểm process supervisor ownership trước: `scripts/dev-services.mjs` stop toàn children khi child exit không mong đợi; không kill một child rồi giả manual-owner availability. Dùng existing service containers nếu đang chạy, hoặc restart normal development services dưới supervision cho phép control từng process trên cùng stack; không tạo stack thứ hai. Ghi scope PID/service impacted trước stop.

| Fault / assertion | Exact barrier và recovery | Label / test owner |
|---|---|---|
| Before owner admission/bind | Existing façade prepare descriptor có task/request locator; stop test request trước bước admit/bind, gọi recovery hai lần; descriptor/task identity giữ nguyên | Real API/DB handoff integration, không process-crash claim nếu chỉ ngắt request; WP2 |
| Before dispatch after durable outbox | `RemoteOperatorWriteBoundary.execute` đã enqueue transaction, trước real `activateWriter` send IPC; kill child; restart reconciler cùng job | Actual worker process termination; owner no-effect fence hoặc unresolved truthful, không fabricate committed; WP2 |
| Owner committed / lost ACK | Await real owner execute ACK then discard ở test client wrapper; same command receipt lookup/reconcile | Injected lost response + actual owner commit/readback; WP2 |
| ACK before AI persist | IPC sau real execute ACK, trước AI post-ACK `$transaction`; fail transaction hoặc kill child; fresh process reconcile | Hai cases riêng: injected persistence failure và real child termination; WP2 |
| Stale writer | Retain old fixture permit; production revoke/new lease path; old exact execute rejected by Learning; current permit only may commit | Actual owner API/database fencing; WP2/WP4 |
| UNKNOWN/provider loss | Transport unit injection + durable AI request recovery; tuyệt đối không gọi provider từ worker | Unit + real DB integration, không provider-backed UNKNOWN PASS; WP3 |
| App shutdown/outage | Existing AI app stop/restart; status/manual Learning observed qua BFF/Kong; accepted task persisted/recoverable | Actual app/container lifecycle, không thay bằng worker kill; WP4 |

**Data và rollback contract:** test-owned IDs luôn ghi trước mutation; không đụng evidence plan 06/11. Pre-effect có thể cancel qua owner control; post-effect chỉ reconcile/readback, rồi archive task-owned plan qua lifecycle nếu policy cho phép. UNKNOWN cấm cleanup business rows/outbox trước reconciliation. Rollback code phải đọc status/receipt hiện tại và generation tương thích; không decrement authority hoặc restore old DB snapshot. Không có known-compatible previous image thì safe-off new dispatch + giữ current recovery/status và report rollback NOT VERIFIED, không restart arbitrary historical image. Provider disable khác reconcile disable: recovery không bị tắt theo provider flag.

**Outcome của WP không sửa source:** nếu required assertion PASS trên code hiện tại thì deliverable là evidence + no-code disposition, không bắt tạo diff/regression trùng lặp. Nếu FAIL: phân confirmed defect vs test harness/fixture defect vs missing dependency; TDD chỉ cho behavior cần sửa. Root cause chưa biết không được patch theo phỏng đoán.

**Worker concurrency guard:** fixture lease acquisition phải giữ cùng admission lock/authority và kiểm busy slots của cả Operator tasks và Companion turns như `OperatorTaskService.claim`; chỉ CAS task-owned ID, không hardcode/chiếm slot đang dùng. Nếu không có free slot thì chờ bounded rồi báo unavailable, không expire/cancel unrelated tasks. Recovery worker không bootstrap periodic global consumer/pump: gọi production reconcile cho exact locator; real existing app/Kafka consumer delivery được kiểm riêng ở WP4. Proof worker-only không được ghi thành app drain/Kafka delivery PASS.

## F. Verification & Acceptance Matrix

Toàn bộ là planned scenarios, **NOT RUN trong lượt này**. Real owner/process/DB/Kafka/Redis dùng development resources hiện có; fixture IDs recorded, cleanup theo owner API. Không chạy migration/seed mặc định. Nếu fault không thể isolate an toàn, pending scenario với lý do và approval cụ thể, không giả PASS.

| ID/WP | Scenario / assertion | Required evidence class |
|---|---|---|
| V1/1,2 | Guest/foreign learner/Creator/Admin denial theo current contract; inactive account; forged actor; wrong scopes; zero leaked resource/effect | Unit contract + real Kong/Auth/owner process negatives; browser role scope when changed |
| V2/2 | PREPARED crash before admit/bind, same recovery from two tabs → same task, no duplicate grant | Real AI/Learning HTTP/DB + process restart; historical equivalent retained separately |
| V3/2 | Stale revision/source/expired grant/control epoch → conflict; zero mutation, preview retained safely | Unit + owner DB + actual API/browser |
| V4/2 | Same command concurrent/replay → one native effect/receipt; different payload same key rejected | Owner DB concurrency + process/API; compare native row/revision and receipt |
| V5/2 | Owner commit, drop ACK; then AI persistence failure → same receipt/readback after restart, no second plan/revision | Process fault window + real owner effect/readback, not mocked client alone |
| V6/2,4 | Owner outage during confirm/cancel; commit/cancel ordering; stale writer lease/old process restart/rollback | Real bounded process failure + owner fence/receipt; UI truthful unknown/pending, no false cancelled/completed |
| V7/2 | Synthetic action 503 + actual owner failure: safe Vietnamese copy, reload state retained, zero automatic POST/redispatch | Maintained synthetic regression + separate real process browser MCP; no conflation |
| V8/3 | Provider UNKNOWN/lost response → immutable project, no retry/refund; known pre-dispatch deny distinct | Unit transport faults + real AI DB process persistence; real provider UNKNOWN only if naturally observed, never induced for quota burn |
| V9/3 | Redis unavailable/lost task-owned counters; reserve-before-DB failure; concurrent restore/settle | Real AI DB/Redis process cases; nondecreasing conservative floors, correct project/window |
| V10/3 | Provider-off and keyless callers; current profile bounded count/generate/settle | Source/runtime env ownership + actual provider journal evidence when authorized; dashboard remaining quota not inferred from arithmetic |
| V11/4 | Image/network/current role DB isolation, drain/restart, manual learning during AI outage | Actual container/process and guarded target identity; build/config-only insufficient |
| V12/4 | READ→select→preview→exact confirm→CLONE/current changed operation→receipt/readback, reload/replay | Browser real BFF/Kong/owners, provider-backed only for model-generated segment; verify one effect |
| V13/4 | Frozen baseline/candidate workload và correlation chain; no private data in logs/UI/errors | Measured process/browser metrics + scoped disclosure review; no invented latency/SLA thresholds |
| V14/1 | Old exposed credential rejection after approved cutover; positive new chain, Redis isolation/access controls | Actual approved dev trust-chain/Redis security checks; source/unit alone insufficient |

### Command templates cho execution agent

Chỉ chạy sau approval; kiểm current package/test setup trước. Narrow unit commands không kết nối dependency thật trừ opt-in. Exit 0 phải kèm actual tests/skips, không chỉ command success.

```powershell
pnpm.cmd --filter @lms/ai-service exec vitest run test/capabilities/ai-capability.service.test.ts test/learning-operator/jobs/agent-job-recovery.test.ts
pnpm.cmd --filter @lms/ai-service exec tsc --noEmit
pnpm.cmd exec vitest run packages/nestjs-common/test/http/service-auth.test.ts tests/architecture/service-database-isolation.test.ts tests/tooling/deployment-runtime-contract.test.ts
git diff --check
```

Exact owner keys trong `scripts/lib/development-targets.mjs`: **ai**, **learning**, **course**; folder/package Course hiện là `catalog-service` / `@lms/catalog-service`, không đổi guard key thành catalog. Các lệnh dưới chỉ là runbook tương lai, chưa chạy trong planning:

```powershell
node scripts/assert-development-env.mjs --service ai --connect
node scripts/assert-development-env.mjs --service learning --connect
node scripts/assert-development-env.mjs --service course --connect
$env:RUN_DATABASE_TESTS = 'true'
node scripts/with-development-database.mjs --service learning -- pnpm.cmd --filter @lms/learning-service exec vitest run test/agent-owner/agent-owner.database.test.ts
node scripts/with-development-database.mjs --service ai -- pnpm.cmd --filter @lms/ai-service exec vitest run test/capabilities/ai-capability.database.test.ts test/learning-operator/jobs/agent-job-recovery.test.ts
$env:RUN_REDIS_TESTS = 'true'
node scripts/with-development-database.mjs --service ai -- pnpm.cmd --filter @lms/ai-service exec vitest run test/infrastructure/llm/gemini-quota.recovery.database.test.ts
# Chỉ sau khi maintained process tests E.1 đã được viết/review:
node scripts/with-development-database.mjs --service ai -- pnpm.cmd --filter @lms/ai-service exec vitest run test/learning-operator/owner-recovery.process.test.ts
```

Process test thêm opt-in `RUN_PROCESS_TESTS=true` (test-only, không production configuration) và guard child environment cùng ai owner; Redis worker thêm RUN_REDIS_TESTS. Không launch child với parent wildcard service secrets: dùng owner-filtered env, inject chỉ non-secret run IDs. `CACHE_REDIS_URL` phải được load từ existing approved owner env; không copy literal DSN. Restore process-local flag values sau run; không sửa ENV files để bật test. Parent chỉ ký owner requests theo current approved clients, không bỏ authentication.

Maintained browser run: cờ **E2E_COMPANION_UI_MATRIX=true** cho synthetic recovery; **E2E_G1_OWNER=true** cho native APPEND; **E2E_A1_CLONE_OWNER=true** cho scripted decision + real owner CLONE. Chọn đúng một `--grep` tương ứng tên test ở `tests/e2e/roadmap/learning-companion.spec.ts`, luôn `--workers=1 --retries=0`, `E2E_SKIP_SEED=true`, `E2E_DISABLE_ARTIFACTS=true`; existing config `tests/e2e/playwright.config.ts`/global setup vẫn guard approved dependencies. Không bật tất cả live flags hoặc chạy toàn file: có historical provider campaigns không được replay. Playwright MCP là đường ưu tiên cho direct UI acceptance; runner phục vụ maintained regression. Scripted owner flow không live provider PASS. Live D3 dùng một fresh conversation qua MCP với model profile hiện tại, không replay recorded conversation.

### Inherited A–G coverage (không bỏ exit criteria cũ)

| Gate từ G1 plan 30/10 §11 | WP/scenarios và evidence reuse | Remaining required assertions |
|---|---|---|
| A CORE/eligibility/privacy | WP2/4, V1/V7/V12; reuse 30/10 LOCAL_ONLY/roles + 06/11 consent/history/citations trong exact dated slice | Normal Learner không actor allowlist, GET không dispatch; revoke/delete không leak; consent/history/reload/related sources/LOCAL_ONLY kiểm targeted source + existing regression, real browser nếu changed path hoặc evidence chưa cover |
| B PREPARED/remote owner | WP2, V2–V7, E.1; reuse native receipt/replay 06/11 | Same-mask different request/body collision không alias task; two-tab recovery; legacy unavailable truthful; deletion giữ locator để committed receipt resolve nhưng không lộ deleted content; admit/start/bind, exact confirm/cancel/lost ACK và no duplicate |
| C central providers | WP3 + WP1 scope negatives, V8–V10/V14 | Source inventory **services và scripts** direct SDK/key/ENV readers; chỉ AI active dispatcher, dormant helpers không kích hoạt. Disabled profile/startup off, scope/purpose deny; reserved≠observed usage, one logical request/multiple physical phases không double charge |
| D ownership/cutover | WP2/4, V6/V11 | Approved AI target/schema/runtime grants deny foreign-owner access (không query foreign data), stale old writer denied; preserve unresolved cohort/hash/receipt locators. Không import lịch sử chỉ để tạo parity; parity chỉ khi thực tế có imported cohort |
| E deployment/reliability | WP4, V11; WP2 E.1 | Actual image/network/internal ingress, no key-in-image; readiness/drain/task recovery; full request/body timeout bounded. Kiểm `RemoteOwnerClient` headers/body budget, abort path và payload bounds regression; generic all-service deadlines deferred G2 |
| F regression/performance | WP3/4, V9/V13 | Scoped two-PID admission; Course metadata disabled/manual, native Learning và Web compatibility affected paths. Baseline/candidate same fixed request mix; thiếu original baseline không tự waiver |
| G review/cleanup | WP5, all rows | Independent review + fresh relevant reruns, no unresolved core P0/P1, retain receipts/history. “No Kafka in G1” historical gate chỉ ngoại lệ bounded owner recovery đã được ADR-001/003 amendment cho phép, không full G3 |

Source/unit checks cho unchanged paths tái sử dụng test hiện có; không bắt provider/browser toàn catalogue. Mỗi inherited assertion phải có exact dated evidence hoặc fresh run disposition ở ledger; reviewer không suy từ aggregate PASS count. Existing fixture tests two quota-store objects = one-process Redis integration; existing outbox DB block = enqueue/dedupe transaction evidence, không worker delivery/restart evidence.

Real DB suites hiện dùng `RUN_DATABASE_TESTS=true`; Redis recovery thêm `RUN_REDIS_TESTS=true` và existing `CACHE_REDIS_URL`. Dùng `scripts/with-development-database.mjs` với cú pháp từ script hiện hành cho process test tương ứng; Learning owner suite là `services/learning-service/test/agent-owner/agent-owner.database.test.ts`, AI suite là `services/ai-service/test/infrastructure/llm/gemini-quota.recovery.database.test.ts`. Xem fixture setup/cleanup trước bật cờ; mock ports trong DB suite không chứng minh network. Không ghi DSN trong command/report. Browser ưu tiên Playwright MCP; maintained `tests/e2e/roadmap/learning-companion.spec.ts` cho regression bền vững, không ad-hoc runner. Web typecheck sau kiểm generated artifacts và process state, không xóa cache khi server đang dùng hoặc sửa generated types để lấy PASS.

Evidence mỗi run: source/image fingerprint, command/exit, executed/pass/fail/skipped, dependency class và sanitized owner target identity, scenario IDs/fixture ownership, request/attempt/command/receipt mapping, provider cost/calls nếu có, cleanup status và limits. Assertion chưa chạy = NOT VERIFIED; dependency thật thiếu = BLOCKED đúng gate, không toàn scope.

## G. Risk Register

| Risk | Impact | Mitigation / rollback |
|---|---|---|
| Compromised/shared trust material chưa thu hồi | Unauthorized internal access; security closure blocked | WP1 owner-scoped revoke/replacement và old-key denial; không restore compromised key |
| Lost ACK bị hiểu là no effect | Duplicate roadmap/effect | Receipt-first reconcile cùng command, durable uncertainty, no rekey; safe-off new execution |
| Lease chỉ kiểm ở AI | Stale process vẫn commit | Owner transaction permit/fence assertion; restart/rollback test; never reactivate old writer |
| Redis reset/restore undercounts | Provider overspend/quota breach | Conservative journal/checkpoint floor; scoped HOLD; no flush/refund UNKNOWN |
| Test fixture cleanup xóa history | Data loss/evidence loss | Run-owned IDs, owner APIs, no broad delete; giữ unresolved fixture và report IDs |
| Contract/path drift sau refactor | Sửa nhầm inactive module hoặc phá caller | WP0 actual import/routes/test map; no recreate Course service old path; compatibility regression |
| Fault test phá shared dev users | Availability/data risk | Bounded task-owned window, approved disruption; postpone unisolatable fault; restore existing services |
| Provider run không bounded | Cost/quota debt hoặc uncertainty tăng | PO-approved ceiling/cost/profile, stop UNKNOWN, no retry/project hopping; model qualification deferred |
| Missing historical baseline bị bịa PASS | Sai acceptance | PO explicit replacement baseline; no numeric invented threshold; F pending otherwise |
| Raw error/diagnostics disclosure | Privacy/security | Approved code→Vietnamese mapping, correlation IDs, allowlisted logs; inspect console/toast/fallback and failures |
| Reopen Agent program / full G3 | Scope/time cost | WP conditional fixes only; keep accepted limitations and reuse existing outbox; PO review scope delta |

## H. G1 Exit Gates — verdicts độc lập

| Verdict | Điều kiện | Current disposition |
|---|---|---|
| Implementation Complete | Authorized delta source/config/test done, backward compatibility, no required code defect open; verification gaps vẫn liệt kê | PARTIAL/NOT VERIFIED cho delta chưa authorize; foundation DONE |
| Development Technical Pass | Relevant A CORE/privacy, B owner, C provider, D cutover, E deploy/reliability, F regression/workload thực chạy đúng boundary; zero skipped mandatory assertion | PARTIAL; 06/11 scoped functional PASS được giữ riêng |
| Security Pass | S1/S2/S3 owner-approved remediation/disposition, effective rejection/positive chain và independent review; no unresolved G1 security blocker | BLOCKED / SECURITY PENDING |
| System Technical Closure | A–F đủ evidence + G independent handoff/cleanup, no unresolved P0/P1 ảnh hưởng required G1 gate; P2 có named owner và accepted limitation; PO disposition rõ | G1 PARTIAL — NOT CLOSED |
| Production Readiness | Separate deployment/ops/privacy/rotation/backup/monitoring/capacity qualification, production authorization | NOT VERIFIED; không nằm trong approval G1 development mặc định |
| Human/Product Validation | Authorized human evidence về usefulness/effectiveness/capacity/WTP nếu tiêu chí yêu cầu | HUMAN VALIDATION PENDING; không chặn development technical scope |

G1 system closure không tự đóng R8/R9, không biến scoped model campaign thành full evaluation, không authorize production/G2. Performance gate F giữ mở nếu PO chưa chốt cách thay historical comparison bị thiếu; không tự hạ gate để pass. Security risk acceptance được ghi như exception có owner, không gọi remediation hoặc Security PASS khi exposed credentials vẫn usable.

## I. G2/G3 Handoff — dependency mapping only

| Consumer | Kế thừa sau G1 | Không làm trong G1 |
|---|---|---|
| G2 Microservices Foundation | Current owner/auth contracts, error envelopes, correlation/receipt chain, bounded recovery/deployment matrix, measured G1 workload, security dispositions | Full owners-wide OTel/deadline/retry/breaker/drain standardization |
| G3 Agent 1 Kafka Background Jobs | AI task/checkpoint/journal authority, project pinning/quota, Learning owner permits/receipts, `AiAgentJobOutbox`, recovery worker/hash/dedupe/recoveryRevision, shared Kafka retry/DLQ conventions | Full inference transport/job granularity/worker pool/backpressure/rebalance qualification; không thêm outbox/engine song song |
| G4 và sau | Provider/owner boundaries đã ổn định; G2/G3 evidence khi separately authorized | Agent research/tools mới, multi-agent delegation/tree/memory |

ADR-003 update 06/11 chốt initial + hai durable retries, mỗi retry 30s cho internal consumer processing; không tự áp lịch này cho provider uncertainty/webhook. G3 phải kiểm current shared contracts/config khi nhận bàn giao, không suy consumer source = real broker recovery PASS. Accepted ADR-002 domain reads/event ownership và ADR-018 source-rights/CAS invariants tiếp tục bảo vệ domains; không kéo mọi CRUD qua Kafka.

## J. PO Decision Register và điểm bắt đầu

| Decision | Đề xuất / điều kiện thật sự cần PO | Ảnh hưởng nếu chưa có |
|---|---|---|
| D1 scope/plan authority | Approve remaining G1 consolidation WP0–5 và proposal này làm sole prospective execution plan; giữ old ledger/history | Không execution; không sửa authority docs trong lượt planning |
| D2 security disposition | S1/S2 rotations đã OWNER DEFERRED: PO giữ deferral hay thay đổi để đóng security gate; owner Upstash/Gateway/Auth thực hiện quyền admin tương ứng. S3 approve staged revocation/replacement riêng qua service credential owner; không coi owner identity hoặc key reuse đã verified | Security closure pending; safe technical work theo entry table tiếp tục. Không tự rotate hoặc yêu cầu lại approval đã có cho normal development |
| D3 provider acceptance budget | **PROPOSED:** một fresh READ→Compare conversation, tối đa 6 GENERATE + 8 COUNT_TOKENS physical calls, current approved Flash-Lite profile, free-tier only/zero paid spend; native Select–CLONE không generation. PO approve/chỉnh ceiling cho đợt mới trước live run; stop first UNKNOWN/failure, không tự dùng hết phần dư | Chỉ live substep pending; quota counters không reset, historical envelope không được kế thừa. Nếu current pricing/free eligibility không xác minh được từ config/provider owner, không dispatch |
| D4 performance evidence | Nếu không có original baseline, PO approve **amendment** thay comparison gate bằng current pre-change baseline + cùng fixture mix: capabilities GET, owner context/detail read, native preview, mỗi route 5 warmups + 30 sequential requests baseline/candidate; thêm two-PID admission fixture riêng, không load real provider. Đây là proposed workload, không latency SLO. PO chốt acceptable comparison criterion trước đo; không claim old-separation improvement | Gate F pending khi amendment/criterion chưa duyệt; không implicit waiver. Mọi failure/timeout tính failure; material regression chưa giải thích không PASS |
| D5 environment boundary | Normal start/stop/restart existing dev services đã được AGENTS.md authorize khi implementation được duyệt; không xin lại từng command. Chỉ hỏi owner nếu cần outage ảnh hưởng shared external resource/users ngoài task, machine-wide change hoặc không isolate được fault | Dùng test-worker/native app scopes E.1; unsafe case pending, không tự tạo stack/proxy hoặc phá shared Redis/DB |
| D6 residual disposition | Nhận accepted limitations đã ghi, owner các P2; quyết định Agent Core v1 administrative closure nếu muốn, riêng với G1 | Không reopen A0–A7; agent không tự suy closure từ recommendation |

Không hỏi lại hai Gemini Projects/no Learner quota/Neon/Redis/Kafka/independent AI owner: đó là quyết định đã chốt. Không yêu cầu credentials mới trước khi kiểm private config tại execution phase. Không yêu cầu human study hoặc production authorization cho bounded development acceptance.

**Điểm bắt đầu sau authorization:** WP0 tại checkout hiện tại: đọc policy, capture source delta, xác nhận owner target/test setup và scope/budget decisions; sau đó WP1 disposition, WP2 owner/UI recovery, WP3 provider continuity, WP4 deployment/workload, WP5 independent review theo dependency table. Nếu owner security action pending, chỉ tiến phần độc lập an toàn; không vượt trust-boundary gate.

### Readiness verdict và review disposition

**READY FOR IMPLEMENTATION — PENDING PO APPROVAL** mô tả độ hoàn chỉnh của plan: topology, files, scoped test mechanism, sequence, entry/exit, required assertions và rollback đã được chọn; Coding Agent không cần tạo một implementation plan mới. Không có known confirmed defect đòi rewrite Agent Core. D1 là entry approval; D2 là security-owner action, D3 chỉ cho live calls, D4 chỉ cho gate F; các input đó là explicit acceptance/authorization dependencies, không phải khả năng đã verified. Không thể tuyên bố mọi WP runnable ngay khi D2–D4 còn pending.

Read-only independent review đã chỉ ra và được xử lý trong revision này: security dependency quá rộng, extra authority-doc approval gate, inherited A–G coverage thiếu, process fault mechanism chưa cụ thể, one-process/two-process conflation, missing effective key/intent-key inventory và bounded Kafka exception. Tất cả changes chỉ ở plan này. Document/path/whitespace checks không chứng minh runtime G1 PASS; không chạy bất kỳ test command tương lai nào ở trên trong lượt planning.

**Final independent review — 10/11/2026:** reviewer đọc lại revision và kết luận **READY FOR IMPLEMENTATION — PENDING PO APPROVAL**, không còn material plan blocker. D1 scope approval, D2 security-owner actions, D3 live budget và D4 replacement performance comparison vẫn là inputs cho đúng bước phụ thuộc; không phải authorization đã được cấp. Không có test/runtime/database/provider action trong review. Hai proposed test-worker paths là deliverables tương lai có chủ ý, không phải source hiện có.

**Kết luận bàn giao:** G1 hiện PARTIAL; recommended scope là security remediation + targeted system verification/minimal confirmed repair. Exit đòi A–G đúng evidence và verdict tách biệt, PO còn D1–D6; chưa WP nào được thực thi bởi tài liệu này.
