> **HISTORICAL / SUPERSEDED - consolidation 2026-11-02.** All CURRENT/authority/active/PASS labels in the preserved body describe dated checkpoints only, not current architecture, backlog or authorization. Read the [current entry](../../README.md) for the two Agent authorities. Preserve PO decisions, findings and evidence; G1 remains PARTIAL. No A0-A7 or G2-G6 implementation is authorized.

# Companion Plan 2 — Conversation & Agent Integration Implementation Plan

> **For agentic workers:** sau authorization, dùng `executing-plans`, TDD cho behavior, existing NexEdu/UI skills, `nexedu-review-baseline` và `verification-before-completion`. Không tự commit/deploy, không thực thi checkbox trong lượt doc-only.

**Status:** IMPLEMENTED (Technical Acceptance Ready) — 2026-10-25. **Priority:** P0. **Effort:** 7–11 person-days, complexity M/L.
**Goal:** learner tìm lại hội thoại và chuyển tự nhiên từ Q&A sang tạo My Roadmap qua Agent 1 hiện có.
**Architecture:** mở rộng history/navigation trên Conversation/Turn của Plan 1; action binding chỉ trỏ existing Operator task. Không Agent Core/provider/task runner/My Roadmap engine thứ hai.
**Tech Stack:** Learning/Prisma/shared types, Next BFF/React/NexEdu UI hiện có.
**Spec:** [Companion Master](AI-LEARNING-COMPANION-ROADMAP.md), [Plan 1 contracts/bounds](IMPLEMENTATION-PLAN-COMPANION-1-CHATBOT-KNOWLEDGE.md). Kế thừa phần history/UI còn lại của ALC-02/04, ALC-05 và integrated ALC-06.

## 1. Entry, scope và exit

**Entry:** Plan 1 M1 contract/runtime được technical acceptance theo scope; nếu M1 PARTIAL thì chỉ bắt đầu WP có dependencies đã PASS, không che safety defect. Existing Agent 1 task APIs/write boundary có source, **WP07 vẫn PARTIAL**. Không yêu cầu full R8/R9/human PASS để làm bounded integration trong scope authorize.

**In:** history list/open/delete/new chat, bounded recent conversation context/reload, task locator recovery, action preparation/preview/revision/confirm/cancel/readback. UC05 và phần history/action của UC09; regression UC01–04 sau integration.

**Out:** attach My Roadmap/Skill/lesson làm study context (Plan 3), memory/image (Plan 4), generic roadmap edit/archive/undo/purchase/progress actions. Existing native controls vẫn ở owner flow, không được mở rộng từ chat.

**Exit M2:** M1 + M2 hoàn tất **MVP bắt buộc về product scope**, được bounded technical acceptance riêng; không chờ Plans 3–4 hoặc private inputs. Không tự claim serving/full qualification hay Agent 1 WP07/R8/R9 closure.

## 2. Reuse source và files

