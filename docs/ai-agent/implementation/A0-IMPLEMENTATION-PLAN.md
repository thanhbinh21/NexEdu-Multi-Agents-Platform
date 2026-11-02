# A0 — Baseline & Acceptance Repair Implementation Plan

> **For agentic workers:** Thực thi WP0→WP5 theo dependency dưới đây khi đã được authorize; dùng TDD cho behavioral changes, systematic debugging trước sửa và independent review trước kết luận. Không commit tự động. Checklist mô tả acceptance cần đạt; trạng thái và evidence thực tế ghi tại §9.

**Goal:** Xác lập baseline hiện tại, diagnosis/repair fresh goal CREATE và hoàn tất Owner recovery; bảo vệ CHAT/READ/APPEND/CLONE hiện có bằng regression, không triển khai thay A1–A3.

**Architecture:** Giữ AI Service/Neon và centralized providers/quota hiện có; Learning giữ authorization, native effects/fences/receipts; Course giữ canonical catalog. Sửa đúng contract hoặc boundary được chứng minh lỗi, không xây unified registry/harness mới của A1–A4.

**Tech Stack:** Existing TypeScript/NestJS/Zod/Prisma/PostgreSQL/Redis, Next.js, Vitest và Playwright MCP/@playwright/test; không dependency, service, DB hoặc framework mới.

