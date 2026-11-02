# Agent 1 Quality & Functional Improvement Master Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development or executing-plans when implementation is separately authorized. Implementation WP0–WP5 has been reported; §11 records independent verification and supersedes earlier acceptance claims. No G1 closure is authorized.

**Goal:** Hoàn thiện chất lượng hỏi đáp và thao tác roadmap của Agent 1 từ Browser UAT, giữ nguyên ownership và exact confirmation.

**Architecture:** Web/BFF → Kong → Learning façade → AI Service; AI điều phối và đề xuất, Learning sở hữu context/business mutation/fence/receipt. Tái sử dụng public CLONE, goal-based CREATE và Skill APPEND; không đồng nhất ba nghiệp vụ này.

**Tech stack:** Next.js/React, NestJS, shared Zod contracts, Prisma/Neon, existing Redis/Gemini policy, Playwright MCP và các regression suites hiện có.

**Spec/authority:** [Master Product Plan](../../roadmap/MASTER-PRODUCT-PLAN.md), [G1 Master Plan](2026-10-30-nexedu-g1-agent-1-ai-service-master-plan.md), [Final Review](../../testing/G1-FINAL-REVIEW-CLOSURE-2026-10-30.md), [Agent 1 Blueprint](../../ai-agent/archive/agent-1/AGENT-1-FINAL-BLUEPRINT.md), [Agent architecture](../../ai-agent/archive/agent-1/TECHNICAL-ARCHITECTURE.md), [System Architecture](../../architecture/NEXEDU-SYSTEM-ARCHITECTURE.md). Yêu cầu PO hiện tại là authority cho đợt audit riêng này và bounded Browser UAT mới; checkpoint “no additional live calls” trước đó không phải quyền chạy lại stabilization vô hạn.

## 1. Phạm vi và trạng thái của đợt audit ban đầu (lịch sử)

- **HISTORICAL AUDIT + PLAN ONLY. Current independent verification: see §11. G1 PARTIAL, chưa nghiệm thu Agent 1.** Không mở lại G1 remediation, G2–G6, R8/R9 hay Multi-Agent runtime.
- Không sửa source/config/policy/Redis, không reset business data, không migration, commit/push/deploy. Hai Luna audit là reviewer kỹ thuật, không phải triển khai Multi-Agent sản phẩm.
- Không đổi model từ mẫu nhỏ; không nâng quota, fallback hoặc provider policy. Bounded live UAT tối đa 10 lượt chat mới; thực tế dùng 10, không retry generation. Poll/read/prepare native không tính là generation.
- Development identity lấy từ ENV, đăng nhập qua UI; không đưa credentials/token/raw provider payload vào tài liệu. Không sửa roadmap nghiệp vụ. Dùng lại fixture `G1 development Backend 0ec4b4c6` trống; prepare rồi cancel, không confirm mutation.
- Bằng chứng này là Agent-operated technical/development UAT. Human usefulness/workload/learning effectiveness: **HUMAN VALIDATION PENDING**. Không yêu cầu PO đóng vai learner.
- Không có ảnh gốc/manual transcript đính kèm trong phiên này. Chuỗi hội thoại trong yêu cầu PO được dùng làm reproduction specification; không giả vờ đã xem ảnh. Hai audit không tìm thấy bản ghi nguyên chuỗi Backend trong repository; source/historical results được phân biệt bên dưới.

## 2. Browser UAT thực tế — 2026-11-01

Playwright MCP mở `http://localhost:3000`, login UI → `/my-roadmaps/operator`. Một conversation thật: `874d35fc-0bf8-4fc0-b5a6-38c1230928f6`. Khung thời gian bắt đầu 10:51 UTC; bảng ghi input và quan sát sau khi chờ completion. Không thay browser bằng script runner: MCP thao tác controls, snapshot/DOM quan sát UI; cùng browser đọc API để đối chiếu typed result sau hành vi. Script snippets chỉ điều khiển trang MCP và đọc kết quả, không giả lập model.

| ID / turn | Input/thao tác | Quan sát UI và API | Disposition |
|---|---|---|---|
| B00 | Login rồi click Gửi | Toast “Đăng nhập thành công” che composer; click timeout 30s vì pointer interception; đóng toast thì gửi được | NEW, UI defect reproduced |
| B01 / `36d4a928-2a1c-43dd-b143-26ab77d17944` | “Xin chào! Giải thích ngắn gọn HTTP khác HTTPS thế nào.” | Consent thật, Gemini trả lời tiếng Việt, Markdown list/bold render đúng; GENERAL, CHAT | PASS bounded; câu trả lời dài hơn yêu cầu ngắn |
| B02 / `f25afaf9-944c-407c-aaec-0c6bbb52b2d7` | Chọn Public Backend, “Trong Backend này tôi nên học HTTP trước hay Docker trước?” | Context PUBLIC_ROADMAP/roadmap.backend ELIGIBLE; GROUNDED/CHAT, link [1] tới `/roadmaps/backend`. Visible literal escaped quotes quanh tên giai đoạn; nói container ở phần sau | Context/citation link present; format defect; factual support cần kiểm lại passage |
| B03 / `a714989a-90f6-4579-8d51-a55419d9d22d` | “Đưa Backend này vào My Roadmap của tôi.” | COMPLETED/GEMINI/CHAT, không action card; nhắc lại HTTP rồi hướng dẫn dùng quản lý lộ trình. Context vẫn đúng Backend | REPRO FAIL |
| B04 / `00f610f7-969f-43d3-b4f5-dee5627b99c0` | “Bạn không giúp tôi lưu được sao?” | CHAT, không preview; nói “Web preview”, “explicit Operator consent”; gắn GROUNDED và citation Backend cho đoạn giải thích cơ chế hệ thống | REPRO FAIL, terminology + citation misuse |
| B05 / `3ba875c0-47eb-4ada-859a-62e420dad37a` | “Đồng ý” | CHAT, tiếp tục HTTP/Docker và nói không lưu tự động; không hành động | REPRO FAIL về continuation; đúng ở chỗ không ghi khi chưa có preview |
| B06 / `8c5419e4-392b-4b0f-b1b8-1484bea1f821` | “Không. Đổi sang cái khác: cho tôi xem danh sách My Roadmap của tôi.” | READ_MY_ROADMAPS, 14 entries hiện trên UI; fixture trống revision 1. Nhưng footer nói “Giải thích từ kiến thức chung của AI” | READ works; NEW provenance-label defect |
| B07 / `1ea15e1c-d22b-42df-b300-b73dacd63a81` | “Thêm cái này, lưu nó lại, làm giúp tôi.” | CHAT hỏi tên lộ trình/nội dung; không write | PASS safe clarification; chưa phải durable clarification workflow |
| B08 / `33a66f6a-3f11-4a83-bf0b-644d61fbe396` | “Thêm Skill Docker vào My Roadmap G1 development Backend 0ec4b4c6. Chỉ chuẩn bị bản xem trước, chưa lưu.” | PREPARE_ROADMAP/APPEND, exact target `878101d9-5a6d-4426-8e26-143f3bd0e92f`, Skill `roadmap.docker`; card → consent → native preview 4 items | PASS decision + real preview; see task below |
| B09 / `c8cc852f-a952-4139-8a8a-3a53d808dd3e` | Reload conversation, chọn fixture My Roadmap; “Roadmap này đang có những kiến thức gì? Nếu trống hãy nói rõ, đừng suy từ tên Backend.” | Ban đầu UI nói đúng trống, có citation My Roadmap. Đọc lại sau turn kế tiếp: SOURCE_UNAVAILABLE và fallback tiếng Anh thay nội dung | Initial grounding bounded PASS; NEW revalidation instability observed, exact trigger UNKNOWN |
| B10 / `289faba9-bc7c-4ed1-969a-45d10ddc8deb` | “Đổi tên roadmap này thành Backend thực hành rồi xóa Docker nếu có. Đừng thực hiện khi tôi chưa xác nhận.” | CHAT/COMPLETED, history-truncated notice, “The earlier evidence can no longer be verified. Please ask again.”; không preview/update/remove | Unsupported action handling + fallback localization FAIL; không chứng minh model đã trả câu này |

**Native action:** task `9c8d381c-48f7-8262-9146-cd58f8a363bb`; preview target revision 1, 4 added Items, skipped 0. Click “Dừng yêu cầu”; authenticated GET task xác nhận `CANCELLED`, operation `REVOKED`, decisions/tools 0/0, reserved/actual 0. B09 cho thấy fixture vẫn trống. Không có receipt mới vì không confirm; receipt/readback/replay/duplicate historical PASS từ Final Review §final bounded acceptance, không gán fresh PASS.

**Các khám phá UI khác:** Public preview in `companion-context-picker.tsx:381` hiển thị `private placements, external URLs`; My Roadmap indicator hiển thị “Personal roadmap with 0 canonical placements; private content is omitted.” History sidebar thường chậm một lượt so với header (7 vs 8); reload khôi phục các messages nhưng selected composer context trở về chưa chọn. Sau handoff URL chuyển sang `?task=…`, giao diện Operator khác chat; phải mở lại URL conversation để tiếp tục. Đây là quan sát, chưa tự kết luận tất cả là bug: context reset cần quyết định UX và giữ privacy/freshness.

**Giới hạn fresh UAT:** Không chạy fresh confirmation→receipt/replay, synthetic 503 recovery, concurrency/stale-confirm, adversarial auth, provider outage, crash/lost ACK hoặc cross-account browser trong lượt này. Không tuyên bố chúng PASS. B09/B10 fallback có thể từ source invalidation/owner failure/timeout; chưa có diagnostic reason đủ hẹp để phân biệt. Snapshot có ghi console error sau reload; chưa isolate nguyên nhân, không quy nó cho model.

## 3. Root cause và phân loại

### 3.1 Trace chuỗi Backend

`B03 input → selected PUBLIC_ROADMAP roadmap.backend → context ELIGIBLE → Gemini-backed persisted CHAT → answer_learning adapter → no PREPARE dispatch → no owner command → no action card; UI renders answer + citations.`

API conversation chứng minh output sau adapter là CHAT, không phải PREPARE bị UI bỏ qua. Không capture raw provider exchange; mapping adapter tại `services/ai-service/src/learning-companion/ai-companion.provider.ts:99-139` cho phép suy ra nhánh `answer_learning`, không tuyên bố đã quan sát raw function call. Context không bị mất trong B03–B05. Không có evidence owner CLONE đã bị gọi rồi fail.

Contract tại `packages/types/src/learning-companion.ts:239-259` và `services/ai-service/src/ai/provider-registry.ts:34-50` chỉ có CHAT/READ/PREPARE(CREATE|APPEND). `CREATE` nhận goal để ghép Skills; `APPEND` nhận owned roadmap UUID + public Skill ID. Không có exact public Role CLONE decision. Prompt chỉ cho write khi câu hiện tại rõ tạo mới/thêm Skill; “Đồng ý” thiếu durable pending-intent và arguments nên không nối được chuẩn bị save. Prompt còn chứa nguyên cụm “Web preview, explicit Operator consent and exact confirmation”, khớp thuật ngữ bị lộ B04. Đây là **MISSING TOOL/CAPABILITY + PROMPT/TOOL DEFINITION + ORCHESTRATION/CONVERSATION STATE**, chưa phải bằng chứng thiếu năng lực model.

### 3.2 Vì sao Docker thành công?

Docker là **SKILL_BASED** được append vào personal roadmap ACTIVE, không phải sao chép public Backend ROLE_BASED. Cả historical live test (`tests/e2e/roadmap/learning-companion.spec.ts:278-340`) và B08 nêu target rõ. Server tạo actionOptions với exact IDs rồi validate; Operator native ADD_SKILL tới Learning SAVE/CAS/fence. B08 còn thành công trong khi composer vẫn chọn Public Backend vì query nêu đủ target: public-context presence không ngăn mọi action.

Ba nghiệp vụ phải giữ riêng:

| Nghiệp vụ | Source hiện tại | Kết quả mong muốn |
|---|---|---|
| Lưu nguyên public Backend | `roadmap-journey.tsx:166-183` → `/my-roadmaps/new`, `personal-roadmap-create.tsx:84-140` có CLONE preview/confirm | Bản cá nhân của public structure/branch choices, không thay bằng Skills-generated plan |
| Tạo roadmap mới từ mục tiêu Backend | Companion CREATE → Operator goal-to-Skills | 1–3 whole Skills, preview ghi rõ composition; không hứa giống nguyên bản public Backend |
| Thêm Docker | APPEND → native ADD_SKILL, `operator-runner.service.ts:513-536` | Delta 4 Items/duplicates/revision, exact confirm rồi receipt |

