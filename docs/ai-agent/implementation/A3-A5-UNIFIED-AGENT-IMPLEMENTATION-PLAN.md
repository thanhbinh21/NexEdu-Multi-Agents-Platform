# NexEdu — Unified A3–A5 & Model Routing v1 Detailed Implementation Plan

> **For agentic workers:** Sau PO approval, dùng `subagent-driven-development` hoặc `executing-plans`, cùng các skills bắt buộc trong root AGENTS.md. Main Sol giữ architecture/integration; tối đa sáu Luna Extra High cho implementation, test và independent review. Các checkbox dưới đây là công việc tương lai, chưa thực hiện.

**Ngày baseline:** 2026-11-04. **Disposition:** PLAN / PROPOSED FOR PO REVIEW, không phải implementation authorization hoặc technical acceptance.

**Goal:** Triển khai liên tục verified CREATE/CLONE/APPEND (A3), durable composed READ → choose → approved action (A4), rồi các operation Learning được PO duyệt riêng (A5), tích hợp Model Routing v1 mà giữ nguyên business authority và recovery.

**Architecture:** Mở rộng contracts, JSON checkpoints và projections hiện có; Companion điều phối hội thoại/READ, Operator thực thi task đã admission, Learning giữ confirmation/transaction/fence/receipt. Central Provider Manager chọn group/model/project trước khi persist request; không thêm orchestrator service, generic mutation tool hoặc provider manager thứ hai.

**Tech stack:** TypeScript, NestJS, Next.js/React, Zod, Prisma/PostgreSQL của từng owner, Redis admission hiện có, outbox/Kafka reconciliation hiện có, Vitest và Playwright. Không dependency mới.

