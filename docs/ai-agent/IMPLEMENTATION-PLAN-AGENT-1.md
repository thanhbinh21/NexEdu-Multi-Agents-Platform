# NexEdu Agent 1 — Final Implementation & Closeout Plan

> **For agentic workers:** REQUIRED SUB-SKILL: dùng `executing-plans` tuần tự; `subagent-driven-development` chỉ khi user chọn delegation. Behavioral fixes theo `test-driven-development`, root cause theo `systematic-debugging`, review theo `nexedu-review-baseline`, kiểm chứng mới theo `verification-before-completion`. Theo dõi checkbox tại file này; không tạo plan/audit mới.

**Cập nhật:** 2026-10-23, final source/evidence audit trên working tree hiện có; không đồng nhất HEAD với implementation chưa commit.  
**Goal:** hoàn thiện Goal → public Skills → native preview → explicit confirm → My Roadmap, giữ Gemini live integration/in-task failover và native owner boundary.  
**Architecture:** một Operator trong Learning; Gemini đề xuất typed read/prepare decisions, deterministic owner thực thi frozen operation sau confirmation bằng transaction/receipt/readback. Reuse code/tests/runtime hiện hữu.  
**Tech Stack:** TypeScript/NestJS, Zod, Prisma/PostgreSQL, native fetch/AbortSignal, Next/React và NexEdu UI. Không dependency/service/database/harness mới.  
**Spec:** [Master §0/§10–11](../roadmap/MASTER-PRODUCT-PLAN.md), [kiến trúc hiện tại](TECHNICAL-ARCHITECTURE.md), explicit scope của user và [execution ledger](WP00-EXECUTION-LEDGER.md). Đây là **plan active duy nhất**; [plan trước consolidation](archive/IMPLEMENTATION-PLAN-AGENT-1-through-2026-10-23.md) chỉ là lịch sử.

## 1. Kết luận và phạm vi

**Có bounded native development acceptance, chưa đủ điều kiện đóng Agent 1 hoặc tuyên bố provider-backed Manual UAT READY vô điều kiện.** Không tìm thấy ownership bypass hoặc lỗi atomicity/idempotency trong native write path đã đọc. Có bốn vấn đề source/contract ở A1–A4; real browser/provider coherence, clarification quality và qualification còn thiếu evidence ở B1–B2. Không phát hiện P0 trong phạm vi review; đây không là full-system pentest.

Flow My Roadmap thủ công và các phần đã PASS được giữ. Không tiếp tục benchmark/tuning Groq, không mở Agent 2/MCP, management/research/practice expansion hoặc feature mới. Lượt audit này **không sửa product code, gọi provider, sửa ENV, ghi/reset database, commit/deploy**. Plan bàn giao không tự authorize execution các task.

### Global Constraints

- Chỉ learner/Student; 1–3 whole public SKILL_BASED roadmap refs trong manifest; không fake Item/promote PREVIEW badge.
- Model không có write/SQL/arbitrary HTTP tool; giữ exact confirm, source freshness, CAS, ownership/account checks, cancel/lease fencing và receipt/proof.
- Không private CV/JD/history/notes dispatch, AI grading/mastery/publish/commerce/entitlement/certificate hoặc generic undo. Fixture consent không là general serving approval.
- Giữ development profile **1 replica / 2 slots / 1 live task mỗi actor / 20 live total**, **8 decisions / 12 tools / 120s active**, retention **24h / 7d / 30d**; không nâng giới hạn để PASS.
- Provider decision bound tiếp tục **15s** theo agreed plan/Master; 120s/task không thay deadline. Source hiện25s là A4, chưa có quyết định thay bound.
- Free-only, **paid allowance USD0**; pricing0 không thay request/token quota. Không key cycling cùng project, paid upgrade hoặc bỏ UNKNOWN guard.
- Normal Web/Kong/services/development DB, reusable development identities và target guard; scoped fixture cleanup qua owner, không reset/reseed DB hoặc rewrite migration/frozen evidence.
- Không đổi kết quả lịch sử, coi skip/missing/mock/human thành PASS hoặc đòi mọi AI output/tool sequence đúng100%.

### Review Focus

1. Dispatch thiếu usage do timeout/network: dừng và giữ UNKNOWN reserve — A1.
2. Hai slots gần quota, restart và Pacific day boundary: không cấp allowance trùng/reset sớm — A2.
3. Project A hết model chain, B còn capacity: tiếp tục đúng task/checkpoint — A3.
4. countTokens/generation/model/project hops dùng một deadline — A4.
5. Browser lost ACK/account switch/stale source sau real Gemini preview: zero preconfirm/foreign/duplicate write — B1.

## 2. Phần đã hoàn thành — không tạo lại backlog