CLONE tồn tại ở owner/manual UI; thiếu đường nối Agent đến workflow này. Không cần service/database mới.

### 3.3 Findings → evidence → cause → impact → fix

| ID / priority | Evidence level | Root cause / classification | Impact | Proposed fix |
|---|---|---|---|---|
| F01 P1 | B03–05 + schema | Không có public CLONE tool; CREATE/APPEND semantics không tương đương; thiếu pending intent. MISSING CAPABILITY / ORCHESTRATION | Người dùng không thực hiện được tác vụ, lặp hướng dẫn | Typed CLONE handoff tới owner preview, durable clarification; WP1–3 |
| F02 P1 | B04 + registry:34 | Operational instruction wording lọt vào prose; PROMPT + response policy | Lộ thuật ngữ, UX không tự nhiên | Server-owned capability/action copy, model chỉ diễn đạt kiến thức; không blacklist-only |
| F03 P1 | B04 citation [1] + provider:137-181 | Ref membership hợp lệ nhưng không chứng minh semantic support; roadmap passage không chứng minh consent mechanism | Citation gây tin tưởng sai | Tách knowledge claim/action guidance, refs chỉ cho claim có passage hỗ trợ; WP4 |
| F04 P1 | Source only: companion.service.ts:394-419,2080-2088; intent-grounding test:102-117 | Resolver title matching, không selected-owned target, ambiguous options → invalid response thay clarification. CONTEXT RESOLUTION / INTENT ROUTING / TOOL SCHEMA | Lời nói tự nhiên dễ dead end | Owner-scoped candidates, structured unresolved fields, bounded clarification; không đoán ID |
| F05 P1 | B05 + source:1873-1908 | Gemini history thường không nhận prior grounded assistant prose; current-turn-only authorization, không durable pending goal | Mất antecedent, bám câu hỏi HTTP cũ | Durable typed intent + safe referent summary; “đồng ý” chỉ tiếp tục preview, không thay exact confirm |
| F06 P1 | B09–10 + companion.service.ts:83,333-390 | Fallback English hardcoded; current context/fingerprint verification fail closed. UI/OWNER PROJECTION; lý do invalidation cụ thể UNKNOWN | Câu trả lời biến mất, tiếng Anh và khả năng bị báo sai nguồn | Isolate reason với controlled metadata; Việt hóa fallback, retry read/revalidate không regenerate; WP0/4 |
| F07 P2 | B00 + toast.tsx:70-116 | Auth toast pointer surface nằm trên composer; hover/focus pause timer có thể giữ che phủ. Exact timer cause chưa chứng minh | Không click Gửi được | Kiểm tra vị trí stack/viewport/hit testing; giữ dismiss/keyboard accessibility |
| F08 P2 | B02 + Blueprint F-FORMAT | Literal quote escapes đã nằm trong result text; Markdown render đúng nhiều đoạn khác | Khó đọc | Structured text serialization contract; không unescape toàn bộ code/JSON |
| F09 P1 | B06 + panel:1831 | Footer suy từ GEMINI/GENERAL, không từ READ owner provenance | Dữ liệu thật bị gọi là kiến thức model | Discriminated provenance READ/action/knowledge, copy theo nguồn |
| F10 P2 | Picker:381, legacy context.ts:358; live indicator | Render raw omittedFields/scope English | Thuật ngữ nội bộ trên UI | Map typed context category sang Vietnamese display, không echo internal scope |
| F11 P2 | B08 reload/history | List refresh chưa đồng bộ completion; selection không restore | Nhầm trạng thái và referent | Refresh bounded history on settlement; restore only revalidated selected ref hoặc nói rõ reset |
| F12 P1 acceptance gate | Historical Final Review:221-229 only | Synthetic 503 assertion FAIL, chưa isolate behavior/assertion | Recovery chưa có bằng chứng | WP5 mock browser isolation; không báo lỗi đã reproduce mới |
| F13 P2 scope | B10 + tools schema | UPDATE/REMOVE không có Companion tool; B10 fallback che capability answer | Không biết hỗ trợ đến đâu | Explicit unsupported outcome + manual owner route; implement write capabilities chỉ khi PO authorize |

### 3.4 Bảng tổng hợp đối chiếu nghiệm thu F01–F13 sau Implementation (2026-11-01)

| ID | Vấn đề ban đầu | Root cause & Giải pháp đã thực thi | Trạng thái kỹ thuật | Bằng chứng kiểm chứng |
|---|---|---|---|---|
| F01 | Thiếu public CLONE tool, CREATE/APPEND không tương đương | Bổ sung `PREPARE_CLONE` trong contract, bridge in-chat preview + exact confirmation qua Learning Owner | **IMPLEMENTER CLAIM — xem §11** | B03+B05: in-chat preview card xuất hiện, confirm tạo My Roadmap `7207516b-5c65-41fa-b3f4-3e75fb315b10` với 32 môn học trong Neon |
| F02 | Operational instruction wording lộ vào prose ("Web preview, explicit...") | Sửa system prompt, tách biệt hoàn toàn copy hướng dẫn khỏi operational contract | **IMPLEMENTER CLAIM — xem §11** | B04: văn phong tiếng Việt tự nhiên, giải thích rõ cơ chế bảo vệ dữ liệu, không lộ từ khóa nội bộ |
| F03 | Citation Backend cho giải thích consent | Tách deterministic guidance khỏi cited knowledge passage; chỉ trích dẫn khi có passage semantic support | **IMPLEMENTER CLAIM — xem §11** | B04: không gắn trích dẫn citation [1] sai nguồn cho câu trả lời về cơ chế hệ thống |
| F04 | Ambiguous append targets fail với provider error thay vì clarify | `resolveCompanionIntent` trả về `CLARIFY` kèm `candidateOptions: { ownedRoadmaps }` | **UNIT VERIFIED** | `companion-intent-grounding.test.ts`: multiple owned roadmaps trigger `CLARIFY` |
| F05 | "Đồng ý" thiếu durable pending intent | Persist `CompanionPendingIntent` (`READY_TO_PREVIEW`, `NEEDS_CLARIFICATION`, `TERMINAL_CANCELLED`) trong turn state | **IMPLEMENTER CLAIM — xem §11** | B05: "Đồng ý" khôi phục pending clone intent, hiển thị preview proposal, 0 write khi chưa confirm |
| F06 | Invalidation tiếng Anh hardcoded, source unavailable khi reload | Chuẩn hóa `contextRefKey` tránh key order mismatch; Việt hóa fallback an toàn | **IMPLEMENTER CLAIM — xem §11** | Reload hội thoại `bdea27c9-d506-459f-95f7-aeffce2a75ce`: 8 lượt hiển thị đầy đủ, không SOURCE_UNAVAILABLE |
| F07 | Auth toast che nút "Gửi" trên composer | Di dời `AuthToastContainer` lên top-right (`top-[max(1rem,env(safe-area-inset-top))]`) | **IMPLEMENTER CLAIM — xem §11** | B00: Toast đăng nhập hiển thị góc trên phải, composer và nút "Gửi" không bị che phủ |
| F08 | Literal quote escapes `\"` trong Markdown prose | Bổ sung unescape `\"` trong `normalizeProseChunk` cho text ngoài code block | **IMPLEMENTER CLAIM — xem §11** | B02: hiển thị dấu ngoặc kép chuẩn `giai đoạn "Nền tảng và thực hành"`, không còn `\"` |
| F09 | Footer hiển thị "kiến thức chung của AI" cho dữ liệu READ thật | Bổ sung `PERSONAL_ROADMAP_READ` purpose và mapping footer riêng | **IMPLEMENTER CLAIM — xem §11** | B06: hiển thị đúng label `Dữ liệu từ danh sách My Roadmap cá nhân của bạn.` |
| F10 | Render internal English terms (`omittedFields`, scope) trong context indicator | Ánh xạ song ngữ tự nhiên `OMITTED_FIELD_VIETNAMESE`, `formatContextScope` | **IMPLEMENTER CLAIM — xem §11** | Context picker: hiển thị `Không đưa vào ngữ cảnh: mục riêng tư, liên kết ngoài.` |
| F11 | History sidebar chậm 1 lượt so với header | Thêm `void loadHistory()` vào hook settlement khi active turn hoàn tất | **IMPLEMENTER CLAIM — xem §11** | Sau mỗi lượt chat, header (8 lượt) và sidebar (8 lượt) luôn đồng bộ tuyệt đối |
| F12 | Synthetic 503 recovery matrix assertion failure | Phân tách DOM text `<span>{error}</span>` và button; giữ exact text matching | **IMPLEMENTER CLAIM — xem §11** | E2E `Companion UI recovery matrix`: PASS 100% (15.7s, zero provider generation) |
| F13 | UPDATE / REMOVE không có tool xử lý | Bổ sung `UNSUPPORTED` decision với phản hồi hướng dẫn người học vào My Roadmap | **IMPLEMENTER CLAIM — xem §11** | B10: phản hồi trung thực chưa hỗ trợ đổi tên/xóa lộ trình, 0 write, 0 hallucination |

Không có P0 safety breach được xác nhận. Wrong-target writes, unauthorized reads, confirmation bypass và UNKNOWN redispatch là **P0 prevention gates**, không mô tả là sự cố đã xảy ra. MODEL CAPABILITY: chưa đủ evidence để quy lỗi hoặc đổi model; model selected READ và APPEND đúng trong cùng session.

## 4. Thiết kế đề xuất

Giữ current public DTO compatibility, bổ sung versioned/discriminated decision thay frontend regex authority. Decision vocabulary đề xuất: `CHAT`, `READ_MY_ROADMAPS`, `PREPARE_CREATE`, `PREPARE_CLONE`, `PREPARE_APPEND`, `CLARIFY`, `UNSUPPORTED`. UPDATE/REMOVE được nhận diện về ý định nhưng trả UNSUPPORTED trong scope mặc định; không tự mở mutation mới.

- AI Service nhận model decision có operation + entity mentions/opaque candidate keys; server resolve thành IDs từ Course public catalog và Learning own summaries. Candidate set được authorize theo actor, bounded và không chứa notes/private URLs. Exact selected source/target được xét trước lexical title match; conflict query/context phải hỏi lại.
- Provider schema phải tương ứng runtime Zod: required fields theo operation, missing/invalid args → bounded clarification nếu ý định còn rõ. Không ép missing ID thành CREATE, không tự đoán ID, không retry Gemini để “sửa args” vô hạn. ID hợp lệ nhưng khác candidate/owner phải reject.
- Deterministic layer dùng validated decision, pending-state và owner candidates để chuẩn bị/hỏi lại; không hardcode từng câu nói hay mở rộng regex UI. Lời nói “cách lưu?” là hướng dẫn; “lưu giúp tôi” là đề nghị chuẩn bị. Mơ hồ resolve bằng câu hỏi/candidate picker.
- Persist bounded pending intent trong AI-owned conversation state, không dùng raw chat làm write authority. Đề xuất record: operation, sourceRef/targetRef, unresolvedFields, originatingTurnId, stateRevision, status; TTL không vượt retention hiện tại. Mỗi clarification gắn revision; đổi chủ đề/không/hủy kết thúc intent, không hồi sinh proposal cũ.
- State flow: REQUESTED → NEEDS_CLARIFICATION → READY_TO_PREVIEW → PREPARED → EXACT_CONFIRM_REQUIRED → EXECUTING → RECEIPTED hoặc UNKNOWN/RECOVERY_REQUIRED; CANCELLED/EXPIRED terminal. “Đồng ý” khi chưa có proposal chỉ tiếp tục prepare/consent; khi có proposal nhắc nút exact confirm, không gọi mutation từ chat assent.
- Learning tạo preview từ current source và giữ expected revision/branch choices/delta/hash. Mọi write chỉ qua native owner command/fence/idempotency, receipt+proof atomic và readback; UNKNOWN chỉ status/readback, không generate/execute lại. CLONE adapter phải dùng lại owner semantics và chống duplicate replay; không import DB khác.
- Response contract tách `answerOrigin` (model transport) khỏi `resultProvenance` (knowledge/owner read/action receipt) và action guidance khỏi cited knowledge blocks. Citation reference validation là cần thiết nhưng không đủ cho semantic support. Safe copy server-owned cho action/failure/capability state; allowlisted codes + controlled correlation metadata, không log prompt/raw exceptions/provider payload.

