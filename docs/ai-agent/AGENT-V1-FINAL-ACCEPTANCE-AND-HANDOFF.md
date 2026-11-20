# Agent Core v1 — Final Acceptance & Handoff

## Latest handoff — Unified AI Workspace & Development Always-Ready (`SAFE_OFF` Verified) · 20/11/2026

**`IMPLEMENTATION COMPLETE — LIVE/OWNER VALIDATION PENDING`.** Hoàn tất triển khai toàn bộ [Unified AI Workspace Redesign Plan](AGENT-1-V1-UNIFIED-AI-WORKSPACE-REDESIGN-PLAN.md) (`W1–W3`), Independent Code & Security Review (`research` subagent `631cf259`, 9 `[P1]–[P3]` findings đã vá và re-verify PASS), và **Gate 2 `SAFE_OFF` Real-Stack Browser Verification** trên `pnpm dev:agent`.

- **W1 — Durable `/create-roadmap` Handoff:** Mở fresh `GOAL_TO_SKILLS` handoff trong `CompanionService.prepareRoadmapAction()` (`PREPARED → admit → BOUND`), kiểm idempotency `requestHash` trước `conversation.revision`, hỗ trợ `selectedSkillRoadmapIds` & `backupConsent`, lookup-only `{ recovery: true, requestId }` qua `PREPARED`/`BOUND`, parity `assertAdmissionInTransaction()`, `.strict()` capability schemas + live readiness probe, giao `allowApply` tại `LearningOperatorFacadeController`.
- **W2 — Unified AI Chat Workspace:** Loại bỏ hoàn toàn 2 tab Companion/Operator trên `/my-roadmaps/operator`; thay bằng 1 `AgentWorkspace` (`AppShell constrainedViewport`), 1 sidebar 3 nhóm (**Hội thoại**, **Lộ trình đang làm**, **Bản nháp đang giữ**), 1 timeline tích hợp inline `RoadmapWorkflowCard` + `RoadmapProposalEditor` (`PersonalRoadmapGraph`, `44×44px` controls, zero raw Skill/placement IDs fallback), 1 bottom composer + `/` command menu + single-sheet combined consent + Owned Roadmap Edit modal. Xóa `agent-workspace-navigation.tsx`, `learning-companion-panel.tsx`, `learning-operator-panel.tsx`.
- **W3 — Development Always-Ready & Zero-Migration Recovery:** Lệnh `pnpm dev:agent` khởi động sạch subset `auth`, `catalog`, `learning` (`NODE_ENV=development`), `ai` (`AI_PROCESS_ROLE=combined`), `web-client` độc lập khỏi Payment/Notification/Media; tách `SAFE_OFF` / `INFERENCE_READY` / `CREATE_AUTHORIZED`; khôi phục `QualificationCallBudget` từ `AiProviderAttempt` (`RESERVED`/`DISPATCHING` cũ -> `UNKNOWN` không refund) & đếm `AgentOwnerCommand` dưới `Serializable` + `pg_advisory_xact_lock`.
- **Verification Snapshot (chỉ báo cáo lần chạy mới nhất sau bản sửa cuối):**
  - `web-client`: Unit/component/route suite **13/13 files, 100/100 tests PASS**, `tsc --noEmit --incremental false` exit **0**, `next build` (`with-web-environment.mjs`) **exit 0 (111/111 routes compiled)** sau toàn bộ vá review cuối.
  - `@lms/ai-service`: Companion/Operator/Capabilities/Dev-Session suites PASS + `tsc --noEmit --incremental false` exit **0** + `pnpm --filter @lms/ai-service run build` exit **0**.
  - `@lms/learning-service`: `test/agent-owner/` + `test/agent-facade/` **7 passed / 1 skipped DB suite (75/75 active PASS)** + `tsc` & `build` exit **0**.
  - Tooling & Playwright `SAFE_OFF` Real-Stack (`pnpm dev:agent`): `tests/tooling/development-startup-safety.test.ts` **16/16 PASS**; Playwright MCP `1440×900` & `390×844` (`0` console error/warning, 0 tràn ngang); `tests/e2e/roadmap/agent-unified-workspace.spec.ts` **2/2 PASS** (`1440×900`, `768×1024`, `390×844`, `320px` + authenticated `/` command menu & CAS draft reload).