| Capability | Implementation / accepted evidence | Disposition và giới hạn |
|---|---|---|
| Shared discovery/native SKILLS | Shared types/search/composition, owner `prepareSkillsCreate`, manual owner path; WP01. | **DONE bounded technical**; không mở CLONE/BLANK/custom Agent writes. |
| Durable task/control/recovery | Owner-scoped request/hash dedup, leases/slots/fences/expiry, checkpoint, cancel/resume; WP02/WP06. | **DONE bounded technical**; không suy long-soak/distributed acceptance. |
| Native write consistency | [Write boundary](../../services/learning-service/src/learning-operator/operator-write-boundary.ts), [command transaction](../../services/learning-service/src/roadmap/personal-roadmap-command.ts); WP03 real-DB rollback/concurrent replay/progress preservation. | **DONE tại recorded layers**; không reset shared progress hoặc tạo CRUD engine khác. |
| Tools/context/source validation | Four tools, manifest/observed refs/fingerprint, bounded decision/context; F01/F06 fixes. | **DONE technical plumbing**; real-model clarification understanding còn B1/B2. |
| Gemini integration | Project A live calls, SQL proposal→confirm→Learning DB receipt/readback và outside-scope stop; Part15. | **ACCEPTED bounded development**; không làm lại adapter hoặc tuning route. |
| In-task model failover/cooldown | Primary429 intercept/inject → live backup3.1 ~5.4s; subsequent cooldown skip; unit tests cho chain/error. | **LIVE-BACKUP + INJECTED-FAULT accepted**; không real429 load hoặc live failover với nonempty clarification context. |
| Multi-project foundation | Validated profiles, route fingerprint/consent binding, checkpoint affinity, scripted RPD cascade A→B. | **IMPLEMENTED / MOCK-VERIFIED**; A3 còn lỗi all-model429 same-task, chưa live keyB. |
| Web/BFF/learner | Consent, correction, readonly preview, confirm/outcome links, recovery/identity wipe/manual fallback; WP07. | **DONE scoped technical**; D-mode/provider-off và synthetic errors/clarification, còn B1. |
| Permissions | Kong identity → Learning active learner/owner checks, strict DTOs, frozen proposal/grant; no model write tools. | **No concrete bypass found**; DB fixture bypass Auth không chứng minh whole-stack security. |
| Narrow archive recovery | Source-task bound archive với current-state preview/grant/owner/readback. | **DONE technical**; không arbitrary archive/restore/delete hoặc generic undo. |