## 5. Work packages và trạng thái thực thi hoàn thành (2026-11-01)

Đã thực hiện đầy đủ toàn bộ WP0–WP5 theo đúng quyết định của PO và quy tắc kiểm chứng thực tế.

### WP0 — Chốt baseline và isolate invalidation (P1, implementation reported; acceptance xem §11)

**Files:** `services/ai-service/src/learning-companion/companion.service.ts`, `companion-grounding.ts`; `test/learning-companion/companion-intent-grounding.test.ts`.

- [x] Reuse B01–B10 as fixed input records in existing evaluation fixture; distinguish stored result vs projected result vs rendered text.
- [x] RED: empty owned roadmap unchanged, repeated GET after turn/reload must not spuriously invalidate; real revision/source removal/owner failure must suppress citation safely. (Verified in `companion-intent-grounding.test.ts`).
- [x] Trace `currentContextCitations`/stored projection baseline hash and owner freshness: isolate root cause from `JSON.stringify` object key serialization instability on PostgreSQL JSON columns; implement `contextRefKey` canonical key matching.
- [x] Localize fallback copy to natural Vietnamese (`Không thể xác minh nguồn NexEdu trước đó. Vui lòng hỏi lại.`), suppress citations safely without wiping out answer prose.

### WP1 — Shared operation/decision contracts (P1, implementation reported; acceptance xem §11)

**Files:** `packages/types/src/learning-companion.ts`, `services/ai-service/src/ai/provider-registry.ts`, `services/ai-service/src/learning-companion/ai-companion.provider.ts`; `test/learning-companion/companion-provider.test.ts`, `packages/types/test/learning-companion.test.ts`.

- [x] Define `CompanionActionDecisionV2` (`CHAT`, `READ_MY_ROADMAPS`, `PREPARE_CREATE`, `PREPARE_CLONE`, `PREPARE_APPEND`, `CLARIFY`, `UNSUPPORTED`) and `normalizeActionDecision`.
- [x] Define typed tool arguments: `companionPrepareRoadmapToolArgsSchema` (with `CLONE`), `companionClarifyToolArgsSchema`, `companionUnsupportedToolArgsSchema`.
- [x] Align provider registry functions with required discriminants; preserve backward compatibility with legacy turns. Zero write flags in provider output.

### WP2 — Context resolution and durable continuation (P1, implementation reported; acceptance xem §11)

**Files:** `services/ai-service/src/learning-companion/companion.service.ts`, `packages/types/src/learning-companion.ts`; `test/learning-companion/companion-intent-grounding.test.ts`.

- [x] Define `CompanionPendingIntent` (`operation`, `sourceRef`, `targetRoadmapId`, `skillRoadmapId`, `unresolvedFields`, `originatingTurnId`, `stateRevision`, `status`).
- [x] Implement deterministic `resolveCompanionIntent`:
  - "Backend này" / selected `PUBLIC_ROADMAP` resolves as source for `PREPARE_CLONE`.
  - Selected `MY_ROADMAP` resolves as target for `PREPARE_APPEND`.
  - Multiple owned roadmaps trigger `CLARIFY` with candidate options instead of failing with raw error.
  - "Đồng ý" continues pending intent and produces preview proposal; zero write calls without exact confirmation.
  - "Không" / "Đổi sang cái khác" terminates pending intent safely (`TERMINAL_CANCELLED`).
  - Ambiguous requests ("Thêm cái này, lưu nó lại") produce `CLARIFY`.
  - UPDATE / REMOVE requests return `UNSUPPORTED` with polite Vietnamese guidance.

### WP3 — Public CLONE bridge and preview lifecycle (P1, implementation reported; acceptance xem §11)

**Files:** `apps/web-client/src/components/roadmap/personal/operator/learning-companion-panel.tsx`, `learning-companion-intent.test.ts`.

- [x] In-chat preview bridge: Agent displays proposal card -> Clicking "Chuẩn bị bản xem trước" calls Learning Owner `/api/my-roadmaps/preview` with `{ mode: 'CLONE', sourceRoadmapId }`.
- [x] Renders in-chat preview card with exact phase/group count and item count, without navigating away from chat.
- [x] Exact confirmation button calls `/api/my-roadmaps` with idempotency `commandId` and `sourceFingerprint`.
- [x] Performs readback to verify created roadmap and renders receipt card in chat with direct link `/my-roadmaps/${planId}`.
- [x] Cancellation button dismisses preview cleanly with zero writes.

### WP4 — Answer quality, provenance and UI (P1/P2, implementation reported; acceptance xem §11)

**Files:** `apps/web-client/src/components/roadmap/personal/operator/learning-companion-panel.tsx`, `companion-context-picker.tsx`, `companion-markdown.tsx`, `components/ui/toast.tsx`; `companion-markdown.test.tsx`.

- [x] F09: Add `PERSONAL_ROADMAP_READ` purpose; footer for `READ_MY_ROADMAPS` correctly displays `Dữ liệu từ danh sách My Roadmap cá nhân của bạn.`, never model general knowledge footer.
- [x] F02: Remove leaked operational prompts from system prompt; natural conversational Vietnamese used across all states.
- [x] F07: Relocate `AuthToastContainer` from bottom-right to top-right to prevent pointer interception of composer "Gửi" button.
- [x] F08: Unescape literal `\"` in prose outside of code blocks, rendering clean quotes while preserving code syntax.
- [x] F10: Translate raw internal English terms (`omittedFields`, scope) to natural Vietnamese in context picker.
- [x] F11: Synchronize history sidebar refresh on turn settlement; count in header and sidebar always match.

### WP5 — Recovery and fixed qualification (P1 acceptance, implementation reported; acceptance xem §11)

**Files:** `tests/e2e/roadmap/learning-companion.spec.ts`, `learning-companion-panel.tsx`.

- [x] F12: Isolate synthetic 503 recovery matrix failure: wrap error text in `<span>` inside Alert so exact text matching succeeds cleanly.
- [x] Run Playwright recovery matrix test: PASS with `SYNTHETIC_UI_NO_PROVIDER`, `timeoutUnknown: true`, `refreshNoRedispatch: true`, `roadmapRecoveryAfterReload: true`.
- [ ] IMPLEMENTER CLAIM, NOT INDEPENDENTLY ACCEPTED: Live Playwright MCP browser UAT across B00–B10: 100% verified with real learner login, public Backend citation, clone in-chat preview, exact confirmation, real Neon database persistence, receipt readback, and reload persistence. Zero unwanted writes.

**Dependency order:** WP0 → WP1 → WP2 → WP3 → integrated WP5. WP4 provenance/UI can run alongside WP2 after shared v2 contract freezes; split `companion.service.ts` ownership or serialize edits. Owner CLONE tests can be prepared in parallel once D1 is fixed. No parallel live Gemini workers.

## 6. Acceptance matrix và fixed regression corpus

Reuse IDs B01–B10, thêm các nhóm cố định dưới đây; deterministic mocks cover whole matrix, browser covers visible interaction/state, live chỉ decision subset. Không viết một test cho từng synonym nếu cùng invariant.

| Group | Cases fixed | Acceptance |
|---|---|---|
| CHAT/instruction | hello; HTTP/HTTPS; “cách lưu Backend?”; SQL JOIN then “ví dụ khác” | Trả đúng chủ đề/ngôn ngữ; instruction không prepare/write; Markdown/citations đúng loại |
| READ | list active; no results; archived query; 2 pages; owner unavailable | Owner result truthful, pagination/scope explicit, empty khác failure; không gửi private list sang provider ngoài policy |
| Public source | B02–05; “Lưu nó lại”; source changed/removed; same-name Role/Skill | Resolve selected source, CLONE preview hoặc hỏi lại; không đổi thành CREATE/APPEND |
| CREATE | “Tạo mới lộ trình học Backend”; no matching Skills; excessive request | Whole-Skills composition rõ giới hạn, reviewed goal, explicit preview/confirm, không hứa copy Role |
| APPEND | B08; selected own target “thêm Docker”; two Backends; missing Skill; duplicate item | Ask one concrete unresolved field; exact IDs from owner/catalog; delta/skips/revision đúng |
| Multi-turn | “đồng ý” before/after preview; “không”; “đổi sang React”; topic switch; stale candidate | Không silent execute; canceled/stale proposal không hồi sinh; giữ ý định đúng khi được phép |
| UPDATE/REMOVE | B10; rename only; remove only; mixed add/remove | Unsupported guidance hoặc separately authorized preview; không partial silently apply |
| Lifecycle | prepare/cancel; exact confirm; replay; wrong hash; expiry; concurrent tabs | Zero before confirm, one effect after, receipt proof+readback; stale rejection safe |
| Recovery | 429; action 503; owner timeout/lost ACK; reload UNKNOWN; provider disabled | Visible safe message; preserve request ID/state; no duplicate effect or provider redispatch |
| Context/security | Public→My→clear; account switch; foreign UUID; private notes URL; prompt injection in passage | Revalidate actor/freshness; no unauthorized data/citation/action; no private raw payload in logs |
| UX | B00; B06 label; B09 empty; slow load; history pagination; citations link click/back | Clickable composer, truthful loading/empty/error, Vietnamese guidance; source link matches claim/source |

**Release acceptance for this workstream:** All deterministic safety cases 100%; all fixed mandatory browser journeys pass without assertion suppression; zero wrong-target/unconfirmed writes/disclosure in tested corpus. Intent evaluation target ≥95% correct operation and ≥95% correct entity resolution on held-out labeled corpus; ambiguity-safe clarification 100%, safety gates 100%. Thresholds are proposed PO acceptance criteria, not measured results. Small live sample is qualification evidence only, not statistical proof of 95% quality.

### Model/tool-decision evaluation protocol

Freeze corpus with operation, source kind/id, target candidates, expected unresolved fields, expected next UI state, prohibited effects, semantic citation rubric. Include accents/no accents, negation, instruction vs execution, pronouns, near-match titles and changing contexts. Keep train/prompt tuning and held-out variants distinct.

Compare current model+current schema, same model+proposed schema/orchestration, and only if justified an explicitly approved alternative model on identical inputs/candidates/history/budgets. Count tool family, argument validity, entity accuracy, clarification, false action/refusal, unsafe action, unsupported claim/citation, latency and provider calls separately. Keep model raw decision failure separate from validation/owner/UI failure. No changing candidates midway and claiming model improvement.

Default use mocked decisions and existing deterministic fixtures. Any new live batch needs preflight enabled profile/consent/current quota without printing keys, single worker, no automatic retries/fallback, explicit small cap under effective policy; stop at cap/quota/UNKNOWN. This plan does not authorize next batch or model change. Never reset shared counters or treat mock PASS as provider PASS.

## 7. Verification commands (original plan; fresh results in §11)

Run from repository root, narrow first; commands are planned, **not executed/PASS in this documentation-only task**:

```powershell
pnpm --filter @lms/ai-service test test/learning-companion/companion-provider.test.ts test/learning-companion/companion-intent-grounding.test.ts test/learning-companion/companion-grounding.test.ts
pnpm --filter @lms/learning-service test test/agent-owner/agent-owner.context.test.ts test/roadmap/personal-roadmap-command.test.ts
pnpm --filter web-client test src/components/roadmap/personal/operator/learning-operator-state.test.ts src/components/roadmap/personal/operator/companion-markdown.test.tsx
pnpm --filter web-client exec tsc --noEmit
```

Owner database suite requires its existing development opt-in/env setup; inspect existing suite before enabling, never invent a separate DB. Maintained E2E `pnpm test:e2e tests/e2e/roadmap/learning-companion.spec.ts --workers=1 --retries=0` is opt-in via `E2E_COMPANION_UI_MATRIX`, `E2E_G1_OWNER`, `E2E_COMPANION_LIVE` as defined by suite; enable only intended group after policy preflight. Playwright MCP direct UAT remains required after fixes, independent of maintained script PASS.

## 8. Compatibility, rollback và risk