- **Trạng thái chưa nghiệm thu (Pending PO):** D4 LIVE Gemini (`INFERENCE_READY`) & Native Owner CREATE (`CREATE_AUTHORIZED`) chưa kích hoạt/chạy do giữ nguyên boundary không tự cấp runtime LIVE/Apply grant. Xem hướng dẫn kiểm thử 8 kịch bản mới tại [Manual Acceptance](AGENT-1-V1-MANUAL-TEST-AND-ACCEPTANCE.md#latest-unified-workspace-redesign--po-manual-test-handoff--20112026).

## Historical handoff — §20.12 Final review và Development cho PO · 20/11/2026

**`CORE IMPLEMENTATION COMPLETE — PENDING PO MANUAL VALIDATION`.** Final review tìm một narrow draft defect đã sửa; **không còn confirmed core blocker** qua independent re-review `/root/po_final_review` (default inherited). [§20.12](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#2012-final-review-và-po-manual-runtime-handoff--2026-11-20) ghi actual startup health, safe restart và evidence. §20.11 và mọi historical evidence bên dưới giữ nguyên.

- **Core:** Companion Q&A/multi-turn/grounding/citations/context removal/revocation/history isolation; Operator clarification/canonical Skills/draft/preview/manual và conversational refinement/recovery/trusted CREATE boundary; Gemini primary→OpenRouter one-way independent workflow/consent/export/lineage/CAS/accounting/UNKNOWN/no replay; actor-scoped BFF/persistence/draft/deep-link/session contracts giữ nguyên.
- **Code/verification:** `learning-companion-panel.tsx` thêm một `workspaceDraft.markEdited()` tại quick-prompt click để saved draft A/empty deep link B không làm mất text vừa chọn. Existing navigation regression execute handler: **RED1→GREEN49/49** across3 affected Web files, Web typecheck/build exit0. Test có source-shape coupling, không browser proof. Reused §20.10 AI245/245/typecheck/build và §20.9 baseline; fresh5/5 recorded Manager/runner/E2E hashes unchanged. Không rerun campaigns/phần source không đổi. Read-only guard verified cả7 owner targets và active loaders đúng owner endpoint/database/schema; không migrate/seed/reset.
- **Runtime:** **giữ RUNNING** Web `http://localhost:3000` (home/login/Agent200), Auth3001/Catalog3002/Learning3006/AI3007 (`/readyz`200), tất cả loopback; Compose Kong/Kafka/catalog-postgres healthy, Kong catalog200/61 roadmaps, protected no-auth/spoof401 và BFF401. AI capabilities dispatchfalse; process overrides fallback/qualified OFF, Apply OFF, api-only/no dispatcher/worker/no grants. Không thay `.env`; restart phải giữ explicit overrides theo §20.12. Production SAFE-OFF.
- **Startup limitation:** full daily orchestrator đã dừng do Payment `PAYMENT_START_FAILED`; có SePay config warning nhưng chưa xác định root cause startup từ log. Notification báo thiếu cột `outbox_events.payload_pruned_at`; Media bị stop theo manager. Final runtime dùng existing package start scripts cho required Agent services, không repair billing/schema ngoài scope; **không claim toàn bộ NexEdu stack healthy**. Checkout/email/media không thuộc manual Agent PASS ở đây.
- **PO cases:** [8 manual cases](AGENT-1-V1-MANUAL-TEST-AND-ACCEPTANCE.md#latest-2012--po-manual-test-handoff--20112026), P01–P05 cần fresh finite Gemini LIVE grant + binding; P06–P08 đọc/draft/isolation/error Safe-Off được ngay. Không gửi inference trước grant; không bật Apply để test.
- **Limitations/decisions:** last-known OpenRouter UNKNOWN/account HOLD giữ nguyên, không account-health PASS; T2.2/T3.3/current successful fallback còn thiếu LIVE evidence. Whole-Skill v1/latency/polish giữ limitations; stale/unresolved catalog Skill ID label là non-blocking deferred edge. PO tự đánh giá trải nghiệm và quyết định acceptance. Không claim LIVE fallback PASS, Production READY, READY FOR PO ACCEPTANCE hoặc PO ACCEPTED. Không commit/push/deploy/credential rotation/ledger mutation.

## Latest handoff — §20.11 Core finalization · 20/11/2026

**`CORE IMPLEMENTATION COMPLETE — PENDING PO MANUAL VALIDATION`.** Source review và independent final code review (`/root/core_final_review`, default inherited configuration) không phát hiện confirmed core blocker. Theo task mới của PO, bàn giao implementation để PO trực tiếp manual validation; không mở lại D1/D2 hoặc phát triển thêm vì thiếu LIVE evidence. [§20.11](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#2011-core-finalization--gemini-primary--openrouter-fallback--2026-11-20) và [PO checklist](AGENT-1-V1-MANUAL-TEST-AND-ACCEPTANCE.md#latest-2011--core-finalization-và-po-manual-validation--20112026) là scope mới nhất; lịch sử §20.10 và overall LIVE/product acceptance **PARTIAL/BLOCKED** giữ nguyên.

- **Core source/contract:** Companion Q&A/context/grounding/revocation/history isolation; Operator clarification/canonical Skills/preview/refinement/recovery/Owner CREATE boundary; Gemini→OpenRouter one-way fallback, consent/export/CAS/lineage/UNKNOWN/HOLD/reservations/no replay; actor-scoped persistence/draft CAS/deep-link preservation đều đã triển khai và chưa thấy blocker mới. Security invariants này không thay Production S1–S3.
- **Code/tests:** không thêm production/test/config/schema changes trong lượt finalization. Giữ fix §20.10 về explicit Gemini UNKNOWN; reused **245/245** affected AI tests, AI build/typecheck exit0 và prior Operator/Web/Learning/Node24 evidence. Fresh hash verification **5/5 unchanged**; không chạy lại passed suites/campaigns.
- **External:** OpenRouter429 và last-known account HOLD/UNKNOWN chưa đối soát; giữ nguyên requests/reservations, không zero-usage assumption/reset/rotation/replay. **Verification gaps:** ordinal/GENERAL isolation và successful current fallback LIVE do PO đánh giá; không core-feature expansion. **Defer:** performance/polish/qualification summary; Production/human acceptance riêng.
- **PO:** kiểm Q&A/follow-up/citation context switches, Operator clarification/refinement/preview, draft/reload/account isolation và safe UNKNOWN UX. Apply vẫn OFF (AI/Learning local flags đã kiểm=`false`); CREATE execution cần quyền Owner riêng. Không start runtime/DB/provider, không production/commit/push/deploy trong lượt này.

Fresh source/runtime hashes **5/5 unchanged**, `git diff --check` exit0; không repeat passed tests/build, không source fix mới. Không tự ký LIVE E2E PASS, account healthy, READY FOR PO ACCEPTANCE hoặc PO ACCEPTED. Kết quả independent review và core-status cuối tại §20.11.

## Historical handoff — §20.10 D1/D2 LIVE stopped · 20/11/2026

**`PARTIAL/BLOCKED` — chưa `READY FOR PO ACCEPTANCE — ISOLATED DEVELOPMENT`, chưa PO ACCEPTED/CLOSED.** D1/D2 đã được PO authorize và đã chạy trong hai envelopes riêng, Companion-only, Apply OFF; không tái sử dụng stopped `47c35632-...` hoặc allowance dư sau hai lượt này. Full raw evidence và final TL/TC matrix tại [Implementation §20.10](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#2010-execution-checkpoint--po-approved-d1d2-final-live-verification--2026-11-20), [Manual Acceptance](AGENT-1-V1-MANUAL-TEST-AND-ACCEPTANCE.md#latest-2010--d1d2-đã-chạy--20112026--partialblocked), [run artifacts](../../.tmp/agent1-rs/final-d1-d2/).

| Envelope | Final result / accounting |
|---|---|
| **D1 `ca755463-...` — PARTIAL/STOP** | 1/4 turns, **2/8 calls**, Gemini generation `1,202/455` tokens, **3 µUSD settled**, zero UNKNOWN. Actual SQL answer có hai phần rõ ràng, passages/citations hỗ trợ và persisted UI readback đúng. Test assertion xử lý literal Markdown newline sai nên shutdown sau turn đầu; sửa assertion và read-only retest PASS không cấp lại allowance. **T2.2 ordinal follow-up /T3.3 GENERAL isolation NOT RUN.** |
| **D2 `e5d23055-...` — STOP** | 1 turn, **3/4 accounted slots** (real Gemini COUNT, controlled Gemini GENERATE fault/zero GENERATE HTTP, real OpenRouter GENERATE). Source Gemini request UNKNOWN/cooldown/reservation/lineage đúng; valid backup consent + GENERAL export, eligible free/ZDR account trước dispatch. **OpenRouter thật trả HTTP429, secondary UNKNOWN/account HOLD, no answer**. Generation usage/cost chưa xác định; **3,862/6,000 tokens +4 µUSD reserved**, observed OpenRouter cost `null`; không claim0 cost settlement. |

Sửa root cause nhỏ trước D2: HTTP4xx không override explicit dispatch certainty UNKNOWN ở COUNT/GENERATE. Regression **RED2 → GREEN245/245**, AI build/typecheck exit0. Known429/SENT không đổi; original requests/attempts và reservations giữ nguyên, không retry/replay/reset. D2 failed-stage `CASE_SUMMARY` báo0 calls/IDs rỗng không được dùng làm accounting; DB exact joins và `BUDGET_SNAPSHOT` đều chứng minh3. Fault không chứng minh Google thực sự trả429.

Provider-OFF authenticated browser readback **1/1 PASS**, zero inference submissions/pageErrors, D1 actual headings/citation link/no raw UUID/reload và D2 UNKNOWN/no-result/reload. `23` historical UNKNOWN IDs/status nguyên vẹn, tổng hiện tại `25`; historical draft `8ebec289-...` revision8 không đổi. Current run turns đã nhả lease/worker slot; Apply không bật, không Owner effect. Own artifacts credential scan `50` files/0 matches. AI/Learning run processes dừng; không commit/push/deploy/rotation hoặc cleanup uncertainty.

**TC-1/TC-2 source/offline PASS, TC-3 PARTIAL/BLOCKED.** TL-001/003/004/005/008 fixed theo phạm vi đã xác minh; TL-002 source fixed + live switch verified, completion blocked; TL-006 accepted historical untouched; TL-007 partial; TL-009 deferred; TL-010 accepted limitation; TL-011 partial fixed. Independent review cuối theo §20.10; T1/T4/T5/CREATE/Node24 và baseline Safe-Off reuse, không chạy lại để tạo PASS mới. Production/S1–S3/human validation không đổi.

**Minimum next action:** PO cấp finite grant mới cho remaining D1 ordinal/context-isolation cases; D2 cần authorized reconciliation original account/UNKNOWN và chứng minh account hết HOLD trước finite fallback grant mới. Không chuyển key/provider/window để né HOLD, không replay source hoặc dùng lại allowance đã STOP. Chưa đề nghị READY hoặc PO closure.

## Historical handoff — §20.9 Non-LIVE Closure, Preflight & Safe-Off E2E · 19/11/2026

> Snapshot **trước** PO grant D1/D2. Các câu “chờ PO phê duyệt” trong §20.9 chỉ giữ lịch sử; D1/D2 đã chạy và STOP theo latest §20.10 ở trên.

**`PARTIAL/BLOCKED` — sẵn sàng cho bước LIVE có mục tiêu cuối (`D1` / `D2`); chưa PO acceptance/CLOSED.** Giữ nguyên `§19.9`, `§20.7`, `§20.8`, `23` historical `UNKNOWN`s và WP-6C CREATE receipt `454a394e-...` (`personal_roadmaps` `38436ed5-...`). `NEXEDU_OPERATOR_ALLOW_APPLY=false` trên cả `ai-service` và `learning-service`.

- **Blockers trước LIVE đã xử lý xong:**
  - **Credential hygiene:** `0` password matches trong `.tmp/agent1-rs/section20-targeted-live/` & `.tmp/agent1-browser-live/`; đường auth `@playwright/test` đọc `E2E_PASSWORD` trong Node memory với `trace/screenshot/video: 'off'` và xóa DOM password `afterEach`.
  - **Node.js `v24.11.1` (`TL-008`):** `corpus.test.ts` (`31/31`) + `stage-protocol.test.ts` (`12/12`) = **`43/43` PASS** (`3/3` Windows process/IPC tests pass).
  - **Companion-only Lane Enforcement (`§20.7` preflight gap) & Gemini `429` Fault Injection:** `browser-live-session.ts` hỗ trợ `scope: 'COMPANION_ONLY'`, `AiCapabilityService` chặn `operator-decision` -> `FORBIDDEN`, controllers/services truyền explicit `'COMPANION'`/`'OPERATOR'` lane; `withQualificationGeminiFault` hỗ trợ `GEMINI_429_SENT_UNKNOWN` (`0` upstream fetches sau `beforeFetch()`).
  - **Guarded Preflight & Read-Only DB/Ingress Audit:** `--connect` DB guards exit `0`; loopback `3006/3007` = `true`, negative ingress (`kongUnauth=401`, `kongSpoof=401`, `kongInternal=404`, `directLearnNoAuth=401`, `directAiNoSecret=403`, `bffUnauth=401`); Docker healthy; Gemini active/freeTier & DB OpenRouter anomalies = `0` (NOT in HOLD).
  - **Safe-Off Real-Stack Playwright + `TL-003` Edge-Case Fix:** Đã vá `hasSavedDraft` trong `use-agent-workspace-draft.ts` (`TL-003` generic draft không gắn ID); Safe-Off Playwright **`5/5` PASS (`1.3m`, `PW_EXIT: 0`)** cho mixed context, `TL-004` ẩn raw UUID & nhãn `Chưa xác định được kết quả` (`1280x800` & `375x812`, `Tab` focus), Companion safe-off, actor isolation và `TL-003` deep-link autosave preservation.
- **Fresh Offline Verification & Independent Review sau lần sửa cuối:**
  - `@lms/ai-service` (Node `v24.11.1`, full non-DB/non-runtime): **`60 passed | 2 skipped (62)` files (`1019 passed | 8 skipped (1027)` tests**, `0` failures), `tsc --noEmit --incremental false` exit `0`, `pnpm run build` exit `0`.
  - `web-client`: `tsc --noEmit --incremental false` exit `0`, Agent suite **`13/13` files, `103/103` passed**.
  - `@lms/types`: Agent-1 suite **`6/6` files, `60/60` passed** (`tsc --noEmit` exit `0`; unrelated pre-existing `1` failure tại `test/return-intent.test.ts`).
  - `@lms/learning-service`: `tsc --noEmit` exit `0`, `test/learning-operator/` **`13 passed | 6 skipped (19)` files (`223 passed | 61 skipped (284)` tests)**.
  - `agent1-closure-evidence.mjs --self-check` exit `0`; `git diff --check` exit `0`; `test-results/` đã dọn sạch và `0` listeners trên `3000..3007`.
  - **Follow-up Independent Review (`research` subagent `7e4bc657`, read-only):** **`No findings.`** (`0` `[P0]`–`[P3]`), xác nhận đóng `[P3]` R05 Path-1 test (`operator-task.helpers.test.ts:325-426`).
- **Remaining LIVE Gate chờ PO phê duyệt (`D1` / `D2`, tại [§20.9](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#209-execution-checkpoint--non-live-closure-preflight-safe-off-browser-ux--final-review--2026-11-19)):** không tái sử dụng STOP envelope `47c35632-...`; chỉ còn `Envelope D1` (`NEXEDU_AGENT_BROWSER_LIVE_JSON`, `scope: 'COMPANION_ONLY'`, `T2.2` ordinal + `T3.3` `GENERAL`/no-Python-leak) và `Envelope D2` (`NEXEDU_AI_QUALIFICATION_MANIFEST_JSON`, controlled `GEMINI_429_SENT_UNKNOWN -> OpenRouter`).

### Historical handoff — §20.8 V1 Final Targeted Fixes · 19/11/2026

**`PARTIAL/BLOCKED` — chưa đủ điều kiện `READY FOR PO ACCEPTANCE — ISOLATED DEVELOPMENT` (chưa PO acceptance/CLOSED).** PO chọn **Phương án A (Gemini Primary + OpenRouter Fallback)**. Toàn bộ source fixes còn mở từ [Tech Lead Final Review](AGENT-1-V1-TECH-LEAD-FINAL-REVIEW.md) (`TL-001`–`TL-005`, `TL-008` contract drift, `TL-011` nhãn `UNKNOWN`) đã triển khai, verified offline qua unit/component regressions + typecheck + build + independent review (`research` subagent). **Không suy diễn LIVE/browser PASS từ offline tests**; TC-3 chưa được tiếp tục LIVE.

| Finding | Trạng thái | Tóm tắt xử lý & Bằng chứng |
|---|---|---|
| **TL-001 (`[P1]`)** | **FIXED (Codex TC-1 + HTTP 404 patch)** | Bảo toàn `UNKNOWN`, reservations & uncertainty cho `200 MISSING_USAGE`, `200 UNKNOWN` mid-stream timeout/abort, `408`/`499`/`5xx`; bổ sung OpenRouter HTTP `404` -> `'UNAVAILABLE'` (`ai-capability.service.ts:271-272`). |
| **TL-002 (`[P1]`)** | **FIXED (newly fixed)** | `recordUnknown()` (`ai-capability.service.ts:1800-1804`) giữ `CATEGORY_429\|COOLDOWN_UNTIL_<ms>`; Companion & Operator (`operator-task.service.ts:933-937`) claim backup OpenRouter (`PROVIDER_QUOTA`) trên Gemini `429` không replay request gốc. |
| **TL-003 (`[P2]`)** | **FIXED (newly fixed)** | `isDeepLinkWorkspaceDraftDetached()` (`use-agent-workspace-draft.ts`) chặn autosave 500ms & mode-switch ghi đè draft DB `A` khi mở deep link `?task=B`/`?conversation=B` trước lúc chỉnh sửa; giữ server CAS & active editing. |
| **TL-004 (`[P2]`)** | **FIXED (newly fixed)** | `formatCompanionDisplayText()` (`companion-markdown.tsx`) & `formatOperatorSourceRefs()` (`learning-operator-state.ts`) ẩn raw `[uuid]` trong prose, raw `roadmap.id`/`source.id`/`claim.sourceRefs`/`skillId` trên UI; giữ nguyên code blocks & canonical `citationRefs`. |
| **TL-005 (`[P2]`)** | **FIXED (newly fixed)** | `OperatorTaskService.recover()` (`operator-task.service.ts:1458, 1627`) loại trừ `retainedInferenceSources(task)`, vẫn chặn các attempt `PENDING`/`UNKNOWN` chưa giải quyết khác (đã verify cả Path-1 R05 và Path-2 PARTIAL). |
| **TL-006 / 007 / 009 / 010 / 011** | **Triaged** | `TL-006`: giữ nguyên sự thật lịch sử `3f0819cd-...`; `TL-007`: collector TC-2 đã PASS (`--self-check` exit `0`), phần LIVE chờ TC-3; `TL-009`: DEFER optimization; `TL-010`: giữ HTTP `202` idempotent; `TL-011`: đã thêm `operatorStatusLabels.UNKNOWN`. |
| **TL-008 (`[P2]`)** | **CONTRACT DRIFT FIXED (29/31)** | `wp-r4-study.ts:185` truyền `operatorNoMatchResponse(caseSpec.goal, '')` khôi phục 3/3 tests WP-R4 `4B`; 2 failures còn lại (`corpus.test.ts:383, 488`) là lỗi Windows/Node `v20.20.2` child-process IPC/ESM `.ts` (tách riêng, repo yêu cầu `node: ^24.0.0`). |

**Fresh offline verification sau lần sửa cuối (2026-11-19):**
- `@lms/ai-service`: affected suite (`6` files) **328/328 passed** (`0` skipped), `tsc --noEmit --incremental false` exit `0`, `pnpm run build` exit `0`; `corpus.test.ts` **29/31 passed** (`2` Windows/Node-v20 IPC); full non-DB/non-runtime/non-corpus (`61` files, trước chỉnh test R05 Path-1 cuối): `58` passed / `2` skipped / `1` failed (`stage-protocol.test.ts:125` cùng nguyên nhân Windows/Node-v20 child-process `.ts`).
- `web-client`: `tsc --noEmit --incremental false` exit `0`; Agent suite (`13` files) **103/103 passed** (`0` skipped).
- `@lms/types`: `tsc --noEmit` exit `0`, `5/5` files **57/57 passed**; `@lms/learning-service`: `tsc --noEmit` exit `0`, `6/6` offline Agent files **125/125 passed**; `agent1-closure-evidence.mjs --self-check` exit `0`; `git diff --check` exit `0`.
- **Independent review (`research` subagent):** 0 `[P0]`–`[P2]`; 1 `[P3]` về fixture test R05 Path-1 đã sửa và verify PASS (`operator-task.helpers.test.ts` `100/100`).
- **TC-3 Blocker còn lại để đạt `READY FOR PO ACCEPTANCE — ISOLATED DEVELOPMENT`:** (1) xác minh đường authenticated browser testing đọc credentials từ ENV trong process memory không echo secret ra tool trace/logs; (2) xin **finite PO LIVE envelope mới** (không dùng lại STOP envelope `47c35632-c68e-4657-8042-75bd1a89d1f8`) + preflight lane allowlist đạt để kiểm chứng có mục tiêu Gemini `429` → OpenRouter fallback, `T2.2` ordinal, `T3.3` `GENERAL`/no-Python-leak và live browser UI cho `TL-003`/`TL-004`. Owner Apply giữ OFF.

### Historical handoff — §20.7 Targeted Closure · 19/11/2026

**PARTIAL — chưa READY FOR PO ACCEPTANCE.** TC-1 accounting fix và TC-2 offline tooling PASS trong boundary source/regression; TC-3 real functional acceptance dừng trước các turns mới. Kết quả WP1–WP6/§19.9 bên dưới là historical evidence, không bị viết lại và không đóng gaps TL-002 của review sau đó.

| Work / finding | Kết quả sau implementation và review |
|---|---|
| TC-1 / TL-001 | **FIXED, source/unit verified**: sent no-usage giữ UNKNOWN/null tokens/reservation/call count; known usage settle, NOT_SENT release. Known reported USD còn hiện đúng trong projection khi token usage UNKNOWN. Same-request no replay và carried snapshot deadline/cap được assert. OpenRouter account có thể HOLD khi usage bất định; không đổi key để né. |
| TC-2 / TL-003 | **FIXED, offline verified**: một Node collector, V1/V2/V3 IDs, nonempty phase/certainty validation, exact-ID filtering, missing timing/tokens=null, honest phase labels. Không runtime optimization/monitoring/DB schema mới. Historical n9 median/P95 giữ nguyên, không load/SLO claim. |
| TC-3 / TL-002 | **PARTIAL / STOP**, không fresh provider PASS. T1/T4/T5/CREATE reuse theo compatibility tại §20.3; T2 ordinal và full current T3 GENERAL/no-stale-source proof vẫn thiếu. |
| TL-004 | Guest desktop/mobile mode switch/basic focus/login gate observed; authenticated draft/reload/session recovery chưa fresh verified, historical evidence giữ phạm vi cũ. Không UI patch suy đoán. |
| TL-005 | Startup loopback/Apply=false và real DB/remote Redis readiness được run ghi nhận; chưa hoàn tất negative ingress/authenticated full path. Affected owner processes đã dừng. Production/effective ingress/S1–S3 tiếp tục gate riêng; không Security PASS. |

**Fresh checks:** 566 tests /19 files (137 Manager/budget/adapter/fallback,217 grounding/requirements/tools,94 jobs/continuity,64 Web,54 Learning isolated guard/readback/policy), no skipped; AI `tsc --noEmit --incremental false` + build exit0; Web tsc exit0; collector self-check/syntax/CLI and `git diff --check` exit0. Commands và TDD failures/fixes nằm tại [§20.7](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#207-execution-checkpoint--resumed-implement--2026-11-19). Không gọi unit/stub results là DB/provider integration. Independent reviewer đã đọc final source paths; findings USD projection/journal malformed đã được regression RED→GREEN, stale planning banner cũng đã sửa. Không commit/push/deploy.

**LIVE stop/containment:** PO-approved manifest `47c35632-c68e-4657-8042-75bd1a89d1f8`, project1070931697961/Gemini3.5 Flash-Lite; startup binding **09:19:40.904Z** (45min window bắt đầu09:18:57.115Z). Browser login preparation echo fixture password vào internal tool trace; không nhắc lại giá trị. Trang đã đóng trước login submit, không conversation/turn POST do runner, không Owner effect; zero provider dispatch initiated. AI/Learning PIDs20416/15628 và Web process root khởi chạy đã dừng; no3000/3006/3007 listeners sau cleanup. Không sửa persistent env/credentials, không delete bind/journals/audit logs; owned run artifacts được kiểm riêng, không có credential match theo agent. Audit không thấy NexEdu Gemini/OpenRouter request nào; không suy rằng internal tool trace đã được xóa hoặc không còn rủi ro credential. Initial status “unbound” được root phát hiện sai qua binding file và yêu cầu correction; authoritative bind được giữ nguyên. Counters durable/audit và kết luận evidence cuối theo checkpoint.

**Durable audit verified:** root rerun `node .tmp/agent1-rs/section20-targeted-live/count-actor-window.mjs`, exit0 với target guard/READ ONLY: **0 requests/0 attempts** cho exact bound actor/Companion trong09:19:40.904Z–09:22:25.521Z; attempts tính cả parent request cũ. [Status đã correction](../../.tmp/agent1-rs/section20-targeted-live/status.json) là BOUND_THEN_STOPPED; 0/4 planned turns started/admitted. Không có new provider output/latency sample hoặc claim full historical DB fingerprint equality.

**Models verified:** local rollout `session_meta.agent_path` + `turn_context.model/effort` xác nhận `/root/tc1`, `/root/tc2`, `/root/final_review` là **gpt-6-luna / xhigh**; không chỉ dựa requested model/catalog.

**Final independent evidence review:** PARTIAL/STOP phù hợp records, không false acceptance claim. Remaining preflight gap: bound browser manifest có `operator` route object bên cạnh Companion; schema yêu cầu field này nhưng artifact không tự chứng minh Operator bị deny. Không có PO grant/runner Operator call. Lượt sau phải reconcile explicit lane enforcement bằng existing allowlist/negative checks trước dispatch; không sửa binding đã STOP hoặc gọi field đó là security proof. Code-review findings đã được regression xử lý; review này chỉ xét evidence/acceptance, không rerun provider.

**PO next decision:** chưa đóng v1. Tiếp tục chỉ khi đã kiểm đường auth không echo credentials và có **fresh finite approval/bind** cho remaining Companion cases; allowance đã STOP không tái sử dụng dù0 dispatch. Credential hygiene của fixture, nếu PO muốn xử lý, là quyết định riêng; không tự rotate trong task này. No new native CREATE cần thiết theo diff hiện tại; Apply giữ OFF. Historical UNKNOWN, receipts, failed samples và report Tech Lead giữ provenance; không reconcile/reset để làm sạch handoff.

## Agent 1 v1 Final Closure Report

### §19 Closure — Bounded Stable MVP in Development · 2026-11-19

**BOUNDED STABLE MVP PASSED IN ISOLATED DEVELOPMENT.** Toàn bộ gói **WP-1 → WP-6** đã hoàn tất theo [§19.9 Closure Ledger](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#199-execution-closure-ledger--wp-1--wp-6-2026-11-19) và [Manual Acceptance §19](AGENT-1-V1-MANUAL-TEST-AND-ACCEPTANCE.md#phiên-kiểm-tra-19-post-fix-bounded-stable-mvp--development--19112026), giữ nguyên không sửa mọi mẫu lịch sử §18 (`8ebec289-fd3a-8cc3-b8ad-800388a0194b` ở `WAITING_CONFIRMATION` rev 8 và historical `UNKNOWN`s).

| Hạng mục nghiệm thu | Kết quả | Bằng chứng đo trực tiếp |
|---|---|---|
| **A. Development Engineering Verified** | **PASS** | `@lms/types build` (`exit 0`, `57/57` Agent-1 type tests); `ai-service` `tsc` + `build` (`exit 0`, `17` files / `631` tests); `learning-service` `tsc` + `build` (`exit 0`, `7` files / `102` tests); `web-client` `tsc --incremental false` (`exit 0`, `13` files / `100` tests). |
| **B. Bounded Stable MVP (Isolated Development)** | **PASS** | **WP-5 (Envelope A):** OpenRouter 2-turn Python (`0 µUSD`), OpenRouter Operator `DRAFT` (`0 µUSD`), Gemini `503 -> OpenRouter` fallback (`3bdfcc57-...`) -> Gemini recovery (`9c00967d-...`), negative certainty `4/124` PASS. **WP-6B (Envelope B):** `5/5` T1–T5 PASS (`medianMs: 15,219 ms`, `p95Ms: 53,445 ms`, T5 `tools: 7 < 8`), Playwright UI `0` console errors. **WP-6C (Envelope C):** Click UI confirm → `COMPLETED` (`OWNER_READBACK_VERIFIED`), `COMMITTED` receipt `454a394e-...`, My Roadmap `38436ed5-...` readback + duplicate `confirm` HTTP `202` idempotent (`1` roadmap). Đã tắt Apply (`NEXEDU_OPERATOR_ALLOW_APPLY=false`). |
| **C. Production / Expanded Serving Ready** | **BLOCKED / SAFE-OFF** | Giữ nguyên gate **S1/S2/S3 & ingress isolation** (Kong-only trust boundary tại Learning `:3006`, Redis auth, service-client rotation) ngoài phạm vi Development MVP trước khi mở serving thật. |

### §18.9 Development LIVE continuation · 2026-11-18

**CONDITIONAL HANDOFF.** Gemini T1 đạt hai lượt và reload. T2 dừng ở 503, giữ original request và reservation. T3 grounded đúng hai nguồn trước khi lượt bỏ nguồn gặp 503. T4 tái hiện đổi nhầm Skill, đã sửa và retest LIVE đủ ba revisions trong 2 decisions/8 tools. T5 có preview revision 3 đúng SQL, không phát sinh Owner effect. Exact CREATE grant, receipt và readback vẫn chờ. OpenRouter đã settle các attempts độc lập và xác minh provenance của turn 1 sau sửa. Qualification nhiều lượt chưa qua nên fallback tự động giữ SAFE-OFF.

[§18.9](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#189-tiếp-tục-live-và-sửa-lỗi-tại-development--2026-11-18) lưu matrix R01–R09, cả kết quả ban đầu và retest, accounting, review và giới hạn. [Manual Acceptance](AGENT-1-V1-MANUAL-TEST-AND-ACCEPTANCE.md#phiên-kiểm-tra-18--18112026) có URL để đọc lại. PO usability acceptance và serving authorization còn chờ.

### §18 Development implementation · 2026-11-18

Phạm vi triển khai hiện hành là [§18 Final Stabilization & Completion](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#18-final-stabilization--completion--planning-only--2026-11-18). [Execution checkpoint](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#188-execution-checkpoint--development--2026-11-18) giữ kết quả fresh theo R01–R09 và tách offline, guarded DB/worker, browser, real provider và PO. [Manual Acceptance](AGENT-1-V1-MANUAL-TEST-AND-ACCEPTANCE.md#phiên-kiểm-tra-18--18112026) có walkthrough từ trang mặc định.

T1–T5 cần fresh finite Gemini grant và preflight theo cùng manifest. T5 cần exact Owner Apply grant sau khi có final proposal. Serving còn chờ Infrastructure/Gateway, Redis/security, Auth và Service-security owners theo §18.8. Các mẫu ở các checkpoint bên dưới vẫn có giá trị lịch sử trong phạm vi ban đầu.

**Verdict · CONDITIONAL HANDOFF.** Có bằng chứng guarded PostgreSQL draft CAS, Owner prepare lost ACK/source change, Set D với AI DB/Redis/Kafka thật và quyết định synthetic, cùng hai browser journeys provider-off. Còn thiếu T1–T5 real Gemini, exact CREATE mới, browser BUSY/session-change và full final independent review. Checkpoint §18.8 ghi riêng tác động của cleanup kết quả provider hết hạn khi chạy AI API lần đầu.

### Functional completion · lượt Codex và PO ngày 2026-11-18

**DEVELOPMENT · PO TEST IN PROGRESS.** Dùng chung điểm vào Trợ lý AI với hai chế độ Hỏi đáp và Lập lộ trình. PO đã duyệt hai ngân sách độc lập cho verified Development Student, Gemini Primary, dữ liệu GENERAL/PUBLIC được phép. Runtime áp dụng giới hạn chặt hơn là 45 phút, 12 COUNT + 12 GENERATE, 144.000 input/36.000 output token, 2.000 µUSD và concurrency 1 mỗi phiên. Nguồn PUBLIC đã bind là `roadmap.sql`, `roadmap.python` và `roadmap.nodejs`. OpenRouter OFF.

| Capability | Evidence và trạng thái |
|---|---|
| Companion Q&A và follow-up | Real Gemini, Web/BFF/Kong, Learning/AI, Kafka/Redis. [Conversation](http://localhost:3000/my-roadmaps/operator?conversation=68ffbbee-79e7-46a4-bb9a-a5faeb5ca22f) có hai lượt GENERAL đã settle. GET đầu của test từng chạm timeout 22 giây. Đọc lại turn gốc thấy COMPLETED, rồi gửi một follow-up mới trong chính conversation và Playwright xác minh câu trả lời về UNION. Kế thừa M02 PUBLIC grounding và citation ở lượt trước. |
| Operator discovery, selection và preview | Real E2E task `97d4dec5-e73d-8614-baf8-c7d8da9333f2` tìm SQL và Python, mở đường dẫn Catalog, đổi thứ tự Skill, giữ bản chỉnh qua reload, tạo Owner preview revision mới đúng thứ tự và đọc lại sau reload. Test dừng task fixture trước mọi confirmation. Bản chỉnh thủ công được lưu theo actor/task/revision trong tab, stale revision tự loại bản chỉnh cũ. |
| Clarification và refinement bằng hội thoại | Ca backend mơ hồ trả `NO_MATCHING_SKILL` sau search, zero provider attempts. Sau sửa, lần search rỗng đầu tiên hỏi một lần về mục tiêu, nền tảng và thời gian. Runner cũng chuyển title đã được model chọn vào Owner preview. PO runtime chạy build chứa hai sửa đổi. Bản source kế tiếp xử lý feedback chỉ nhắc thay đổi mà không lặp tên Skill bằng cách tra lại Skill từ preview trước và chỉ trao cho model lựa chọn đã đọc lại. Regression/build đạt. Bản source kế tiếp cần triển khai vào một lượt LIVE mới sau phiên PO hiện hành. |
| Exact CREATE và My Roadmap | Mục tiêu Node.js, có JavaScript, viết API, 5 giờ/tuần tạo preview canonical 5 Item. Với exact PO approval cho proposal revision 1, Playwright confirm, Kafka chạy đúng job `f1ba6823-1775-4516-bf87-010a35bbc9aa`. Command `0527fa2b-7022-8e82-815f-d801689b47cf` có một native receipt và Owner `COMMITTED/COMPLETE`. API đọc [My Roadmap Node.js](http://localhost:3000/my-roadmaps/648263cd-dd3e-40ba-9075-db9ae9d7d598) revision 1, so khớp tiêu đề và canonical refs với preview. Lần browser mutation qua confirmation và API readback, dừng ở locator sai của test. Lần browser chỉ đọc sửa locator, mở My Roadmap từ kết quả rồi reload, exit 0. |
| CLONE, APPEND và A5 | Giữ PASS lịch sử cho native CLONE và mẫu Companion-origin CLONE, A3 APPEND và A5 trong scope đã ghi. Browser profile hiện tại chỉ công bố Operator CREATE. Companion selection-to-Apply và Agent APPEND/A5 chưa wired cho profile này. CREATE cho phép đổi ở cấp Skill group, dùng My Roadmap native editor cho từng Item sau lưu. |
| Isolation và accounting | Quét chỉ đọc tìm thấy một draft trước phiên đang giữ actor slot. Admission scoped chỉ loại draft lịch sử đã nhả lease/slot khỏi actor count, vẫn tính vào giới hạn global và giữ kiểm tra UNKNOWN/committed-unverified. Codex bound `81554054-c082-42a5-98fc-4dce3f1c6bb1` từ `2026-11-18T08:23:39.976Z`, deadline `09:08:39.976Z`, đóng trước giờ để chạy exact Apply. 4 COUNT + 4 GENERATE SETTLED, 4.063 input/786 output token ở GENERATE, 10 µUSD. Exact Apply không thêm provider attempts. Historical UNKNOWN giữ nguyên. |
| PO acceptance | Phiên độc lập `6918c7a8-e268-4d9e-96ec-cb2b41669a37`, `2026-11-18T08:44:36.886Z` đến `09:29:36.886Z` (16:29 ICT). Playwright preflight mở được cả hai ô nhập với verified Student, zero prompt submissions. Khi PO chọn preview để lưu, bind grant đúng operation và revision trước exact UI confirmation. PO kết quả trực tiếp **PENDING**. Senior handoff **HOLD**. |

Fresh regressions exit 0 gồm Web Operator/Companion 75/75, Web typecheck và scoped ESLint, AI Operator/tools/browser/worker 161/161 và AI build. Playwright dùng verified Development target. Quét AI chỉ đọc sau lượt Codex vẫn thấy 7 provider UNKNOWN. Draft lịch sử giữ `WAITING_CONFIRMATION`, revision 2 và không có lease/slot. Giữ các verdict production, effective ingress và no-replay theo phạm vi gốc.

### Stabilization tiếp theo — 2026-11-18

**Chưa đạt ngưỡng sử dụng toàn v1.** PO duyệt riêng hai ngân sách inference Development cho Codex và PO, và duyệt riêng CREATE/CLONE. Lượt Codex ghi nhận 3 COUNT + 3 GENERATE đã settle (3.235 input, 381 output tokens, 8 µUSD). Lượt PO bind độc lập đến `2026-11-18T07:45:37.127Z` (14:45 ICT).

| Hành trình | Bằng chứng mới |
|---|---|
| M02 Companion Public | Hai lượt Gemini thật qua Web BFF → Kong → Learning → AI → Kafka/Redis. Catalog xác nhận quyền export cho `roadmap.sql`. Cả hai lượt `COMPLETED`, trả citation `/roadmaps/sql`, follow-up xác định đúng mục học JOIN. Run `f9fad05b-e996-4229-ae06-cb1bd725f327`. |
| M04 Operator SQL | Một quyết định Gemini, ba tool `search_skills`, `read_skill`, `preview_skills`. Authenticated Web readback xác nhận đúng `roadmap.sql`, proposal tại `WAITING_CONFIRMATION` trước khi PO confirm. Run `3d1b5f64-a25d-45b5-b5b7-a88c91735513`, task `db3d3da2-13c3-8546-bc14-30a8ead162a0`. |
| M05 Operator clarification | Admission trả `429 BUSY` vì draft M04 còn giữ một slot tác vụ của Student. Lượt M05 có zero provider calls. Codex đã dừng inference theo điều kiện đã duyệt. |
| M06 CREATE/CLONE | Xác nhận CREATE qua UI nhận 202. Worker chạy một lần, AI ghi nhận `UNKNOWN`. Owner có xác nhận và writer permit đã thu hồi, chưa có native receipt/readback cho command `8c1e000a-3793-88f0-93d4-ae164c00af3c`. Read-only xác minh cùng actor có một roadmap ACTIVE trùng tên proposal. Source nay kiểm tên trong transaction xác nhận và giữ kiểm tra lúc ghi, có regression 409 trước khi cấp grant. Lookup sau grant expiry trả `NO_EFFECT_FENCED`. AI lưu proof trong task gốc và hoàn tất đúng recovery job `83384669-1e0c-4a89-b1f1-073d53a006b7`. Owner command giữ nguyên, không phát sinh execution hoặc receipt. CREATE successful journey vẫn cần lượt mới. |
| M06 native CLONE | Native My Roadmap UI xác nhận bản xem trước `roadmap.sql`. Owner ghi đúng một receipt cho command `39cac83e-b205-4a14-a432-cdd829c5dc69`, [roadmap](http://localhost:3000/my-roadmaps/8d794189-835d-460a-8fbc-b15f7ba7153d) revision 1. Gửi lại đúng command và payload trả 200, `replayed: true`, cùng roadmap. Ca này kiểm Owner native CLONE qua Web/Kong/Learning. Companion-origin selection và CLONE handoff cần evidence riêng. |
| M07 APPEND và A5 | Frozen MVP hiện chỉ admit Operator `GOAL_TO_SKILLS` với CREATE. APPEND và A5 edits có Owner contracts đã kiểm tra trong các đợt trước, hiện nằm ngoài capability Operator công bố theo bảng dưới. |
| Browser LIVE của PO | AI chạy normal API, dispatcher và Kafka consumer. Session bind theo verified actor và các resource mới trong cửa sổ đã duyệt, một worker slot, hai hồ sơ Gemini pin, scope export SQL/Python/Node.js, caps 12 COUNT + 12 GENERATE. Redis và bản ghi bind bền vững ngăn mở lại cùng allowance qua restart. Playwright đăng nhập, reload hội thoại M02 và xác nhận nút gửi ở cả Companion/Operator bật, zero prompt POST và zero provider calls tại checkpoint. Owner đã giải quyết lease/receipt uncertainty của CREATE, bỏ điều kiện chặn admission do riêng operation đó. PO đã duyệt CREATE mới và đang chờ một proposal mới từ UI. |

Tám historical outbox job đã đóng delivery theo exact IDs bằng recovery service trên AI Development DB. Trước/sau chứng minh 0 xóa, 0 requeue, 0 republish, 0 thay đổi counters, cùng trạng thái của tám turn và cùng fingerprint cho provider request/attempt/usage, Owner operation/usage, outbox ngoài scope. Năm delivery giữ marker `UNKNOWN_OUTCOME`, tổng số provider request UNKNOWN vẫn 7. Chạy lại exact scope đóng thêm 0.

**Guard và verification:** Web/Kong trả 401 thiếu session, 409 lệch expected actor, stale revision và wrong operation cho confirmation vì chưa tới side effect. Focused AI worker/recovery/browser session 116 tests đạt, Learning Owner/facade/roadmap 92 đạt, Web Operator state 20 đạt. Browser CREATE kỹ thuật thất bại tại assertion `COMPLETED`, nhận `UNKNOWN`. Browser PO composer preflight đạt.

AI nay lưu hạn grant nhỏ hơn giữa task expiry và hạn do Learning Owner trả. Regression xác minh lưu đúng hạn và từ chối grant hết hạn trước khi queue Apply. Không sửa expiry của command lịch sử. Bản build này dùng cho lượt CREATE kế tiếp.

**Suite rộng:** AI 958 đạt, 55 skipped. Learning Owner suite trên Development DB 17/17. Full Learning 1.262 đạt, 96 skipped và 6 lỗi ngoài luồng Agent này. Hai lỗi hash corpus trong `career-intelligence-holdout.test.ts`, hai lỗi event/access-context trong `learning.controller.test.ts`, hai lỗi đường dẫn CLI trong `cli-process.test.ts`. AI, Learning, types build và Web typecheck exit 0.

**2026-11-18 · PO APPROVED — DEVELOPMENT V1 FROZEN.** PO phê duyệt đóng phát triển feature Agent 1 v1 trong phạm vi Development cô lập. Bounded Stable MVP vẫn PENDING, và Production / Expanded Serving vẫn BLOCKED / SAFE-OFF. Dùng manual LMS khi Agent SAFE-OFF. Các checkpoint lịch sử giữ kết quả theo ngày và scope gốc.

| Mức nghiệm thu | Kết luận |
|---|---|
| **A. Development Engineering Verified** | Đạt trong phạm vi source và regression đã kiểm tra, mẫu DB/Kafka/Redis với provider synthetic, Owner DB và Web/Kong Development có evidence được ghi. RS-1 đủ cho phạm vi này. RS-2/RS-3 giữ các giới hạn bên dưới. |
| **B. Bounded Stable MVP Accepted** | **PENDING.** FC ghi nhận mẫu thành công của hai core flows, gồm Owner receipt/readback. Lượt RS sau đó chỉ có 2/5 hành trình provider đạt, hai GENERATE 503 để lại UNKNOWN. Fresh Gemini multi-turn và xác minh lại đường Owner Apply trên baseline hiện tại vẫn PENDING. Nguồn gốc cửa sổ ủy quyền tuyệt đối của FC §16.3 cũng chưa xác minh. |
| **C. Production / Expanded Serving Ready** | **BLOCKED / SAFE-OFF.** Cần chứng minh ingress hiệu lực, xử lý S1/S2/S3 với owners, và qualification theo topology, profile, quyền export, capacity và scope serving thực tế. |

### V1 capability inventory

| Capability đóng băng | Evidence và giới hạn | Khi không khả dụng |
|---|---|---|
| Companion Q&A, follow-up, public context, grounding/citations | FC §16.3 ghi mẫu SQL trả lời hai lượt và trả lời từ public Catalog có citation. Source và focused regressions kiểm tra phân loại GENERAL, grounding và continuity. RS §17.9 ghi follow-up 503. Fresh Gemini multi-turn **PENDING**. | Dùng Catalog trực tiếp khi cần dữ kiện NexEdu. Thiếu nguồn thì báo thiếu evidence. UNKNOWN chỉ đọc lại lượt gốc. |
| Companion persistence, history/reload | FC có reload sau kết quả; RS có authenticated GET và UI cho UNKNOWN/persisted history. Regression kiểm tra lỗi tải lịch sử, retry đọc và giữ dữ liệu đã tải. | Hiển thị lỗi đọc, cho đọc lại. Giữ trạng thái pending/uncertain tới khi có kết quả xác thực. |
| Operator goal → Catalog search/read → clarification → proposal | FC có mẫu rõ và mơ hồ. RS §17.9 có proposal rõ và proposal sau sửa clarification. Giới hạn theo tool/decision budget và read scope, dừng khi thiếu căn cứ hoặc cần chọn lại. | Dùng Catalog và tạo My Roadmap thủ công. Đọc task gốc nếu mất phản hồi. |
| Operator exact confirmation → receipt/readback | FC có mẫu CREATE đã confirm và Owner COMMITTED/readback. Source Learning giữ quyền quyết định effect, recheck actor/target/revision, grant và fence. Development Owner DB evidence có mẫu idempotency/concurrent confirm. Fresh native Apply **PENDING**. Điều kiện freeze là Apply OFF trong runtime được bật để đọc. | Dùng My Roadmap thủ công. Chỉ thể hiện đã lưu khi receipt và readback khớp. |
| Worker, accounting và recovery | Set D 4/4 trên Development DB/Redis/Kafka với provider synthetic và hash sáu bảng trước/sau được ghi nhận. CAS/lease, pre-dispatch retry, stale Owner COMMITTED readback và uncertain HOLD có coverage. SIGKILL multi-PID và live UNKNOWN recovery **VERIFY** trước khi dựa vào topology tương ứng. | Giữ original request/operation, UNKNOWN, reservations, receipts và fences. Lookup/reconcile theo quyền phù hợp, tránh phát lại mù. |
| Session, actor switching, loading/errors và mobile | RS ghi real safe-off history/deep link, reload và hai viewport 1280/390. 401/503 và edit toggle được intercept ở lớp UI. Cross-actor GET/DELETE/confirm negative evidence có giới hạn theo route, gồm POST turn bị gate dispatch chặn sớm. Full live mobile/session workflow **VERIFY** khi cần serving. | Session đổi thì bỏ state cũ theo actor. Dùng login lại và đọc lại original task/turn khi phiên hết hạn. |
| Provider và phần ngoài v1 | Gemini Primary. OpenRouter Backup **BLOCKED / SAFE-OFF**, optional và không phải điều kiện freeze. Assisted owned edit, archive qua Agent, advanced images/practice/write, model matrix, long-term memory, A6–A9, SSRC research và expanded qualification thuộc **DEFER** theo scope tương ứng. | Giữ các gate OFF, dùng native LMS flows đã có. |

### Findings và quyết định xử lý

- **Fixed trước audit, đã đối chiếu source/test.** RS-1 bounded retry `AgentOwnerService.confirm()` / `invalidate()` cho serialization conflict, recovery cho Operator chưa checkpoint/dispatch, và transaction wait có giới hạn khi claim tranh lock. Giữ exact request/hash, kiểm tra hiện trạng trong giao dịch và các điều kiện HOLD. RS-2 dẫn xuất edit URL mặc định và giữ override thủ công. History lỗi có trạng thái riêng và retry đọc. Chi tiết source, số liệu gốc và fixture trong [Final Closure §17.11](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md#1711-rs-1--rs-2--rs-3-completion--verification-ledger--2026-11-18--pending-codex-review).
- **MUST FIX trước serving (P1).** Learning `:3006` tin gateway identity headers. `app.listen(PORT)` và `AuthGuard` không tự xác thực nguồn gửi header. Đây là rủi ro sai actor và lộ dữ liệu nếu untrusted client tới được cổng. Production Compose không publish cổng Learning nhưng còn phải xác minh mạng hiệu lực ở target. Security/infrastructure owner phải giới hạn protected ingress cho Kong, giữ các đường service-to-service có xác thực theo contract, và xác minh từ đúng trust zones trước khi mở serving. Development freeze chấp nhận giới hạn này trên topology cô lập. [Learning bootstrap](../../services/learning-service/src/main.ts#L64) · [AuthGuard](../../packages/nestjs-common/src/guards/auth.guard.ts#L18) · [Production Compose](../../docker-compose.production.yml#L184)
- **VERIFY.** Snapshot FC §16.3 (`05:26:33Z` và `22:27:39Z–22:51:35Z`) chưa được nối với một cửa sổ approval tuyệt đối đã xác minh. `.tmp/agent1-rs/final` là batch RS riêng (`15:38:48Z–15:41:32Z`), self-check của harness có thể chạy offline. Sáu accounting JSON của RS cộng lại 8 COUNT + 8 GENERATE, hai mục unresolved. Giữ nguyên 22/24 historical calls của FC, 16 RS calls và 7 historical UNKNOWN theo ledger. Các allowance đã đóng. Tách request thumbnail khỏi accounting Agent. Hành trình mẫu hỗ trợ kết luận chức năng theo lần chạy, còn qualification quyền dispatch và stability cần evidence riêng.
- **ACCEPT WITH LIMITATION.** Provider 503 có thể làm mất tính sẵn sàng của journey, với UNKNOWN an toàn và manual fallback. Không suy rộng một lần readback sang mọi action/model hoặc một viewport sang mọi thiết bị. Web/AI/Owner focused tests được kiểm tra lại. Lỗi `return-intent.test.ts` của full types suite được ghi ở RS ledger, ngoài Agent scope.
- **DEFER.** Không có feature backlog bắt buộc sau freeze. Mở lại đúng lane khi có P0/P1 được xác nhận trong scope được phép, drift làm mất safety guarantee, hoặc PO yêu cầu qualification để phục vụ người dùng. LIVE cần allowance mới còn hiệu lực. Owner Apply cần allowlist riêng và exact learner confirmation. Nếu ingress chưa được cô lập, giữ Agent SAFE-OFF và không cung cấp raw service paths cho client.

### Independent verification và authority

Audit current working tree trên HEAD `163d2b99`, gồm diff chưa commit và các test/adapter mới liên quan. Ba review read-only kiểm Operator/Owner, Companion/Web và identity/ingress/provider guards. GPT-6 Luna High không có trong danh sách model của phiên, dùng model kế thừa. Không xác nhận thêm source P0/P1 trong phạm vi Development cô lập, nên không có patch production code trong lượt này. Giữ ingress là serving blocker.

Fresh offline checks đều exit 0, không skip: AI focused Vitest 7 files / 333 tests (Companion grounding/provider/read, worker/recovery và fallback), Web focused Vitest 11 files / 91 tests (panels và hai BFF), Learning `qualification-guard.test.ts` 17/17. `pnpm.cmd --filter <workspace> run build` exit 0 cho `@lms/types`, `@lms/ai-service`, `@lms/learning-service` và `web-client`. `node .tmp/agent1-rs/final/runtime.mjs --self-check` trả PASS. DB/Kafka/Redis và browser evidence dùng lại run RS đã ghi, với mock/synthetic boundaries và skips như ledger. Không khởi động lại campaign đã PASS, không chạy provider LIVE hoặc Owner Apply mới.

**Điều kiện vận hành khi đóng băng:** local listener inventory không thấy Web/Learning/AI/Kong ở 3000/3006/3007/8000 lúc kiểm. Cờ backup và qualification OpenRouter trong cấu hình AI local đều `false`. Cấu hình `.env` local của Learning và AI vẫn có `NEXEDU_OPERATOR_ALLOW_APPLY=true`, khác override của RS safe-off run. Giữ runtime Agent dừng hoặc dùng cấu hình hiệu lực với Apply và provider dispatch OFF trên cả boundary liên quan trước khi chạy để đọc. Lượt audit giữ nguyên các file cấu hình và không khởi động stack có thể nhận việc hoặc thay đổi dữ liệu lịch sử.

**Nguồn kết luận hiện hành cho Agent 1 v1 là mục này.** [Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md) giữ authority sản phẩm và phases. [Architecture Standards](NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md) giữ contracts và safety invariants. [Development Master Plan](NEXEDU-AGENT-AUDIT-AND-DEVELOPMENT-MASTER-PLAN.md) giữ bản đồ kiến trúc/A0–A7. [Final Closure Plan](AGENT-1-STABILIZATION-IMPLEMENTATION-PLAN.md) §16/§17.9/§17.11 và [Unified MVP Plan](AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md) §20/§21.2/§21.4 giữ provenance. §17.10/§21.3 là hồ sơ optional Multi-Provider SAFE-OFF. Các prompt/checklist lịch sử không cấp lại quyền hoặc yêu cầu tiếp tục v1. Human validation và G1–G6/R8/R9 vẫn theo authority riêng.

**PO đã chốt Development V1 Freeze.** Gemini Primary, OpenRouter Backup OFF, serving và Owner Apply OFF trong lượt manual startup. Provider dispatch OFF. Bounded Stable MVP và serving chỉ được đánh giá khi có quyết định mở lại đúng scope.

### PO manual session — 2026-11-18

Web Development chạy tại [Companion](http://localhost:3000/my-roadmaps/operator) và [Operator](http://localhost:3000/my-roadmaps/operator?view=tasks). Auth, Catalog, Learning và AI đã qua `/readyz`. Kong đi tới Auth, Catalog và Learning qua loopback của host Docker Desktop. Web, Kong, Auth, Catalog, Learning và AI chỉ listen trên `127.0.0.1`. Phạm vi tin cậy gồm các process cùng máy và các container Development đã kiểm kê. Điều kiện ingress hiệu lực ở môi trường serving vẫn mở.

Process AI và Learning đã kiểm tra cờ dispatch và Apply đều `false` sau khi load ENV và xác nhận database session read-only. AI chạy API role, fallback và OpenRouter qualification đều `false`. Browser Development đã đăng nhập, đọc capability flags, lịch sử và task gốc sau reload. BFF từ chối expected actor khác phiên với HTTP `409`, Kong và BFF từ chối request unauthenticated với HTTP `401`. Duyệt giao diện và readback được phép, còn các hành trình tạo kết quả A–D **REQUIRES NEW LIVE AUTHORIZATION**.

Chi tiết hội thoại Companion trả `503` trong phiên manual này vì GET chi tiết lấy row lock để xử lý expiration, còn kết nối AI đang read-only. Lịch sử dạng danh sách và task Operator đã lưu vẫn đọc được. GET trực tiếp turn gốc trả `200` với đúng trạng thái `UNKNOWN`. Browser check readback và regression safe-off đều PASS, không gọi provider.

### Development Live-First follow-up — 2026-11-18

GET chi tiết Companion nay đọc hội thoại đúng owner trước và chỉ vào giao dịch expiration nếu hội thoại đang ACTIVE và đã đến hạn. Browser trên Development thật xác minh hội thoại đã lưu mở và reload qua Web/BFF/Kong/Learning/AI, GET `200`, turn gốc vẫn `UNKNOWN`, zero POST turn. AI build exit 0 và 167 bài kiểm tra tập trung PASS. Tài liệu vận hành theo [Development Live-First Testing Policy](../../AGENT-POLICY.md#development-live-first-testing-policy).

Fresh Gemini E2E **NOT RUN**. AI authority ACTIVE, Redis PING đạt, DB owner targets đã xác minh và Kafka/Kong healthy. Runtime tạm thời vẫn SAFE-OFF: đường host loopback trực tiếp tới Learning chưa có bằng chứng xác thực nguồn identity, và worker/dispatcher thường không có scope exact-run của qualification worker. Kiểm tra chỉ đọc thấy 8 outbox jobs chưa terminal và 7 historical UNKNOWN. Lượt mới `UNBOUND`, zero COUNT/GENERATE, chưa sử dụng allowance 24 calls/45 phút/concurrency 1/USD 0,002. Không khởi động consumer chung, không đổi trạng thái job cũ, không Owner Apply, không bật OpenRouter. Runtime giữ kết nối AI/Learning chỉ đọc đến khi có đường chạy ghi an toàn theo scope.

**Tiếp nối kiểm tra thủ công:** Development Agent routes ở Learning nay yêu cầu Auth xác minh bearer và đúng actor trước khi kiểm tra verified Learner. Learning đã rebuild và restart trên `127.0.0.1`. Hai suite guard đạt 47/47 và Playwright đã xác minh đường đăng nhập qua Web/Kong tới Agent. Kiểm tra scope worker/budget cho thao tác gửi thủ công vẫn mở. Runtime tiếp tục SAFE-OFF và lượt Gemini chưa bind.

### Real-execution parity & usability verification — 2026-11-18

**NOT YET USABLE cho nghiệm thu toàn v1.** Kết luận này giữ Feature Freeze và chưa ghi PO usability acceptance. Xem [Real-Execution Parity & Usability Policy](../../AGENT-POLICY.md#real-execution-parity--usability-policy).

| Capability | Disposition hiện tại |
|---|---|
| Companion general Q&A, follow-up, history và reload | **PASS real Development E2E** cho mẫu SQL JOIN. Web BFF → Kong → Learning → AI → Kafka/Redis worker → Gemini. Hai lượt COMPLETED, follow-up chọn đúng LEFT JOIN cho khách hàng chưa có đơn, Playwright đăng nhập và đọc lại sau reload. |
| Companion public context/search/read/citations, recovery | **PARTIAL.** Có bằng chứng lịch sử theo scope gốc, lookup UNKNOWN đã có readback qua Web. Chưa chạy mới grounding và error/recovery với Gemini trên execution path hiện tại. |
| Operator goal/search/read/clarification/proposal | **PARTIAL.** Có mẫu lịch sử, worker dùng cùng dispatcher/outbox. Chưa có lượt Operator real-provider mới với wiring hiện tại. |
| Native CREATE, CLONE và receipt/readback/idempotency | **BLOCKED** cho fresh acceptance khi thiếu grant exact operation và run-owned target/confirmation. CREATE là đường Operator GOAL_TO_SKILLS hiện tại. CLONE có contract riêng ở Learning và mẫu lịch sử. Owner Apply OFF. |
| Operator APPEND, edit/remove placements/rename/reorder, archive | **DEFER / không exposed trong Operator MVP hiện tại.** Một số Owner contracts tồn tại và có evidence theo ngày. AI admission hiện chỉ nhận GOAL_TO_SKILLS không kèm append. DELETE roadmap qua Agent không được quảng bá. |
| OpenRouter, advanced image/practice, memory, expanded serving | **DEFER / SAFE-OFF** theo ring và authority tương ứng. |

**Scope transport:** qualification runner publish đúng outbox row của stage qua dispatcher chuẩn và đọc topic thật bằng consumer group riêng. Bản ghi khác không vào claim/recovery của lượt thử. Exact qualification claim lọc target của stage trước khi chọn hàng đợi. Worker thường giữ FIFO hiện có. Test transport mới chạy trên Development Neon/Kafka/Redis, worker và dispatcher thật, provider synthetic, outbox của fixture ngoài scope không đổi và sáu table hash khớp trước/sau. AI focused tests 159/159, build exit 0.

**Fresh Gemini evidence:** run `dd2b1bc7-3681-40ba-8789-d3c885d2833c` cho verified Development Learner, GENERAL only, pinned Gemini 3.5 Flash-Lite. Cap 4 physical calls, concurrency 1, 300 µUSD, expiry `2026-11-18T06:10:44.567Z`. Hai request SETTLED, 2 COUNT + 2 GENERATE, tổng observed 5 µUSD. Hai outbox COMPLETE, mỗi job 1 publish và 1 execution attempt. Historical UNKNOWN count vẫn 7, no new UNKNOWN, no Apply. Lượt này đã đóng khi hoàn tất case, không giữ allowance cho thao tác thủ công hoặc tái sử dụng số dư. [Hội thoại kiểm chứng](http://localhost:3000/my-roadmaps/operator?conversation=d8cfa563-3d16-4420-8278-fbcbfadcf8cd).

**Handoff:** Web/Kong/Auth/Catalog/Learning/AI đã trở lại Development loopback với provider dispatch và Owner Apply OFF sau lượt finite. PO có thể đọc và reload hai lượt Gemini đã lưu, duyệt Catalog và xem task Operator lịch sử. Gửi prompt mới, các lane public context/Operator chưa chạy lại và mọi native mutation cần lượt bind phù hợp trước khi bật.

### Senior review và PO manual handoff — 2026-11-18

**NOT YET USABLE cho full v1 và thao tác gửi mới của PO.** [Manual Test and Acceptance](AGENT-1-V1-MANUAL-TEST-AND-ACCEPTANCE.md) có 10 ca theo quyền. [Senior Review Handoff](AGENT-1-V1-SENIOR-REVIEW-HANDOFF.md) có source/diff anchors, exact outbox/provider/receipt references và các câu hỏi cần review. Giữ nguyên PASS Gemini SQL đã có. Public grounding, Operator và native operations chưa có fresh provider/effect verification qua current wiring.

AgentAccountGuard xác minh bearer và actor qua Auth trong mọi môi trường. Learning build exit 0 và 48 guard tests đạt. Sau restart Learning, Playwright qua Web/Kong xác nhận Student đọc hội thoại đã lưu, request thiếu session nhận 401 và expected actor lệch nhận 409 với payload rỗng. Đây là evidence cho Agent routes trong Development, serving ingress và S1/S2/S3 tiếp tục là gate riêng.

Rà soát chỉ đọc tám historical outbox rows. Ba COMPLETED/SENT có settled journals, năm target UNKNOWN còn uncertainty/accounting evidence. Cả tám giữ nguyên, không có job đủ điều kiện xóa. Không thấy active AI Kafka consumer hoặc Redis permit tại lúc kiểm. Các job này vẫn nằm ngoài runner scope. Không bật consumer chung, rewrite trạng thái hay replay để mở đường test.

Web, Kong, Learning và AI tiếp tục phục vụ readback trên localhost. Provider dispatch, OpenRouter và Owner Apply OFF do lượt finite đã đóng. Lượt PO cần approval và bind mới, với scope và cap đề xuất trong Senior handoff. Grant native operation tách riêng. PO chưa nghiệm thu usability.

## Handoff và evidence lịch sử

> **Final functional campaign — 2026-11-06: TECHNICAL PASS (Development scope) — đề xuất PO đóng Agent Core v1.** Xem [§ Final E2E campaign 2026-11-06](#final-e2e-campaign-2026-11-06) cuối tài liệu. Các banner/verdict lịch sử bên dưới giữ nguyên làm provenance; verdict A4 lịch sử UNKNOWN không bị viết lại, nhưng hành trình READ → Compare → Select → Preview → Confirm → CLONE → Owner readback đã chạy thành công một lần trên Development bằng Gemini 3.5 Flash-Lite.

> **Remediation execution — 2026-11-06, IN PROGRESS:** PO authorized the [reviewed W1–W5 plan](implementation/AGENT-V1-FINAL-RELIABILITY-AND-FUNCTIONAL-REMEDIATION-PLAN-REVIEWED.md), focused regression, one bounded Development campaign and independent Luna 6 Extra High review. Planning-only restrictions below are historical. No fresh functional acceptance is claimed. The normal checkout runtime was started through verified owner Development guards; `pnpm.cmd dev:seed:accounts` exited 0 and synchronized reusable Development identities. Browser MCP opened the guest Agent entry; no new Gemini request has been dispatched in this execution. Routing-v1 remains disabled pending verified model eligibility/quota-bucket inputs; missing inputs were requested from PO while offline remediation continues. Campaign ceiling is 12 GENERATE / 16 COUNT_TOKENS, including failures/UNKNOWN; historical UNKNOWN requests remain lookup-only.

> **Final Reliability & Functional Remediation — planning update 2026-11-05:** theo yêu cầu PO mới, [một Implementation Plan thống nhất](implementation/AGENT-V1-FINAL-RELIABILITY-AND-FUNCTIONAL-REMEDIATION-PLAN.md) tổng hợp source-backed root causes, FIX/ACCEPT/DEFER/SAFE-OFF, W1–W5, A/B model routing, checkpoint/connection/encoding/UI fixes và một Functional Experiment cuối. **RESEARCH & PLANNING ONLY; implementation và experiment chưa được authorize bởi lượt này.** Không mở A8/A9 hoặc feature mới. Current source audit xác nhận thêm candidate pagination/title loss, requested-source binding gap, hai literal mojibake và read-purpose projection gap; chưa sửa source hoặc chạy runtime/provider/DB. Các verdict/evidence/UNKNOWN lịch sử bên dưới giữ nguyên; không có fresh acceptance PASS. Independent review toàn bản plan còn thiếu do Luna usage limit, được ghi rõ tại plan §11 và giữ gate trước acceptance.

Ngày cập nhật: 2026-11-05. **FINALIZATION HANDOFF UPDATED; LATEST BOUNDED A4 FOLLOW-UP UNKNOWN; A4 LIVE ACCEPTANCE PARTIAL / NOT ACCEPTED.** PO freeze implementation Agent v1 tại A5 và authorize finalization. Báo cáo này gom capability hiện có, evidence đã ghi ở các ledger, kết quả các lượt runtime theo đúng thời điểm và giới hạn còn mở; không nâng PARTIAL thành PASS. Final PO acceptance đối với các limitation và administrative closure A0–A7 chưa được ghi nhận.

Phiên bản trước của tài liệu này ghi PLAN ONLY vì lượt đó chỉ được phép rà soát tài liệu. Giới hạn đó là lịch sử, đã được thay thế bởi authorization finalization về sau; nó không biến evidence lịch sử thành fresh acceptance.

**Bounded follow-up — 2026-11-05:** The authorized bounded provider/Owner Development verification attempts are complete; the requested A4 READ → comparison → exact selection → preview → confirmation journey is not complete and remains PARTIAL / NOT ACCEPTED. This update does not permit replaying any UNKNOWN or FAILED turn, starting another stage, or expanding the completed bounded run. Historical I4 remains UNKNOWN / NOT ACCEPTED.

Source/evidence baseline được giữ theo từng mốc trong các ledger, trên a462c16 cùng working tree Agent đã có. Working tree có thay đổi chưa commit và không bị coi là defect chỉ vì chưa commit. Bản inventory ban đầu không rerun code suites hoặc provider flow; label correction có unit evidence riêng. Một bounded A4 READ attempt được thực hiện sau đó và được ghi riêng dưới đây; runtime/provider acceptance tổng thể của A2/A3/A4 vẫn PARTIAL hoặc NOT VERIFIED theo đúng scope.

## Kết luận handoff

- A0 vẫn **DEVELOPMENT CLOSED BY PO / TECHNICAL PARTIAL** theo [A0 §9.16](implementation/A0-IMPLEMENTATION-PLAN.md#916-po-development-closure--2026-11-03).
- A1 và A2 vẫn **TECHNICAL PARTIAL**. A1 có một CREATE Development journey bounded đã PASS; A2 có source/offline implementation nhưng live READ acceptance còn PARTIAL/NOT VERIFIED.
- A3 **DEVELOPMENT IMPLEMENTED / TECHNICAL ACCEPTANCE PARTIAL**. I3 deterministic APPEND có PASS riêng; CREATE còn UNKNOWN và CLONE chưa có fresh end-to-end acceptance.
- A4 **DEVELOPMENT COMPLETE / LIVE ACCEPTANCE PARTIAL**. Historical I4 remains UNKNOWN after HTTP 503. The latest bounded live comparison follow-up is UNKNOWN after provider HTTP 503; its successful READ checkpoint is retained, but there is no grounded comparison, correct selection, composition, confirmation, CLONE, or Owner-effect acceptance. Do not replay the UNKNOWN turn.
- A5 W5.0–W5.3 **CLOSED / TECHNICAL PASS trong Development scope đã duyệt** cho REMOVE_PLACEMENTS, RENAME_TITLE, REORDER_PLACEMENTS và một đường chuẩn bị RENAME bằng Gemini. Đây không phải production, full model matrix hoặc human PASS.
- A6/A7 không được mở thành implementation mới hoặc backlog tiếp nối. A4 giữ trạng thái PARTIAL như limitation được đề xuất chấp nhận trong final disposition; không chuyển thành việc cần tiếp tục Agent implementation sau freeze.
- G1 vẫn PARTIAL; G1–G4 là phạm vi system riêng trong [Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md). Handoff Agent v1 không authorize G1–G4, production, R8/R9 serving, A8, provider-money operation, commit, push hay deploy.

**Historical administrative disposition criteria (not a current recommendation):** the earlier proposal conditioned any closure on PO review. This handoff makes no recommendation to close A0–A7; the PO has not accepted these limitations.

## Kiến trúc và quyền sở hữu hiện tại

/my-roadmaps/operator có Companion và Operator panel. Web gọi các BFF/route của Learning Companion và Learning Operator; Kong xác minh JWT và truyền identity đã xác thực tới Learning facade. Learning giữ façade/owner boundary. AI Service sở hữu conversation, turn, task, provider attempts/accounting và orchestration; AI gọi Course/Learning qua owner API đã xác thực. AI không đọc database của owner khác.

- **Provider:** Gemini đi qua central AiCapabilityService, registry, quota/accounting và transport. Request được pin trước dispatch; certainty và usage được settle theo attempt. Routing v1 có LIGHTWEIGHT/ADVANCED và trạng thái eligibility; có routing source không có nghĩa mọi project/model/capability đã qualified hoặc enabled. UNKNOWN không retry sang project/model khác. Không có Learner chat quota; technical bounds và provider safeguards vẫn giữ.
- **Tool registry:** services/ai-service/src/agent-core/tools/capability-definitions.ts là nguồn declaration và server decoding. READ gồm public/owned roadmap search/detail, Skill/Item reads, grounded answer/clarify/stop. Operator chỉ expose các prepare đã có owner boundary và presentation/ask/reply/stop. Server kiểm schema, actor, observed refs, quyền export, freshness và budget trước owner dispatch.
- **Execution:** decision đi theo READ → CHOOSE → PREPARE → CONFIRM → VERIFY → REPORT. Model không tự approve. CREATE/CLONE/APPEND sử dụng owner-native proposal/command, exact preview/confirmation, revision/hash/fence, receipt và readback. A5 chỉ cho ba edit operation được duyệt; không generic CRUD.
- **Memory/context:** có bounded history, owner-authorized context, provenance/current snapshot, selected refs và durable checkpoint. Không có long-term learner memory, embedding transcript hay hồ sơ suy luận learner.
- **Domain authority:** Learning giữ My Roadmap, permission, approval/fence/command/receipt; Course giữ canonical catalog. Agent không sở hữu grading, mastery, payment, entitlement, certificate hoặc publish decision.

Source anchors: [AI Service module guide](../../services/ai-service/README.md), [tool registry](../../services/ai-service/src/agent-core/tools/capability-definitions.ts), [central provider capability](../../services/ai-service/src/capabilities/ai-capability.service.ts), [Companion orchestration](../../services/ai-service/src/learning-companion/companion.service.ts), [Operator write boundary](../../services/ai-service/src/learning-operator/remote-operator-write.boundary.ts), [Learning facade](../../services/learning-service/src/agent-facade/agent-facade.controller.ts), [Learning owner](../../services/learning-service/src/agent-owner/agent-owner.service.ts).

## Capability và acceptance status

| Scope | Có trong source | Evidence/status được giữ |
|---|---|---|
| Chat, conversation history, consent, bounded context | Companion conversation/turn, grounded và general answer, short-term continuity | Có bounded technical evidence; A0/A1 vẫn PARTIAL, không phải universal answer-quality hoặc reliability PASS |
| Harness, provider calls, tool decoding, project/model routing | Central admission, attempt journal, provider profiles, shared tool declarations, Operator runner | A1 PARTIAL; routing/model qualification chưa đầy đủ, không suy enabled matrix từ source hoặc một Gemini response |
| Public/owned READ, Skill/Item detail, compare | Typed capability registry, owner-scoped reads, observations, citations, persisted continuity | A2 offline/scripted matrix 24/24 và 302 unit assertions đã ghi; live acceptance sau schema correction vẫn PARTIAL/NOT VERIFIED |
| CREATE | Native owner proposal/confirm/receipt/readback | A1 có một bounded fresh Gemini CREATE PASS; A3 CREATE khác kết thúc với GENERATE UNKNOWN trước proposal/effect. Không gộp hai scope |
| APPEND | Native deterministic Owner lane | A3 I3 APPEND có một guarded browser/Owner journey PASS; không chứng minh provider routing hoặc các operation khác |
| CLONE/composed action | Native CLONE cùng READ/compare/select flow | Có source, unit và native smoke evidence; A4 full Agent journey chưa PASS. Native smoke độc lập không thay thế A4 |
| A5 edits | REMOVE_PLACEMENTS, RENAME_TITLE, REORDER_PLACEMENTS qua native SAVE | W5.0–W5.3 CLOSED / TECHNICAL PASS trong Development scope; không mở generic UPDATE/CRUD |
| A6 qualification / A7 optimization | Chưa có package mới | Không mở stage, không tạo backlog Agent tiếp nối. A4 full E2E còn thiếu được giữ là PARTIAL limitation; không giao cho A6 |
| Long-term memory, MCP, RAG/vector, multi-agent, new tools | Không có trong Agent v1 | DEFERRED, không là backlog triển khai song song |

## Evidence hiện có — theo ledger, không phải fresh acceptance của báo cáo này

Chi tiết command, source/runtime identity, assertion count, IDs và limits nằm trong ledger gốc. Các kết quả dưới đây giữ đúng scope/ngày của ledger; không cộng các suite khác boundary thành một con số PASS chung.

| Stage/boundary | Kết quả đã ghi | Giới hạn |
|---|---|---|
| A0 | Source repair và focused checks cho F01–F04; PO đóng giai đoạn phát triển tại §9.16 | FC3 process, FC4 browser/API, FC6 final review còn PARTIAL; G-E/fresh CREATE của A0 NOT MET. Không mở lại A0 từ next-action lịch sử |
| A1 | Một bounded fresh Gemini 3.5 CREATE hoàn tất proposal, explicit confirmation, Owner verification, readback, reload và archive; Playwright 1/1 PASS | Không đóng A1; S1/S2 owner-deferred và S3 security-pending; không production hoặc security PASS |
| A2 | Offline/scripted 24/24 case, final scoped unit evidence 302 assertions across 18 files và independent review không còn Critical/High trong phạm vi đã xem | Live/browser READ matrix chưa đạt. Fresh Ambiguity sau adapter fix gặp COUNT_TOKENS 400; GENERATE NOT_SENT. Các case còn lại không chạy sau stop rule |
| A3 | I3 deterministic APPEND guarded browser/Owner journey PASS; focused source/unit/type evidence và bounded independent reviews | Fresh CREATE có 2 GENERATE SETTLED + 1 UNKNOWN, không tới proposal/effect. I3 CLONE chưa verified live; Routing v1/model/project/capability qualification PARTIAL |
| A4 | Source/composition/recovery work implemented; focused unit/review evidence recorded in the A3-A5 ledger | Historical I4 remains UNKNOWN after HTTP 503. The latest bounded comparison follow-up is UNKNOWN after provider HTTP 503; successful Course reads are retained in the checkpoint, but there is no grounded comparison, correct selection, composition, confirmation, CLONE, or Owner-effect acceptance. Do not replay the UNKNOWN turn. |
| A5 | Ba Owner/browser edit operations và representative Gemini RENAME_TITLE journey PASS, receipt/readback/replay/reload trong approved Development scope | Chỉ là scoped technical PASS; full model matrix, production/security, human validation không được chứng minh |
| Final handoff experiment | Discovery grounded và hiển thị đúng candidates; comparison tiếp nối trở thành UNKNOWN do GENERATE 503. Reload giữ discovery/UNKNOWN, không gửi lại. Read-only metadata cho thấy COUNT đã settle, GENERATE UNKNOWN; reservation UNKNOWN được giữ | Không chọn nguồn hoặc chạy Agent CLONE sau UNKNOWN. Đây không phải A4 full acceptance |
| Native smoke độc lập | Preview → native create → Owner readback/reload PASS cho một fixture riêng | Không qua Agent/A4; không được dùng để lấp comparison/selection/confirmation gap |

Trong final handoff experiment, ledger ghi nhận 38 GENERATE / 39 COUNT_TOKENS trước đó cộng thêm 4 / 4, tổng 42 GENERATE / 43 COUNT_TOKENS trên envelope 48 / 64. Aggregate Redis quota chưa được đối chiếu. Đây là phép cộng các physical attempts đã ghi, không phải quota availability hiện tại. Không reset, refund hoặc replay UNKNOWN.

### IDs và journal của final handoff experiment

- Conversation 14fcf40b-2e53-4735-9d66-073ea9da9574; discovery turn 2977426a-a24b-4a31-887b-c69c01726fea trả kết quả grounded, nguồn/candidates gồm Python và Kỹ sư Dữ liệu.
- Comparison turn 3b873675-56f1-4980-b734-cb4250a988d4 trở thành UNKNOWN. Reload giữ nguyên discovery và UNKNOWN; UI không gửi lại. Không có Choose hoặc Agent CLONE sau UNKNOWN.
- Read-only AI metadata đối chiếu 8 attempt rows với journal: discovery có 3 COUNT_TOKENS và 3 GENERATE SETTLED; comparison có 1 COUNT_TOKENS SETTLED và 1 GENERATE UNKNOWN. Model gemini-3.5-flash-lite; hai project được giữ pin theo từng request, không đổi project cho UNKNOWN.
- Độc lập với Agent flow: native smoke plan e343cb5f-0355-48b1-bb31-8d7041ee7583, command bb6b9e1c-81e6-432c-b7ce-d8c77a23e3d6. Read-only Learning evidence lúc đó ghi plan ACTIVE revision 1, title “Agent v1 final native smoke 20261105”, source roadmap.data-engineer, 6 placements / 6 source origins và CREATE receipt cùng plan/revision. Không dùng native smoke để lấp A4.
- Current UI follow-up chỉ đọc lại conversation/plan nói trên; không tạo turn, action hoặc fixture mới. Screenshot 06/07/08 được liệt kê bên dưới. Unscoped Pacific-day counts không thay thế hoặc viết lại phép tính lịch sử 42/43 ở trên; current usage attribution và Redis capacity NOT VERIFIED, không có provider/runtime investigation tiếp theo trong freeze.

### Checks đã có trước finalization

Đây là các lượt scoped checks trước steering, không phải kết quả của inventory này và không cộng vào tổng 302 assertions của A2:

- AI capability/policy/quota: 3 files / 74 passed.
- Composition/continuity/recovery/tools: 4 files / 43 passed / 1 skipped.
- Learning structure/service/owner-context: 3 files / 82 passed.
- git diff --check exit 0 tại lượt đó; không full suite hoặc campaign.

### Proposal trong phiên bản plan-only trước — historical, không còn là task list

Phiên bản trước của file này đề xuất một lượt bounded A4 READ → Compare → exact Choose → native CLONE để PO duyệt; lượt đó không được thực hiện theo proposal. Proposal đặt giới hạn tối đa 2 READ turns, 6 GENERATE mới, một conversation/một CLONE, trong tổng envelope 48/64; giới hạn đó là điều kiện lịch sử của proposal, không phải quota hiện tại hoặc authorization gọi provider.

Các gate đã nêu trong proposal và vẫn giải thích verdict A4 PARTIAL:

1. Xác minh owner Development targets và target của process thật trước mutation; đọc journal/accounting và project/model eligibility trước provider dispatch. Không reset DB/quota, đổi key/model để né uncertainty hoặc dùng stack/database khác.
2. Dùng displayed source refs để so sánh và chọn đúng candidate; tạo native CLONE preview; reload preview; explicit confirm; xác nhận Owner receipt, independent readback, My Roadmap và reload cùng plan/revision. Restart có kiểm soát chỉ sau turn terminal SETTLED; đối chiếu journal trước/sau để chứng minh no-redispatch.
3. UNKNOWN hoặc lost ACK giữ original identity/pin/reservation; chỉ status/receipt lookup hợp lệ rồi dừng. Provider 503 không tự chứng minh schema defect và không cho phép retry/replacement. Wrong-target write, disclosure, duplicate effect, false success hoặc consent/confirmation bypass phải dừng nhánh và xác minh safe-off phía server.
4. Giữ screenshot cạnh assertion/Owner evidence; cleanup chỉ run-owned fixture qua owner lifecycle. Screenshot không thay journal, receipt hoặc readback. Không cleanup fixture lịch sử/UNKNOWN không do lượt hiện tại tạo.

Proposal này đã được thay thế bởi finalization/freeze hiện tại. Các gate trên là evidence boundary để giải thích limitation, không giao A4 sang A6 và không mở lại Agent implementation loop.

### Ảnh bàn giao đã có

Các ảnh là screenshot tại thời điểm chụp; ảnh không thay Owner receipt/readback hoặc provider journal.

| Ảnh | Nội dung | Giới hạn |
|---|---|---|
| ![Trước thao tác](evidence/agent-v1-final/01-before.png) | Entry/operator panel trước thao tác | Không chứng minh consent/loading đầy đủ |
| ![Sau discovery](evidence/agent-v1-final/02-after-read.png) | Grounded discovery và candidates | Không tự chứng minh toàn corpus hoặc case matrix |
| ![UNKNOWN sau reload](evidence/agent-v1-final/03-unknown-reload.png) | UNKNOWN được giữ sau reload | Không phải retry/recovery PASS |
| ![Native preview độc lập](evidence/agent-v1-final/04-native-preview.png) | Preview của native smoke | Không phải Agent/A4 preview |
| ![Native đã lưu và reload](evidence/agent-v1-final/05-native-saved-reload.png) | Native smoke Owner state sau reload | Không phải Agent/A4 acceptance |
| ![Current reload của UNKNOWN](evidence/agent-v1-final/06-prior-unknown-reload-current.png) | Fresh read-only UI reload của conversation 14fc…; hiển thị discovery, UNKNOWN turn 3b87… và thông báo không gửi lại | Không tạo turn mới; không chứng minh A4 recovery/CLONE |
| ![Current native My Roadmap](evidence/agent-v1-final/07-existing-native-my-roadmap-readback-current.png) | Fresh UI view của native-only plan e343… với 6 placements | Visual evidence; current Owner GET/readback được ghi riêng, nhưng plan không phải Agent/A4 effect |
| ![Current chat entry](evidence/agent-v1-final/08-chat-entry-current.png) | Chat entry sau login trong finalization | Không nhập prompt hoặc tạo turn; không phải Agent/provider acceptance |
| ![Chat entry trước bounded A4 READ](evidence/agent-v1-final/09-chat-entry-before-a4.png) | UI entry point trước yêu cầu READ công khai về Python trong lượt mới | Chỉ xác nhận trạng thái UI trước gửi; không chứng minh provider hoặc grounded result |
| ![A4 READ đang chờ](evidence/agent-v1-final/10-a4-read-python-pending.png) | UI progress trong lúc yêu cầu READ được xử lý | Visual state; không chứng minh provider settlement hay usage |
| ![A4 READ UNKNOWN](evidence/agent-v1-final/11-a4-read-python-unknown.png) | UI terminal UNKNOWN với thông báo không tự gửi lại | Không xác định nguyên nhân provider hoặc central accounting |
| ![A4 READ UNKNOWN sau reload](evidence/agent-v1-final/12-a4-read-python-reload-unknown.png) | Cùng conversation/UNKNOWN sau reload | Visual evidence; GET-only network observation riêng xác nhận reload không POST lượt mới |

Native smoke history ghi fixture ACTIVE cho PO. Finalization read-only check xác nhận lại cùng native-only plan qua Learning Owner GET 200: ACTIVE revision 1, source roadmap.data-engineer, 6 placements; original CREATE có replayed=false. Không tạo lại fixture hoặc operation. Đây là current Owner readback cho native smoke, không phải Agent/A4 effect proof.

## Limitation, security và safe-off

- **Security:** S1 shared Upstash credential và S2 effective Gateway/Auth signer-verifier pair còn OWNER DEFERRED / SECURITY PENDING. S3 exposed AI SERVICE_CLIENT_AUTH_KEYS map được xem là compromised; chưa có misuse evidence trong hồ sơ, nhưng chưa có remediation/rejection proof để claim resolved. Đây là security closure blocker. Không dùng kết quả S1/G-F cũ ở A0 §9.15.4 làm security PASS.
- **Provider uncertainty:** A3/A4/A2 UNKNOWN hoặc provider 503 được giữ nguyên journal/pin/reservation. Không retry, đổi project/model, tạo replacement hoặc sửa schema nếu chưa có bằng chứng NexEdu contract defect.
- **Boundary bắt buộc:** owner authorization, exact consent, input/schema validation, private/premium export policy, exact target/revision/confirmation, truthfulness, idempotency, UNKNOWN fencing, Vietnamese safe errors và no raw diagnostics trên UI/log.
- **Safe-off control hiện có:** NEXEDU_OPERATOR_ALLOW_APPLY=false chặn Operator apply; NEXEDU_OPERATOR_ENABLED=false chặn Operator mới. Chúng không tự chặn native CLONE; nếu Companion/A4/native selection không an toàn, phải tắt Companion và xác minh server selection/confirmation cũng chặn. AI_PROVIDER_DISPATCH_ENABLED=false là global provider stop, ảnh hưởng AI ngoài Agent; chỉ dùng nếu phạm vi incident cần. Tắt UI đơn thuần không chứng minh safe-off. Báo cáo này không khẳng định các control đang bật hoặc đã được runtime xác minh.
- **Hạn chế chức năng:** Media attachment column mismatch từng được ghi nhận; multimodal không được nghiệm thu trong Agent v1. Không sửa schema ngoài scope.
- **Human/product:** usefulness, learning effectiveness, real reviewer workload/SLA và willingness-to-pay là HUMAN VALIDATION PENDING; fixture, Agent review và technical PASS không thay thế human evidence.
- **Product acceptance:** R8/R9 floors và G1–G4 system gates trong Master Product Plan giữ nguyên. A0–A7 administrative closure không đóng R8/R9, G1 hoặc production acceptance.

Không có confirmed source defect mới từ các review được trích ở trên ngoài các finding đã sửa và ghi trong ledger. Điều đó không đồng nghĩa full security audit, model qualification hoặc toàn bộ runtime boundary đã PASS. Nếu fresh finalization run phát hiện wrong-target write, disclosure, duplicate effect, false success hoặc bypass confirmation, dừng nhánh bị ảnh hưởng và ghi SAFE-OFF/BLOCKED đúng phạm vi.

## Hướng dẫn trải nghiệm Development

Dùng normal Development runtime của checkout hiện tại: pnpm dev:services và pnpm dev:web (hoặc lệnh kết hợp đã có trong README). Mở http://localhost:3000/login?returnTo=%2Fmy-roadmaps%2Foperator và dùng Student development identity đã cấu hình; không ghi password/token vào handoff.

Luồng bounded để PO trải nghiệm: chấp nhận consent, tìm roadmap công khai, so sánh đúng tên đã hiển thị, chọn source/target rõ ràng, đọc preview, xác nhận riêng và kiểm tra My Roadmap/reload. A5 chỉ hỗ trợ ba operation trong bảng. Không nhập secret hoặc nội dung private/premium ngoài quyền export. Nếu trạng thái UNKNOWN, chỉ kiểm tra trạng thái/receipt hợp lệ; không gửi lại hoặc tạo replacement.

Runtime dùng cho các evidence lịch sử là normal Development của checkout, không reset database/quota hoặc dùng mock làm integration evidence. Trong finalization, Auth/Course/Learning/AI owner guards đều PASS read-only, Browser MCP mở route hiện có để đọc conversation và plan; không tạo turn, action, fixture hoặc provider call. Console ghi nhận 0 errors. Tại lúc handoff, existing Development services và Web còn chạy; Browser MCP đã đóng. Các temporary scripts/artifacts được dọn. Startup cũ có SSL/Node/TimeoutNegative warnings và Notification/Payment Kafka CreateTopics errors; không điều tra trong scope Agent và không claim các module đó integration PASS.

## Điều kiện acceptance và closure

| Quyết định | Điều kiện / trạng thái |
|---|---|
| Administrative closure A0–A7 | Có thể đóng quản lý scope với accepted limitations nếu PO chấp nhận rõ handoff cuối. Hiện chưa ghi nhận acceptance đó trong tài liệu này. Không nâng stage status hoặc claim blanket Technical PASS |
| A4 TECHNICAL PASS | Cần fresh Chat → READ → Compare → exact Choose → preview → explicit confirmation → Owner receipt/readback, cùng restart/reload/no-redispatch đúng boundary. UNKNOWN/503, native-only success hoặc reload-only không đủ |
| Scoped Technical PASS | Chỉ claim cho assertion/capability thực chạy trên đúng boundary. A5 bounded Development PASS còn hiệu lực; A0–A4 và routing matrix vẫn giữ verdict ở trên |
| Security PASS | Cần owner disposition/remediation cho S1/S2/S3, xác minh old credential rejection/trust chain và review đúng scope. Hiện SECURITY PENDING/BLOCKER; safe-off đơn lẻ không chứng minh credential exposure đã được xử lý |
| Production / R8 / R9 | Chưa được nghiệm thu hoặc authorize bởi finalization này |
| Human/product validation | HUMAN VALIDATION PENDING cho tiêu chí cần người thật |

Điều kiện A4 ở bảng trên giải thích vì sao verdict hiện tại là PARTIAL; không tạo work package hoặc backlog cho giai đoạn sau. A4 gap được trình bày như limitation để PO disposition.

### Prior read-only finalization execution — result (before the subsequent functional attempt)

This subsection preserves the earlier read-only checkpoint; its no-provider-call statements apply only to that checkpoint and are superseded for current status by the bounded A4 READ result below.

- **Source correction:** nhãn context bị mojibake trong services/learning-service/src/roadmap/personal-roadmap-structure.ts đã được sửa thành “Ghi chú bối cảnh”; production caller duy nhất được rà là PersonalRoadmapService.prepareAgentEdit. Regression hiện có được mở rộng để giữ nguyên toàn bộ chuỗi. Reviewer chạy pnpm.cmd exec vitest run test/roadmap/personal-roadmap-structure.test.ts từ services/learning-service: exit 0, 16/16 PASS. Đây là unit evidence cho output text; không có browser/screenshot mới và không thay thế live acceptance.
- **Read-only UI/Owner evidence:** Auth, Course, Learning và AI Development target guards PASS. Existing Owner GET returned HTTP 200. Learning readback for native-only plan e343cb5f-0355-48b1-bb31-8d7041ee7583 is ACTIVE revision 1, source roadmap.data-engineer, with 6 placements; its original CREATE receipt is replayed=false. Screenshot 06 reloads existing conversation 14fc… with discovery turn 2977… and UNKNOWN turn 3b87…; UI states it will not resend. Screenshot 07 shows the existing native-only plan; screenshot 08 shows chat entry. Browser console had 0 errors. No new turn, action, fixture or provider call occurred; these are read-only checks and do not constitute A4 acceptance.
- **Accounting/provider boundary:** no new provider experiment was run. Historical 42 GENERATE / 43 COUNT_TOKENS remains tied to the earlier handoff ledger and cannot be reconciled to current conversation scope or Redis capacity. A separate unscoped Pacific-day query showed 9 COUNT_TOKENS / 9 GENERATE attempts across two pools, including 6 settled GENERATE and 3 UNKNOWN; it is not a trustworthy remaining-budget calculation. Redis capacity and current usage attribution are NOT VERIFIED. The fresh provider branch was safely stopped before dispatch; no further provider call or runtime investigation is planned under this freeze.
- **Runtime closeout:** Auth/Course/Learning/AI Development guards passed read-only, existing Owner GET returned HTTP 200, and Learning readback confirmed the existing native-only plan remains ACTIVE at revision 1 with six placements. The normal existing Development services and Web remain running; Browser MCP is closed. Temporary scripts and artifacts were cleaned. These checks establish current UI/Owner state only; no provider capacity, full integration, A4 recovery or A4/A5 blanket acceptance is claimed.

### Bounded A4 READ attempt (2026-11-05)

- **Target and preflight:** same normal Development checkout at HEAD `a462c16dbadec2510d306cf03fd925c7e5fa36cc`, UI route `/my-roadmaps/operator`; Auth/Course/Learning/AI owner guards exited 0 against the same approved targets. AI target was the restricted pooler `ep-red-resonance-a1s78pyx` (project/branch null). Fresh AI `GET /capabilities` returned HTTP 200 with dispatch enabled and Companion/Operator Gemini profiles configured and enabled; the configured model was `gemini-3.5-flash-lite`. This capability response checks its capacity path through Redis but did not establish a numeric remaining quota.
- **Live READ:** one UI request for public catalog keyword Python was submitted; the request `POST .../:conversationId/turns` returned HTTP 202 and polling GETs returned HTTP 200. Conversation `2d5d8b30-883f-4740-a5f0-bad2acb02b22`, turn `f422936f-8879-4410-a28f-759bade43166`, reached terminal `UNKNOWN` after approximately 63 seconds. UI showed that the system would not resend this turn. The READ result is unaccepted; this is not a functional acceptance PASS. No automated test command or suite count was recorded for this single live UI attempt.
- The run stopped at the UNKNOWN boundary. No retry, replay, replacement request, project/model switch, comparison, choose, preview, confirmation, restart, native CLONE, or Owner effect was performed. The downstream A4 journey is NOT RUN. No General Chat/context smoke was run.
- **Reload and browser evidence:** after reload the conversation detail GET returned HTTP 200 and network observation found no `/turns` POST. Screenshot 12 shows the same UNKNOWN. Browser console contained error/warning entries; a safe scan found no raw provider, key, or stack markers. No fresh Owner readback was performed because no action/effect was reached. Browser was closed; existing Development services remain running; the conversation and UNKNOWN record were retained.
- **Provider/accounting boundary:** exact-turn reconciliation ran through `node scripts/with-development-database.mjs --service ai -- node services/ai-service/.codex-read-agent-attempts-20261105.mjs` (AI target guard and wrapper exit 0; temporary query script removed), against AI Development target `ep-red-resonance-a1s78pyx`, `neondb/public`. It matched **3 COUNT_TOKENS SETTLED; 3 GENERATE total**: DECIDE request `49cbae62-bcdd-8a98-a83c-d2c7d6427c2e` SETTLED (no safe decision object in stored payload); REFINE request `dcb5fa30-543f-8704-ae6b-36e7f486dfa3` SETTLED with sanitized READ decision and two `read_public_roadmap` calls; SYNTHESIZE request `91f9e4fb-f78c-8827-a5bd-c72d064718e7` UNKNOWN with safe reason `UNAVAILABLE`, linked GENERATE attempt `3b36149a-7865-485b-a9ec-e05b26b3c7d7` UNKNOWN / `GENERATE_TRANSIENT_SERVER_ERROR` / HTTP 503; COUNT_TOKENS record `6ac1036a-72cf-4d70-b453-0a9efb1a1c1a` SETTLED. `turn.result` is null, so READ page/tool execution results remain NOT VERIFIED. The UNKNOWN remains charged and was not retried. Adding these 3/3 attempts to the earlier 42/43 checkpoint yields **45 GENERATE /46 COUNT_TOKENS of 48/64 only if** the earlier checkpoint is complete and non-overlapping; this is conditional ledger arithmetic, not current Redis capacity or remaining quota. Attempt-level provider `UNAVAILABLE` is verified; aggregate Redis/current capacity remains **NOT VERIFIED**. No broad/day/all-time query is substituted.
- No new source defect was proven by this run. Overall A4 remains **DEVELOPMENT COMPLETE / LIVE ACCEPTANCE PARTIAL**; the scoped READ attempt itself is **UNKNOWN / NOT ACCEPTED**. Security remains **PENDING/BLOCKER**, human validation remains **PENDING**, and administrative closure remains pending explicit PO acceptance of the listed limitations. No A6/A7 backlog, follow-up Agent run, or additional provider call is opened.

### Bounded post-UNKNOWN repair and Development diagnostics (2026-11-05)

This follow-up preserves the original A4 UNKNOWN and does not reopen an Agent stage. The current bounded live flow is separately authorized and is not a replay of that historical turn.

- **Source defect and repair:** `executeReadTurn` persists each successful, schema-validated READ observation into the existing `readCheckpoint` before SYNTHESIZE. When the later GENERATE became UNKNOWN, `finish()` then set both `result` and `input` to database NULL, erasing that checkpoint. The post-run row had `turn.result = null`; the attempt's READ page results are therefore unrecoverable and remain NOT VERIFIED. The minimal repair retains only `storedReadCheckpoint(turn.result)` when the terminal status is UNKNOWN and the existing `payloadExpiresAt` has not passed. It continues clearing input and cancel receipt, keeps UNKNOWN/reason/usage journal unchanged, does not expose a result through the UNKNOWN turn projection, and leaves existing expiry/deletion clearing in place. No replay, retry, project/model switch, answer synthesis, API/DTO, migration, or new recovery path was added.
- **Focused TDD and verification:** the targeted regression first failed because UNKNOWN finalization nulled `result` (RED: 1 failed, 49 filtered). The existing Companion READ test file then passed **50/50, 0 skipped**, exit 0 with `pnpm exec vitest run test/learning-companion/companion-read.test.ts --no-file-parallelism` from `services/ai-service`. `pnpm exec tsc --noEmit` from the same service exited 0; targeted `git diff --check` exited 0. This is unit/source verification with the existing local test harness, not provider, browser, or integration acceptance. The full service suite was not run.
- **Independent review and browser boundary:** the scoped review confirmed that the checkpoint passes the existing bounded READ-state validator, UNKNOWN remains unprojected as an answer, and expiry/deletion still clear payload. No source-level must-fix was reported. The updated source was loaded for the bounded browser run below, which remains PARTIAL / NOT ACCEPTED.
- **Login diagnostic chronology:** the first browser UI submission failed before `pnpm.cmd dev:seed:accounts`; seeding then exited 0, and a second submission of the same configured identity values also failed. Live diagnostics report four Next server-action `/login` POST entries returning HTTP 200, with the UI showing its generic invalid-credentials message. The identity values were read privately from root `.env`; a boolean-only check confirmed the PowerShell-read values matched Node `parseEnv` and that no process override was set. The raw form payload and server-action response body were not inspected, so the submitted bytes and precise historical Auth rejection reason are unknown.
- **Auth target and request path checks:** a guarded read-only Auth Development DB/Redis diagnostic exited 0 and found one case-insensitive email match for the canonical Student identity, matching canonical ID, `STUDENT` / `ACTIVE`, password hash matching the configured Development value, `CREDENTIALS` source, and `legacyAuthAllowed=true`. At that check, the login-failure counter was 2 with a 392-second TTL and one recent `AUTH_LOGIN_FAILURE` diagnostic; this was before the succeeding direct login. Runtime review found no Auth database URL process overrides; Auth loads `services/auth-service/.env`, the same file used by the seed target guard. Current Web config points server/public Gateway traffic to loopback port 8000 with `/auth`; Kong maps `/auth` to the Auth service on port 3001 with path stripping; direct Auth and Kong `/auth/readyz` both returned safe HTTP 200 readiness responses. These checks establish the current configured path, not the route/body of the earlier failed server actions.
- **Direct Gateway check:** one direct `GATEWAY_URL/auth/login` request using the current configured stable Student identity returned HTTP 200, envelope code 200, `success=true`, and a `trace_id`. The summary output omitted all token values and the request body. This normal Development login created one short-lived session; it did not change learner/business data. The successful current request confirms that the current seeded credentials work through Gateway → Auth, but does not identify why the earlier server-action submissions failed. At this diagnostic checkpoint, no further login request or routing change had been made; the subsequent UI login is part of the separately authorized live flow below.
- **First fresh live flow after the checkpoint repair (separate from the historical A4 UNKNOWN):** after UI login, one new public READ request was submitted from `/my-roadmaps/operator`. The request asked for a keyword search on Python and both the Python and Kỹ sư Dữ liệu roadmaps, without creating or changing data. Conversation `4f6f6180-4008-42c6-ba61-55f7619453d1`, turn `1f5dd39c-67bb-48f8-90f8-e3b1918635cf`, ended `FAILED / PROVIDER_RESPONSE_INVALID`; the UI showed its safe fallback. Reload returned the same failure and made no second turn POST. Screenshots 13–17 in `evidence/agent-v1-final/` record chat entry, consent, pending state, failure, and failure after reload. No answer, candidates, composition, or Owner write was produced.
- **Root cause of the fresh failure:** the exact settled DECIDE call searched with `{query: "Python", kind: "ROLE_BASED"}` (limit omitted, so the schema default applied). The settled REFINE decision then requested `read_public_roadmap` for `roadmap.python` and `roadmap.data-engineer`, each with limit 10. Both IDs were distinct and structurally valid, but `roadmap.python` is Skill-based and was not among the Role-based search's displayed refs. The service correctly rejected the unobserved detail before dispatching a detail read or making a SYNTHESIZE request; the search filter and later READ decision were inconsistent. Two COUNT_TOKENS and two GENERATE attempts settled through Gemini `gemini-3.5-flash-lite`; DECIDE used the configured `project-1` alias and REFINE used `project-2`, with the provider result matching each request's project. No routing snapshot or qualification pin was recorded. A current public Course search for Python returns both requested IDs and other matches, but the failed turn's search observations and original snapshot fingerprint were erased, so that current response does not prove the historical candidate set.
- **Repair for the failure and retained evidence:** the public search tool description now directs broad keyword/all-match requests to omit `kind` unless the learner explicitly restricts results to one type; explicit single-type filters remain supported. Finalization now retains only the existing schema-validated READ checkpoint for terminal UNKNOWN or FAILED/PROVIDER_RESPONSE_INVALID while the existing payload TTL is live. FAILED status/reason remain unchanged, input is not repurposed, the API projection still hides the checkpoint for non-COMPLETED turns, and there is no answer synthesis, replay, or retry. Existing TTL and deletion cleanup remain in force. The prior successful READ checkpoint regression remains in the same test file.
- **Focused verification for this repair:** the regression for a Role-based Python search followed by an unobserved Python Skill detail first failed because finalization cleared `result`; it passed after the retention change. The existing Companion READ file passed **51/51**, the Companion provider file passed **29/29**, `pnpm exec tsc --noEmit` exited 0, and targeted `git diff --check` exited 0 (Git emitted only LF-to-CRLF notices). An independent source review reported no must-fix; runtime watch confirms the service loaded the updated source. This is targeted unit/type/source evidence, not live acceptance.
- **Second fresh live attempt after broad-filter guidance:** one new READ request asked for public Python and Data Engineer roadmaps, with no changes. Conversation `e57cefd0-c285-46cb-8238-88b40f11cb49`, turn `29b15787-e2a6-4fbb-a7a3-b6f07b95557d`, ended `FAILED / PROVIDER_RESPONSE_INVALID`. Reload preserved the failure and sent no second turn POST. Screenshots 20 and 21 in `evidence/agent-v1-final/` show the failed turn and reload. No result, candidates, composition, Owner read, or write was produced.
- **Exact cause of the second fresh failure:** the only provider phase was settled `DECIDE`. Its initial `read_roadmaps` call contained two separate `search_public_roadmaps` calls, for `{query: "Python"}` and `{query: "Data Engineer"}`. The initial declaration allowed up to two calls, while the service invariant permits at most one distinct search query per read turn; `executeReadTurn` correctly rejected the batch before owner-tool execution, checkpoint creation, or synthesis. COUNT_TOKENS and GENERATE settled through `gemini-3.5-flash-lite` on the configured `project-1` alias. No retry, project switch, detail read, or SYNTHESIZE request occurred.
- **Minimal contract repair:** the initial Companion `read_roadmaps` declaration now allows one call (`calls.maxItems: 1`) and both its schema description and system instruction tell the model to issue one broad search and wait for results before follow-up reads. Dynamic REFINE declarations still allow up to two calls when the service exposes observed detail tools; the server continues to restrict those tools to observed refs. The one-distinct-search invariant, observed-reference validation, tool execution, and failure handling are unchanged.
- **Focused source verification:** the checkpoint-retention regression and the initial single-search declaration regression were both RED before their respective fixes. The final focused files passed **80/80 total, 0 skipped** (`companion-provider.test.ts` 29/29; `companion-read.test.ts` 51/51). `pnpm.cmd --filter @lms/ai-service exec tsc --noEmit` exited 0 and `git diff --check` exited 0. Independent source review reported no must-fix, and runtime confirmed the repaired source was loaded. Verification ran on checkout HEAD `bb618a8` with a dirty working tree; no commit was made. This is focused unit/type/source and bounded runtime evidence, not a full suite, model-routing matrix, production, or blanket A4 PASS.
- **Post-repair live READ, first turn:** conversation `669a5f08-b12f-4e08-828f-65f5f6b16c91`, turn `fa1d50c1-4ed6-4fd9-ab39-2affc8b67f48`, completed as `GEMINI / GENERAL`. DECIDE used one public search with query `Python`, no `kind`, on project-2; Course returned seven candidates including `roadmap.python` and `roadmap.data-engineer`. REFINE on project-1 read `roadmap.ai-ml-engineer` and `roadmap.data-analyst` instead. SYNTHESIZE on project-2 stopped. The answer had one GENERAL block and zero citation refs; no composition was created. BFF showed the seven candidate IDs, but screenshot 24's UI did not display the candidate list or source links, and the model did not return a grounded answer for the requested pair. No learner selection, preview, or Owner write occurred.
- **Follow-up READ/compare turn:** same conversation, turn `f1de2d13-d07a-4053-a983-918d0b23327d`, ended `UNKNOWN / UNKNOWN_OUTCOME`. DECIDE on project-1 requested two exact detail reads, `roadmap.python` and `roadmap.data-engineer`; both Course observations were `OK`. The retained source search observation is `OK` and contains seven candidates. REFINE counted 4,298 input tokens on project-2, then GENERATE ended with typed outcome `GENERATE_TRANSIENT_SERVER_ERROR_503`; dispatch is UNKNOWN, with no response payload. The request journal has no later phase or project retry. This is provider HTTP 503 evidence, not quota-exhaustion or remaining-capacity evidence.
- **Checkpoint and reload boundary:** the turn's backend result retains the schema-validated readState: successful search and both successful detail observations, exact refs, and context state. The UNKNOWN projection still withholds the answer/checkpoint from the client; BFF GET after reload still reports two turns (first COMPLETED/GENERAL, second UNKNOWN), with zero `/turns` POST after reload. This verifies checkpoint preservation without replay or answer synthesis. Screenshots 22-27 record consent, READ pending, GENERAL clarification UI, comparison pending, UNKNOWN, and UNKNOWN after reload. Screenshots 26 and 27 are identical error-state crops; BFF GET and the guarded journal, not the image, provide persisted-state evidence. Safe console scan found two message lines and no secret/token/password, stack, or raw-provider markers; a full UI surface scan was not run.
- **Remaining A4 gates:** no grounded comparison for the requested Python and Data Engineer pair, no successful answer, composition, learner selection, preview, explicit confirmation, CLONE, Learning receipt, or post-write Owner readback was reached. There was no Owner mutation. Earlier native smoke evidence is a separate native-only fixture and does not fill this Agent/A4 gap. Only `gemini-3.5-flash-lite` was exercised across project aliases 1 and 2; this does not qualify a routing/model matrix. Keep A4 **PARTIAL / NOT ACCEPTED**. The latest UNKNOWN cannot be resolved by another authorization or replay; reconcile any existing provider/turn result first. No further provider attempt is planned in this handoff.
- **Observed routing scope:** the two configured Gemini project aliases both received actual requests during the bounded conversation. The legacy `agentRoutingEnabled` flag was unset/false and per-project routing eligibility was absent; project keys were present, but only `gemini-3.5-flash-lite` was exercised. This does not establish a routing/qualification matrix or remaining quota, and the HTTP 503 is not evidence of quota exhaustion.
- **Runtime readiness snapshot:** Auth, Course, Payment, Media, Notification, Learning, and AI direct `/readyz` checks returned HTTP 200, code 200, `ready=true`; Kong `/auth/readyz` and Web `/login` returned HTTP 200. Existing Development services and Web remain running; none was restarted. The live agent closed Browser MCP. Readiness does not establish provider capacity or remaining quota.
- **PO review reference (no new provider request authorized):** current local Web route is `http://localhost:3000/my-roadmaps/operator`; the recorded conversation is `669a5f08-b12f-4e08-828f-65f5f6b16c91`. Reuse the stable Student Development identity through root `.env` keys `E2E_STUDENT_FREE_EMAIL` and `E2E_PASSWORD`; no values or credentials are included here. Read-only prompt template: “Tra cứu danh mục lộ trình công khai của NexEdu theo chủ đề Python, bao gồm cả lộ trình kỹ năng Python và lộ trình nghề nghiệp Kỹ sư Dữ liệu. Hiển thị hai lộ trình này và tóm tắt phạm vi của mỗi lộ trình. Chỉ dùng dữ liệu công khai; chưa so sánh, chọn, sao chép hoặc thay đổi lộ trình.” Follow-up template: “So sánh hai lộ trình ‘Python’ và ‘Kỹ sư Dữ liệu’ về phạm vi, thứ tự học và mức phù hợp cho người mới bắt đầu hướng tới nghề Data Engineer. Chưa chọn, sao chép hoặc thay đổi dữ liệu.” The current conversation already has an UNKNOWN turn; inspect it read-only and stop there. Never replay or continue the UNKNOWN action, and do not treat separate approval as clearing its uncertainty.

### Current live screenshots

| Screenshot | Evidence and limit |
|---|---|
| ![13 - chat entry](evidence/agent-v1-final/13-live-chat-entry.png) | Entry state before the fresh READ; no provider result. |
| ![14 - consent](evidence/agent-v1-final/14-vietnamese-consent.png) | Explicit Gemini consent dialog. |
| ![15 - READ pending](evidence/agent-v1-final/15-vietnamese-read-pending.png) | Earlier bounded READ pending state. |
| ![16 - first failure](evidence/agent-v1-final/16-vietnamese-read-failed.png) | First fresh turn's safe error UI; BFF/journal establish state. |
| ![17 - first failure after reload](evidence/agent-v1-final/17-vietnamese-read-failed-reload.png) | Reloaded first failure; network observation found no new turn POST. |
| [18 - current Python catalog BFF](evidence/agent-v1-final/18-current-python-catalog-bff.png) | Read-only catalog view; not the failed turn's historical snapshot. |
| ![19 - mixed search consent](evidence/agent-v1-final/19-mixed-search-consent.png) | Consent for the second fresh attempt. |
| ![20 - mixed search failure](evidence/agent-v1-final/20-mixed-read-failed.png) | Second fresh turn's error UI; journal shows two initial searches. |
| ![21 - mixed search failure after reload](evidence/agent-v1-final/21-mixed-read-failed-reload.png) | Reloaded failure; no second turn POST. |
| ![22 - final READ consent](evidence/agent-v1-final/22-single-keyword-consent.png) | Consent for the final bounded conversation. |
| ![23 - final READ pending](evidence/agent-v1-final/23-single-keyword-read-pending.png) | Final conversation's initial READ pending state. |
| ![24 - GENERAL response](evidence/agent-v1-final/24-single-keyword-read-general.png) | GENERAL clarification UI; it does not show the seven BFF candidate IDs. |
| ![25 - comparison pending](evidence/agent-v1-final/25-context-compare-pending.png) | Follow-up comparison pending state. |
| ![26 - comparison UNKNOWN](evidence/agent-v1-final/26-context-compare-unknown.png) | UNKNOWN error crop; no persisted-state proof by itself. |
| ![27 - comparison UNKNOWN after reload](evidence/agent-v1-final/27-context-compare-unknown-reload.png) | Same crop as 26; BFF GET plus zero post-reload turn POST establish reload state. |

## Nguồn status và evidence

- [Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md) — product direction, canonical model, phase status và authority duy nhất.
- [Agent Architecture Standards](NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md) — invariants và PO Multi-Project Capacity.
- [Agent Audit & Development Master Plan](NEXEDU-AGENT-AUDIT-AND-DEVELOPMENT-MASTER-PLAN.md) — A0–A7 architecture/evidence map.
- [A0 execution/closure ledger](implementation/A0-IMPLEMENTATION-PLAN.md#916-po-development-closure--2026-11-03).
- [A1/A2 implementation and live ledger](implementation/A1-A2-HARNESS-AND-READ-IMPLEMENTATION-PLAN.md).
- [A3–A5 implementation and final dispositions](implementation/A3-A5-UNIFIED-AGENT-IMPLEMENTATION-PLAN.md).
- [Agent docs index](README.md) and [AI Service module ownership](../../services/ai-service/README.md).

Các ledger giữ chronology, errors, UNKNOWNs, receipts, source diffs và test/runtime evidence nguyên trạng. Khi có final PO disposition, chỉ cập nhật banner/status/link một lần trong handoff cùng các authority/supporting docs được chỉ định; không viết lại history hoặc xóa evidence. Không tạo plan, phase hay backlog Agent song song.



## Final E2E campaign 2026-11-06

**Phạm vi:** một campaign Development duy nhất, chạy qua UI thật (Browser MCP) trên checkout hiện tại, model runtime `gemini-3.5-flash-lite` theo profile PO đã duyệt (không đổi sang 3.8/3.6). Technical/development evidence; **không** phải human validation, production, security hay model-matrix qualification.

### Root cause đã sửa (finding của Codex)

Yêu cầu "tìm Python và Kỹ sư Dữ liệu" bị model ghép thành một query `Python Kỹ sư Dữ liệu`; matcher yêu cầu nguyên cụm nằm trong một field nên trả `NO_MATCH`. Sửa gốc, không hardcode tên:

| Thay đổi | File |
|---|---|
| `resolveRoadmapSearchTargets`, `roadmapIdentityPhrases`, `hasRoadmapSearchWholePhrase`, `normalizeRoadmapSearchPhrase`: tách query thành nhiều target theo cụm identity thật của từng roadmap (title/alias/id), mỗi target match độc lập; một tên vẫn match như cũ | [roadmap.ts](../../packages/types/src/roadmap.ts) |
| Public catalog search dùng resolver trên | [course-public.client.ts](../../services/ai-service/src/integrations/course/course-public.client.ts) |
| Owned-roadmap search (`search_owned_roadmaps`) dùng cùng resolver | [personal-roadmap.service.ts](../../services/learning-service/src/roadmap/personal-roadmap.service.ts) |
| Continuity: alias trong ngoặc của title và liên từ "và" khi so sánh | [companion-read-continuity.ts](../../services/ai-service/src/learning-companion/companion-read-continuity.ts) |
| Gemini lặp lại passage `refId` UUID trong `answer.text`; UUID bị loại khỏi `modelNarrative` hiển thị, `citationRefs` và checkpoint/hash giữ nguyên | [companion.service.ts](../../services/ai-service/src/learning-companion/companion.service.ts) |
| Thẻ tiến độ composition hiển thị "Đã hoàn tất" khi và chỉ khi có RECEIPT clone khớp nguồn đã chọn (sau Owner readback) — trước đó kẹt "Chờ bạn xác nhận" sau khi đã lưu | [learning-companion-panel.tsx](../../apps/web-client/src/components/roadmap/personal/operator/learning-companion-panel.tsx) |

### Hành trình thực tế (conversation `86882753-79d2-4ad4-84bf-db7b488cb467`, actor stable Development Student)

| Bước | Kết quả | Evidence |
|---|---|---|
| 1 READ | PASS — tìm đúng `roadmap.python` và `roadmap.data-engineer`, đọc detail cả hai, giải thích phạm vi tiếng Việt, citation [1][2] mở đúng nguồn. 3 GENERATE / 3 COUNT_TOKENS | ảnh 01, 02 |
| 2 COMPARE | PASS — so sánh từ observation đã đọc (nền tảng chung "Nền tảng Python", phạm vi, thứ tự). 1 GENERATE / 1 COUNT_TOKENS, không đọc lại Owner | ảnh 03 |
| 3 SELECT | PASS — chọn `Kỹ sư Dữ liệu` bằng nút gắn conversation/turn/composition revision/displayedSetFingerprint; 0 GENERATE | ảnh 04 |
| 4 PREVIEW | PASS — "4 giai đoạn và 6 môn học chuẩn", chưa có dữ liệu lưu | ảnh 05 |
| 5 CONFIRM | PASS — đặt tên "Kỹ sư Dữ liệu — Lộ trình cá nhân", xác nhận rõ ràng một lần | ảnh 06 |
| 6 CLONE | PASS — native CLONE, proposal `e2cf0306-2bce-4066-b358-518744a5a72d` CONFIRMED, command `d96a69f9-c996-4728-99bd-f9843e2e7505`, plan `0185e2d3-607b-48d8-9c1a-6cd52a4d5077` revision 1, `replayed=false`. Replay cùng `commandId`: HTTP 200, cùng plan/revision, `replayed=true` | ảnh 07 |
| 7 VERIFY | PASS — receipt COMMITTED, readback COMPLETE (committed = current revision 1); plan ACTIVE, source `roadmap.data-engineer`, 4 groups / 6 placements đúng 6 Item canonical; chỉ **một** plan mang tiêu đề đó sau replay (không trùng); My Roadmap mở được sau reload | ảnh 08 |

Ảnh nằm trong [evidence/agent-v1-final/](evidence/agent-v1-final/): `2026-11-06-e2e-01-assistant-ready.png` … `2026-11-06-e2e-08-my-roadmap-owner-readback.png`. Console Browser: 0 error; không raw error/stack/UUID nội bộ trong narrative hiển thị.

### Accounting của campaign

Codex turn lỗi (`2cc41f17…`/`df77d281…`): 2 GENERATE / 2 COUNT_TOKENS, đã settled, 0 UNKNOWN. Campaign này: READ 3/3 + COMPARE 1/1 + các bước SELECT–VERIFY 0/0 (native lane, không gọi LLM). **Tổng 6 GENERATE / 6 COUNT_TOKENS** trên ceiling 12/16; 0 UNKNOWN, không replay, không reset quota, không có 503 trong campaign. Redis capacity hiện tại vẫn NOT VERIFIED (không dùng phép cộng này làm remaining-quota).

### Verification (focused, không chạy full suite)

| Lệnh (từ repo root) | Kết quả |
|---|---|
| `pnpm.cmd --filter @lms/ai-service exec vitest run test/learning-companion/companion-read.test.ts test/learning-companion/companion-read-continuity.test.ts --no-file-parallelism` | exit 0, 77/77, 0 skipped (đã gồm regression multi-target, thứ tự khác nhau, không tìm thấy, một tên; fixture thêm echo refId inline) |
| `pnpm.cmd --filter web-client exec vitest run --config vitest.config.ts src/components/roadmap/personal/operator/learning-companion-panel.continuity.test.tsx` | exit 0, 16/16, 0 skipped |
| `pnpm.cmd --filter @lms/ai-service exec tsc --noEmit` | exit 0 |
| `pnpm.cmd --filter web-client exec tsc --noEmit` | chỉ lỗi trong file sinh `.next/dev/types/validator.ts` (artifact của dev server đang chạy), không lỗi source; chưa claim PASS cho Web typecheck |

Unit/regression PASS không thay cho E2E; E2E PASS ở trên là bằng chứng độc lập trên Development target thật. Sandbox của công cụ không truy cập được Node trong Program Files nên các lệnh test chạy ở execution context có quyền, cùng checkout/DB target.

### Phân loại trạng thái

| Hạng mục | Trạng thái |
|---|---|
| Multi-target discovery (Python + Kỹ sư Dữ liệu) live | **PASS** |
| READ → Compare grounded, tiếng Việt, citations | **PASS** (chấm bởi người đọc transcript; không phải human validation) |
| Select → Preview → Confirm → native CLONE → Owner receipt/readback, idempotent replay | **PASS** |
| W1–W4 regression (types, AI read/continuity, web panel) | **PASS** (focused) |
| Provider 503/UNKNOWN recovery trên runtime | **NOT VERIFIED** live trong campaign này (503 không xảy ra); chỉ có regression/source evidence |
| Routing v1 3.8→3.6 / A-B qualification | **SAFE-OFF / NOT VERIFIED** — runtime giữ profile 3.5 Flash-Lite đã duyệt |
| Web `tsc --noEmit` | **PARTIAL** — chỉ bị artifact `.next` |
| Security S1/S2/S3, production, R8/R9 | **PENDING** (không đổi) |
| Human/product validation | **HUMAN VALIDATION PENDING** |

### Giới hạn còn lại và hạng mục đóng băng

- Một campaign, một conversation, một model profile; không chứng minh độ phủ model/câu hỏi.
- Narrative của model vẫn do Gemini 3.5 Flash-Lite sinh; chất lượng chưa được người thật đánh giá.
- Đóng băng, chuyển tương lai (không thuộc v1): qualification Routing v1/3.8/3.6, observability trace async đầy đủ, partial-UNKNOWN safe projection, long-term memory, A8/A9.

### Đề xuất đóng

Đề xuất PO nhận **scoped functional technical closure** cho Agent Core v1 (Development): hành trình đầy đủ đã chạy thật với Owner receipt/readback. Security/production/human validation giữ PENDING và không bị đóng bởi tài liệu này. Sau closure, freeze Agent feature work và chuyển trọng tâm về G1–G4 theo [Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md). Dữ liệu Development do campaign tạo (plan `0185e2d3…`) được giữ làm evidence; chưa archive.

### Independent review (Gemini Flash subagent, read-only)

Findings và disposition: **fixed** — UI composition progress chỉ báo hoàn tất khi receipt khớp chính xác nguồn đã chọn (bỏ nhánh thiếu sourceRoadmapId); so sánh tiếng Việt chấp nhận liên từ ới. Sau sửa: AI 77/77, Web 16/16 (focused). **Accepted limitations (không phải regression của v1, không có title catalog hiện tại kích hoạt):** (1) title roadmap chứa liên từ à kèm tiền tố hội thoại có thể bị tách nhầm trong fallback split ([roadmap.ts](../../packages/types/src/roadmap.ts)) — kết quả là target dư/không match chứ không ghi sai dữ liệu; (2) search_owned_roadmaps giải target trên trang 100 dòng hiện tại; (3) stripInlinePassageRefIds giữ nguyên text khi block chỉ gồm trích dẫn (tránh block rỗng, hiếm). Không có finding P0; không phát hiện ReDoS. Review do model Flash theo yêu cầu PO là Gemini 3.8 Flash High-equivalent tier; không dùng Sonnet cho subagent.