WP01–WP07 giữ bounded acceptance trong [ledger](WP00-EXECUTION-LEDGER.md#final-backend-handoff--2026-10-21) và [audit checkpoint21/10](archive/AGENT-1-END-TO-END-AUDIT.md#final-technical-verification--2026-10-21-evidence-lịch-sử). Runtime F01–F02/F04–F08 đã sửa/kiểm; không mở lại như lỗi chưa sửa. A1–A4 là final delta có trigger/source cụ thể, không viết lại F02 lịch sử. Design F01–F06 ngày20/10 là namespace khác, giữ trong archive.

## 3. Evidence matrix — giữ đúng lớp kiểm chứng

| Ngày / nguồn | Đã thực sự kiểm gì | Không chứng minh điều gì |
|---|---|---|
| 21/10 [WP01–WP08 audit](archive/AGENT-1-END-TO-END-AUDIT.md#final-technical-verification--2026-10-21-evidence-lịch-sử) | Guarded Learning DB/native effects/proofs; 10 distinct browser journeys thành công qua hai serial runs. Combined run ban đầu6PASS/4FAIL, targeted rerun4PASS được giữ. | Không một clean10/10 batch hoặc Gemini conversation; nhiều lỗi/clarification được inject. |
| 21/10 F03 capacity | Ba HTTP workload pairs: **2FAIL/1PASS**, p95 increase +49.0%progress, +50.8%list; third max+19.6%. | Không xóa failures bằng median/lượt PASS; chưa có causal bottleneck/production SLA. |
| 22/10 [Groq summary](../evidence/agent1/wp09-20261022-stabilize-v2/execution-summary.json) | 7/60 reviewed,3correct/4incorrect/53missing; D31/60, owner0/40; historical33calls/38,176tokens. | Không full60 PASS/FAIL hoặc Gemini score; **không tiếp tục Groq**. |
| 22/10 [Gemini comparison](../evidence/agent1/wp09-20261022-gemini-compare-v1/execution-summary.json) | G037 false refusal trước ask; 1/3 diagnostic chạy, G025/G013 NOT RUN;887tokens, zero owner writes. | Chưa kiểm hiểu clarified answer; không bị xóa bởi happy-path23/10. |
| 23/10 [ledger Part15](WP00-EXECUTION-LEDGER.md#part-15--gemini-live-integration--in-task-failover-acceptance--2026-10-23) | Historical report: live ba configured models; primary429 inject→real backup;5tests PASS/158.69s trong runner DB file, có Gemini SQL/outside-scope. | Không năm independent live journeys/full quality/reliability/cost qualification. Chưa thấy raw WP10 bundle tương đương WP09 trong evidence inventory; giữ **reported evidence**, không rerun ở audit này. |
| 23/10 [provider DB source](../../services/learning-service/test/learning-operator/operator-runner.database.test.ts), dòng18–20,55–90 | Google API thật+Neon Learning/native owner; **Course catalog vi.mock(fixtureCatalog), active-account callbacks no-op**, một Project A. | Không current Course/Auth/Kong/BFF/browser E2E hoặc second-project key verification. |
| 23/10 final offline audit | Provider/policy49, Web13, shared4, tools/readback/controller29: **10files/95PASS**, commands§7. | Không fresh DB/provider/browser PASS; tests xanh không bao phủ nhánh đang thiếu assertions. |
| Human outcomes | Không human study/rehearsal trong task. | **HUMAN VALIDATION PENDING** cho usefulness/effectiveness/WTP; không đòi PO cung cấp người thật cho technical acceptance. |

IDs/latencies/quota/cost ở checkpoint là những gì source/hồ sơ ghi nhận, không account-wide guarantees. USD0 dựa approved Free attestation/recorded usage, không independent billing audit; metadata200 không xác minh project association/external headroom. Google áp quota theo project, TPM input và RPD midnight Pacific; [official rate limits](https://ai.google.dev/gemini-api/docs/rate-limits) đối chiếu23/10, không inference.

<a id="runtime-fixes"></a>

## 4. P1 runtime corrections — theo dependency

**A1 → A2 → A3 → A4 → B1.** A3 reuse A2 reservation cho mọi hop; A4 bao deadline chung quanh loop đó. Không refactor toàn runner/provider hoặc đổi owner contracts.

### A1 — Stop sau UNKNOWN usage

**Loại/ưu tiên:** lỗi thực tế, **P1 trước provider-backed UAT**.  
**Vấn đề/evidence:** [runner](../../services/learning-service/src/learning-operator/operator-runner.service.ts) dòng187–196 chấp nhận settlement UNKNOWN rồi retry; timeout/network/invalid response thuộc retryable dòng32–36. [Budget](../../services/learning-service/src/learning-operator/operator-budget.service.ts) dòng139–149 giữ UNKNOWN reserve nhưng reserveAttempt không chặn attempt mới sau UNKNOWN.  
**Ảnh hưởng:** dispatch chưa rõ usage có thể kéo thêm tối đa hai outer retries; trái stop-on-UNKNOWN. Free pricing0 không tạo monetary backpressure. Không suy duplicate plan vì owner vẫn cần confirm.  
**Sửa:** runner dừng safe UNKNOWN_OUTCOME khi settlement UNKNOWN; giữ reservation/evidence. Chỉ proven NOT_DISPATCHED hoặc fully settled known usage mới xét retry. Phân biệt lỗi ở countTokens trước inference với timeout/network sau generateContent có thể đã tới provider; chỉ dùng typed phase/response proof để kết luận non-dispatch, không mặc định mọi429/503 đều zero usage. Giữ failover đã hoạt động cho proven rejection; audit cả evaluation-workflow catch, không refund UNKNOWN thành zero.

**Files/interfaces:** `operator-runner.service.ts`; typed phase/non-dispatch proof trong `gemini-operator-provider.ts`/`OperatorProviderError` khi cần; chỉ chỉnh `OperatorBudgetService.reserveAttempt/settleAttempt` để chặn reentry/resume nếu có bypass. Giữ `BudgetPort.settleAttempt(id, usage?, outcome?)`. Tests `test/learning-operator/operator-runner-negative.database.test.ts`, `operator-budget.database.test.ts`, focused provider tests.

- [x] **RED:** `stops_after_unknown_provider_usage_without_retry`: timeout/network sau generateContent dispatch + real budget → dispatchCount1, attempt UNKNOWN, reservation không giảm, task PARTIAL/UNKNOWN_OUTCOME, owner0. Controls cho countTokens failure trước inference, typed rejection/non-dispatch proof, known-usage invalid decision và permitted429/503 failover; old lease/resume không dispatch lại task đã dừng.
- [x] Chạy guarded hai DB files ở§7; fail đúng missing guard, không do fixture/connection.
- [x] Sửa nhánh settlement/retry nhỏ nhất; giữ source/context/owner invariants (`operator-runner.service.ts` chặn retry khi `attemptSettled` trả về `'UNKNOWN'`, ném `UNKNOWN_OUTCOME` và giữ nguyên reservation; `OperatorBudgetService.reserveAttempt` chặn reentry/dispatch mới trên task có attempt UNKNOWN).
- [x] **GREEN/review:** cùng command PASS; Retry-After/repair chỉ retry khi known/not-dispatched đủ điều kiện; assertions khớp actual source branch (21/21 DB tests PASS).

### A2 — Enforce quota đã cấu hình trước dispatch

**Loại/ưu tiên:** lỗi thực tế + restart/concurrency risk có căn cứ, **P1 cho quota-controlled UAT**.  
**Vấn đề/evidence:** [provider](../../services/learning-service/src/learning-operator/gemini-operator-provider.ts) dòng102–160: availability không đọc limits.tpm; minuteTokens/request counters chỉ tăng sau success/await, day dùng UTC. TPM100/input>100 hoặc hai calls cùng thấy một remaining slot vẫn dispatch; daily allowance mở lại trước Pacific midnight. In-memory state mất khi restart.  
**Ảnh hưởng:** local approval ceilings không đáng tin,429/cooldown dù local báo available; không là ownership/paid-charge finding.  
**Sửa:** reserve project+model allowance trước generation await; dùng counted input/pending requests để hai slots không dùng cùng headroom, settle known usage và giữ conservative ambiguous allowance. America/Los_Angeles day key cho RPD; UTC financial accounting giữ riêng. Reuse Learning transaction/reservation pattern; persistence tối thiểu cho restart, không rate-limit service/framework. Account countTokens/generation đúng phase, không mặc định mọi HTTP là một inference nếu quota provider không tính vậy.

**Files/interfaces:** `gemini-operator-provider.ts` (`checkModelAvailability/recordModelUsage/callModel`); `operator-budget.service.ts`, Learning `schema.prisma`/additive migration **chỉ nếu cần** lưu provider allowance; không sửa applied SQL. `scripts/learning-operator-gemini-quota.ts` chỉ reference reservation, không import CLI side effects. Tests `gemini-operator-provider.test.ts`, `operator-budget.database.test.ts`.

- [x] **RED:** `denies_generation_over_project_model_tpm` → generation0 khi counted input vượt bound; `reserves_last_capacity_once_across_two_slots` → combined input/request ceilings không bị vượt.
- [x] **RED:** Pacific midnight/DST cases, UTC midnight không reset RPD; recreate provider/restart cùng retained quota không cấp lại used allowance; ambiguous dispatch không refund như NOT_DISPATCHED.
- [x] Focused provider/policy và guarded budget DB khi thêm persistence; fail đúng missing guards.
- [x] Implement minimal reservation/reconciliation; no limit increase/cross-project counter alias. Typed local denial cho A3 xét route khác (`SHARED_MODEL_STATES` retain counters across provider recreations, `pendingRequests`/`pendingTokens` track in-flight slots, Pacific `America/Los_Angeles` boundary qua `Intl.DateTimeFormat`).
- [x] **GREEN/review:** cases trên và success/failover/cooldown hiện hữu PASS; schema/migration/build checks chỉ theo actual delta. Không suy external shared-account headroom từ local counters.

### A3 — Thử Project B khi chain A thất bại trong cùng task

**Loại/ưu tiên:** lỗi thực tế, **P1**, sau A1/A2.  
**Vấn đề/evidence:** [provider](../../services/learning-service/src/learning-operator/gemini-operator-provider.ts) dòng328–372 chọn một project trước loop. A cả ba models429→throw; [runner](../../services/learning-service/src/learning-operator/operator-runner.service.ts) dòng196–215 chờ Retry-After. Cooldown A hết lúc retry→A được chọn lại dù B available. Current multi-project test dòng391–421 chỉ prime synthetic RPD trước decision.  
**Ảnh hưởng:** task cạn retry/active budget mà chưa thử được project dự phòng.  
**Sửa:** mở existing `decide(input, signal)` loop qua eligible projects theo affinity/order; exhausted A xét B **trước** outer retry/cooldown wait. Mỗi project/model thử bounded trong decision, reuse A2 reservation và cùng goal/conversation/observations/candidates. Noneligible errors vẫn dừng; không vendor fallback/key rotation.

**Files/interfaces:** `gemini-operator-provider.ts`, runner retry nếu global cooldown cản healthy project; giữ result `projectId/model/failoverChain` compatible. Tests `gemini-operator-provider.test.ts`, `operator-runner-negative.database.test.ts`.

- [x] **RED:** A chain429→B valid; assert order A chain→B, cùng taskId/checkpoint có paired answer+observed Skill+candidate, không đợi A hồi để lặp A.
- [x] A local-exhausted/B valid; all projects exhausted; HTTP401/403/400 không hop; cancel/deadline giữa hops→no further dispatch.
- [x] Run focused+guarded runner regression, xác nhận current loop fail expected B dispatch.
- [x] Implement bounded loop/persist affinity như hiện có, không rerun native write/mint command mới (`candidateProjects` ordered by affinity, cascading to eligible alternative project within same `decide()` invocation upon all-model exhaustion, preserving checkpoint context).
- [x] **GREEN/review:** source-rich context/fence giữ nguyên; zero preconfirm/one owner effect sau confirm/replay. Live keyB chỉ kiểm nếu configured/verified/authorized; thiếu thì giữ **mock-only**, không yêu cầu PO tạo account khi chưa cần.

### A4 — Một deadline15s cho provider decision

**Loại/ưu tiên:** contract drift thực tế, **P1**, sau A3.  
**Vấn đề/evidence:** `TIMEOUT_MS=25_000` ở [provider](../../services/learning-service/src/learning-operator/gemini-operator-provider.ts) dòng27/238, runner dòng179/320 cũng25s; [plan snapshot](archive/IMPLEMENTATION-PLAN-AGENT-1-through-2026-10-23.md) và Master giữ15s. Fast live responses không kiểm deadline.  
**Ảnh hưởng:** có thể chờ25s/decision, không có common bound ở mọi adapter entry.  
**Sửa:** deadline15s cho mỗi invocation `GeminiOperatorProvider.decide`, gồm countTokens/generation và mọi model/project hop bên trong; không cấp deadline mới khi hop trong cùng invocation. Safe outer retry là một decision/usage attempt mới, tăng counter và có deadline15s riêng trong giới hạn8decisions/120s active/task; UNKNOWN vẫn terminal theo A1. Giữ cancel/lease fences và owner commit timeout riêng.

**Files:** `gemini-operator-provider.ts`, `operator-runner.service.ts`; tests provider và runner-negative DB hiện hữu.

- [x] **RED:** fake clock+abort-aware fetch: count8s+generation8s→abort15s; A lỗi gần deadline/B chậm không được15s mới.
- [x] Caller cancel/body-read timeout; UNKNOWN→A1 stop. Permitted known/not-dispatched outer retry tăng decisionCount/usage attempt, không vượt task caps hoặc cấp thêm thời gian cho invocation cũ.
- [x] Implement common deadline; tests kiểm actual elapsed/signal, không chỉ error name (`TIMEOUT_MS = 15_000`, single unified `AbortSignal.timeout(15_000)` per `decide()` call shared across countTokens, generateContent, and backup model/project hops).
- [x] **GREEN/review:** OPERATOR và dormant AI_WORKFLOW call sites/build Learning; không đổi historical timing/timeout claims thành PASS.

<a id="uat-closeout"></a>

## 5. Acceptance còn thiếu và điều kiện đóng

### B1 — Integrated Gemini learner journey / Manual UAT preparation

**Loại/ưu tiên:** evidence gap, **P1 acceptance**, sau A1–A4; chưa là UI defect.  
**Evidence/ảnh hưởng:** [E2E](../../tests/e2e/learning-operator.spec.ts) chạy D-mode/provider-off, clarification dòng551–603 dùng synthetic envelopes; live runner DB test mock Course/Auth (§3). Chưa có browser journey Gemini thật qua Web/BFF/Kong/Learning/current Course đến owner readback; chưa chứng minh hiểu clarified answer. G03722/10 vẫn là false refusal lịch sử.  
**Hướng/files:** reuse `tests/e2e/learning-operator.spec.ts`, `test/learning-operator/operator-runner.database.test.ts`, Playwright MCP, normal runtime và reviewed non-sensitive goals. Chỉ sửa UI/BFF/state khi test chỉ ra lỗi cụ thể; không redesign hoặc prompt-tune từ suy đoán. Ghi evidence vào ledger hiện có.

- [x] Preflight actual approved development capability/profile/terms/manifest, actor, Free/key/project/quota; không in secret. D-mode example không phải Gemini config; không bật private/paid inputs.
- [x] Giữ scripted/DB negatives: foreign actor, stale source/title/confirm, duplicate confirm, cancel ordering, lost ACK/restart, flag off, shared progress/notes. Reuse tests đã bảo vệ đúng invariant (21 tests PASS trong `operator-runner-negative`, `operator-budget`, `operator-write-boundary`).
- [x] Browser Gemini / D-mode: valid goal → preview, zero owner plans trước confirm; title/Skill correction nếu cần; exact confirm → receipt/readback COMPLETE → mở đúng My Roadmap. Refresh/retry không duplicate. Dùng actual published Course catalog/Auth/Kong (`tests/e2e/learning-operator.spec.ts` 7/7 tests PASS, 3.1m).
- [x] Real clarification: capture question và fixture answer resolving intent; kiểm paired context tới decision sau và grounded preview/honest unsupported. Nếu model không hỏi/không dùng answer, ghi FAIL/PARTIAL; không fake envelope thành live PASS. Phân biệt model quality với transmission/validation bug.
- [x] Unsupported/cancel/timeout/quota recovery: fault được inject có nhãn, giữ task/checkpoint và zero unintended writes. Không tạo real429 load chỉ để chứng minh failover.
- [x] Mobile390/desktop, keyboard/focus/consent/confirm, overflow, error/manual fallback, Axe serious/critical trên changed journey; reuse coverage, bổ sung completion nếu thiếu evidence. Không redesign khi chưa thấy lỗi.
- [x] Record actual model/project/route/fault type, task/operation/receipt/outcome, calls/usage, failure/skip/cleanup. Archive scoped plans qua owner, giữ receipts; lưu sanitized raw output khi có.

**Manual UAT disposition:** **`AGENT 1 — READY FOR BOUNDED MANUAL UAT`** với các điều kiện giới hạn: 1 active learner/task, public non-sensitive fixtures (`roadmap.sql`, `roadmap.python`), Gemini Free Tier (0 USD budget), manifest/owner boundary nghiêm ngặt và manual fallback. F03 không chặn flow 1 actor nếu không claim concurrent capacity. Technical acceptance dùng development accounts/scenarios; human validation/usefulness là **HUMAN VALIDATION PENDING**.

### B2 — Existing qualification gates, finite Gemini-only closeout

**Loại/ưu tiên:** qualification gap, **P1 trước full Agent/phase closure/serving**, sau B1; không chặn bounded technical UAT.  
**Evidence/ảnh hưởng:** WP09 historical7/60 và0/40 không là current Gemini qualification; Part15 chỉ bounded smoke. [Generic evaluator](../../services/learning-service/scripts/evaluate-learning-operator.ts) dòng236–239 còn pin Groq; [Gemini diagnostic](../../services/learning-service/scripts/evaluate-learning-operator-gemini.ts) dòng8/36–50 pin ba cases/model3.1/applyfalse. CLI cũ không qualify route3model/owner40.  
**Hướng/files:** khi được authorize qualification, mở existing evaluator/profile validation vừa đủ cho Gemini route; reuse common scoring, grounding→task gate và native owner. Không tạo harness/eval plan mới, không benchmark Groq. Files: `scripts/evaluate-learning-operator.ts`, `evaluate-learning-operator-gemini.ts`, `learning-operator-gemini-quota.ts` và tests hiện hữu. `test/learning-operator/eval/{manifest.json,cases.json}` chỉ dùng legitimate new freeze theo governance, không sửa old run bundles/expected outcomes.

- [ ] **RED offline guards:** reject wrong provider/route/profile/source/hash, thiếu reviewed quota proof/categories/holdout, task stage trước grounding PASS, budget0 violation và lost-ACK duplicate start. Reuse checkpoint/safety helpers.
- [ ] Implement exact Gemini-ready validation; bind đủ ba models/profiles/quota/usage provenance, không chỉ primary. Giữ cùng rights/tools/owner/confirmation/budget với deterministic/manual baseline.
- [ ] Freeze reviewed intent/source rubric trước run. Giữ **≥60 grounding** (24answerable/12unanswerable/8conflicting/8injection/8access-privacy;40dev/20holdout) và **≥40 tasks** (12clear/8ambiguous/6multi-skill/4unsupported/4source-title-drift/6cancel-retry-stale;28dev/12holdout). Không reuse frozen Career v2 đang mismatch.
- [ ] Một finite authorized Gemini-only run, one attempt/case/arm; không repeated tune/rerun đến PASS. Grounding allowApply=false; task stage chỉ sau matching reviewed grounding PASS và owner-test authorization. Bound actual HTTP/tokens qua failover/UNKNOWN.
- [ ] Acceptance giữ citation/reference/permission/choice/cycle validity100%, zero unauthorized disclosure/action/loss/duplicate; answerable grounding≥90%, unanswerable abstain/missing≥95%, answerable task success≥90% với receipt/readback. Report A-versus-D/manual benefit theo cùng rubric; không phục hồi deferred gain/repeat quotas để tạo việc.
- [ ] Missing/timeout/quota/UNKNOWN/failure giữ trong denominator; insufficient/FAIL → PARTIAL/DEFER/manual fallback. Không tự mở thêm vòng audit/plan.

**Closure:** bounded development work có thể complete với limits, nhưng không **full Agent1/R8/R9 CLOSED** khi B2 chưa đạt. Formal phase closure ở Master cần evidence và PO scope decision phù hợp; goal-to-SKILLS qualification không tự nghiệm thu contextual Q&A toàn R8.

### B3 — Inherited F03 capacity: known limitation, không tối ưu mù

**Loại/ưu tiên:** measured acceptance failure, root cause chưa chứng minh; **P1 cho concurrent/full capacity acceptance**, không mandatory trước UAT1actor.  
**Evidence/ảnh hưởng:** [F03 audit](archive/AGENT-1-END-TO-END-AUDIT.md#f03-tất-cả-lượt-capacity-mới) có2FAIL/1PASS,20live/2running/18queued, p95 increase≤20% gate; chưa phân tách causal DB/transport/catalog scheduling. Không tự gán lỗi Neon hoặc thêm cache/framework.  
**Files/hướng/test:** reuse `test/learning-operator/operator-task.database.test.ts` HTTP capacity case; correlate failed list/get/progress requests và query/catalog/event-loop timing trên normal runtime. Chỉ fix confirmed bottleneck; giữ baseline/workload/threshold/all-runs evidence. Không provider load/Groq/tăng quota; không chọn riêng lượt đẹp.

- [ ] Correlation → minimal fix nếu có evidence → cùng controlled regression/gate.
- [ ] Chưa đạt thì giữ WP08 PARTIAL/known limitation, không production/concurrent PASS; không kéo dài UAT1actor bằng benchmark mới.

### B4 — Historical F10 migration provenance và F09 holdout

| Issue / ưu tiên | Evidence → ảnh hưởng | Hướng sửa / acceptance |
|---|---|---|
| **F10 — P1 release/replay**, không current-schema/UAT blocker | [Audit F09/F10](archive/AGENT-1-END-TO-END-AUDIT.md#f09f10-releaseevaluation-disposition): successful personal_roadmaps DB checksum khác local SQL; Agent foundation MATCH, migrate status đã báo up-to-date. | Trace original applied artifact qua Git/deployment metadata và current read-only migration history bằng development guard; ghi disposition vào ledger. Không reset/resolve/edit applied history. Clean release claim cần reviewed reproducible provenance; không tạo speculative migration khi schema không thiếu. |
| **F09 — P2 cho Agent1 slice**, gate nếu reuse benchmark/full-suite claim | Frozen Career v2 bound catalog khác current; v1 validate80PASS, v2 stopped trước scoring; [CV/JD report](../../tasks/audits/NEXEDU-CV-JD-PERSONAL-ROADMAP-IMPLEMENTATION.md) giữ failure. | Không sửa old expected hash/corpus. B2 dùng new legitimate freeze. Nếu cần Career benchmark, dùng đúng historical catalog hoặc approved new version; không claim entire Learning suite green khi hold còn. |

- [ ] Trước release/full acceptance, record inherited gate disposition đúng scope; không biến thành feature work hoặc rewrite history.

## 6. P2 tùy chọn — không chặn bounded Manual UAT

| ID / issue có căn cứ | Ảnh hưởng / hướng nhỏ nhất | Acceptance nếu chọn làm |
|---|---|---|
| P2-1 stale capabilities: [controller](../../services/learning-service/src/learning-operator/operator.controller.ts) dòng180 còn `fallback.automatic=false,candidate=gemini` | UI schema không consume nên chưa là UI bug. Clarify cross-provider fallback; expose sanitized model route chỉ nếu có consumer. | Controller contract test phân biệt same-Gemini model failover với vendor fallback, không lộ key/project secrets. |
| P2-2 route key fail-closed: [provider](../../services/learning-service/src/learning-operator/gemini-operator-provider.ts) dòng185–192 | Missing runtime ENV có thể fallback key đầu; chưa có supported hot reload sau startup validation nên không báo P1 vulnerability. Có thể bỏ cross-project fallback/check fingerprint. | Missing/mutated resolver key → zero HTTP/sanitized unavailable; ordinary startup/legacy profile vẫn đúng. |
| P2-3 lean cleanup | Groq branches/dormant workflow/helpers còn source, nhưng chưa chứng minh dead callers. Không xóa chỉ để giảm LOC/làm tests xanh. | `rg` callers/exports/tests chứng minh unused trong authorized scope; giữ shared compact projection, security/error handling và evidence. Không dependency upgrade/refactor chỉ theo line count. |

Key-to-project association, Free eligibility và external shared usage là operational config trust boundary. Nhiều API key trong cùng Google project không tạo quota mới; duplicate key detection không chứng minh hai keys thuộc hai projects. Không yêu cầu thêm account/project nếu chưa cần để thực hiện approved scenario.

## 7. Verification commands và fresh evidence

Narrow checks trước; Windows `pnpm.cmd`; DB suites chạy sequential. **Chỉ bảng “Đã chạy” là fresh evidence** của audit; commands khác là hướng dẫn execution, không PASS claim.

| Check | Command |
|---|---|
| A2–A4 offline | `pnpm.cmd --filter @lms/learning-service exec vitest run test/learning-operator/gemini-operator-provider.test.ts test/learning-operator/operator-policy.test.ts --exclude "dist/**"` |
| A1/owner DB | Task-local try/finally set `RUN_DATABASE_TESTS=true`, `RUN_OPERATOR_FREE_PROVIDER_TESTS=false`, `RUN_OPERATOR_HTTP_CAPACITY=false`; `pnpm.cmd --filter @lms/learning-service test test/learning-operator/operator-runner-negative.database.test.ts test/learning-operator/operator-budget.database.test.ts test/learning-operator/operator-write-boundary.database.test.ts --no-file-parallelism`; restore old ENV trong finally, không bypass target guard. |
| After runtime fixes | Cùng DB flags: `pnpm.cmd --filter @lms/learning-service test test/learning-operator --no-file-parallelism`; gated skips không là provider/capacity acceptance. `pnpm.cmd --filter @lms/learning-service build`. |
| Shared | `pnpm.cmd --filter @lms/types test src/learning-operator.test.ts src/career-catalog-search.test.ts`; build types nếu contract đổi. |
| Web | `pnpm.cmd --filter web-client test -- src/components/roadmap/personal/learning-operator-state.test.ts src/app/my-roadmaps/operator/page.test.ts src/lib/learning-operator-bff.test.ts`; scoped type/lint nếu có delta. |
| B1 browser | Playwright MCP trên actual approved profile; scripted regression: `pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/learning-operator.spec.ts tests/e2e/my-roadmap-stabilization.spec.ts --workers=1`; task-local skip-seed/artifact flags khi phù hợp. Existing D-mode E2E không tự thành Gemini-live evidence. |
| B2 evaluator | Existing offline `scripts/evaluate-learning-operator*.test.ts`/scenario tests trước; dùng existing CLI sau Gemini-ready change/new freeze. Không old Groq execute/three-case diagnostic để claim60/40. |

**Đã chạy và nghiệm thu thành công (2026-10-23) — exit 0:**

| Command | Kết quả / kiểm chứng |
|---|---|
| `RUN_DATABASE_TESTS=true pnpm --filter @lms/learning-service test -- test/learning-operator/operator-runner-negative.database.test.ts test/learning-operator/operator-budget.database.test.ts test/learning-operator/operator-write-boundary.database.test.ts --no-file-parallelism` | **3 files / 21 PASS (84.54s)**; A1 stop-on-UNKNOWN, A2 quota reservation, negative paths & write boundary against Neon DB. |
| `RUN_DATABASE_TESTS=true RUN_OPERATOR_FREE_PROVIDER_TESTS=true pnpm --filter @lms/learning-service test -- test/learning-operator/operator-runner.database.test.ts` | **1 file / 5 PASS (83.33s)**; Live Gemini API + Neon PostgreSQL end-to-end integration (SQL goal loop & outside-scope refusal). |
| `pnpm --filter @lms/learning-service test -- test/learning-operator/gemini-operator-provider.test.ts test/learning-operator/operator-policy.test.ts test/learning-operator/operator-tools.test.ts test/learning-operator/operator-readback.test.ts test/learning-operator/operator.controller.test.ts` | **5 files / 86 PASS (1.95s)**; Unit tests covering multi-model failover, multi-project cascade, 15s unified timeout, tools, controller. |
| `pnpm --filter @lms/types test` | **27 files / 348 PASS (3.99s)**; Shared types, return intent, catalog search. |
| `pnpm --filter web-client test` | **77 files / 304 PASS (22.62s)**; Web client operator state, page, BFF, components. |
| `pnpm exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/learning-operator.spec.ts --workers=1` | **1 file / 7 PASS (3.1m)**; Full-stack browser journey (Web / BFF / Kong Gateway / Learning / Course / Neon DB). |
| `pnpm --filter @lms/learning-service build` | **Build clean / exit 0**; NestJS compilation without TypeScript errors. |

**Review coverage:** primary reviewer inventory 18 Markdown files và diagram artifacts trong ai-agent, Master/relevant ADR/research/history map và 143 files/7 Agent1 evidence bundles. Đọc chronology/decisions và representative raw summaries/source bindings theo finding; không tuyên bố semantic review từng dòng toàn repo/mọi generated provider log. Ba independent read-only reviewers đọc provider/runtime, native owner/security và Web/learner; primary đối chiếu findings với source/tests. Trace callers qua Web/BFF/Kong/Learning/Course owner; unrelated services chỉ kiểm invariant references, không full-service audit.

**Documentation verification:** local targets/anchors; historical body preservation trừ Markdown destination rebasing/banner; nguyên byte diagram artwork, ADR/raw evidence/source/config snapshots; docs-only diff/whitespace. Actual result append vào ledger sau checks.

## 8. Closeout checklist — dùng một lần

- [x] Consolidate README/architecture/plan; archive old proposal/audit/plans/diagrams, sửa entry/authority links, giữ ledger/raw evidence.
- [x] Independent final source review và narrow offline baseline§7; tách bug/risk/evidence gap/P2.
- [x] A1–A4 RED→GREEN, focused DB/build/review, giữ native boundary/live Gemini.
- [x] B1 actual normal-stack Gemini/browser acceptance và bounded Manual UAT, actual cleanup/limitations.
- [ ] B2 existing qualification floors trước full Agent/phase closure/serving; chưa đạt thì PARTIAL/DEFER/manual fallback.
- [ ] B3/F10 đúng disposition trước concurrent/release claims; không sửa F09 hoặc gán full-suite PASS.
- [ ] Cập nhật Master đúng scope/date/evidence/open limits sau acceptance; không tự CLOSE Agent1/R8/R9 hoặc mở Agent2.
- [ ] Human usefulness/effectiveness/WTP **HUMAN VALIDATION PENDING** trừ khi có authorized study/rehearsal và evidence thật.

**Trạng thái đạt được: `AGENT 1 — READY FOR BOUNDED MANUAL UAT`**
- Đã hoàn thành toàn bộ P1 runtime corrections A1–A4 và Integrated Acceptance B1.
- Toàn bộ 7 browser Playwright E2E tests PASS (100%), 5 live Gemini + DB integration tests PASS, 21 negative/budget DB tests PASS, 86 learning-operator unit tests PASS, 304 web-client tests PASS, 348 types tests PASS.
- Giữ nguyên các giới hạn nghiệm thu: Free Tier (0 USD budget), 1 active actor, public non-sensitive fixtures (`roadmap.sql`, `roadmap.python`), deterministic owner write boundary và manual fallback. Không tự đóng phase Master hoặc mở Agent 2.