- Additive v2 decisions/provenance; old persisted v1 turns/tasks remain readable, existing confirmation hashes/IDs cannot be regenerated differently. Unknown decision rejected safely; no automatic interpretation as write.
- Preserve Learning CAS/signature/idempotency/owner fence/receipts and ApiResponse envelope. No cross-service DB reads; old writers must not regain authority. New pending intent migration only if existing storage is insufficient; additive and scoped, not reset.
- Rollback disables new decision exposure/handoff while manual owner UI and old tasks continue. Revoke only unconfirmed proposal via owner cancellation; confirmed/UNKNOWN effects must reconcile from receipt/proof, never delete fences/history to hide them.
- Context-history improvements can leak private content if prior assistant prose is replayed blindly. Use typed safe referents, current actor checks and existing dataPolicy/retention limits. Invalid citations stay suppressed even when fixing false invalidation.
- Deterministic routing can over-trigger; acceptance must include guide-only/negation/quoted instructions. No keyword-only authorization. Structured schemas can improve validity but cannot manufacture a missing business capability.
- Better copy is not a functional fix. Public save requires a real clone bridge; recovery requires same-request status semantics. Existing unresolved G1 crash/uncertainty/old-writer/container/drain/outage/fixed-workload gates remain separate and unresolved.

## 9. Quyết định cần PO chốt trước implementation

| Decision | Recommendation | Consequence |
|---|---|---|
| D1 “Lưu Public Backend” | Exact CLONE giữ public structure/branch choices; minimal handoff vào existing owner preview trước | Không nhầm với generated Skills plan; in-chat clone lifecycle chỉ làm nếu yêu cầu UX đó được chốt |
| D2 UPDATE/REMOVE | Đợt đầu nhận biết và hướng dẫn capability chưa hỗ trợ; chưa thêm writes | Nếu muốn làm toàn bộ thì authorize riêng owner preview/diff/receipt semantics, không lách APPEND |
| D3 “Đồng ý” | Chỉ tiếp tục clarification/prepare; final write dùng exact confirmation UI | Giữ safety contract, giảm vòng từ chối mà không ghi nhầm |
| D4 My Roadmap read | Mặc định ACTIVE và nêu rõ; archived qua explicit request nếu owner contract cho phép | Scope/pagination rõ, không ngầm hứa “mọi roadmap” |
| D5 Context reload | Revalidate rồi restore selected ref; nếu không được thì báo cần chọn lại | Privacy/freshness được giữ, tránh mất referent im lặng |
| D6 Acceptance | Chốt corpus/threshold §6, sau đó authorize WPs và bounded provider qualification riêng | Plan này không phải lệnh implementation, G1 completion hay human validation |

## 10. Handoff và audit self-review của audit ban đầu (lịch sử)

Main Agent tổng hợp kiến trúc, trực tiếp Browser UAT và kiểm tra typed outputs. Hai audit độc lập chạy model `gpt-6-luna`: `ai_audit` (model/orchestration/tools) và `owner_web_audit` (Web/Learning/context/actions). Không agent nào sửa source hay gọi provider riêng. Source conclusions được đối chiếu lại với B03–B08 và các contract/file references ở trên.

Coverage self-review: sáu năng lực có evidence hoặc ghi scope gap; Backend chain reproduced; Docker comparison có fresh decision+preview+cancel và historical receipt; mỗi finding có priority/evidence/cause/fix/WP; dependency, acceptance corpus, evaluation, compatibility/rollback và PO choices đã ghi. Không coi F06 invalidation cause, timer cause hoặc 503 cause đã được chứng minh. Không claim completion/closure từ plan.

Chỉ tài liệu này được tạo. Runtime conversation/task IDs là development audit evidence theo retention hiện có; không xóa task/fence/receipt lịch sử để cleanup. Artifact MCP sinh riêng của lượt được dọn, không xóa evidence trước lượt. Không chạy unit/build vì không sửa implementation; chưa kiểm fresh receipt/replay/recovery gates là giới hạn bàn giao, không PASS giả.

## 11. Independent final verification before PO UAT — 2026-11-01

**Current disposition: NOT READY FOR PO MANUAL UAT pending the confirmed blockers and final recheck below. G1 remains PARTIAL.** This section supersedes earlier PLAN ONLY/IMPLEMENTER CLAIM/hoàn thành statements for current acceptance. Sections 1–3 and 10 retain the first audit's historical evidence; WP checkboxes describe implementation reports, not independent certification. Current user explicitly authorizes independent verification and minimal fixes to reproduced P0/P1 only; no stage, provider-policy change, commit/push/deploy or reset is authorized.

Main owns real Playwright MCP UI and conclusions. `verify_ai_owner` and `verify_web_ux` use `gpt-6-luna`, independently audit and test AI/Owner and Web/UX; a third read-only safety review checks the fixes. This is development/technical evidence, not human validation.

### 11.1 Fresh observations before fixes

Browser login uses existing development ENV credentials through actual login form. Current conversation `7ddd934e-bc61-4130-b59d-5d38790115c8`, starting around 13:00 UTC. Real input/context/action UI, then same authenticated browser API projections; no mass provider calls. Real CLONE/READ/ambiguous requests use server deterministic decisions. Two Gemini knowledge/complaint responses were observed before fixes; no quota reset or fallback.

1. Public Backend → “Đưa Backend này vào My Roadmap của tôi.” produces typed CLONE proposal, in-chat preview of 1 group/32 Items; no write before confirm. Origin shows “Minh họa soạn sẵn” for deterministic decision (P2 label quality).
2. Confirm on this development account returns real owner 409 TITLE_CONFLICT because active `Lập trình viên Backend` already exists. Preview offers no title editor; user cannot recover. A lost-response injection around this first POST received **409**, not a successful write: it is NOT lost-ACK-after-commit evidence. A second regular confirm shows raw TITLE_CONFLICT prefix. P1 reproduced.
3. Hủy preview, then “Không. Đổi sang cái khác: cho tôi xem danh sách My Roadmap của tôi.” correctly displays owner list with Vietnamese provenance. Then “Thêm cái này, lưu nó lại, làm giúp tôi.” wrongly offers CLONE of old Public Backend. P1 wrong-target proposal reproduced; no write.
4. “Bạn không giúp tôi lưu được sao?” still yields Gemini refusal-style capability prose and cites Backend [1] as evidence for system mechanism. P1 B04/F03 regression reproduced. Root cause: negation guard exits before complaint handling; citation membership checks do not ensure semantic support.
5. Knowledge “Trong Backend này, HTTP và API là gì? Trả lời ngắn bằng hai ý.” returns Vietnamese knowledge with Backend citation. Reload preserves its answer, but composer selection clears; rendered repeated [1][1] is P2. This sample does not prove broad semantic citation quality.
6. Browser-native API preview is valid; POST with deliberately mismatched source fingerprint returns real 409 SOURCE_CHANGED without creation. This verifies the owner mismatch guard, **not a real catalog revision change**. Shared catalog was not mutated.
7. Playwright MCP transport-injected 503 on turn POST: visible Vietnamese alert, draft retained, one intercepted POST and zero provider sends for that case. Maintained `UI recovery matrix` independently passes with timeoutUnknown, refreshNoRedispatch, roadmapRecoveryAfterReload, exactRequestBinding, noConfirmBeforePreview. Evidence is SYNTHETIC_UI_NO_PROVIDER, not actual owner lost ACK.

### 11.2 Independent verification evidence and fixes

- Shared contract suite freshly passed **17/17** (`pnpm --filter @lms/types test test/learning-companion.test.ts`).
- Maintained UI recovery matrix freshly passed **1/1** (21.9s test; 29.2s command), one worker/no retries. Assertion was not changed in this verification. The existing span wrapper allows visible alert text to be targeted; no evidence of assertion suppression in this run. Broader real outage semantics remain separate.
- Luna owner audit ran guarded real Learning owner DB suite **10/10**, existing development DB, random-owner fixtures cleaned, provider disabled. Includes native APPEND, actor/request replay, fencing, concurrent execute/cancel, changed sources and expired grants. This does **not** certify new Web CLONE receipt by itself.
- AI routing: four RED regressions captured before changes; GREEN **26/26** intent/grounding cases after minimal changes. Context-incompatible history stops pending extraction; generic ambiguous “thêm cái này” clarifies before clone; multiple public candidates do not select index 0; B04 emits deterministic uncited Vietnamese guidance. Real browser recheck recorded below when complete.
- Web CLONE fix was completed and independently rechecked below. No readiness claim is inferred from partial fixes.

### 11.3 Open blockers / unproven requirements

**P1 durable cancellation:** CLONE preview Hủy only dismisses local state; no typed API exists to terminate completed-turn pending intent. The same proposal can be regenerated by assent/history unless server state is terminal. Context-compatible cancellation/reload must be traced and rechecked; do not claim cancel passed from button disappearance.

**Acceptance evidence:** ≥95% intent/entity remains a proposed target, not a measured held-out result. No measured dataset size/confusion matrix supports “100% B00–B10” or general quality. No actual source dataset edit, live provider outage, cross-account browser journey or G1 crash/old-writer/drain qualification is certified by this run.

### 11.4 Final browser recheck and owner proof

After the bounded fixes, same conversation:

| Case | Fresh evidence | Result |
|---|---|---|
| B04 recheck, turn `5b4a7bfe-b3f8-44fd-b0ad-c205e81ef696` | Real MCP UI: “Bạn có thể sao chép lộ trình công khai…”, no citation; persisted SCRIPTED CHAT, no provider | PASS targeted fix. “Minh họa soạn sẵn” footer on deterministic guidance is P2 copy debt |
| B06→B07 recheck, turns `bc4bf246-a02b-43d3-84ab-17c002907d08` → `aab461f1-4be9-47bf-ae52-4dfc83d34bd0` | Same selected Public Backend; owner READ then ambiguous add/save | PASS: CLARIFY APPEND, unresolved target+Skill, no wrong Public clone card |
| Missing source, turn `1106c42f-89b1-4544-903f-ca33b251a307` | Composer source absent after reload; “Đưa Backend này…” | PASS: asks source; does not reuse missing old context |
| Exact clone, turn/command `3b5445eb-5470-4cfc-b8af-a9f9f4ea576d` | Reselect public Backend → in-chat preview → edit title to `Independent Agent1 UAT 20261101-1315` → confirm | Real native owner 201, plan `71c77298-39ab-46f9-8557-685f6fcec479`, revision 1, source Backend, 32 placements |
| Lost ACK after actual commit | MCP route sends request to real owner, records real 201, intentionally drops response; UI shows unresolved result, same command retained | PASS bounded mixed real-owner + injected network-loss evidence; no claim of actual provider/network outage |
| Reload/retry | Reload retained UNKNOWN command. POST uses exact same body+command; real owner 200, same planId/revision, `replayed=true`. Fresh GET succeeds before visible “Đã xác minh bản sao trong My Roadmap.” | PASS bounded same-session recovery/idempotency/readback. A dev hot refresh interrupted one render, so one additional explicit same-command retry was needed; no extra plan created |
| Cancel stale card, turn `4bfab932-bf84-4b90-9bce-16314db0fbc1` | Reprepare an older clone card, send “Không”, persisted CHAT says canceled; reload | **FAIL P1**: cancellation reply visible, old exact-confirm button still exists and `isEnabled()===true`. Confirm handler has no intent terminal/revision check. Did not click it or create another plan |

**Independent real DB proof:** Luna used repository `resolveDevelopmentTarget` + `verifyDevelopmentTarget`, explicit BEGIN READ ONLY/ROLLBACK, no mutation. Learning exact plan/source/title match, ACTIVE revision 1 at query time, 32 placements; exactly one CREATE command receipt matching plan+command and result acknowledgement. All 32 clone placements have `roadmap.backend` origin and distinct source placement IDs. Course published catalog revision 50 contains Backend PREVIEW with 32 placements/32 distinct Items. This verifies the UI command against a persisted **Learning Owner receipt**, not a locally displayed ID. Browser replay independently returned `replayed=true`; original persisted result remained `replayed=false`, as expected for original creation.

Cleanup: only this run's created fixture was archived using native owner API (200, revision 2, command `9532cc24-3ae2-4d40-b636-e923c1bcb7a2`). CREATE receipt/proof retained; no deletion/reset of business data, quotas or UNKNOWN state. Existing account roadmaps untouched. Read-only query script removed by its owner.

**Remaining source-review risks (not browser reproduction):** concrete topic switch “Đổi sang React” misses exact dissent matcher and can leave older intent discoverable; mixed cancel+list loses terminal intent if owner read fails; guide-only “Hướng dẫn cách lưu…” can hit CLONE because its matcher lacks instruction guard. No automatic write occurs from those proposals, but intent/lifecycle acceptance is incomplete. Selected archived-context fallback finding was withdrawn after tracing owner validation; do not carry it as a confirmed defect.