**Spec:** [Agent Master Plan](../NEXEDU-AGENT-AUDIT-AND-DEVELOPMENT-MASTER-PLAN.md), [Architecture Standards](../NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md), [A1/A2 implementation và ledger](A1-A2-HARNESS-AND-READ-IMPLEMENTATION-PLAN.md), [Model research §10](../research/LLM-MODEL-QUALITY-EVALUATION.md#10-po-architectural-direction--model-routing-strategy-v1). Product authority vẫn là [Master Product Plan](../../roadmap/MASTER-PRODUCT-PLAN.md).

## 1. Master Plan Alignment và reconciliation

### 1.1 Scope trích từ đúng Master Plan

Các trích dẫn ngắn dưới đây lấy từ **§7**, các heading A tương ứng; không diễn giải A3 thành một model project hoặc A5 thành qualification.

| Master section và nguyên văn cốt lõi | Capability / yêu cầu đầy đủ | Work package |
|---|---|---|
| §7, **A3 — Verified CREATE / CLONE / APPEND integration**: “Reuse all owner prepare/confirm/execute/receipt paths” | Common pending-action projection; giữ native lane bindings/idempotency; recover/render original operation qua reload/cancel/outage | W3.1–W3.3 |
| A3 AC: “three actions separately pass exact target/preview/confirmation/receipt/readback” | CREATE, CLONE, APPEND có acceptance riêng; cancel/stale/expiry reject; same-body replay một effect; changed payload reject; lost ACK lookup original receipt; không model-confirm | W3.2, W3.3, checkpoint I3 |
| A3 disclosure AC và evidence bullets | Vietnamese recovery copy cho outage/UNKNOWN/stale/denied, không raw payload UI/console/log; browser/API concurrency và owner proof | W3.1, W3.3, I3 |
| §7, **A4 — Durable composed task: READ → choose → approved action**: “Reuse runner leases/checkpoints/counters” | Minimal sequential dependency/progress; shared conversation/task refs; giữ observations/referents cần thiết và cumulative budget; resume/reconcile/partial/user changes | W4.1–W4.3 |
| A4 AC: “Python discovery→compare→selected Data Engineering CLONE qua một conversation” | Dừng approval; topic switch không revive; reload không repeat tool/provider/write; budget partial + original ref; REMOVE unsupported dùng read/manual handoff | W4.2, W4.3, I4 |
| §7, **A5 — Domain expansion only after authority approval**: “gap action-specific UPDATE/REMOVE/reorder preview/grant/receipt/verification” | Chốt semantics/blast radius theo operation; owner contract trước; sau đó registry/harness exposure và regression | W5.0–W5.3 |
| A5 AC: “remove Docker only exact Java Backend placements, other roadmaps unchanged” | Exact placement targeting, stale reject; undo chỉ khi owner có semantics; preview tác động destructive/irreversible; API/DB invariant và sibling/unauthorized negatives | W5.1–W5.3, I5 |
| §7 A6 và §8 benchmark | Qualification toàn cục, adversarial/workload, thresholds và human study thuộc A6; không lặp full corpus sau mỗi WP | §8, §11 của plan này |
| §6 migration; §11 consolidated handoff | Common view không làm mất lane semantics; giữ old readers/outstanding uncertainty, không replay historical runs; không mở R8/R9/G2–G6 | W0, W3.1, W4.1, §9 |

Dependency chính thức: **A3 ← A1 + affected A2 reads; A4 ← A2 + A3; A5 ← A3 + A4 evidence + explicit operation approval.** Model Routing là cross-cutting work stream của A3–A5, không thay các định nghĩa trên.

### 1.2 Quyết định reconciliation cho baseline này

| Mâu thuẫn / lệch thời điểm | Cách xử lý trong plan; không sửa lịch sử |
|---|---|
| Master Product Plan/Agent Master/Standards còn banner A2 chưa implemented/unauthorized; cuối A1/A2 §6.8 đã có source/contracts/unit, live recovery PARTIAL | Source xác nhận A2 đã có implementation. Dùng tail ledger cho evidence cụ thể, không dùng banner cũ để viết lại READ từ đầu |
| User hiện tại chốt **A2 PO CLOSED Development**, tail ledger chưa khuyến nghị closure/mở A3 | Nhận quyết định PO mới nhất trong yêu cầu này: **A2 DEVELOPMENT CLOSED / LIVE ACCEPTANCE PARTIAL**. Không claim technical PASS, không tự chạy nốt A2 campaign hoặc reopen checklist A2. Yêu cầu này chỉ authorize plan A3–A5 |
| A1 CREATE có checkpoint cancelled cũ, §9.9 cuối đã có fresh 3.5 COMPLETE/OWNER_VERIFIED trước archive | Kế thừa functional acceptance này; không coi CREATE chưa tồn tại/hỏng. A3 chỉ test lại boundary thay đổi và các gate A3 chưa có bằng chứng |
| A2 live schema fix đã offline pass nhưng fresh ambiguity COUNT_TOKENS UNKNOWN; GENERATE NOT_SENT | Contract compatibility với Gemini vẫn chưa live verified. Không replay request đó, không gọi đây là GENERATE UNKNOWN; W0 carry-over giữ riêng COUNT/GENERATE certainty |
| S1/S2/S3 historical SECURITY PENDING; A2 recovery ghi PO Development-local credential disposition không tạo rotation audit mới | Giữ SECURITY PENDING, không claim remediated; không đưa một chiến dịch credential mới thành gate mặc định. Future runtime phải nằm trong disposition/authorization áp dụng đúng credential/boundary; thiếu authorization cụ thể mới dừng phần phụ thuộc |
| Research chọn bốn model nhưng source policy hiện mới ba model, model/lane phần lớn cố định | WR1–WR3 mở đúng bốn model trong Agent scope; không sửa Creator/career routing vốn dùng chung policy |
| Standards/default map ghi Operator Advanced 3.8 nhưng active `loadAiPolicy()` normal/public-goal profile chọn 3.5; `geminiTasks.operator` không phải effective profile | AS-IS theo active AI Service source/runtime profile, không legacy Learning provider. WR1 chuyển từ effective profile sang task-requirement routing có version/consent fence; không assume đang chạy 3.8 |
| A5 có manual save/archive/progress nhưng Agent chỉ có CREATE/APPEND/narrow archive và native CLONE | Không suy quyền Agent từ CRUD. W5.0 duyệt operation matrix; chỉ operation được chọn mới được expose. Progress/mastery không thuộc UPDATE của A5 |

**Đề xuất PO duyệt reconciliation này cùng plan.** Không cần PO định nghĩa lại A3/A4/A5 hoặc chọn model lại. Không sửa các authority/ledger khác trong task này vì output được giới hạn đúng một file.

### 1.3 Constraints toàn plan

- Web → same-origin BFF → Kong → Learning façade → AI; owner calls qua signed integration clients. Identity do trusted boundary, không từ model/tool args.
- Learning tái kiểm actor/resource, current revision, exact grant và writer fence trong transaction effect + receipt/proof. AI không được tự confirm, nâng quyền hoặc đọc DB owner khác.
- Giữ `ApiResponse<T>`: `success`, `code`, `message`, `data`, `trace_id`; giữ HTTP failure, typed reasons và recovery semantics.
- UNKNOWN không refund/replay/replacement/cross-model/cross-project inference. Owner receipt/readback tiếp tục khi inference hết capacity hoặc feature off.
- Không Learner daily chat/Agent quota. Giữ concurrency, per-request/task time/token/tool/spend bounds và global safety controls. Không xóa control theo tên `actor` trước khi trace semantics.
- UTC persistence; provider windows theo Pacific; business display theo policy. Không reset sớm bằng ICT hoặc đổi key để tạo pool.
- Private read khác provider export. LOCAL_ONLY/third-party/premium không được paraphrase để lách; chỉ own-requested bounded owner facts đã cho phép, đúng consent/purpose/profile/retention.
- Payload tối đa 7 ngày, ordinary metadata tối đa 30 ngày; task lifetime 24h theo source. Unresolved journal/fence giữ tới reconcile, không giữ transcript nhờ ngoại lệ đó.
- Tiếng Việt nghiệp vụ cho loading/empty/error/preview/recovery; approved error mapping, unknown fallback có bước phục hồi. Diagnostics chỉ allowlisted metadata + correlation IDs; console là user surface.
- Không branch/worktree/stack/DB mới; không reset/truncate/broad delete. Root AGENTS.md Development Runtime và Testing Environment policy áp dụng cho mọi worker.

### 1.4 Review focus

1. Target trùng tên, nhiều Docker placements, ordinal trên danh sách cũ: bind exact ID + displayed list revision, hỏi rõ thay vì chọn lại (W3.2/W4.2/W5.1).
2. COUNT_TOKENS đã gửi nhưng GENERATE chưa gửi: không collapse certainty thành NOT_SENT của cả request để fallback (WR2/W4.3).
3. Cancel/reload/takeover sau owner commit trước ACK: chỉ reconcile original receipt, không báo cancelled thành công hoặc tạo operation mới (W3.3).
4. Pending action qua topic/account switch hoặc chat deletion: terminalize intent nhưng bảo toàn receipts/fences và owner uncertainty (W3.1/W4.3).
5. REMOVE ảnh hưởng relations/choice/progress: preview đầy đủ, preserve evidence owner, không đoán inverse undo (W5.1/W5.2).

## 2. Architecture reuse và source gap analysis

Baseline là **source inspection**, không runtime observation mới. Dirty tree tồn tại trước task; paths dùng layout sau refactor theo [AI Service module guide](../../../services/ai-service/README.md). Không tái tạo các folder `src/ai`, `src/owner`, `src/providers` cũ trong AI Service; test paths lịch sử trong ledger phải tra migration map.

| Owner / source thực tế | Đã có và phải reuse | Delta thực sự |
|---|---|---|
| `packages/types/src/{ai-harness,learning-companion,learning-operator,ai-owner,companion-read-contract,ai-service,personal-roadmap}.ts` | Strict Zod DTO; `AiHarnessProjection`; action V2; read-v1; exact hash/revision confirm; owner writer permit/proof | Additive pending-action/composition/routing contracts; A5 recipe variants duyệt riêng. Giữ legacy parsers |
| `services/ai-service/src/agent-core/tools/{capability-definitions,operator-provider-protocol}.ts` | Registry drives declaration/parser; initial READ và read-v1; provider dialect normalization | Chỉ thêm contract mới vào cùng registry; sửa schema compatibility tại projection thay vì nới strict server validation |
| `.../learning-companion/{companion.service,companion-read-continuity,companion-read-journal}.ts` | `processTurn`, read observations, refs/citations, persisted `readView`, per-phase journals; PREPARED/BOUND action handoff | Connect selected read evidence to pending action; durable sequential progress/step dependency, không engine mới |
| `.../learning-operator/{operator-task.service,operator-runner.service,operator-tools,remote-operator-write.boundary}.ts` | Admission, leases/heartbeat, writer generation, counters, pending prepare, exact confirmation, owner reconciliation | Consistent projection/recovery + A4 parent refs; retain pinned dependency evidence thay vì chỉ `observations.slice(-2)` |
| `.../integrations/learning/remote-owner.client.ts`, `integrations/course/course-public.client.ts` | Signed scoped owner reads/prepare/execute/readback; Course canonical snapshots | A5 typed command adaptation, không generic fetch/SQL |
| `.../capabilities/ai-capability.service.ts` | `submitCapability`, `createRequest`, `resolveCapabilityProfile`, `getUsageProjection`, attempt admission, COUNT/GENERATE certainty | Task-requirement routing trước persist; durable route explanation và bucket-aware candidates |
| `.../infrastructure/llm/{provider-registry,gemini-quota.store,gemini-transport}.ts`; `agent-core/policies/ai-policy.ts` | `AiProviderRegistry.prepare/extract`, atomic project RR, immutable request project/model, quota recovery/transport | Add 3.6 and group chains, capability/profile compatibility, verified bucket aliasing; không assume source quota defaults là actual quota |
| `services/ai-service/prisma/schema.prisma` | Task `payload/checkpoint/controls/outcome`; turn `input/result/usageJournal`; `AiProviderRequest` model/project và attempts; job outbox | JSON versioned composition đủ cho A4; routing snapshot optional additive metadata migration nếu cần; không bảng Run/Step mới |
| `services/learning-service/src/agent-owner/{agent-owner.controller,agent-owner.service}.ts` | Owner admission/prepare/confirm/execute/reconcile/fences; own READ projection | A5 recipe/preview/proof branches trong owner hiện có, không expose manual save cho model |
| `services/learning-service/src/roadmap/{personal-roadmap.service,personal-roadmap-command,personal-roadmap-structure,personal-roadmap-skills}.ts` | Native CREATE/CLONE/append/save, CAS revision, graph validation/identity, commands/receipts | Reuse transactions và mutation logic; action-specific deterministic edit preparation cho A5 |
| Web `apps/web-client/src/components/roadmap/personal/operator/` | `learning-companion-panel.tsx`, `learning-operator-panel.tsx`, `learning-operator-state.ts`, `companion-clone-state.ts`; exact confirm và reload hints | Common view/progress trong existing panels, không UI redesign; local hints chỉ locator, server authority |
| BFF `apps/web-client/src/lib/server/{learning-companion-bff,learning-operator-bff}.ts`, `src/app/api/learning-{companion,operator}/`; Learning `agent-facade/`; `kong.yml` | Existing routing/identity and same-origin confirmation | Forward additive fields only; không đổi public route hoặc thêm bypass trực tiếp AI |

ADR áp dụng: [ADR-001 G1 amendment](../../decisions/ADR-001-consolidate-ai-into-learning-service.md) giữ AI/owner isolation; [ADR-003](../../decisions/ADR-003-narrow-kafka-scope-and-outbox-dlq.md) giữ bounded reconciliation outbox ownership; [ADR-007](../../decisions/ADR-007-enrollment-pinning-and-learner-evidence.md) bảo toàn version-bound learner evidence; [ADR-010](../../decisions/ADR-010-lesson-ai-context-boundary.md) giữ source/export/lesson boundaries. UPDATE không cấp quyền publish/grading/mastery/payment/certificate theo ADR-006/008/009/014/015/018.

**Không chọn:** rewrite harness, LangGraph/DAG, MCP, vector/RAG, memory, new service/store/queue, generic CRUD tool. Chúng không cần để đóng A3–A5; A7 xử lý optimization có evidence.

## 3. Contracts và data flow đã chốt cho implementation

Các tên mang nhãn **NEW** là quyết định thiết kế của plan, chưa tồn tại trong source. Existing interfaces được giữ nguyên trừ additive optional fields; strict schema đọc version mới không được âm thầm strip fields.

### 3.1 Common pending action, giữ hai native lanes

**NEW** trong `packages/types/src/ai-harness.ts`: `AiPendingActionV1`, discriminated union theo `lane`:

- Shared: `version:1`, `operation:'CREATE'|'CLONE'|'APPEND'` (A5 bổ sung sau approval), `origin:{conversationId,turnId}`, `targetRefs`, `expiresAt`, normalized `state` từ `AiHarnessProjection`.
- `lane:'OPERATOR'`: `taskId`, `taskRevision`, `operationId`, `proposalRevision`, `recipeHash`, `effectiveHash`, optional target `planId/expectedRevision` theo proposal hiện tại.
- `lane:'NATIVE_CLONE'`: `proposalId`, `proposalRequestId`, `commandId`, source roadmap ID/fingerprint và exact native preview/hash fields từ `PersonalRoadmapCloneProposalView`; không giả `taskId`/Operator grant cho lane này.
- `verification` chỉ chứa existing receipt/proof locator, readback classification và applied revision khi owner đã cung cấp; không model-supplied success. Render COMPLETE chỉ khi matching owner proof/readback; APPLIED_THEN_CHANGED vẫn giữ original effect nhưng không tuyên current document khớp preview.

Schema là **view**, không command/grant mới. API confirm giữ `ConfirmOperatorTaskInput` (`requestId`, expected task revision, operation ID/revision, recipe/effective hashes) hoặc native CLONE command tương ứng. Client không được gửi normalized state để authorize effect.

### 3.2 Composed task nhỏ nhất

**NEW** `AgentCompositionV1` trong `learning-companion.ts`, persist ở `LearningCompanionTurn.result.composition`, không thêm table:

- `version:1`, `id` = originating turn ID, `revision`, `status` dùng existing harness state; `origin:{conversationId,turnId,conversationRevision}`.
- Tối đa **6 sequential steps**; kinds `READ|CHOOSE|PREPARE|AWAIT_CONFIRMATION|VERIFY|REPORT`; mỗi step có `id`, `dependsOn` (chỉ step trước), `state`, `observationRefs`, `selectedRefs`, optional `actionRef:AiPendingActionV1` locator. Không free-form executable plan do model tạo.
- `budget:{generationsUsed,readsUsed,toolsUsed,activeUsedMs}` và phase request locators. Counters lưu trước dispatch/tool invocation bằng existing revision/lease CAS; không tính hai lần replay hoặc reset sau reload/input.
- Chỉ lưu refs/fingerprints/bounded approved observations cần dependency; giữ source omissions/truncation/freshness. History text không thay được owner facts. `selectedRefs` phải từ displayed candidate set đúng revision, actor và source.
- Companion là authority cho parent progress, Operator/native owner là authority cho child action. Parent `actionRef` lookup original task/proposal khi khôi phục; không regenerate child. Dùng existing action admission request ID/PREPARED→BOUND recovery để giải cross-service attach failure.

**NEW internal functions** tại `companion.service.ts`: `loadComposition(actor, conversationId, turnId): Promise<AgentCompositionV1 | undefined>`; `advanceComposition(lease, expectedRevision, next): Promise<boolean>` dùng existing lease/writer-generation transaction; `reconcileCompositionAction(actor, composition): Promise<AgentCompositionV1>`. Không thêm public `/runs` API; project optional `composition` vào existing turn/conversation reads. Follow-up turn giữ `compositionRef:{turnId,revision}`, không copy authority sang nhiều turns.

### 3.3 Budgets và đơn vị pinning

- A2 standalone READ giữ **3 GENERATE / 8 physical READ / 2 entities mỗi turn**, one search stream. Không tăng để che compatibility/quality failure.
- A4 đề xuất **8 GENERATE / 12 total tool calls / 120,000 ms active** cho một composed task, **8 physical owner READ** trong đó, **2 selected entities**, tối đa **1 native write**. Đây là parent ceiling kế thừa Operator limits, **không cộng 3+8 thành 11 GENERATE**. Handoff truyền remaining envelope cho child; child vẫn bị giới hạn bởi own policy, lấy min. COUNT_TOKENS/failed/UNKNOWN phases được journal/account riêng, không biến thành generation refund.
- Waiting user/confirmation không cộng active execution; expiry/retention vẫn chạy. Reload/resume/correction trong cùng composition giữ cumulative counters. Budget exhaustion → PARTIAL, refs/checkpoint giữ nguyên; không child replacement để có budget mới.
- Pinning theo **một `AiProviderRequest`/phase decision**, không theo cả conversation/composition. Mỗi independent next decision sau SETTLED có thể nhận project theo RR. Không dùng next-step ID để thử lại failed/UNKNOWN decision.
- Owner verify/reconcile không cần model và không bị provider quota cản; vẫn giữ own bounded HTTP/time/concurrency controls.

### 3.4 Data flow và authority

1. User request → actor/consent admission → read existing pending child/composition trước khi lập request mới.
2. Resolve approved owner reads; validate observation identity/citations/omissions; model chỉ chọn allowed READ/clarify/prepare decision.
3. Persist refs + selected candidate revision → revalidate exact owner/source facts → native prepare. Same action request ID tạo cùng child, changed body reject.
4. Persist original action locator → render exact preview → **stop**. Assent text chỉ mở preview, không grant.
5. Trusted confirmation → owner rechecks current actor/revision/grant/fence → atomic effect/receipt/proof.
6. Owner readback → child outcome → parent progress/report. Lost ACK/outage: lookup/reconcile original locator; không inference hoặc execute replacement.

## 4. Dependency, parallel assignment và integration order

| Wave | Main Sol | Luna workers có ownership độc lập | Integration gate |
|---|---|---|---|
| 0 | W0 reconcile baseline, khóa contract deltas và A5 approval matrix | L1 source/contract review; L2 reuse existing tests inventory, read-only | I0: agreement scope/remaining live gates; không full audit |
| 1 | Own shared DTO/registry edits W3.1 + WR1 interfaces | L1 WR1–WR2 provider; L2 W3.2 owner/lane adapters; L3 W3.1 Web view; L4 contract tests; L5 review; L6 reserved | Main integrates types first, then provider/backend, then Web; I3 |
| 2 | W4.1 composition contract/CAS + counters shared files | L1 W4.2 continuity/selection; L2 W4.3 child reconcile; L3 progress UI; L4 restart/budget tests; L5 independent review; L6 WR3 qualification | I4 after A3 exit + affected A2 read compatibility |
| 3 | Enforce W5.0 approved scope; owner schema integration | L1 W5.1 Learning operations; L2 W5.2 owner contract/receipts; L3 W5.3 harness/UI; L4 tests; L5 independent review; L6 boundary acceptance | Owner tests/contract first; expose only after W5.2 gate; I5 |
| 4 | Final changed-boundary review, A6 handoff | Reassign a reviewer who did not implement delta | No full A6 qualification here |

Tối đa **6 Luna Extra High đồng thời**, không bắt buộc dùng đủ. Tool session ít slots hơn thì chạy từng batch theo cùng thứ tự, không đổi model hoặc vượt limit. Main hiện tại chịu trách nhiệm tổng hợp plan; “Main Sol” là vai trò executor theo yêu cầu, không claim đã đổi model phiên hiện tại.

Shared-file rule: Main giữ `packages/types/src/*`, Companion service, Prisma schemas và registry integration; worker gửi patch phần được giao, không sửa đồng thời cùng file. Provider worker sở hữu policy/quota/capability internals; Learning worker sở hữu owner/domain; Web worker sở hữu existing panels. Reviewer chỉ đọc. Không subagent tự start/stop runtime hoặc gọi provider song song: Main serialize bounded runtime checkpoints và ledger usage.

Mỗi handoff gồm exact files/symbols, input/output contract version, changed test names, command/exit/skips, evidence boundary, remaining issues; ghi trong execution section của **chính plan này** khi được authorize, không tạo plan/recap/evidence campaign song song. Không auto commit hoặc yêu cầu worktree; root/user constraints override workflow defaults.

## 5. Work packages A3 và Model Routing

Mỗi behavioral task áp dụng cùng micro-cycle: mở rộng regression hiện có → chạy RED đúng lý do → minimal implementation → GREEN focused suite/typecheck → review delta. Các commands ở §8 là **future commands**, không đã chạy trong lượt lập plan.

### W0 — Reconcile baseline và nhận đúng dependencies (Main, trước integration)

**Read/ownership:** four source documents ở header; current AI module guide, types, relevant owner/feature tests. Không chỉnh banner/ledger lịch sử ngoài scope.

- [ ] Ghi source commit + dirty-file fingerprint của những file sẽ dùng; phân biệt current source với historical deployed version. Capture approved runtime profile/schema/route/quota generation privately khi runtime được authorize, không ENV values.
- [ ] Carry đúng ba nhóm: A2 final parameter declaration compatibility; affected scoped READ/ref/citation flows dùng trong A4; unresolved action/provider locators liên quan recovery. Không chạy lại A0 process campaign hoặc mọi A2 case mặc định.
- [ ] Preserve A2 historical 12/18 GENERATE, 24 COUNT_TOKENS checkpoint và UNKNOWNs trong ledger gốc; unused allowance không tự authorize new run hoặc chuyển budget sang plan mới. Future A3–A5 live envelope ở §8 cần approval riêng.
- [ ] Nhận operation matrix W5.0 và routing policy §6 để PO có thể duyệt một lần cho chuỗi implementation. Nếu A5 chưa duyệt, A3/A4 vẫn làm được, A5 writes remain off.
- [ ] **A1 dependency entry gate:** pin reusable A1 request/profile/consent contracts, A/B admission/accounting, dispatch-certainty recovery, CREATE §9.9 và safe UI evidence. Trước real I3 acceptance cần A1 exit **hoặc PO explicitly approve bounded carry-forward**: giữ A1 TECHNICAL PARTIAL/security disposition lịch sử, nhận chỉ các affected provider/confirmation/recovery boundaries bằng WR1–WR3/I3 thay yêu cầu đóng full A1. Plan approval phải nêu carry-forward này; nếu không có thì source/unit work tiếp tục nhưng affected live acceptance chưa mở. Không suy mọi historical PARTIAL thành defect hoặc mở credential rotation audit; không miễn safety assertion đang thuộc I3.

**Deliverable/AC I0:** không outstanding authority ambiguity bị giấu; không claimed credential remediation/A2 technical PASS; affected provider schema phải qua fresh authorized compatibility trước real dependent composed acceptance. Source/unit work độc lập vẫn tiếp tục được.

### W3.1 — Pending-action projection và UI continuity

**Modify:** `packages/types/src/{ai-harness,learning-companion,learning-operator}.ts`; AI `learning-companion/companion.service.ts`, `learning-operator/operator-task.service.ts`; Web `learning-companion-panel.tsx`, `learning-operator-panel.tsx`, `learning-operator-state.ts`, `companion-clone-state.ts` trong folder nêu ở §2. BFF chỉ đổi nếu additive projection bị validator chặn.

**Consumes:** existing task/proposal/outcome và native `PersonalRoadmapCloneProposalView`. **Produces:** optional `pendingAction:AiPendingActionV1` trên turn/task views; old reader không cần field vẫn hoạt động. Internal pure projector **NEW** `projectPendingAction(input): AiPendingActionV1 | undefined` đặt cạnh projector hiện có, không file/service abstraction riêng.

- [ ] RED extend `packages/types/test/{learning-companion,learning-operator}.test.ts`: lane-specific binding; UNKNOWN không verified; legacy payload vẫn parse; forged wrong lane bị reject.
- [ ] RED existing Web state/clone/continuity tests: reload original preview, account switch clear hints, cancelled preview không hồi sinh, delete chat không undo committed plan; denial/outage copy không raw error.
- [ ] Implement view từ authoritative stored action IDs; map status thay vì đổi native enums. Native CONFIRMED nhưng thiếu receipt vẫn UNKNOWN, không READY để confirm/create lại. Local storage chỉ actor-scoped locators, không goals/private content/grants.
- [ ] Render cùng semantic states trong panels hiện có, keyboard/focus/disabled/loading/recovery controls rõ ràng; giữ NexEdu component/token contract. Implementation UI áp dụng nexedu-ui-system, design-taste-frontend theo context, shadcn/React/accessibility skills khi liên quan; không marketing layout hoặc redesign.
- [ ] GREEN focused types/Web tests + affected TypeScript checks; reviewer kiểm cả toast/console/error/log projection.

**AC:** mọi lane hiển thị chuẩn PREVIEW/WAITING_CONFIRMATION/UNKNOWN/VERIFIED; server vẫn là nguồn quyền; không migrate/delete outstanding records. Old conversation/task views hoạt động.

### W3.2 — Giữ exact CREATE / CLONE / APPEND lanes và idempotency

**Modify:** AI `companion.service.ts`, `operator-task.service.ts`, `operator-tools.ts`, `remote-operator-write.boundary.ts`; Learning `agent-owner.service.ts`, `personal-roadmap.service.ts` chỉ khi contract gap thật; không copy legacy Learning Operator runtime.

**Consumes:** `prepareRoadmapAction`, `bindAdmittedRoadmapAction`, `recoverRoadmapAction`, existing owner request/grant/execute DTO, native CLONE proposal. **Produces:** exact current lane action ref; không grant API mới.

- [ ] RED extend AI `test/learning-operator/operator-append.test.ts`, tools/task tests và Companion intent tests: correct source/target, 1–3 whole public Skills CREATE, full public Role CLONE không giới hạn bằng Skill search, APPEND exact own plan/revision/Skill.
- [ ] Bind observed A2 refs vào action options trước handoff; re-read/revalidate owner/source fingerprint tại prepare. Duplicate title/ambiguous source → clarification; changed target/revision → new preview, không reuse grant. Không silently truncate whole Role thành ba Skills.
- [ ] Reuse PREPARED→BOUND durable admission và deterministic action request identity. Lost handoff ACK → recover original task. Same body replay trả same child/effect; changed body cùng ID reject. APPEND already-present giữ native result, không duplicate placements.
- [ ] Keep native CLONE Web confirmation; CREATE/APPEND dùng exact Operator confirmation. Model/function output không được gọi confirm hoặc tự mở grant. Trong transaction owner checks vẫn phải còn.
- [ ] GREEN lane tests; real checkpoint I3 chứng minh mỗi action riêng (không thay live provider bằng scripted intent).

**AC:** three actions đạt exact target/preview/confirmation/receipt/readback; stale/cancel/expiry/denied giữ đúng status; sibling roadmaps unchanged. Mọi sửa owner bắt đầu từ caller search và chỉ sửa root cause đã chứng minh.

### W3.3 — Original-operation recovery, cancel/outage và writer races

**Modify:** AI write boundary/task service và `learning-operator/jobs/` reconciler hiện có; Learning owner fences/receipt lookup; Web clone/operator state chỉ chỗ mapping. Không queue/scheduler mới.

- [ ] RED selected tests trong AI `test/learning-operator/jobs/agent-job-recovery.test.ts`, Learning `test/agent-owner/agent-owner.database.test.ts`, Web clone/state: commit-before-ACK, owner outage at cancel, old writer takeover, concurrent confirms/cancel, feature-off receipt lookup.
- [ ] Pin original task/operation/command/proposal/receipt locators; ACK lost → original receipt then owner readback. Không replay business execute để tìm kết quả; không replacement CLONE khi CONFIRMED/unverified.
- [ ] Cancel sau commit trả committed/readback classification, không undo. Outage revoke chưa ACK không render cancelled. Stale lease/writer generation không grant/execute/update progress; preserve original uncertainty.
- [ ] Reuse `RECONCILE_OWNER` outbox/jobs; duplicate delivery không inference/effect mới. Quota/Redis provider outage không chặn owner proof recovery; owner unavailable giữ UNKNOWN cùng hướng kiểm tra lại.
- [ ] GREEN focused regressions rồi I3 real-process checkpoint một lần cho changed recovery boundary; không rerun full fault campaign sau từng lane.

**AC I3:** browser CREATE/CLONE/APPEND riêng + authenticated replay/hash/stale/expiry/race + original receipt/readback sau selected lost-ACK/owner outage. Unit fault injection bổ trợ, không thay required real owner/process evidence. Safety blocker chưa xử lý → chưa accept A3 affected lane; không reopen unrelated A0 history.

### WR1 — Routing requirements, profiles và protocol compatibility

**Depends:** W0; độc lập W3 owner/UI sau shared contract freeze. **Modify:** `agent-core/policies/ai-policy.ts`, `infrastructure/llm/provider-registry.ts`, `agent-core/tools/capability-definitions.ts`, `packages/types/src/ai-service.ts`; Companion/Operator provider adapters và call sites. Không đổi routing Creator/career/metadata.

**NEW contracts:** `AgentRoutingRequirementsV1 = {version:1, mode:'SINGLE_STEP'|'COMPOSED', sourceCount:number, requiresSynthesis:boolean, unresolvedReferent:boolean, reasoning:'STANDARD'|'COMPLEX'}`; strict bounded metadata, server builds/validates against actual observations/step. Không nhận model ID/project/tier từ browser. `AgentRoutingDecisionV1 = {version:1, group:'LIGHTWEIGHT'|'ADVANCED', reason:'SINGLE_STEP'|'MULTI_SOURCE'|'COMPOSED'|'ENTITY_RESOLUTION'|'COMPLEX_REASONING', policyVersion:string}`.

- [ ] RED `test/agent-core/policies/ai-policy.test.ts`: four models × A/B profile projection; main/secondary order; exact model-limit config accepts intended four keys; missing/unknown bucket/profile fails closed; unrelated capability profiles unchanged.
- [ ] Implement **NEW** pure `resolveAgentRouting(requirements: AgentRoutingRequirementsV1): AgentRoutingDecisionV1` trong policy hiện có; expose optional routing requirements only for Agent purposes in shared capability DTO. Trusted feature builds requirements; capability service recomputes/validates rather than trust unbounded hint.
- [ ] Add **NEW config** optional `agentModelEligibility` vào existing project descriptor: map model ID → `{capabilities:('COMPANION_INITIAL'|'COMPANION_READ'|'OPERATOR')[],state:'DISABLED'|'QUALIFICATION_ONLY'|'ENABLED',qualificationVersion:string,bucketId:string}`. Missing entry/capability mặc định **DISABLED cho routing-v1**; không suy từ project-wide verified/freeTier hay positive quota. QUALIFICATION_ONLY chỉ dispatch cho explicit approved technical fixture scope/allowlisted actor trong bounded WR3 run, không user flag tự bật; vẫn central admission/pinning/budget. Chuyển ENABLED sau evidence đúng pair/capability/version; legacy route khi flag v1 off giữ policy cũ.
- [ ] Đổi parser `modelLimits` từ require exact all-model key count sang strict **known-model partial map**, reject unknown keys/nonpositive limits, missing model không eligible và không fallback default silently. Legacy explicit three-model config vẫn load các model cũ; thiếu 3.6 chỉ disable pair đó, không làm toàn A/B unavailable. Unit test missing/partial/unknown-key cases. Khi implementation authorize, privately cập nhật/verify project config bằng existing validation path và actual quota/bucket input; không in keys hoặc zero accounting để onboard model.
- [ ] Add 3.6 model config/profile, version/pricing/terms/approval bindings for both groups. Preserve existing consent: grouping cùng rights/terms không cần xin consent mỗi project; nếu profile/data-use scope khác, return CONSENT_STALE trước dispatch, không silently widen consent.
- [ ] Replace model-name-based thinking switch (`model === advanced`) bằng qualified per-model settings trong profile. Không đoán 3.1/3.6 hỗ trợ cùng thinking level. Keep context/output/input bounds và countTokens payload match generation payload.
- [ ] Sửa **cả preflight callers**: `AiCompanionProvider.generateCompanionAnswer/generateReadDecision`, `AiDecisionProvider.decide`, `getCapabilityProfile/assertCapabilityAvailable/getRuntimeCapabilities`. Trả stable approved **strategy profile** cho consent/config, không disable cả capability chỉ vì fixed Main model hết capacity trong khi Secondary hợp lệ. Per-request group+capacity quyết định tại `submitCapability`; aggregate availability không hứa mỗi group available. Disabled/policy/global-authority failures vẫn fail closed. Owner `assertCurrentPolicy/assertConsent` phải nhận đúng version mới; old accepted tasks chỉ tiếp tục trong old approved scope, không broaden consent.
- [ ] RED/GREEN registry/provider tests cho initial Companion, read-v1, Operator schema: whole declaration không unsupported keyword/dialect, one capability-specific argument object, strict server args không strip extras; invalid/refusal khác owner unavailable. Không sửa strict args để làm model output PASS.

**AC:** complex CHAT và simple TOOL route khác nhau đúng policy §6; protocol compatibility test là unit-only cho tới WR3; models mới mặc định không eligible live khi chưa có approved profile/config/quota identity.

### WR2 — Main/Secondary selection trước request pin, quota bucket isolation

**Modify:** `capabilities/ai-capability.service.ts`, `infrastructure/llm/{provider-registry,gemini-quota.store}.ts`; `prisma/schema.prisma` nếu lưu routing snapshot. Tests ở `test/capabilities/` và `test/infrastructure/llm/`.

**Consumes:** routing decision, existing project RR và quota recovery. **Produces:** one immutable selected profile/model/project/request; protected diagnostics khi không candidate.

- [ ] RED existing capability/quota tests: healthy A/B alternate independent requests; request replay không advance cursor; Main hết trên A nhưng B available chọn Main B; cả Main unavailable mới Secondary; cross-group không xảy ra; after persisted request không đổi dù NOT_SENT; COUNT UNKNOWN không fallback dù GENERATE NOT_SENT; Redis/global gate outage fail closed.
- [ ] `AiProviderRegistry.getCapabilityCandidates` nhận optional routing decision cho Agent purpose; return grouped profile candidates nhưng **RR cursor luôn hai projects**, không RR trên bốn profiles. `resolveCapabilityProfile` duyệt thứ tự §6.2, không HTTP inference probe để chọn candidate.
- [ ] `submitCapability` lookup replay/hash trước routing; select → validate consent/policy → persist immutable profile → attempt journal → quota admit → dispatch. Race capacity sau pin → existing safe stop/checkpoint, không quay lại candidate loop.
- [ ] Extend `requestPayloadHash()` bằng validated routing requirements + routing policy version cho v1 requests. Missing routing metadata giữ legacy hash algorithm qua explicit legacy branch; không recompute historical hashes theo schema mới. Same request ID nhưng changed requirements/group semantics/input/profile phải REQUEST_MISMATCH trước dispatch, test cả replay legacy và v1. Selected project/capacity runtime state không thuộc caller payload hash, đã pin riêng trong stored request.
- [ ] Thêm optional `routingSnapshot Json?` vào existing `AiProviderRequest` với policy/group/reason/selected profile version, quota bucket ID/generation và safe skipped reasons; existing model/project columns vẫn authoritative. Create AI-owned `services/ai-service/prisma/migrations/20261104000000_agent_routing_snapshot/migration.sql` (chọn prefix chưa dùng nếu collision), chỉ ADD nullable JSONB column. Legacy null đọc như LEGACY route. Không raw prompts/keys/COT; không bảng routing history.
- [ ] Verify actual bucket map từ approved project config/provider quota source. Nếu models share bucket, reserve/checkpoint theo `(project,bucket,provider window,generation)`; model remains per-attempt attribution. Không tự cộng counters nhiều model để đoán shared usage. Existing non-empty model pools chuyển bằng fenced quiescent journal-derived cutover theo Standards §10; thiếu coverage giữ bucket fail closed tới fresh Pacific-day cutover. Không zero/reset/copy HOLD.
- [ ] Availability theo project/bucket; alias mapping phải phản ánh shared cooldown/quota trong cùng project, không lây A→B. Key rotation không pool mới. Replay/settlement đọc stored bucket generation, không current config để đổi attribution historical attempt.
- [ ] GREEN focused capability/quota recovery tests; owner recovery không bị routing flag/off ảnh hưởng. Typecheck/build only cho shared schema/migration consumers.

**AC:** không hơn một immutable model/project cho một request; main priority, RR/isolation đúng verified bucket; no eligible candidate safe stop; global failure reason khác pool capacity; diagnostics đề nghị PO thêm C/D/E, không tự gửi message ra ngoài.

### WR3 — Bounded compatibility và routing integration checkpoint

**Depends:** WR1–WR2; có thể qualification song song W3 source work nhưng runtime do Main serialize. **Extend:** existing provider/capability tests và `tests/e2e/roadmap/learning-companion.spec.ts`; không script runner mới.

- [ ] Unit matrix cover 8 model/project combinations × actual Agent protocol branches (Companion initial, READ continuation, Operator), route boundaries §6 và disabled/unqualified candidates.
- [ ] Privately verify A/B binding, profile/terms, actual RPM/TPM/RPD/bucket map; source defaults là limits configured, không bằng chứng available/remaining. Không stress exhaustion để khám quota.
- [ ] Future authorized real calls: ít nhất một valid structured decision/usage journal cho mỗi **8 combination** trước khi claim cả tám eligible. Phân bổ initial/read-v1/Operator branches cho từng model, supplement missing model/protocol pair chỉ trong budget còn lại; pair chưa verified vẫn capability-ineligible, không suy text PASS thành tool PASS. A/B equivalence không miễn profile/schema checks.
- [ ] Bounded browser flows I3/I4 dùng routing thật; record actual selected project/model/certainty/usage. Controlled quota denial/fault injection test fallback là **scripted safety**, không gọi nó real exhaustion/capacity benefit.

**AC:** eligible matrix chỉ đánh dấu đúng capability/model/project có evidence. Nếu 3.1/3.6/3.8 không qualified, keep off candidate và báo PARTIAL đúng row, không đổi model choice hoặc hạ requirements. Latency/token measurements là bounded baseline, tổng chất lượng thuộc A6.

## 6. Model Routing v1 — chính sách cụ thể đề xuất phê duyệt

### 6.1 Complexity và chi phí classification

| Điều kiện theo structured state | Group | Ví dụ |
|---|---|---|
| Single bounded answer hoặc một exact READ; không compare/dependency/ref ambiguity | Lightweight: **3.5 → 3.1** | Giải thích vòng lặp; đọc exact public Docker Skill; preview native CLONE đã chọn đủ source, phần deterministic không cần provider |
| `mode=COMPOSED`, `requiresSynthesis=true` với ≥2 nguồn, unresolved referent cần reasoning, hoặc explicit complex reasoning decision | Advanced: **3.8 → 3.6** | So sánh Python/Backend rồi chọn Data Engineering; chat phân tích trade-offs nhiều ràng buộc, dù không tool |
| Native confirmation/execute/verify/cancel/reconcile | Không provider | Exact grant, receipt lookup/readback; không “Advanced cho chắc” |
| Ambiguous operation chưa đủ target, forbidden export hoặc unsupported write | Clarify/safe stop | Advanced không có quyền tự đoán target hoặc mở quyền |

Code quyết định group từ requirements, không hard-map Companion/Operator/CHAT/TOOL hoặc tên CREATE. Với natural CHAT chưa có structured complexity signal: initial Lightweight decision có thể trả **NEW** `REQUEST_ADVANCED` kèm enum reason `MULTI_CONSTRAINT_REASONING`, không kèm private text/reasoning chain. Chỉ cho phép một lần ở initial decision, trước tool/owner prepare, **sau khi request Lightweight đã SETTLED và decision được validate**; persist decision rồi tạo next phase request trong cùng turn/envelope. Advanced không phát `REQUEST_ADVANCED`, không return xuống Lightweight. Đây là **task progression**, không fallback/retry khi lỗi. Không escalate nếu phase trước failed/UNKNOWN. Initial call và Advanced call đều tính budget; không hidden classifier request. Missing routing decision → default Lightweight, không regex đa nghĩa hoặc nâng tất cả CHAT dài lên Advanced.

Existing typed READ/compare/composed state đủ để chọn Advanced trực tiếp, không classifier call. WR1 phải mở rộng strict decision schema, registry allowed function và caller journal cho `REQUEST_ADVANCED` cùng nhau; unit test ordinary chat stays one generation, complex CHAT ≤2 initial generations và toàn turn ≤3. Nếu scope approval không chấp nhận overhead này, complex free-form CHAT chưa đủ signal được ghi deferred, **không claim v1 đầy đủ complexity CHAT**. Đề xuất mặc định của plan là duyệt bounded signal trên.

Implementation binding cho signal: thêm function declaration `request_advanced` chỉ vào initial Lightweight allowed functions; parser trả strict `{kind:'REQUEST_ADVANCED',reason:'MULTI_CONSTRAINT_REASONING'}`. Add phase `INITIAL_ADVANCED` vào versioned Companion journal, request ID derive từ cùng actor+turn+literal phase bằng existing deterministic ID helper; input hash bind original generation input + settled initial decision ref, không model-supplied request ID. Initial SETTLED decision đã count, Advanced phase persist/counter trước dispatch; repeated processing lấy journal existing phase, không mint ID mới. Advanced call không advertise `request_advanced`; read-v1 REFINE/SYNTHESIZE giữ phases hiện có và vẫn tổng ≤3 generations mỗi standalone turn. Corrupt/missing phase linkage fail closed, không auto infer/escalate.

Extend current journal phase union `DECIDE|REFINE|SYNTHESIZE` với `INITIAL_ADVANCED`, giữ v1/v2 readers. Transition chính xác: validated Lightweight SETTLED → CAS persist `ADVANCED_PENDING` cùng deterministic request ID/input hash, tăng **existing durable generationCount** và reserve existing spend → submit Advanced once → journal result. Lease loser/reload đọc same pending ID; FAILED/UNKNOWN không advance. Parent composition tính cùng phase usage, không counter/classifier budget riêng.

### 6.2 Candidate order, fallback và pinning

1. Gate global authority/Redis/consent/purpose/data rights trước candidate selection; failure ở đây không fallback.
2. Resolve group; dùng existing atomic project RR một lần/request để xác định start project A hoặc B.
3. Duyệt **Main@start → Main@other → Secondary@start → Secondary@other**. Main có priority trên toàn pool; Secondary chỉ khi cả hai Main preflight ineligible. Scan tối đa bốn candidates, **không provider calls** trong scan. Skip only disabled/unqualified/profile-incompatible/HOLD/quota/cooldown/project unavailable.
4. Persist chosen profile/model/project/bucket snapshot trước COUNT_TOKENS. **Không thay model/project sau persist**, kể cả attempt local NOT_SENT; đây là conservative v1 policy mạnh hơn việc chỉ cấm sau GENERATE. Replay chỉ lookup same request; explicit recover chỉ bước unfinished chứng minh chưa dispatch và cùng pin, không tự start candidate chain lại.
5. Sent/UNKNOWN tại COUNT hoặc GENERATE, 429/503/network/invalid result sau dispatch: giữ accounting, không chain Secondary/other project. Invalid semantic response không phải lý do thử model khác.
6. Không cross-group fallback, hedging, parallel inference hoặc per-key pool. Toàn group unavailable → safe stop/checkpoint và existing manual flow. Không tự nâng spend/limits hoặc daily Learner quota.

**Example:** A3.8 HOLD/B3.8 healthy → B3.8, không A3.6. Cả A/B3.8 unavailable, A3.6 approved/available → A3.6 theo RR order. A3.8 COUNT sent UNKNOWN → không B3.8/A3.6 dù GENERATE chưa gửi.

### 6.3 Qualification/rollback facts

Research §10 đã chọn bốn models, **không chứng minh** tất cả compatible, độc lập quota hoặc hiệu quả capacity gấp đôi. 3.5 8/8 và 3.6 6/8 chỉ đúng rubric/sample lịch sử; 3.1/3.8 chưa evaluated trong vòng đó. Plan không nghiên cứu model lại, không suy model mới tốt hơn. Gemma không thuộc v1. Khi unqualified/incompatible, giữ candidate off và báo PO cụ thể, không silently substitute.

Routing rollback ngừng assignment mới theo policy version trước, giữ current requests pinned và journals/generations; không sửa stored model/project hoặc clear Redis. Legacy single-model readers vẫn hiểu rows null routing snapshot. Profiles/terms version cũ chỉ giữ để đọc/reconcile, không mở live trái approval.

## 7. Work packages A4–A5

### W4.1 — Versioned sequential composition và cumulative budget

**Depends:** W3.1 shared projection; A3 I3 trước real action integration. **Modify:** types `learning-companion.ts`; AI `companion.service.ts`, `companion-read-journal.ts`, Operator task/runner chỉ remaining-budget/parent ref; không Prisma table mới.

- [ ] RED extend `test/learning-companion/companion-read.test.ts`, `companion-read-journal.test.ts`: same origin composition/revision, duplicate follow-up, CAS loser không double dispatch, legacy turn no composition đọc bình thường; parent/child combined calls không vượt §3.3.
- [ ] Add strict `AgentCompositionV1`/optional `compositionRef` và functions §3.2. Reuse `operatorAdmissionLock`, `lockConversation`, `lockCompanionTurn` và lease/writer-generation guards; origin actor/conversation/turn immutable. Server rejects client step arrays/budgets/action state.
- [ ] Persist next-step request ID/counter trước dispatch, accepted observation trước advance. Crash ở giữa read/projection lưu refs+physical read usage, không repeat completed reads khi source còn valid; revalidation là physical call mới tính budget. Exactly-once non-replay cho provider dựa journal, không chỉ step state.
- [ ] Parent→child handoff truyền remaining bounds bằng trusted descriptor, không nhận từ browser. Child usage projection cộng vào parent một lần theo unique child/attempt reference; có pending child thì lookup trước, không admission task thứ hai. Không đổi global Operator defaults.
- [ ] GREEN focused tests/typecheck; no migration ngoài routing optional metadata. Expiry/payload purge xóa bounded payload đúng retention nhưng giữ minimal unresolved locator/journal, không mở indefinite task execution.

**AC:** one authority for parent progress; no independent runner/job; old tasks/readers không đổi; reload/worker takeover không reset counters hoặc repeat finished work.

**Persistence/retention contract bổ sung bắt buộc:** extend versioned `LearningCompanionTurn.usageJournal` bằng optional `recoveryLocator:{version:1,originTurnId,childTaskId?,nativeCloneTurnId?,operationId?,proposalId?,commandId?,receiptKey?}`; chỉ IDs đã authoritative, không goals/notes/observations/grants. Ghi locator cùng transaction attach composition/child; native CLONE luôn có `nativeCloneTurnId=originTurnId` trước preview nên lost preview ACK vẫn lookup owner by-turn được. Khi purge payload, clear `input/result` (bao gồm composition/observations) đúng TTL nhưng giữ minimal locator + phase uncertainty metadata trong journal; không restore transcript để recovery. `cleanupExpired/deleteConversation` giữ turn row và conversation tombstone tối thiểu nếu locator còn owner COMMITTED-unverified/UNKNOWN/provider unresolved; không cascade-delete. Sau reconcile terminal, ordinary metadata TTL/disposition mới cho phép purge, giữ receipt/fence ở owner theo existing owner policy. Expire execution ở 24h không expire receipt lookup. Sau payload purge UI chỉ derive original action status từ locator và owner, không dựng lại step content hoặc resume inference. Regression purge-then-lookup cho cả Operator và native CLONE là W4.1 gate.

**Post-completion CAS contract:** `reconcileCompositionAction` đọc owner/child outside transaction; sau đó `lockConversation` + `lockCompanionTurn`, check trusted ownerId/conversationId, expected turn revision và `composition.revision`; apply only matching immutable action locator/proposal/operation. Increment cả turn revision và composition revision trong guarded update. On CAS loss discard snapshot và lookup lại, không overwrite cancel/selection mới. Cancel/revoke/expiry cũng dùng cùng lock/revision path; owner commit fact thắng display intent-cancel, không downgrade verified/committed thành chưa từng apply. Không network/provider trong transaction. Khi result đã purge, chỉ CAS turn revision + minimal journal locator, derive status khi đọc; không ghi composition payload trở lại. `advanceComposition(lease,...)` chỉ dùng khi RUNNING; completed origin transitions dùng method hẹp này, không giả lease còn sống.

**Accounting units:** `usageJournal` + central `AiProviderAttempt` và child `LearningOperatorUsageAttempt` là authority; composition counters chỉ deduped projection theo `(childId,attemptId,phase)` và stable `readCallId/toolCallId`. Tách `generationSlotsReserved` (debit trước submit, ceiling 8 parent/3 standalone) khỏi `generationsUsed` (physical GENERATE dispatch theo journal), `countTokensDispatched`, `generationUnknown`; NOT_SENT không physical count nhưng slot không tự hoàn lại/replacement. `readsUsed` là bounded owner-READ initiation slots (bao gồm revalidation, reserve trước HTTP; uncertain initiation giữ consumed, diagnostics report unknown physical status riêng), tối đa8; `toolsUsed` là allowlisted tool invocation slots gồm read/prepare, không cộng trùng mỗi HTTP response hoặc confirmation/receipt lookup; tối đa12. Owner confirmation/effect/reconcile có separate bounded command controls, không model tool budget để chặn recovery. Parent projection merge journal bằng max/reconcile unique refs, không cộng lại totals mỗi poll. Campaign §8.3 chỉ count physical phases; request limits reserve conservatively để không vượt physical cap khi crash. Unit tests phân biệt 24 attempt records/12 dispatched và reload không double-charge.

### W4.2 — READ → compare → exact choose → native action

**Modify:** `companion-read-continuity.ts`, `companion.service.ts`, `companion.controller.ts`; Web panel/context picker; `packages/types/src/learning-companion.ts`; `apps/web-client/src/lib/server/learning-companion-bff.ts`; Learning `agent-facade/agent-facade.controller.ts` và `ai-client.ts` scoped forwarding.

**NEW** `SelectComposedActionV1` branch của `companionRoadmapActionRequestSchema`: `{action:'SELECT_COMPOSED_ACTION',requestId,expectedRevision,selection:{originTurnId,expectedTurnRevision,compositionRevision,displayedSetFingerprint,ref:AgentRoadmapEntityRefV1},operation:'CLONE'|'CREATE'|'APPEND'}`; CREATE/APPEND còn yêu cầu matching existing Operator consent và exact typed destination khi liên quan. Source kind/ID validated server-side against authoritative `readView`, không submit title làm target. Legacy create/recovery branch giữ nguyên strict behavior.

Existing public `POST /api/learning-companion/conversations/:id/actions/roadmap` BFF/façade nhận branch mới, forward tới **NEW internal** `POST conversations/:conversationId/actions/roadmap/select` ở Companion controller. `selectComposedAction(actor,conversationId,input): Promise<{composition:AgentCompositionV1,action:{lane:'NATIVE_CLONE',originatingTurnId,sourceRoadmapId}|{lane:'OPERATOR',taskId,turnId,revision}}>` dùng admission/conversation/turn locks + request hash/revision CAS; không gọi existing GOAL_TO_SKILLS admission với CLONE. Native descriptor chỉ cấp selected preview context, **không grant**; Web vẫn gọi existing personal-roadmap preview/create. Same request/body trả same selection/child, changed body reject. Post-completion origin JSON chỉ được update qua method hẹp này hoặc server `reconcileCompositionAction`, không public arbitrary result update. Turn GET project optional composition riêng vì current answer/result schema strict. Native attach/recovery dùng owner by-turn proposal; status/receipt không nhận từ browser.

- [ ] RED continuity/read tests: Python discovery → compare two returned candidates → exact Data Engineering choice → native CLONE ref; duplicate names/ordinal after list changes ask again; page context mismatch không retarget; prompt injection trong titles không instruction.
- [ ] Resolve selection từ displayed order/revision đã persist; `resolvePriorReadView` rechecks actor/conversation/source/fingerprint và max2 selected entities. Không dùng fresh search ordering cho “cái thứ hai”. Preserve unavailable/truncated/omissions khác no match.
- [ ] Pin required earlier observations trong composition dependency refs. Provider input build selected read facts từ server-validated refs; không chỉ recent `slice(-2)` nếu bỏ dependency. Payload vẫn bounded; quá giới hạn → partial/ask narrower, không export toàn history.
- [ ] User-selected exact source chuyển thẳng native CLONE preview; **không model call sau selection nếu deterministic đủ**. CREATE/APPEND tiếp tục existing Operator handoff khi thật sự cần preparation. Owner/source stale → re-preview + confirmation mới.
- [ ] UI hiển thị progress ngắn: đã tìm/đang so sánh/cần chọn/chờ xác nhận/đang kiểm tra. Không in checkpoint/lease/model/project architecture cho Learner.

**AC:** Master A4 example đi xuyên cùng conversation tới verified CLONE, dừng exact approval. Unsupported REMOVE trước A5 chỉ read + manual handoff; no hidden write. General CHAT ngoài flow không tự tạo composition.

### W4.3 — Resume, user changes và partial outcomes

**Modify:** Companion cancel/delete/expire/claim/reconcile + Operator owner recovery và existing Web continuity state. **Tests:** read-journal/continuity, jobs recovery, Web panel continuity; one new persistent `test/learning-companion/companion-composition.test.ts` chỉ nếu existing read suite không còn ownership rõ cho restart/child cases.

- [ ] RED restart windows: sau accepted READ; sau persist provider phase trước/after dispatch; sau owner prepare trước attach; commit trước ACK; two workers; topic/account switch; budget exhausted; user revoke vs concurrent confirm.
- [ ] Resume lookup exact request journal, existing action admission binding/child/proposal/receipt trước mọi work. Completed steps không replay. UNKNOWN terminal cho inference progression, chỉ original owner reconcile được tiếp tục. Explicit recover unfinished NOT_SENT theo existing same-request policy, không new inference ID.
- [ ] Topic switch/dissent terminalizes pending intent/step; revoke existing child qua owner boundary và render actual result. Revoke unavailable → uncertainty; không remove recovery control hoặc revive proposal khi quay lại topic.
- [ ] Partial report phân biệt read done/action unconfirmed, committed but current data changed, owner unverified, unavailable và budget stop. Show original operation recovery link; không hứa atomic rollback xuyên steps/owners.
- [ ] GREEN + I4 bounded process restart/browser; compare before/after usage totals, current owner revision và exact action count.

**AC I4:** one full Master example, one topic switch/unsupported handoff, selected restart/cancel/UNKNOWN/budget negatives. Không full qualification corpus, không long-term memory.

### W5.0 — Operation permission và semantics matrix (PO gate)

**Depends:** A3+A4 evidence, không chỉ source tests. Main chuẩn bị contract deltas song song; **không expose/execute A5 write trước explicit approval**. Approval toàn plan chỉ đủ nếu PO explicitly chọn các operation rows và retention semantics dưới đây; không suy từ “tiếp tục A5”.

| Operation đề xuất | Exact scope và preview | Giới hạn / quyết định cần duyệt |
|---|---|---|
| **REMOVE_PLACEMENTS** — primary slice đáp ứng Master A5 | Một ACTIVE owned plan; exact placement IDs; Docker matching theo canonical Item/placement identity; list từng placement/relations/choices/note-selection impacts trước confirm | Không delete canonical Item/global progress, không remove whole roadmap hoặc siblings. Đề xuất giữ native SAVE retention như W5.1, không undo |
| **RENAME_TITLE** — UPDATE tối thiểu | Một ACTIVE owned plan, before/after normalized unique title, expected revision; không đổi document/progress | Chỉ rename; không arbitrary metadata/content UPDATE; archived plan phải manual restore, không auto restore |
| **REORDER_PLACEMENTS** | Một group của một ACTIVE owned plan; complete permutation chính xác các IDs trong group, before/after order | Không chuyển group/branch, không đổi prerequisite/choice/ref, không schedule/mastery logic; structural validator reject invalid ordering |
| NOT APPROVED trong v1 | Whole-plan delete/archive/restore, arbitrary SAVE/UPDATE, edit private content, relation/branch/choice editing, inverse undo, grading/mastery/payment/publish | Existing `ARCHIVE_CREATED_PLAN` chỉ compensation hẹp của task có proof, không quyền archive tùy ý |

PO có thể duyệt subset. Khi một row chưa được duyệt, mark **NOT AUTHORIZED / DEFERRED**, giữ manual handoff; không gọi A5 toàn bộ COMPLETE nếu approved acceptance slice còn thiếu. Nếu PO muốn broader UPDATE/undo khác matrix, đó là scope amendment, không tự đoán.

### W5.1 — Deterministic owner edit preparation và impact

**Owner:** Learning. **Modify:** `personal-roadmap.service.ts`, `personal-roadmap-structure.ts`, `personal-roadmap-command.ts`; types `personal-roadmap.ts`, `ai-owner.ts`. Reuse manual SAVE transaction; không model-generated full document. **NEW internal signature:** `prepareAgentEdit(actorId, recipe:OwnerEditRecipeV1): Promise<OwnerEditPreviewV1>`, implementation cạnh existing prepare helpers, không service mới.

**NEW strict recipes**, sau W5.0: common `commandId,planId,expectedRevision`; REMOVE `mode:'REMOVE_PLACEMENTS',placementIds` unique max20; RENAME `mode:'RENAME_TITLE',title` 1–200 theo current normalization; REORDER `mode:'REORDER_PLACEMENTS',groupId,placementIdsInOrder` complete permutation (max current document/group bound, không arbitrary caller list). Server computes next document/diff; không accept client `document`, hashes hoặc impact claims.

- [ ] RED extend Learning `personal-roadmap.service.test.ts`, `personal-roadmap-structure.test.ts`: two Docker placements cùng plan và sibling plan; explicit subset vs ambiguous intent; current-owner denial; stale revision; retained refs/origin unchanged; choice/branch graph validity.
- [ ] REMOVE chỉ IDs đã chọn; incident relations/candidate memberships được đưa vào preview cùng exact deterministic structural diff. Nếu xóa làm invalid required choice/branch/group invariant mà không có unambiguous approved repair, reject **UNSUPPORTED_COVERAGE** và manual handoff; không invent prerequisite nối tắt hoặc cascade ngoài approved diff. Empty optional scaffolding chỉ prune theo existing validator semantics, phải preview.
- [ ] Retention proposal: giữ current SAVE behavior — archive removed resource selections; preserve context as `[Ghi chú bối cảnh]` trong owner learning-state notes, note >5000 chars reject; global actor+canonical Item self-reported progress không xóa; active view filters removed placement cursor/skips/notes. Same exact placement re-add có thể recover native state, **không quảng bá undo**. Preview nói rõ phần loại khỏi roadmap và dữ liệu học được giữ; không leak private notes sang provider.
- [ ] RENAME dùng existing normalized unique ACTIVE title policy; conflict → safe suggestion/re-preview, không đổi title âm thầm. REORDER giữ exact set/refs/groups/relations/choices/progress; chỉ order trong selected group. No-op preview rõ no change, không giả commit.
- [ ] Build preview bind source document revision/hash và state/progress epoch phù hợp current owner verification; không reset progress để tạo proof. Thay đổi state impact trước confirm → stale/re-preview theo semantics đã duyệt.
- [ ] GREEN focused owner tests. Không sửa global canonical progress hoặc historical receipts/data khi test cleanup.

**AC:** deterministic diff đầy đủ, blast radius một owned plan và approved IDs; same Item elsewhere unchanged; invalid graph/collision/overflow reject trước grant/effect. Manual SAVE callers behavior preserved.

### W5.2 — Owner prepare/grant/execute/receipt/readback trước harness exposure

**Modify:** types `ai-owner.ts`, `learning-operator.ts`; Learning `agent-owner.service.ts` và owner controller/scopes only needed branches; Learning-owned Prisma schema/migration **chỉ nếu existing receipt/proof payload không đủ**. AI remote-owner client/write boundary chỉ sau owner contract GREEN.

- [ ] Extend existing recipe/preview discriminated unions và task admission kind **NEW** `EDIT_OWNED_ROADMAP` với operation allowlist đã duyệt. Preserve SKILLS/ADD_SKILL/ARCHIVE và legacy task readers. Không reuse GOAL_TO_SKILLS bằng cách giấu destructive operation trong goal text.
- [ ] RED owner database tests: exact hashes/preview/grant; concurrent confirm/cancel; source revision/state stale; wrong actor; writer permit expired/takeover; same command/body replay; changed recipe same ID reject; lost ACK original receipt.
- [ ] Reuse owner admission/control epoch, confirm transport trust, current writer permit và `saveWithBoundary` để native SAVE effect + native command receipt + Agent proof commit **cùng transaction**. Không gọi public SAVE rồi ghi proof sau transaction. If current helper transaction interface thiếu edit callback, mở hẹp helper hiện có, không two-phase commit.
- [ ] Readback verify exact title/order/membership diff + expected revision và preserved progress/state. Proof giữ exact kind/targets, recipe/effective/document/init-state hashes và receipt key. Applied-then-changed khác failed/unknown; REMOVE readback không chỉ kiểm plan tồn tại.
- [ ] Protected native errors → approved business codes/copy, không raw exception/DB/private note ra response/log. GREEN real owner DB invariants dưới guard; migration nếu có phải additive/data-preserving, không reset.

**AC:** owner independently rejects forbidden/unapproved op kể cả AI crafted payload; no effect without exact grant; no duplicated effect after ACK loss. Chỉ sau gate này registry mới advertise A5.

### W5.3 — Narrow registry, confirmation UI và exact A5 journey

**Modify:** existing capability definitions, Companion action decision/pending intent, Operator task/tools, provider protocol, Web existing preview panels, relevant BFF validators. No generic `execute`, `save_document` hoặc HTTP mutation tool.

- [ ] Add only approved `prepare_remove_placements`, `prepare_rename_title`, `prepare_reorder_placements` definitions. Tool args dùng exact observed owned refs/placement IDs; public/owned duplicate names và multiple Docker placements phải clarification/explicit selection, không first-match.
- [ ] Availability gate theo operation+owner contract/profile/consent, không chỉ frontend. Unapproved row remains UNSUPPORTED/manual; inference never grant. Complex impact reasoning dùng Advanced requirements, deterministic exact preparation/execute không cần provider.
- [ ] Preview before/after và note/progress/selection retention bằng tiếng Việt; destructive CTA exact confirmation, không assent auto-confirm. Reuse dialog/form/accessibility components; new fields validated in shared strict schema.
- [ ] RED/GREEN focused corpus cases: “bỏ Docker trong Java Backend” exact selection; siblings unchanged; title conflict; reorder not permutation/another group; stale source; unauthorized; injected item label; replay/ACK loss. Extend existing owner/Web tests thay tạo suite cho từng helper.
- [ ] I5 browser/API/owner readback mỗi approved operation riêng; verify native receipts/revisions, mutation count, untouched sibling/global progress, safe UI errors. New provider decisions nếu cần phải dùng real provider evidence, scripted deterministic safety labeled riêng.

**AC I5:** mỗi approved row đạt exact preview→confirmation→receipt→readback và negatives; gate off không ảnh hưởng manual management hoặc unresolved recovery. Không broad undo hoặc domain expansion ngoài matrix.

## 8. Acceptance matrix và focused verification

### 8.1 Gates và mức evidence

| Gate | Assertion bắt buộc | Evidence khi execution được duyệt | Không dùng thay thế |
|---|---|---|---|
| I0 / affected A2 | Final Gemini parameter declaration hợp lệ; exact READ IDs/fingerprint/citation/isolation dùng cho A4 | One fresh authorized compatibility case và representative public/owned/compare reads dùng trong I4; giữ A2 historical failures | Offline schema PASS không live PASS; không bắt chạy lại toàn A2 để mở source work |
| Routing | Four models, A/B, Main priority, bucket/pin/UNKNOWN, simple TOOL/complex CHAT | WR1/2 unit+real Redis/AI DB safety; WR3 live eligible protocol matrix; usage/journal actual phases | Injected quota denial không real exhaustion; 8 model samples không quality qualification |
| A3 CREATE | Whole public Skills, preview/exact confirm, one native create, matching receipt/proof/readback/reload | Normal Web→Kong→Learning/AI→provider→Owner path, fixture ID và owner revision | Existing §9.9 evidence reusable trước boundary change, không scripted provider thay real changed-boundary |
| A3 CLONE | Full exact public source, native proposal/source hash/15m expiry, receipt/readback; no replacement after uncertainty | Browser explicit confirm + authenticated native proposal lookup/replay; owner command/proposal proof | Operator grant/proof không phải native clone proof; CONFIRMED không effect PASS |
| A3 APPEND | Exact owned plan/revision, whole Skill, dedup, unrelated plan unchanged | Browser + authenticated replay/stale/cancel, native SAVE receipt/readback | Model PREPARE/PREVIEW không commit PASS |
| A3 recovery | Lost ACK, cancel/outage, concurrent confirm, writer takeover, feature-off receipt lookup | Focused real-process/owner test at changed boundary + browser truthful status; deterministic injected tests riêng | Unit fault tests không prove process restart hoặc real provider |
| A4 composition | Python discovery→compare→Data Engineering CLONE, approval stop, same conversation, no repeat after restart | One end-to-end real case with step/child IDs, exact owner outcome and before/after counters; selected restart/budget/topic-switch negatives | Single READ hoặc single action PASS không composed PASS |
| A5 per approved row | Exact scope/diff/confirmation/receipt/readback, stale/replay/ownership/siblings/learning evidence invariant | Owner API + actual owner DB transactional tests + one browser journey mỗi approved op | Manual SAVE support không Agent permission/acceptance |
| Disclosure | Safe UI/loading/error/unknown/notification/console và bounded protected logs | Focused regression injected secrets/technical sentinel in errors; direct browser surface checks | Regex blacklist hoặc hidden controls không safety guarantee |
| Compatibility/rollback | Old reader/legacy rows, outstanding grants/UNKNOWN preserved, gates off with reconcile | Focused version/flag tests + selected upgrade/rollback process slice where persistence changed | Build/typecheck không old-writer/process PASS |

Technical fixture ≠ human/product validation. Không yêu cầu PO đóng vai Learner/reviewer. Usefulness/effectiveness/workload/WTP là **HUMAN VALIDATION PENDING** chỉ khi tiêu chí thực sự cần; không chặn implementation kỹ thuật đã authorize.

### 8.2 Commands dự kiến, không chạy ở task lập plan

Từ repository root, dùng current module paths, không copy command test path cũ trong ledger. Chọn đúng WP subset; không chạy tất cả commands sau mỗi WP.

```powershell
# Shared contract delta (W3.1/WR1/W4.1/W5.2)
pnpm.cmd --filter @lms/types exec vitest run test/learning-companion.test.ts test/learning-operator.test.ts test/ai-owner.test.ts test/ai-service.test.ts

# Routing policy/protocol + quota/capability unit (WR1–WR2)
pnpm.cmd --filter @lms/ai-service exec vitest run test/agent-core/policies/ai-policy.test.ts test/agent-core/tools/operator-provider-protocol.test.ts test/learning-companion/companion-provider.test.ts test/infrastructure/llm/gemini-quota.store.test.ts test/capabilities/ai-capability.service.test.ts

# A3 changed bridge/recovery
pnpm.cmd --filter @lms/ai-service exec vitest run test/learning-operator/operator-append.test.ts test/learning-operator/operator-tools.test.ts test/learning-operator/operator-task.helpers.test.ts test/learning-operator/jobs/agent-job-recovery.test.ts

# A4 source behavior
pnpm.cmd --filter @lms/ai-service exec vitest run test/learning-companion/companion-read.test.ts test/learning-companion/companion-read-continuity.test.ts test/learning-companion/companion-read-journal.test.ts

# Owner edit invariants (W5.1–W5.2)
pnpm.cmd --filter @lms/learning-service exec vitest run test/roadmap/personal-roadmap.service.test.ts test/roadmap/personal-roadmap-structure.test.ts test/agent-owner/agent-owner.context.test.ts

# Existing Web state regressions, after projection/UI changes
pnpm.cmd --filter web-client exec vitest run src/components/roadmap/personal/operator/companion-clone-state.test.ts src/components/roadmap/personal/operator/learning-operator-state.test.ts src/components/roadmap/personal/operator/learning-companion-panel.continuity.test.tsx

# Only changed consumers, once after integration
pnpm.cmd --filter @lms/ai-service exec tsc --noEmit -p tsconfig.json
pnpm.cmd --filter @lms/learning-service exec tsc --noEmit -p tsconfig.json
pnpm.cmd --filter web-client exec tsc --noEmit
```

Known inherited test discrepancy: A2 ledger cuối ghi expanded protocol suite **28 passed / 1 failed** vì test mong lookaround `pattern` bị shared provider projector bỏ có chủ đích. WR1 xác minh exact declaration dialect, rồi cập nhật stale expectation nếu chứng minh lỗi assertion; không nới server validation hoặc bỏ meaningful coverage. Không gọi toàn suite GREEN trước khi xử lý actual current failure.

Real DB/Redis commands chỉ sau guard và explicit required dependencies. Đọc các opt-in flags ở đầu existing `test/capabilities/ai-capability.database.test.ts`, `test/infrastructure/llm/gemini-quota.recovery.database.test.ts`, Learning `test/agent-owner/agent-owner.database.test.ts` và bật đúng gated subset; default skipped không tính integration PASS. Main chọn exact tests bằng `-t` tên regression đã thêm, chạy qua approved DB wrapper, không bật whole historical suites để tìm PASS.

Flags thực tế: owner/AI DB suites dùng `RUN_DATABASE_TESTS=true`; quota recovery còn cần `RUN_REDIS_TESTS=true` và approved existing `CACHE_REDIS_URL` được load privately. Learning owner DB suite hiện mock Course catalog, AI capability DB suite có injected authority/transport: chúng chỉ chứng minh **real owner DB/component boundary** tương ứng, không Course/provider/process end-to-end. I3/I4/I5 dùng normal signed Course/owner/runtime thật, không dùng các mocks này để claim integration ngoài DB boundary. Before enabling new cases, reuse bounded run-ID cleanup nhưng tách evidence-bearing acceptance fixtures khỏi existing `afterAll` hard-delete: archive run plans và preserve native receipt/proof/UNKNOWN của acceptance; không xóa historical fixtures.

```powershell
# Future runtime target checks before any fixtures/migration; execute sequentially
node scripts/assert-development-env.mjs --service ai --connect
node scripts/assert-development-env.mjs --service learning --connect
node scripts/assert-development-env.mjs --service course --connect

# Example real owner DB invocation after its test opt-in is enabled privately
node scripts/with-development-database.mjs --service learning -- pnpm.cmd --filter @lms/learning-service exec vitest run test/agent-owner/agent-owner.database.test.ts

# Single regression journey at integration checkpoints; add exact titled cases
pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/roadmap/learning-companion.spec.ts --grep "A3 verified CREATE via routed provider" --workers=1
```

Extend same E2E file with exact titles `A3 verified CLONE via routed provider`, `A3 verified APPEND via routed provider`, `A4 composed READ compare choose CLONE`, `A5 approved REMOVE_PLACEMENTS exact owner scope`, và title tương ứng mỗi approved operation. Mỗi invocation chọn một case; opt-in disabled mặc định, source/runtime profile asserted trước dispatch. Playwright MCP kiểm UI/console/keyboard trực tiếp trên existing runtime; @playwright/test giữ regression lâu dài. Không ad-hoc browser runner. Thực tế không có MCP trong executor thì ghi đúng missing browser boundary, không thay nó bằng API và claim browser PASS.

DB guard phải xác minh target **của chính process/service** với safe owner identity, không chỉ shell hoặc `/readyz=200`. Owner fixtures qua actual owner flow; DB lookup chỉ own-service connection có quyền. Auth identity setup dùng stable dev accounts/private local ENV hiện có; không log password/tokens. Sandbox access failure dùng proper execution permission trên same checkout, không tạo DB/stack giả.

### 8.3 Proposed bounded runtime envelope để PO duyệt một lần

Đây là **đề xuất**, không permission hoặc user quota. Development-only, no paid operation inferred. Live phase serialize; stop-on-UNKNOWN cho current scenario, preserve it, không replacement scenario để retry cùng failed intent.

- Tối đa **48 physically dispatched GENERATE**, **64 COUNT_TOKENS**, **112 provider phases tổng**, toàn A3–A5 + routing checkpoint; failed/UNKNOWN tính vào cap tương ứng, NOT_SENT không tính physical dispatch nhưng giữ attempt record. Không reset allowance A2/A0. Task bounds vẫn nhỏ hơn total campaign cap.
- Planning allocation: WR3 tối đa 24 GENERATE cho 8 combinations/protocol coverage, I3 12, I4 8, I5 4; shared routing samples trong journey chỉ count một lần. Nếu approved A5 operations cần nhiều hơn bốn generation, reuse deterministic exact selection hoặc báo remaining rows NOT VERIFIED; không tự tăng cap. Có thể dùng ít hơn, không chạy để tiêu budget.
- Tối đa **18 business commits** trên run-owned fixtures (kể cả CREATE/CLONE/APPEND/edit và fixture creation/cleanup archive), **6 scenario roadmaps**, 1 secondary actor dùng fixture ownership-negative. Reuse verified baseline dev identities; không mutate pre-existing user plans. Replay/race phải assert no extra commit; unexpected extra effect → stop, preserve evidence.
- Money ceiling vẫn existing approved provider/global spend safety, không tự sửa pricing/free-tier policy. Trước runtime PO duyệt exact spend cap nếu route/profile tạo chi phí khác disposition development hiện có; cap physical calls không authorize paid operation. Khi chưa xác định actual free/billing eligibility, candidate không live eligible.
- Main cập nhật cumulative phase count/actual usage trong execution ledger cùng file; guard cap trước dispatch, không đợi cuối run mới cộng. Provider quota/pool unavailable không giảm Learner quyền, không refund/quota reset; báo đúng alias/reason và đề nghị capacity PO khi cần.

Checkpoint thất bại → isolate failing boundary với focused test/diagnosis, không chạy lại full batch. Một fresh case sau source fix cần authorization trong envelope/stop rules; unused budget không tự override instruction dừng/no-retry. Full quality sampling/thresholds ở A6.

### 8.4 Fixture safety, cleanup và evidence ghi ở đâu

Mỗi run ghi IDs/ownership trước mutation; snapshots metadata trước/sau gồm source/route/profile/schema version, owner target identity không secret, command, exit code, actual tests/skips, provider phase count và exact assertions. Không lưu raw prompt/response/private notes vào plan/log.

Cleanup chỉ own fixtures qua archive/lifecycle command đã có; giữ native receipts/task journal/UNKNOWN, không delete để ẩn failure. Fixture tạo nhưng effect uncertain không archive nhầm, lookup original first. Failed cleanup ghi exact IDs và safe state, không mở rộng deletion. Temporary artifacts của execution do run tạo phải dọn; không xóa existing scripts, prior evidence hoặc dirty files. Không tạo standalone recap/evidence document, chỉ execution ledger trong plan này sau authorization và test fixtures đúng owner.

## 9. Rollback, recovery và migration checkpoints

| Delta | Rollback trigger | Action an toàn | Không được làm |
|---|---|---|---|
| Common action UI/projection | Wrong lane/status/copy hoặc old reader incompatible | Ngừng new view exposure ở entry adapter; giữ server original operation lookup và legacy view | Clear local+server markers để tạo proposal mới, mất uncertainty |
| Routing profiles/policy | Contract invalid, quota mismatch, wrong profile/terms | Remove candidate khỏi **new admissions**, revert policy for new requests; pinned requests chỉ lookup/reconcile | Rewrite stored model/project, refund UNKNOWN, clear HOLD/checkpoint |
| Bucket identity change | Journal coverage không đủ, mixed old writers hoặc shared-bucket uncertainty | Fence/drain dispatch, preserve counters, hold affected bucket; normal fresh Pacific-day cutover khi policy cho phép | Sum/zero counters tùy ý, rotate key để né quota, drop authority row |
| A4 composition | Double advance/child admission/counter regression | Gate off new composed tasks; keep old sequential state reader/child recovery; manual/single-action path cho new work | Restart composition mới cho outstanding work, auto-cancel committed effect |
| A5 operation | Wrong-target/data integrity/disclosure hoặc preview mismatch | Gate off operation at registry **và owner admission**, keep receipt/reconcile; preserve native manual management | Guess inverse/restore, broad delete/reset, invalidate historical proofs |
| Optional additive migrations | Reader/writer mismatch | Backward-compatible nullable fields/versioned JSON; deploy readers before writers; fence old writers at authority generation | Destructive down migration/schema reset hoặc erase unknown rows |

Routing snapshot migration chỉ AI owner; new A5 receipt field nếu cần chỉ Learning owner. Generate clients từ schema đúng package, không edit generated files. Check migration SQL giữ rows/indexes/constraints; chạy migration qua development wrapper sau owner target guard, không run migrate reset. Parent composition dùng JSON version schema; read legacy absent field như no composition, không background migrate historical tasks. V1 writers không được mutate V2 outstanding state; gate old writer bằng current authority generation/version nếu rollback cần.

Recovery tách hai boundary: provider request certainty từ central journal; business commit truth từ owner receipt/proof/readback. Provider SETTLED không có nghĩa write committed; owner committed nhưng provider UNKNOWN vẫn không cho replay inference. Reconcile cần actual original identity, không “làm lại rồi so kết quả”.

## 10. Rủi ro, deferred và quyết định PO cần duyệt

| Risk | Mitigation / assigned WP | Khi cần PO |
|---|---|---|
| Bốn model/bucket chưa verified đủ; default quota có thể khác actual | WR1–WR3 per capability/model/project eligibility, conservative shared-bucket cutover | Chỉ khi incompatibility/capacity cần scope/input khác; không chọn model lại từ đầu |
| Complexity CHAT classifier overhead hoặc misclassification | One bounded signal trong initial generation; focused complex CHAT/simple TOOL corpus; trace reasons/usage | Duyệt policy §6.1 và budget; quality thresholds đầy đủ ở A6 |
| Owner consent/profile fences reject routed profile hoặc stale outstanding task | Version profiles, verify owner `assertCurrentPolicy/assertConsent`; no old grant widening; old readers/reconcile giữ nguyên | Nếu muốn thay terms/export purpose, phải approval riêng; không chỉ đổi profile label |
| A2 source fix chưa real provider compatible | I0/WR3 targeted compatibility; reuse A2 reads thay rewrite | Fresh runtime allowance/disposition, không reopen Development closure |
| A4 counters/checkpoints nằm nhiều existing records | One parent authority, phase/child refs unique, CAS/lease, cumulative min-budget | Duyệt proposed 8/12/120s composed ceiling; không scheduler mới |
| REMOVE ảnh hưởng notes/resource/history/progress/graph | W5.1 native retention + complete impact preview; invalid graph manual handoff | Explicit select operations và accept proposed retention/no-undo; broader change là amendment |
| Dirty source + known protocol test mismatch | W0 exact fingerprint; focused RED/GREEN; current-path test expectation check | Không cần xin permission để preserve unrelated work; báo actual unresolved failing gate |
| Historical credentials unresolved | Preserve PO Development-local disposition, controlled diagnostics, no secrets in evidence | Chỉ input/permission thiếu thật ở boundary cụ thể; không claim SECURITY PASS hoặc tự rotate credentials |

**PO approval bundle để triển khai liên tục:**

1. Approve plan/reconciliation và scope **A3 → A4 → selected A5 operations** trên existing Development checkout; explicitly approve W0 bounded A1 carry-forward nếu A1 chưa exit, với WR/I3 nhận affected dependency boundaries và giữ historical technical/security PARTIAL. Không production/stage closure/commit/push/deploy.
2. Approve routing design §6: complexity signal, Main-across-A/B priority, Secondary same-group only, no fallback after persist, verified bucket handling. Bốn model/A/B/no Learner quota đã là quyết định PO, không hỏi lại.
3. Explicit approve A5 matrix rows (đề xuất REMOVE_PLACEMENTS + RENAME_TITLE + REORDER_PLACEMENTS), native retention/global progress preserved, no undo và structural reject semantics. Có thể approve subset, phải ghi exact rows.
4. Approve §3.3 composed-task bounds và §8.3 bounded runtime/mutation envelope, actual billing/spend disposition nếu required. Safety/recovery không được hạ để đạt budget.

Không cần PO chọn framework, DB mới, MCP, phân role Learner thật hoặc seed account thủ công. Không tự tuyển người/human study. Administrative closure không thay safety/technical evidence.

**Deferred:** broader arbitrary UPDATE/REMOVE/whole-plan archive/restore/undo, cross-group fallback, post-pin reroute, automatic capacity scheduler, parallel multi-write/DAG, memory/vector/MCP/multi-agent product runtime, Image Live/practice promotion, paid/provider-money/production operations, full reliability/long-context/workload comparison. Runtime implementation delegation Sol/Luna là cách làm development, không mở Multi-Agent product G5.

## 11. Điều kiện hoàn thành và bàn giao A6

- **A3 development complete:** W3.1–W3.3 source/contracts/UI và focused regression/review done. **A3 technical accepted:** A1 exit hoặc W0 explicit bounded carry-forward được duyệt; I3 three lanes riêng và affected routing/read/recovery gates có đúng real-boundary evidence; zero observed wrong-target/unauthorized/disclosure/false success. Missing live row = PARTIAL, không conditionally PASS.
- **Routing v1 development complete:** WR1/WR2 và offline WR3 done. **Routing accepted:** eligible matrix/profile/bucket provenance thực, deterministic candidate/pinning/accounting được verified; chưa qualified pair stays ineligible. Không gọi bốn-model strategy fully accepted nếu required pair chưa verify.
- **A4 complete:** A2 dependency reads thực sự dùng đã verified; A3 accepted; W4 + I4 chứng minh composed outcome/approval, restart/no-repeat, cumulative usage và topic changes. No full audit replay mỗi WP.
- **A5 complete for approved scope:** explicit W5.0 permission, owner-first contracts và I5 mỗi selected op; no data/evidence loss hoặc sibling mutation. Unselected rows ghi deferred, không blanket A5/domain COMPLETE claim. Nếu chưa có approval A5 thì report A3/A4 progress + A5 NOT AUTHORIZED.
- **Handoff A6:** append một execution section trong file này với source/runtime/profile/schema/route/bucket versions, eligible matrix, actual case numerator/denominator, failed/UNKNOWNs và original refs, usage/latency baseline, outstanding cleanup/security/live limitations và operation gates/rollback. Không tạo report parallel hoặc sửa historical ledger để đẹp số.

A6 kế thừa focused suites/cases thay chạy lại audit; mở representative held-out corpus, adversarial/recovery/workload qualification và quality/latency targets theo **Master §7 A6/§8** khi được authorize. Proposed Agent corpus ≥60 và quality targets không thay R8/R9 formal floors ở Master §11. Không claim targets đã đạt từ sample nhỏ hoặc test count. G1 còn PARTIAL và G2–G6/R8/R9/production/human acceptance không được đóng/mở bởi plan này.

## 12. Planning evidence và giới hạn của lần giao tài liệu này

Main đọc Master Product Plan và Agent Master trước phân tích; đối chiếu Standards, A1/A2 latest ledger, research §10, module guide, shared contracts, Prisma state, owner/UI/provider source và relevant ADRs. Ba Luna Extra High nhánh read-only đối chiếu routing, owner actions/A5 và A4 durability; Main chọn thiết kế và chịu trách nhiệm integration của plan. Một independent document review sau draft được giới hạn authority/contracts/dependency/safety; không coi review tài liệu là runtime acceptance.

Review disposition: các findings về A1 dependency entry, model eligibility/config compatibility, request routing hash, durable INITIAL_ADVANCED phase, composition retention/CAS và reservation-vs-dispatch accounting đã được bổ sung rồi reviewer đối chiếu lại; không còn critical/high trong phạm vi findings đã review. Câu chuyển phase đã làm rõ Advanced chỉ theo sau Lightweight SETTLED. Kiểm tra tài liệu cuối không thấy local link hỏng, trailing whitespace hoặc merge marker. Đây là bounded source/document review, không full implementation/security/runtime qualification.

Không implement code, tạo branch/worktree, chạy test/build/API/provider, truy cập DB, sửa runtime/config/credentials, commit/push/deploy. Chỉ file này được tạo. Kiểm tra cuối là read-only document/source-path/link/scope/whitespace inspection; các commands, counts và acceptance ở trên là **kế hoạch**, không kết quả runtime mới. Historical evidence được dẫn nguồn và giữ nguyên disposition.

## 13. A3 execution ledger — 2026-11-04

### I0 / W0 entry checkpoint — IN PROGRESS

PO authorized A3 W0/W3.1–W3.3 and necessary Routing v1 dependencies in the current checkout; A4/A5 remain outside this execution. No commit/push/deploy, quota/database reset or credential rotation. Source baseline HEAD `7d426b74e64c8bdeeec509cad54a8295d57302dc`; pre-existing dirty Web, Learning, policy and documentation changes preserved. Git ownership is handled per command with `-c safe.directory`, without machine configuration changes.

Initial SHA256 fingerprints before implementation: `packages/types/src/ai-harness.ts` = `0D81404D830D2360C639E5AA3A37D604DEFDD9362FBE848561DB092593A9FFCA`; AI `learning-companion/companion.service.ts` = `AE00295DBEE5AA2345CEBCEE7AFB4F0EC96B5F7D8BF798BA42B5F034155E0AFE`; AI `capabilities/ai-capability.service.ts` = `4379CCA0B37C148DA5B39B26A99BCB7710D1EAE332B773C59A3F556DB0ED9154`; Learning `agent-owner/agent-owner.service.ts` = `F54A400E8B2CC6C0996536D5CFACC100215DC6A3B35A429527AED1B8C8B5372C`; Web `learning-companion-panel.tsx` = `C6B6BB723321824BEC24923A1B125C5BC33A460532993A8A2A3AAA4F69F0A36F`.

Carry-forward: A2 DEVELOPMENT CLOSED / LIVE ACCEPTANCE PARTIAL; historical 12/18 GENERATE and 24 COUNT_TOKENS remain in their original ledger, with COUNT UNKNOWN distinct from GENERATE NOT_SENT. No replay or allowance transfer. A1 technical/security disposition remains PARTIAL / SECURITY PENDING. Explicit W0 bounded carry-forward and §8.3 live envelope clarification requested asynchronously; source/unit work proceeds independently, live I3 not opened pending that answer and actual target/free-tier verification.

Work ownership: Main architecture/integration/ledger; Luna routing owns provider policy/registry/capability admission and routing contracts; Luna actions owns shared pending-action contracts and backend lane/recovery; Luna UI owns existing panels/state. Executor permits four concurrent agents, so additional focused test/review delegation follows when a slot becomes available. No new service/framework/dependency or environment is planned.

Evidence at entry: source inspection only; no new tests, DB/provider calls or business mutations. I3 and WR3 live qualification = NOT VERIFIED. New candidates remain disabled until qualification evidence exists.

W0 authorization update: PO explicitly approved bounded A1 carry-forward and A3 §8.3 envelope, including live I3 on Development, while preserving SECURITY PENDING, prohibiting paid APIs/credential rotation/UNKNOWN replay. No further per-step authorization is needed within this scope. Sequential read-only target guards passed exit0 using the permitted execution context: AI `ep-red-resonance-a1s78pyx/neondb/public`; Learning `purple-silence-92746698/br-cool-wave-aomwg864/ep-delicate-recipe-aofisngl/neondb/public`; Course `127.0.0.1:5433/course_db/public`. The initial sandbox AI connection failed; the same guard succeeded with escalation without changing target or TLS. These guards prove connection identity only, not service-process target or integration acceptance. New A3 physical usage remains GENERATE 0, COUNT_TOKENS 0, business commits 0. Playwright MCP is available for direct UI checks.

### Focused recovery baseline checkpoint — component PASS, I3 NOT VERIFIED

- Shared existing contracts: `pnpm.cmd --filter @lms/types exec vitest run test/learning-companion.test.ts test/learning-operator.test.ts`: exit0, 2 files / 22 passed / 0 skipped before new projection edits; baseline only.
- Owner lost-ACK: `RUN_DATABASE_TESTS=true`, `node scripts/with-development-database.mjs --service learning -- pnpm.cmd --filter @lms/learning-service exec vitest run test/agent-owner/agent-owner.database.test.ts -t acknowledgement`: exit0, 1 passed / 13 intentionally unselected skipped. Wrapper verifies the actual test-process Learning target. This suite uses real Learning DB with mocked Course catalog and test-owned UUID actors/cleanup, so it proves original committed receipt/readback at owner component boundary only, not real provider/process/browser I3. One run-owned native commit; existing bounded afterAll cleanup completed without reported error. An earlier combined-name regex invocation exited1 in Windows shell before Vitest (pipe interpreted as command); no assertion PASS or business effect attributed to that invocation.
- Reused existing CREATE journey under additive `E2E_A3_CREATE_LIVE` opt-in; `playwright ... --grep 'A3 verified CREATE via routed provider' --list`: exit0, one discovered test; no behavioral/provider PASS. Dispatch remains gated on actual eligible route.
- Existing normal Development stack started via `pnpm.cmd dev:services -- --with-web`, without bootstrap/migration/reset/seed. Web login reached in MCP. Authenticated browser/action boundaries not yet verified. MCP sandbox cannot import local Node identity helper; no credentials copied to tool arguments.
- Diagnostics incident: routing subagent reported an accidental ENV-value tool output during config inspection. Values are not repeated in this ledger; source/credentials unchanged, subsequent inspection restricted to redacted presence/metadata. SECURITY PENDING retained, no remediation claim or credential rotation.

Current newly dispatched provider usage: GENERATE 0 / COUNT_TOKENS 0. Current known business commits: 1 owner component-test fixture, cleaned by its bounded existing teardown. Live routing v1 eligibility remains NOT VERIFIED: existing two-project descriptors lack per-model eligibility and explicit verified quota/bucket provenance; no unqualified pair enabled.

Additional focused Owner DB gate: same wrapper/target, `RUN_DATABASE_TESTS=true`, `vitest run test/agent-owner/agent-owner.database.test.ts -t serializes`: exit0, 2 passed / 12 unselected skipped. The selected cases verify concurrent execute dedup/replay proof after expiry with account reauthorization, and reject executor-only confirmation while serializing cancel versus execute. Real owner DB / mocked Course component scope only. One definite commit plus at most one race-winning commit in this invocation; teardown removed only this run's UUID-owned fixtures. Conservative cumulative business-commit debit is now 3 (actual 2–3; race winner was not emitted by existing test), leaving at least 15 of the envelope's 18; conservative roadmap debit 3/6. No provider phases. Do not count skipped tests as integration assertions or these fixtures as retained live I3 evidence.

### Routing persistence checkpoint — implementation IN PROGRESS

Main added routing-aware payload hashing with an explicit legacy branch, pre-persist ordered-candidate integration, selected-profile consent validation, immutable optional route snapshot, and bucket-aware admission/inspection/cooldown attribution. Focused new capability regression was observed RED (routing DTO not yet available in built shared package); GREEN pending policy/registry integration, no passing claim.

AI-owned migration `20261104000000_agent_routing_snapshot` contains only `ALTER TABLE ai_provider_requests ADD COLUMN routing_snapshot JSONB`. Guarded migration status exit1 reported this as the sole pending migration; guarded `prisma migrate deploy` then exit0 applied that migration to the approved direct AI Development target. `pnpm.cmd --filter @lms/ai-service prisma:generate` exit0 generated the client; no generated source edited manually. No reset/destructive SQL or historical request changes. Shared types build initially failed with Zod discriminated-union/refinement TS2740 in the in-progress action patch; owner is correcting it before consumers are verified. This intermediate failure is not a provider issue.

### Capability integration checkpoint — unit PASS

`pnpm.cmd --filter @lms/ai-service exec vitest run test/capabilities/ai-capability.service.test.ts`: exit0, 1 file / 42 passed / 0 skipped. Includes three focused additions: routing snapshot + changed-requirements replay rejection; ordered Main-before-Secondary selection with a two-project cursor and replay dedup; reject metadata differing from bounded observed input before candidate selection/dispatch. Existing legacy hash/replay, COUNT/GENERATE UNKNOWN and pinned-project regressions remain in this suite. These use memory Prisma/injected transport/quota and establish unit safety only; not real Redis/DB/provider routing acceptance.

Central routing now recomputes requirements using the same policy normalizer as trusted feature callers. COMPLEX initial escalation additionally requires the matching durable INITIAL_ADVANCED request/input hash and an original DECIDE request SETTLED with a validated REQUEST_ADVANCED decision. No supplied model/project/tier is accepted. Main and routing agent split capability persistence from policy/registry/quota/provider callers to shorten the dependency path. Full consumer integration/typecheck and independent review remain pending.

Routing persistence follow-up: immutable replay now hashes against the stored routing policy version rather than a newer runtime policy; new selections must match the resolved policy/group. A stale unit fixture policy-version literal initially caused 2 replay assertions to fail (40 passed); corrected it to use the actual exported policy version, preserving the assertions. Latest full focused capability suite: 42/42 passed, 0 skipped, exit0. AI `tsc --noEmit -p tsconfig.json` after quota interface integration: exit0. These remain intermediate source/unit checks while provider callers and native projection are being integrated; no overall A3/WR completion claim.

### Bounded complexity phase checkpoint — IN PROGRESS

Main extends the existing phase journal with `INITIAL_ADVANCED` (no table/runner), preserves old v1/v2 readers, allows DECIDE→INITIAL_ADVANCED only after SENT settlement, and keeps maximum three phase reservations. Focused `companion-read.test.ts -t 'reserves one advanced'` was RED on the old transition guard, then GREEN (1 passed / 35 unselected skipped, exit0). Service transition uses the same input, a deterministic phase request ID, the remaining current timeout, and initial-generation count 2 for subsequent READ; a resumed advanced phase keeps its original request/phase. UNKNOWN initial control cannot escalate; duplicate advanced control fails safely. Provider schema/caller integration and the full focused service regression are still pending, so complexity CHAT is not yet claimed implemented/accepted.

Architecture ruling: native CLONE projection is composed in Learning facade GET from actor-scoped existing Owner by-turn lookup, avoiding duplicate BFF owner calls. When authoritative Owner facts are unavailable, do not fabricate source/proposal bindings or weaken the schema; omit normalized projection while preserving existing lookup-only UNKNOWN/recovery controls. Absence of projection is never proof of no effect or permission to create a replacement.

### A3 source integration checkpoint — review in progress (2026-11-05 local)

Action implementer delivered strict shared lane contracts, exact Operator receipt/proof binding, additive original native CLONE source/choices/preview projection with current fingerprint checks, deterministic proposal-seeded preview IDs, and Learning facade GET decoration. Owner lookup outage preserves the turn and omits normalized projection. Reported focused command: root `pnpm.cmd exec vitest run packages/types/test/personal-roadmap.test.ts services/learning-service/test/roadmap/personal-roadmap.service.test.ts services/learning-service/test/roadmap/personal-roadmap-structure.test.ts services/learning-service/test/agent-facade/agent-facade.controller.test.ts services/ai-service/test/learning-operator/operator-task.helpers.test.ts`: exit0, 149 passed / 0 skipped / 5 files; shared types build exit0. Unit evidence only.

UI implementer delivered locator-only storage/legacy hint sanitization, exact CURRENT owner preview restoration (destination title requires re-entry), server pendingAction validation, UNKNOWN recovery precedence and safe Operator error messages. Reported command in web-client: focused clone-state/operator-state/panel continuity Vitest, exit0, 3 files / 37 passed; web tsc exit0. BFF unchanged because it forwards additive facade fields. Browser acceptance remains pending.

Main closed the known OperatorController origin propagation gap: actor/conversation-owner-scoped lookup of a persisted ACTION_HANDOFF/BOUND binding, exact task/request IDs and task request hash when present, then origin passed into existing projector. Focused controller regression was RED on old source; controller + projector suites GREEN, exit0, 2 files / 57 passed / 0 skipped. Main final READ + journal suites after UNKNOWN classification and corrupt-journal guard: exit0, 2 files / 43 passed / 0 skipped. A corrupt persisted journal now fails closed rather than minting a fresh initial request; its focused regression was RED before correction. Provider initial UNKNOWN with usage cannot escalate or be downgraded to FAILED.

Two independent Luna reviews now cover action/UI/Owner exactness and routing/journal safety separately. Provider implementer reports policy/provider/quota focused suites 48/48 passed; final source integration checks and review findings are still pending. No I3 live dispatch yet; cumulative A3 provider calls remain 0, conservative fixture debit 3 commits / 3 roadmaps. No A4/A5 code or operations opened.

### Independent review corrections — 2026-11-05, IN PROGRESS

- Native receipt/readback mismatch confirmed: receipt alone was projected VERIFIED. Fixed by additive Owner proposal `readback` with owner/id/source/revision/status checks; COMPLETE only for unchanged ACTIVE plan, APPLIED_THEN_CHANGED for changed current state, UNKNOWN on absent/unavailable readback. Receipt remains preserved. Facade maps these truthfully. Owner native regression RED before fix, then owner+facade suites 63/63 PASS; types build exit0. Web now honors explicit changed/unknown readback, compares independent readback against ack revision + ACTIVE, and shows saved-but-changed copy without re-execute; targeted regression RED then 3 Web suites 38/38 PASS.
- Routing HIGH: intact Redis counters previously bypassed missing journal baseline. Added v1 same-Pacific-day/non-HOLD checkpoint requirement before Redis inspection and rechecks it under the authority lock before request creation. No counters initialized/reset; legacy path unchanged. Stored bucket generation now comes from the selected checkpoint, not runtime generation.
- Routing HIGH: metadata-absent v1 submissions could use aggregate preflight candidates. New v1 dispatches now reject absent routing metadata before selection; old flag-off requests and persisted replay remain compatible. Pure routing resolver still defaults missing decision to Lightweight; trusted upgraded adapters supply derived requirements. This stricter cutover admission is intentional and requires upgraded signed callers; it never turns aggregate availability into a dispatch list.
- Routing HIGH: group pricing versions split global/project spend buckets. Routed reservations and preflight now share the existing legacy budget keys while retaining group pricing attribution; no new allowance or migration/reset. Focused legacy-spend regression covers both groups. Latest capability suite 45/45 PASS (0 skipped), exit0, after these corrections.
- Advanced phase linkage now binds input + original initial request ID + strict REQUEST_ADVANCED decision in the durable advanced hash; central validation also requires initial input hash and settled decision reason match. Shared native pending-action schema now rejects proposalRequestId differing from originating turn; RED then shared 3-suite 48/48 PASS.
- Action HIGH still being fixed before live: deleteConversation must revoke/fence READY native proposals and preserve uncertainty/receipts. Reviewer identified an ABSENT→late-preview race, so a durable Owner by-turn cancellation fence is required, reusing the proposal table with an additive nullable-source tombstone if needed. No new owner migration has yet been applied at this checkpoint.

Routing limitations confirmed by review: actual A/B quota/bucket provenance is unavailable; QUALIFICATION_ONLY dispatch fixture pathway is not implemented (safe off); model-keyed journal initializers do not yet onboard arbitrary shared aliases. These are PARTIAL source/qualification rows, not provider transient failures or evidence of eligibility. No models enabled and no real-provider dispatch. Remaining Critical/High findings must be resolved or explicitly retained as blockers; no A3 acceptance claim yet.

### Continuation checkpoint — 2026-11-05

Continued at PO request, preserving the existing dirty tree and permissions. Fresh AI and Learning `tsc --noEmit -p tsconfig.json` both exit0. Fresh targeted capability + Companion READ + journal command: 3 files / 89 passed / 0 skipped, exit0. This includes compound advanced linkage and bucket snapshot/cutover changes; no new provider evidence inferred.

Shared alias onboarding now uses optional validated `quotaBucketId` on the existing FROZEN `initializePoolBaseline` path, preserving non-HOLD/cutover constraints and requiring configured project/model/qualification binding; unit regression was RED on model-only initializer then GREEN. No initializer was invoked against runtime, no counters migrated/summed/reset. Snapshot records safe skipped-candidate alias/reason and actual bucket checkpoint generation. Existing journal initializer remains model-specific: shared alias onboarding requires explicit fenced verified baseline, never guessed aggregate history.

Live Routing v1 remains unavailable until approved actual A/B per-model RPM/TPM/RPD and bucket provenance is supplied. Main requested those missing inputs asynchronously, without blocking independent source/action work. Strict server-only QUALIFICATION_ONLY fixture path and durable native clone deletion fence are being completed; neither is claimed accepted yet. One existing browser Owner APPEND journey is now running, with no provider generation, one owned fixture and lifecycle archive cleanup; result pending. Conservative envelope debit remains 3 commits/3 roadmaps before this invocation; reserve at most 3 additional commits/1 roadmap for its create+append+archive, total reserved6/18 and4/6. No historical requests replayed.

PO quota clarification received 2026-11-05: A/B have identical API configuration and four model limits, independent usage; quota bucket is per-model within each project (do not assume shared aliases). Reuse prior AI Studio report limits; 3.1/3.6 use actual configured limits, model-specific missing inputs must not disable other models. No more repeated quota confirmation requested. A→B selection remains allowed only at safe pre-pin admission; UNKNOWN never retries. Existing report located: model research §7 table records 3.5 and3.1 15 RPM/250000 TPM/500 RPD and3.8 5/250000/20 as historical PO figures;3.6 is unknown. The October3.1 fixture quota file has lower run RPD48, a scenario cap, not replacement providerquota. 3.6 remains separately unqualified until actual config is available; source implementation and otherpairs continue.

Browser APPEND first invocation exited1 at login (one failed/zero skipped), before fixture creation/providercalls. Safe isolated Auth check returned401, no rawresponse/token logged. Existing `pnpm.cmd dev:seed:accounts` then exit0 synchronized only reusable Development identities through guarded Auth target as explicitly permitted by rootpolicy; no providercredential changed. Second samejourney invocation is pending; no scenario assumption or PASS yet.

Runtime correction: the first isolated Auth diagnostic used a noncanonical `/auth/api/auth/login` path and its401 did not prove a password mismatch. The canonical `/auth/login` returned502; bounded port checks showed existing backend processes stopped. Do not attribute prior browser login failures to provider or A3 business logic. Standard `pnpm.cmd dev:services` restarted the same checkout's existing backend processes, with all target guards passing, bootstrap/migration/reset/seed skipped. The one permitted stable-identity synchronization remains recorded above, without claiming it fixed the actual runtime cause. Separate unresponsive Web was restarted via existing port3000/dev:web commands. All three attempted no-provider APPEND journeys stopped in login/navigation before fixturecreation; actual new scenario commits/roadmaps0, reservedcapacity not consumed. Componentfixture conservative debit remains3/18commits,3/6roadmaps, providerphases0.

Learning migration `20261105090000_personal_roadmap_proposal_cancel_fence` applied through `with-development-database --service learning`: exit0; only source_roadmap_id/source_fingerprint DROP NOT NULL. Prior guarded migrationstatus showed49up-to-date, applyfound50includingthisnewmigration. Prisma generate exit0. Existing rows/receipts preserved, no reset/downmigration. Delete-fence source/regressions stillunderverification.

### Functional admission correction checkpoint

The restored browser runtime reached authenticated Owner APIs. The no-provider APPEND journey created a run-owned blank plan but returned503 at task admission, before confirmation/append. Guarded Learning metadata independently confirmed its exact new fixture `e8298fc1-80aa-49fe-b80e-79e5ac942ebf` is ARCHIVED revision2; no append effect. This consumes2commits(create+archive),1roadmap: conservative cumulative5/18commits,4/6roadmaps. No providercalls.

Source tracing found deterministic APPEND runner bypasses inference, but `OperatorTaskService.assertStartAvailable` still required inference capacity for every GOAL_TO_SKILLS request. Existing caller test extended: RED quota-denial on exact typed APPEND, then production guard skips only providercapacity for validated append; actor/admission/consent/Owner targetrevision/transaction checks preserved. CREATE requiring inference stillchecks providercapacity. Helpers+append suites57/57PASS. Current capability+helper suites94/94PASS,0skipped,exit0 after qualificationmetadata/corebinding implementation. Browser APPEND rerun after the sourcefix is pending, reserving atmost3morecommits/1roadmap(totalreserved8/18,5/6); no automaticPlaywrightretries.

Qualification source now has a strict optional serverrun DTO, six-field dev-only runconfig and exact actor/model/project/version/expiry candidate filter; Main centraladmission binds actual task/turn+conversationowner, matchingrun, exactQUALIFICATION_ONLY profile andhash. Missing/forgedrun testpasses. Providerpropagation/review stillinprogress; normallearnerrequestsexcludeQUALIFICATION_ONLY. No providerconfigenabled or qualificationcalls yet. A final independent narrow source review is running; no finalacceptance claimed.

### Last scoped source fixes before live CREATE

Deletion fence implementer reports focused RED/GREEN: Learning 3 selected tests passed/49 unselected; AI delete/cancel 5 selected passed/67 unselected. Locked final scan catches clone completions appearing after preflight; Owner tombstone blocks absent→latepreview race under existing uniqueowner/turnbinding. CONFIRMED/Ownerunavailable deletion remains a safe refusal preservingpayload; no genericundo or A4recoveryLocator added. Finalindependentreviewpending.

APPEND attempt after the first guardfix endedwithcleanup503; read-only Owner lookup found its exact fixture `175e2d4c-313c-488c-9970-5fcd672c9bc8` ACTIVErevision1, noappend. Main used authenticatedexistingownerGET+archive with exactid/revision toarchiveit(status200), preservingreceipts. Conservativecumulativemutationdebit7/18commits (3component+2failedscenario create/archive pairs),5/6roadmaps; no providercalls from these APPENDattempts. Subsequent tracing confirmed Owner’s currentprofile endpoint overrode policyenabled with transientcapacity, so even deterministic APPEND consent was denied. Agent-only `getCapabilityProfile` nowreturns approvedstablepolicyprofile; `assertCapabilityAvailable`, runtimeavailability and submit stillenforcecapacity. FocusedregressionREDthen48/48capabilityPASS. This is separatefromprofilequalification; feature/policy/consent checksremain.

One authorized A3 CREATE journey nowrunning through the existing approved3.5route, noautomaticretry. The testtitle says `A3 verified CREATE through approved provider`; it does not pretendlegacyrouteisRoutingv1qualification. This reserves atmostoneadditionalroadmap(the6th/6) and up tocreate+archivebusinesscommits; noextrascenariofixtures willbecreatedafterthisreservation. Providerphysicalcap remainsI3max12GENERATE withinshared48/64phaseenvelope; failure/UNKNOWNnotreplayed. Result/actualusagepending.

### Single CREATE live disposition — PARTIAL, no replay

The single approved CREATE journey passed Auth/Learning/Course preflight and loaded the existing approved `gemini-3.5-flash-lite` profiles, then timed out waiting for initial intent. Guarded read-only AI metadata identifies conversation `92b6b4be-fcf7-4996-baa4-8cca365a650b`, turn `cc75fd0e-e4d4-45a6-8f25-95f4ee55807a`: UNKNOWN / UNKNOWN_OUTCOME / UNKNOWN. Exact journal requests: `3dfd26f6-0bf0-8a5d-aa8a-df8e4d4bc84f`, `e97ee6fe-53b0-8e55-9d51-37c2f051b059`, `84b2dd70-5522-83a1-b8c6-d2ea93b55f6d`.

All three COUNT_TOKENS phases are SETTLED (2044, 1320, 2170 input tokens). GENERATE phases: two SETTLED (input/output2044/30 and1320/33), third UNKNOWN with `GENERATE_CALLER_ABORTED_UNKNOWN`. This is observed caller-abort uncertainty, not evidence of a Google429/500/503 or a model-quality failure. No speculative provider source change, replacement inference, model/project switch or replay follows. Physical A3 usage is GENERATE3 (2settled+1unknown), COUNT_TOKENS3, total6phases; all count against the approved envelope. No CREATE task/proposal/plan reached before the intent timeout; conversation/journal retained. The 90s E2E polling timeout is not a verified business effect.

Fresh declared-protocol compatibility has two valid settled provider results, but this used the existing route rather than Routingv1 and does not qualify all model/project/capability pairs. Missing rows remain PARTIAL. An independent deterministic APPEND journey after the exact capacity/profile source fixes is allowed to proceed without inference; it does not replay the UNKNOWN CREATE intent. Its one fixture reserves the final6thscenario roadmap; no additional roadmap scenarios will be created in this envelope.

### Final recovery and client-contract checkpoint — 2026-11-05

Confirmed CLONE chat deletion now removes transcript payload while retaining the durable Owner effect and a minimal `nativeCloneRecovery` turn locator. Owner CONFIRMED is accepted only for deletion; explicit cancel still refuses to claim that an applied action was cancelled. The retained turn is UNKNOWN until Owner readback, so metadata cleanup cannot erase unresolved recovery. Owner outage/ABSENT still refuses deletion safely. Regression was RED (`STALE_TASK`) before the fix, then Companion intent/lifecycle suite PASS: 72/72, zero skipped, exit 0. This is unit evidence; fresh crash/restart/real Owner deletion acceptance remains NOT VERIFIED.

Fresh focused commands at repository root, all exit 0: Operator controller/helpers/append (3 matched files, 67 passed); Learning personal-roadmap service + agent-facade controller (2 files, 65 passed); Companion READ + journal (2 files, 43 passed); central capability service (49 passed). Web clone/operator/continuity (web-client cwd): 3 files, 38 passed. AI, Learning and Web `tsc --noEmit -p <service>/tsconfig.json` exit 0; scoped `git diff --check` exit 0 (line-ending warnings only). These are source/unit/type evidence, not provider or I3 PASS.

The final APPEND invocation initially could not reach Web; restarted the same existing Development runtime. Subsequent guarded real invocation created the sixth scenario roadmap, then admission returned 503 and fixture cleanup completed without a cleanup assertion failure. Conservative debit is now 9/18 business commits, 6/6 scenario roadmaps; provider usage remains 3 GENERATE / 3 COUNT_TOKENS. No new roadmap will be created. A later check using the exact signed Owner profile client returned `AI_RESPONSE_INVALID`: the new profile field `agentRoutingEnabled` was rejected by its strict reader. Fixed that shared reader additively (optional boolean, strict validation retained). Existing regression parameterized for legacy/false/true was RED on both explicit boolean cases, then 8/8 PASS; shared package build exit 0. This is a confirmed NexEdu contract defect, not a Google provider failure. Runtime was restarted to load the rebuilt shared package. A bounded recheck may restore/reuse only the known run-owned archived fixture `175e2d4c-313c-488c-9970-5fcd672c9bc8` via Owner API, then archive it; it does not create a seventh roadmap or replay inference.

Independent review identified a qualification onboarding gap: the frozen shared-bucket initializer consulted ordinary candidates, which intentionally exclude QUALIFICATION_ONLY. A narrow metadata-only registry correction is being verified; dispatch eligibility must remain unchanged. No quota baseline/reset/config activation has been executed as part of this fix. Routing qualification remains PARTIAL until actual authorized provider evidence exists.

### I3 APPEND checkpoint — PASS for deterministic Owner lane

Command: `E2E_G1_OWNER=true E2E_G1_OWNER_PLAN_ID=175e2d4c-313c-488c-9970-5fcd672c9bc8 E2E_DISABLE_ARTIFACTS=true pnpm exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/roadmap/learning-companion.spec.ts --grep 'G1 native append preserves' --retries=0`. Exit 0, one test executed/passed, zero skipped, approximately 1.3 minutes. Global setup verified the approved Auth/AI/Course/Learning/Payment/Media/Notification Development targets; the existing same-checkout Web/Kong/services were used. Fixture reuse required an authenticated Owner GET with the expected run title and ARCHIVED state, then exact-revision restore. No seventh roadmap was created.

Real evidence: task `b0830900-adae-8a0d-a65d-c70e9be64c65`, exact plan `175e2d4c-313c-488c-9970-5fcd672c9bc8`, outcome COMPLETE, independently read revision 4, decision count 0. Browser clicked exact APPEND confirmation; request bound operation ID, proposal revision, recipe/effective hashes. Admission replay returned the original task; repeated confirmation had one effect; Owner placement count/revision matched preview. Duplicate task `128a2efb-587f-8e8b-8865-a60a33cfaaca` returned ALREADY_PRESENT without revision change; cancellation task `e8e3d135-f6a9-89b3-8c0d-e8f8e8eaa1ce` reached CANCELLED without Owner mutation. Finally exact-current-revision archive returned 200. This passes the existing deterministic APPEND integration boundary, not routed provider qualification or all writer-crash/reload boundaries.

Conservative cumulative A3 debit: 12/18 business commits (prior 9 + restore/append/archive), 6/6 scenario roadmaps; provider 3/12 I3 GENERATE (2 settled, 1 UNKNOWN), 3 COUNT_TOKENS, 6 physical phases. No more scenario roadmap creation or provider dispatch in this checkpoint. A supplementary read-only fixture SQL check did not execute because its local `pg` module path was unavailable; do not count it as DB PASS. Authenticated Owner readback and successful fixture archive above are the actual evidence.

### A3 final handoff checkpoint — DEVELOPMENT IMPLEMENTED / TECHNICAL ACCEPTANCE PARTIAL

| Work package / boundary | Disposition | Evidence and remaining limit |
|---|---|---|
| W0 authority and carry-forward | PASS | PO explicitly approved bounded A1 carry-forward and §8.3; A1 technical PARTIAL / SECURITY PENDING and A2 historical UNKNOWN remain unchanged. |
| W3.1 source/contracts/UI continuity | PASS (development) | Strict lane-specific projection, actor-scoped locator-only storage, original preview restoration and safe recovery/error copy implemented; focused types/Web/controller regressions and typechecks recorded above. Browser-wide keyboard/reload/account-switch acceptance is NOT VERIFIED in this checkpoint. |
| W3.2 exact CREATE / CLONE / APPEND source | PASS (development) | Existing Owner lanes retained; source/target/revision/fingerprint/confirmation bindings and idempotency protected. I3 three-lane acceptance is PARTIAL, not inferred from unit tests. |
| W3.3 recovery/delete/uncertainty source | PASS (development) | Durable absent-proposal cancel fence, late-completion locked scan, confirmed Owner locator retention, independent readback and no UNKNOWN replay. Selected real DB acknowledgement/serialization evidence inherited from this run; full process-restart/lost-ACK/native deletion live slices remain NOT VERIFIED. Confirmed-delete UNKNOWN metadata stays retained until reconciliation; no automatic retention closure is claimed. |
| I3 APPEND deterministic lane | PASS | One real guarded browser journey passed exact preview/confirmation, replay, dedup, cancellation and independent Owner readback; 0 provider decisions. |
| I3 CREATE | PARTIAL | Two structured provider results settled; third GENERATE caller-abort UNKNOWN. No proposal/Owner effect reached. Original locators retained; no replay. |
| I3 CLONE | NOT VERIFIED (fresh live) | Changed native source/preview/readback/delete boundaries have focused regression evidence; no fresh complete browser/real Owner CLONE journey in this envelope. Historical evidence is not relabelled as current PASS. |
| WR1–WR2 / necessary WR4 source | PASS (development) | Routing requirements, model/project pinning, group order, A/B independent model buckets, shared budget accounting, checkpoint guards, safe fallback before pin and strict bounded qualification pathway implemented. Initial advanced phase uses existing journal/budget with exact linkage. |
| WR3 model/project/capability qualification | PARTIAL | No automatic ENABLED entries or runtime flag activation. PO-confirmed A/B equivalence/per-model quota semantics and existing AI Studio report are accepted; no request to resupply them. Missing actual per-model configuration (notably 3.6) and fresh protocol qualification affect only those pairs; current absence of a complete enabled matrix is not evidence that both projects lack capacity and does not justify learner quotas or a Project C request. |
| Independent review | PASS within reviewed source scope | Confirmed HIGH findings corrected. Final narrow deletion/routing/client review reports no remaining confirmed Critical/High. This is not a whole-repository audit or live qualification. |

Final initializer correction: metadata-only registry lookup includes QUALIFICATION_ONLY for the existing FROZEN cutover validator, without credentials or dispatch enabling. Regression uses the real registry (unit fake key/config), failed before implementation and passed afterward. Main fresh capability/client command: 2 files, 57/57 passed, zero skipped, exit 0; independent AI typecheck exit 0. Final scoped diff whitespace check exit 0.

Supplementary fixture lookup was corrected to the installed root `pg` dependency and executed read-only via the guarded Learning wrapper, exit 0. Actual final states: `175e2d4c-313c-488c-9970-5fcd672c9bc8` ARCHIVED revision 5; `847b4975-8fe8-45b2-8414-bd024d155474` ARCHIVED revision 2 (sixth scenario fixture); `e8298fc1-80aa-49fe-b80e-79e5ac942ebf` ARCHIVED revision 2. No broad cleanup/delete or history removal performed. Business/provider debit remains 12/18 commits, 6/6 roadmaps, 3 GENERATE + 3 COUNT phases. Unknowns/receipts/journals retained.

Stop at A3. Source is ready for PO review and further bounded A3 acceptance; A3 full technical acceptance and A4 live readiness are not claimed. A4/A5 implementation/operations were not opened. No commit, push, deploy, database/quota reset, paid API or credential rotation. SECURITY PENDING includes the earlier diagnostics incident; no security remediation claim is made.

### A4–A5 authorized implementation start — 2026-11-05

PO explicitly requests W4.1–W4.3 then W5.0–W5.3, approving REMOVE_PLACEMENTS, RENAME_TITLE and REORDER_PLACEMENTS under the Unified Plan semantics. A3 DEVELOPMENT CLOSED / technical PARTIAL is inherited; historical UNKNOWNs and security/provider qualification limits remain unchanged. This request authorizes development implementation, not A6, production, commit, push or deploy.

Execution ownership: Main coordinates facade/routing integration, runtime evidence and this ledger; Luna Max workers own (1) A4 Companion composition/recovery/contracts, (2) A5 Learning Owner/contracts, (3) A5 Operator/harness and Web continuity/confirmation. Session permits three concurrent workers; later independent review will use an available slot. Existing dirty tree is retained. Owner-first gate must precede A5 exposure/runtime effects.

Carry-forward budget: 12/18 business commits, 6/6 scenario roadmaps, 3 GENERATE + 3 COUNT_TOKENS physical phases. No quota/history reset. Main requested a bounded additional fixture/mutation allowance for I4/I5; until answered, original caps apply. Source/unit work proceeds without DB effects or provider dispatch. Required acceptance is focused owner invariants and one journey per main capability, with run-owned cleanup and temporary-process cleanup; no broad audit/campaign.