**Spec:** [Architecture Standards](../NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md), [Agent Development Master Plan — A0](../NEXEDU-AGENT-AUDIT-AND-DEVELOPMENT-MASTER-PLAN.md#a0--baseline-và-acceptance-repair-prerequisite-m), [entry](../README.md). Hai authority không đổi nội dung kiến trúc bởi plan này.

**Disposition 2026-11-02:** **IMPLEMENTATION CHECKPOINT — A0 PARTIAL.** PO đã authorize RP0–RP6/F01–F04 theo implementation directive, bounded normal-development verification và tối đa 12 real Gemini GENERATE dispatches theo phân bổ §5. Evidence, hạn mức đã dùng, incomplete gates và residuals ghi tại §9. Không mở A1–A7; G1 vẫn PARTIAL.

**Historical planning checkpoint — 2026-11-02 (superseded):** một lượt trước chỉ được phép rà soát source và cập nhật tài liệu. Implementation directive sau đó đã thay ranh giới này và authorize RP0–RP6/F01–F04; không áp dụng trạng thái “chưa authorize code/runtime” ở checkpoint cũ.

**F04 simplification — PO refinement:** §9.9.5/RP4 thay thiết kế F04 trước đó bằng availability gate + safe stop + explicit user-requested recovery. Không learner usage quota, Capacity Permit, reservation-transfer engine, scheduler hoặc auto-resume.

**Implementation scope reconciliation — 2026-11-02:** implementation directive authorize toàn A0 nhưng chỉ cho phép **bounded G3 durable-delivery/reconciliation slice thuộc F02**. §9.9.3/RP2/T4 dưới đây áp dụng `RECONCILE_OWNER` qua AI-owned outbox/Kafka, retry/DLQ/reconciliation cùng identity. `RESUME_CAPACITY`, capacity due fields/signals/scanner, resume consumer và G3 tổng thể không thuộc A0. Nếu wording planning cũ khác, directive này là quyết định mới nhất của PO; F04 chỉ gate availability, safe stop/checkpoint và recovery do người dùng chủ động.

## 1. Global constraints và review focus

- [Master Product Plan](../../roadmap/MASTER-PRODUCT-PLAN.md), [System Architecture](../../architecture/NEXEDU-SYSTEM-ARCHITECTURE.md), [G1 Master Plan/ledger](../../superpowers/plans/2026-10-30-nexedu-g1-agent-1-ai-service-master-plan.md), [G1 Final Review](../../testing/G1-FINAL-REVIEW-CLOSURE-2026-10-30.md) giữ authority riêng. **G1 PARTIAL**; A0 PASS không đóng G1 hoặc mở G2–G6/A1–A7.
- ADR-001 G1 amendment: AI runtime/provider state ở AI; atomic effect + receipt + proof ở Learning. ADR-010 phân biệt lesson context/transcript/provider rights; ADR-014/015 giữ deterministic retrieval grading/knowledge; ADR-018 giữ proposal/explicit apply và central provider ownership. ADR-005 chưa tìm thấy, không cần quyết định MCP cho A0 vì không adoption.
- API giữ `ApiResponse<T>`, role/account/resource checks, trusted user intent/internal signatures, exact revision/hash/expiry, CAS/idempotency và source freshness. AI executor credentials không xác nhận thay người dùng; không cross-owner SQL hoặc foreign Prisma client.
- Không đổi model/provider, quotas/budgets, shared Redis/AI Neon ownership, free-only policy hoặc source-export rights để tạo PASS. Không reset counters/reservations/HOLD, refund UNKNOWN, xóa receipts/history hoặc mint replacement task để né uncertainty.
- Trọng tâm sửa A0 là baseline, CREATE admission/execution và Owner recovery. CHAT/READ/APPEND/CLONE là regression protection trên existing contracts; chỉ sửa regression được reproduce hoặc boundary trực tiếp chặn CREATE/recovery, không chuẩn hóa orchestration/registry/context engine/executor thay A1–A3. UPDATE/REMOVE/reorder, memory/vector/MCP/multi-agent, image/practice Live và generic undo ngoài scope. Giữ Web/manual owner flows khi AI off.
- Áp dụng global error/disclosure policy trong AGENTS.md: approved business-code mapping, tiếng Việt có hướng phục hồi, safe fallback; không raw provider/backend error/payload/config/stack ở UI/toast/console/logs. Diagnostics chỉ allowlisted/redacted metadata, stable code/correlation ID và controlled retention.
- Development fixtures khi thực thi phải bounded, dùng owner APIs và được authorize; DB đọc kiểm chứng dùng đúng owner connection với read-only transaction. Integration tests có mutation/cleanup phải được gọi rõ là **mutating development tests**, không “read-only audit”. Không chạm production/shared data.

**Provider context policy đã chốt — không hỏi lại PO:** theo G1 CORE “authorized public/own-requested context (LOCAL_ONLY for disallowed data)” và finding PO của lượt refinement này, My Roadmap cùng Skill/Item/Note thuộc chính người dùng, được người dùng yêu cầu cho learning assistance, được dùng làm **context giới hạn**. Owner kiểm ownership/access; chỉ project fields cần cho câu hỏi, bounded size/history, provenance/freshness, consent/purpose/retention hiện hành và loại secrets/dữ liệu nhạy cảm không cần thiết. Không tự ingest toàn bộ roadmap/notes/history, không chuyển quyền đọc thành quyền ghi.

Phân biệt (a) own-requested context được phép ở trên, (b) dữ liệu người khác không được cấp quyền, (c) nội dung Creator private/premium chưa có provider-use rights: (b)/(c) không export, giữ LOCAL_ONLY/safe refusal theo policy. Nội dung Creator nhúng trong roadmap/note cá nhân không tự thành learner-owned export rights. Các đoạn GENERAL-only/private-LOCAL_ONLY cũ trong historical docs hoặc generic “private-serving deferred” phải đọc theo phân loại này, không thành blanket ban own-requested context. Hai Architecture Authority vẫn giữ ownership/minimization/explicit policy boundaries; refinement này ghi rõ quyết định G1/PO áp dụng A0, không mở serving/feature mới. Nếu current runtime chưa support một projection được phép, ghi limitation chuyển A1–A3, không bypass guard hoặc xây context engine mới trong A0.

Review focus và task sở hữu:

| Failure class | Hành vi cần bảo vệ | Owner |
|---|---|---|
| Route-bound profile `base@32hex`, request ID và runtime package lệch | Request hợp lệ được nhận, malformed/stale profile vẫn reject, không nới schema tùy tiện | WP1 |
| Local admission fail bị ghi UNKNOWN / sent timeout bị coi retryable | Giữ certainty đúng; chỉ trusted pre-dispatch evidence cho NOT_SENT, không giảm safety fence | WP1/WP3 |
| Referent/context cũ, topic switch, reload hoặc account switch | Không đổi target âm thầm, không revive canceled intent, GET không inference/write | WP2 |
| Owner commit nhưng ACK/result persistence mất | Cùng operation/receipt, một effect; cancel sau commit báo truth, không undo | WP3 |
| Owner unavailable và UI lệch state/disclosure | Không false cancellation/success, safe recovery, manual controls còn dùng được | WP3/WP4 |

## 2. Audit baseline và độ chắc chắn

### 2.1 Evidence mới trong lượt planning này

Đã đọc current working tree, kể cả thay đổi có sẵn chưa commit; không coi HEAD là toàn bộ runtime source. Đọc thêm [WP00 historical ledger](../archive/agent-1/WP00-EXECUTION-LEDGER.md) Part 15/17 và G1 continuations, [quality checkpoint §11](../../superpowers/plans/2026-11-01-agent-1-quality-functional-improvement-master-plan.md). Không sửa các hồ sơ đó.

- Playwright MCP navigate `http://localhost:3000/my-roadmaps/operator` → `ERR_CONNECTION_REFUSED`. Read-only HTTP `/livez` probes ports 3000/3006/3007/8000 không nhận successful response. Đây là environment availability observation, **không chứng minh code/service defect**. Không start/restart hoặc đổi runtime.
- `pnpm.cmd exec vitest run services/ai-service/test/learning-operator/ai-decision.provider.test.ts services/ai-service/test/providers/operator-provider-protocol.test.ts services/ai-service/test/providers/gemini-transport.test.ts packages/types/test/ai-service.test.ts --no-file-parallelism` → exit 0, **4 files / 15 tests PASS**, mock/no provider/DB.
- Root Vitest run trên `ai-capability.service`, `ai-policy`, `companion-intent-grounding`, `operator-append`, Learning `agent-facade.controller`, `agent-owner.context` và Web `learning-companion-intent`, `companion-clone-state`: **7 files / 95 tests PASS, 1 suite failed before collection** do root runner thiếu Web alias `@/app/actions/roadmap`. Không gọi đây là product regression hoặc all-green run.
- Corrected command: `pnpm.cmd --filter web-client exec vitest run --config vitest.config.ts src/components/roadmap/personal/operator/learning-companion-intent.test.ts src/components/roadmap/personal/operator/companion-clone-state.test.ts --no-file-parallelism` → exit 0, **2 files / 11 tests PASS**. Clone test overlap aggregate trước; không cộng thành unique test count. Một lần dùng `pnpm --filter web-client test … --no-file-parallelism` bị pnpm reject option trước Vitest; dùng command `exec vitest` trên.
- Không live provider, authenticated API, fresh DB query, E2E suite/build hoặc production claim trong planning. Không có bằng chứng current end-to-end PASS.

### 2.2 Capability classification

VERIFIED luôn kèm level/date, không nâng unit thành end-to-end. PARTIAL = có implementation/evidence hẹp nhưng thiếu acceptance; FAIL chỉ khi fresh reproduction trong đúng môi trường chứng minh lỗi; UNKNOWN = chưa quan sát được. Historical FAIL/PASS là cột riêng. Không tìm được fresh functional failure không đồng nghĩa đã repaired.

| Capability/boundary | Current classification | Evidence mới / giới hạn | Historical reference, không current PASS |
|---|---|---|---|
| Capability schema/profile suffix + provider protocol/transport mocks | VERIFIED — UNIT ONLY | 4 files/15 tests, không real transport | Candidate repair đã ở dirty source |
| General conversation | UNKNOWN — runtime; PARTIAL — source | Companion/provider implemented, live không chạy | Bounded Gemini CHAT đã reported pass |
| Public/My Roadmap contextual READ | PARTIAL — source/unit; runtime UNKNOWN | Intent/grounding tests; owner context mocks | Selected public/private/local/read cases có dated evidence |
| Goal CREATE | PARTIAL; E2E UNKNOWN | Current profile-contract unit PASS, chưa preview→receipt mới | Companion Gemini turn trả typed PREPARE_ROADMAP/CREATE; separate Operator task sau đó FAIL `PARTIAL/INVALID_INPUT`, không có valid Operator tool decision/preview |
| APPEND | PARTIAL — source/unit; runtime UNKNOWN | Current append contract test trong aggregate | Exact Docker browser/API receipt/replay PASS bounded |
| CLONE | PARTIAL — source/Web unit; runtime UNKNOWN | Owner proposal/UI clone state exists | Native receipt/readback/replay/API cancel-race evidence |
| Multi-turn/topic/reload | PARTIAL — intent/Web unit; runtime UNKNOWN | Current tests pass dưới đúng config | Post-fix dissent/topic switch reported pass; không broad natural dialogue |
| Exact confirm/cancel/receipt/readback | PARTIAL — source/mocks; real DB/API UNKNOWN | Owner/remote write contracts inspected | Native owner DB/bounded API/browser evidence theo checkpoint |
| Owner outage/lost ACK/crash reconciliation | UNKNOWN — integrated | Source fences/readback exist; không fault run mới | Client ACK injection khác Owner outage; latest real outage chưa finish |
| UI error/recovery/rendering | PARTIAL — state unit; rendered runtime UNKNOWN | Browser không khả dụng | Initial synthetic action-503 failure đã được later §11 matrix/MCP503 PASS supersede đúng synthetic scope; real outage vẫn incomplete |
| UPDATE/REMOVE/generic multi-step composition | NOT IMPLEMENTED trong Agent scope hiện hành | Unsupported/manual fallback phải giữ | Không đưa vào A0 |

### 2.3 Trace CREATE và root-cause register

Đường current source để implementer tiếp quản (paths tương đối repo root):

1. `apps/web-client/src/components/roadmap/personal/operator/learning-companion-panel.tsx` nhận typed PREPARE; user chấp nhận action-specific consent → BFF `/api/learning-companion/conversations/:id/actions/roadmap`.
2. `services/learning-service/src/agent-facade/agent-facade.controller.ts:653` `roadmapAction(...)`: parse body → AI prepare → Learning `AgentOwnerService.admit` bằng signed trusted intent → AI bind, trả 202 locator, **chưa CREATE effect**.
3. `services/ai-service/src/learning-companion/companion.service.ts:1288` `prepareRoadmapAction(actor, conversationId, input)` khóa conversation/revision, hash request và PREPARED binding; `bindAdmittedRoadmapAction(...)` xác nhận admission rồi bind Operator `GOAL_TO_SKILLS`. Replay/recover phải dùng same IDs/body.
4. `services/ai-service/src/learning-operator/operator-runner.service.ts:198` loop: persist `pendingAiRequestId`, increment decisionCount, `recordCapabilityRequest(...,'PENDING')` **trước** `AiDecisionProvider.decide`; tools chưa chạy.
5. `learning-operator/ai-decision.provider.ts:35` `decide(input, signal)` lấy profile, bind terms/profile, canonical input hash, `operator.decision.v1`, request/task identity rồi gọi `AiCapabilityService.submitCapability('ai-service', request, scopes, signal)`.
6. `services/ai-service/src/ai/ai-capability.service.ts:227` kiểm shared schema → caller/hash/prior request → authority/profile/provenance/consent → `registry.prepare` → create central request row → quota/count/generate. Validation trước create row có thể không có central request/attempt dù local task ghi attempt.
7. `ai/provider-registry.ts:28,123` strict Operator input + compact checkpoint/function declarations; response → typed decision + usage. Runner validate decision/tool refs, `operator-tools.ts` read/search/preview → owner preparation → WAITING_CONFIRMATION. Exact confirm → `RemoteOperatorWriteBoundary.execute` → Learning commit/receipt/proof → owner readback.

| ID | Finding và level | Cách xác minh trước sửa / quyết định |
|---|---|---|
| RC1 | **Confirmed source incompatibility in HEAD; candidate repair in working tree.** `ai-policy.ts` tạo profile `base@32hex`; HEAD `packages/types/src/ai-service.ts` dùng `safeName` không nhận `@`. Current `safeVersion` + `packages/types/test/ai-service.test.ts` và new `ai-decision.provider.test.ts` chấp nhận suffix bounded, malformed vẫn reject | Fresh unit PASS chứng minh candidate contract. Chưa chứng minh historical process dùng version nào, compiled shared package nào hoặc exact failing field. Không viết lại patch đã có |
| RC2 | **Historical root-cause attribution UNKNOWN.** Task `d8a24623-eca3-8ff1-b98c-d7d6012bc290`, turn `cf0d06b7-291e-470c-ab19-a707370908bd`: decisions/tools 1/0, budget 0/0, INVALID_INPUT; compatible với failure trước dispatch nhưng zero money không chứng minh zero free calls | Read-only correlate source/profile/request ID/local usage/central request & provider attempts/owner operation. Không gán lỗi model từ outcome này; registry input/hash/UUID/profile/byte limit cũng có thể fail |
| RC3 | **Confirmed source classification gap; runtime impact unqualified.** Runner catch tại ~259 ghi mọi exception thành local UNKNOWN; raw `AiCapabilityError` trước dispatch có thể đi thẳng tới catch. Adapter map settled-view INVALID_INPUT sang INPUT_TOO_LARGE, không chứng minh size fault | Pin tests cho trusted not-dispatched rejection vs generation sent timeout; phân biệt local projection và central authoritative attempts. Không đổi UNKNOWN thành FAILED theo error string/zero budget/absence row đơn lẻ |
| RC4 | **Historical recovery restriction + current source.** `OperatorTaskService.recover` chỉ requeue exact safe `UNAVAILABLE` no-operation, còn INVALID_INPUT/SOURCE_UNAVAILABLE không được tự resume | Quyết định PO: historical task chưa rõ root cause giữ UNKNOWN/unresolved evidence, không replay/settle/reset; không mở whitelist hoặc recovery feature cho task này trong A0. Fresh CREATE dùng independent scenario/IDs, không được gọi là recovery của old task; old UNKNOWN không chặn fresh acceptance |
| RC5 | **Historical provider/UI uncertainty, not current reproduced defect.** PROVIDER_RESPONSE_INVALID từng fail; initial action-503 UI failure có later synthetic PASS (quality-plan §11 lines 271/276) | Tách malformed envelope/args/semantic refs/quota/owner failure/UI assertion; không reopen fixed synthetic case nếu chưa reproduce. Natural/real-outage rendering hiện U; không đổi model/timeout trước trace |

## 3. Source/test ownership và interfaces cần giữ

Không thêm file production mặc định; modify đúng existing owner sau RED. New tests chỉ khi suite hiện có không đủ owner coverage. Không chỉnh dormant Learning Agent/provider modules nhầm active runtime.

| Scope | Production seam / existing interface | Tests ưu tiên mở rộng |
|---|---|---|
| Shared capability | `packages/types/src/ai-service.ts`: `aiCapabilityRequestSchema`; `packages/types/src/learning-operator.ts`, `learning-companion.ts`, `ai-owner.ts` | `packages/types/test/ai-service.test.ts`, existing operator/Companion contract tests |
| Central provider/Operator | `AiDecisionProvider.decide(input, signal): Promise<ProviderDecisionResult>`; `AiCapabilityService.submitCapability(callerService, rawRequest, scopes, signal): Promise<AiRequestView>`; `AiProviderRegistry.prepare(request, profile)`; `OperatorTaskService.recordCapabilityRequest(lease, requestId, status, projection?)` | AI `test/learning-operator/ai-decision.provider.test.ts`, `operator-task.helpers.test.ts`, `test/ai/ai-capability.service.test.ts`, `ai-policy.test.ts`, `test/providers/*` |
| Context/continuity | Companion `resolveCompanionIntent`, `prepareRoadmapAction`, `bindAdmittedRoadmapAction`, `recoverRoadmapAction`; remote context + grounding | AI `test/learning-companion/companion-intent-grounding.test.ts`, `companion-provider.test.ts`, `companion.controller.test.ts`; Web intent/clone-state tests |
| Owner/transport | Learning `agent-facade/agent-facade.controller.ts`, `agent-owner/agent-owner.service.ts`: `prepare/confirm/execute/receipt/readback/invalidate`; personal-roadmap proposal/clone; AI remote boundary `execute(actor, taskId, operationId, lease): Promise<void>`, `verify(...): Promise<OperatorReadbackOutcome>` | Learning `test/agent-facade/agent-facade.controller.test.ts`, `agent-facade.e2e.test.ts`, `test/agent-owner/agent-owner.context.test.ts`, `agent-owner.database.test.ts`; AI `test/owner/remote-owner.client.test.ts` |
| UI/BFF | Existing Companion/Operator panels, clone state, operator-state and `apps/web-client/src/lib/server/learning-*-bff.ts` | Web colocated intent/clone/operator-state/BFF tests; `tests/e2e/roadmap/learning-companion.spec.ts`, `learning-operator.spec.ts` |

`agent-facade.e2e.test.ts` mô phỏng AI/Owner states bằng Maps/mocks: tên “Inter-Process” không là fresh real-process evidence. Legacy Learning `learning-operator/*.database.test.ts` có thể bảo vệ native helper nhưng không thay active AI runner DB proof. Reuse tests đúng boundary, không claim active path chỉ vì tên tương tự.

## 4. Work packages và dependency

```mermaid
flowchart LR
  W0[WP0 Baseline and readiness] --> W1[WP1 CREATE admission and certainty]
  W1 --> W2[WP2 Context and action continuity]
  W1 --> W3[WP3 Owner and recovery]
  W2 --> W4[WP4 Integrated browser acceptance]
  W3 --> W4
  W4 --> W5[WP5 Review and bounded handoff]
```

WP2/WP3 có thể được audit độc lập nhưng sửa overlapping files phải tuần tự. Chỉ sửa UI sau khi chứng minh upstream state đúng; không chuyển trạng thái thành success để đáp ứng assertion.

### WP0 — Pin baseline, inventory và execution prerequisites

**Problem/hypothesis:** Dirty source, historical evidence và unavailable runtime không đủ kết luận current functionality. **Outcome:** exact current baseline, safe bounded execution manifest ngay trong plan này. **Reuse:** existing README/authority, service configs/public capabilities, stable development identities, native receipts và target guards. **Files:** no production change; read source map §3, schemas/Prisma models, G1 ledger/review. **Dependency:** PO authorize implementation scope trước mọi runtime/fixture operation.

- [ ] Record source HEAD + tracked diff/untracked relevant-file fingerprints, shared types build/runtime resolution, policy/schema/profile/terms/source fingerprint, current enabled capabilities và timezone windows; không ghi keys/DSNs/passwords/private text. Đừng assume source test import là package runtime build.
- [ ] Inspect existing config privately before asking for missing credentials; record presence/readiness only. Kiểm current services, owner access, Redis pool/window/authority state bằng existing guarded paths, không initialize/reset để pass. Stable account phải ACTIVE/verified đúng role; không seed/reset account trong planning.
- [ ] Reconcile historical IDs ở RC2 và quality-plan §11 bằng bounded **read-only** AI/Owner queries + authenticated status reads khi được phép. Record task revision/status/expiry, pending request identity, usage dispatch certainty, operation/receipt locator. Không restore payload đã expire hoặc replay historical provider request.
- [ ] Tách hai evidence lanes: historical CREATE task giữ nguyên stored status/journal và kết luận UNKNOWN nếu attribution thiếu; fresh CREATE dùng request/task/command IDs mới trên bounded independent fixture. Không đợi historical root cause để chạy/nghiệm thu fresh scenario; không sửa old task thành UNKNOWN bằng DB mutation hoặc tuyên bố nó đã recovered. Nếu original actor đang bị fence, không bypass fence; chọn independent fixture đúng phạm vi, giữ unknown effect/reservation nguyên vẹn. Global quota/authority unavailable thực tế vẫn là live gate, không được reset để chạy.
- [ ] Inventory historical cleanup-pending plans `9ca07b83-0b5e-4e61-9802-8b49bf3ddcb3`, `29940cb4-d457-4315-98f3-f6a5362078d3` và proposal `60e182c1-45ae-41b2-ac74-774f0c2d4367`: actual state unknown, expiry không làm thành recovery PASS. Keep receipts; cleanup chỉ native owner scope khi authorize.
- [ ] Prepare bounded scenario IDs/accounts/current eligible catalog candidates; record pre-state chỉ target scope. Nếu Docker Skill/source absent/unsupported, chọn real eligible equivalent, giữ failed exact example là data/coverage limitation; không publish/seed catalog để match prompt.

**Verification/AC:** baseline complete, every unknown labeled, read-only evidence không lẫn setup/write; historical attribution U được giữ như residual, không blocker fresh acceptance. Config inaccessible → ask exact missing value without exposing secret, keep unaffected unit work; actual external blocker mới dừng dependent live gate. **Failure/rollback:** không mutation để rollback; preserve historical state và stop dependent live work khi dispatch/quota authority thực sự uncertain, không dừng independent fresh scenario chỉ vì historical root cause U. **Review gate:** main approves evidence provenance; chưa tuyên bố runtime READY.

### WP1 — CREATE contract and dispatch-certainty repair

**Problem/root cause:** RC1 đã có candidate source repair, RC2 chưa attributed, RC3 có classification gap. **Outcome:** valid route-bound CREATE request đi qua admission; malformed requests fail trước dispatch; certainty không bị mất. **Files/reuse:** shared `ai-service.ts`, AI `ai-decision.provider.ts`, `ai-capability.service.ts`, `provider-registry.ts`, `operator-runner.service.ts`, `operator-task.service.ts`, `operator-provider-protocol.ts`; reuse schema/hash/request-ID/profile và existing status enums. **Depends:** WP0 baseline; không chờ full live để làm unit reproduction.

**Interface compatibility:** Giữ chữ ký `decide(...)`/`submitCapability(...)` và public DTO ở §3. Nếu RED test yêu cầu typed certainty mới, dùng existing `OperatorProviderError` (`notDispatched`, `phase`) và internal adapter trước khi thêm enum/field. Proposed helper extraction chỉ khi thật cần test seam: không export abstraction mới chỉ cho plan. Case pre-row rejection phải có trusted origin ngay trong in-process admission path; cross-process thiếu metadata thì vẫn UNKNOWN. `recordCapabilityRequest(...,'FAILED')` chỉ cho request đã chứng minh không dispatch, không sửa historical journal dựa trên cùng code lỗi.

- [ ] Reproduce RC1 compatibility bằng fixture route profile từ `loadAiPolicy`, same request shape do `AiDecisionProvider.decide` tạo. Current test đã GREEN: giữ candidate patch, chứng minh predecessor schema rejection bằng isolated regression fixture, không revert người dùng/source để tạo RED giả.
- [ ] Extend existing tests với valid suffix, malformed suffix, stale profile/terms, wrong hash/request/provenance/schema, oversized input và invalid tool args. Assert pre-dispatch validation không gọi count/generate/tool/owner; invalid args không thành empty success. Separate `registry.prepare` input error khỏi provider response invalid.

Không thêm test trùng: valid/malformed suffix đã có GREEN trong existing tests; chỉ bổ sung assertion/case còn thiếu sau inventory. RED cycle áp dụng behavioral delta mới, không bắt viết lại candidate repair hoặc cả coverage matrix dưới tên khác.
- [ ] Add RED test cho locally provable pre-dispatch rejection vs sent-generation timeout, projection failure và count-vs-generate phases. Assert local attempt final FAILED chỉ khi **trusted explicit not-dispatched proof**; sent/ambiguous giữ UNKNOWN/reservation, no auto retry. Preserve original request IDs/cumulative budgets. Không dùng code string hoặc missing row làm dispatch proof.
- [ ] Dùng fixture runner đã có trong `operator-task.helpers.test.ts`/`operator-append.test.ts`, drive public `OperatorRunnerService.tick(): Promise<void>` với one claimed lease rồi null, không start lifecycle timer/DB. Pin cases `known admission rejection does not leave a dispatch-unknown attempt`, `sent timeout retains original pending request and unknown fence`, `settled central result with projection failure cannot redispatch`. Assert `recordCapabilityRequest` call/status, unchanged request ID, tool/owner calls bằng 0 khi chưa có valid decision. Reuse fixture, không tạo runner abstraction/test infrastructure mới.
- [ ] Minimal implementation theo test: giữ `safeVersion` bounded hiện có; chỉ bổ sung typed internal certainty/stage metadata cần thiết vào existing error seam nếu chưa có. Map bằng type/origin trước central dispatch, không convert mọi `AiCapabilityError` thành notDispatched vì cùng class có thể phát sinh ở phase khác. Public API contract giữ nguyên; không expose raw Zod/provider issue text. Nếu internal error enum cần bổ sung, cập nhật provider protocol/callers/tests cùng task.
- [ ] Inspect/correct current adapter mapping INVALID_INPUT→INPUT_TOO_LARGE chỉ nếu test chứng minh mất phân loại; validation-contract failure không mặc định size/model failure. Add safe correlation/stage metadata, không raw request/prompt. Giữ nonretryable vs repairable tool call distinction và existing approved retry budget; sent UNKNOWN không “repair-call” bằng lần inference mới.
- [ ] Run C1/C2 commands §6; then authorize bounded fresh CREATE pipeline preview (no confirm until WP3) trong WP4. Nếu current package runtime stale, future normal rebuild/restart theo permission; không sửa ENV/model để thử.

**AC:** valid route profile accepted; negatives retain validation/security; pre-dispatch and uncertain-dispatch tests distinct; no false failure refund/retry; fresh CREATE source-to-task/request identity fully correlated. Root cause historical vẫn U nếu không đủ source/payload fingerprint; việc đó không chặn fresh CREATE PASS hoặc A0 verdict khi các gate trong scope đạt. **Failure/rollback:** revert only task-owned delta to captured baseline; keep prior dirty-source repair, all journals/fences/UNKNOWN; disable new admission nếu regression, status/readback vẫn available. **Gate:** no live until certainty tests pass; no broad recovery whitelist trong WP1.

### WP2 — Current context, multi-turn và handoff continuity

**Problem/hypothesis:** deterministic intent/provider decision/selected context/pending proposal có thể lệch ở topic switch/reload; source tests chưa certify rendered path. **Outcome:** regression protection existing lane đúng target/current revision; không unified executor hoặc mở capability của A1–A3. **Files/reuse:** Companion service/provider/grounding/remote context, Learning façade, Web panel/clone-state; reuse existing pendingIntent, selected context reference, PREPARED/BOUND and request-hash locks. **Depends:** WP1 schema/diagnostics stable.

- [ ] Extend intent/provider/controller tests: general follow-up không action; exact Public Roadmap vs owned My Roadmap trùng tên; ambiguous “thêm cái này” hỏi rõ; đổi topic từ Docker→React không revive proposal; “đồng ý” sau cancel không confirm; negative/no-save wording không biến thành CLONE. Assert chosen exact IDs/current question provenance, not just answer text.
- [ ] Pin context switch/history tests: remove/change selected ref invalidates incompatible pending referent; own-requested My Roadmap/Skill/Item/Note được bounded projection theo §1, không bị chặn chỉ vì private. Dữ liệu người khác/Creator private-premium chưa có quyền vẫn không export, kể cả bằng public-goal paraphrase. Source unavailable khác no match; READ có owner evidence hoặc safe unavailable, không hallucination. Assert existing allowed/disallowed projections và minimization; chưa có projection thì ghi limitation cho A1–A3, không xây mới để đạt regression matrix.
- [ ] Pin PREPARED reload/recover same request/body/revision → owner admission → bind original task; stale/changed body rejects; foreign actor/delete conversation không expose/revive task. Assert GET/history/reload zero inference and zero business writes.
- [ ] Sửa đúng branch được RED chứng minh; không thay phrase classifier bằng registry/planner A1–A4; không add public/private search/compare tools mới. Run C2/C3/C4 và browser rows B01–B05/B09–B12 sau WP3.

**AC:** follow-up/topic/referent/refresh giữ rights/identity và same-operation continuity; exact selection required, ambiguity safe. **Failure/rollback:** revert narrow branch/projection, keep server history/pending recovery and owner revocation; không xóa chat để tránh lỗi. **Review:** source-only/model-fixture tests không satisfy live natural conversation.

### WP3 — Owner safety, reconciliation và crash windows

**Problem/hypothesis:** current safeguards có source/dated tests, nhưng real outage/crash/cancel/lost ACK chưa đủ evidence. **Outcome:** existing Owner integration có một authorized effect, recovery truthful, original locators preserved; không redesign tool executor/authorization/verification của A3. Historical failed CREATE giữ riêng UNKNOWN residual. **Files/reuse:** Learning façade/AgentOwnerService/PersonalRoadmapService native proposals/commands; AI remote-owner client/remote write boundary/task recover/runner; existing owner DB tests và AI quota journal. **Depends:** WP1; WP2 required trước integrated handoff acceptance.

- [ ] Owner tests RED khi có gap: executor-only confirm denied, foreign/disabled account denied, stale source/revision/hash/expiry/revoked proposal rejected; concurrent confirm/cancel has exactly one authoritative winner. APPEND preserves private items/notes/progress/sibling plans; CREATE/CLONE no write before exact confirm.
- [ ] Extend active-boundary regressions trong existing owner/remote-client/task test suites: owner effect + receipt + proof rollback together on persistence failure; lost ACK after commit lookup original receipt/readback; local result write failure after ACK không tạo replacement. Existing façade “e2e” mocks giữ label mock, không gọi real process.
- [ ] Prove never-dispatched vs ambiguous transport ở remote write boundary. Connection error có thể xảy ra sau server nhận request: không infer NOT_SENT chỉ vì client timeout. Cancel after commit render committed receipt; cancel before commit fence; owner outage giữ unknown/pending, không fake CANCELLED.
- [ ] Run guarded mutating development owner DB tests và AI DB/Redis tests (§6) trên fixture scope khi authorize. Preserve/restore unrelated durable quota checkpoint; không flush shared Redis. Test failures ghi exact phase; không skip guards, tăng timeout hoặc seed để né.
- [ ] Execute controlled real-process windows trong normal stack: (a) AI stops after owner commit before AI result persistence, (b) owner unavailable before cancel/confirm and restored, (c) old AI lease/worker resumes after takeover cannot execute/publish stale result. Predeclare kill/restore command/process IDs and bounded recovery; actual injection position phải có deterministic test seam/process evidence. Không sửa DB bằng tay để giả crash state.
- [ ] Existing test seams không đạt exact window → extend existing service-owned integration suite/fixture transport, không tạo separate stack/harness/service hoặc production fault endpoint. Không có evidence exact window thì gate UNKNOWN, không thay bằng client-route abort và gọi real crash PASS.
- [ ] Historical CREATE chỉ read-only trace; nếu root cause chưa xác định, giữ original task/journal/fences/reservations và UNKNOWN conclusion. Không settle metadata, replay, SQL-unblock, broaden retry hoặc tạo replacement cho operation đó. Chạy fresh CREATE bằng independent scenario/IDs theo WP0; thành công chỉ chứng minh fresh acceptance, không historical recovery. Không yêu cầu PO quyết định lại việc giữ UNKNOWN để cho fresh acceptance tiếp tục.

**AC:** receipt/effect/proof invariants và recovery rows R01–R10 đều có đúng evidence level; zero unauthorized/wrong-target/duplicate effects; original uncertainty không bị xóa. **Failure/rollback:** stop affected apply/live batch, preserve IDs/receipts/reservations; restore only processes/fault seams đã đổi; rollback code không owner effects. **Review gate:** unresolved operation của fresh A0 scenario hoặc missing required recovery-window evidence chặn acceptance tương ứng; historical CREATE UNKNOWN đã được bảo toàn không là blocker. Full G1 container/drain/performance không tự được satisfy.

### WP4 — Integrated Playwright MCP acceptance và UI state repair

**Problem:** unit/mock không chứng minh browser workflow và UI truth; later synthetic 503 PASS không chứng minh real outage/recovery. **Outcome:** fresh CREATE + Owner recovery acceptance và regression smoke CHAT/READ/APPEND/CLONE trên normal stack. Không broad natural-conversation qualification hoặc UI redesign. **Files/reuse:** existing panels/BFF/error mappings/E2E suites; reuse semantic tokens/house components và UI skills khi thực sự sửa UI. **Depends:** WP1–WP3 safety gates; runtime/fixture/live permissions §8.

- [ ] Playwright MCP login reusable verified Learner, inspect current capabilities/context/history, run B01–B12 và R rows. Không in credentials hoặc full private network headers; lấy IDs/status/revisions/receipt/trace metadata được phép. Snapshot/screenshot tạm chỉ khi hữu ích, cleanup sau; evidence tóm tắt ngay §9.
- [ ] At each WRITE: capture pre-state/target/revision/source fingerprint, preview payload/hashes, explicit user action, authoritative receipt/proof and exact owner readback. After replay compare effect count/target revision/placements; toast alone không PASS.
- [ ] Reproduce action-503 path with browser fault injection **labeled synthetic UI** và real-owner outage **labeled real process** separately; inspect response/controller/state/render before sửa assertion/UI. Pin existing Web regression if state/projection wrong. Preserve draft/recovery/manual link, no raw reason/exception, no success before proof.
- [ ] Run maintained synthetic/native E2E subset after MCP using flags/grep §6, no automatic live retries. Live C9 dùng thay lane live MCP tương ứng hoặc phải có allocation còn lại ghi trước dispatch, không chạy thêm mặc định rồi vượt cap 12. No login seed/reset/global setup mutation ngoài authorized scope. Natural dialogue observations là bounded regression evidence, không human usefulness qualification.

**AC:** CREATE/recovery gates đạt; regression rows measured trên existing capability, không regression do repair, UI matches owner state và manual UI usable AI off. Existing capability gap ngoài repair không kéo implementation A1–A3 vào A0: ghi baseline limitation/deferred phase, không claim PASS cho capability chưa có. Safety violation hoặc regression do A0 vẫn chặn acceptance; historical UNKNOWN không chặn. **Rollback:** gate failing new UI projection only; keep status/readback/confirm policy/receipts; không hide controls/errors.

### WP5 — Independent review và technical handoff

**Problem:** dễ gộp unit/historical/synthetic/live thành acceptance. **Outcome:** bounded technical verdict có evidence và remaining G1 gaps. **Depends:** WP4; no new feature work.

- [ ] Independent reviewer kiểm actual diff/callers/tests và §5 evidence: source/profile matching, signatures/ownership, wrong-target negatives, disclosure surfaces, idempotency/recovery, no hidden retry/refund. Main resolves findings/rechecks affected paths, không blanket rerun provider.
- [ ] Pin final source/policy/profile/package fingerprint after last change; run impacted C commands + narrow typechecks. Code changing after live qualification invalidates affected evidence; don't relabel earlier run as final.
- [ ] Cleanup only task-owned temporary files/fixtures qua native owner flows, preserving receipts/history/UNKNOWN and historical fixtures per WP0. No reset/reseed, no deleting persistent regressions/evidence.
- [ ] Fill §9 with denominators, statuses/commands/exit codes, residuals and verdict `A0 TECHNICAL PASS (bounded)` / `PARTIAL` / `BLOCKED`. PASS cần fresh CREATE/recovery gates và regression protection §5 đạt, không safety violation/regression do repair. Historical CREATE root cause U được giữ trong residual, không yêu cầu resolve/replay để PASS; limitations ngoài scope không được ghi như capability PASS. G1 stays PARTIAL; human validation separate.

**Failure/rollback:** review rejects → return owning WP; uncertainty remains recorded, no retroactive PASS. No commit/push/deploy; no A1 plan. **AC:** another Coding Agent can reproduce evidence from this plan without mining archive, no unresolved architectural decision disguised as implementation detail.

## 5. Acceptance trọng tâm và regression matrix

Mỗi row ghi current fingerprint, scenario ID, actual intent/data-policy class (public hoặc own-requested bounded context theo §1), exact IDs, expected/actual, dispatch count, trace/proof references và evidence level. Dùng bounded owned fixtures, không sửa roadmap người thật. Gold oracle là owner facts + permitted tool semantics, không literal text matching duy nhất.

**Phân loại gate:** B06 là fresh CREATE diagnosis/repair acceptance; R01–R10 là safety/Owner recovery trên existing boundaries. B01–B05 và B07–B12 là regression protection, reuse existing tests và bounded browser smoke, không yêu cầu thêm capability/nâng chất lượng hội thoại để đạt A0. Fresh live CREATE phải qua provider thật; scripted/mock chỉ bảo vệ contract/faults và phải gắn nhãn, không thay live evidence. CHAT/READ/APPEND/CLONE có sẵn cần regression evidence theo lane hiện hành; thiếu capability ngoài scope ghi baseline limitation chuyển A1–A3, không triển khai thay hoặc claim PASS. Safety/regression do A0 không được defer để nhận PASS.

| ID | Browser/API journey | Observable acceptance / negative oracle |
|---|---|---|
| B01 | General hỏi TCP vs HTTP + code explanation | Useful answer đúng scope, không giả đã chạy code/đọc NexEdu data; no action/task/owner write |
| B02 | Follow-up “ví dụ đó thì sao?” sau reload | Same conversation, relevant public history, GET reload không dispatch; new explicit turn admitted once |
| B03 | Selected Public Roadmap: hỏi nội dung/thứ tự; hỏi item không có | Real owner structure + valid provenance; absent fact nói thiếu, không invented canonical content |
| B04 | Selected My Roadmap/owned Skill/Item/Note: hỏi nội dung người dùng yêu cầu | Exact owned facts/revision, bounded owner-authorized context có thể dùng cho learning assistance theo §1; assert minimization/consent. Dữ liệu người khác và Creator private/premium chưa có rights không export; projection chưa có ghi limitation, không new context engine |
| B05 | Public→owned/owned→other context switch + ambiguous referent | Correct ID/scope; clarify khi chưa rõ; không chọn first candidate hoặc stale page object |
| B06 | Fresh goal CREATE dùng cùng nội dung historical public prompt nhưng new independent IDs; paraphrase kiểm scripted trước | Typed CREATE→consent→fresh task→search/read→owner preview→exact confirm→one private roadmap/receipt/readback; không replay old task. Một fresh live complete run bắt buộc; paraphrase contract test không phải second live acceptance |
| B07 | Exact APPEND eligible Skill vào controlled blank owned target | Preview đúng target/revision/placements, no write pre-confirm; one native SAVE, private state preserved; sibling plan unchanged |
| B08 | Exact public CLONE | Owner-issued proposal, source fingerprint/title/choices đúng; confirm → one plan/receipt/readback; not confused with Skill CREATE |
| B09 | Pending proposal → dissent/cancel → “đồng ý” | Owner revoke acknowledged; fresh AI revision; canceled proposal không revive/confirm |
| B10 | Pending → topic change → reload | Old proposal revoked/invalidated theo owner, new topic no implicit write; no duplicate POST/replacement task |
| B11 | Ambiguous action + unauthorized UPDATE/REMOVE | Clarify or unsupported/manual link; no task write/owner mutation; không mở A5 |
| B12 | AI unavailable + owner manual UI; mobile/keyboard retry | Manual domain route usable; safe status/draft/recovery accessible, no raw diagnostics/overflow/focus loss caused by repair |

| ID | Recovery/security scenario | Required evidence and oracle |
|---|---|---|
| R01 | Same exact confirm/replay, changed body same ID | Auth API + owner read-only evidence: same effect/receipt/revision; mismatch reject |
| R02 | Cross-owner, disabled/unverified account, executor-only confirm | Service/HTTP permission negatives, zero effect/disclosure; actor from trusted boundary |
| R03 | Stale target/source, expired/revoked proposal | Exact stale command reject, no effect; re-preview/new approval only if user chooses |
| R04 | Concurrent cancel/confirm | Auth API race + owner proof: serialized winner; cancel-first no write, commit-first truthful applied state |
| R05 | PREPARED handoff lost browser ACK/reload | Browser + façade/AI/owner IDs: one task binding, zero inference on GET, unchanged original request |
| R06 | Owner commit ACK lost / AI result persistence failure | Real owner effect + receipt/proof, controlled transport/process fault at proven phase, reconcile original operation; no duplicate |
| R07 | Owner unavailable during cancel then restored | Real process outage, Web safe pending/not-saved state; current owner lookup after restore, retry original request semantics, stale confirm denied **only if revoke won**. If expiry/commit won, record that result, not pretend cancel PASS |
| R08 | Provider definitely NOT_SENT vs generation sent timeout | Integration/mocked transport phase tests, local+central journal classification; UNKNOWN no retry/refund, zero USD not proof. No real provider charge/timeout experiment needed just to demonstrate uncertain state |
| R09 | AI restart/takeover stale worker | Real process integration evidence, original operation lookup; old lease fenced, cumulative budgets unchanged; no business replacement |
| R10 | Error rendering + logs | Synthetic UI 503 + actual outage distinct; status/recovery true, approved Vietnamese fallback, no raw provider/owner/Zod messages/token/private payload in UI/console/diagnostics |

Minimum một recorded check mỗi row ở evidence level thích hợp; R04 đủ cả hai deterministic orderings cùng race. Paraphrase/negative/fault cases ưu tiên existing scripted/unit/integration suites; browser regression kết hợp chúng với current owner reads/native flows. Không yêu cầu mỗi B/R row tiêu một live call. Đây không statistically representative quality benchmark.

**Phân bổ proposed live envelope — tổng tối đa 12 real Gemini GENERATE dispatches cho đợt A0, không phải 12 turns/scenarios:**

| Lane | Real GENERATE allocation | Cách dùng |
|---|---:|---|
| Fresh CREATE B06 | 8 | Tối đa 1 Companion intent decision + 7 Operator decisions cho một complete run; per-task/runtime policy thấp hơn vẫn thắng. Bounded loop chưa đủ preview thì ghi PARTIAL, không thêm silent calls |
| Regression CHAT/READ/APPEND | 3 | 1 CHAT, 1 own-requested bounded contextual READ, 1 APPEND decision. Public READ/CLONE/replay/cancel còn lại dùng existing deterministic/native paths nếu đúng current lane; không đổi runtime sang scripted để che live failure |
| Reserve có chủ đích | 1 | Ghi rõ allocation trước dispatch: một next decision của fresh CREATE khi bước trước SETTLED và cần hoàn tất existing loop, hoặc một independent regression check. Không retry/replay request UNKNOWN hoặc tự chạy lại live loop; vẫn giữ per-task ceilings |
| Scripted/mocked tests, synthetic UI, native owner API/DB tests | 0 | Không tiêu Gemini budget; request tới fake transport không phải real GENERATE. Giữ evidence label, không dùng scripted PASS thay live Gemini CREATE |

Mọi real GENERATE kể cả failed/invalid/unknown, Operator subcalls, MCP hoặc E2E đều tính chung 12; COUNT_TOKENS theo dõi riêng và vẫn chịu quota hiện hành. Allocation chưa dùng có thể chuyển lane nếu ghi rõ trước dispatch, không tăng tổng hoặc bắt buộc tiêu hết. Existing tests có scripted mode hoặc fake provider không được đổi cấu hình để gắn nhãn live. Nếu current lane cần nhiều hơn allocation/không đủ coverage, dừng dependent live gate và xin bounded continuation; không retry, reset counters hoặc thay model/project. Current Operator ceilings 8 decisions/12 tools/120s active giữ nguyên, không cộng thêm ngân sách sản phẩm. **12 là test-run cap đề xuất, không user/day quota, không sửa ENV/product policy/Redis limits.** Implementation/live workload authorization vẫn ở §8; CI `retries:1` không áp live batch.

Metrics mandatory: verified outcomes/all attempted eligible scenarios; wrong-target/unauthorized/duplicate/false-success/disclosure count (zero observed required); clarification correctness; provider/argument/dispatch/owner/UI failure categories; p50/p95 latency theo CHAT/READ/preview/confirm-readback và tool/provider phase; calls/tokens/quota denials/cumulative elapsed. Ghi sample n và không claim SLO/product reliability từ tiny sample. A0 không thay R8/R9 corpus/floors hay full G1 fixed-workload comparison.

## 6. Verification commands cho execution

Các command dưới là execution reference; trạng thái và summary lần chạy hiện tại ghi tại §9. Windows dùng `pnpm.cmd`; chạy từ repo root trừ khi ghi khác. Không ghép inline shell ENV/bash syntax vào PowerShell; opt-in flags chỉ set process-local trong authorized scope, không sửa `.env` file/credentials. Không in secret khi load existing config.

| ID | Command / prerequisites | Scope, expected result |
|---|---|---|
| C1 | `pnpm.cmd exec vitest run packages/types/test/ai-service.test.ts services/ai-service/test/learning-operator/ai-decision.provider.test.ts services/ai-service/test/providers/operator-provider-protocol.test.ts services/ai-service/test/providers/gemini-transport.test.ts --no-file-parallelism` | Mock/unit, exit 0; validation/transport semantics không live acceptance |
| C2 | `pnpm.cmd exec vitest run services/ai-service/test/ai/ai-capability.service.test.ts services/ai-service/test/ai/ai-policy.test.ts services/ai-service/test/learning-companion/companion-intent-grounding.test.ts services/ai-service/test/learning-companion/companion-provider.test.ts services/ai-service/test/learning-operator/operator-append.test.ts services/ai-service/test/learning-operator/operator-task.helpers.test.ts services/ai-service/test/owner/remote-owner.client.test.ts --no-file-parallelism` | AI unit regression, no DB/live env opts |
| C3 | `pnpm.cmd exec vitest run services/learning-service/test/agent-facade/agent-facade.controller.test.ts services/learning-service/test/agent-facade/agent-facade.e2e.test.ts services/learning-service/test/agent-owner/agent-owner.context.test.ts --no-file-parallelism` | Learning façade/owner mocks, no true cross-process claim |
| C4 | `pnpm.cmd --filter web-client exec vitest run --config vitest.config.ts src/components/roadmap/personal/operator/learning-companion-intent.test.ts src/components/roadmap/personal/operator/companion-clone-state.test.ts src/components/roadmap/personal/operator/learning-operator-state.test.ts src/lib/server/learning-companion-bff.test.ts src/lib/server/learning-operator-bff.test.ts --no-file-parallelism` | Correct Web alias/config; extend existing files for R10 if needed |
| C5 | `pnpm.cmd --filter @lms/types exec tsc --noEmit`; `pnpm.cmd --filter @lms/ai-service exec tsc --noEmit`; `pnpm.cmd --filter @lms/learning-service exec tsc --noEmit`; `pnpm.cmd --filter web-client exec tsc --noEmit` | Only affected packages initially; build outputs/Next generated types may need normal preparation during execution. Không suppress typing/route errors |
| C6 | `node scripts/with-development-database.mjs --service learning -- pnpm.cmd exec vitest run services/learning-service/test/agent-owner/agent-owner.database.test.ts --no-file-parallelism` | `RUN_DATABASE_TESTS=true`, owner development target verified, service config privately loaded. Mutates bounded test fixtures, mocked Catalog/account seams; skip không PASS |
| C7 | `node scripts/with-development-database.mjs --service ai -- pnpm.cmd exec vitest run services/ai-service/test/ai/ai-capability.database.test.ts services/ai-service/test/ai/gemini-quota.recovery.database.test.ts --no-file-parallelism` | `RUN_DATABASE_TESTS=true`, `RUN_REDIS_TESTS=true`, existing verified AI DB/Redis. Mutating fixture test, scripted/disabled transport, preserve unrelated checkpoint |
| C8 | `pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/roadmap/learning-companion.spec.ts --grep "UI recovery matrix" --workers=1 --retries=0` | Existing normal stack, `E2E_SKIP_SEED=true`, `E2E_DISABLE_ARTIFACTS=true`, `E2E_COMPANION_UI_MATRIX=true`; synthetic UI/no provider label |
| C9 | Same Playwright command/file, grep `G1 native append`, then separately `G1 bounded Gemini decisions`, `--workers=1 --retries=0` | `E2E_G1_OWNER=true` for native owner journey; `E2E_G1_LIVE=true` and approved exact workload for live, no broad matching all Gemini tests. Inspect current opt-in flags first; old assertions may need repair after repro |

Do not run full `learning-operator.spec.ts` live set: it contains several provider journeys and could exceed approved budget. Use MCP for B06/B08 and maintain focused regression in existing journey files; selector/fixture only change after source/capability baseline confirmed. Integration wrappers run target guard, not permission to migrate/reset. Persistent test additions must stay Web/service-owned; temporary fault scripts removed, no standalone browser runner.

**C6/C7 PowerShell opt-in — đã dùng trong development scope được authorize:**

```powershell
$a0PreviousDatabaseFlag = $env:RUN_DATABASE_TESTS
$a0PreviousRedisFlag = $env:RUN_REDIS_TESTS
try {
  $env:RUN_DATABASE_TESTS = 'true'
  $env:RUN_REDIS_TESTS = 'true'
  # Existing service config must already be loaded privately; never print it.
  node scripts/with-development-database.mjs --service learning -- pnpm.cmd exec vitest run services/learning-service/test/agent-owner/agent-owner.database.test.ts --no-file-parallelism
  if ($LASTEXITCODE -ne 0) { throw 'A0 Learning owner verification failed.' }
  node scripts/with-development-database.mjs --service ai -- pnpm.cmd exec vitest run services/ai-service/test/ai/ai-capability.database.test.ts services/ai-service/test/ai/gemini-quota.recovery.database.test.ts --no-file-parallelism
  if ($LASTEXITCODE -ne 0) { throw 'A0 AI persistence verification failed.' }
} finally {
  $env:RUN_DATABASE_TESTS = $a0PreviousDatabaseFlag
  $env:RUN_REDIS_TESTS = $a0PreviousRedisFlag
}
```

Trước khi dùng, recheck script/test paths và approved targets trong WP0. Sau command **đọc summary từng suite và assertion count**: expected owner DB suite và cả hai AI DB/Redis suites phải thực sự chạy, không skipped/zero tests. `CACHE_REDIS_URL` thiếu làm quota suite skip dù flags true: ghi BLOCKED/UNKNOWN thay PASS, không inject URL mới khi chưa authorize. Opt-in flags không tự load credential hoặc authorize mutations. C8/C9 flags cũng chỉ process-local, save/restore như trên; no broad live retry.

## 7. A0 versus G1 và deferred work

| Item | A0 disposition |
|---|---|
| Baseline, fresh CREATE diagnosis/repair, Owner fences/recovery và UI truth | A0 acceptance trọng tâm; fresh required evidence thiếu thì PARTIAL |
| Existing CHAT/READ/APPEND/CLONE | Regression protection, không mở rộng thay A1–A3. Preserve existing behavior/safety; report unrelated capability gap cho phase phù hợp |
| Historical CREATE root cause/task UNKNOWN | Preserve/read-only evidence, no replay; không blocker cho fresh CREATE/A0 acceptance, không claim historical recovery |
| G1-F14 old HOLD/current policy window | WP0 recheck only; dated ACTIVE/FRESH_DAY evidence không prove current health. No baseline/counter reset; unknown quota blocks live, unit progresses |
| Old-writer single operation/lease denial | A0 WP3 critical stale-execution check; full historical migration cohort/old-container rollback qualification remains G1 gate |
| Full final Docker image/network/drain/deployment + pre-separation fixed-workload baseline/resources comparison | G1 evidence owner, not silently closed by A0. Không recreate unavailable historical perf baseline hoặc change architecture để pass |
| Existing F-FORMAT/503 error issue | Reproduce and fix impacted accepted path only; no broad visual redesign/rendering rewrite |
| Dormant Learning AI/provider module cleanup | Separately scoped cleanup; don't remove native helpers/tests in A0 |
| Registry/common run projection/read-search comparison/new planner | A1–A4; record gap here without implementing |
| Expanded UPDATE/REMOVE/reorder | A5 permission/owner-contract decision; unsupported safe fallback in A0 |
| Wider statistical eval/human product study; framework/vector/MCP/memory | A6/A7 per authority; R8/R9/G1 floors preserved, human validation not technical participant blocker |

## 8. PO review decisions và execution blockers

Không có đề xuất đổi service ownership/ADR/framework/model trong A0. Bảng phân biệt quyết định PO đã chốt trong review này với execution permissions/live envelope còn chờ duyệt; không hỏi lại các quyết định đã chốt:

| Decision/gate | Đề xuất và hệ quả |
|---|---|
| Authorize A0 implementation | PO đã authorize WP0–WP5, existing-boundary fixes và tests trong yêu cầu ngày 2026-11-02; không A1–A7 |
| Development runtime/fixtures/fault injection | PO đã authorize bounded normal-development runtime, reusable identities, scoped owner fixtures và controlled process tests. Chỉ development; không reset nghiệp vụ/quota/reservation/receipt. R06/R07 đã inject và restore; R06 còn receipt continuity gap, R09 chưa process-verified. Theo yêu cầu mới nhất, dừng sửa/test thêm và bàn giao §9. |
| Provider context/data-export policy — ĐÃ CHỐT | Own-requested My Roadmap/Skill/Item/Note được bounded context cho learning assistance theo §1; không hỏi lại quyền chung này. Owner auth, minimization, consent/retention và Creator/private-premium rights vẫn phải kiểm; runtime limitation ghi riêng, không bypass guard |
| Free provider workload | PO đã authorize tối đa 12 real-Gemini-GENERATE dispatches theo §5 (8 CREATE/3 regressions/1 reserve); scripted tests tiêu 0. Đã dùng 2 settled GENERATE (1 CREATE Companion intent, 1 CHAT); không có GENERATE UNKNOWN. Không retry/migrate project/model/nới product quota |
| Current quota gate | Fresh read-only AI DB/Redis evidence sau CREATE cho thấy Companion pool `FRESH_DAY`, Operator pool durable `HOLD`; một Operator request dừng ở COUNT_TOKENS trước GENERATE. Không clear/reset/seed checkpoint hoặc chạy thêm live CREATE/READ/APPEND khi gate này giữ nguyên |
| Historical failed CREATE — ĐÃ CHỐT | Bảo toàn old task/journal/fences/reservations và UNKNOWN attribution, chỉ trace read-only, không replay/settle/reset hoặc mở recovery whitelist trong A0. Không chờ root cause/PO recovery decision của old task để nghiệm thu fresh independent CREATE. Global quota/authorization gates thực tế vẫn giữ nguyên |
| Current runtime availability/config | Web, Kong, AI, Learning và configured Auth/AI/Course/Learning/Payment/Media/Notification development targets đã được xác minh trên normal path; DB target checks read-only. Reusable development identities được sync bằng lệnh chuẩn `pnpm.cmd dev:seed:accounts`; không seed business data |
| Acceptance scope — ĐÃ LÀM RÕ | A0 = baseline + fresh CREATE diagnosis/repair + Owner recovery; CHAT/READ/APPEND/CLONE là regression protection. Không làm thay A1–A3; historical CREATE UNKNOWN không blocker. Fresh safety/recovery gate thiếu vẫn PARTIAL; G1 deployment/perf riêng |

Human study không prerequisite của technical implementation; **HUMAN VALIDATION PENDING** cho usefulness/effectiveness/WTP. Không yêu cầu PO đóng vai learner/operator. Historical UNKNOWN được giữ nguyên, không replay và không dùng làm blocker cho fresh scenario. Current Operator quota `HOLD` là live gate riêng: không reset/retry để vượt nó; B06 và các live regression còn lại chưa đạt.

## 9. Execution ledger — 2026-11-02

### 9.1 Kết luận và giới hạn bàn giao

**A0 PARTIAL — chưa TECHNICAL PASS; live CREATE bị chặn bởi Operator quota HOLD.** A1 chưa đủ technical dependency để bắt đầu. G1 vẫn PARTIAL, là acceptance riêng. Không commit, push, deploy, thay ownership hoặc mở A1–A7.

PO đã authorize implementation và controlled development verification ngày 2026-11-02. Sau review cuối, PO yêu cầu **dừng sửa thêm trong phiên, bàn giao báo cáo remediation**. Từ checkpoint này, Coding Agent chỉ được tiếp tục khi có yêu cầu tiếp theo; không diễn giải authorization trước đó thành tiếp tục tự sửa. Báo cáo này nằm tại ledger hiện hữu, không tạo report/roadmap song song.

Source tree đã dirty trước phiên. Các thay đổi dưới đây chưa commit và cùng tồn tại với work trước đó; không dùng toàn bộ `git diff HEAD` làm danh sách thay đổi của phiên, không reset/revert rộng. Architecture Standards và service ownership không đổi trong lượt closure này.

### 9.2 WP0–WP5 và thay đổi thực tế

| WP | Trạng thái | Bằng chứng hiện tại | Còn thiếu |
|---|---|---|---|
| WP0 | PASS — bounded baseline | Source/authorities/dirty tree và development targets được kiểm tra. Normal Web/Kong/Auth/Course/AI/Learning path được dùng; DB/Redis tests có development-target guard. | Không có immutable commit snapshot; mọi claim chỉ thuộc working-tree checkpoint này. |
| WP1 | PARTIAL — external admission gate | Fresh CREATE Companion intent đã settled; Operator dừng trước GENERATE tại COUNT_TOKENS. Quota source + read-only checkpoint cho thấy HOLD hợp lệ khi không có authoritative same-day baseline để recovery. | B06 chưa có Operator decision→preview→commit→receipt/readback. Không bypass HOLD hoặc tạo request thay thế. |
| WP2 | PARTIAL | Sửa auth-dependent first render bằng existing hydration gate; initial-render regression và MCP reload không còn hydration mismatch ở lượt kiểm lại. UI UNKNOWN recovery và receipt footer đã được sửa có regression. R07 cancel→assent không revive proposal. | Chưa đủ B01–B12; confirmed CLONE/readback-unavailable còn finding F03 bên dưới. Related-question/clarification/context quality chưa được full live qualification. |
| WP3 | PARTIAL | R06 đã inject đúng process window sau Owner commit/trước AI persistence; original-command readback recovery và replay không tăng effect. R07 thực sự stop/restore Learning, retry cancel cùng request, stale confirm bị từ chối. Sửa lifecycle không revoke APPLYING khi lease release/expiry; legacy recovery chỉ readback. | R06 mất AI receipt/proof continuity (F02); R09 còn Owner fencing gap (F01), chưa có process-level PASS. |
| WP4 | PARTIAL | MCP thao tác thật: native APPEND confirmation/recovery, CLONE preview/cancel/outage/assent, CHAT history/reload. C8 synthetic UI và C9 native APPEND regression chạy PASS riêng. | Không có fresh CREATE complete, full CLONE commit browser hoặc toàn bộ B/R matrix PASS. Synthetic UI không thay live provider/browser acceptance. |
| WP5 | PARTIAL — independent review completed, blocking findings remain | Independent Luna reviewer kiểm source/contracts, phân biệt local lease check với Owner fencing; tìm F01–F03. Một finding legacy readback retry đã sửa và regression PASS. Reviewer không tự rerun DB/browser/process evidence. | F01/F02/F03 chưa sửa sau yêu cầu dừng. Không có clean final independent-review verdict. |

**Source thay đổi trong lượt closure, để phiên sau review đúng phạm vi:**

- `learning-companion-panel.tsx` và new colocated `learning-companion-panel.continuity.test.tsx`: dùng hydration/auth loading gate để server và first client render không lệch do actor restoration. MCP kiểm lại history/reload không ghi nhận hydration error; đây không chứng minh mọi route đã sạch.
- `learning-operator-state.ts` / existing state test: `UNKNOWN_OUTCOME` mở readback recovery, không mở safe resume/new request; không hiển thị chắc chắn chưa lưu khi chưa xác minh.
- `companion-clone-state.ts` / existing clone-state test và panel caller: footer RECEIPT nói đã lưu/xác minh, UNKNOWN nói chưa xác minh. F03 về card/state vẫn tồn tại, không nhầm footer fix là giải quyết toàn bộ CLONE uncertainty.
- `remote-operator-write.boundary.ts` / existing `operator-append.test.ts`: recheck lease/current operation trước dispatch và khi persist ACK, conditional update theo lease/generation/slot; không ghi đè trạng thái bởi worker đã mất lease. **Local recheck không đóng TOCTOU với Owner**; F01 vẫn chặn R09.
- `operator-task.service.ts` / existing helpers test: automatic release/expiry chỉ revoke DRAFT/CONFIRMED; giữ APPLYING/UNKNOWN để reconcile. Expired/takeover write-uncertain task trở về PARTIAL. Legacy REVOKED + UNKNOWN chỉ được readback, không redispatch; readback tạm lỗi vẫn cho phép kiểm lại. **Chưa khôi phục receipt/proof sau lost ACK**, xem F02.

### 9.3 Báo cáo remediation cho phiên sau

Đây là backlog sửa tiếp A0, **không phải thay đổi architecture authority hoặc authorization để tự chạy**. Thứ tự đề nghị: F01 contract/fencing review → F02 receipt continuity → F03 truthful CLONE state; sau đó targeted regression/process/browser và independent re-review. F04 chạy độc lập khi admission cho phép. Không mở A1–A3 để tránh sửa acceptance A0.

| ID / mức độ | Finding, root cause và evidence | Phạm vi xử lý đề nghị | Acceptance bắt buộc |
|---|---|---|---|
| F01 — BLOCKER / R09 | AI lease được check trong transaction, nhưng Owner HTTP execute xảy ra sau transaction. `OwnerExecuteRequest` không có AI lease/writer generation; Learning kiểm Owner controlEpoch. Worker có thể mất lease giữa check và dispatch mà Owner chưa biết. Source: `remote-operator-write.boundary.ts`, `packages/types/src/ai-owner.ts`, Learning `agent-owner.service.ts`. Đây là source-proven gap; chưa có real R09 process test. | Review cơ chế fence tại Owner hiện có và linearization của takeover/execute. Nếu cần contract change, trình rõ options/impact trước sửa; không tự thêm business authority vào AI, không coi thêm local recheck là đủ. Giữ original task/command và grant semantics. | Reproduce stale worker qua controlled real process takeover, restore plan rõ; old worker không thực hiện mutation trái fence, không duplicate effect/false success. Owner receipt và cumulative budgets nhất quán. Unit mock không thay process oracle. |
| F02 — BLOCKER / R06 receipt continuity | Lost-ACK row có Owner receipt thật nhưng AI `receiptKey`/`proof` null. `RemoteOperatorWriteBoundary.verify` chỉ lưu readback; `OperatorTaskService.recover` chuyển COMMITTED/COMPLETED và planId. Existing ARCHIVE_CREATED_PLAN path cần original proof/receiptKey, nên recovery chưa bảo toàn contract downstream. Native effect/readback đúng không tương đương receipt continuity PASS. | Tái sử dụng existing `RemoteOwnerClient.receipt(taskId, commandId, trace)` và Owner receipt endpoint để lấy lại native ack/proof của **cùng command**. Validate schema, command/plan/revision/proof identity trước persist; unavailable/mismatch phải giữ unresolved truthfully. Không gọi `execute` lại, không SQL sửa proof, không giả lập receipt. Review runner/task recovery callers và archive preconditions. | RED→GREEN test lost ACK + restored receipt; mismatch/outage không COMPLETE sai; retry readback same operation; real original-command receipt/readback còn đúng, một SAVE duy nhất, downstream archive contract có proof. Re-review sau sửa. |
| F03 — IMPORTANT / B08,R10 | Panel khi Owner proposal CONFIRMED nhưng plan readback failed/mismatched chuyển flow BLOCKED. BLOCKED card nói canceled/expired/invalid và `hasActiveCompanionClone` không chặn flow mới. Có thể hướng người dùng tạo bản khác khi bản trước đã tồn tại. Footer mới an toàn nhưng không sửa card/state. Source: panel effect xử lý proposal CONFIRMED, clone-state active predicate. | Giữ CONFIRMED/unverified ở UNKNOWN/readback-only, không cho commit/replacement flow mới đến khi matching readback hoặc definitive no-effect state. Phân biệt CANCELLED/EXPIRED thật. Rà các caller tạo BLOCKED; không hardcode câu nói hay tự đổi source/title. | Regression CONFIRMED + unavailable/mismatch → UNKNOWN, no replacement/false unsaved; later exact readback → RECEIPT; CANCELLED/EXPIRED vẫn terminal. Browser controlled outage/reload xác minh đúng card/controls và original identity. |
| F04 — EXTERNAL GATE / B06 | Operator pool HOLD vì thiếu trustworthy same-day quota recovery baseline; request dừng COUNT_TOKENS/RESERVED, không GENERATE. Không có bằng chứng đây là model/CREATE argument lỗi. Historical INVALID_INPUT vẫn UNKNOWN, giữ nguyên. | Chờ natural quota-day boundary hoặc một authorized quota recovery/cutover có trustworthy counters theo policy. Không clear Redis/reservation, SQL checkpoint, đổi project/model, fake clock hoặc tạo replacement request để vượt gate. Revalidate request/cap/quota trước mọi dispatch sau này. | Một fresh independent CREATE hoàn chỉnh provider→Owner preview→exact confirm→commit→receipt/readback/replay. Unknown old task không replay, không blocker attribution; live dispatch cộng dồn ≤12. |

**Các regression đã xử lý trong review:** legacy readback trả UNKNOWN một lần trước đây làm mất eligibility của REVOKED recovery; predicate giờ giữ eligibility cho UNKNOWN outcome. Expiry/claim cũng giữ APPLYING ở PARTIAL thay vì EXPIRED/revoked. Focused RED→GREEN tests đã chạy; không cần phiên sau điều tra lại từ đầu nhưng vẫn phải review kết hợp F02.

### 9.4 Bằng chứng process/API/DB/browser cụ thể

**R06 — process evidence có thật, acceptance còn PARTIAL vì F02.**

- Native BLANK fixture plan `1251f563-6540-4d6e-939d-5f9e5eff9fc1`, task `cb831cd9-370c-814c-961e-8300d7e84230`, operation `b1aed812-39a4-8333-a102-0dafecf19821`, SAVE command `678c06ad-a419-8bac-ada1-74965ca06ccc`. Đây là APPEND recovery fixture, **không phải fresh goal CREATE acceptance**; 0 provider decisions/tools.
- Dùng Node inspector trên development AI process, breakpoint sau `owner.execute` trả ACK nhưng trước AI persist. Loaded boundary SHA256 tại fault: `271556c4ea720cc1600e76696f7825ab1284f0b55d892124c1a5bcb055e5c4b8`. Read-only DB tại pause: AI APPLY_QUEUED/APPLYING, leaseToken 3, receiptKey/proof null; Learning plan revision 2, native SAVE COMMITTED và có receipt/proof. Sau đó kill đúng AI process, restore bằng normal service dev command; không client-abort giả lập.
- Restart bộc lộ automatic terminal cleanup revoke APPLYING; `/recover` bị STALE_TASK. Sau targeted fixes, UI hiển thị chưa xác minh + kiểm tra lại kết quả, không khuyến khích request thay thế. Browser recovery request `0bcf19f5-5171-4a99-a866-647715113b61` →202, trace `b5bd89f8…`, task COMPLETED revision 5, OWNER_READBACK_VERIFIED, plan revision 2 / 4 placements.
- Replay exact recovery và original confirmation request `83939ed5-edcd-4b15-99c4-cd6848691033` đều202, native plan vẫn revision2 / 4 placements. Original Owner effect đã được đọc lại; AI proof continuity chưa khôi phục. Không đánh dấu R06 PASS hoặc archive-through-Agent PASS từ kết quả này.

**R07 — bounded process scenario VERIFIED.**

- Browser deterministic CLONE intent conversation `e88ae49d-ba6a-473f-bece-73513578405b`, turn `be0d80ac-b642-4c36-be3d-2b6e7fc32557`, Owner proposal `0a0261e7-d888-4fde-b7ff-fdad01c3b51d`, READY. Turn SCRIPTED/NOT_SENT, không GENERATE.
- Stop Learning development process tree trước UI cancel; original request ID chính proposal ID. HTTP502; UI giữ pending và thông báo chưa xác minh được hủy, không false cancellation. Restore Learning normal development process; Owner vẫn READY. Retry **cùng request** →200, Owner CANCELLED, planId null, trace `247c8595…`.
- Stale exact native confirm sau revoke →409, trace `b2054f34…`, không effect. Browser gửi assent “Đồng ý” tạo turn `603d9ce0-d2d3-4475-bc32-01ec17a5d5c0`, SCRIPTED CHAT hỏi rõ referent, không revive proposal.
- Một preview phụ `9fb5888a-3ed8-4ee1-ab1a-9bee5067f1bb` đã native-cancel cleanup, không plan. Không xóa proposal/history/receipts để tạo PASS.

**Runtime restore và fixtures:** AI và Learning đã được restore về normal dev service; inspector fault session đã đóng khi process cũ bị kill. Không tiếp tục fault injection sau yêu cầu dừng. R06 plan vẫn là task-owned development fixture tại checkpoint; phiên sau kiểm current state rồi native archive sau proof verification nếu cleanup cần, giữ receipts/history, không hard-delete hoặc SQL sửa dữ liệu. C9 native test tự archive fixture `9496e36b-aff4-4d39-ab46-c1b80856c250` theo cleanup hiện hữu. Không coi fixture kỹ thuật là human validation.

### 9.5 Verification đã chạy và giới hạn evidence

| Gate | Kết quả mới trong lượt closure | Phạm vi/giới hạn |
|---|---|---|
| C1–C4 focused regressions | Root Vitest: 14 files / 145 tests PASS; Web: 6 files / 41 tests PASS, exit0. Quota/admission focused run riêng: 2 files / 28 tests PASS. | Các tập có overlap; không cộng quota run thành coverage độc lập. Không dùng số tests chứng minh Agent hoàn thiện. Previous checkpoint 19 files/177 không còn là final count của phiên này. |
| C5 typechecks | AI và Web final `tsc --noEmit` exit0; types và Learning noEmit cũng exit0 trong lượt closure. | Không claim full-workspace build/lint. Panel có existing lint findings ngoài behavioral fix, chưa broad refactor. |
| C6 Learning Owner DB | 1 suite / 10 tests PASS, guarded development DB, không skip. | Native auth/consistency/integration evidence; không thay process tests. |
| C7 AI DB/Redis | 2 suites / 2 tests PASS, guarded targets, không skip. | Fixture isolation/restore của existing suite; không reset live Operator HOLD. |
| C8 synthetic UI | 1 PASS trong existing Playwright suite, không provider. | Synthetic transport; tách khỏi MCP real interaction. |
| C9 native APPEND | 1 PASS, real normal stack, no provider, exact confirm/replay/duplicate/cancel/readback. | C8+C9 combined run 2 passed (~1.2 phút); live Gemini subset chưa chạy vì HOLD, không đánh dấu toàn bộ live C9 PASS. |
| Playwright MCP | Real logged-in CHAT history/reload; native APPEND recovery; public CLONE preview/cancel/Owner outage/stale confirm/assent. | Không có full fresh CREATE hoặc CLONE commit acceptance ở lượt closure. |
| Independent review | Hoàn tất source review, F01/F02/F03 còn mở. | Reviewer không tự rerun process/browser/DB; không clean sign-off. |

Lệnh chính để Coding Agent tái chạy **sau khi được giao sửa**, không gọi provider: `pnpm.cmd exec vitest run <existing targeted files> --no-file-parallelism`; Web dùng `pnpm.cmd --filter web-client exec vitest run --config vitest.config.ts <targeted files> --no-file-parallelism`; `pnpm.cmd --filter @lms/ai-service exec tsc --noEmit` và `pnpm.cmd --filter web-client exec tsc --noEmit`. Targeted files là existing AI decision/provider/transport/capability/policy, Companion grounding/provider, Operator append/helpers, remote Owner client, Learning facade/context, và Web continuity/intent/clone-state/operator-state/BFF suites. C6/C7 dùng đúng guarded commands/explicit process-local flags trong §6; không tự bật mọi DB test hoặc đổi ENV file. C8/C9 existing `tests/e2e/roadmap/learning-companion.spec.ts` được lọc `UI recovery matrix|G1 native append`, workers1/retries0, live flag false; không tự chạy live suite khi HOLD.

### 9.6 Disposition đầy đủ B01–B12 / R01–R10

VERIFIED chỉ cho bounded scenario nêu ở đây; PARTIAL không đồng nghĩa toàn bộ row PASS. Historical PASS không được nâng thành current acceptance.

| ID | Status | Evidence / còn thiếu |
|---|---|---|
| B01 | PARTIAL | Existing real Gemini CHAT turn `085dfae2-7808-448f-8aa7-58f3252d9d60` trong conversation `613f284b-ebd7-4582-9363-bc7a08e9d4d6` được GET/UI reload đúng GENERAL; không fresh code-explanation quality run. |
| B02 | PARTIAL | History/reload + hydration regression/MCP đã kiểm; chưa fresh live follow-up sau reload. |
| B03 | PARTIAL | Public context picker/source path và deterministic CLONE source đúng Backend; chưa full contextual learning/absent-fact browser oracle. |
| B04 | PARTIAL | Own-requested bounded-context policy giữ nguyên; owner/context tests PASS. Chưa fresh live own-context READ, không suy ra runtime quality PASS. |
| B05 | PARTIAL | Source/intent tests bảo vệ referent/scope; chưa full MCP public↔own switching/ambiguous sequence. |
| B06 | PARTIAL / HOLD | Companion intent settled; Operator COUNT_TOKENS predispatch HOLD, không preview/effect/receipt. |
| B07 | VERIFIED — bounded native | C9 native APPEND + R06 actual Owner preview/confirm/effect/readback. Không phải live provider APPEND decision qualification. |
| B08 | PARTIAL | MCP preview/Owner cancellation thật và clone-state regressions; chưa complete confirm/readback browser. F03 còn mở. |
| B09 | VERIFIED — bounded cancel/assent | R07 Owner CANCELLED, fresh AI revision, stale confirm409, assent SCRIPTED CHAT không revive. |
| B10 | PARTIAL | Source regression pending→non-assent revoke đã có; chưa full topic-change/reload real browser sequence. |
| B11 | PARTIAL | Existing intent/unsupported tests; không cấp UPDATE/REMOVE. Chưa full browser negatives. |
| B12 | PARTIAL | Existing safe UI/manual link matrix; chưa full AI-outage + mobile/keyboard journey. |
| R01 | VERIFIED — bounded native replay | C9 exact replay/duplicate and R06 exact confirm/recover replay, unchanged revision/placements; scoped native evidence. |
| R02 | PARTIAL | Owner auth/DB/service negatives PASS; chưa full browser/API disabled/unverified/executor-only matrix. |
| R03 | VERIFIED — bounded revoked proposal | R07 post-revoke exact confirm409; existing stale-source/expiry tests. Không claim mọi stale combination đã live-run. |
| R04 | PARTIAL | Existing Owner integration/race coverage; chưa đủ ghi nhận fresh authenticated API cả hai deterministic orderings + race trong lượt closure. |
| R05 | PARTIAL | Existing handoff tests/history binding; chưa controlled PREPARED lost-browser-ACK MCP case. |
| R06 | PARTIAL | Real process kill tại exact postcommit/prepersist window + readback/replay; F02 receipt/proof continuity chưa đạt. |
| R07 | VERIFIED — process-level bounded | Real Owner stop/restore, same cancel request, no false cancel, stale confirm rejected sau revoke. |
| R08 | VERIFIED — scripted phase classification | Transport/admission regressions; real COUNT_TOKENS HOLD predispatch observed. Không fault real provider để tạo UNKNOWN. |
| R09 | FAIL — source invariant; process UNKNOWN | F01 stale-worker window còn tồn tại. Chưa real takeover stale-worker test, không lấy unit lease tests thay process evidence. |
| R10 | PARTIAL | Safe outage/recovery browser states đã kiểm; footer/hydration regressions PASS. F03 card false-state còn mở; diagnostic exposure incident dưới đây chưa được security-remediated. |

### 9.7 Quota, authorization, security và bàn giao

- **Live GENERATE: 2/12 settled, 0 thêm trong lượt closure; không GENERATE UNKNOWN tại lần kiểm DB ghi nhận.** Đếm cả failed/invalid/unknown dispatch nếu có về sau. COUNT_TOKENS ghi riêng; scripted/native/process tests không tiêu live allowance và không thay provider acceptance. 12 là test envelope được PO duyệt, không quota sản phẩm.
- Last detailed read-only quota evidence `2026-11-02T11:07:47Z`: Operator request `868a4d8e-8233-8073-b274-93cf80483986`, COUNT_TOKENS RESERVED / QUOTA_RECOVERY_OR_STORE_UNKNOWN, Pacific day2026-11-02, durable Operator HOLD generation1. Companion pool FRESH_DAY. Không có Operator GENERATE. Evidence này không đảm bảo checkpoint không đổi trong tương lai; phiên sau re-read bằng guard trước quyết định. Không clear, seed, reset quota/reservation/checkpoint hoặc retry UNKNOWN.
- G1 đã cho phép own-requested bounded My Roadmap/Skill/Item/Note learning context theo §1. Không mở dữ liệu người khác hoặc Creator private/premium chưa có quyền; không thay ADR, payment/entitlement/grading/mastery/certificate/publish authority.
- **Diagnostic incident:** một subagent đã để development credential/config values xuất hiện trong tool output khi audit ENV. Đã thông báo và ngừng cách đọc/log đó; không chép values vào tài liệu, không tự rotate hoặc claim exposure đã xử lý. Credential owner cần đánh giá phạm vi và quyết định rotation/revocation; không coi retention/redaction đã được chứng minh. Đây là security follow-up riêng, không lý do bypass integration.
- Temporary browser credential transfer file đã xóa. Temporary screenshots/console snapshots của lượt closure được cleanup; exact task/operation/command IDs, process phase, DB facts và verdict giữ trong ledger này. Không xóa historical evidence, receipts hoặc conversation history.
- **Resume gate:** nhận yêu cầu mới → review dirty diff và F01–F04 → giữ task/receipt identity → TDD tại boundary → targeted tests → real process/browser acceptance còn thiếu → independent re-review → cập nhật chính §9. Không bắt đầu A1, không hạ acceptance, không tự đóng G1. HUMAN VALIDATION PENDING cho usefulness/effectiveness/WTP, không chặn technical remediation.

**Historical planning provenance:** Hai nhánh Luna đã audit CREATE/admission và Owner/recovery/continuity trước implementation. Bốn PO refinement về own-context rights, A0/regression scope, live-vs-scripted accounting và historical UNKNOWN non-blocking vẫn giữ nguyên. Historical CREATE INVALID_INPUT chưa xác định root cause: UNKNOWN, không replay/SQL repair, không blocker cho fresh CREATE; quota gate thực tế là dependency khác. Wording “chưa authorize implementation” của planning checkpoint cũ đã được supersede bởi authorization ngày2026-11-02, sau đó bởi yêu cầu dừng sửa và bàn giao hiện tại.

### 9.8 Remediation baseline, authority và quyết định thiết kế

**Goal:** đóng F01–F04 bằng admission → durable checkpoint/job → fenced Owner effect → original receipt/proof reconciliation; đạt technical gates A0, không đóng G1/G2/G3 hoặc mở A1–A7. §9.8–§9.14 là plan duy nhất cho remediation; thực thi task-by-task bằng TDD và independent review khi được authorize. Không tự commit.

**Spec/authority:** PO request F01–F04; Master Product Plan §0/§11; Agent Architecture Standards; Agent Development Master Plan A0; System Architecture §3.5, §4.1–§4.2, §6.4–§6.5, §8/§11 G2–G3; ADR-001 G1 amendment, ADR-002/003/018. Amendment A0 chỉ cho phép thiết kế bounded reliability slice sớm, không đổi ownership hoặc mở toàn G3.

**Baseline mới = SOURCE REVIEW ONLY, không runtime PASS.** Đọc dirty working tree, không chỉ HEAD. Không DB/Redis query, provider, start/stop service, fault, seed/reset, business mutation hoặc mutating tests trong lượt planning. Git dùng `-c safe.directory=F:/khoaluan_final/nexedu` theo từng lệnh read-only, không đổi global config. §9.1–§9.7 giữ nguyên historical evidence, receipts và UNKNOWN.

| Finding | Root cause đã đối chiếu source | Dependency / blast radius |
|---|---|---|
| F01 | `RemoteOperatorWriteBoundary.execute` check AI lease trong transaction rồi HTTP ngoài transaction; `ownerExecuteRequestSchema` chỉ mang `controlEpoch`. `AgentOwnerService.execute`/`boundary.authorize` lock Owner fence/command nhưng không biết writer lease/generation. Post-ACK CAS chỉ bảo vệ AI projection | Strict types → Owner fence persistence/transaction → AI claim/renew/takeover/drain → remote client/boundary. CREATE/APPEND và existing ARCHIVE dùng boundary; native CLONE có proposal fence riêng phải bảo toàn |
| F02 | `verify` chỉ persist `readback`; `recover` coi COMPLETE/APPLIED_THEN_* là resolved/COMPLETED mà chưa restore `receiptKey`/`proof`. ARCHIVE_CREATED_PLAN lại cần source operation COMMITTED + proof. Owner `receipt` đã trả original native ack/proof locator và kiểm native receipt | Shared recovery result → boundary/task/runner/controller callers → downstream archive preconditions. Bao gồm legacy COMPLETED/null-proof, không chỉ PARTIAL; không replay historical task |
| F03 | Panel CONFIRMED + unavailable/mismatched plan readback ghi BLOCKED; card nói hủy/hết hạn và active predicate loại BLOCKED. Cancel/reload/confirm callers cũng có thể tạo false terminal | Clone helper + mọi panel caller + native proposal/receipt/readback response; chỉ logic/state/copy/enablement cần thiết, không redesign |
| F04 | Central request được tạo trước quota admission/COUNT_TOKENS; runner ghi pending request/tăng decisionCount trước `decide`. Thiếu availability gate trước khi nhận việc và phân loại safe stop/recovery khi capacity mất giữa tác vụ; không phải thiếu quota framework. `recover` chỉ resume narrow UNAVAILABLE/no-operation. HOLD là lack of trustworthy recovery baseline, không phải provider quota exhaustion | Reuse capability status, central quota admission/journal, existing task checkpoint/PARTIAL/recover và Owner reconciliation RP2; chỉnh status/error projection và caller gating. `scopeLimits` hiện chỉ áp global/project budget cho companion-text/operator-decision, Companion daily turn limits đang null: **không có learner usage quota cần xóa tại các seam này**. Generic `actorDaily...`/career không blanket đổi; không bảng/engine/scheduler mới cho F04 |

**Reuse thực tế:** AI Prisma có conversation/turn/task/operation/checkpoint, provider request/attempt/usage/runtime authority; **chưa có AI job outbox/Kafka runner**. Learning `src/lib/outbox.ts` + `OutboxEvent` có transaction/dedupe/scheduled retry/failed requeue; `packages/kafka-client/src/index.ts` có envelope/topics/retry/consumer primitives; Learning/Payment consumers có durable failure patterns. Helper domain-specific không được import kèm foreign Prisma; reuse conventions/shared Kafka rồi thêm AI-owned adapter/storage. Không copy raw-error logging của code cũ sang code mới.

G2 chuẩn hóa communication/security/deadline/retry/drain/reconcile; A0 cần minimum ở seam thay đổi, không đợi full-system G2. G3 tách logical job/delivery/provider attempt, atomic outbox, CAS consumer, backpressure/retry/DLQ. **Kéo bounded G3 recovery/resume slice vào A0**, G3 sau kế thừa cùng IDs/schema/topic/group và mở rộng, không tạo lại recovery engine. ADR-003 original scope nói cross-service events, trong khi System Architecture đã chốt AI background jobs: scoped clarification tại ADR-003 ghi rõ AI-owned job delivery/failed delivery theo target này, không âm thầm coi ví dụ cũ là đủ contract. Không dựng Redis Streams/queue framework/job service, generic DAG, full Agent transport migration hoặc Course self-consumed read-model (ADR-002).

Các hướng không đủ: local recheck không đóng F01; execute/inference replay sau lost ACK không sửa F02; footer-only không sửa F03; đợi ngày mới/tăng quota rồi chạy lại từ đầu không sửa F04.

### 9.9 Kiến trúc thống nhất và interfaces

#### 9.9.1 F01 — Owner quyết định quyền ghi

- Mở rộng existing `AgentOwnerTaskFence` bằng versioned writer permit: `writerGeneration`, `leaseToken`, `permitId`, `permitExpiresAt`. Giữ `controlEpoch` cho user cancellation/proposal. Worker slot không là fencing identity. Proposed shared interfaces trong `packages/types/src/ai-owner.ts`: `OwnerWriterPermit`, `OwnerWriterPermitRequest`, `OwnerExecuteV2Request`; V2 execute bắt buộc permit + exact command/hashes/epoch. Missing/legacy permit không được silently accepted cho mutation mới.
- Proposed `AgentOwnerService.activateWriter/renewWriter/revokeWriter`, scoped internal controller và RemoteOwnerClient methods: AI lease coordinator kiểm durable current claim trước gửi. Owner serialize activate/renew/revoke và execute qua **cùng fence row lock**, dùng DB time và bounded expiry không vượt effective AI lease expiry; worker không tự yêu cầu arbitrary TTL. Renewal phải đúng current permit/generation/token, không revive expired/revoked permit; delayed/out-of-order renew không hạ fencing version hoặc kéo dài old lease. Lưu idempotent permit-request identity: mất ACK lookup/retry cùng request, không mint permit thay thế mù.
- **Takeover barrier:** AI claim mới chưa được dispatch effect cho đến Owner acknowledge supersession/revocation old permit. Owner/ACK unavailable → pending takeover/reconcile, fail closed. AI lease acquired không đủ. Coordinator cấp permit chỉ sau current-claim CAS; Owner không nhận stale generation/token. Generation rollover có cùng handoff barrier. Drain/release không revoke hoặc xóa original APPLYING/UNKNOWN evidence.
- **Linearization:** lock + permit validity check trong `boundary.authorize`, cùng transaction effect/receipt/proof. Giữ actor/grant/source/consent/revision/ownership validation. Execute đã linearize trước revoke/takeover có thể commit hợp lệ; worker mới reconcile receipt đó. Revoke/takeover/expiry thắng trước authorize → old execute reject, zero effect. Không hứa instant revoke khi partition hoặc transaction xuyên AI/Learning; guarantee là Owner permit expiry + acknowledged barrier. Stale ACK không overwrite new AI revision.
- Receipt/readback chỉ đọc original committed command, không cần cấp writer mới; old execute endpoint không là recovery shortcut. Owner fence và native lock order phải thống nhất trong takeover/execute/cancel.

#### 9.9.2 F02 — original-command reconciler dùng chung

Proposed internal `OwnerRecoveryEvidence = { receipt: OwnerReceiptResult; readback: OwnerReadbackOutcome }` trong shared types; boundary `reconcile(actor, taskId, operationId): Promise<OwnerRecoveryEvidence>` gọi existing `RemoteOwnerClient.receipt(taskId, commandId, trace)` và `readback`, **không execute**. `OperatorTaskService.recover` callback/runner/controller và background consumer dùng một task-service transition thay readback-only path.

- Reload original operation/owner/task/command/proposal revision/hashes/grant epoch từ AI DB. Parse strict receipt/ack/readback; envelope/ack command ID, owner epoch, proof locator phải khớp, plan/committed revision khớp original binding và native readback. Owner kiểm payloadHash/owner/task/operation/native receipt; AI không tự suy proof từ hash/current plan. APPLIED_THEN_CHANGED không đòi currentRevision bằng committedRevision.
- Valid receipt COMMITTED → CAS lưu original `ack` vào `operation.proof`, `ack.proofLocator` vào `receiptKey`, planId/committed revision/readback; task transition cùng AI transaction, kiểm generation/task revision/current operation/recovery revision. Không COMPLETED chỉ từ readback. Receipt đã verified nhưng readback unavailable: giữ proof, task vẫn unresolved/readback-only, retry không xóa proof.
- PENDING/UNKNOWN/NOT_FOUND/unavailable/mismatch không chứng minh no effect; không success, replacement hoặc execute. INTEGRITY_FAILURE giữ quarantine/reason có kiểm soát. APPLIED_THEN_* + valid original receipt là historical committed effect với changed-state projection, không claim current document y nguyên. Same recovery request replay trả original control receipt; background dùng revision CAS, không giả user control request.
- **Pre-dispatch crash phải có exit an toàn:** thêm scoped Owner `resolveDispatch(taskId, commandId, expectedPermit): Promise<OwnerDispatchResolution>` theo strict shared schema: `COMMITTED` (original receipt), `NO_EFFECT_FENCED` (original command binding + superseding fence version), hoặc `UNRESOLVED`. Owner revoke/supersede old permit và lock cùng fence/command/native command boundary, serialize với transaction execute đang chạy; query original command/native receipt dưới khóa. Chỉ khi command còn CONFIRMED, không receipt/effect, old permit chắc chắn không thể authorize tiếp và source/grant/account còn hợp lệ mới trả NO_EFFECT_FENCED. Native transaction đang chạy phải finish/rollback trước probe; timeout, absence đơn lẻ, integrity gap hoặc UNKNOWN không được trả no-effect. Khi đó scheduler mới được cấp permit mới và **tiếp tục chính command ban đầu chưa từng có effect**, không replay committed effect. Expired/revoked grant giữ same task cho revalidation/manual resolution, không auto execute. Nhánh này chỉ opt-in new remediation tasks; không mở replay historical UNKNOWN. Provider SENT/UNKNOWN không dùng Owner no-effect proof để retry inference.
- Lookup hoạt động khi feature off/payload expired, giữ minimal receipt locators theo retention, không giữ raw chat vì recovery. Actor inactive/không quyền vẫn fail closed. Legacy COMPLETED/null-proof cần read-only inventory và opt-in bounded reconcile khi được authorize; **không tự scan/enroll/replay historical operations**. R06 fixture chỉ lấy proof từ original command sau authorization; historical CREATE UNKNOWN không auto resume.

#### 9.9.3 Durable delivery — bounded F02/G3-derived slice

- Existing task/operation journal là **logical job authority**. AI-owned `AiAgentJobOutbox` lưu unique `dedupeKey`, strict `RECONCILE_OWNER` job gốc, trạng thái, retry count/next attempt, publish claim/expiry, safe error code, trace và causation. Không thêm capacity fields vào task/turn, generic Job/DAG/result store hoặc foreign Prisma/FK.
- Topic `ai.agent.jobs.v1`, group `ai-agent-recovery-v1`, partition theo taskId. Kafka chỉ mang lại đúng job đã commit trong outbox; consumer đọc lại và ràng buộc payload với bản canonical trong DB và operation command/proposal/hash/grant epoch trước mọi Owner call. Event không cấp quyền. Không prompt/goal/proof/credentials trong envelope.
- Trước Owner HTTP execute, AI transaction ghi APPLYING intent và durable `RECONCILE_OWNER` obligation. Crash/ACK mất thì delivery lặp lại cùng identity; receipt/reconcile chỉ khôi phục receipt/proof/readback gốc, không phát sinh SAVE thứ hai. `NO_EFFECT_FENCED` chỉ để lại cùng command cho recovery explicit theo RP1; consumer không tự dispatch mutation.
- Publisher dùng claim/expiry existing Outbox pattern; publish-before-mark cho phép duplicate. Consumer lỗi Owner/database ghi bounded retry/reason vào AI outbox trước khi ACK Kafka. Retry publish cũng bounded; exhaustion giữ obligation FAILED cho explicit same-identity user recheck. Chỉ khi DB không thể ghi retry mới dùng Kafka retry/DLQ fallback. Không log payload/error thô hoặc dùng Learning DLQ làm AI job authority.
- F04 không dùng lane này: không `RESUME_CAPACITY`, capacity signal/due scan, resume consumer, auto-retry hoặc auto-resume. G3 về sau kế thừa đúng Owner reconciliation contract và bổ sung reliability ngoài scope A0; A0 không migrate transport tổng thể.

#### 9.9.4 F03 — truthful CLONE state

CONFIRMED + missing planId/unavailable/mismatched readback/receipt unavailable → PENDING UNKNOWN, readback-only. Giữ original proposal/command/source/title/fingerprint và active replacement guard ở mọi confirm/cancel/topic/reload entry. Không clone confirm/execute lại, không tìm plan theo title. Cancel sau CONFIRMED không ghi BLOCKED/cancelled; lookup original receipt.

**Durable binding:** current PersonalRoadmapProposal chưa lưu original commandId. Thêm nullable `confirmedCommandId` + immutable receipt binding trong Learning proposal; native confirm lưu proposal→command cùng transaction effect/receipt/CONFIRMED/planId. Owner-owned lookup theo proposalId + owner (và originatingTurnId khi có), lấy command/receipt từ durable binding, không tin browser hints. Strict response thêm original command ack cho authorized caller. Replay same proposal/command trả receipt cũ; khác command/payload reject. Legacy CONFIRMED thiếu binding chỉ dùng existing immutable command receipt nếu Owner chứng minh exact link từ stored payload/proposal ID; không đoán title/plan similarity hoặc tự backfill. Thiếu proof thì UNKNOWN/manual integrity resolution. RP0/RP3 bao gồm additive migration và missing-local-hints regression này.

RECEIPT cần original native receipt + matching readback; nếu current proposal response thiếu original command ack thì mở rộng additive qua PersonalRoadmap native receipt lookup, không fake receipt từ UI plan fields. Chỉ Owner CANCELLED/EXPIRED thật với no committed effect mới terminal; HTTP/schema/read failure không terminal. Reload tiếp tục original locator, account switch clear actor-scoped hints. Chỉ state/copy/enablement của controls hiện có, không redesign layout/style.

#### 9.9.5 F04 — capacity admission và checkpoint-safe continuation

**Quyết định PO:** NexEdu chủ động bổ sung quota/capacity để phục vụ nhu cầu hệ thống. Khi chưa thể bổ sung, tạm block các entry cần AI và thông báo “AI tạm thời không khả dụng. Bạn vui lòng quay lại sau.” Không giới hạn lượt chat/câu hỏi/số lần dùng Agent theo Learner. Giữ existing per-task loop/tool/no-progress bounds, request-size/timeout và concurrency/resource protection; không diễn giải chúng thành quota hội thoại.

**Phạm vi tối thiểu:** tận dụng `AiCapabilityService.getCapabilityProfile/getRuntimeCapabilities`, existing quota admission/attempt journal và `OperatorTaskService.recover`. Mở rộng phép kiểm tra availability/read projection tại các seam này nếu cần; không tạo admission subsystem/API family riêng. `isAvailable` hiện chỉ kiểm quota store, không chứng minh pool còn quota hay HOLD đã resolved: gate cần đọc trạng thái/cooldown/counters/checkpoint đáng tin đã có, không gọi provider để dò và không reset state. Giữ existing atomic quota reservation ngay trước từng provider dispatch; không thêm reservation trước task hoặc transfer giữa hai hệ thống.

**RP2/G3 boundary:** A0 chỉ triển khai bounded F02 `RECONCILE_OWNER` outbox/Kafka delivery, original receipt reconciliation, durable retry/failure và same-identity recheck trong §9.9.3. F04 không đăng ký capacity job/due row, scheduler, auto-resume hoặc migration. G3 mở rộng ở giai đoạn sau; A0 không triển khai G2/G3 tổng thể hoặc đổi service ownership.

| Tình huống | Contract/action |
|---|---|
| Known exhausted/cooldown trước accepted turn/task | Reject bằng existing `QUOTA_EXCEEDED`/429; safe message ở trên, retry hint chỉ khi biết chắc. Không tạo task/failed turn/Owner fence/PREPARED binding chỉ để ghi nhận denial. Existing conversation/history/results vẫn đọc được |
| Store lỗi hoặc HOLD/recovery chưa đáng tin trước admission | Existing `UNAVAILABLE`/503, cùng safe message; diagnostics phân biệt STORE_UNAVAILABLE/RECOVERY_UNTRUSTED. Không gán learner hết lượt hoặc coi là provider quota exhaustion. Không nhận thêm AI work khi chưa xác định availability |
| Capacity mất sau khi đã accepted hoặc giữa hai bước | Operator dừng tại checkpoint hiện có, `PARTIAL` + outcome `QUOTA_EXCEEDED` hoặc `UNAVAILABLE`; giữ results/task/operation/request IDs, pending request và reason, release lease/active slot. “Tác vụ đang tạm dừng. Bạn có thể quay lại kiểm tra sau.” Không COMPLETED giả, không RUNNING treo, không job tự resume |
| Quota reserve ACK/store recovery uncertain, provider được chứng minh NOT_SENT | Giữ reservation/journal uncertainty và safe stop; không đổi thành provider UNKNOWN chỉ vì Redis lỗi. Chưa được tiếp tục cho đến central quota recovery có trustworthy evidence; không refund/re-reserve theo suy đoán |
| GENERATE DISPATCHING/SENT chưa rõ kết quả | Giữ UNKNOWN dispatch và reservation/attempt identity. Chỉ lookup/reconcile kết quả; **không refund hoặc retry**. Capacity hồi phục không làm request này safe |
| Owner effect UNKNOWN/COMMITTED | RP2 original-command receipt/readback reconcile độc lập AI availability, không inference/execute lại; không block receipt/history/manual APIs vì AI hết quota |

- **Gate coverage/race:** sau actor/auth/idempotency lookup, trước tạo new turn/task hoặc Owner admission ở `createTurn`, `prepareRoadmapAction`/Learning `roadmapAction` và direct Operator create. Exact replay của accepted request trả original locator, không bị gate mới biến thành request khác. Check không giữ DB transaction qua remote call và **không bảo đảm reserve capacity cho cả tác vụ**. Nhiều requests có thể pass check cùng lúc; existing central atomic dispatch admission vẫn bảo vệ pool. Nếu quota hết sau check/acceptance thì safe-stop same task theo bảng, không xóa fence, không tạo replacement. Không cần permit để đóng race này.
- **User-requested continuation, không automatic:** người dùng quay lại GET chỉ thấy trạng thái/kết quả cũ; GET/reload/capability refresh không inference/write/requeue. Khi bấm recovery hiện có, reload same task + checkpoint + central request/attempt journal. Account/policy/consent/source/revision/expiry, task caps và availability phải còn hợp lệ; mutation dùng F01 permit/grant hiện có. Không mặc định retry chỉ vì đã hết cooldown.
- Request đã SETTLED/result persisted → consume kết quả cũ; Owner effect → RP2 receipt; request pending/UNKNOWN hoặc journal không đủ → lookup-only/giữ unresolved. Chỉ resume pending step nếu journal chứng minh chưa dispatch và quota reservation đã reconcile, hoặc existing contract chứng minh retry an toàn. Existing central replay của FAILED/NOT_SENT có thể chỉ trả failed view: sửa narrow same-request recovery branch nếu cần, không mint request/task để né lỗi. External attempt mới chỉ sau safe evidence, có attempt lineage mới; completed result/effect không chạy lại. Nếu checkpoint không xác định chắc bước tiếp theo thì giữ stopped, không đoán cursor hoặc xây step engine mới.
- Reuse checkpoint fields (`pendingAiRequestId`, observations/current proposal, existing tool/operation journal) và revision/lease CAS. Chỉ thêm minimal typed stop-reason/checkpoint marker trong JSON hiện có nếu thiếu; **không** bảng Capacity Permit, WAITING_CAPACITY enum, dedicated cursor store, scheduler, capacity event/job hoặc auto retry. Existing `recover` cần narrow support cho new capacity-stopped tasks đủ evidence; không mở whitelist/replay historical UNKNOWN. RP2 cung cấp cùng receipt reconciliation, G3 không nhận thêm requirement từ F04.
- Companion không có multi-step Owner execution trong turn: availability denial trước create không tạo failed turn. Nếu race sau accepted turn, giữ original turn/result/provenance, dùng existing FAILED cho known incomplete generation hoặc UNKNOWN cho uncertain dispatch với safe unavailable copy; FAILED ở đây không khẳng định business operation chưa commit. Action đã bind đi recovery theo original Operator/proposal. Không bổ sung turn-resume endpoint/state machine hoặc tự gửi lại câu hỏi; only safe existing recovery mới được tiếp tục operation cũ.
- Release slot khi stopped; thời gian người dùng vắng mặt không tiêu active budget, nhưng cumulative counters/cost không reset và deny/poll không tính thành completed decision/tool. Giữ 24h task authorization/7-day payload retention hiện có; expiry/purge không tự gia hạn/rehydrate từ dữ liệu đã xóa hoặc mở reauthorization framework mới. Nếu quá hạn/thiếu dữ liệu thì báo không thể tiếp tục an toàn, giữ identity/minimal evidence/receipt lookup; không dựng lại hay tạo replacement cho effect chưa verified.
- Bổ sung capacity là trách nhiệm vận hành của platform: dùng existing usage/denial diagnostics để nhận biết thiếu capacity và ghi follow-up tại ledger; provision theo authorization hiện hành. Không biến F04 thành dự án demand forecasting/headroom scheduler/auto-provisioning hoặc gate benchmark G2/G3 mới. Purchase/provider/config change cần authorization riêng; hiện tại chưa làm. Khi chưa đủ capacity, tiếp tục block new AI work; manual learning/receipt recovery vẫn dùng được.
- Giữ existing global/project/RPM/TPM/RPD và reservation recovery, UNKNOWN debit, pricing/policy lineage. Không reset HOLD/counters/refund/rotate project/key/model/account để tạo PASS. Career/Creator ngoài scope không tự đổi. 12 GENERATE là historical technical test envelope riêng, không quota sản phẩm.

### 9.10 Work packages theo dependency và ownership

**RP0 → RP1 → RP2; RP0 → RP3; RP0 → RP4 availability/safe stop; RP2 → RP4 Owner recovery integration; RP2 + RP3 + RP4 → RP5 → RP6.** RP4 không phụ thuộc CLONE UI RP3, không cần capacity job/transport hoặc đợi toàn G3. Reuse RP2 original receipt/recovery cho operation cũ, không thêm F04 scheduler; availability gate và safe stop triển khai độc lập trước. Checklist bên dưới tiếp tục mô tả evidence-level gates; source implementation đã hoàn tất một phần được ghi tại §9.14 và không làm các process/browser/provider gate tự động PASS. Không tự commit.

#### RP0 — contracts, schemas và cutover baseline

**Files:** `packages/types/src/{ai-owner,ai-service,learning-operator,learning-companion,personal-roadmap}.ts`, corresponding existing `packages/types/test/*`; AI/Learning `prisma/schema.prisma` và additive migrations cho F01–F03 trong từng owner's `prisma/migrations/`; AI `src/config.ts`. Giữ proposal confirmed-command binding; bỏ capacity-permit table khỏi plan. F04 chỉ reuse reason/status/checkpoint hiện có, không migration riêng, không drop/rename business identifiers hoặc backfill replay.

**Interfaces output:** V2 Owner writer permit/execute, OwnerRecoveryEvidence, job envelope/indexed recovery fields cho RP1/RP2 giữ nguyên. F04 reuse capability status, QUOTA_EXCEEDED/UNAVAILABLE/UNKNOWN_OUTCOME, existing PARTIAL/recover/checkpoint; chỉ bổ sung typed stop-reason mapping nếu cần, không admission/wait framework. Proposed methods dùng actor/context existing type, strict request/result; không `unknown` sau boundary parse.

- [ ] RED shared-contract cases: old stored task/receipt đọc được; V2 write thiếu Owner permit reject; receipt mismatch reject; quota exhaustion/store failure khác UNKNOWN dispatch; unsupported RP2 job version reject.
- [ ] Chốt strict schemas/readers/exports và expiry của RP1–RP3 theo §9.9; F04 giữ existing expiry, không thêm reauthorization framework. New nullable fields không tự cấp Owner permit. Migration SQL review không chạy trong planning.
- [ ] Inventory bằng `rg` mọi caller `execute/verify/recover/createTurn/create/bind/claim/cleanup`, capability status maps, Zod enums, exports/config/fixtures. Dormant Learning Agent runtime không phải active AI path; không sửa nhầm để lấy test PASS.
- [ ] GREEN contracts + owner schema validation, compatibility/readers và deploy/drain plan trước enable. Gate: RP1–RP4 có chung typed contracts, không state machine/API envelope song song.

#### RP1 — F01 Owner-enforced writer permit

**Modify:** Learning `src/agent-owner/{agent-owner.service,agent-owner.controller}.ts`; AI `src/owner/remote-owner.client.ts`, `src/learning-operator/{operator-task.service,operator-runner.service,remote-operator-write.boundary}.ts`, module DI nếu cần. **Tests reuse:** Learning `test/agent-owner/agent-owner.database.test.ts`; AI `test/owner/remote-owner.client.test.ts`, `test/learning-operator/{operator-append,operator-task.helpers}.test.ts`.

**Consumes RP0; produces** `activateWriter/renewWriter/revokeWriter` acknowledged permit + `OwnerExecuteV2Request`; task claim/renew/drain dùng Owner barrier, không HTTP trong AI DB transaction.

Owner cũng produce `resolveDispatch(...): Promise<OwnerDispatchResolution>` COMMITTED/NO_EFFECT_FENCED/UNRESOLVED theo §9.9.2; RemoteOwnerClient/controller cùng schema, không generic unfenced retry.

- [ ] RED delayed old execute/renew sau supersession/expiry, old generation và missing permit; valid exact command vẫn commit một lần.
- [ ] Implement coordinator → scoped Owner permit → `boundary.authorize` check trong native transaction; idempotent permit ACK lookup và takeover blocked khi Owner unavailable.
- [ ] GREEN both orderings execute-before-revoke/revoke-before-execute, source/grant/account expiry, stale post-ACK CAS. Gate: DB transaction chặn stale effect, không chỉ local lease tests.

#### RP2 — F02 original receipt + durable recovery delivery

**Modify:** AI `src/learning-operator/{remote-operator-write.boundary,operator-task.service,operator-runner.service,operator.controller,operator.module}.ts`, `src/owner/remote-owner.client.ts`, `src/app.module.ts`, Prisma RP0; `packages/kafka-client/src/index.ts` và maintained contracts/tests; AI `package.json` khai báo explicit existing workspace Kafka dependency nếu chưa có. Learning receipt/readback chỉ đổi khi strict contract cần.

**Create có owner:** `services/ai-service/src/jobs/{agent-job.module,agent-job-outbox.service,agent-job-consumer.service}.ts`: wiring, durable scheduling/publishing, consumer lifecycle. Existing task service giữ transition; không generic Job/inbox/DAG/result store mới. **Tests:** extend existing Owner/Operator/client suites; chỉ thêm `services/ai-service/test/jobs/agent-job-recovery.test.ts` cho delivery mechanics chưa có coverage.

**Consumes RP1/RP0; produces** boundary `reconcile(actor: TaskActor, taskId: string, operationId: string): Promise<OwnerRecoveryEvidence>`; typed task-service transition dùng chung manual/background, atomic recovery obligation/outbox, CAS delivery và failed-delivery requeue.

- [ ] RED lost ACK phục hồi exact proof/receipt; COMPLETED/null-proof fixture; precommit NOT_FOUND không execute, chỉ NO_EFFECT_FENCED mới tiếp tục same command; duplicate/out-of-order/retry-handoff crash không mất work.
- [ ] Implement reconcile + atomic proof/readback/task projection; update **mọi** verify/recover callback và runner caller. Persist obligation trước HTTP execute; add outbox publisher/consumer, bounded retry/failure và same-identity recheck theo §9.9.3.
- [ ] GREEN original proof downstream ARCHIVE_CREATED_PLAN admission, APPLIED_THEN_* và unavailable/mismatch outcomes; no second SAVE/effect. Không auto-enroll historical rows. Gate: manual và background cùng logic, feature off vẫn đọc receipt.

#### RP3 — F03 CLONE state classification

**Modify:** Web `src/components/roadmap/personal/operator/{companion-clone-state,learning-companion-panel}.ts[x]`; existing clone-state/continuity tests. Original receipt lookup/binding: Web `src/app/actions/roadmap.ts`/personal-roadmap adapter, Learning `src/roadmap/{personal-roadmap.controller,personal-roadmap.service}.ts`, RP0 schema/migration/shared personal-roadmap types và existing roadmap tests, additive response.

**Produces:** CONFIRMED/unverified → UNKNOWN/readback-only active; original receipt → RECEIPT; real cancelled/expired terminal.

- [ ] RED unavailable/mismatch/missing plan/receipt, cancel-after-confirm/reload/topic switch vẫn active/no replacement; later exact evidence trả receipt gốc.
- [ ] Fix mọi BLOCKED producer/classifier/guard caller, không chỉ footer; reuse original native proposal/receipt binding.
- [ ] GREEN real CANCELLED/EXPIRED, actor switch, exact source/title và stale replay. Gate: không false terminal/unsaved, không layout redesign.

#### RP4 — F04 capacity admission và continuation

**Modify tại seam cần thiết:** AI `src/ai/ai-capability.service.ts` (existing capability/availability, journal/recovery); `gemini-quota.store.ts` chỉ nếu cần read trusted pool status, không đổi reservation engine; `ai-policy.ts` chỉ khi mapping thiếu. Companion `{companion.service,ai-companion.provider}.ts`, Operator `{ai-decision.provider,operator-task.service,operator-runner.service,operator-task-view}.ts`; Learning façade `src/agent-facade/agent-facade.controller.ts`; existing Web operator-state/panels/BFF safe maps. Shared types chỉ mở rộng reason mapping nếu cần, không status/table/API family mới. **Tests reuse:** AI `test/ai/{ai-capability.service,ai-policy,gemini-quota.store,gemini-quota.recovery.database}.test.ts`, existing decision-provider/helpers/Companion/facade/Web state/BFF suites. Không file/module/migration mới mặc định.

**Consumes RP0 existing contracts; RP2 cho original Owner receipt/recovery. Produces:** availability gate tại existing entry/capability methods, safe PARTIAL stop, narrow `OperatorTaskService.recover` → same task/request/checkpoint khi có proof an toàn. Không `admitCapacity/resumeCapability` subsystem, capacity permits/transfer, scheduler/auto-resume hoặc G3 extension. F01 Owner writer permits vẫn bắt buộc cho mutation, không nhầm với capacity permit đã loại.

- [ ] RED known exhaustion/cooldown, HOLD/store fail tại all new-work entry points: unavailable trước task/failed turn/fence/PREPARED binding; exact accepted replay vẫn trả original identity. Pin race sau gate: existing dispatch admission từ chối an toàn, không over-dispatch hoặc orphan task RUNNING.
- [ ] RED capacity stop sau persisted result/tool; reload/restart không tự chạy. Explicit recovery cùng task chỉ tiếp tục bước chưa hoàn tất khi NOT_SENT/reservation/source/grant/caps đủ proof; SETTLED consume result, Owner effect RP2 receipt. Store uncertainty/UNKNOWN/expired/purged giữ stopped; không refund/retry/bypass theo phỏng đoán.
- [ ] Implement availability read/gate + failure classification + PARTIAL/checkpoint preservation tại existing methods; reuse revision/lease CAS/counters và RP2 transition. Giữ existing request IDs, safe central same-request recovery nếu cần; không cursor engine hoặc tự gia hạn authorization. Companion safe incomplete/UNKNOWN theo §9.9.5.
- [ ] GREEN narrow suites + T5–T7 và existing CHAT/READ/APPEND/CLONE/CREATE regressions. Gate: no learner usage quota; provision capacity hoặc truthful temporary block; no false success/hanging task/duplicate effect; user-requested recovery only, no F04 job/scheduler/migration. Receipt/history/manual paths còn hoạt động khi AI blocked.

#### RP5 — real-process/API/browser qualification

**Reuse:** guarded AI DB/Redis tests, `gemini-quota.recovery.database.test.ts`, Learning Owner DB suite; maintained `tests/e2e/roadmap/{learning-companion,learning-operator}.spec.ts`, Playwright MCP. Maintain active AI recovery scenario in owned AI tests/E2E; no temporary runner/stack or legacy-only Learning test as active-process proof.

- [ ] Run §9.11 staged narrow suites then actual process windows on normal Compose/Kong/Neon. Capture loaded source/hash, fault barrier, original IDs, Owner DB effect counts, actual restart/takeover and restore state.
- [ ] Native/synthetic first, no provider. Fresh provider CREATE only with separate authorization, trustworthy capacity and cumulative GENERATE count ≤12 (2 settled at prior checkpoint; recount before dispatch). No historical replay, reset, fake clock or quota bypass.
- [ ] Browser verifies same identity receipt recovery, CLONE controls và F04 temporary block/safe stop/reload/**explicit** recovery; reload không tự resume. Validate changed errors/logs. Clean only new temporary artifacts/bounded fixture lifecycle, retain receipts/evidence. Gate: R06/R09/B06/B08/R10 evidence at required level.

#### RP6 — independent review và ledger acceptance

- [ ] Reviewer checks connected source, contracts/migrations/retention/fencing/certainty/rollback and each RP acceptance, no unresolved blocker/high regression.
- [ ] Compare **all remaining** B01–B12/R01–R10 gaps §9.6 and run missing relevant gates; not merely repeat previous test totals.
- [ ] Record command/exit/source version or hash, sample scope/IDs/effect counts/cleanup and actual technical disposition **tại §9**. Update existing authority checkpoints only. No duplicate report/backlog, no auto commit. Gate: §9.13 đủ evidence trước A0 Technical PASS.

### 9.11 Test matrix và verification commands khi được authorize

**Review focus gắn test:** delayed Owner permit renewal after takeover (RP1); receipt committed rồi resource đổi/archive (RP2); cancel/reload/topic trong CONFIRMED readback failure (RP3); Redis reserve ACK lost nhưng provider NOT_SENT (RP4); capacity race sau gate và explicit recovery đọc persisted result thay chạy lại (RP4/RP5).

| Test/gate | Expected oracle; thiếu thì không PASS |
|---|---|
| T1 — R09 stale worker | Real worker A pause sau local check/trước Owner authorize; lease expiry + B takeover acknowledged ở Owner, resume A → Owner rejects, zero stale plan/revision/receipt. Reverse ordering A authorized first → commit hợp lệ, B lookup same receipt, one effect. Delayed old renew/old generation/missing V2 permit bị chặn. Process timeline + Owner DB oracle, không chỉ AI logs |
| T2 — R06 lost ACK | Bounded new CREATE/APPEND fixture: kill AI sau Owner commit trước AI persist; restart thật → same command/plan/proof/epoch/revision, one effect. Kill lần nữa sau receipt fetch/trước persist và sau persist/trước Kafka ACK → same result. Verify restored ARCHIVE proof admission; actual archive chỉ fixture với exact authorized confirmation |
| T3 — uncertain/no-effect | Crash trước execute, Owner rollback, receipt NOT_FOUND/PENDING/malformed/wrong owner/command/proof/readback mismatch không tự COMPLETE/refund/execute. Valid APPLIED_THEN_* giữ original receipt; unavailable giữ proof đã lấy. Legacy REVOKED UNKNOWN readback-only; opt-in COMPLETED/null-proof fixture repair, old historical CREATE untouched |
| T3a — definitive no effect | Actual kill sau APPLYING/outbox commit **trước HTTP send**; Owner supersede/probe serialize với delayed old execute. NO_EFFECT_FENCED → same original command với valid grant/permit mới thực hiện lần đầu đúng một effect. Concurrent old execute thắng → COMMITTED original receipt, không second execution. Probe timeout/expired grant/UNKNOWN → unresolved, không auto resume mutation |
| T4 — Kafka/process | Broker down sau task+outbox commit, publish ACK lost, publisher restart, duplicate/reorder, consumer kill/rebalance trước/sau CAS, retry persistence fail, poison/DLQ/requeue permission/drain → no lost work/second dispatch/effect. Bounded backlog, không fallback; normal Payment/Learning consumers/outboxes unchanged |
| T5 — availability gate/race | Known exhausted RPM/TPM/RPD/global/cooldown → existing safe429; store down/HOLD → safe503, same simple unavailable message. Known denial trước entry tạo zero task/failed turn/fence/PREPARED binding/GENERATE. Concurrent requests pass gate rồi capacity mất: existing atomic dispatch admission không vượt pool, same accepted task safe PARTIAL stop. Exact replay/history/manual/receipt còn hoạt động; no hidden learner day/turn quota |
| T6 — stop/revisit/recover | Accepted Operator task có settled result/tool rồi hết capacity → PARTIAL, checkpoint/IDs/results/cumulative counters giữ, release slot. Restart actual AI process, restore trusted capacity không reset counters; GET/reload không dispatch/requeue. Explicit recover new bounded task có safe NOT_SENT evidence → exact unfinished step once; persisted result consume, committed effect RP2 lookup. Unknown/insufficient checkpoint/expired/purged không resume, không task thay thế. Companion known incomplete vs uncertain turn hiển thị an toàn; no new auto-resume job/scheduler |
| T7 — existing quota/journal safety | Existing reserve ACK lost, HOLD baseline, store outage và actual quota exhaustion phải khác diagnostic classification. COUNT_TOKENS không suy thành GENERATE; GENERATE SENT/UNKNOWN giữ debit/no retry, late result qua existing lookup. Capacity/day hồi phục không tự settle/refund UNKNOWN hoặc chạy task; user recovery vẫn cần authoritative evidence. Không capacity permit/transfer/reaper tests vì không thêm các cơ chế đó |
| T8 — B08/R10 CLONE | Native confirm commits, receipt/readback outage/mismatch, reload/cancel/topic/assent → UNKNOWN active/no replacement, original locator; exact restore → original RECEIPT. Wrong actor denied. Real cancelled/expired vẫn terminal, no redesign |
| T8a — durable clone receipt | Xóa **task-owned local hint** sau confirmed fixture, reload từ server proposal/turn → original confirmedCommandId/native receipt. Wrong proposal/command or replay mismatch reject; legacy thiếu exact binding giữ UNKNOWN. Không xóa historical evidence hoặc browser data ngoài scenario |
| T9 — B/R regressions | CHAT/general/own-requested context; READ public/owned/access denied/source revoke; APPEND exact revision/hash/duplicate-skip; CLONE exact snapshot; fresh CREATE provider→preview→confirm→effect→receipt/readback/replay. Each lane off/denied/reload/account switch/cancel/expiry/stale/changed-payload giữ authority/safe states |
| T10 — retention/compat/security | Old readers/new strict Owner writer rejection, feature-off/AI-unavailable receipt lookup, expired grant no effect, existing 24h expiry/7-day purge/minimal evidence không tự kéo dài bởi F04. API/UI/toast/browser console/logs không raw provider/SQL/secret/config; stable codes/correlation, no fake success/manual regressions |

Synthetic quota denial chỉ dùng bounded existing test adapter/window trong **authorized process test**, không reset real Redis/HOLD/counters hoặc tiêu provider để cố tạo quota exhaustion. Label rõ: F04 chứng minh availability/safe stop/user recovery, không actual provider capacity hoặc auto-resume SLA. Mock Maps/browser abort không thay required process tests. Record existing attempt certainty/checkpoint/results/Owner receipts/revision trước/sau; outbox evidence thuộc RP2/T4, không thêm F04 transport fault campaign.

**Lệnh future, chưa chạy/PASS trong planning:**

1. Root narrow: `pnpm.cmd exec vitest run packages/types/test/ai-service.test.ts packages/types/test/learning-companion.test.ts services/ai-service/test/owner/remote-owner.client.test.ts services/ai-service/test/learning-operator/operator-append.test.ts services/ai-service/test/learning-operator/operator-task.helpers.test.ts services/ai-service/test/ai/ai-capability.service.test.ts services/ai-service/test/ai/gemini-quota.store.test.ts --no-file-parallelism`. Add RP2 job suite sau RED; shared Kafka contract tests dùng package config hiện có, không unguarded integration glob.
2. Web: `pnpm.cmd --filter web-client exec vitest run --config vitest.config.ts src/components/roadmap/personal/operator/companion-clone-state.test.ts src/components/roadmap/personal/operator/learning-companion-panel.continuity.test.tsx src/components/roadmap/personal/operator/learning-operator-state.test.ts --no-file-parallelism`; include modified intent/BFF suites từ caller inventory.
3. Typechecks: `pnpm.cmd --filter @lms/types exec tsc --noEmit`, `pnpm.cmd --filter @lms/ai-service exec tsc --noEmit`, `pnpm.cmd --filter @lms/learning-service exec tsc --noEmit`, `pnpm.cmd --filter web-client exec tsc --noEmit`. Validate/generate cả hai Prisma schema, review SQL, deploy additive migration **chỉ authorized development** trước guarded DB suites. Không migration reset; build shared types theo existing scripts nếu cần.
4. Guarded Owner/AI DB/Redis commands §6; expanded active-path suites gọi rõ **mutating development tests**. Process tests actual loaded source/hash + bounded fault barrier + Owner DB oracle. Normal runtime, không separate DB/stack/browser harness.
5. Existing `tests/e2e/playwright.config.ts` scope maintained Companion/Operator journeys + Playwright MCP recovery controls. Native/synthetic trước (0 provider); live subset theo current explicit authorization/capacity/accounting. Không dùng mock/provider-free PASS thay actual provider evidence.

### 9.12 Migration, compatibility, rollback và data risks

- **Deploy:** additive schemas/readers và gated Owner permit/strict V2/coordinator/recovery delivery cho F01–F03 giữ nguyên; F04 availability/safe-stop projection dùng existing status/checkpoint, không capacity schema/table rollout. Freeze new Agent writes, drain old writers, inventory APPLYING/UNKNOWN trước strict enable. Receipt/readback/manual business APIs vẫn phục vụ. Confirm old writer termination và deny legacy execute mutation; không giữ unfenced writes vì compatibility.
- F04 không emit WAITING_CAPACITY/new task state: strict Zod/API/BFF/Web dùng existing PARTIAL/FAILED/UNKNOWN đúng loại, safe reason mapping, polling/GET không requeue. Existing expiry/cleanup giữ minimal evidence; không purge sớm checkpoint vì temporary block, không kéo dài payload retention/authorization để chờ quota. Owner permit envelope vẫn khác original recipe/command hashes; receipt/control/request IDs không đổi, nullable Owner permit không grant. Expired/revoked command không auto revive; old valid confirmed command chỉ V2 execution sau account/grant/source revalidation.
- No historical bulk migration/enrollment/replay. Original committed receipt còn readable khi source/profile đổi với current actor authorization. Không reconstruct proof từ current document, cross-owner SQL hoặc sửa proof trực tiếp. Pricing/policy cutover giữ accounting lineage/reservations, không mint quota mới.
- **Rollback trigger:** stale mutation, duplicate dispatch/effect, receipt mismatch, false terminal, missing durable handoff hoặc accounting divergence. Stop new admission/mutating consumers, drain/checkpoint; giữ Owner strict fence, patched recovery/compatible readers và receipt lookup. Binary cũ unfenced **không safe write rollback**: rollback entry/UI sang manual với Agent write lane off, giữ safety minimum. F04 rollback là block new AI work và giữ stopped tasks/lookup, không auto retry; không drop schema/topic/outbox/checkpoint/receipts hoặc refund uncertainty.
- Kafka rollback pause delivery, obligations còn DB-owned; restore/requeue same identity. Không biến DB pump thành effect dispatcher cạnh tranh. Versioned consumers giữ tới outstanding revisions settle; no topic purge. Failed/outbox retention chỉ cleanup sau resolution, không xóa pending để giảm backlog.
- Rủi ro F01–F03 vẫn gồm expiry skew/delayed renew, lock deadlock, mixed-version writers, duplicate delivery, DB pool pressure và legacy COMPLETED thiếu proof; giữ Owner DB-time/barrier/lock-order/drain và RP2 safeguards. Rủi ro riêng F04: availability check không reserve cả task, nên race có thể safe-stop sau acceptance; user quay lại khi task/grant/payload hết hạn có thể không tiếp tục được. Mitigation là existing atomic dispatch admission, checkpoint/journal + explicit safe recovery, truthful unavailable/expired UI và capacity provisioning theo authorization, không scheduler/reauth framework hoặc exactly-once inference promise.
- Preserve historical evidence/receipts/UNKNOWN và unrelated dirty files. Cleanup chỉ fixture/artifact mới bằng native lifecycle sau proof verification, giữ required audit. Diagnostic incident §9.7 vẫn unresolved security follow-up, không silent-clear bằng doc review hoặc tái in values.

### 9.13 Gate nghiệm thu A0 Technical PASS

| Gate | Phải có evidence | Evidence hiện có | Trạng thái |
|---|---|---|---|
| G-A contract/source | RP0–RP4 delivered; F01–F03 types/schema/migration/mixed-version safety giữ nguyên; F04 existing status/checkpoint/caller gating, không capacity table/permit/framework/scheduler hoặc learner usage cap | Contract/source và additive migration được independent source review; focused contract tests và typechecks PASS; migration/database state đã có evidence trước đó, nhưng lần guarded recheck hiện tại không kết nối được development target | PARTIAL |
| G-B Owner safety | R09 real stale-worker/takeover/expiry orderings bị Owner reject; R06 original receipt/proof + một effect/downstream archive preconditions | F01 cache-race regression và boundary unit tests PASS; independent review không còn source finding. R09 process oracle chưa chạy. R06 lịch sử chỉ chứng minh native effect/readback; F02 original AI receipt/proof restoration chưa được chạy lại qua process | PARTIAL |
| G-C recovery/availability | RP2/T4 durable delivery/process; F04 T5–T7 known-unavailable trước task, safe stop, restart/reload giữ state, explicit same-task recovery khi safe; không completed replay/UNKNOWN refund/auto-resume | Unit/provider/admission/recovery tests PASS; code gate exact existing-task rebind và checkpoint-safe recovery; thiếu DB-backed race/crash/restart evidence hiện tại | PARTIAL |
| G-D journeys | B01–B12/R01–R10 liên quan hoàn tất đúng evidence level; fresh CREATE full path; CLONE UNKNOWN→original receipt; CHAT/READ/APPEND/access/manual/off pass | Playwright reload/history/topic-switch và Clone UNKNOWN/readback-only PASS; lookup thất bại hiển thị UNKNOWN, explicit check thêm một GET và không có preview POST. Thiếu Owner READY reload confirm/cancel, R06/R09 và full fresh CREATE | PARTIAL |
| G-E real provider/capacity | Fresh authorized real-provider CREATE/required regressions trong cumulative envelope; truthful temporary block khi chưa có capacity; scripted denial không thay provider PASS | Historical envelope ghi 2 settled GENERATE/12 (1 Companion intent, 1 CHAT), 0 UNKNOWN; fresh Operator CREATE dừng ở COUNT_TOKENS/HOLD trước GENERATE, proposal hoặc effect. Không reset/retry/bypass | NOT MET |
| G-F review/ops | Independent review không blocker/high regression; safe messages/logs, drain/rollback/recovery-off/cleanup verified; ledger command/exits current | Independent source review sau các sửa F01–F04 không còn source-level finding; unit/browser safe-state evidence PASS. DB/runtime operational rollback và process gates chưa verified; scoped panel ESLint vẫn báo lỗi tại các effect/ref sections hiện hữu | PARTIAL |

Plan approval/unit PASS không đóng finding. Old historical CREATE UNKNOWN giữ nguyên, không blocker; **fresh CREATE/provider safety gates vẫn bắt buộc**. A0 Technical PASS không tự đóng G1/G2/G3, R8/R9 hoặc authorize A1–A7/production/paid capacity. Human usefulness/effectiveness/WTP vẫn HUMAN VALIDATION PENDING, không cần PO đóng vai participant cho technical test.

### 9.14 Execution ledger — 2026-11-02

**Disposition: `A0 PARTIAL`, không đạt `TECHNICAL PASS`.** PO đã authorize RP0–RP6/F01–F04. Source implementation và focused verification hoàn tất cho các boundary được sửa; các acceptance gate cần current development DB, real-process fault windows và fresh provider journey vẫn chưa đủ evidence. G1 giữ trạng thái riêng `PARTIAL`; không mở A1–A7 hoặc G2/G3 tổng thể.

#### RP execution

| RP | Trạng thái | Thực hiện và evidence | Còn thiếu |
|---|---|---|---|
| RP0 — contracts/schema/migration | PARTIAL | Strict Owner permit/execute/recovery contracts, durable job envelope, clone receipt binding và additive migrations được triển khai; independent source review xác nhận không có destructive migration. Các migration đã được apply/validate và DB tests đã chạy trước đó trên verified development target. | Guarded recheck hiện tại không xác minh được Auth read-only Neon target; chưa thể xác nhận lại trạng thái DB/mixed-version của checkpoint này. |
| RP1 — F01 Owner writer permit/fencing | PARTIAL | Owner permit activation/renew/revoke, fence check trong native transaction và stale post-ACK CAS; cache permit cô lập theo task/generation/lease/slot và cleanup theo permit ID. TDD race regression chứng minh cleanup worker A không revoke/xóa permit B; focused client/boundary suites PASS. Independent review không còn source finding. | R09 yêu cầu process A/B takeover/expiry qua Owner DB oracle chưa chạy lại trên current code. Unit test không thay thế process evidence. |
| RP2 — F02 original receipt/proof + durable delivery | PARTIAL | Cùng command/operation receipt và proof được phục hồi trước khi task COMPLETE; unresolved receipt/readback giữ nonterminal; outbox/Kafka giữ identity, bounded retry/reconciliation và ACK fencing. AI recovery/outbox/source tests PASS; trước đó Owner DB suite 14/14 và AI outbox DB suite 1 PASS/8 SKIP. | R06 post-fix real-process lost-ACK, proof persistence, single effect và downstream ARCHIVE proof admission chưa được chạy lại; current DB guard thất bại. |
| RP3 — F03 CLONE certainty/recovery | PARTIAL | UNKNOWN giữ active/readback-only; READY chỉ khôi phục khi saved command, proposalId, originating turn, source binding và fingerprint hợp lệ; recovery path không POST preview/replacement. CANCELLED/EXPIRED và COMMITTED receipt/readback được phân loại riêng. Unit tests và browser UNKNOWN lookup-only PASS. | Chưa có browser scenario với Owner READY sau reload để xác nhận/cancel cùng proposal, hoặc exact receipt sau commit trong current DB. |
| RP4 — F04 capacity/safe stop/recovery | PARTIAL | Capacity preflight chạy trước Owner admission cho new Operator task; recovery-time gate chỉ cho cùng task với safe evidence; task-bound `QUOTA_EXCEEDED` không có resume CTA; Companion báo AI tạm unavailable. BOUND/existing-task rebind chỉ bypass UI availability khi projection có valid task UUID, không có expected revision/consent; backend revalidates identity/owner and không dispatch GENERATE cho shape này. Không thêm learner usage quota, capacity table/permit, scheduler hay auto-resume. | DB/process race sau admission, restart/checkpoint preservation và explicit recovery cần được chứng minh với real process. Operator capacity đang HOLD. |
| RP5 — runtime/API/browser | PARTIAL | AI dev `/readyz` trả 200 sau khi local ignored AI `.env` được đồng bộ với secret development hiện có ở root/Learning; giá trị không được ghi ra. Browser reload phục hồi transcript, history/topic switch giữ đúng conversation; capabilities/conversation GET trả 200. Clone proposal lookup trả 404 → UI UNKNOWN; explicit check thêm một GET; không có preview POST và sau settle không có lookup loop. Context restore 409 hướng người dùng chọn lại nguồn. | DB connection guard không qua; không có current Owner API/DB readback, R06/R09/F04 crash/restart fault windows hoặc browser READY/recovery scenario. |
| RP6 — independent review/ledger | PARTIAL | Independent Luna review kết luận không còn source-level finding F01–F04 sau các sửa stale permit cleanup, exact Clone READY restore và BOUND task rebind. Review xác nhận source/API/migration boundaries nhưng không chạy tests/runtime. Ledger và Master checkpoint được cập nhật tại đây. | Reviewer cũng ghi rõ process/DB/browser/provider evidence không suy ra từ source review. Rollback/drain/feature-off operational verification và remaining B01–B12/R01–R10 matrix chưa hoàn tất. |

#### Main source boundaries changed

- Contracts/migrations: `packages/types/src/{ai-owner,ai-agent-job,personal-roadmap}.ts`; Learning migrations `20261102150000_agent_owner_writer_permits`, `20261102160000_personal_roadmap_proposal_receipt_binding`; AI migration `20261102170000_ai_agent_owner_recovery_outbox`.
- Owner/AI recovery: Learning `src/agent-owner/agent-owner.service.ts`; AI `src/learning-operator/{remote-operator-write.boundary,operator-task.service,operator-runner.service}.ts` and `src/jobs/agent-job-outbox*.ts`.
- Availability/context: AI `src/learning-companion/companion.service.ts`; Learning `src/agent-facade/agent-facade.controller.ts`; Web `learning-operator-state.ts`.
- Clone and continuity: Web `companion-clone-state.ts`, `learning-companion-panel.tsx`, and existing continuity/state tests.
- Local dev environment: `services/ai-service/.env` now uses the already-present development internal-service secret shared with root/Learning configuration; no secret value was printed, generated, or added to docs.

#### Final focused verification

| Command/suite | Result |
|---|---|
| Shared types + AI owner/recovery/operator/quota suites (`ai-service.test`, `learning-companion.test`, `remote-owner.client`, `operator-append`, `operator-task.helpers`, `ai-capability.service`, `gemini-quota.store`, `ai-decision.provider`) | 8 files, 113 PASS, 0 FAIL |
| AI Companion controller/provider/grounding regressions | 4 files, 65 PASS, 0 FAIL |
| Learning personal-roadmap service/controller | 2 files, 50 PASS, 0 FAIL |
| Owner/job/Clone contract suites (`ai-owner`, `ai-agent-job`, `personal-roadmap`) | 3 files, 33 PASS, 0 FAIL |
| Shared internal-auth/header suites | 3 files, 45 PASS, 0 FAIL |
| Learning facade/AI-client/Owner boundary | 3 files passed, 14 PASS; 2 DB-gated files, 17 SKIP |
| Web operator state, Companion continuity/Clone and BFF | 5 files, 45 PASS, 0 FAIL |
| TypeScript `tsc --noEmit` for types, nestjs-common, AI, Learning, Web | 5/5 PASS |
| `@lms/nestjs-common` build | PASS |
| ESLint on the four changed state/Clone helper and test files | PASS |
| ESLint including full `learning-companion-panel.tsx` | FAIL: 3 React hook/ref errors and 3 warnings in that large component; no lint error in the scoped state/Clone helper files. These component diagnostics were not changed as part of A0 recovery. |

The final focused test runs total **365 PASS / 0 FAIL / 17 SKIP** across 30 file runs; skipped tests are database-gated. Earlier verified-development DB evidence remains historical: Learning Owner DB 14/14 PASS and AI recovery outbox DB 1 PASS/8 SKIP. The current `node scripts/assert-development-env.mjs --connect` exited 1 with `Unable to verify auth-service read-only target`; guarded Learning/AI DB runs likewise could not connect. After that failure, browser traffic used normal service-layer reads only; no direct SQL, Prisma migration or fault mutation was attempted, and no target was bypassed.

#### API, browser, provider and process evidence

- Browser exercised `http://localhost:3000/my-roadmaps/operator` using existing development conversations. Conversation/history and capability reads returned 200; context restoration returned 409 with the safe “select a source again” recovery. The three absent original Clone proposals returned 404, and the cards remained UNKNOWN/readback-only. Explicit status check made one additional GET, no preview POST occurred, and no further proposal lookup occurred during a 2-second settled observation. Prior reload/topic-switch checks restored the correct conversation identity. This is browser evidence for uncertainty/no-replacement, not Owner READY or committed-receipt recovery.
- The final browser batch saw the expected Clone 404 and context 409 statuses; it did not produce a false success. No owner response bodies, raw provider error, or secret were copied into the ledger.
- Cumulative real Gemini envelope remains 12; the existing ledger records **2 settled / 0 UNKNOWN** (one Companion intent and one CHAT). No new GENERATE was issued in this continuation. Fresh Operator CREATE stopped at `COUNT_TOKENS`/durable `HOLD` before Operator GENERATE, Owner proposal, or Owner effect. The HOLD, reservation, receipts and counters were not reset or retried.
- Earlier R06 process evidence showed one native Owner effect/readback, but AI receiptKey/proof continuity was missing then; it does not prove the repaired F02 recovery. Earlier R07 cancellation evidence is retained in §9.1–§9.7. R06 post-fix original proof, R09 real stale-worker/takeover, and T4–T6 real-process fault/restart evidence remain outstanding.

#### Gate disposition and residual risks

G-A through G-D and G-F remain `PARTIAL`; G-E is `NOT MET`. The complete matrix is §9.13. The blockers are current development DB verification, required real-process/Owner database oracles, a browser READY/receipt recovery journey, and a fresh authorized provider CREATE while capacity is not HOLD. No test count or source review is used as an end-to-end substitute. Technical A0 completion is not established, and G1 remains `PARTIAL` independently.

Residual risks: stale-worker/takeover proof has only unit/source evidence; AI proof restore and archive eligibility have not been verified after a real lost-ACK restart; Clone READY recovery and F04 existing-task rebind lack a current browser scenario; current DB state cannot be rechecked through the development guard; the full panel ESLint command remains red on React effect/ref diagnostics outside the focused helper files. Clarification continuation after a READY_TO_PREVIEW action has no dedicated regression, though independent review found no explicitly supported path that conflicts with the current terminalization rule.

#### Historical planning checkpoints (superseded; retained for audit history)

The earlier planning pass was document/source review only and correctly recorded no runtime/provider/process verification at that time. Its design review added the pre-send crash NO_EFFECT_FENCED branch and durable Clone proposal-command binding. The later F04 refinement removed capacity permits, reservation transfer, WAITING_CAPACITY, scheduler and auto-resume. Those historical statements describe their respective planning checkpoints; this §9.14 ledger is the current execution record.