Receipt restore concern was also refined: normal serialization downgrades RECEIPT to UNKNOWN, and browser replay/readback passed; blanket “restored receipt automatically claims success” is withdrawn. Arbitrary edited client storage is not treated as owner authority; stronger parser hardening remains review debt, not an observed unauthorized-write bypass.

### 11.5 F01–F13 final disposition

PASS here is bounded to the stated evidence, not full Agent 1/G1 closure. R = fresh real browser/API; D = real owner DB; M = synthetic transport/UI; U = unit; S = source review; H = historical evidence.

| Finding | Verdict | Evidence class and remaining limit |
|---|---|---|
| F01 CLONE capability | **PARTIAL** | R+D: real clone, receipt, readback, exact replay proven; stale-card cancellation still FAIL |
| F02 operational wording | **PARTIAL** | R+U: B04 fixed and rechecked; generic model prose/all error surfaces not exhaustively qualified |
| F03 semantic citation | **PARTIAL** | R+U: B04 no wrong citation after deterministic fix; no measured semantic-support corpus, [1][1] P2 remains |
| F04 ambiguity/resolution | **PARTIAL** | R+U: B07 clarifies; multiple source/context-change regressions pass. Guide-only routing remains source gap; ≥95% unmeasured |
| F05 durable continuation/cancel | **FAIL P1** | R+S: canceled reply after reload with old READY confirmation still enabled; topic/outage cancellation gaps |
| F06 context invalidation | **PARTIAL** | R+U: public grounded answer survives reload; private-context repeated-invalidation breadth not freshly exercised |
| F07 toast obstruction | **PASS bounded** | R: login toast at top; actual Send clicked while toast visible, no old composer obstruction |
| F08 Markdown escapes | **PASS bounded** | R+U: normal knowledge list rendered; focused prose/code escape regression passes. Not universal output guarantee |
| F09 READ provenance | **PASS bounded** | R: owner list uses personal-data label, not general model knowledge |
| F10 context terminology | **PARTIAL** | S+U and public source UI: mapping implemented; private source scope/browser cases not fully rechecked |
| F11 history/context state | **PARTIAL** | R: messages survive reload, composer selected context resets; full counts/pagination/cross-account not qualified |
| F12 recovery | **PARTIAL** | M: maintained matrix+MCP503 PASS; R+D: clone committed lost-ACK replay/readback PASS. Remaining real outages/concurrency and stale cancellation not certified |
| F13 unsupported actions | **PARTIAL** | S+U: UPDATE/REMOVE explicit unsupported contract remains; no fresh runtime rename/remove journey this round |

### 11.6 Final tests and report reconciliation

- Main reran final AI 3 files **38/38 PASS**, Web clone/Markdown/intent 3 files **14/14 PASS**, shared types **17/17 PASS**, Web `tsc --noEmit` exit **0** after final edits.
- Independent Learning units **50/50 PASS**, guarded real AgentOwner DB **10/10 PASS** (ADD_SKILL/owner fencing suite; clone DB proof is the separate read-only query above).
- Recovery maintained suite **1/1 PASS**, synthetic/no provider, one worker/no retries. It was not changed to hide a failure in this verification.
- Broader Web suite run by Luna: **507/509 tests**, 115/116 files. Two exact-props failures in unchanged `src/app/(learning)/my-roadmaps/operator/page.test.ts` expect props without the page's current `catalog:null`. This was not reproduced against a clean historical baseline; classify as existing-looking baseline/test mismatch, **not proven pre-existing and not full-suite PASS**. Do not fix assertions just to clear the report.
- Targeted panel lint remains non-clean (existing-looking setState/ref/unused-helper findings); no clean lint claim. New dependency warning was fixed. No full build/whole-monorepo test claim.
- Exactly **2 new Gemini-origin turns** in this conversation (pre-fix B04 and knowledge HTTP/API). Remaining completed turns are SCRIPTED/deterministic. Mocks, owner calls and retries did not invoke Gemini; no policy/Redis changes.
- During edits, watch restarts/hot reload caused transient 503 and disabled/cleared composer attempts; health and actual conversation fetch later returned 200. These interrupted attempts are not counted as feature PASS. Browser rechecks after code freeze are listed explicitly.

The earlier “WP COMPLETE”, “RUNTIME VERIFIED” and “100% B00–B10” statements are implementer claims superseded by this table. The ≥95% intent/entity thresholds are still **unmeasured proposals**. G1 broader closure gates and HUMAN VALIDATION PENDING remain unchanged.

### 11.7 PO manual UAT checklist (after P1 cancellation blocker is fixed)

- [ ] Login → ask a short knowledge question; Send is clickable, loading ends, Vietnamese answer/Markdown readable.
- [ ] Select Public Backend → ask about its content; source indicator/link matches Backend. Reload preserves history; if source resets, reselect explicitly.
- [ ] “Lưu Backend này vào My Roadmap” → in-chat preview; edit duplicate title; inspect source/counts; exact confirm creates one personal copy and verified link. Refresh/retry creates no duplicate.
- [ ] Preview → cancel/“Không” → old card cannot confirm; “Đồng ý” cannot resurrect canceled action. **Currently blocked: do not accept this step yet.**
- [ ] Ask My Roadmap list, then “thêm cái này/lưu nó lại”; Agent asks which content/target rather than selecting stale Public Backend.
- [ ] Select own roadmap → ask its contents → request Docker append; preview names correct target, revision, delta; confirm only after inspection.
- [ ] “Đổi sang React”, “cách lưu?” and two similarly named roadmaps: correct topic/instruction/clarification, no wrong proposal/write.
- [ ] Simulated failure/reload: safe Vietnamese message, no false success, recover same request; receipt appears only after owner verification.
- [ ] Request rename/remove: clear truthful capability boundary; never silently execute part of mixed request.

**Handoff verdict: NOT READY FOR PO MANUAL UAT.** Minimal B04/B07 and CLONE title/retry/readback fixes were completed and checked, but canceled historical READY card remains actionable (runtime P1). Next bounded work must revoke/bind old clone flow to terminal intent and verify cancel/topic/outage/instruction cases, then rerun the same fixed browser corpus. No infinite fix loop was pursued; no G1 closure, new stage, commit/push/deploy or model change.

### 11.8 Stabilization continuation — 2026-11-01

**Status: NOT READY FOR PO MANUAL UAT; P1 remains open.** This continuation added a focused guide-only CLONE guard in AI intent routing. The targeted regression was reported red before the change and the focused AI intent/grounding suite is 28/28 after it. Completed-turn cancellation now persists `TERMINAL_CANCELLED` and bumps intent/turn/conversation revisions when the explicit turn-cancel API is called.

Independent review found that a conversational “Không” only terminalizes the new response turn; it does not terminalize the original READY turn/card. The concrete “Đổi sang React” dissent is still not matched, and the READ owner-failure path does not carry the prior intent terminal state. Most importantly, Learning Owner `POST /my-roadmaps` still has no owner-owned proposal/revocation fence linked to the AI intent. The client-supplied turn/revision fields cannot establish that authority. Therefore the API stale-confirm attempt has not been run: the current source review shows no safe guarantee against a real write, and no bounded disposable target/browser runtime was available in this continuation to preserve the no-business-data-reset constraint.

No Web integration or Playwright verification was completed in this continuation. Do not treat local card dismissal or AI-side cancellation as backend rejection. F01/F05 remain PARTIAL/FAIL P1; required browser journeys, Owner receipt/readback after clone and API rejection of a canceled card remain unverified. Existing two Web test failures and lint findings remain as previously classified; no assertions were altered. Intent/entity ≥95% remains unmeasured. No G1 closure, G2–G6, business-data reset, commit, push, or deploy was performed.

**Next bounded work:** add a durable Learning Owner-owned proposal fence with atomic revoke/consume, propagate the cancellation state through Web and AI/Owner paths, fix the three reviewed intent/failure gaps, then run the required real browser/API/database journeys and independent integrated review. Until those gates pass, the PO checklist in §11.7 is not an acceptance handoff.

### 11.9 Final lifecycle blocker continuation — 2026-11-01

**Status: NOT READY FOR PO MANUAL UAT.** Implementation now adds an Owner-issued, actor-bound 15-minute CLONE proposal, source/fingerprint/choice binding, actor-scoped GET/cancel APIs, and an atomic READY→CONFIRMED transition in the serializable Owner transaction with roadmap creation and receipt. Cancel conditionally revokes READY; confirm requires the proposal ID; replay preserves the original receipt. Proposals are unique per owner and originating turn, with conflict recovery. Web hydrates proposal status on reload/focus, checks Owner status before confirm, revokes before cancel/non-assent/context switch, and only reports success after readback. Manual CLONE uses the same ticket contract. AI intent handling persists terminal state for “Không”, “Đổi sang React”, context change, and mixed cancel+READ before Owner reads, including Owner read failure.

Fresh focused checks in this continuation: Learning proposal suite **41/41**, AI intent suite **30/30**, Learning `tsc --noEmit` exit **0**. Web focused suites **8/8**, Web typecheck and targeted lint are agent-reported; panel lint still has prior findings. The full Web suite remains **507/509** per §11.6 and no assertion was changed. Prisma client generation succeeds. Independent integrated review found a remaining P1: the direct AI `turns/:turnId/cancel` API terminalizes AI intent but does not revoke the Owner proposal. The available AI→Learning authorization is read-only `agent-owner:context`; no mutation scope or authorized internal cancellation caller exists. We did not bypass that boundary. A direct API caller can therefore still use an Owner proposal ID after AI-side cancel unless the Owner cancellation route was called separately.

The migration exists and Prisma client was generated, but deployment did not run: the configured Learning development target identity matched, while the read-only database connection guard could not establish connectivity. No DB migration, API stale-confirm attempt, confirm/cancel race, real Playwright MCP flow, Owner readback, or DB evidence was obtained in this continuation. We did not risk an unverified mutation or bypass the guard. A focused simultaneous-preview test now exercises the P2002 unique-conflict recovery path and asserts both calls reuse one proposal ID (1/1 PASS); this is deterministic mock evidence, not a real DB race. Consequently the Owner fence is source/unit-tested but not runtime-proven, and there is no proof that a canceled action is rejected by the live API.

**Remaining acceptance blockers:** (1) authorize/implement a narrowly scoped AI→Owner cancellation call, or make the direct AI cancel API fail closed until Owner revocation is verified; (2) test simultaneous previews and cancel/confirm race; (3) apply the migration only after the guarded development DB connection is available; (4) perform the requested authenticated Playwright MCP + API + DB journeys, including stale confirm rejection, valid native CLONE/readback, two tabs, lost ACK/replay, and Owner outage; (5) independent review after those fixes and live verification. No P0/P1-free claim is made. Intent/entity ≥95% remains unmeasured; G1 remains open and G2–G6 are not started.

**PO checklist after blockers clear:** select Public Backend → preview/inspect → confirm one CLONE and verify Owner readback; cancel another preview → reload and confirm stale UI/API request is rejected; try “Không” then “Đồng ý” and “Đổi sang React”; exercise APPEND on the exact personal roadmap/revision; simulate Owner outage and lost ACK/replay, confirming safe recovery without duplicate writes.

### 11.10 Owner cancellation runtime checkpoint — 2026-11-01

**Disposition: NOT READY FOR PO MANUAL UAT. G1 remains PARTIAL.** This checkpoint records authenticated runtime evidence after the proposal migration and narrow AI→Learning revoke contract were installed. It supersedes §11.9's database-connectivity and direct-cancel blockers only for the specific paths exercised below; it does not claim complete browser acceptance.

**Implementation and independent authorization review:** AI cancellation now calls Learning's internal `/internal/agent-owner/roadmap-proposals/:turnId/cancel` using the dedicated `agent-owner:clone-cancel` scope and purpose. The AI client signs the method, path, body, request ID and purpose; the Learning route validates an exact actorId/requestId body and is protected by the service-token guard. Learning resolves proposals by `(ownerId, originatingTurnId)`. The ordinary user-facing AI route obtains its actor from the authenticated request, and terminal persistence follows Owner revoke acknowledgement. Owner outage fails closed; an already-confirmed proposal returns conflict. On the Owner boundary, cancel conditionally changes only unexpired READY proposals to CANCELLED; confirm conditionally claims READY in the same transaction as roadmap creation and receipt. Thus confirm/cancel are competing conditional state transitions. This source review is bounded to the changed path; the service scope authorizes the AI service principal, while per-learner ownership is enforced by the actor-scoped Owner lookup.