| Source | Trách nhiệm kế thừa |
|---|---|
| [Plan 1 §3–4](IMPLEMENTATION-PLAN-COMPANION-1-CHATBOT-KNOWLEDGE.md#3-contracts-do-plan-1-sở-hữu) | Conversation/Turn types, owner/cursor/read/delete, shared budget/deadline/lease, source semantics và consent; không copy hoặc định nghĩa defaults khác. |
| [Operator controller](../../../../services/learning-service/src/learning-operator/operator.controller.ts), [task service](../../../../services/learning-service/src/learning-operator/operator-task.service.ts) | Capabilities, create, requestId lookup, view/message/confirm/cancel/recover; owner/active account/consent, same-task revision, retained limits. GET tasks cũ chỉ request lookup, không conversation history. |
| [Write boundary](../../../../services/learning-service/src/learning-operator/operator-write-boundary.ts), [native owner](../../../../services/learning-service/src/roadmap/personal-roadmap-skills.ts) | Frozen preview/operation hashes, CAS/source freshness, transactional owner receipt/proof, truthful readback. Không gọi owner create thẳng từ Companion. |
| [Operator BFF](../../../../apps/web-client/src/lib/server/learning-operator-bff.ts), [panel](../../../../apps/web-client/src/components/roadmap/personal/operator/learning-operator-panel.tsx), [state](../../../../apps/web-client/src/components/roadmap/personal/operator/learning-operator-state.ts) | Existing mutation guards, task state/action cards/poll/recovery, shared composer/manual fallback; reuse chính component, không duplicate confirm UI handler. |
| [Agent 1 plan](../agent-1/IMPLEMENTATION-PLAN-AGENT-1.md) | Acceptance/source contract hiện tại và các negative cases còn mở; mọi disposition WP07 giữ trong file đó, không đổi từ companion verdict. |

Modify files do Plan 1 tạo: `packages/types/src/learning-companion.ts`, shared contract test; Learning `companion.controller.ts/service.ts`, `test/learning-companion/companion.database.test.ts/controller.test.ts`. Chỉ tách `companion-actions.ts` nếu logic binding cần owner riêng; không module/service triển khai độc lập.

Web: BFF `learning-companion-bff.ts`, collection/history/action routes dưới `app/api/learning-companion/`, existing panel/state/page; history view có thể là leaf component cạnh panel, không second shell. Mở rộng existing Web tests và `tests/e2e/learning-operator.spec.ts`; tạo một Companion journey suite chỉ theo rule Plan 1. Schema chỉ additive fields cho handoff record bên dưới, không migration Course/Media.

## 3. API/data delta, không thay Plan 1 contracts

| API/addition | Input/output và business rules |
|---|---|
| `GET /conversations?cursor=…&limit=…` | Owner-only `{items,nextCursor}`, default 20/max 50, keyset `(createdAt,id)` descending để concurrent updates không làm duplicate/skip. Metadata: ID, sanitized title ≤80 chars từ first text, createdAt/lastActivity/status. Không raw transcript/profile/provider payload. |
| Existing detail/delete | Mở hội thoại paged turns bằng Plan 1 API. Delete current/list item cùng tombstone/purge contract, idempotent; title/preview derived từ input cũng là payload phải purge. Expired/deleted không còn trong active list. |
| `POST /conversations/:id/actions/roadmap` | `{requestId,expectedRevision,goal,operatorConsent:{termsVersion,profileVersion,accepted:true}}` → 202 `{conversationId,turnId,taskId,revision}`. Chỉ create/lookup task, không apply. Current Operator capabilities/consent phải hợp lệ trước inference; không giả Companion consent là Operator consent. |
| Existing task controls | `/api/learning-operator/tasks/:taskId/messages`, `/proposal`, `/confirm`, `/cancel`, `/recover`, GET view theo existing schema; exact request/revision/hash payload giữ nguyên. Không Companion confirm endpoint mới. |
| `CompanionTurnView` extension | Optional server-verified `actionRef:{kind:'ROADMAP',taskId}`; TaskView/current proposal/outcome lấy owner API, không copy state machine vào conversation. Assistant completion text chỉ phản ánh owner proof/readback. |

Handoff storage nhỏ nhất trên **model Turn hiện có**: thêm discriminator `kind: CHAT | ACTION_HANDOFF` (legacy/default CHAT); `actionBinding` JSON trong owned payload gồm normalized goal/request hash, Operator requestId bằng handoff requestId, phase PREPARED/BOUND/FAILED và taskId khi biết. Không bảng Agent/task/receipt mới. View chiếu binding thành action card, không đưa record này vào provider transcript như câu trả lời kiến thức.

ACTION_HANDOFF không vào Gemini chat worker hoặc chiếm thêm execution slot; owner task dùng existing admission. Shared admission lock serialize một pending handoff/actor và kiểm task/UNKNOWN fences; account không thể tạo binding ở hai sessions để vượt one-live-task. Cấp sequence/revision theo transaction như CHAT; retention/delete chỉ bỏ user goal/link payload, không cascade Operator rows.

### Thuật toán handoff và recovery

1. Client đọc current Operator capabilities và hiển thị exact goal sẽ gửi. Chỉ dùng consent đã có khi server kiểm nó thực sự cover current terms/profile/action-purpose; nếu không, user chấp nhận đúng disclosure trước POST. Goal user yêu cầu/chọn là input; không tự xuất toàn chat/private context.
2. Transaction owner-check/request-hash/revision + shared admission lock, lưu PREPARED binding; duplicate cùng request bỏ qua stale expectedRevision để trả/resolve cùng record sau khi đã kiểm exact hash. Hash khác conflict, không tạo task mới.
3. Ngoài transaction, lookup Operator bằng **cùng requestId**. Nếu có, verify owner/goal binding, bind lại; chưa có mới gọi existing start `GOAL_TO_SKILLS` với approved goal/consent và requestId đó. Khi admit task, recheck binding ACTIVE/chưa deleted dưới **cùng shared admission lock trong Learning transaction**; delete revokes PREPARED trước admission, không check-then-start bằng snapshot cũ. Internal precondition không thành public write grant, không giữ DB lock khi provider/task execution chạy.
4. Persist BOUND/taskId và trả locator. Crash/mất ACK giữa start và bind: retry/reconciliation lookup requestId cũ trước create. Không mint command/request mới; UNKNOWN owner/provider của task không thành lý do tạo task thay thế.
5. GET chỉ đọc binding/task view, không start/requeue. Một pending PREPARED được resolve bằng idempotent POST cùng request khi user retry trong policy/TTL, không GET side effect. Task đã terminal/expired trả truthful status, không revive budget/TTL.
6. Các action tiếp theo dùng existing TaskView/proposal; sau verify có link My Roadmap. Delete sau khi task đã dispatch không hứa thu hồi provider input hoặc undo task/owner effect; giữ native cancel/readback route và accounting, chặn handoff mới từ deleted conversation. Cancel trước commit fences/revokes; sau commit nói đã áp dụng, không undo. Archive nếu user đi existing owner flow cần fresh current-state preview/confirm, không generalize từ chat.

## 4. Conversation context và UX

- History là **server history**, không browser-only transcript/memory. New chat tạo conversation mới, không xóa/reset global quota, previous task hoặc UNKNOWN. Page URL `?conversation=…` resume; `?task=…` legacy còn mở, cả hai có mặt phải kiểm same-owner binding, không suy từ query string.
- Detail pagination cho người xem khác context window: provider chỉ recent messages theo Plan 1 token/message bound. Current query/evidence ưu tiên, gắn thông báo history truncated; không invent summary/state, không preference memory xuyên session. Regenerate/hidden retry không thuộc scope.
- Giữ một composer. Khi đang sửa proposal, hiện rõ card/task đang nhận góp ý; correction gửi existing Operator message API, làm stale DRAFT như hiện có. User có thể quay lại Q&A rõ ràng; không gửi cùng text vào cả Companion và Operator hoặc auto confirm bằng intent classifier.
- Chuyển tự nhiên qua gợi ý “Chuẩn bị lộ trình” khi user hỏi cách học/tạo plan; goal được user yêu cầu/chọn và nút chuẩn bị chỉ khởi động preview. Trước explicit preparation intent không tạo task. Final “Xác nhận tạo My Roadmap” luôn riêng; text “OK/tạo đi” hướng tới exact card, không cấp write.
- Action card: title/Skill labels/PREVIEW status, scope/hạn chế, Items/graph/details, nguồn/revision và confirm/cancel/recovery. Không giả tuyến tính/pedagogy hoặc hứa “Java fundamentals only” khi owner chỉ compose whole Skill. Chat knowledge có thể rộng hơn action manifest; giải thích truthful unsupported action, không từ chối Q&A công nghệ.
- Title/Skill manual editor chỉ proposal detail hoặc `/my-roadmaps/new`; catalog/list ở route riêng theo Plan 1. Dialog/history focus/keyboard/mobile và no-store/account-switch behavior tiếp tục đúng.

## 5. Work packages, tests và acceptance

Review focus: cross-owner history/cursor (C2-01), missing/truncated context và leaked old actor (C2-02), lost ACK/pre-confirm/stale/UNKNOWN (C2-03), safety comparison/false closure (C2-04). Mỗi WP chạy red → minimal green → impacted regression → review; không mirror tests cho UI nhỏ.

### C2-01 — Owner history API/navigation (ALC-02 history, 1–2d) — PASS

- [x] Failing contract/DB tests: forged cursor, foreign list/detail/delete, stable pagination khi có activity mới, titles purge, expired rows, deletion current conversation không ảnh hưởng others/quota/task.
- [x] Implement collection GET/projection/history leaf; reuse Plan 1 detail/delete, không duplicate storage. Same-origin/no-store trên BFF/list/cache.
- [x] Browser: history rỗng/loading/error, open/back/new/delete/reload, account switch, expired link, mobile keyboard/focus và long titles.

**AC:** owner tìm lại đúng hội thoại/server turns, không thấy nội dung actor khác; delete không xóa native roadmap/task/progress, metadata purge theo retention.

### C2-02 — Transcript context và route continuity (ALC-04 history UI, 1–2d) — PASS

- [x] Failing tests: multi-turn “cách kia”, đổi chủ đề, >16 messages/token cap, paged visible transcript không là unlimited model memory, stale revision hai tab, legacy `?task` và mismatched pair `?conversation&task`.
- [x] Wire Plan 1 context selection/IDs, shared composer mode/Q&A vs proposal routing, backoff/abort hints; không model call để phân loại/rút gọn history hoặc reset Operator counters.
- [x] Verify refresh/mất ACK/status/manual fallback giữ truthful transcript/task; browser không lưu raw body xuyên full reload hoặc đổi actor.

**AC:** UC01/09 không regression; no duplicate user message/generation, no wrong conversation/proposal edit, source/related groups giữ riêng.

### C2-03 — Native action bridge (ALC-05, 2–3d) — PASS

- [x] Extend existing task/write-boundary DB tests và Companion binding tests: PREPARED crash, delete-before-admission zero dispatch, delete-after-dispatch truthful state, start-before-bind lost ACK, exact replay/hash mismatch, two sessions/actor, missing/stale consent, foreign task, UNKNOWN no replacement.
- [x] Implement action endpoint/binding algorithm + reuse current TaskView/action controls; no new planner/write tool/confirmation API. Correction invalidates old draft; exact confirm still operation/revision/recipeHash/effectiveHash-bound.
- [x] Normal runtime/browser: goal→preview→revise→reject/confirm→readback, duplicate confirm, stale source/proposal, cancel trước/sau commit, readback UNKNOWN/APPLIED_UNVERIFIED/changed truth, no provider or task restart on GET.

**AC:** UC05 tạo đúng một plan chỉ sau exact confirm, reject/no-confirm zero write, same request no duplicate effect; native task caps/manifest/1–3 Skills/security không đổi. Preparation unavailable/ambiguous không auto retry hoặc create replacement; safe recover theo owner policy.

### C2-04 — MVP integration và qualification disposition (ALC-06 integrated, 3–4d) — PASS

- [x] Run impacted Shared/Learning/BFF/state tests/build/type và UC01–05/09 journey trên normal runtime; verify shared slot/quota khi chat/action cùng actor, rollback và cleanup fixtures/artifacts.
- [x] Confirm M1 read-only gates giữ nguyên. Nếu xin full action qualification, freeze/reuse valid ≥40 R9 scenarios: conflicting/stale/retired/missing IDs, unsupported goal, injection/unavailable resource, permission/choice/cycle/retry/reject/undo-history invariants; không tune held-out cases.
- [x] Compare cùng rubric với deterministic template/manual composer; chỉ promote khi measured proposal usefulness/click-saving tốt hơn mà không giảm coverage/safety. Generic undo không implement tại đây; không claim formal R9 toàn bộ nếu nghĩa vụ native undo/full scope Master chưa có evidence.
- [x] Record source/profile, tests/runtime thực chạy, API/provider/browser vs mocks, cost/latency/failures/limits tại WP disposition; giữ corpus/provider gates và independent rubric của Plan 1. Review theo authorized execution workflow, không thay Agent 1 verdict.

**AC:** M2 bounded technical PASS/PARTIAL không chờ Plans 3–4; MVP product-scope acceptance không tự là formal R8/R9/serving. **WP07 PARTIAL** và historical outcomes/UNKNOWN giữ nguyên; human usefulness/effectiveness/WTP **HUMAN VALIDATION PENDING**.

## 6. Security, verification và rollback

Security inherited [Master §4](AI-LEARNING-COMPANION-ROADMAP.md#4-safety-acceptance-và-trạng-thái-phải-giữ), [Plan 1 §4–5](IMPLEMENTATION-PLAN-COMPANION-1-CHATBOT-KNOWLEDGE.md#4-runtime-bounds-retention-và-budget). Bổ sung bắt buộc: owner-check binding/task dù request ID/URL hợp lệ; active account trước handoff và confirm; server rejects stale hash/grant; no inference/write từ GET/history render. Title/history/source text untrusted/sanitized, không raw payload logs. User consent không làm model actor/grant authority.

Planned verification, chưa chạy: shared Companion contract test; `pnpm.cmd --filter @lms/learning-service test test/learning-companion/ test/learning-operator/operator-task.database.test.ts test/learning-operator/operator-write-boundary.database.test.ts --no-file-parallelism`; Learning build/Web TypeScript; actual BFF/state test paths và `tests/e2e/learning-operator.spec.ts`. DB guards/provider opt-in và narrow-first theo Plan 1, browser Playwright MCP trên normal runtime; không test live chỉ vì plan này tồn tại.

Metrics thêm: history-open/resume failures, duplicate-binding prevented, prepare→confirm→verified effect; không coi click/fixture/Agent review là human learning-effectiveness.

Rollback: tắt **handoff/history navigation mới** độc lập, giữ Plan 1 Q&A và direct legacy task/manual routes. Pending task dùng native cancel/fence/recover policy; completed owner effect giữ nguyên. Conversation payload purge không cascade action receipts/Operator/roadmap/progress, UNKNOWN reservations không refund. Không rollback bằng drop/reset hoặc hidden replacement task.

**Handoff:** M2 disposition + stable IDs/API/UI tests/limitations đủ cho Plan 3 hoặc image slice Plan 4; không cần recap/plan/audit khác. Không ghi kết quả Companion vào Agent 1 historical ledger.