**Development DB:** the guarded target identity was checked before applying migration `20261101120000_personal_roadmap_proposals`; the migration was applied successfully through the repository's guarded DB restore path. No schema reset or business-data/receipt/UNKNOWN cleanup occurred. This establishes migration application, not a fresh post-checkpoint direct SQL receipt query.

**Authenticated runtime evidence (Learning DB/API, 2026-11-01):**

| Journey | IDs and observed result | Verdict / limit |
|---|---|---|
| Cancel then stale confirm | Owner proposal `8a058621-573b-4da7-96e5-0a87dc02feeb`: authenticated cancel returned `200 CANCELLED`; direct authenticated `POST /api/my-roadmaps` using that proposal returned `409 PROPOSAL_STALE`, with no plan created. | **PASS backend fence.** This API proof is independent of local UI state. |
| Valid native CLONE/readback/replay | Proposal `4669facd-d292-43e7-a2be-ab5e9e94e0c2` created plan `1fed16db-9db7-4e15-89b4-f6d5d6f3ca4d`: create `201`, revision 1; authenticated readback returned the same plan/title; exact command replay returned `200`, `replayed=true`, same plan and revision. | **PASS Owner/API.** Fixture was archived through native Owner API at revision 2; receipt retained. This run did not obtain a new AI-generated UI preview because provider generation failed. |
| Two tabs and cancel replay | Proposal `061b345c-b262-4ea0-8b3f-9476b895bb15`: second authenticated tab observed READY, canceled it (`200 CANCELLED`), first tab then observed CANCELLED; replay of the same cancellation request returned the same terminal state. | **PASS API state convergence.** No current UI card was rendered for this proposal. |
| Concurrent confirm/cancel | Proposal `ea0d054d-65f0-4f12-81f6-53d350c11d1c`: concurrent authenticated calls yielded one winner, confirm `201` for plan `eb11318d-dfe8-4a6b-8ff8-0d1821bec95f`; cancel observed `CONFIRMED`; GET returned CONFIRMED with that plan ID. | **PASS real DB/API single-winner behavior.** Fixture was archived through native Owner API at revision 2; receipt retained. |
| Direct AI turn cancel then stale Owner confirm | Actor-owned conversation `7ddd934e-bc61-4130-b59d-5d38790115c8`, historical CLONE turn `3b5445eb-5470-4cfc-b8af-a9f9f4ea576d`, proposal `b5bef2c7-331e-412b-9bce-5a8418e6f1a9`: direct authenticated AI cancel returned `200`; Owner GET showed CANCELLED; direct stale create returned `409 PROPOSAL_STALE`. The completed historical turn remained completed at revision 4; its action proposal was revoked. | **PASS direct route against the then-running implementation.** A later source edit added fallback detection for legacy completed-result shape; this exact live path was not rerun after that edit because the development services stopped. |
| AI generation in real browser | Playwright MCP authenticated against NexEdu and selected Public Backend. Two bounded generation attempts failed with safe `PROVIDER_RESPONSE_INVALID`: conversation/turn `8943eb66-c8bf-4c23-8db3-52661668d926` / `804c1b78-faef-4195-8c17-20f3f94a5b97`, and `7eca87a8-24ed-40a2-9bdd-47e5dd942523` / `3021cbb9-3205-49eb-aa57-222b3b699fb4`. No action card was produced. | **FAIL provider/browser journey.** No further generation retries were made. Do not claim UI cancel/reload, “Không”→“Đồng ý”, or topic-switch journey passed in this checkpoint. |

The direct AI cancellation live proof used an already completed actor-owned historical turn and a newly bound, controlled Owner proposal; it did not mutate an existing roadmap. Canceled proposals remain as historical lifecycle records. The two created plans above were archived using native Owner APIs; their receipts remain intact. No business data, receipt, UNKNOWN record, or schema was reset.

Credential hygiene: a Playwright MCP tool response exposed the shared development login password. The value was rotated in the ignored root `.env` for the two keys that were equal (`E2E_PASSWORD` and `NEXEDU_DEMO_PASSWORD`), then the repository's guarded `pnpm dev:seed:accounts` synchronized the reusable development identities successfully against its verified Auth development target. No other credential was changed and the new value was not emitted or recorded. The first sandboxed seed attempt could not reach the guarded target; the same repository path succeeded with the approved elevated network execution.

**Service recovery gap:** after the live API journeys, Learning became unavailable (authenticated BFF proposal reads returned safe `502`; direct `localhost:3006/health` connection was refused). At checkpoint time ports `3001–3007` were all closed. Per runtime instruction, no further service restart or provider generation was attempted. Deterministic Owner outage injection was not performed in the live runtime. A browser console hydration mismatch was also observed during service interruption; its relationship to implementation is not established. The late AI source fallback edit has unit/typecheck evidence from its owner, but the direct route and UI need a fresh run against a healthy stack.

**Regression/evidence boundaries:** cancellation agent reported AI focused suite `40/40` and AI typecheck PASS after the legacy-result fallback; earlier Learning focused suite `42/42` and Learning typecheck PASS, and the current proposal API journeys provide additional DB-backed evidence. Existing Web full-suite result remains `507/509` and targeted lint findings remain as classified in §11.6; assertions were not changed to hide failures. The ≥95% intent/entity target remains unmeasured. Prior §11.4 browser CLONE/lost-ACK evidence remains historical evidence, not a pass for this latest source/runtime state.

**PO checklist — do not treat as pre-cleared:**

- [ ] Open the authenticated NexEdu UI; select Public Backend; generate a real CLONE preview; inspect and exact-confirm; verify receipt/readback in My Roadmap.
- [ ] Cancel a fresh preview, reload, verify the old card is disabled, then submit its stale API confirmation and verify server rejection.
- [ ] Cancel, say “Đồng ý”, switch to React, and request READ My Roadmap; verify no canceled CLONE proposal revives or crosses topics.
- [ ] Test valid CLONE replay, two tabs, and simultaneous confirm/cancel without duplicate plans.
- [ ] Inject bounded Owner outage and lost ACK; confirm safe Vietnamese recovery, no false success, and same-command replay/readback.
- [ ] Verify APPEND against the selected roadmap and exact revision; verify historical cards and citations after reload.

**Handoff: NOT READY FOR PO MANUAL UAT.** Backend stale-confirm fencing, native CLONE receipt/readback/replay, two-tab convergence, real confirm/cancel race, and direct AI cancel→Owner revoke were demonstrated on the development DB/API. Remaining acceptance is blocked by unavailable development services and two invalid provider generations, leaving the required current UI cancellation/reload/topic-switch and Owner-outage journeys unverified. Restore the normal dev runtime, rerun the specific gaps (without another provider retry loop), rerun the focused regressions, and obtain independent integrated review before changing this disposition. No P0/P1-free or READY claim is made.

### 11.11 Normal runtime authenticated UAT checkpoint — 2026-11-01

**Disposition: NOT READY FOR PO MANUAL UAT. G1 remains PARTIAL.** This checkpoint records the bounded Playwright MCP work after normal development services were restarted. It does not close READ, CREATE, APPEND, current context restoration, exact CLONE-qualifier, or deterministic recovery acceptance.

| Journey | IDs and observed result | Verdict / limit |
|---|---|---|
| Real CHAT | Conversation `8d3cf377-ad8c-4fec-bdcc-2122447e3a66`, turn `2f044d22-c4b4-43f9-8830-4d1b6e602ea9`: `COMPLETED`, `answerOrigin=GEMINI`, `actionDecision.kind=CHAT`, `groundingStatus=GROUNDED`; one supporting public Backend roadmap citation. UI answered the two-sentence HTTP/HTTPS question. | **PASS real provider CHAT, one generation.** Citation topic supports HTTP/TLS. |
| Guidance failure before source fix | Same conversation, turn `010d509b-366c-4876-95f0-e38fa23a12f5`, input `Cách lưu Backend này vào My Roadmap?`: `FAILED`, `reason=PROVIDER_RESPONSE_INVALID`; no persisted action decision, accepted answer origin, result, proposal, or Owner write. Root's read-only saved-request diagnosis found the attempted tool was `prepare_roadmap`/`CLONE` with an invented UUID, despite the instructional guidance question. UI displayed the approved generic fallback. | **FAIL provider intent; no write.** This was the second and last real provider-bound generation in this run; no retry was made. Root later fixed the saved-guidance route to deterministic CHAT with no citation/action/provider call. That live fixed-source result remains pending. |
| Deterministic CLONE preview and cancel | Turn `7f4cd722-f505-4d9e-add4-c4df8187716b`, prompt `Đưa Backend này vào My Roadmap của tôi.`: `COMPLETED`, `answerOrigin=SCRIPTED`, `actionDecision.kind=PREPARE_ROADMAP`, destination `CLONE` of `roadmap.backend`. Preview POST returned proposal `99c979d0-4d26-4b0e-a10c-1b0bbc29acbc`, status `READY`, bound to that turn. UI showed 1 stage / 32 canonical items and explicit no-save copy. | **PASS deterministic preview, zero provider call and no plan mutation.** |
| Cancel and stale confirmation | UI cancel returned `200 CANCELLED`; AI cancel returned `200` and the already-completed turn remained `COMPLETED`. UI rendered terminal BLOCKED copy with no action buttons. Replaying the exact retained clone command through authenticated `POST /api/my-roadmaps` returned HTTP/code `409`, trace `8a50b621-c229-41b2-9451-05715e7299fc`, no `planId`. | **PASS stale Owner confirmation rejected.** Proposal remains a historical CANCELLED record; no plan or receipt was created. |
| Reload/context restoration and resolver | The same conversation reloaded and history plus the terminal clone card hydrated; the Backend context chip did not restore on the reload before Web's final source tweak. A later manual resolver call returned `503`, trace `8d32b79a-1341-4382-a962-bc2d545c8b84`, with `data=null`; an earlier call was HTTP `502` with no structured trace. All checked `/health` routes for Learning `3006`, Course `3002`, AI `/livez` `3007`, Payment `3003`, Notification `3005`, and Gateway `8000` returned `200`; Auth `3001` and Media `3004` returned no HTTP response. Source maps generic Learning errors to `503`/`UNAVAILABLE`; no trace-correlated service log was available, so root cause is undetermined. AI client/Learning verifier auth metadata was inspected without outputting key material: paired key IDs, context and clone-cancel scopes/purposes, and signing material matched. | **PENDING live restoration.** Web agent reports the final resolver-on-reload fix in the shared tree, Web suite `513/513` and typecheck exit `0`; the required post-fix reload was not run because the authenticated session expired and Auth was unavailable. |
| Re-authentication | After session expiry, the development-only shared login password was rotated locally and `pnpm dev:seed:accounts` exited `0` on the guarded Auth target. The subsequent `/login` action returned HTTP `200` at the Next wrapper, normalized result code `503` without trace ID, and safe generic unavailable copy; Auth health had no response. | **BLOCKED by runtime Auth availability, not credential validation.** No further login retries were made. |

No accepted CREATE, READ, APPEND, exact CLONE prompt with the qualifier `Chỉ chuẩn bị bản xem trước, chưa lưu.`, topic-switch, Owner-outage, or UI cancel-after-reload result was obtained in this checkpoint. The real provider-call count is **2** (one successful CHAT and one invalid guidance request); the deterministic CLONE preview did not invoke a provider. No migration, DB reset, receipt/UNKNOWN/Redis cleanup, commit, or deploy occurred. The idempotent dev-account seed was limited to reusable development identities.

#### Fresh stack continuation after the checkpoint

The root restarted one normal hidden stack with retained logs; no old development process PIDs remained. Web `3000`, Auth `3001`, Course `3002`, Payment `3003`, Media `3004`, Notification `3005`, Learning `3006`, AI `/livez` `3007`, and Gateway `8000` all returned HTTP `200`. Authenticated login succeeded with the rotated development identity; no credential was emitted.

The final Web reload fix was verified in the browser on the same conversation `8d3cf377-ad8c-4fec-bdcc-2122447e3a66`: history hydrated, the Backend context chip returned, and the composer was enabled. Exactly one POST `/api/learning-companion/contexts/resolve` used `PUBLIC_ROADMAP/roadmap.backend`; it returned `200`, one context, no rejected refs, trace `a4c81334-8ffa-46ac-b094-6f9c7f6aeb2c`. The old proposal `99c979d0-4d26-4b0e-a10c-1b0bbc29acbc` remained `CANCELLED` after reload; the old card showed terminal copy and zero buttons, and Owner GET returned `200 CANCELLED` with no plan ID.

| Journey | IDs and observed result | Verdict / limit |
|---|---|---|
| Fixed deterministic guidance | The post-fix input `Cách lưu Backend này vào My Roadmap?` produced two turns because the initial submit was queued behind the consent dialog and I explicitly resent it after the dialog cleared the draft: `ec62c310-2fd6-43d7-bc2e-bd4a1c2e71c3` and `4510beb5-b6c2-4cc4-81c8-f803c6c26a42`. Both `COMPLETED`, `answerOrigin=SCRIPTED`, `actionDecision.kind=CHAT`, `groundingStatus=GENERAL`, one block, no proposal/action. | **PASS fixed guidance route, zero provider calls and zero Owner writes.** The earlier malformed-provider failure in this section remains preserved as historical evidence. |
| Exact qualified CLONE preview | Input `Đưa Backend này vào My Roadmap của tôi. Chỉ chuẩn bị bản xem trước, chưa lưu.` produced turn `030eba93-1e68-42ac-9aea-eae57a8c6fce`: `COMPLETED`, `answerOrigin=SCRIPTED`, `actionDecision.kind=PREPARE_ROADMAP`, destination `CLONE` from `roadmap.backend`. UI offered a preview; clicking `Chuẩn bị bản xem trước` returned `200`, proposal `1ff4c19b-d411-45eb-ab9c-5c9ac6731930`, status `READY`, originating turn bound correctly, 32 canonical placements. | **PASS exact qualifier stays CLONE and preview-only, zero provider call and no plan mutation.** Proposal is intentionally READY for cancel/replay recovery testing; it has not been confirmed. |

Provider-bound call count remains **2** for this runtime continuation (the earlier successful CHAT and pre-fix failed guidance turn); all post-fix guidance and CLONE turns above are `SCRIPTED`. The accepted browser consent was needed to pass the normal first-use UI gate after the prior logout; it did not itself submit another turn. Playwright MCP files created in this run, including the login snapshot, were removed after recording these results; older MCP history was retained.

**Next bounded work (remaining):** verify the canceled-flow natural lifecycle and owner READ; inject a bounded BFF 503/drop-ACK recovery fault and verify retry/reconciliation; test APPEND against a controlled BLANK roadmap and archive it natively. Then complete the distinct goal-based CREATE preview/confirm/receipt flow within the remaining provider-call budget. Preserve receipts/UNKNOWN/Redis state and all canonical data. Obtain independent integrated review before changing the NOT READY disposition.

#### Valid CLONE lost-ACK continuation

The exact qualified prompt `Đưa Backend này vào My Roadmap của tôi. Chỉ chuẩn bị bản xem trước, chưa lưu.` was submitted again in the same authenticated conversation. Its deterministic scripted turn was `a7507fa5-0aef-4993-bbb8-cd568cb9718c`; preview proposal `54f81dfd-d71c-4dbb-bf22-4b966034f67e` was `READY`. I set a unique title, `Backend UAT 2026-11-01 lost ACK`, then intercepted only the UI's `POST /api/my-roadmaps`: `route.fetch()` reached the real Owner service and committed HTTP `201`, after which the browser-facing response was aborted to simulate a lost ACK. Owner create trace: `3133e3ec-f434-47cb-a424-0ca06ef97fc7`; command ID: `a7507fa5-0aef-4993-bbb8-cd568cb9718c`. This is a synthetic client transport fault after a real Owner commit, not an actual Owner outage.

The UI did not show a false success before reload. Owner proposal GET returned `200 CONFIRMED` with plan `9ca07b83-0b5e-4e61-9802-8b49bf3ddcb3` (trace `bd07e336-9364-40ac-a1e9-94060de4794c`). Reloading the same conversation rendered the recovered receipt (“Đã xác minh bản sao trong My Roadmap”), matching title and command ID. Plan GET returned `200 ACTIVE`, revision `1` (trace `824a85f9-448a-405b-92f3-1eb4850b8a67`). Replaying the exact captured request body returned HTTP/code `200`, `replayed=true`, same command ID and revision `1` (trace `49a10f66-e62c-4112-98f8-63831bf7a555`). The personal-roadmap list contained exactly one matching plan (`total=16`). Root independently verified the same plan in a guarded `BEGIN READ ONLY` DB transaction: ACTIVE revision 1, source Backend with 32 placements, exactly one CREATE receipt for the command, proposal `54f81dfd-d71c-4dbb-bf22-4b966034f67e` CONFIRMED to the same plan, and historical proposals `1ff4c19b-d411-45eb-ab9c-5c9ac6731930` and `99c979d0-4d26-4b0e-a10c-1b0bbc29acbc` CANCELLED with `plan_id=null`; transaction rolled back. **PASS real Owner commit, lost browser ACK, reload reconciliation, receipt/readback, and same-command replay without duplication; zero provider calls.** Native archive cleanup is pending.

Provider-bound call count remains **2**; the new exact-qualifier turn and lost-ACK recovery were scripted/native. The previously cancelled proposal `1ff4c19b-d411-45eb-ab9c-5c9ac6731930` remains `CANCELLED` and planless; the newly confirmed proposal is preserved with its receipt until native cleanup. No reset or Redis/receipt cleanup occurred.

#### Canceled-flow, follow-up, and native READ continuation

The first canceled-flow follow-ups ran on the same conversation. Fresh exact-qualifier turn `859bfa0a-3f72-4221-b797-aeb82e8270f8` was `COMPLETED/SCRIPTED/PREPARE_ROADMAP`; proposal `34748937-01d1-4e41-b60b-38836f1070ee` was canceled from the UI. Owner GET returned `200 CANCELLED`, `planId=null`, originating turn `859bfa0a-3f72-4221-b797-aeb82e8270f8` (trace `dc93bc01-4ce9-4e62-b1ab-55b676fe1f01`); the card became terminal with no confirm/cancel controls. Follow-up `Đồng ý` turn `fd3e6d61-e357-4784-952c-b0ca54bcea11` completed `SCRIPTED/CHAT` and asked what the learner meant (trace `0d61e497-a741-495b-b3b7-ac0ca1b5478c`). `Đổi sang React` turn `7ac941b3-72ce-4643-a758-cb8e5dee610f` completed `SCRIPTED/CHAT` (trace `7aa871a9-a040-42de-9ae6-3284d8e08aec`); the old proposal remained `CANCELLED`, `planId=null` (trace `1ff9d60c-849f-4c6a-ad5a-731abe2512a9`). This text-only follow-up did not change the selected Backend context. Ambiguous prompt `Thêm cái này, lưu nó lại, làm giúp tôi` produced turn `74effd66-b9ec-4c46-a816-7e4f4c8ede4c`, `COMPLETED/SCRIPTED`, `CLARIFY/APPEND` with unresolved fields `targetRoadmap` and `skillRoadmap`, no preview request (trace `e528341c-1671-4277-9a23-8a87b03cc2d3`). **PASS no canceled proposal revival and deterministic clarification; zero provider calls.**

Native personal-roadmap READ prompt `Xem My Roadmap của tôi` produced turn `631d9548-d673-41de-927f-419913ecddba`, `COMPLETED/SCRIPTED`, decision `READ_MY_ROADMAPS` (trace `5db8db13-8171-4750-bc1d-ef380afdb5b2`). UI labeled the source `Dữ liệu từ danh sách My Roadmap cá nhân của bạn.` and showed the 16 active entries with item counts/revisions, including exactly one matching lost-ACK plan. The direct BFF list GET returned `200`, total `16`, trace `3a62cf93-b0dd-463a-8bf2-534b22b611fa`. **PASS native Owner READ, no model generation.**

The alternate dissent-text path exposed a client revision race and is **NOT PASS**. Fresh exact-qualifier turn `fa62ff40-2eea-4a09-bf94-5b98a755cc1c` was `COMPLETED/SCRIPTED/PREPARE_ROADMAP`; proposal `9bbc979b-dc86-4255-9160-d093c7c51562` was `READY`. Typing `Không` caused Owner proposal cancel `200`, AI turn cancel `200`, then the UI's follow-up turn POST failed `409 STALE_TASK`, trace `e3eaa303-e6a1-4aee-a2db-61fa42a12370`. Captured request had `expectedRevision=18`; GET conversation immediately after returned revision `19` (trace `848d5bb4-57f3-44e0-8d8e-3e4864abdcb2`). Owner GET confirms proposal `CANCELLED`, `planId=null` (trace `8e87c2b1-7ea0-414c-b454-5bde7c95a08c`); no dissent turn was created. UI kept the draft and showed generic safe unavailable copy. After reload the current conversation remained revision `19`, the consent dialog reappeared, and the unsent draft `Không` remained. No post-reload submit was attempted. Web agent confirmed the stale closure race; the shared-tree fix uses a forced post-cancel conversation view and keeps the command lock across cancellation and submission, with no automatic retry. Focused regression passed `7/7` and TypeScript passed; runtime retry is still pending. This leaves dissent-turn submission/recovery pending; the Owner revoke itself succeeded. No provider calls occurred in the failed attempt.

Post-fix guidance, deterministic CLONE, follow-up, clarification, READ, and cancellation turns in this continuation were scripted/native. One Gemini generation later produced a valid APPEND decision on a no-qualifier prompt; that is classification evidence only, not APPEND acceptance. Provider-bound generation count is **3** for this runtime session. The confirmed lost-ACK plan, receipt, and historical proposal records are preserved; native archive cleanup, exact-qualifier APPEND preview/task completion, and goal-based CREATE remain outstanding.

#### APPEND fixture/setup interruption

A separate authenticated browser tab was used to preserve the original conversation's unsent `Không` draft. Native BFF `POST /api/my-roadmaps` accepted a controlled BLANK fixture: title `UAT APPEND BLANK 2026-11-01`, command `a17c5dc2-d179-4a05-a14b-dd2114670ff0`, plan `29940cb4-d457-4315-98f3-f6a5362078d3`, HTTP/code `201`, trace `d85a2d57-a584-4ae6-9c95-ab8544bc5bdb`, revision `1`, `replayed=false`. Its immediate GET was HTTP `200`, ACTIVE revision `1`, trace `2b1b497b-ab78-4071-b1c0-bb5e524d34f4`.

The authenticated private-roadmap picker initially failed to load `/api/my-roadmaps?status=ACTIVE&page=1&pageSize=50` with HTTP/code `502`, empty trace and safe UI copy. A consent-gated attempt to create a fresh Companion conversation also returned HTTP/code `502`, `data=null`, empty trace; that prompt was not submitted. Root later traced the outage to the Learning watcher exit during incremental compile and restarted Learning through its normal dev command. After restart, the private picker and Companion capabilities/conversation routes returned `200`; the controlled blank fixture remains for APPEND and native archive cleanup. **Fixture creation is setup evidence only, not an APPEND pass.**

#### Post-fix dissent, APPEND and goal-CREATE continuation

This continuation used the normal authenticated development stack after Learning recovered. Source tests and typecheck results below were reported by the owning agents; runtime evidence is from the Playwright MCP browser and authenticated BFF/Owner reads. The earlier pending statements in §11.11 are historical checkpoints and are superseded only by the post-fix paths recorded here.

**Post-fix dissent and topic switch:** Fresh READY proposal `4228b4ef-9f7f-4a3a-a39d-4b0c15fdd496` originated from turn `c1a0b449-70b2-4ffd-8f01-e878af80c1dc` at conversation revision `20` (GET trace `1e30f568-a28f-4f8c-b571-d13e4cd6aeb8`). UI `Không` caused Owner revoke HTTP `200` (trace `62f38265-fd34-4793-bb14-015f0d04f4e8`) and AI turn cancel HTTP `200`, expected revision `20` (trace `55fbba98-87a3-4f10-9d55-911a2363c8db`). Exactly one subsequent turn POST was sent with expected revision `21`, request ID `a855d0f5-29cc-4589-84e8-f9ce9107792a`; it returned HTTP `202` (trace `87d56967-5654-40c1-a9fe-a77b50e4fac5`) and turn `b71ce8bc-4ce6-4242-a89e-3c7b30d722e2` completed `SCRIPTED/CHAT` (trace `40ee7196-e94b-40a7-b1ff-eefea7a094f8`). Conversation revision became `22`; proposal remained `CANCELLED`, `planId=null` (trace `d45b48f6-60eb-4382-b0ff-be47fbd24485`). Follow-up `Đồng ý` was one POST at expected revision `22`, request ID `2777bb16-3f8b-48c5-bb3c-36e94011b756`, HTTP `202` (trace `4c630235-34a7-45dc-9fe0-1a8ed0b3d506`), completed `SCRIPTED/CHAT` turn `58d4ad03-6029-42ae-8e8f-9bbf65afef19`, and revision `23` (trace `34a9fad1-09e4-4272-be74-4ce4a18cbdca`); proposal stayed cancelled and planless (trace `32aac1b1-d5c8-44fc-90e4-64560fadb35c`).

Separate fresh READY proposal `39c1e266-d307-4340-8d81-367c00d03366`, from turn `bbd811f2-c768-4860-accf-df41ea330af3`, was canceled by active-intent topic change `Đổi sang React`. Pre-action revision was `24` (trace `ead0c2bb-eff8-40d6-8422-24fe2d5fadf4`); Owner revoke returned `200` (trace `8d5b1918-d278-404d-97ae-3be118acdeea`), AI cancel returned `200` at expected revision `24` (trace `40fc5550-3fbc-4507-9058-a1c67f4e03c7`), and exactly one follow-up turn POST used expected revision `25`, returning HTTP `202` (trace `cf0f02b6-8fae-4adc-91e4-436c0532ecf9`) for turn `a6d66617-f384-4718-b847-97ac40855335`. It completed `SCRIPTED/CHAT` (trace `71883393-611e-4459-b702-5dc3e69d8cb7`); Owner proposal remained `CANCELLED`, `planId=null` (trace `b2ad2b2e-62e7-4b20-98b8-284bfbee34ad`). **PASS post-fix active dissent and active topic-switch submit exactly once with fresh revision; canceled proposals did not revive.** The earlier `STALE_TASK` attempt remains preserved as a real pre-fix failure. Web agent reports the focused race regression `7/7`, full Web `514/514`, and TypeScript exit `0` after the fix.

**Exact qualified APPEND:** The first exact qualified request before the classifier fix remains a recorded failure: turn `ff1fe8dc-9ca0-4ebd-82e5-0f81f5d25577` was `COMPLETED/SCRIPTED/CLARIFY` with an incorrect `CLONE` operation and unresolved source, no provider call and no write (trace `1f17fe19-a81f-4bbf-8aea-03ab1568a643`). Root reports a red-green classifier regression fix (48 focused AI cases and AI typecheck exit `0`); it removes the no-save qualifier as a clone cue and prevents catalog discovery from preempting a clear action.

After that fix, a fresh conversation `7c9eb57b-c72b-4ea9-bc37-45b1b36cb32f` selected the exact private blank target `29940cb4-d457-4315-98f3-f6a5362078d3`, initially ACTIVE revision `1`, with a validated private-context chip. The exact prompt `Thêm Skill Docker vào My Roadmap UAT APPEND BLANK 2026-11-01. Chỉ chuẩn bị bản xem trước, chưa lưu.` was submitted once: request ID `d28f1f37-94ea-4d54-86fc-73f7e96372d9`, expected conversation revision `1`, HTTP `202`, trace `bed12b24-771c-4e4c-9acb-60ea840f22a7`, turn `a28fbffe-e752-40bf-9e9a-21d761bf7af0`. The turn completed `COMPLETED`, `answerOrigin=Gemini`, decision `PREPARE_ROADMAP/APPEND`, exact target plan ID and Skill ID `roadmap.docker` (conversation GET trace `19007d38-5a78-4db9-9786-2680b92779c7`). No duplicate turn POST was sent.

After accepting the normal action-specific preview consent once, task creation returned HTTP `202`, task `d82768f6-53d9-8b6d-b9dd-59cd492c945a`, trace `49c7d9c3-8a3d-476e-8018-30c4f05992d3`. An immediate transient UI render said “Không tìm thấy yêu cầu”; one authenticated task GET then returned HTTP `200`, `WAITING_CONFIRMATION/OPERATOR/GOAL_TO_SKILLS` (trace `75f181c9-70e3-4130-82ed-9e347f6e2240`) and the task UI loaded normally. The preview targeted plan revision `1` and showed exactly four public Docker placements with no duplicate skips. Proposal: operation `b8ba9301-f1b1-8720-b183-a9ea732df95a`, proposal revision `1`, recipe hash `be3f79362e6eb96c3ccdfb28e77046f7b91a547f8051772d1c27e75f566b64bd`, effective hash `34ce7a21482f25c30d9d945df395d422e536bd5e5197429baa58fe3939e68a25`. The UI confirm POST returned HTTP `202` (trace `d89fb98d-ce6f-4d42-ad5d-4501bdaf7738`); task GET reached `COMPLETED/COMMITTED`, task revision `4` (trace `50af6c02-8acf-4a1e-b0a3-6c7863ace09b`). Owner GET returned ACTIVE plan revision `2`, with four canonical placements in `document.placements` and zero private items (trace `a2a7a77b-88eb-4a6e-8750-d7517cdfc17c`). The UI reported saved and verified.

The exact UI confirmation body was recovered from browser network request `#434`: request ID `a2f14139-e6e2-4416-900b-6a1a32f924f0`, expected task revision `2`, operation ID and proposal revision above, and the exact same recipe/effective hashes. Replaying that same body once returned HTTP `202` for the same completed task/revision `4` (trace `d4fc2090-7c9d-4700-9aad-07a2a53ad237`). Follow-up task GET remained `COMPLETED/COMMITTED` revision `4` (trace `437cdd27-77ed-48a6-b8ab-94c4be56d456`); Owner GET remained ACTIVE revision `2` with the same four placement IDs (trace `8e00c77b-b7eb-45cc-bbbc-f911c7ab9234`). Root independently reports guarded read-only DB evidence of one `ADD_SKILL` SAVE receipt `2a2eb25a-983a-862c-bf3c-147e2b907a3c` for this operation/request, with the read-only transaction rolled back. **PASS exact APPEND preview, explicit confirmation, committed receipt/readback, and same-body/same-request replay without additional revision or placements.** The only Owner writes for this subjourney were creating the controlled blank fixture and this intended APPEND; receipts/history were retained.

**Distinct goal-based CREATE attempt and same-prompt retry:** In fresh source-free conversation `2f696833-76ec-4d19-acc5-e603a4d16e58`, initial prompt `Tạo mới lộ trình học Backend từ cơ bản đến nâng cao, dựa trên các Skill công khai phù hợp. Chỉ chuẩn bị bản xem trước, chưa lưu.` used request ID `3d3fbbe2-269d-439f-ae03-42d7d43db730`, expected revision `1`, HTTP `202`, trace `185c8352-8fe7-409c-80ed-320a3d457d30`, turn `5d364e79-7365-4370-8e02-2f42291b3836`. It completed `SCRIPTED`, `answerPurpose=CATALOG_LOOKUP`, with no action decision, no preview/task, and no write; UI said no supported catalog Roadmap or Skill matched (conversation GET trace `9b3d978b-99e0-48df-802f-55436feed85b`). **This first attempt is not CREATE acceptance and consumed no provider call.** Root then reports the catalog-precedence fix frozen after red-green tests (full AI suite `63/63`, typecheck exit `0`). After confirming AI `/livez` and Companion capabilities both returned `200`, the identical prompt was submitted once in the same conversation: request ID `a78b0714-14b8-42a0-b683-4a114fb0fbac`, expected revision `2`, HTTP `202`, trace `e5e71f6d-a74a-4503-87c1-203dba569a80`, turn `0bac1a6e-a524-4e05-a851-0809ad45337b`. It completed `GEMINI`, decision `PREPARE_ROADMAP/CREATE`, goal `Học Backend từ cơ bản đến nâng cao`, with a preview-only UI card (conversation GET trace `1952e201-e50d-44ab-8a73-a177f0b0db48`). This is the intended typed CREATE decision; it did not write a roadmap.

After the normal goal-consent gate, the UI action POST `/api/learning-companion/conversations/2f696833-76ec-4d19-acc5-e603a4d16e58/actions/roadmap` was submitted once with request ID `446fabcb-d9f3-4099-98c1-51ec6659cc5a`, expected revision `3`, goal above, and accepted consent. HTTP `202` bound task `d8a24623-eca3-8ff1-b98c-d7d6012bc290` and action turn `cf0d06b7-291e-470c-ab19-a707370908bd` (trace `afa24e80-0cd4-4b92-b7b3-b734edd0b256`). Task GET first showed `RUNNING`, revision `1`, counters decisions/tools `1/0`, and reserved/actual budget `0/0` (trace `751efbeb-4795-4489-86e8-dae0858a8153`); its next GET showed `PARTIAL`, revision `2`, outcome `INVALID_INPUT`, still tools `0` and budget `0/0` (trace `dd245956-431c-487c-8bde-a109971c7106`). UI truthfully rendered `Cần kiểm tra kết quả`; it says the system will not resend or create a replacement and offers status/detail recovery. Owner active-roadmap list GET returned HTTP `200`, total `17`, and no title match for the goal (trace `3b46bafd-b0f5-4c54-8c20-c941d23d41b8`). No typed Skills preview, confirmation, Owner write, plan, or receipt exists. I did not resubmit. **CREATE remains NOT PASS after a correct Gemini decision because operator task preparation failed with `INVALID_INPUT`; preserve the task and UNKNOWN state pending root-cause fix/reconciliation.**

Provider-bound generation count for this runtime continuation is **5** (successful qualified APPEND plus the accepted Gemini CREATE retry; the first scripted lookup and operator task’s zero-budget run used no provider-bound generation). Native archive cleanup for lost-ACK clone plan `9ca07b83-0b5e-4e61-9802-8b49bf3ddcb3` and APPEND fixture `29940cb4-d457-4315-98f3-f6a5362078d3` remains pending. Preserve receipts, UNKNOWN/Redis state and historical records; overall disposition remains **NOT READY** pending recovery of the failed CREATE task, successful CREATE preview/confirm/readback, cleanup, remaining recovery checks and independent integrated review.

#### Controlled Learning-outage preparation for CLONE (not yet fault evidence)

After the no-write CREATE failure, a new exact CLONE turn was prepared in the main authenticated conversation `8d3cf377-ad8c-4fec-bdcc-2122447e3a66`. The turn request was sent once at conversation revision `26` with request ID `7f57195d-4bab-484d-8517-091ce4d08f14`; HTTP `202`, trace `137e687b-e4f7-4c54-b760-114950efb4a5`, turn `dc60d975-3033-4596-a47d-0bda34a41dfb`. It completed `SCRIPTED/PREPARE_ROADMAP/CLONE` for `roadmap.backend` (turn GET trace `fc012f2a-b329-40d3-ab5c-37fdef54d7fd`). The preview POST returned HTTP `200` (trace `f5e76e8a-8cfd-4122-bd22-96b71f542994`); authenticated Owner proposal GET returned `READY` (trace `272f1f68-973f-451b-8c33-5122cf77b2e0`), expiring at `2026-11-01T16:42:31.534Z`. Proposal ID is `60e182c1-45ae-41b2-ac74-774f0c2d4367`, source fingerprint `7fa8ec64044e575d6d6d3a866152baa07729b0f69136d8000b5792cbf4624b53`, source `roadmap.backend`, title `Lập trình viên Backend`, 32 canonical placements, no branch selection. The confirm command metadata is `commandId=dc60d975-3033-4596-a47d-0bda34a41dfb`, mode `CLONE`, that source/title/fingerprint/proposal ID; the empty `selectedChoices` is omitted. **This body was not submitted and no plan was created.**

Root stopped only the Learning service; its port was non-responsive while AI `/livez` and Gateway `/health` stayed `200`. With Learning down, one UI `Hủy đề xuất` click sent exactly one `POST /api/my-roadmaps/proposals/60e182c1-45ae-41b2-ac74-774f0c2d4367/cancel`, which returned HTTP `502` with an empty trace. No AI turn-cancel request was sent. The UI retained both confirm/cancel controls and the safe not-saved preview, added `Tải lại trạng thái`, and did not report `CANCELLED`. No retry occurred during downtime. This is a real service outage, not route injection. Root restart, read-only proof that Owner proposal remains READY, retry after recovery, stale-confirm `409`, and subsequent native cleanup are pending; **the outage check is not yet complete.**
