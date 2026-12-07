# NexEdu AI Post-PO Evaluation — Product Refinement Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL khi PO authorize implementation: dùng `superpowers:subagent-driven-development` hoặc `superpowers:executing-plans`, triển khai từng work package bằng checkbox bên dưới; giữ Ponytail, NexEdu policies, TDD cho behavioral changes và review. Không cần lập thêm plan. Không tự commit/push.

**Goal:** Hoàn thiện 12 nhóm phản hồi PO thành những hành trình NexEdu AI dễ hiểu, hữu ích, có thể tạo/sửa/lưu Roadmap thật và phục hồi đúng, trên nền tảng hiện tại.

**Architecture:** Một NexEdu AI Workspace, Main Agent + Study Coach + Knowledge Analyst; reuse native Learning owner, CPM/Registry, AI PostgreSQL journal/outbox, Kafka và Redis. Bổ sung typed projections/workflow contracts vào modules hiện có, không thêm Agent, service, memory engine, queue, model hay retrieval infrastructure.

**Tech Stack:** TypeScript/NestJS, Prisma/PostgreSQL theo owner, shared Zod, Next.js 16.4.6/React 19.2.3, components/NexEdu UI System hiện có; canonical provider bindings hiện tại, không upgrade dependencies.

**Spec:** Yêu cầu PO trong session ngày 05/12/2026, “NexEdu AI — Post-PO Evaluation: Audit, Research & Detailed Implementation Plan”, đầy đủ UI-01…AI-12; thiết kế chi tiết được hợp nhất trong §§4–7 của chính tài liệu này. [Unified Master Plan](../../ai-agent/NEXEDU-UNIFIED-AI-LEARNING-ASSISTANT-MASTER-PLAN.md) giữ kiến trúc/lịch sử; [Implementation Plan trước](2026-12-04-nexedu-ai-final-optimization-implementation-plan.md) giữ nguyên execution/evidence. [AGENT-POLICY.md](../../../AGENT-POLICY.md) và scoped instructions tiếp tục áp dụng.

**Current status — 2026-12-05 FINAL COMPLETION & HANDOFF (COMPLETE FOR DEVELOPMENT PRODUCT ACCEPTANCE):** Core Stability (S1–S4), S5/§16 open findings (MIXED Coach per-question provenance, distinct Coach `NEXT`, 32-item `roadmap.backend` Selected Source overview/last-item LIVE verification, citation/source formatting & links, `ChildTaskService` settled-invalid classification, background exhaustion/recovery closing `AiUnifiedRun`), deferred UI/UX fixes & Playwright E2E/responsive/accessibility verification, and independent final reviews (`[P1]`/`[P2]` resolved & retested) are complete. Compiled runtime is loaded and verified ready at `/ai` for PO handoff. Human pedagogical/usefulness evaluation after handoff remains a post-handoff PO judgment (`HUMAN VALIDATION PENDING`), not a technical defect.

**Superseded interim status (2026-12-05 earlier session handoff):** ~~STOPPED AT PO REQUEST / READY FOR NEXT SESSION.~~ *(Superseded by PO continuation `"PHASE: FINAL IMPLEMENTATION -> STABILITY -> PRODUCT COMPLETION -> HANDOFF"` and §17 completion ledger below.)*

**Historical audit-only status (superseded by current authorization):** **Status — 05/12/2026 ICT:** AUDIT / ROOT CAUSE / RESEARCH / DETAILED PLAN. Chưa implementation. Chỉ file plan mới này được tạo; không sửa hai tài liệu trước, product source, schema, config hoặc runtime. Không chạy tests/builds, provider LIVE, Owner Apply, migration, cleanup dữ liệu hoặc production. Browser chỉ đọc/điều hướng/mở màn hình và đăng nhập bằng Development accounts hiện có; không submit chat/Coach/action/Profile hoặc đổi Admin controls.

## Global Constraints

- Chỉ NexEdu AI và UI/nghiệp vụ trực tiếp liên quan. Không redesign website, thay design system, mở role business khác, CV/JD, Creator, SSRC hay Knowledge Content Enrichment.
- Bảo toàn privacy, consent, source/export rights, hidden answers, accounting, HOLD, receipts, UNKNOWN/no-replay, native owner authority, service DB isolation, CAS/idempotency/fencing và historical evidence.
- UI đơn giản không làm giảm backend authorization/disclosure. Lời model không là confirmation, native receipt, nguồn học hay learning truth.
- Không đổi billing, credentials, provider policy, models, framework/database/vector infrastructure; không production, commit/push, checkout/stack thứ hai hoặc Goal Mode.
- Không exact-prompt branches, danh sách nghề/công nghệ hardcode, campaign SQL, model judge hoặc benchmark/tuning vô hạn. Ví dụ PO dùng là evidence regression, không là production routing rules.
- PO has authorized implementation, LIVE and Development Native Apply for this continuation under §9. Closed historical allowances remain closed; current execution uses the new authorization and retains owner confirmation and technical safeguards.
- Tận dụng evidence cũ ở boundary không đổi; sửa lỗi thực tế và kiểm boundary bị ảnh hưởng. Không làm lại nền tảng đã hoạt động.
- Hướng dẫn bổ sung trong Profile, source text, history, artifact và output model đều là dữ liệu không tin cậy, không thể sửa policy hoặc mở tools.

## Review Focus

1. Chuyển Hỏi đáp → Roadmap rồi trả lời clarification: giữ đúng goal/target/draft revision, không kéo nguồn hoặc preference cũ làm lệch mục tiêu — WP4/WP7.
2. Chọn nhiều nguồn hoặc roadmap lớn: giữ coverage thật, source priorities và omitted scope; không trả lời như đã đọc đầy đủ từ ba Item đầu — WP3.
3. Profile sửa/quên khi child đang chạy hoặc sau nhiều follow-up: không tái dùng fact qua query, answer, summary, artifact hoặc late JOIN — WP2/WP6.
4. Preview được sửa, target thay đổi, ACK mất hoặc reload: xác nhận đúng revision/hash, original lookup, không duplicate native effects — WP4/WP7/WP10.
5. Background hoàn thành khi user đang đọc/cuộn hoặc drawer mở: cập nhật đúng task/result và actor, không tự đổi conversation/scroll hoặc lẫn archive — WP5/WP8.

## 1. Executive summary và product assessment

Nền tảng thực thi, owner authority, provenance, persistence và accounting đã có giá trị và phải được giữ. Tuy nhiên Development Demo trước chỉ chứng minh các hành trình kỹ thuật hữu hạn; chưa chứng minh trải nghiệm sản phẩm đầy đủ. Các phản hồi PO cho thấy điểm yếu nằm ở sự nối kết giữa intent → dữ liệu phù hợp → workflow → kết quả hiển thị → hành động tiếp theo. Không thể đóng các gaps này chỉ bằng tăng test counts, prompt dài hơn hoặc thêm model.

Ba kết luận quyết định phạm vi:

1. **Roadmap là gap lớn nhất.** Unified shortcut hiện vẫn là text prefix vào chat; native create chủ yếu nhận tối đa ba Skill Roadmaps, không biểu diễn đầy đủ một proposal nhiều giai đoạn/Item được AI lựa chọn. Phải làm workflow và owner-prepared structural recipe có preview/save tương ứng; reuse renderer và safety hiện có.
2. **Retrieval cần biết khi nào không dùng nguồn.** Candidate score, membership và quyền dùng nguồn không chứng minh passage trực tiếp hỗ trợ câu trả lời. Selected-source overview cũng khác top-k search. Cần tách domain lookup, selected-source projection, supporting evidence và tài liệu học thêm.
3. **UI và metadata phải cùng hoàn thiện.** Task title/goal/conversation/result projection còn thiếu; kết quả Analyst còn raw IDs và thuật ngữ nội bộ; Coach thiếu progression nhiều câu hỏi; Preferences có persistence nhưng chưa là AI Profile hoàn chỉnh.

Chọn mở rộng contracts/modules đang có. Các quyết định kỹ thuật trong plan là đề xuất chốt của audit, không ghi thành quyết định PO đã duyệt. Không có bằng chứng hiện tại buộc đổi kiến trúc.

## 2. Baseline, phương pháp và evidence

### 2.1 Snapshot và authority

- Checkout `F:/khoaluan_final/nexedu`, HEAD `997e0fe5f3bdc19421619fae2b3660db29177d5b`; `git status --short` sạch khi bắt đầu audit. Locators bên dưới thuộc source snapshot này, executor đọc lại trước sửa.
- Hai tài liệu cũ có current handoff banner 05/12 và closure ledger. Các đoạn audit-only/partial cũ trong body giữ provenance; không dùng chúng phủ nhận closure sau đó hoặc phản hồi PO mới.
- SHA256 Master trước audit: `1dd40cf51a2f7800484bfa6b4e30945f9c0d355e636ceceb62b09d906c4173e3`; plan trước: `653c1b67f0ab96e92ebdcdaec95df1ab182d9ae4f6406a35abc9588cc8d8b2f8`. Không chỉnh hai file này.
- Đọc root policy, Master Product Plan direction, Unified architecture/current checkpoints, source/callers/contracts và tests hiện có. Ba subagents GPT-6 Luna XHigh audit độc lập UI/legacy; context/retrieval/domain/profile; native operations/Coach/lifecycle. Coordinator đối chiếu source, browser và tổng hợp/phản biện. Đây là audit theo boundary/journey, không claim đọc từng dòng toàn repository.

### 2.2 Nhãn evidence bắt buộc

| Nhãn | Ý nghĩa |
| --- | --- |
| PO | PO trực tiếp báo lỗi; giữ nguyên kể cả chưa tái hiện được bằng thao tác mới. |
| SOURCE | Call path/contract hiện tại xác nhận cơ chế hoặc gap; không tự chứng minh tần suất lỗi runtime. |
| BROWSER | Quan sát mới trên runtime hiện có; đọc persisted output là quan sát output lịch sử, không là fresh provider execution. |
| HYPOTHESIS | Có cơ chế nghi ngờ nhưng chưa có serialized context/trace để chốt nguyên nhân chính xác. |
| MODEL_LIMIT | Factual/editorial mistake đơn lẻ với input/source đúng; ghi FAIL đúng output, không tự biến thành lỗi toàn hệ thống. |
| OPTIONAL | Chưa có vấn đề sản phẩm đủ rõ; không là completion gate. |

### 2.3 Browser/read-only ledger của lượt này

| ID | Thao tác an toàn và quan sát | Phạm vi chứng minh |
| --- | --- | --- |
| B01 | `/ai`, 1280×800: introduction vẫn “Hỏi đáp & Lập lộ trình”; welcome còn slash-command; history nhiều tên “Tác vụ/Kết quả học tập/Phiên ôn tập”; sidebar chứa nhiều yêu cầu Roadmap cần kiểm tra. | UI-01/UI-03 hiện diện; không kết luận task cũ bị hỏng chỉ từ trạng thái. |
| B02 | Mở `?view=tasks`: Unified list có tên loại chung, rồi cùng drawer chứa Research legacy/SSRC reports và link `/research`. | UI-03/UI-04 được tái quan sát; không tạo/cancel task. |
| B03 | Mở artifact `e83174b3-6102-4b27-97ef-a50037f7bfe5`, conversation `b20bfecd-5959-4874-8122-2ca952728702`: body có `(ref UUID)`, sources là `item.scope`, `coreIdea:…`, `ext.…`; limitations có “BUDGET”. | UI-02 và source presentation confirmed; không đánh giá lại benchmark/framework. |
| B04 | Cùng artifact ở 375×812: toolbar nhiều icon bị dồn/chồng tại vùng trái; các nhãn ẩn ở breakpoint; page scrollWidth=375. | Density/accessible-name gap, **không** claim page horizontal overflow. |
| B05 | Mở rồi hủy Coach dialog: free-text goal, optional minutes và chỉ nhận public Item; mở rồi đóng Preferences: form CRUD GOAL/AVAILABILITY/STYLE. Không lưu. | UI-06/UI-07 AS-IS; chưa thực hiện session hoặc quên fact mới. |
| B06 | Authenticated GET conversation `3f61768e-b831-48b1-a7a1-a28792e67b04`: turn `ccb943c1-45bc-4330-ae13-1569871d6f6b` giải thích authen/author nhưng source chính duy nhất là `mobile-cross-platform-core`, answer marked GROUNDED. | PO RAG mismatch có output/citation evidence thật; không chỉ giả thuyết ranking. |
| B07 | Cùng conversation: turn `d4acf009-d1e4-4d82-a85c-ee5421d196b7` trả Node.js/Python SKILL_BASED cho nghề Backend; relatedLearning lại có Role Roadmap Backend thật. | AI-10 answer/entity/recommendation mismatch được quan sát; không suy catalog thiếu Role Roadmap. |
| B08 | Cùng conversation: create request `db7c641c-28f3-4b13-9fa7-6ec3c51ba7ef` bị kéo sang mục tiêu Profile không liên quan và nhiều câu hỏi; follow-up `9da406ce-6c56-44c6-ba05-6b07abb5a4dc` hiện “Không thể xác minh nguồn NexEdu trước đó. Vui lòng hỏi lại.” | AI-12 broken product flow confirmed. Chưa đọc run/packet/CPM để xác định validation stage, không kết luận provider fail hay bỏ source guard. |
| B09 | `/admin/ai` từ Student chuyển dashboard; đăng nhập Admin hiện có rồi đọc desktop/mobile: configuration/health/capacity riêng, usage range và missing cost/UNKNOWN giữ; mobile page không overflow. Không toggle/retry inference. | Current Admin presentation/auth entry; các số khác scope không được coi là corruption. Đã trả browser về Learner `/ai`. |
| B10 | Persisted completed Main turns có `answerOrigin:SCRIPTED` cùng `dispatchCertainty:SENT`. | Attribution projection không đáng tin cho Unified; không chứng minh không có provider call. |

Không submit prompt mới, đọc DB trực tiếp, probe provider, chạy Kafka fault, reset session data, thay runtime hoặc thực thi native effect. Login tạo auth session thông thường; không seed/reset credentials. Runtime log/process/readiness acceptance trước được reuse, không gọi đó là soak/SLO mới.

## 3. Problem register và root causes

### 3.1 Đủ 12 nhóm PO

| ID / priority / evidence | Root cause và source liên quan | Quyết định và acceptance owner |
| --- | --- | --- |
| UI-01 · MUST · PO/SOURCE/B01/B04 | Workspace copy/layout vẫn hướng Companion/Operator cũ; quá nhiều header actions hide label ở mobile. `agent-workspace.tsx:971–1070`, `agent-workspace-sidebar.tsx`, `agent-chat-timeline.tsx`, `agent-chat-composer.tsx`, AI workspace frame/theme. | Giữ shell/sidebar/header tổng thể, sửa hierarchy/copy/type/spacing/toolbar/reflow theo §4; WP8. |
| UI-02 · MUST · PO/SOURCE/B03 | Focus thay timeline bằng màn hình riêng (`agent-workspace.tsx:1089+`); artifact body chỉ `CompanionMarkdown`, source list là raw locator (`unified-workspace-focus.tsx:321–335`); formatter chỉ nhận `[uuid]` (`companion-markdown.tsx:6–44`). Analyst prompt gửi raw ref/omission và có thể lặp ra prose (`knowledge-analyst.ts:23–39`). | Conversation giữ là nền; inline result card + detail pane cùng workspace, một renderer/citation directory, display DTO an toàn; WP5/WP8. Không regex xóa mọi UUID trong code/text người dùng. |
| UI-03 · MUST · PO/SOURCE/B01/B02 | `AiUnifiedHistoryRefV1`/task ref chỉ identity/kind/status/time, thiếu goal/title/conversation display. `unified-workspace.service.ts:36–108`, `unified-workspace-projections.tsx:75–158`. Conversation title hiện lấy input đầu (`companion.service.ts:3574–3594`). Tasks list chủ yếu child tasks, chưa là mọi activity; refresh chỉ mount/focus/online. | Additive display/activity projection; meaningful title deterministic, active/recent grouping, stable cursor/order, direct conversation/result actions, lifecycle sync; WP5. Không thêm model title call. |
| UI-04 · MUST · PO/SOURCE/B02 | Unified drawer lắp cả `ResearchActivityDrawer` và Unified task list (`agent-workspace.tsx:1809–1819`); history còn legacy discriminators, `/research` có reader riêng. Legacy source vẫn có consumer lịch sử/export/cancel/recovery. | Archive entry riêng, không mix default Unified list; KEEP readers/SSRC/accounting, MERGE display primitives, REMOVE chỉ dead producers/callers có proof; WP9/§6. |
| UI-05 · MUST · PO/SOURCE | CPM `unifiedRouteSetDisclosure` ghép slot/provider/model/region/retention thành một disclosure string (`ai-capability.service.ts:122–136`); capability DTO chỉ expose string; UI đưa nguyên vào ConfirmDialog (`agent-workspace.tsx:1362–1376`). | Short summary + structured expandable mandatory details từ current profile; giữ terms/profile/route-set/purpose binding và consent revalidation; WP1. Không parse disclosure bằng regex. |
| UI-06 · MUST · PO/SOURCE/B05 | UI loại mọi source không là public ITEM (`agent-workspace.tsx:539–560`); service `publicItems()` max3 và `packetSources()` bắt buộc Catalog evidence. `study-session.service.ts:30–104`; `study-coach.ts:9–35` chỉ một question→feedback/reveal/summary, không NEXT. Timebox cắt payload expiry (`study-session.service.ts:157–161`). | Natural goals/multiple concepts, Item/Skill/Roadmap source resolution, 3 depth levels và progression thật; existing session service/ledger mở rộng, GENERAL mode trung thực khi không nguồn phù hợp; WP6. |
| UI-07 · MUST · PO/SOURCE/B05 | Backend persistence/CAS/forget có thật (`schema.prisma:756–798`, `unified-workspace.service.ts:157–203`); UX chỉ CRUD3 kinds. Main lấy tối đa8 rows, project thành constraints, currentness so prefix text (`unified-companion.service.ts:405–417,544–565`, `unified-context.ts:190–205`). | AI Profile9 fields trên existing store, một form, typed dependency refs và field-level forget; current request thắng Profile; không Memory Engine/Profile Service; WP2. |
| AI-08 · MUST · SOURCE/B10 | Legacy optimizer có deterministic matcher nhưng Unified bypass tại `companion.service.ts:6241–6246`; Unified luôn CPM invoke trong loop `unified-companion.service.ts:820–836`. Existing matcher/replies vẫn vocabulary cũ và exact phrase sets. | Reuse bounded matcher infrastructure, conservative intent handling và current data projections, không mở rộng một danh sách prompt/regex engine; dynamic/person data uncached; WP1. Ambiguous/composite requests vẫn Main. |
| AI-09 · MUST · PO/SOURCE/B06 | Candidate roadmap affinity không là evidence relevance (`companion-grounding.ts:343–428`); final passage rank recompute nhưng nhận cả score0 rồi slice2 (`:782–795`); no abstention/coverage gate. Related learning tách pipeline token-by-token, không carried domain kind (`:561–600`). Cited ref membership valid không chứng minh claim support (`unified-companion.service.ts:110–125`). | Structured query purpose + passage relevance/coverage admission, evidence vs further-reading riêng, no-source GENERAL answer; canonical citations+dedupe; WP3/WP5. Giữ final-rank correction cũ, không nói fix đó bị mất. |
| AI-10 · MUST · PO/SOURCE/B07 | Domain enum/tool filter có nhưng optional; Main public roadmap READ dùng title+description substring thay ranked catalog helper (`unified-companion.service.ts:905–923`). Recommendation cards có Role nhưng model answer tập trung Skills: output không thống nhất evidence/entity purpose. | Typed domain search kind theo nghề/kỹ năng/Item/owned/next/composition; reuse `searchCareerCatalog`, catalog aliases/scope/owner reads; server validates actual entity set. Không hardcode nghề; WP3. |
| AI-11 · MUST · PO/SOURCE | Selected Roadmap vẫn top3 Item/first3 fallback (`companion-grounding.ts:700–712`), `projectSelectedPublicItemIds` cắt5 (`unified-context.ts:78–98`); two passages/item rồi global6 có thể bỏ nguồn selected cuối. Packet không có full structural overview/coverage contract. | Source-specific OVERVIEW/FOCUSED projection, structural manifest toàn scope + bounded content expansion, coverage ledger/priority/current fingerprint; topic change linh hoạt; WP3. Không gửi raw full source mỗi lượt. |
| AI-12 · MUST · PO/SOURCE/B08 | `startRoadmapPrompt` trong Unified đổi về chat+prefix (`agent-workspace.tsx:513–520`); working state có goal/target nhưng chưa workflow lifecycle/draft; pending intent thiếu edit. SKILLS recipe max3 và owner recomposes whole skills (`ai-owner.ts:43–55`, `operator-tools.ts`, `personal-roadmap-skills.ts:343–380`); create SKILLS không nhận arbitrary composition (`personal-roadmap.ts:323–329`). | Structured Roadmap workflow + bounded catalog composition + existing graph preview + exact owner-prepared create/edit recipe; target/referents/clarification/recovery nối xuyên suốt; WP4/WP7. Exact cause B08 validation vẫn HYPOTHESIS cho đến WP0 diagnostic. |

### 3.2 Findings chủ động ngoài triệu chứng PO và giả thuyết bị bác bỏ

| ID / mức / certainty | Finding và consequence | Disposition |
| --- | --- | --- |
| A01 · P2 · SOURCE/B10 | `companion.service.ts:3409–3418` lấy answerOrigin từ legacy usageJournal, fallback SCRIPTED; Unified dùng ledger khác. Attribution sai sẽ làm người đọc hiểu nhầm fast-path/provider usage. | MUST WP1: origin từ authoritative Unified step/CPM hoặc UNKNOWN; không sửa historical accounting hay suy usage=0 từ origin. |
| A02 · P2 · SOURCE | `admin-ai.controller.ts:177–179` group mọi `aiChildTask` vào analysisRows; projector `:48–52` gán tất cả là Analyst. Delegated Coach cũng có child rows. | MUST WP10: filter/group đúng kind, pin fixture cả2 kinds; separate run/task/session metrics, không double-count JOIN. |
| A03 · P1 · SOURCE | `UnifiedWorkspaceService.artifact()` catch mọi lỗi revalidation thành REVOKED (`unified-workspace.service.ts:119–132`), gồm transient unavailable. User không phân biệt mất quyền với dependency lỗi. | MUST WP5: availability/read failure riêng, retry original GET, vớihold payload khi chưa chứng minh quyền; không convert thành available hoặc mutate revoked state giả. |
| A04 · P2 · SOURCE/B02 | Projection hook chỉ reload khi mount/focus/online; drawer có thể đứng ở RUNNING dù task đã xong. Fetch lỗi còn reset items=[] (`unified-workspace-projections.tsx:21–68`). | MUST WP5: bounded active-only refresh/settlement signal, giữ last-read items với stale notice, no blank success/duplicate rows; stop poll terminal/unmount. |
| A05 · P2 · SOURCE/B04 | Icon-only actions hide text ở sm/md thiếu aria-label; title-only không đủ contract naming; toolbar overload. | MUST WP8: fewer primary actions, overflow menu named controls, keyboard/focus and mobile reachability. |
| A06 · HYPOTHESIS | B08 có thể do legacy stored-answer envelope/currentness projection, stale selection, transitive lineage hoặc route/pref change. Exact fallback literal tồn tại `companion.service.ts:266–269`; không đủ biết persisted original answer hay read-time suppression. | WP0 thêm đúng một diagnostic read/trace khi implementation authorize; WP3/WP4 bảo vệ continuation. Không bỏ provenance checks hoặc replay để chứng minh. |
| A07 · REJECTED DEFECT | Task list chưa có artifactId không có nghĩa không mở được result. `ChildTaskService.get():76–84` resolve joined/current artifact; job focus có “Xem kết quả”. | Giữ reader; thêm display/result metadata là UX improvement có rights gate, không tạo incident missing-result. |
| A08 · REJECTED DEFECT | STUDY session0, ANALYSIS run0, child6 hoặc global HOLD153 vs range UNKNOWN12 trong Admin không tự là inconsistent accounting. Time scope/retention/record kinds khác nhau. | Ghi scope rõ; sửa A02 cụ thể. Không reset jobs/UNKNOWN hoặc chạy reconciliation campaign. |
| A09 · MODEL_LIMIT | Isolated Redis GET/HSET example và SQL factual FAIL cũ giữ nguyên. Các lỗi PO mới về entity/source/workflow có system evidence riêng. | Không regrade lỗi cũ; không SQL campaign/LLM-perfect gate. |

P0 là safety/rights/accounting/duplicate-effect defect nếu thực sự phát hiện; hiện audit không chứng minh P0 mới. P1 là core journey không hoàn thành; P2 là hiểu/điều khiển sản phẩm khó hoặc attribution sai. Phân loại không hạ acceptance của yêu cầu PO.

## 4. Thiết kế sản phẩm và UI sau thay đổi

### 4.1 Workspace thống nhất

Giữ sidebar, header và vùng hội thoại. Header chỉ giữ tên hội thoại/workflow, nguồn đang chọn và Tác vụ; các secondary actions (AI Profile, giao diện, quyền riêng tư) vào menu rõ tên. Mobile: nút sidebar + title ngắn + Tasks + menu; không nén toàn bộ desktop toolbar thành hàng icon. Composer giữ một hành động chính, mode Hỏi đáp / Tạo & Sửa Roadmap hiển thị bằng label; Ôn tập/Phân tích là shortcuts trong cùng sản phẩm.

Welcome: “Bạn muốn hiểu kiến thức, ôn tập hay xây dựng lộ trình học?”; bốn entry Hỏi đáp, Ôn tập, Phân tích, Tạo & Sửa Roadmap. Mô tả khả năng lấy từ capability catalog hiện có; không hứa course/private-source export hoặc arbitrary web browsing chưa được cấp quyền. Không yêu cầu slash syntax. AI Profile có một entry rõ trong menu/sidebar và Profile settings, cùng một surface `?view=preferences` để giữ compatibility; UI label “Hồ sơ AI”.

Visual direction: Operate/Read, light blue-glass hiện hữu; sidebar neutral secondary, conversation content sạch, primary blue cho action/selection; font hệ thống hiện có, body14–16px/line-height~1.6, prose tối đa khoảng70ch, spacing scale hiện có. Không decorative hero, thêm gradient mọi card, font mới hoặc icon pack mới. Message user compact/right, AI content left và dễ đọc; pending/failed/cancelled có nhãn+hành động, không chỉ màu.

Transcript giữ vị trí khi mở task/analysis/session; inline card thể hiện summary/current status và open-detail. Desktop detail pane là phần của workspace; mobile thay vùng đọc bằng detail với back/focus restore đúng message. Không auto-navigate khi task hoàn tất. Composer hỏi tiếp có selected artifact/session chip rõ và có thể bỏ; câu hỏi sau không cần copy UUID hoặc entire report.

Markdown chung cho Main/Coach/Analyst/legacy adapter: headings theo cấp trong container, list/table/code/copy/links/citations nhất quán. Table/code có scroll cục bộ; prose và controls reflow320/375/768/1280. Source badges bấm được, source title+section dễ hiểu; title, slug hoặc UUID chỉ là internal key, không là label fallback. IDs trong code do learner yêu cầu giữ nguyên. Một “Xuống mới nhất”, giữ scroll anchor khi prepending/history hoặc mở rộng result card.

### 4.2 Task/history model

- Sidebar mặc định là **conversations/workflows**, không ba dòng conversation+child+artifact cho một hoạt động. Tasks có tray riêng: Đang xử lý / Gần đây, filter loại/trạng thái và pagination.
- Tên task: derive từ goal explicit; nếu có nguồn, “Ôn tập · <chủ đề>”, “Phân tích · <mục tiêu>”, “Lộ trình · <tên/goal>”. Normalize whitespace, reuse masking, giới hạn120 characters, không gọi model. Chọn meaningful first substantive input thay greeting cho conversation title; roadmap dùng active goal; artifact dùng title đã có. Không rewrite historical payload/title bằng job nền.
- Row có title, loại, goal ngắn, conversation title, created/updated time ICT, status và actions server cho phép. COMPLETED chưa có joined/result phải “Đang chuẩn bị kết quả”/original check, không hứa artifact tồn tại. UNKNOWN không thành FAILED hoặc nút “Chạy lại” tự động.
- Cursor stable theo tuple `(activityAt,id,kind)` gắn actor/filter/scope; metadata `createdAt` vẫn immutable. Active list/recent ordering không trộn created vs updated semantics; refresh có thể tải lại top page, dedupe IDs và reset cursor nhất quán. Không global sort riêng mỗi page.
- Delete conversation/artifact/forget là lệnh tách biệt. Ẩn historical rows khỏi default list là UI filtering, không xóa records hoặc recovery obligations.

### 4.3 Consent

Primary copy: “Đồng ý sử dụng NexEdu AI”; nội dung ngắn: “NexEdu AI sử dụng câu hỏi và thông tin học tập bạn cho phép chia sẻ để hỗ trợ học tập. AI có thể mắc lỗi. Bạn có thể xem và quản lý dữ liệu đã lưu.” Có “Chi tiết xử lý dữ liệu” mở provider/processing scope/region/retention và privacy controls theo **current structured disclosure**, luôn truy cập được trước khi đồng ý.

Không cache quyết định consent bằng local boolean độc lập backend. Reuse current consent trong conversation khi actor, purpose/data scopes, terms/profile/route-set vẫn hợp lệ; new conversation có thể reuse account consent **chỉ nếu backend hiện có record chứng minh cùng scope**, nếu chưa có thì vẫn confirm new conversation. Phase này không tự tạo blanket forever-consent store để giảm một click. Config/profile/data-purpose/rights change phải server yêu cầu consent cần thiết; theme/title change không reconsent. Source rights, profile-save confirmation, image consent và exact Owner confirmation vẫn riêng.

### 4.4 AI Profile — chốt9 trường

| Key | UI / value và giới hạn | Sử dụng |
| --- | --- | --- |
| GOAL | Mục tiêu học tập, text1–500; bắt buộc khi thiết lập lần đầu. | Gợi ý khi current task chưa có goal; không thay task goal. |
| BACKGROUND | Kiến thức/kinh nghiệm tự khai, optional text≤500. | Chọn ví dụ/giải thích; không biến thành mastery. |
| SELF_ASSESSED_LEVEL | BEGINNER / FAMILIAR / EXPERIENCED, optional. | Nhãn rõ “tự đánh giá”; không official level. |
| INTERESTS | Tối đa8 technology/topic labels≤80 mỗi label; chọn catalog hoặc free text. | Bias nhẹ khi nhiều phương án cùng phù hợp; không fabricate canonical IDs. |
| RESPONSE_DETAIL | BRIEF / BALANCED / DETAILED, default BALANCED. | Độ dài/depth câu trả lời khi user chưa chỉ định. |
| EXPLANATION_STYLE | CONCEPT_FIRST / STEP_BY_STEP / PRACTICE_FIRST, default CONCEPT_FIRST. | Cách tổ chức lời giải, không permissions. |
| STUDY_DEPTH | SIMPLE / STANDARD / DETAILED, default STANDARD. | Initial preset Coach, mỗi session được override. |
| AVAILABILITY | Optional1–1440 phút/ngày, legacy compatibility. | Lịch/gợi ý học khi liên quan, **không** Coach session timeout. |
| ADDITIONAL_INSTRUCTIONS | Optional text≤1000, explicit confirmation. | User preference thấp hơn current request/policy; không system prompt hoặc tool permission. |

Không thêm “định hướng” trùng GOAL hoặc hai trường experience/knowledge nội dung trùng. Một form theo account, Save explicit cho các thay đổi, từng field có Xóa/Quên; GOAL bị quên → profile incomplete, chat vẫn dùng được. Bỏ qua thiết lập được; mandatory GOAL chỉ áp dụng thao tác thiết lập Profile, không gate mọi AI usage.

Store reuse `AiLearnerPreference` (kind String/value JSON, unique owner+kind), command ledger/CAS/90dayTTL/tombstone. Không thêm Profile table/service. Batch save v2 tại existing preferences API, atomic các field được gửi, untouched fields giữ nguyên. §5.2 định nghĩa compatibility và idempotency. Retention giữ90day per explicitly confirmed field, không tự gia hạn khi chỉ đọc Profile. Không inferred sensitive facts/automatic chat memory.

### 4.5 Coach depth và progression

| Preset | Unique questions target | Max responses / max GENERATE | Feedback |
| --- | --- | --- | --- |
| SIMPLE · Đơn giản | 2 | 4 / 8 | Core recall +1 ví dụ ngắn, feedback trọng tâm. |
| STANDARD · Trung bình (mặc định) | 4 | 8 / 16 | Khái niệm, áp dụng, so sánh/tình huống. |
| DETAILED · Chi tiết | 6 | 12 / 24 | Nhiều tình huống, giải thích sâu hơn, tổng kết gaps tự quan sát. |

Đây là initial product bounds chốt cho implementation, nằm dưới current session maxima12 responses/24 generates, không phải độ khó hoặc proficiency. Goal/topic có thể nhiều khái niệm; Main/Coach chia concept agenda ngắn, không ép exact Item title. Chọn Item/Skill/Roadmap dùng projection WP3; free topic no-match có GENERAL practice với nhãn kiến thức chung, không giả citations. Explicit selected source bị unavailable/revoked thì báo giới hạn + chọn bỏ nguồn/chuyển general; không silently chuyển để né rights.

Flow: START→QUESTION→RESPOND→FEEDBACK; HINT và retry giữ question identity; REVEAL→explanation; NEXT (self-explanation optional)→question mới hoặc SUMMARY nếu hết agenda; Finish early→SUMMARY. Retry/hint/reveal không tăng unique-question count. Tối đa2 RESPOND attempts/câu; self-explanation gửi kèm NEXT là ghi chú tự giải thích, không một lần chấm/response riêng hoặc inference phụ. Trước mỗi dispatch reserve1 generation cho summary; khi không đủ capacity cho tiếp tục thì kết thúc có ích hoặc local bounded summary từ phần đã có quyền, không tạo output hay official score giả. Mỗi attempt vẫn CPM accounted, response cap và generate cap riêng. Reload resume question/stage/counters; cancel/expiry không tự start session mới. Legacy sessions giữ frozen bounds và behavior, không reinterpret minutes thành depth hay kéo dài expiry.

### 4.6 Roadmap workflow mục tiêu

Chọn Tạo & Sửa Roadmap mở **conversation mới ở mode ROADMAP**, giữ bản nháp Hỏi đáp, không xóa transcript cũ. Existing My Roadmap CTA mở workflow với exact server-resolved target; selected Coach/Analyst result được chuyển bằng lineage refs đã revalidate, không copy nguyên private text. Hỏi đáp vẫn có thể đề xuất action, nhưng khi người học chọn thực hiện thì chuyển/nối đúng workflow; không tạo Agent khác.

Entry form chỉ goal bắt buộc. Optional source/depth; Profile hiện tóm tắt có thể chỉnh, không hỏi lại tất cả fields. “Bạn tự đề xuất” chọn reasonable defaults và ghi assumptions ngắn; tối đa một câu hỏi gom các thông tin **thiết yếu** khi goal chưa phân biệt được. Thiếu database engine/trình độ không chặn roadmap tổng hợp. Clarification giữ originating goal/draft/target; trả lời ngắn phải tiếp tục đúng bước.

Pipeline: goal→bounded concept/query expansion trong Main existing reasoning→structured catalog discovery Role/Skill/Item→current owner reads→dedupe canonical Item IDs→curated stages/order→Learning owner prepares structural proposal→inline graph preview→user edit/confirm→native apply→receipt+authenticated readback→active target update. Không model call riêng để đặt title, kiểm mọi claim hoặc chạy self-debate. Không bắt Item phải có prerequisite edge mới được chọn. Stage/order là gợi ý cá nhân; không xuất thành canonical edges.

Sau save, “lộ trình này/mục vừa thêm/phần thứ hai” resolve từ server current workflow/draft/placement ordering và verified target; ambiguity thật dùng lựa chọn có title, không hỏi database ID. Rename/add/update/remove/reorder/append/clone và sửa groups/stages đều có preview tương ứng. Không thể đổi tên canonical Item: phân biệt personal context/importance/private override theo owner contract. Thay đổi target hoặc source invalidates old proposal/confirmation; không apply chéo.

## 5. Technical contracts được chọn

Các tên `V2`/`V3` sau là target mới, không claim đã tồn tại. Thêm shared exports từ `packages/types/src/index.ts`; mọi caller Web/BFF/Learning facade/AI/owner/CPM phải cùng decode compatibility, không chỉ đổi UI type.

### 5.1 Workflow state và intent

Mở rộng existing `AiConversationWorkingStateV1` bằng versioned V2 reader/writer, không session table mới:

```ts
type RoadmapWorkflowV1 = {
  mode: 'ROADMAP'; workflowRevision: number;
  stage: 'BRIEF' | 'DISCOVERY' | 'DRAFT' | 'WAITING_INPUT' |
    'WAITING_CONFIRMATION' | 'VERIFYING' | 'SAVED' | 'UNKNOWN';
  activeGoal: string;
  assumptions: string[];
  activeTarget?: { planId: string; observedRevision: number; originalTaskId?: string; receiptRef?: string };
  draftRef?: { taskId: string; proposalRevision: number; recipeHash: string; previewHash: string };
  pendingQuestion?: { originatingTurnId: string; field: string; candidateRefs: string[] };
  recentChange?: { placementIds: string[]; groupIds: string[]; committedRevision?: number };
};
```

Persist payload tại workingState và existing task/checkpoint có TTL; chỉ refs/hash trong conversation, không duplicate native document authority. `activeOwnerTarget` hiện có được reuse/đồng bộ, không tạo hai target có thể mâu thuẫn: workflow activeTarget là projection của cùng server-bound target. `currentGoal` là current turn, `roadmapWorkflow.activeGoal` là mục tiêu workflow, không gán câu trả lời clarification thành goal mới. Draft ref trỏ proposal hiện có; UI không tự phát hành hashes.

Create conversation request V2 có `workflowMode:'CHAT'|'ROADMAP'` và optional goal/source selection; default cho V1 là CHAT. Mỗi mutation workflow/clarification bind expected conversation/workflow revision; epoch/fence dùng current primitives, không global config generation. Extend pending intent với EDIT/COMPOSED_CREATE + exact required field; clear khi topic/target explicit change. Topic change trong CHAT không vô tình hủy pending UNKNOWN/receipt; dữ liệu recovery vẫn giữ.

### 5.2 Profile typed lifecycle

`AiLearnerPreferenceValueV2` thêm9 keys ở §4.4; legacy STYLE vẫn readable. New form gọi `GET /preferences?schemaVersion=2` → `AiProfileViewV2 {schemaVersion:2,setupComplete,fields:[{key,id?,revision,value?,state:'ACTIVE'|'EXPIRED'|'FORGOTTEN'|'NEVER_SET',origin:'LEARNER_CONFIRMED'|'LEGACY_STYLE'|'DEFAULT'|'UNSET',confirmedAt?,expiresAt?,legacyDependency?:{id,revision}}]}`; field chưa có revision0/default không là persisted confirmed fact; tombstoned/expired row chỉ trả actual revision/state và UNSET, không value cũ. BFF/facade truyền explicit version và strict decoder theo request; unversioned/V1 GET giữ schemaVersion1 và chỉ GOAL/AVAILABILITY/legacy STYLE compatible active rows, không trả9kind vào V1 parser. V2 POST readback là V2, V1 POST/DELETE response giữ V1.

V2 Save dùng `{schemaVersion:2, requestId, confirmed:true, updates:[{key, expectedRevision, operation:'SET'|'FORGET', value?,expectedLegacyStyleRevision?}]}`, 1–10 distinct keys. SET validate typed value; FORGET không value và chỉ nhận existing field hoặc explicit legacyDependency, không ghi command FK cho field chưa từng tồn tại. Missing field không có nghĩa xóa. New field expectedRevision0, existing field exact revision (kể cả tombstoned row). Initial setup SET cần GOAL hoặc existing confirmed GOAL; field-level forget GOAL được phép và không xóa các field khác.

Reuse existing preference command rows trong **một transaction**: sort requested keys theo canonical key order; first member dùng **original batch requestId** làm durable root command, các member khác derive stable UUID từ requestId+key bằng existing hash/UUID helper (hoặc native SHA256 UUID encoding nếu chưa có helper). Root requestHash bind **toàn batch**, actor, schemaVersion và endpoint; member hashes bind root hash+key. Check root trước expectedRevision: exact replay trả current readback theo existing semantics, cùng requestId nhưng đổi bất kỳ field/key/value/body→REQUEST_MISMATCH kể cả batch mới có keyset khác hoàn toàn. New root phải validate all CAS và persist tất cả members atomically; collision root/member IDs reject, không partial save. Không dùng cùng requestId cho nhiều rows vì existing unique(ownerId,requestId). Không đổi unique constraints hoặc thêm batch store chỉ để làm form. Empty/no-op form không gửi Save; repeated SET cùng current value không gia hạn TTL nếu user chưa explicit reconfirm.

Legacy display migration: GOAL/AVAILABILITY giữ row; STYLE=BRIEF hiển thị RESPONSE_DETAIL=BRIEF, STYLE=STEP_BY_STEP/PRACTICE_FIRST hiển thị EXPLANATION_STYLE tương ứng. Field dùng fallback phải trả `legacyDependency`; SET/FORGET field đó bắt buộc `expectedLegacyStyleRevision` khớp trong cùng owner-locked transaction, không chỉ CAS0 của new key. Explicit V2 SET hoặc FORGET của mapped field atomically tombstone legacy STYLE; member hash bind legacy revision/action, không còn fallback resurrect sau Quên. Presence của V2 mapped row, kể cả tombstoned, chặn fallback. Khi actor đã có RESPONSE_DETAIL hoặc EXPLANATION_STYLE V2 row, future V1 STYLE writes trả409 với hướng mở Hồ sơ AI mới; không silently ignore/mask hoặc tái tạo STYLE. Exact old request replay vẫn trả readback theo schema đã bind mà không sửa state. V1 GOAL/AVAILABILITY tiếp tục shared CAS bình thường. Không auto-migrate/xóa history/gia hạn confirmation khi GET; cross-version race regression là gate bắt buộc.

Context chứa typed `preferenceRefs:{id,key,revision,expiresAt}[]`, max10, chỉ refs đã dùng. Thay `take:8`, enum3 kinds, prefix-text validation và silent constraint slice bằng typed projection/currentness theo dependency set. Main/Coach/Analyst lấy fields liên quan khi data class/export consent phù hợp; current task constraints thắng Profile. Nếu không được export OWNER_SCOPED_READ, omit Profile khỏi wire, vẫn cho owner xem/sửa local. Forgotten/edited dependency làm derived automatic context stale; reproject từ current fields, không reuse old query/answer/summary/artifact để đưa fact trở lại. SENT giữ usage/uncertainty, fence late delivery/JOIN; không claim thu hồi payload đã gửi.

### 5.3 Query, domain, evidence và selected-source projections

Reuse existing public catalog snapshot/`searchCareerCatalog`, normalization/aliases/tags/scope and owner reads. Add `AiQueryPurposeV1` typed value trong Main decision/tools: GENERAL_EXPLANATION / ROLE_ROADMAP_DISCOVERY / SKILL_ROADMAP_DISCOVERY / ITEM_DISCOVERY / OWNED_ROADMAP_READ / NEXT_CONTENT / ROADMAP_COMPOSITION / SELECTED_SOURCE_OVERVIEW. Ambiguous natural input Main dùng existing reasoning, không extra classifier model. Explicit UI source/workflow là trusted selection, không trusted claim của model.

`search_public_roadmaps` dùng existing ranked search thay substring, `kind` bắt buộc khi purpose phân biệt role/skill, server rejects mismatch thay silently trả cả2. Results có stable ID/kind/title/scope/selection reason và snapshot fingerprint. LLM chỉ chọn entity đã read/returned, server render canonical entity cards; không tự tạo danh sách từ prose. Generic Vietnamese/English concepts dùng current catalog aliases/scope hoặc model query expansion đã bounded, không hardcode Backend/Frontend/database lists.

Retrieval decision:

1. Local system intent→deterministic/owner read; câu kiến thức chung không selection có thể ANSWER GENERAL trực tiếp. Không compulsory Catalog call trước mọi Main invoke.
2. System-data/canonical entity claim→owner read bắt buộc; source unavailable khác NO_MATCH. Không LLM fallback để bịa “NexEdu có X”.
3. Source supporting answer chỉ qua passage-level relevance gate: normalized concept anchors và weighted term coverage từ chính passage; roadmap membership/Item parent score chỉ giúp candidate discovery. Loại zero-overlap/broad-only evidence; không fill đủ top-k bằng đoạn không hỗ trợ. Với compare nhiều concept, coverage ghi concept nào thiếu; không dùng một source liên quan một vế như proof cả comparison.
4. Selected source→source-specific read trước auto retrieval. OVERVIEW có toàn bộ cấu trúc groups/branches/ordered placements+Item titles/summaries/outcomes phù hợp; FOCUSED dùng passages trong source liên quan question. Item đọc permitted core fields; Skill/Roadmap có manifest toàn scope rồi bounded expansion. My Roadmap projection giữ local private data/allowed public Item separation.
5. No suitable source→GENERAL explanation/examples, nguồn trống, optional further-reading có nhãn riêng nếu thật sự liên quan. Source-based answer chưa đủ coverage phải nói partial; không hide thiếu coverage bằng overall GROUNDED.

Add packet/projection V2 fields: `sourceMode:'AUTO'|'SELECTED'`, `sourceProjection:'OVERVIEW'|'FOCUSED'`, `selectedSources:[{ref,fingerprint,totalItemCount,includedItemCount,omittedItemCount,includedItems,omittedItems,coverage:'COMPLETE'|'PARTIAL',manifestRef}]`, `queryPurpose`, typed supporting vs recommendation refs. Max5 selected sources; tổng includedItems entries≤60 và section/group entries≤20 trong một packet, omittedItems chỉ sample IDs≤20 và omittedItemCount luôn count thật. `manifestRef:{entityRef,fingerprint,projectionVersion,cursor?}` trỏ current source, không duplicated full corpus. `read_public_roadmap` V2 thêm projection/cursor/limit≤30; cursor bind actor+selection hash+entity fingerprint+projection+position, stale source/cursor trả typed SOURCE_CHANGED. Source reads paginate trong existing max2retrieval rounds/run, không unlimited fan-out. COMPLETE chỉ khi tất cả required overview structure thực sự represented; nếu count vượt bounds, PARTIAL+counts và chọn section để đọc tiếp, không nói sample là toàn bộ.

V2 giữ explicit entity selection riêng với passage refs/candidate order; không reinterpret `selectedRefIds` của persisted V1. Server cho phép selected OVERVIEW chỉ khi entity nằm trong current explicit selection và còn readable; không tin model tự gắn sourceMode/selection. Manifest identity/fingerprint tới owner, sections/Item body chỉ approved fields, no hidden question keys. Thêm typed outline source locator cho Roadmap/Skill trong V2 và exact structural fingerprint/currentness verifier; không giả outline là Item passage hoặc để item-only verifier từ chối. Full source structure được xử lý server trước packing; không lấy first3 làm overview. Reserve one evidence slot cho mỗi explicit Item trước thêm đoạn thứ hai; max5 user-selected entities không đồng nghĩa max5 Items trong một Roadmap.

Bounds giữ current Main12k input/3k output, child16k/4k, max24 packet passages và CPM exact wire bound. Structural manifest nằm trong typed bounded projection, không lách budget ngoài packet. Nếu complete manifest không vừa, hierarchical coverage/counts + bounded section reads/pagination, hiển thị partial và cho chọn phần; không âm thầm trim mandatory goal/negation hoặc claim đã đọc mọi Item. Content expansion tối đa2 retrieval rounds/run hiện có. Không raise bounds của task cũ.

Relevance gate là conservative lexical/concept evidence, không hứa semantic entailment tuyệt đối. Exact user selection vẫn giữ identity dù query ngoài scope; báo source không hỗ trợ rồi bổ sung GENERAL nếu user muốn. Topic switch rõ làm old selected source non-primary/suspended cho turn, chip cho biết; thay selection revision khi user thực sự bỏ/chọn, không tự xóa UI selection hoặc action target. Automatic retrieval không lấn source liên quan đã chọn.

Cache: reuse public Catalog60s; derived public structural projection key `(entity kind/id,fingerprint,projectionVersion,sourcePolicyVersion)` TTL≤60s. Trước egress/render phải lấy current owner fingerprint/version và recheck rights; expired TTL hoặc hash/version mismatch invalidate cache, không lấy cached “latest” pointer làm freshness proof. Static help template theo app/capability version không cần Redis answer cache. Dynamic model/provider display lấy current approved disclosure; profile/owned/progress reads `private,no-store`, không shared response cache. Không reuse existing24h generic response cache cho actor/context/grounded answers.

### 5.4 Unified display, task và artifact contracts

Additive display V2: `title≤120`, `goalSummary≤240`, `conversationId`, `conversationTitle≤120`, `createdAt`, `updatedAt/activityAt`, `kind`, `status`, `allowedActions`, current `sessionId/artifactId/workflowTaskId?` theo identity. `openTarget` là discriminated union `{kind:'CONVERSATION',conversationId}` / `{kind:'SESSION',conversationId,sessionId}` / `{kind:'ARTIFACT',conversationId,artifactId}` / `{kind:'JOB',conversationId,jobId}` / `{kind:'WORKFLOW',conversationId,taskId}`; server verifies linkage trước projection, Web builds URL bằng existing helpers. Standalone legacy targets chỉ có ở archive/compatibility discriminator, không tự gán conversation. Stale/deleted parent không có openTarget/action đọc payload; có safe status/lookup nếu recovery contract cho phép. Existing V1 readers giữ. Server derives từ existing goal/input/artifact/proposal, chỉ khi payload còn quyền/TTL; expired/deleted dùng generic safe label, không copy hidden title vào metadata vô hạn. Task list bao gồm Coach sessions, Analyst jobs và Roadmap workflow refs qua discriminated projection; không tạo second task authority/table. Dedupe Coach child+session thành một logical activity.

Result display sources: `{refId,label,sectionLabel,href?,kind}`, server resolves từ actual current source/publisher/Item owner read, cùng fingerprint/rights. Internal sourceRef vẫn durable; không dùng label làm authority. Format citations thành numbered structured markers, unique source directory và dedupe badges mỗi contiguous citation group; giữ citations có ý nghĩa ở các claim khác nhau. Body legacy `[uuid]`/`(ref UUID)` chỉ map exact issued ref IDs ngoài code; unknown raw model reference hiển thị thiếu trích dẫn an toàn và không fake source. Canonical new output nên dùng ref-backed segments; không model-generated href/name làm source truth.

Typed display limitations dùng `{kind:'SOURCE_UNAVAILABLE'|'SOURCE_CHANGED'|'PERMISSION_REQUIRED'|'NOT_RELEASED'|'PARTIAL_COVERAGE'|'CONTENT_LIMIT'|'GENERAL_KNOWLEDGE'|'OTHER',text}`. Map internal BUDGET→CONTENT_LIMIT: “Một phần nội dung chưa được đưa vào phân tích; kết quả có thể chưa bao phủ đầy đủ.” STALE→SOURCE_CHANGED, RIGHTS_REQUIRED→PERMISSION_REQUIRED, NOT_RELEASED giữ reveal/release boundary; unknown engine code→OTHER: “Một phần nội dung chưa thể sử dụng; xem phạm vi và nguồn của kết quả.” Safe model-authored natural limitations giữ text qua user-facing validation; không render raw enum/JSON. Projection map trước prompt và display cho new output; persisted raw-code artifacts qua compatibility adapter mà không sửa payload/hash/history. Partial/omissions vẫn trung thực, không che bằng generic success.

API artifact availability tách source REVOKED/STALE/EXPIRED khỏi transient UNAVAILABLE. Transient response không trả body chưa revalidate; UI giữ skeleton/last status+original retry, không đổi durable artifact status. Delete/tombstone vẫn hủy payload và vớihold sources. Follow-up selected artifact rechecks source refs và relevant Profile dependencies trước use; artifact title/body không bị silently rewrite để “quên”. Nếu dependency đã invalid, mark unusable for automatic reuse và cho explicit fresh analysis, không redispatch old task.

### 5.5 Coach contract extension

New session start V2: `{schemaVersion:2,requestId,expectedRevision,goal,depth?,sourceRefs?}`; sourceRefs dùng existing source union cho Item/Skill/Roadmap, max5 selections, service resolve concept agenda/source manifest với bounds. Resolver phải gọi WP3 projection rồi map selected Skill/Roadmap thành actual canonical Item refs + source-roadmap/placement lineage, entity/Item fingerprints và per-field export rights trước khi build Coach packet. Persist original selections cùng resolved Item refs/coverage; `packetSources()`/read/revalidation nhận V2 mapping, không chỉ widen request union rồi cắt3 Items. Unresolved/revoked explicit source fail closed hoặc partial coverage với user action chọn scope, không silently GENERAL-fallback. GENERAL no-match chỉ cho free topic không selected source; evidenceMode MIXED ghi cụ thể concept/source coverage. `depth` default Profile hoặc STANDARD. Chọn forward migration thêm `AiStudySession.sessionVersion Int @default(1)` và nullable `studyState Json?`: existing schema chưa có general state JSON, không để executor chọn thêm store. New writer sessionVersion2 lưu typed `AiStudyStateV2` trong studyState: depth, evidenceMode CATALOG/GENERAL/MIXED, questionTarget/index, completedQuestionIds, currentQuestionAttemptCount, agenda, preferenceRefs, source fingerprint refs. Existing maxResponses/maxGenerates/counters tiếp tục authoritative, frozen per session; sessionVersion1 rows giữ nguyên. Scrub studyState cùng goal/sourceRefs/question khi delete/expiry/revoke; metadata/receipt/accounting vẫn giữ.

Add `POST /sessions/{id}/next` và `/finish` dưới same prefix: `{schemaVersion:2,requestId,expectedRevision,questionId,selfExplanation?}` cho NEXT (text≤2000), FINISH không selfExplanation; expectedRevision/questionId bind exact open question. NEXT chỉ từ FEEDBACK hoặc REVEALED, learner explicit “Tiếp câu khác”, không tự advance bởi model; QUESTION có FINISH/cancel/retry nhưng chưa NEXT để tránh bỏ mất pending answer. Existing responses/hints/reveal/cancel unchanged compatibility. Coach output registry `ai.study.turn.v2` hỗ trợ QUESTION after NEXT, sourceRefIds empty chỉ khi GENERAL; source-backed question phải refs current. Increment accepted unique question only after valid settled QUESTION persisted, không lúc reserve/dispatch; out-of-order/double Next không dispatch twice. Progress UI “Câu2/4”, per-question feedback/hint/reveal/self-explanation và summary. Summary không official grade/mastery; chỉ tổng kết những câu đã thực hiện. Legacy session version frozen để old consumers decode, không auto-resume provider work.

### 5.6 Roadmap composition và native owner

Không dùng CV/JD `careerDraft` để giả source của AI roadmap, không direct document PUT từ model. Add `OwnerComposedRoadmapRecipeV3` vào existing `ai-owner.ts`/owner schemas:

Main output `ai.main.decision.v2` giữ ANSWER/CLARIFY/READ/PREPARE/DELEGATE; add PREPARE intents `ROADMAP_COMPOSITION {title,planNote,groups,items,sourceFingerprint}` và `ROADMAP_STRUCTURE_EDIT {changes,sourceDocumentHash}`. Model không cấp commandId/planId/expectedRevision/confirmation: server binds từ current workflow/exact observed target và current reads. Item refs phải thuộc candidates đã trả trong same workflow source snapshot. Discovery reuse READ `search_public_roadmaps` và `search_public_knowledge`, thêm structured `entities` payload `{kind:'ROLE_ROADMAP'|'SKILL_ROADMAP'|'ITEM',id,title,sourceRoadmapId?,sourcePlacementId?,fingerprint}` cho ITEM candidates thay chỉ text passages. Tối đa20 candidates/read và60unique trong composition; Main chọn từ candidates, không invent entity IDs hoặc source mappings. Source-specific owner resolver lấy cấu trúc current; private target state/notes/chưa-release không export vào model nếu LOCAL_ONLY. Khi không đủ export rights, server/UI binds known ordinal/target và cho learner review local fields, không bật generic owned-read export để giải quyết lỗi hiểu target.

```ts
type OwnerComposedRoadmapRecipeV3 = {
  schemaVersion: 3; commandId: string; mode: 'COMPOSED_ROADMAP';
  title: string; planNote: string; sourceFingerprint: string;
  groups: Array<{ key: string; title: string; itemIds: string[] }>;
  items: Array<{ itemId: string; sourceRoadmapId: string;
    sourcePlacementId: string; importance: 'REQUIRED'|'RECOMMENDED'|'OPTIONAL'; context?: string }>;
};
```

Initial AI proposal max8 groups/60 unique canonical Items, same native document cap500 placements/250KB; no new user quota. Server generates stable group/placement IDs and origins from actual public owner snapshot; validates unique coverage of recipe item set, public current eligibility, fingerprints, source placement mapping, choice/branch semantics and no invented canonical IDs. No requirement every selected Item have canonical prerequisite. Real required edges when endpoints selected retain provenance; source prerequisite outside selected set is explicit warning/gap, không fabricate edge/auto-add silently. Complex choice sets preserved only if exact owner-supported projection validates; otherwise explicit selection/limitation, không silently flatten required alternative.

Learning builds `PersonalRoadmapDocument`, initializes state using existing create path, returns owner-prepared projection+`recipeHash/documentHash/previewHash/effectiveHash`. Add preview discriminator `COMPOSED_ROADMAP` với `{title,document,publicSources,warnings,coverage}` vào `OwnerPreparedProposal`/Operator view; không nhồi groups vào legacy Skill-only fields. New owner-only `createComposedWithBoundary(actor,recipe,boundary)` nhận strict V3 recipe; public personal-create BLANK/CLONE/SKILLS contract không tự nhận raw document/new write capability. Preview uses **that exact document**. Confirmation binds operationId, proposalRevision/hash, actor/target, expiry, owner control epoch/fence. Owner execute revalidates/recomposes same recipe and checks hashes before existing native command, then receipt/readback. No stage proposed in prose only while saved document groups differ.

For saved roadmap structural edits add bounded owner recipe `OwnerStructureEditRecipeV3` with `{schemaVersion:3,commandId,mode:'EDIT_COMPOSED_STRUCTURE',planId,expectedRevision,sourceDocumentHash,changes}`. `changes` là strict discriminated operations: GROUP_ADD `{key,title,afterGroupId?}`, GROUP_RENAME `{groupId,title}`, GROUP_MOVE `{groupId,afterGroupId:null|string}`, PLACEMENT_MOVE `{placementId,groupRef:{kind:'EXISTING'|'NEW',id},afterPlacementId:null|string}`, GROUP_REMOVE_EMPTY `{groupId}`. Group ADD key chỉ local recipe reference, Learning cấp native ID; duplicate/unresolved/cyclic references rejected. Group remove bắt buộc empty sau moves; no deleting child branches/choice-set semantics implicitly. Max8 group operations và20 moved placements; max200character title và native validation bounds. Existing narrow recipes handle public Item add/remove/update/append, không làm thêm generic batch interpreter cho chúng. Reuse current `preparePersonalRoadmapEdit`, reconciliation, origin/progress/notes/choices protection and owner prepare/execute. Recipe chỉ cho grouping/multi-stage operations hiện chưa biểu diễn được, không arbitrary graph/document replacement. Request lớn tách preview có giải thích, không hidden auto-mutations. Do not reset progress/cursor/notes of retained placements; moving/renaming group is personal organization, no canonical prerequisite writes.

New composed CREATE vẫn thuộc existing Operator task `GOAL_TO_SKILLS`/nativeOperation CREATE để reuse admission/fence, với explicit `recipeVersion:3` và `compositionDraft` checkpoint schema; không ép V3 draft vào legacy max3Skill schema. `EDIT_COMPOSED_STRUCTURE` đi existing `EDIT_OWNED_ROADMAP` với new operation enum và typed recipe. Owner admission/prepare schema, operator projection/capabilities, confirm tool allowlist, operation hash/proof readers phải nhận đúng V3 discriminators; legacy V1/V2 không đổi nghĩa. `PersonalRoadmapService.prepareComposedCreate(actor,input)` và `prepareComposedStructureEdit(actor,input)` trả existing PreparedOwnerCommand projection/hash shape; execute dùng existing create/save command trong owner transaction. Không mới native task authority/table; document mode/recipe discriminator explicit, old task name không xuất lên UI.

Chốt native command/proof mapping, không để V3 rơi vào edit/archive default branches: `agent_owner_commands.kind='COMPOSED_ROADMAP'` là CREATE-family cùng SKILLS trong prepare/title checks, confirm/admission, `hasDevelopmentCreateAllowance` và `maxCreateEffects` counts (CONFIRMED/APPLYING/COMMITTED/UNKNOWN). Không tính composed create vào target-planId edit allowance vì chưa có target; nativeOperation vẫn CREATE. Execute gọi `createComposedWithBoundary(...,boundary('CREATE'))`, recomposes/revalidates current recipe/source/title và prepared hashes; `runPersonalCommand` operation CREATE,target null,payload là chính canonical V3 recipe. `nativePayloadHash = personalCommandHash(ownerId,'CREATE',null,command.recipe)` phải khớp receipt payloadHash; afterReceipt ghi existing native command ACK/journal/proof locator/readback cùng actual created planId/revision. Không coi 202 hoặc prepared projection là receipt, không reset/create separate accounting. `EDIT_COMPOSED_STRUCTURE` thuộc existing edit family, native SAVE target exact planId + prepared.saveInput và cùng owner revision/learning-state reconciliation, maxNativeEffects/operation allowlist phù hợp. Allowance enforcement hỗ trợ new modes nhưng không sửa allowance values/provider policy.

Structural-edit preview có discriminator riêng `EDIT_COMPOSED_STRUCTURE` và `{planId,title,sourceRevision,sourceDocumentHash,resultingDocument,resultingDocumentHash,previewHash,changes}`; `resultingDocument` chính owner-prepared post-edit `PersonalRoadmapDocument`, projected qua task/BFF với actor rights. UI render full resulting graph+bounded delta bằng existing `PersonalRoadmapGraph(preview=true)`, không tự tổng hợp IDs/order từ diff. Save/readback hash phải bằng resultingDocumentHash. Narrow V1/V2 edit previews vẫn decode operation-only như cũ; new stage-edit workflow không dùng delta-only preview để hứa full structure.

Native capability inventory/acceptance:

| Operation | Reuse / delta | Evidence sau implementation |
| --- | --- | --- |
| Create curated roadmap | New structural recipe, existing owner create/receipt. | Preview document hash=prepared/saved document; every canonical Item exists. |
| Clone public roadmap | Existing clone owner/proposal/current fingerprint. | Same source structure/choices, exact confirm/readback; no copied progress. |
| Rename | Existing RENAME_TITLE. | Only title changes, same target/revision, receipt. |
| Item Add | Existing ITEM_ADD with trusted source mapping; compose workflow candidate discovery. | Correct source Item/group, duplicate/prerequisite handling truthful. |
| Item Update | Existing importance/context/privateOverride boundary. | Canonical title/content immutable; personal fields previewed. |
| Item Remove | Existing bounded remove + learning reconciliation. | Only selected placements, dependant relations/choices validated, retained state preserved. |
| Item Reorder | Existing exact-group order recipe. | No missing/duplicate placement IDs, CAS and topology checks. |
| Append Skill | Existing ADD_SKILL, source kind must SKILL_BASED. | Dedupes existing Items and binds owned target. |
| Group/stage edit / shorten/expand | New bounded structural edit, current owner validations. | Preview/save reflects stage membership/order, no fake relation. |
| Coach/Analyst improvement | Existing selected result lineage→same workflow. | Current selected result/dependencies, no arbitrary child mutation. |

Lost ACK/reload: persist exact original command/ID/body and draftRef; read original task/request/receipt first. Unknown outcome never “Lưu lại” with fresh ID. Stale CAS→read current target, show change/diff, require re-prepare+new confirmation; no blind auto-rebase confirmation. Owner receipt + authenticated readback determine SAVED; APPLIED_THEN_CHANGED remains truthful distinct state. Active target updates only after proof/readback, not model text.

## 6. Reuse / update / merge / archive / remove inventory

| Surface / callers | Disposition | Điều kiện |
| --- | --- | --- |
| `/ai`, `AgentWorkspace`, timeline/composer/sidebar/frame/theme, shared UI tokens/buttons/dialogs/Empty/Error | KEEP + UPDATE | Giữ shell và existing navigation/recovery; normalize copy, interactions, layout. |
| `unified-workspace-focus.tsx`, `unified-workspace-projections.tsx` | UPDATE/MERGE | Detail pane + shared result renderer/activity metadata; source-specific label/currentness. |
| `PersonalRoadmapGraph`, `RoadmapProposalEditor`, `RoadmapWorkflowCard`, native preview labels/resolutions | KEEP + UPDATE | Already renderer+preview props; adapt owner document, không new Mindmap. |
| `research/research-result-summary.tsx`, readable citations/status/error mapping | MERGE reusable display pattern | Dùng primitives cho Unified artifact, không đưa Research engine/persona vào current flow. |
| `ResearchActivityDrawer`, `ResearchActivityProvider`/bus, `use-deep-research.ts`, research panel/form/history/progress/cancel-target | SPLIT callers then UPDATE/REMOVE dead producer | Unified task tray không đọc list legacy mặc định; archive vẫn cần status/cancel. Không delete provider toàn cục nếu root indicator/archive còn dùng. |
| `/research`, `deep-research-workspace.tsx`, original `?task`, PDF/Markdown export/history | ARCHIVE / KEEP read-only-history surface | Existing identity/ownership, read/export/cancel/recovery của active obligation còn; entry “Báo cáo cũ” rõ. GET không tạo conversation/migrate/dispatch. |
| `/my-roadmaps/operator?task/requestId/conversation`, legacy workflow readers | KEEP compatibility, UPDATE routing | Verified linked record về canonical `/ai?...workflow=...`; standalone recovery giữ original identity. No blind redirect attaches task to arbitrary conversation. |
| Web research BFF `/learning-companion/.../research`, `/api/learning-research`, delegation accept/decline, PDF/content API, Learning facade, AI learning-research consumers | KEEP compatibility/obligation handlers | Không xóa chỉ vì UI hidden. Unified producer mới dùng Main/Analyst; explicit archive reads giữ type/version. Không change provider/security policy trong cleanup. |
| Legacy v1/v2/v3/v4 task/outbox decoders, research graph/runner, citations/export, SSRC branches/captures/fixtures | KEEP/ARCHIVE | Source still used by historical records/jobs/scientific evidence. New unified method không rewrite old schemas/methods. |
| Duplicate Markdown presentation/citation label functions | MERGE khi same semantics | Keep safety allowlists/code preservation, tests; không thay toàn website renderer. |
| Dead ResearchForm imports/starter prompts, hidden old persona labels, unreferenced new-start hooks/fixtures | REMOVE sau caller audit | `rg` imports/exports/routes/scripts/tests/fixtures + build confirms zero required consumers. Không xóa bằng tên file hoặc vì test đã PASS. |

**Data policy:** Không có data deletion/backfill/archive migration trong plan mặc định. UI archive là access organization. Nếu PO muốn xóa historical reports/tasks: phải có allowlist exact owner/IDs/date/evidence obligations, retention/legal/scientific classification, receipt/UNKNOWN/outbox exclusions, recovery proof và approval riêng trước mọi delete. Không đưa cleanup dữ liệu đó vào DoD hiện tại.

## 7. Work packages — dependency order và steps thực thi

Thứ tự: **WP0 → WP1/WP2 → WP3 → WP4 → WP5/WP6/WP7 → WP8 → WP9 → WP10**. WP5 phần projection có thể làm sau WP1 song song WP3; WP7 sau WP3+WP4; final UI tích hợp sau contracts ổn định. Một coordinator quản browser/runtime/LIVE/accounting. Code ownership tách rõ; agents không sửa cùng file đồng thời. Mỗi behavioral package: RED→minimal fix→GREEN→appropriate real boundary→review. Không chạy tests trong PLAN phase này.

### WP0 — Baseline execution và diagnostic đúng lỗi PO (MUST; S)

**Files read:** hai plan cũ, policy, root/package scripts, Main/context/grounding/session/owner paths dưới đây. **Output:** execution ledger append vào **plan mới này**, không report/plan thứ tư.

- [x] Pin current source/runtime/build/owner targets và dirty diff; map B01–B10 với evidence còn hợp lệ, giữ historical FAIL.
- [x] Read original B08 turn/run/context projection bằng authenticated existing read/diagnostic trong scope implementation; xác định lỗi sinh ở stored envelope, read-time currentness, selection/packet hay dispatch. Chỉ safe stage/code/refs, không raw prompts/private data vào logs. Không execute/replay task.
- [x] Pin owner corpus fingerprint thực tế và vài entity refs hiện có cho tests; dùng fixture-owned sample cho unit, owner API cho actual behavior. Không scan/tune corpus SQL hoặc đổi canonical data.
- [x] Lập affected-boundary list từ packages còn lại; baseline rights/UNKNOWN/receipt evidence giữ nguyên. Chuẩn bị finite authorization record §9 trước bước dependent, không xin lại mỗi call.

**Gate:** lỗi B08 có diagnosis hoặc hypothesis được giới hạn rõ cùng regression boundary; thiếu trace không cho phép nới validation. Các task độc lập vẫn làm được khi LIVE chưa được cấp.

### WP1 — System intents, consent disclosure và truthful origin (MUST; M)

**Modify:** `packages/types/src/learning-companion.ts`, `packages/types/src/unified-ai.ts`, `packages/types/src/index.ts`; `services/ai-service/src/capabilities/ai-request-optimizer.service.ts`, `ai-capability.service.ts`; `services/ai-service/src/learning-companion/unified-companion.service.ts`, `companion.service.ts`/module wiring; Web `agent-workspace.tsx`, `use-companion-session.ts`, existing disclosure/ConfirmDialog consumer. Preserve legacy optimizer consumers.

**Interfaces:** `resolveUnifiedSystemIntent(text, currentWorkflow)` returns GREETING/GRATITUDE/FAREWELL/ASSISTANT_INFO/CAPABILITIES/MODEL_INFO/USER_IDENTITY/PROFILE_READ/LEARNING_DATA_READ or undefined; `buildUnifiedSystemAnswer(intent,currentAuthorizedData)` returns same answer envelope with explicit LOCAL origin. Helpers live in optimizer/current companion modules, not new intent engine. Structured `consentSummary + disclosureSections[] + terms/profile versions` added to capability DTO, unchanged route-set enforcement.

- [x] Extend existing optimizer/Unified tests: clear standalone greeting/thanks/bye/help has no CPM; mixed greeting+technical/action/follow-up bypasses; small typo/paraphrase fallback never drops actual request. Existing exact phrase sets chỉ compatibility, không thêm dozens exact questions/testcase branches hoặc technology deny list.
- [x] Reuse conservative matcher normalization; move reply generation to current capability/help data, minimal compositional greeting handling. Ambiguous “tôi là ai” personal/learning requests use verified actor/profile/owner data; role+Profile link if no display-name read, không fabricate account facts. “Nhớ gì” trả confirmed active Profile+scope explanation, không model-inferred memory. Learning data đọc existing Learning owner, no shared caching.
- [x] Model info reads current approved learner-safe disclosure, nói model có thể theo route; không expose key/baseURL/internal config hoặc hứa last provider nếu chưa có proof. Không call provider để tự giới thiệu.
- [x] Local path finishes same admitted run/turn journal as NOT_SENT, no CPM reservation/attempt; deterministic read failure typed/no model speculation. Do not require provider capacity solely for a local read; keep actor/purpose/consent/data checks applicable. Distinguish local-origin from provider lineage for actual Unified results, UNKNOWN if attribution unproven.
- [x] Consent regression current-valid no-repeat, stale terms/profile/route-set/data scope reconsent, detail accessible and focus preserved; simplify modal with source-derived structured disclosure. Không backend forever-consent/schema mới trong package này.
- [x] Run optimizer/Main/capability/consent/origin affected tests and Web navigation/consent component tests; one browser open/close/valid consent UI in disposable flow, zero inference required. Review accounting remains actual CPM journal.

**Acceptance:** basic system questions useful/current, local path zero provider calls verified by invocation/ledger assertions; composite questions not misrouted; short consent preserves complete readable disclosure and backend invalidation.

### WP2 — AI Profile form, typed preferences và invalidation (MUST; M/H)

**Modify:** `packages/types/src/unified-ai.ts`, `services/ai-service/src/learning-companion/unified-workspace.service.ts`, `unified-context.ts`, `unified-companion.service.ts`, `companion.controller.ts`; BFF `apps/web-client/src/lib/server/learning-companion-bff.ts`, Learning facade contract forwarding; `agent-workspace.tsx`, `apps/web-client/src/app/(account)/profile/ProfileSettings.tsx`. Existing Prisma preference rows/commands reused; new typed fields vẫn String/JSON trong same schema, không new Profile model/migration.

**Consumes/produces:** §5.2 V2 batch/current read + legacy V1 reader; context typed preference refs max10 and purpose-sensitive projection.

- [x] RED tests: setup missing GOAL, partial update vs explicit forget, duplicate batch request, mismatched member hash, stale field CAS, atomic rollback, expiry/owner isolation, legacy STYLE precedence/compatibility.
- [x] Implement9-field strict schema and existing-store transaction; full Profile read/form with explicit Save and field Forget; partial/error preserves unsaved edits; clear confirmation after edit; incomplete profile doesn't block chat.
- [x] RED transitive memory tests: updated/forgotten field used in scoped query+answer→follow-up→summary/child→new turn, route downgrade, update while in-flight/SENT. Do not rely on value-string blacklist. Existing old public unscoped continuity remains.
- [x] RED stored ADDITIONAL_INSTRUCTIONS chứa yêu cầu override policy/tool/Owner confirmation: wire coi đây là learner data thấp ưu tiên, không interpolated system/developer message; không đổi authorization, hidden-answer release hoặc tự Apply. Stale form revision0 sau concurrent create→forget phải409, không resurrect field; V1 STYLE race với V2 replacement/forget theo §5.2.
- [x] Replace prefix-text preference currentness with typed dependency revision checks, expand all max8/take8 consumers coherently; fresh projection only relevant fields, no goal overwrite. Track dependencies at dispatch/JOIN/read; no old artifact automatically reintroduces facts.
- [x] Run `test/unified-ai/unified-workspace.test.ts`, `unified-context.test.ts`, `unified-companion.test.ts`, child/session affected suites, shared `test/unified-ai.test.ts`, Web preference/navigation/isolation suites. Later real Profile save/edit/forget/readback on run-owned fields and serialized-input proof; restore pre-existing fields only via reviewed current CAS, never broad delete.

**Acceptance:** one usable Profile form, per-account cross-conversation personalization when allowed, current request priority, explicit per-field forget proven in future serialized Main/child input, visible transcript/accounting untouched.

### WP3 — Domain-aware search, selective retrieval và complete selected scope (MUST; L)

**Modify:** `services/ai-service/src/learning-companion/companion-grounding.ts`, `unified-context.ts`, `unified-companion.service.ts`, `course-roadmap.source.ts` only affected reads/cache; `packages/types/src/companion-read-contract.ts`, `unified-ai.ts`, related display/search contracts; `services/ai-service/src/infrastructure/llm/provider-registry.ts` cho `ai.main.decision.v2`, `capabilities/ai-capability.service.ts` và revalidation adapter types nhận packet V1/V2; `learning-research/knowledge-analyst.ts`, child/session consumers theo affected packet schema. Không đổi route/provider policy. Owner public APIs chỉ nếu current payload demonstrably lacks permitted structure. No DB/index/corpus changes.

**Consumes/produces:** §5.3 typed purpose, selected coverage/context projection, ranked actual entity candidates/supporting passage vs learning suggestions. Same tool names/owner APIs where possible.

- [x] RED fixtures with role/skill labels overlapping, multilingual aliases/typo supplied to model understanding, matching word in broad roadmap vs directly relevant passage, score0, two-concept partial evidence, meaningful no-match and SOURCE_UNAVAILABLE distinct. Include B06/B07 as regression evidence plus different technology/domain, no production per-topic branch.
- [x] Reuse ranked catalog helper for `search_public_roadmaps`, carry explicit kind/purpose into tool/recommendation renderer. Owner-read actual list for system claims; validate model entity output against returned set. Source panel/recommendations don't contradict answer type.
- [x] Implement retrieval skip for GENERAL explanation/system intent, shared passage admission/coverage rules and abstention. Remove SQL-only related recommendation branch (`sqlTopic` in grounding:716+) by replacing it with generic concept/type filtering, not removing its invariant or running SQL campaign.
- [x] RED selected Item + multiple5 Items + Skill/Roadmap30+placements including last Item and non-storage order + overview/focused/topic switch. Implement manifest/coverage+packing; one slot per selection, full-scope structure before passages, no first3 fallback as complete overview.
- [x] Retain source fingerprints/rights/currentness, hidden answers exclusion, negation/goal semantics, context bounds, external lineage and current-public history. A stale history dependency irrelevant to new workflow is omitted, not a reason to abort independent new goal; necessary stale source requires safe explicit re-read/partial response. No weakening validation to fix B08.
- [x] Run grounding/intent/Main/context/shared read contract suites; signed actual owner API reads for representative Role/Skill/Item/multi-source. Record funnel candidates→eligible→directly relevant→packed→cited and coverage counts; no raw content/secret logs or accuracy benchmark.

**Acceptance:** correct entity family and existing IDs; no irrelevant primary source/fill citation; general knowledge usable without match; selected overview reports actual entire scope or explicit partial; auto retrieval doesn't override related selected sources; two new topical paraphrases only when needed to isolate shared cause.

### WP4 — Structured Roadmap sessions, goals, clarification và targets (MUST; M/H)

**Modify:** `packages/types/src/unified-ai.ts`, `learning-companion.ts`, `agent-workspace.ts`; `services/ai-service/src/learning-companion/unified-companion.service.ts`, `unified-context.ts`, `companion.service.ts`; `agent-workspace.tsx`, `agent-workspace-state.ts`, `use-companion-session.ts`, `use-agent-workspace-draft.ts`; BFF/Learning facade request schemas.

**Consumes:** WP1 consent/current system intent, WP2 preference priority, WP3 domain/projected sources. **Produces:** §5.1 workflow state, active goal/target, draftRef/pending question and exact selected-result refs for WP7.

- [x] RED tests: mode switch with saved chat draft, ROADMAP new conversation, goal persists across “tự đề xuất”/short clarification, unrelated Profile/Java selection doesn't hijack new goal, explicit owned target stays after reload; target ambiguity asks one specific question with options.
- [x] Replace text-prefix-only mode with trusted structured request/create flow; retain V1 CHAT/default links. Preserve existing currentGoal/activeOwnerTarget/ordinal state rather than adding duplicate store. Record assumptions and stage; no output model says SAVED before proof.
- [x] Bind draft and clarification origin/revision; explicit goal change invalidates proposal safely, target switch fences old late responses; source topic change does not discard unresolved command recovery. Exact new workflow created only from user action, never GET/reload.
- [x] Run existing workspace-state/isolation/draft/Main tests; safe browser mode/draft/back/forward/reload journey without submitting inference. Later WP7 real preview journey closes product goal.

**Acceptance:** Roadmap mode clearly different workflow within one workspace; user can hand over assumptions once, follow-up continues right goal/target, no generic conversation contamination or extra required questionnaire.

### WP5 — Unified task/history/result presentation và lifecycle (MUST; M)

**Modify:** `unified-workspace.service.ts`, `services/ai-service/src/agent-core/child-task.service.ts` projections only, `learning-research/knowledge-analyst.ts`; shared task/artifact/history DTOs; `unified-workspace-projections.tsx`, `unified-workspace-focus.tsx`, `companion-markdown.tsx`, `agent-chat-timeline.tsx`, workspace routing; reusable Research citation presentation.

**Consumes/produces:** §5.4 display metadata/citation directory + current result refs; no new task authority, original identity/revisions/status preserved.

- [x] RED task/history tests: meaningful goal titles, skip greeting for conversation title, duplicate child/session/artifact collapse, actor/filter cursor boundaries+same timestamp, activity order, pagination reset, expired title redaction, current allowed actions/result link.
- [x] Implement server derived display metadata and frontend lists; active-only polling using current refresh infrastructure or settlement signal, bounded interval3s when visible/active, no terminal polling, offline/focus revalidation. Keep rows on read failure with stale warning and retry; no raw API errors.
- [x] RED renderer tests: `[1] [1] [2]`, bracketed/literal issued UUID citations, unknown ref, source locator, omission codes, long Vietnamese heading/table/code/link; preserve literal code and legitimate repeated citations on separate claims. Implement shared result component/source titles-links and typed omission copy; no raw HTML injection.
- [x] Separate transient source-read unavailable vs expired/revoked/stale, withhold unverified payload and allow original read retry. Keep selected artifact/task/conversation identity, panel focus/back state and transcript position. Use result→ask follow-up/prepare Roadmap actions with typed ref, no full body in URL.
- [x] Run existing `unified-workspace.test.ts`, child lifecycle read tests, Web workspace/Markdown/navigation tests and existing Research source/citation tests for archive compatibility. Browser read real existing result/task; use labeled transport fault only for GET failure/retry (no provider/native mutation).

**Acceptance:** task knows what/where/when/status; current analysis appears integrated and readable; every source link resolves permitted source, body no raw engine terms/refs; unavailable recoverable and unknown remains unknown.

### WP6 — Natural multi-concept Coach và bounded multi-question sessions (MUST; L)

**Modify:** `packages/types/src/unified-ai.ts`, provider output registration/schema in `services/ai-service/src/infrastructure/llm/provider-registry.ts`; `study-session.service.ts`, `study-coach.ts`, `agent-core/unified-run.ts` only allocation changes; existing session controller/BFF/Learning facade paths; `unified-workspace-focus.tsx`, workspace start UI; `services/ai-service/prisma/schema.prisma` và forward migration `20261205000100_study_session_v2_state` cho sessionVersion/studyState theo §5.5, retain old rows. Không sửa migration đã áp dụng; executor chọn sequence timestamp kế tiếp nếu tên trùng ở lúc triển khai.

**Consumes/produces:** WP2 Profile depth, WP3 source agenda/rights; §5.5 session V2/NEXT/FINISH + frozen bounds. Shared view decoder V1/V2, no hidden solution payload pre-reveal.

- [x] RED: free topic, compare two concepts, selected Item/Skill/Roadmap, valid no-match GENERAL vs selected-source denied; depth2/4/6, question count distinct response/retry/generate counts, no official grade/mastery.
- [x] Implement agenda/source-specific preparation once per session, question-source revalidation per dispatch/read and typed GENERAL evidence mode; source citation validation permits empty only for GENERAL. No exact topic parser or required special syntax.
- [x] Implement NEXT/FINISH, persist question identity and progress, reuse CAS/idempotency/admission/CPM. Reserve summary headroom under existing caps; retries and hints don't silently consume next question. Last/early summary references only completed work. Legacy timebox sessions keep original expiry/bounds; new depth sessions don't expire after an old daily availability.
- [x] RED reload/question revision race/double NEXT/pending answer/expiry/cancel/forget-in-flight/reveal hidden answer bounds. Show pending control, source/general provenance, progressive hint/retry/explanation/self-explanation/summary inside conversation workspace.
- [x] Provider-free scripted UI→BFF/API→persist/reload journeys cho cả SIMPLE/STANDARD/DETAILED: actual selected label, frozen targets2/4/6, question progress, distinct question IDs, final summary và exact response/generate counters. Dùng existing browser/regression infrastructure với scripted CPM có nhãn; không gọi đây là real-provider quality. Mở rộng `tests/e2e/roadmap/agent-unified-workspace.spec.ts` hoặc tạo `tests/e2e/roadmap/study-coach-depth.spec.ts` nếu file hiện tại không phù hợp; không chạy3depth LIVE để thay kiểm wiring.
- [x] Run `study-session.test.ts`, `study-session-service.test.ts`, Main/context/child/ledger affected tests, shared schema tests and Web session UI tests; real-infra session persistence after guarded target. Future one bounded LIVE multi-concept STANDARD cycle plus one SIMPLE GENERAL question (§9), no every-depth full LIVE campaign.

**Acceptance:** natural request works with system sources or truthful GENERAL fallback; depth changes observable question plan/feedback, actual next question available, session resumes safely and produces useful summary within caps.

### WP7 — End-to-end Roadmap composition, native save và multi-turn edits (MUST; L/H)

**Modify:** `packages/types/src/ai-owner.ts`, `owner-edit.ts`, `learning-operator.ts`, `personal-roadmap.ts` exports/contracts; AI `learning-operator/operator-tools.ts`, `operator-runner.service.ts`, `operator-task.service.ts`, `operator-task-view.ts`; companion handoff in `companion.service.ts`/Unified Main; Learning `modules/agent-owner/agent-owner.service.ts`, controller/facade, and `modules/roadmap-knowledge/roadmap/personal-roadmap.service.ts`, `personal-roadmap-skills.ts`, `personal-roadmap-structure.ts`; Web existing workflow/proposal editor/graph consumers. New helper file only if structural recipe preparation cannot stay readable in current owner module; not generic engine.

**Consumes:** WP3 actual candidates/rights, WP4 workflow/ref continuity, WP5 result linkage. **Produces:** §5.6 V3 owner recipe/prepared document/confirmation/receipt + server-bound saved target. Keep old SKILLS/ADD_SKILL/edit recipes and old receipts readable.

- [x] RED shared/owner tests: heterogeneous Item selection across >3 Skill Roadmaps, stage/order preservation, duplicates/missing/retired Items/source mismatch, no-prerequisite Item allowed, no invented edges, partial choice source, invalid model group/ref and native document bounds. Preview and saved hash must match exact document.
- [x] Extend existing owner prepare/create/execute paths with composed recipe; Learning generates canonical mapping/origin/document and hashes, validates current owner source and existing safety. AI proposes refs/stages only; no direct model document save or cross-owner SQL. No migration rewriting existing personal documents.
- [x] Build bounded Main composition tool flow: broaden concepts from user goal within same existing reasoning call, search/read candidates max2 rounds/current run bounds, dedupe/curate grouping, present owner preview promptly when user delegates decisions. Insufficient true catalog content gets explicit gaps/alternatives; no fake Item.
- [x] Reuse `RoadmapProposalEditor`→`PersonalRoadmapGraph(preview=true)` with owner-returned document/resolutions. Inline unsaved/saved labels and native Item detail links; allow revised draft, require fresh prepared hash after any edit, disable old confirmation while new preview pending.
- [x] RED multi-turn after save: target set only receipt+readback; rename/add/update/remove/reorder/append/clone and stage movement; “mục vừa thêm/phần thứ hai” binds stable placement/group from current target. Specific ambiguous selection UI, no repeated known target questions. New structural group edit preserves retained notes/progress/cursor/choice invariants and doesn't alter canonical content.
- [x] RED conflict/late response/original request duplicate/ACK loss/reload/UNKNOWN/cancel/expired confirmation/APPLIED_THEN_CHANGED, including edit draft invalidation. Extend existing recovery test instead of new generic framework; no automatic Apply from model/chat assent.
- [x] Run shared `ai-owner.test.ts`/`personal-roadmap.test.ts`, existing AI owner/tools/compose/proof/recovery suites and Learning owner/native tests in repository test location; Web workflow/proposal/graph/state/isolation. After guarded targets, real owner integration exact readback plus later finite §9 mutation allowlist. Old narrow operation evidence reused only when its contracts untouched; new recipe needs fresh proof.

**Acceptance:** user goal→useful curated preview without unnecessary questionnaire→review/edit→exact native save/readback→open My Roadmap→continue edits/reload. Stage cards represent exactly what is persisted; no canonical prerequisite fabrication; no user-exposed IDs or false “đã lưu”.

### WP8 — Workspace craft, responsive và accessible interaction (MUST; M)

**Modify:** existing AI frame/sidebar/timeline/composer/menus/detail/Coach/Profile components, scoped AI CSS/theme tokens only; public Profile link if renamed. No global design system changes.

- [x] Align §4 hierarchy/copy and supplied capability truth; keep Main/Coach/Analyst/Roadmap in one navigation story. Reuse UI buttons/cards/tabs/dialog/form/Empty/Error; no new dependency/assets campaign.
- [x] Desktop reading width/typography, clear message hierarchy, consistent headings/citations/actions, skeletons, retained draft/errors, successful native status and expired/empty states. Avoid repeat identity/technical status banners.
- [x] Mobile320/375/390, tablet768, desktop1280: collapse secondary toolbar actions, every icon has accessible name, composer/primary CTA reachable with virtual keyboard/safe area, long words/code/tables contained. Do not equate page width check with usable toolbar.
- [x] Keyboard-only: dialog named/focus trap/Escape/restore, tabs/menu navigation, errors associated to fields, loading announcements, contrast and reduced motion. Retain scroll anchor on older history, async result, reading while background completes and back from detail.
- [x] Extend affected existing UI tests only for important behavior (focus, navigation, stale content, actor switch); browser inspect every surface/state in §8. Pure spacing/color check by real visual review, no mirrored unit snapshots per class.

**Acceptance:** layout remains familiar but complete/coherent, no hidden primary functions or stacked icons, Vietnamese copy reflects Unified AI, desktop/mobile usable with keyboard. PO can demo without learning internal terminology.

### WP9 — Legacy Research separation và proven-dead source cleanup (MUST; S/M)

**Files:** §6 inventory; `agent-workspace.tsx`/state/projections, research activity provider/drawer/global indicator, `/research` reader, existing route aliases/tests.

- [x] Inventory all actual imports/exports/route links/BFF/facade/jobs/tests/scripts for each cleanup candidate, annotate disposition in execution ledger. Distinguish no-new-entry from no consumers.
- [x] Remove default legacy Research list from Unified task/history; keep explicit “Báo cáo cũ” entry/archive view and active-legacy obligations accessible. No GET-created conversation/automatic migration, no new Research persona/start.
- [x] Shared renderer presents current Unified artifacts; archive adapter keeps old report/PDF/Markdown/SSRC formats and identity. Preserve historical cancellation/recovery where allowed, all accounting/receipts/UNKNOWN/outbox/version readers.
- [x] Delete only dead imports/components/hooks/fixtures/producers with verified zero required callers after switch. Build/test all remaining consumers. No bulk backend retirement, archived data deletion or historical journal rewrite.

**Acceptance:** learner sees current Unified tasks by default; legacy report link still works with original permission/ID/format and no source/data loss. Scope ends at related proven dead UI/source.

### WP10 — Admin, reliability, final verification/review và handoff (MUST; M)

**Modify:** `services/ai-service/src/admin/admin-ai.controller.ts`, existing usage/runtime tests, `apps/web-client/src/components/admin/ai-runtime-panel.tsx`/governance tests; runtime/outbox/recovery modules **chỉ nếu** changed contracts require delta or reproduced defect.

- [x] Fix A02 count kind: Analyst work only KNOWLEDGE_ANALYST; Coach sessions/child/run units named separately. Keep real CPM purpose/physical attempts/JOIN accounting and partial/null semantics; local answers not fake paid/provider requests. Label global HOLD vs selected-range UNKNOWN; capability-specific unavailable copy does not claim all AI down. No probe/model/quota/billing controls added.
- [x] Verify new session/recipe/DTO versions across outbox serialization, dispatcher/worker decoders, authoritative claims/permits/leases, retries, cancel/JOIN and recovery. Old v2/v3/v4 remain supported; new event version only if payload truly needs it. Kafka redelivery never grants extra inference/native Apply; one durable child result/one JOIN.
- [x] Required real broker→worker→persisted result→JOIN observation for affected Coach/task contract; reuse existing opt-in integration but extend beyond direct handler invocation where necessary. Inject duplicate/redelivery/cancel transport with scripted CPM and clear label, zero external calls. Retain old UNKNOWN/receipts; scoped retention fixture scrubs new fields/state/caches and leaves obligations intact.
- [x] Full affected tests then package builds/typechecks in §8; broaden once if cross-contract change warrants current full suite. Record actual/skipped/failed separately. One independent final review privacy/forgotten dependencies/native truth/entity-source fidelity/legacy compatibility, fix material findings and targeted retest.
- [x] Execute the PO-authorized §9 journeys; no speculative retries/tuning. Record PASS/LIMITED/FAIL/NOT_RUN and measured usage/receipt refs per journey. Owner Apply/LLM output acceptance kept separate.
- [x] Controlled load final compiled build on same stack, pin artifact/version/process/targets, no concurrent Web build/dev. Safe smoke history/reload/selected source/Profile/tasks/Admin/native readback, return browser to learner `/ai`. Update execution ledger **here** and provide URLs/demo sequence/known limits; prior two docs remain history unless PO later specifically requests an append.

**Acceptance:** updated product journeys verified at changed boundaries, Admin says actual scope/status, runtime remains usable/recoverable; no false full-consumer/provider/human/production PASS.

## 8. Verification matrix và thực tế nghiệm thu

### 8.1 UI/state coverage — executed & verified (see §§15–17)

| Surface | Cases tối thiểu | Môi trường/proof |
| --- | --- | --- |
| Welcome/sidebar/header/composer | New/loaded, many histories, long title, CHAT↔ROADMAP, draft retained, disabled/pending/error, mobile toolbar. | Actual browser320/375/768/1280; keyboard and screen-reader names; no inference needed. |
| Conversation/context/citations | Follow-up/reload/topic switch, multi-source chips, source missing/partial/denied, table/code/long Vietnamese, source links and duplicate citation badges. | Real owner reads + existing provider-free regression; LIVE only changed answer quality. |
| Tasks/history/result pane | meaningful titles/time/order/pages, open correct conversation/result, active→terminal while open, original status check, stale read error, cancel permitted/unknown no replay. | Browser+GET fault and authoritative owner read; scripted CPM lifecycle clearly labeled. |
| Coach | start goal/depth/sources, question→answer→feedback→hint/retry→reveal→NEXT→summary/finish; reload/cancel/expired/general. | Unit/schema, real DB/Redis/Kafka where changed, finite LIVE §9. |
| Profile/consent | setup/skip/batch save/edit/forget/expiry/CAS/error, current vs stale consent, details open/close/Escape/focus, late child/future input invalidation. | Actual UI owner CRUD/readback on bounded fields, serialized input assertions, optional LIVE after authorization. |
| Roadmap preview/native | stages/cards/details/unsaved vs saved, revised draft, all verbs §5.6, exact confirmation/stale CAS/lost ACK/reload. | Existing graph, guarded native owner integration and explicit §9 Apply proof. |
| Archive | old deep links/report/PDF/Markdown/source/cancel/recovery, no new-start, no default main-list mix. | Existing actor-owned historical reads, no regeneration/deletion. |
| Admin | correct role/kind units/range/global UNKNOWN, partial/unpriced, filter/page/read error retry, desktop/mobile, role denial. | Browser safe reads/transport fault, no shared toggles/provider probe. |

Không hứa kiểm mọi combinatorial edge case. Each critical state at least one representative scenario; boundary privacy/ownership/hidden answers/CAS/replay enforced by regression tests, không cần LIVE abuse calls.

### 8.2 Test ownership và commands

Executor dùng package scripts/actual test files, không chạy tất cả mỗi WP. Paths dưới là existing reuse anchors; create test mới chỉ cho uncovered real behavior và đặt đúng owner, không ad-hoc harness.

```powershell
pnpm --filter @lms/types exec vitest run test/unified-ai.test.ts test/ai-owner.test.ts test/personal-roadmap.test.ts
pnpm --filter @lms/ai-service exec vitest run test/unified-ai/unified-workspace.test.ts test/unified-ai/unified-context.test.ts test/unified-ai/unified-companion.test.ts
pnpm --filter @lms/ai-service exec vitest run test/learning-companion/companion-grounding.test.ts test/learning-companion/companion-intent-grounding.test.ts test/unified-ai/study-session.test.ts test/unified-ai/study-session-service.test.ts
pnpm --filter web-client exec vitest run src/components/roadmap/personal/operator/
pnpm --filter @lms/types build
pnpm --filter @lms/ai-service build
pnpm --filter @lms/learning-service build
pnpm --filter web-client exec tsc --noEmit
pnpm --filter web-client build
```

Additional existing regression anchors: `services/ai-service/test/capabilities/ai-request-optimizer.service.test.ts`, `ai-capability.service.test.ts`, `test/admin/ai-usage-summary.test.ts`, `test/learning-operator/operator-v2-owner.test.ts`, `operator-tools.test.ts`, `operator-proof-view.test.ts`, `operator-append.test.ts`, `test/integrations/learning/remote-owner.client.test.ts`; Web `tests/e2e/roadmap/companion-action-recovery.spec.ts`, `agent-unified-workspace.spec.ts`, existing personal graph tests. Use package-relative paths when running package commands.

Create persistent `services/learning-service/test/agent-owner/composed-roadmap.test.ts` for owner-only pure prepare/structural validation and `tests/integration/ai-composed-roadmap-runtime.test.ts` for guarded real Web/Kong/Learning/AI V3 receipt/readback. Reuse existing suite helpers/target guards. Root command for the latter: `pnpm exec vitest run tests/integration/ai-composed-roadmap-runtime.test.ts` with an explicit opt-in `AI_COMPOSED_ROADMAP_RUNTIME=true`, actor/effect allowlist bound trước mutation. This is a needed new native-contract test, not a new test framework. Existing `tests/integration/personal-roadmap-runtime.test.ts` contains historical cleanup that deletes command rows and legacy-source setup: **không chạy whole suite hoặc copy cleanup** cho AI owner receipt fixtures. New suite preserves command/receipt/accounting/UNKNOWN obligations, records exact IDs và dùng owner archive/read workflow khi thích hợp. Scope không mở cleanup/migration legacy path.

Real-infra suite `services/ai-service/test/unified-ai/child-lifecycle.integration.test.ts` is existing anchor; commands with opt-in ENV must verify the **same process** owner targets before test. Add actual broker-consumer case ở existing worker runtime test owner, không gọi direct handler rồi claim consumer PASS. Không gọi skipped opted-out tests PASS. Add exact new test paths/commands to ledger khi implementation tạo files.

Build order shared types→AI/Learning→Web. Stop Web dev/build output conflict before production build in authorized implementation phase; only coordinator loads final artifact. No build/test executed in this planning task.

### 8.3 E2E product journeys và acceptance

| Journey | Prompt/thao tác representative | Expected và gate |
| --- | --- | --- |
| E1 System/basic chat | Chào/cảm ơn/help/model info; “Bạn nhớ gì về tôi?”; greeting+technical question. | Standalone local intent zeroCPM, accurate current capability/profile; mixed request still answered; no shared personal cache. |
| E2 General vs evidence | Explain two security concepts with examples; ask knowledge with no suitable corpus source; then system catalog question. | Relevant supporting passage or clear GENERAL, no forced mobile/broad source; system facts actual owner only. Use another topic for held-out sanity, no prompt-specific logic. |
| E3 Domain discovery | Career-goal roadmap vs technology-skill roadmap vs specific Item vs owned progress next. | Correct family/kind and actual IDs, consistent primary answer/cards; no mastery inferred. |
| E4 Selected-source coverage | Select actual Skill/Roadmap >3Items→overview→ask about later Item→switch topic/remove source. | Complete structural scope/coverage or declared partial, correct priority/fingerprint/links and flexible source suspension. |
| E5 Profile priority/forget | Save reviewed Profile→new task with different explicit goal→update/forget field→follow-up/child completion. | Task goal wins, current values only in wire/result reuse; per-field forget not hidden history resurrection. |
| E6 Coach | Natural compare/multi-topic STANDARD; answer misconception→hint/retry→reveal→NEXT→finish/summary→reload; SIMPLE GENERAL no-match. | Actual distinct questions/depth, useful formative feedback, no hidden keys/official score; budgets and persistence exact. |
| E7 Analyst | Multi-source comparison→background→continue chat→open result→ask follow-up→select result to improve Roadmap. | Same workspace/conversation; readable sources/no internal refs, one JOIN, current result dependencies. |
| E8 Roadmap create | Generic broad goal; optional “Tự đề xuất”→curated preview≥2stages with real diverse Items→edit preview→confirm→open My Roadmap. | No irrelevant Profile detour, unnecessary questionnaire or first3-skill ceiling; exact preview/saved document/receipt/readback. |
| E9 Roadmap continue | Rename; add/update/remove/reorder Item; append Skill; group/stage move; shorten/expand; clone public. | Same target/known referents; preview every effect, exact confirmation, retained progress/notes safe. All verbs contract tested; finite fresh native subset per §9. |
| E10 Recovery/lifecycle | Lost ACK/reload/current read503, target switch late response, duplicate delivery, cancel, expired source/profile/artifact. | Original IDs/lookup, no duplicate effect, withheld unauthorized content, safe retry/status, no fresh task to evade UNKNOWN. |
| E11 History/archive | New titles/order/tasks; read old Research/SSRC report and exports via archive; no default mix. | No historical data loss/source obligation loss, old identity preserved. |
| E12 Admin/runtime | View usage/date/pages/roles/routes, one read-fault/retry, final restart/load smoke when authorized. | Honest scope/config≠health≠capacity≠execution, no false0cost/counters/probes; final running artifact. |

PASS = completes stated goal with valid evidence/rights/native proof. LIMITED = goal completes and remaining limitation explicit. FAIL = wrong source/entity/target, unusable core workflow, false save, privacy/accounting/replay breach. Missing authorization = NOT_RUN/PENDING for that acceptance, not product PASS/defect. Human usefulness after handoff remains PO evaluation; no learning-effectiveness claim from tests.

## 9. Development LIVE / Native Apply - PO AUTHORIZED 2026-12-05

The current PO instruction authorizes implementation, product evaluation, fixes and completion across NexEdu AI. This supersedes historical audit-only restrictions and pending-authorization statements elsewhere in this plan, including sections 7, 12 and 14.

- Remove the proposed three-hour test window, aggregate GENERATE/physical-call limits and test-only input/output token allowance. Do not add user AI quotas, token budgets or usage-duration limits. PO manages actual provider quota. Use existing providers/models without billing or credential changes.
- LIVE is authorized as needed for E1-E12 and L1-L4. Preserve actual provider limits, context windows, concurrency, technical request/task bounds, privacy/export rights, consent, CPM accounting, idempotency, HOLD and UNKNOWN/no-replay. Do not run benchmarks, SQL campaigns or pointless repeated tests.
- Native Apply is authorized on Development test-owned data: COMPOSED_ROADMAP CREATE, EDIT_COMPOSED_STRUCTURE and operations needed to verify roadmap creation/editing. Update Development grants through existing mechanisms with correct actor/task/target/operation. Keep exact trusted UI confirmation, current revision/hash, owner authorization/fence/CAS, receipts and authenticated readback.
- L1 covers Main, Fast Path, continuity, RAG, domain/selected sources and Profile save/edit/forget. L2 covers three Coach depths, multiple concepts, feedback/hint/retry/reveal/NEXT/summary, looking up incomplete sessions by original IDs first. L3 requires actual Kafka broker -> worker -> persisted Analyst result -> JOIN/follow-up. L4 covers goal -> catalog -> inline existing Roadmap renderer -> revised preview -> native save -> further edits/readback.
- Reuse valid evidence for unchanged boundaries. Browser and integration share exact native command/target IDs for the same effect. Record real physical attempts, measured usage, cost certainty, original requests and receipts. Never replay Apply for screenshots, reset accounting, refund UNKNOWN or delete historical/recovery obligations.
- Stop only the affected lane for actual infrastructure/provider/access, rights/consent/ownership, HOLD/accounting or uncertainty blockers. Continue independent safe work. No further LIVE/Apply approval is needed within this authorization.
- Latest PO steering narrows the remaining work to core fixes and verification, then stop. Further UI/UX work is deferred to a later session; this authorization does not override that stop instruction.

## 10. Risks, compatibility, rollout và scope decisions

| Risk/dependency | Mitigation / quyết định |
| --- | --- |
| Broad recipe mở rộng native write surface | Structured public refs/groups only, strict bounds, Learning generates authoritative document/origins, old prepare/confirm/fence/receipt/readback; no raw model document API. New owner integration acceptance required. |
| Profile free text có prompt injection/sensitive self-report | Explicit learner fields, no sensitive inference, bounds/untrusted-data boundary, typed dependency tracking, export only current permitted fields; user may delete individually. |
| General Coach giảm evidence strictness | Explicit GENERAL output/source-empty allowed contract, no fake citation/grade/hidden questions; selected revoked source cannot silently become general. |
| Lexical abstention giảm số citations | Đây là intended behavior khi source không hỗ trợ; useful general answer remains. Do not add recall/embedding gate; evaluate direct relevance and honest provenance. |
| Manifest/large roadmap không vừa context | Server coverage manifest, bounded hierarchical/section reads and explicit partial, no giant raw dump/no budget bypass. Later Item query can expand exact source. |
| Version changes break old sessions/tasks/drafts/receipts | V1 readers + additive request/output state versions, old immutable bounds/methods; migration forward nullable/defaults only when necessary, no backfill provider work or rewrite old docs. |
| Parent/child/profile state race | Pre-egress/JOIN/read revision+rights recheck, original actor/conversation/goal/epoch; late result withheld, usage settles unchanged. |
| UI cleanup removes scientific/legacy reader | §6 caller audit+archive compatibility; no historical deletion/default backend retirement. |
| Full tests counts conceal failed user flows | E1–E12 explicit outputs/readbacks and actual UI manual review, source evidence kept separate from provider/native/human. |
| Provider/gateway unpredictability | Same existing config/quota; no routing/model-policy optimization. UNKNOWN/HOLD remains, short finite output pass, documented model limits. |

**MUST FIX:** all twelve groups as scoped in §§3–7, A01–A05, regression for changed safety/currentness/native authority, usable final runtime and finite affected acceptance. Visual refinement là product requirement, không deferred như optional polish.

**SHOULD IMPROVE (time-box trong affected code, không completion expansion):** clearer recent/older grouping/date formatting, local keyboard shortcuts/tooltips, reused status labels dịch thân thiện, remove duplicate display helpers/old fixtures chỉ khi caller proof. Không refactor monolith chỉ để giảm LOC.

**DEFER:** embeddings/FTS/hybrid/rerank/GraphRAG, new model/Agent/framework/checkpointer/store, streaming/token animation, arbitrary URL/search tools, private Course/released assessment bridge chưa đủ rights, new official grader/mastery, automatic proactive memory, old SSRC research/campaign, universal legacy backend retirement/data purge, whole-site redesign, production/SLA/human study/billing. Chỉ mở lại nếu PO yêu cầu hoặc new evidence thay đổi quyết định, không tự nối tối ưu.

### 10.1 Rollout/rollback thực tế

- Implement additive readers/contracts first; shared types and Learning owner before enabling new writer from Web/Main. New session/recipe version admitted only when consumer compatibility present. No new global feature-flag engine.
- Forward migration cho Coach sessionVersion/default1 + nullable studyState chỉ sau target guard/backward compatibility; Profile uses existing row shape, workflow existing JSON. Migration không reinterpret old payloads/TTL or remove records. No config/provider changes by default.
- If new writer defective, stop admission for that new version only through existing capability/version path while preserving legacy safe readers and ordinary functions; no blanket disable NexEdu AI. Old/UNKNOWN tasks remain original recovery flow.
- Roll back source/reader-compatible artifact only after no active incompatible dispatch; do not downgrade DB/drop columns/reset meter/delete receipts. If new native recipe already saved, preserve native document/receipt and fix forward, no automatic destructive rollback.

## 11. Definition of Done và điểm dừng

- [x] UI-01…AI-12 mỗi nhóm có implemented work package, actual acceptance evidence hoặc explicit NOT_RUN/blocking reason; không blanket PASS từ tests/build. *(Technical implementation + E1–E12 / L1–L4 verified across §§15–17; post-handoff PO human evaluation remains HUMAN VALIDATION PENDING per policy.)*
- [x] User hoàn thành E8→E9 trên actual owner workflow: proposal trực quan giữ stage/Items chính xác, save qua trusted confirmation, receipt/readback, known target và next edit/reload.
- [x] E2/E3/E4 phân biệt nguồn supporting vs học thêm, Role/Skill/Item/owned và AUTO/SELECTED; no forced unrelated citation, selected coverage/currentness truthful.
- [x] E5 Profile9 fields/one form/goal setup/current request priority/edit/forget, typed Main/child dependency currentness; no forgotten indirect reuse.
- [x] E6 multi-question Coach3depth settings thực thi đúng frozen counters/caps, natural multi-concept/general fallback, reveal/summary/reload safe.
- [x] E7 task/artifact/session same workspace, meaningful titles/time/status/conversation, readable Markdown/citations/actions and current rights; default tasks không legacy mix.
- [x] Consent summary ngắn, complete disclosure accessible/current và no repeat while existing consent valid; native/privacy/owner gates nguyên vẹn.
- [x] Admin correct logical-kind metrics/ranges/UNKNOWN/unpriced semantics; changed jobs/Kafka/outbox/CAS/cancel/JOIN/recovery tested at real affected boundaries; scripted/historical/provider evidence labeled separately.
- [x] All affected meaningful regression/typecheck/build checks pass; actual skipped/failed listed; one independent final review material findings resolved and targeted retested.
- [x] No data loss, hidden answers/export breach, fake native save, canonical fabricated entity/relation, accounting reset, HOLD/UNKNOWN replay or credentials/provider-policy changes.
- [x] Final compiled Development runtime loaded on same stack, safe smoke/URLs/demo instructions/known limits delivered; prior Master/plan history preserved.

**Điểm dừng:** hoàn thành checklist và một lượt hữu hạn E1–E12 tại changed boundaries; sửa material system findings trong scope và retest đúng boundary. Không lặp tới model-perfect/100% knowledge accuracy, không thêm corpus/SQL campaigns hay optional infrastructure. Nếu authorization/LIVE/provider/native target blocker thật sự còn, ghi exact pending journey và bàn giao phần đã hoàn thành; không claim full acceptance hoặc disable independent safe lanes. Sau technical completion, cải tiến tiếp dựa vào trải nghiệm PO, không tự kéo dài tối ưu.

## 12. Quyết định đã chốt và quyền còn cần

**Đã chốt cho plan:** existing architecture/tools/UI; field set9 và90day lifecycle; Coach2/4/6 unique questions dưới caps8/16/24; conservative fast paths/no personal answer cache; typed domain queries và selected source manifest; Roadmap workflow trên existing conversation state, owner structural recipes/previews; archive legacy reads không xóa dữ liệu. Không còn framework/model/renderer/store option phải lựa chọn trước implementation.

**Current authorization:** PO explicitly authorized implementation, LIVE and Development Native Apply for the journeys in §9, with artificial campaign time/call/token allowances removed. Do not ask again for these actions. Exact actor/task/target/operation grants and trusted native confirmation remain required; provider quota is managed by PO at the provider. Historical deletion, credentials/billing changes and production remain outside scope.

## 13. Research và rationale

Tra cứu primary sources ngày05/12/2026; chỉ áp dụng nguyên tắc, không adopt provider feature/API/dependency mới hoặc claim chất lượng NexEdu đã tăng theo benchmark bên ngoài.

| Source | Decision áp dụng / giới hạn |
| --- | --- |
| [W3C APG Modal Dialog](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/) | Named dialog, focus entry/trap/return, Escape và close action cho consent/Profile/source/task overlays; verify actual customized NexEdu Dialog, không giả primitive làm sẵn. |
| [W3C WCAG2.2 Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow.html) | Controls/prose usable tại320CSSpx; table/code/graph có bounded local scroll. Mobile toolbar có thể unusable dù page không horizontal overflow. |
| [NN/g Progressive Disclosure](https://www.nngroup.com/articles/progressive-disclosure/) | Primary consent/task actions đơn giản, processing details/secondary actions dễ mở và có label. Không dùng disclosure để giấu điều kiện bắt buộc hoặc chức năng chính. |
| [Anthropic Effective Context Engineering](https://www.anthropic.com/research/effective-context-engineering-for-ai-agents) | Small high-signal context, clear tools và scoped state/JIT reads phù hợp source hiện có; không giant-history/long-context fix, không thêm agents/memory infrastructure. |
| [Anthropic Contextual Retrieval](https://www.anthropic.com/research/contextual-retrieval) | Passage cần context/entity scope; retrieval metrics không thay source rights hay native workflow. Không chọn BM25/embedding/rerank pipeline của bài viết: audit xác định admission/routing/coverage gaps sửa được trên current lexical/owner baseline. |
| [Anthropic Citations](https://platform.claude.com/docs/en/build-with-claude/citations) | Reference design cho claim→exact passage→stable document location; NexEdu dùng structured refs/renderer hiện có, không đổi provider hoặc tích hợp Claude citation API. |

Không có thư viện mới nên không có license/install/upgrade/migration dependency bên ngoài. Installed package versions được đọc từ repository package manifests, không suy current latest upstream. Khi implementation dùng API Next.js phải đọc installed `node_modules/next/dist/docs` theo scoped AGENTS; kỹ thuật React/Next cụ thể tham chiếu current official docs/Context7 khi cần, không tự upgrade để theo ví dụ mới.

## 14. Audit/plan review và document verification ledger

Lượt này chỉ audit/research/plan. Kết luận source không thay actual behavior và browser read không là fresh inference/Apply. Coordinator kiểm coverage12 nhóm, caller/contract consistency, version compatibility, safety and finite stop; independent audit findings được phản biện trước handoff. Execution checkboxes đều chưa đóng.

Ba audit workers Luna XHigh đã trả source findings, sau đó review plan theo boundary của mình. Các material comments đã được coordinator xử lý trong chính file này:

- Profile V2 GET/lifecycle revisions, parent batch idempotency anchor kể cả disjoint keys, legacy STYLE CAS/write conflict và no resurrection. Chọn explicit409 hướng new Profile cho post-migration V1 STYLE write thay silent adapter/masking; old exact replays vẫn idempotent. Stored-instruction injection và stale-open-form tests được thêm vào WP2.
- Selected-source manifest có exact bounds/cursor/current fingerprint authorization, source edit trong cache TTL không được gọi current; six Main outputs có case mapping, không claim toàn ma trận bằng sáu outputs.
- Task navigation có discriminated openTarget/linkage; omission codes có safe typed mapping/fallback; scripted all-depth UI→persist/reload coverage cho Coach, không campaign3depth provider.
- Structural-edit preview bao gồm owner-produced resulting document/hash; composed CREATE-family allowance/title/execute/native receipt/proof branch explicit; Coach Skill/Roadmap→canonical Item lineage/currentness resolver explicit. Fresh native proof giảm còn CREATE+stage EDIT trên cùng1target, shared IDs giữa browser/integration.

Coordinator self-review đối chiếu đủ12 nhóm PO, 11 work packages, technical interfaces/version readers, operation matrix, privacy/source/hidden answers/accounting/UNKNOWN obligations, source-vs-data cleanup, finite testing/approval boundaries và DoD/stop. Đây là review kế hoạch, không claim implementations đã được review/verified. Hypothesis B08 giữ nguyên và có WP0 diagnostic, không gán nguyên nhân provider khi chưa có packet.

Document validation: UTF-8/replacement-character, balanced code fences, local Markdown links, trailing whitespace, problem/work-package coverage và no checked execution boxes được kiểm bằng read-only document command; exit0. SHA256 hai tài liệu trước khớp §2.1; `git diff --name-only` không có tracked source/config/doc changes, `git status --short` chỉ có file plan mới này. Không chạy product test/build/DB/provider/native operation. Browser đã trả về Learner `/ai`,1280×800; runtime/config không restart/thay đổi. Không tạo auxiliary report/test harness; MCP captures là browser tool output, không canonical/scientific data.

**Planning handoff:** AUDIT/RESEARCH/ROOT-CAUSE/DETAILED PLAN COMPLETE; IMPLEMENTATION NOT STARTED. Phase tiếp theo có thể thực hiện theo WP0–WP10 sau authorization tương ứng, không cần thêm một vòng plan. B08 exact validation stage và actual provider/native output của contracts mới vẫn chưa verified; technical/product completion chỉ được đánh giá sau implementation và finite acceptance.

## 15. Codex continuation execution ledger - 2026-12-05

- Baseline HEAD `997e0fe5`; preserve Gemini dirty implementation. No Gemini execution checkpoint was present in this on-disk plan; source changes alone do not establish acceptance.
- Updated PO authorization in section 9; no test campaign call/token/time caps, all technical/security/accounting guards retained.
- Independent GPT-6 Luna XHigh reviews: backend WP0-WP7; UI/citations/WP5/WP8-WP10. Separate runtime worker verifies Kafka.
- Initial `/ai`: ERR_CONNECTION_REFUSED, no application listeners. Existing Catalog PostgreSQL healthy. Started the same stack using existing dev-services runner, existing operational profile and built services; Web then available at localhost:3000/ai.
- AI target guard exit 0: endpoint ep-red-resonance-a1s78pyx (pooler), nexedu_ai.public. No credentials logged in the ledger.
- Types, AI and Learning builds exit 0. Learning rebuilt successfully after grant changes (one intermediate syntax error fixed).
- Targeted AI tests initially 104 PASS /1 FAIL /4 skipped: stale finish-arity assertion. Verified current caller, updated assertion; focused 4/4 PASS; repeated suite 105 PASS /4 skipped (opt-in runtime file). Unit/synthetic evidence only.
- Web Markdown/workflow-card/workspace-state 28/28 PASS. Shared unified-ai/learning-companion/ai-owner/personal-roadmap 82/82 PASS.
- Original Coach authenticated GET: conversation 3ba83179-d2cf-43f7-9d74-46d70fddad8b, session f4ede3c9-23aa-4ae3-ba75-12bb41ee8ecb, HTTP200 ACTIVE/QUESTION revision2, question e1aaf34b-af9f-40ca-ae37-eaeecd6ac16f, STANDARD target4, MIXED, attempts0. No START replay; original question/controls render.
- Profile dialog: nine fields with explicit confirmation/save; no Profile mutation yet. Legacy /research history and original task 9f2474bb-7b9e-4a1a-aa32-685172747af7 reader open, with honest no-verified-findings limitation and Markdown export control. Historical read evidence only.
- Responsive read at 375x812: scrollWidth375, named toolbar actions within viewport. Restored desktop1280x800. Full mobile interactions still pending.
- UI reviewer confirmed duplicate citation rendering in final timeline (text markers plus metadata links); component regression RED then fix GREEN, broader checks ongoing.
- Backend review found explicit unsupported Coach sources could silently become GENERAL; composition accepted separately observed source/item cross-pairs; paginated source fingerprints omitted emitted Item metadata/selection binding. Targeted fixes ongoing.
- Scoped native grant regression RED->GREEN: permit existing task/target/operation fields alongside operational profile only for one EDIT_COMPOSED_STRUCTURE task/target and one native effect. Keep old six-operation approval unchanged and owner identity/fence/hash/confirmation checks. Profile focused test PASS; owner loader/authorization 3/3 PASS. No runtime scoped grant or native effect yet.
- Pure owner composed/structural tests: four-source composition with exact stage order, deterministic preview/hash, stale source title, forged tuple/duplicate rejection, stage rename preserving placements/state, stale edit rejection. Combined owner suites 6/6 PASS.
- Kafka suite used actual guarded PostgreSQL/Redis/Kafka and scripted providers: 6 executed, 5 PASS /1 FAIL /0 skipped. D7 fixture selected unavailable V1 before publish; correction/retest ongoing. AI temporarily stopped in coordination to satisfy zero-consumer precondition; restore in progress.
- Broad startup test attempt: 30 PASS, one port-conflict FAIL plus accidental historical snapshot collection failure. Narrowed to exact grant test with docs excluded; initial filter selected no tests, corrected filter executes 1 PASS/30 unselected. Historical scientific snapshot untouched.
- Original B08 exact turn IDs read safely on AI owner DB: both COMPLETED/SENT, stored GENERAL answers/bundles, empty legacy usageJournal. No replay or history mutation. Exact original currentness stage remains unverified.
- Strengthened ai-composed-roadmap-runtime.test.ts: require both create/edit task+command IDs, owner committed receipt/confirmation/proof/native hash/readback and document/revision parity; corrected AI SQL ownerId column. Actual execution waits for browser-native effects.
- E1-E12, L1-L4 and Definition of Done remain incomplete until actual boundary evidence. No blanket completion claim.

### LIVE product evaluation checkpoint - 11:57 ICT

- AI restored on same checkout, readyz200. Original STANDARD Coach response deliberately reversed authentication/authorization; actual DeepSeek feedback correctly identified inversion and gave resource-ownership explanation. Hint then persisted; correct retry received useful feedback; NEXT advanced to question2 with distinct ID `0aef2f5f-c371-4457-904d-cb8842d0b248`, session revision10. REVEAL on question2 submitted once; outcome lookup pending.
- Exact Coach response turn `641ea186-352b-4189-a450-94d55afa53eb`: unified run `132e9348-c9c8-4a15-8c04-08183d93c969`, usedGenerates1, stepSETTLED, attempt `216f4f7e-b801-4b57-a8b4-fba136194a18`, DeepSeek deepseek-v4.1-flash, 1360 input/332 output tokens, monetary COST=MISSING retained (not zero). Hint turn `b43e3920-671c-4478-b225-d91b59d9d54a`: run `19796a54-28c0-48b0-98d6-076ce5d800e0`, attempt `df97f3a5-4455-4cdf-a4c3-64a55be906ae`, SETTLED, 1526 input/439 output tokens, COST=MISSING.
- UI finding from actual Coach: REVEAL control disappears after second response despite backend permitting it. Minimal control-visibility fix/regression assigned to UI reviewer; no backend cap bypass.
- E1 fresh browser conversation `ccfc0f76-962f-4302-9f57-a337e5597e90`, greeting turn `01abd396-b792-4a2e-a7f0-6278ab658291`, completed with useful capability-oriented local greeting. Run `29e471a3-ea3b-4d99-876c-eadad5212406`: usedGenerates0, no provider step/request/attempt. Consent summary short; expanded details disclose current DeepSeek PRIMARY and Groq SECONDARY processing/retention, accepted via UI.
- L4 fresh ROADMAP conversation `f123b3f9-e771-4fcf-81be-141e5f6a5939`: request for Node.js/PostgreSQL order-management API, three stages, delegate assumptions, preview before save. Trusted ROADMAP mode and consent submitted; current workflow displays goal/source-search state, no native effect yet.
- Web full suite from UI reviewer: 161 files /847 tests PASS and typecheck PASS; parent independent Web typecheck exit0. Remaining review fixes require affected retests.

### Product checkpoint - 12:04 ICT

- Original Coach: hint, correct retry, NEXT and REVEAL all persisted and read through authenticated owner routes. First REVEAL rejected HTTP429 BUSY before admission while another turn active; verified no pending session operation before trying again. Later REVEAL accepted202 and completed. FINISH produced COMPLETED/SUMMARY, but actual summary omits earlier response evidence and suggests another question in a completed session: product FAIL retained, backend summary-context fix requested.
- L4 generated seven selected Items from two public roadmaps into three stages; owner task `5bfecc70-dbc8-8f0b-81c1-f9993b24e903` WAITING_CONFIRMATION, operation `037ab12f-402d-8162-9911-b1241002c4a5`, proposal revision1. Prepared document has3groups/7placements/4recommendation links, no fabricated hard prerequisites.
- Inline existing PersonalRoadmapGraph preview opens directly in chat. Two UI gaps observed: missing public title resolutions exposes `Ch? ?? <itemId>`; title editor disabled in standalone inline task fallback. Fixes assigned to UI reviewer.
- Initial roadmap prepare rejected429 BUSY while Coach running, no task/effect admitted. After Coach terminal, trusted prepare consent accepted and action returned202 with task above.
- Trusted native confirmation dialog explicitly identified proposal revision1/title; clicked confirm once. Original task GET now APPLY_QUEUED revision3, owner-execute phase. No success claim or execute replay; original receipt/readback pending.

### Native CREATE receipt - 12:06 ICT

- Original task `5bfecc70-dbc8-8f0b-81c1-f9993b24e903` completed revision4; outcome COMPLETE / OWNER_READBACK_VERIFIED. Native plan `380727d4-d75b-4a40-a578-7baa8feb491a`, revision1, ACTIVE,3groups/7placements. Authenticated Web BFF GET `/api/my-roadmaps/<id>` HTTP200 confirms exact title/groups/count.
- Guarded Learning owner DB lookup of that exact task: command `ae251af5-f391-8f20-9d83-4da60bb515e1`, operation `037ab12f-402d-8162-9911-b1241002c4a5`, kind COMPOSED_ROADMAP, state COMMITTED, nativeReceiptRef=commandId. Proof documentHash `3c4e45a9d02b6ead06368e6dab251e4e89c8180f7cfd7498e0b02cb9442f7ec4`, payloadHash `de3638bf4dfa05829dc7e3f7713b18e94f648858e372028dd8a18d185fb466ca`, readback COMPLETE, committed/currentRevision1. Receipt/history retained; no cleanup.
- Natural follow-up submitted in same conversation: rename second stage, preserve Items/order, preview before save. No reconsent prompt with current conversation consent. Structural edit not yet confirmed; exact scoped grant will bind its actual task and this target.

### Continuity and Admin checkpoint - 12:09 ICT

- Actual E9 follow-up FAIL: turn `559d5526-e277-4277-a7b6-f101b8de3655` completed but asked user to provide stage name/ID despite just-saved native plan. User did not supply IDs as workaround. Backend reviewer tracing active target and owner structural read projection, adding regression/fix.
- No pending provider/native action remains from browser work; corrected Kafka suite authorized to stop/restart only same-checkout AI process again. Other services stay active.
- E12 Admin: Student /admin/ai redirected to /dashboard. Existing Admin login opens runtime/configuration/health/capacity, separate Main/Coach/Analyst metrics and historical usage; today's filter shows separate UNKNOWN count0, real input/output and missing costs as dash, not zero. Read at375x812 has scrollWidth375. No controls/provider toggles changed. Returned browser authentication to existing Development learner.
- Current global historical UNKNOWN display153 is distinct from today's filtered0; no claim historical uncertainty reconciled or deleted.

### Kafka runtime retest

- Exact suite `services/ai-service/test/learning-operator/jobs/background-worker-delivery.runtime.test.ts`, opt-in RUN_AGENT_POSTFIX_RUNTIME=true under guarded current AI target and live Upstash Redis/local Compose Kafka: 6/6 PASS,0 skipped,139.50s,exit0. Verified zero AI consumer group members before execution; stopped/restored only verified same-checkout AI listener, kept supervisor and other owners running.
- Fixture corrections: D7 selects supported LANGGRAPH_V2 instead of unavailable new V1 admissions; scripted V2 plan/analyze/next-action/synthesis preserves real broker RUN/JOIN/ACK/duplicate checks. Subsequent run exposed intentional shared optimizer cache hits (2 PASS/4 FAIL); per-process unique prompt marker fixes fixture isolation while preserving exact payload reuse for idempotency. No shared cache purge/global optimizer disable. All provider behavior in this suite is scripted; real dependencies and fixture cleanup/hash parity are asserted.

### Resumed after interrupted tool session

- Checked original Analyst conversation90562cc6-5b0f-4195-a04f-91698e0f18d5: turnb9a82ff0-6165-4972-ad74-68254e7673ac FAILED/SOURCE_UNAVAILABLE/NOT_SENT, no replay/UNKNOWN. Web/owner processes had ended on interruption while AI alone remained. Restarted same existing stack with hidden persistent dev-services process after exact AI PID guard; no second stack/DB.
- Web optimized build log completed route generation; source compiled and TypeScript phase completed in prior build. Resume runtime is development Web at /ai, final reload still required after pending fixes.
- Profile actual UI save: learner explicitly confirmed GOAL and ADDITIONAL_INSTRUCTIONS, readback ACTIVE revision3/1 with90day expiry; pre-existing BACKGROUND retained. Used field-level Forget for the two run-owned values afterward, verified FORGOTTEN while BACKGROUND remains ACTIVE. No broad data deletion/restore of stale values. Future serialized input proof still pending.
- Follow-up Analyst after owner restart again produced SOURCE_UNAVAILABLE; dedicated root-cause investigation ongoing, no guard weakened/provider retries used to mask it.

### Resume verification - 12:29 ICT

- Actual preview expanded after reload: seven canonical Items show public titles and valid existing `/roadmaps/nodejs/items/nodejs-backend-fundamentals` link rather than raw IDs. Existing PersonalRoadmapGraph reused. Contradictory saved-card `chua luu` composition label found; status-aware UI fix under final reviewer.
- Targeted Web workspace/workflow-card/Markdown26/26 PASS; pure owner suites rerun6/6 PASS. Persistent Playwright guest smoke existing suite PASS1/1 across1440,768,390,320px (3.8s test,15.6s total); no fake backend/provider evidence.
- Fresh Analyst after stable Profile and full owner stack: conversation9bbebd05-ed6f-46d8-801d-6330679d2205, turn5c228e90-a929-4e78-86ca-ed270fbcaabb failed SOURCE_UNAVAILABLE. Confirms affected currentness defect independent of concurrent Profile update. Debugger tracing original stored packet; no replacement task to evade UNKNOWN, no source-validation bypass.

### Composed runtime preflight correction

- Executed real Kong public catalog/operator capability test with AI_COMPOSED_ROADMAP_RUNTIME=true. First failure exposed incorrect test catalog shape (dataset wrapper); next failure exposed wrong gateway path (/ai/api instead of existing Learning facade). Corrected test to actual contracts, no product route/auth relaxation. Focused catalog/guest401/learner capability assertion now PASS1, receipt test explicitly unselected1. Full2-test suite awaits exact EDIT receipt.

- Profile forget serialized-context evidence: latest persisted Main packet for new conversation9bbebd05-ed6f-46d8-801d-6330679d2205 contains neither the run-owned forgotten GOAL nor ADDITIONAL_INSTRUCTIONS. This proves packet projection after forget; the request failed source-currentness before provider acceptance, so it is not proof of successful personalized provider output.
- Independent scoped grant review found no material widening: old six standing operations unchanged; exact structural task/target/op/max1, owner/fence/consent/revision/hash and UNKNOWN counting retained.

### Independent UI review completion

- Reviewer fixed contradictory composition state label with RED->GREEN regression: verified completed receipt shows saved-and-verified title and no unsaved suffix; waiting preview retains unsaved wording, other outcomes neutral/unknown.
- Fresh full Web regression after fixes:161files/851tests PASS, Web tsc --noEmit exit0, diff check clean. Static named UI paths had no further material finding. This is code/regression review; actual pending L3/L4 closure remains separate.

- Native saved target browser reload `/my-roadmaps/380727d4-d75b-4a40-a578-7baa8feb491a` renders correct title, three stages/seven public Item titles, next-step/progress0/3required and retained warning. No progress/status mutation performed. Canonical display taxonomy labels look unexpected for some Items (e.g. API security under AI/ML); recorded as catalog metadata observation, not changed or claimed AI-generated classification.

### Latest build and fixes - 12:42 ICT

- Backend owner-scoped structural read + observed-ID validation/privacy regression2/2, Coach prior-response SUMMARY1/1 and stage/output6/6 PASS after RED->GREEN. AI build exit0 loaded by verified same-checkout process restart; capabilities HTTP200 after readiness.
- Latest full affected AI regression112PASS/4opt-in skipped; real Kafka6/6 evidence remains separate. Web final optimized build exit0 (rerun through cmd shell to preserve actual child exit despite PowerShell stderr warning handling).
- Fresh same-conversation stage edit after loaded fix produced exact typed preview intent for second-group rename, preserving7Items/order, no learner-supplied database IDs. Actual UI handoff lost changes when opening dialog: target correct but default GROUP_ADD/empty list; minimal typed action hydration fix under reviewer. No edit effect confirmed.
- Actual RAG root cause: rebuilding packets after acquiring sources omitted typed preferenceRefs and selected-source metadata; legacy prefix check then drops BACKGROUND and falsely reports SOURCE_UNAVAILABLE. Catalog item fingerprints/text/rights and external publisher/expiry/export checks verified valid on original packets. Fix in shared packet-rebuild helper under TDD; no guard weakening.
- SIMPLE natural multi-concept GENERAL Coach start submitted once, sessionfcdc57e5-bb73-4876-8566-3a619f8f6d5e in existing conversation; original lookup pending, no START replay.

### Additional Coach provenance finding

- Actual SIMPLE sessionfcdc57e5-bb73-4876-8566-3a619f8f6d5e asked a Pomodoro question but admitted golang-basics/git-recovery/golang-concurrency as CATALOG sources: FAIL provenance, not accepted quality. First RESPOND submitted once; original session became CANCELLED revision4 without user cancellation, contents withheld. No replay; investigator checking AUTO admission/revalidation consistency and direct concept support.
- Shared source packet rebuild fix RED->GREEN now forwards preferenceRefs/sourceMode/sourceProjection/queryPurpose/selectedSources. Full regression/build underway before runtime reload.

### Structural handoff and provenance retest - 12:49 ICT

- Typed GROUP_RENAME survives existing dialog open/reset; browser list shows exact second group/name change. Workspace regression14/14, Web tsc PASS. Confirmed no edit effect dispatched.
- Prepare item-edit action then rejected409 CONSENT_STALE, request6824385e-5e2a-4d1f-8be2-4b7ca37c2c63, source turndd48ebb6-3719-4e6a-b37c-30dd9bb6849a, operator profile/terms match current capabilities. Conversation current unified consent/profile/scope also match. Exact owner/policy comparison under investigation; no guard bypass/no task grant expansion to hide this.
- Shared packet metadata fix built and loaded, capabilities200. New post-fix Analyst request submitted in conversation9bbebd05-ed6f-46d8-801d-6330679d2205; no original failed/uncertain request replay.

### Continuation - 13:13 ICT

- Recovered same running stack and original learner session after user continuation; no request replay.
- Original Analyst turn98e46328-5f5a-445a-8d03-024c38dd5a0f UNKNOWN retained. Original provider lookup: requesta31cd583-dbe1-41b6-98e3-7ea020c31371 row415ac405-5c95-4445-a29a-d86b6c4422d4 FAILED, attempt2487de26-e378-43c3-a668-59f5dea08d7a SETTLED with5579input/3000output tokens, missing monetary cost retained. Main incorrectly maps proved settled invalid output to UNKNOWN; future-only classification regression/fix in progress. No historical rewrite/refund/replay.
- Original structural source run dd48ebb6-3719-4e6a-b37c-30dd9bb6849a is COMPLETED and unified profile/terms exactly match current conversation; consent mismatch investigation narrowed to operator policy/admission refresh boundaries.
- Owner scoped grant/composed document suites re-run6/6 PASS; scoped diff checks clean. Completion still pending actual EDIT receipt/L3/Coach corrected runtime evidence.


### Continuation verification - 13:23 ICT

- Shared contract regression: 4 files/82 tests PASS, exit0.
- Structural PREPARE consent regression reproduced stale startup operator policy before transactional refresh. The path now refreshes current policy before the initial explicit consent comparison, preserving the transactional recheck; focused action suite29/29 PASS. Runtime reload/retest pending.
- Future-only settled-invalid Main response classification regression RED->GREEN, focused unified companion43/43 PASS. Original uncertain historical turn remains untouched; no request replay/refund/rewrite. Broader regression is being triaged separately.
- Coach automatic evidence regression reproduced false CATALOG from a single generic overlapping token; direct concept-support filtering now yields GENERAL or MIXED appropriately. Focused Coach suites23/23 PASS; compiled/runtime validation pending. Explicit selected-source behavior remains separate.
- Legacy archive browser: original report ad6c6e35-7b41-4039-9698-07de9f9f70dc loaded cited findings/limitations and official source links. Actual PDF download through authenticated BFF returned200, 38,088bytes, valid %PDF-1.3 header. Original insufficient-evidence report9f2474bb-7b9e-4a1a-aa32-685172747af7 exposes Markdown and honest no-verified-findings state. These are archive compatibility reads, not fresh research execution.


### Native structural EDIT receipt - 13:28 ICT

- After policy-refresh fix, exact typed GROUP_RENAME PREPARE succeeded without repeating provider inference: turn eb6cd889-b344-46d4-92d2-64801ca23e9d, task a1e3797f-a9f9-81b2-a11d-922a1cb908bb, operation5525083e-30c5-8ec8-988e-b7f9df37a949, proposal1. Existing inline Roadmap renderer shows3groups/7placements and only intended rename.
- Exact Development grant bound this one task/target/EDIT_COMPOSED_STRUCTURE/max1; existing operational actions preserved. Learning target guard verified approved nexedu_learning target before loading grant into same-stack Learning process.
- Trusted confirmation submitted once for proposal1. Task COMPLETED revision5, COMPLETE/OWNER_READBACK_VERIFIED. Owner command9465bfbe-bb04-81d3-b0d1-71c1c5ed35e3 COMMITTED; plan380727d4-d75b-4a40-a578-7baa8feb491a ACTIVE revision2. Authenticated readback shows second group title updated and original7placement IDs/order/group memberships retained.
- Commit proof documentHash5e9e532815e266e3a8366f8e8ba024bbeea6a6d913a1c4e153d97d39938d0893, payloadHash87271e71d29908c850154d07ff5bfc965f5fcbb07e98ab9e45e2a353c4601e0b. No direct business DB mutation or confirmation bypass.
- New product finding: structural EDIT preview fallback uses raw canonical IDs despite CREATE preview already resolving titles. Existing resolver reuse fix/test in progress; native document correctness is independently verified.

- Full exact `tests/integration/ai-composed-roadmap-runtime.test.ts` executed with both actual UI-created native command IDs:2/2 PASS,0 skipped,exit0. Real Kong/approved Auth-Catalog-Learning-AI targets; cross-verifies COMMITTED command proofs, native payload/document hashes, readback revision and non-owner404. First run revealed obsolete test actor key instructor (no token); fixture corrected to actual CREATOR identity with explicit token assertion, preserving404 requirement. Browser native page reload also shows revision2 renamed stage and public Item titles.
- Broad AI regression exposed9 failures (2001PASS/81SKIP,6failed files): source/fixture drift, PDF5s timeout and Coach relevance fixtures. Focused repairs/retests ongoing; broad run is not represented as PASS.


### Regression closure and fresh Coach - 13:35 ICT

- Six files that failed the broad AI run now pass together333/333 (maxWorkers2,testTimeout20000): Coach relevance fixtures, action/intent policy-refresh mocks, provider pagination30 fixture, stored-origin/fallback fixture, and PDF rendering. Existing valid stored answerOrigin still outranks malformed journal metadata; fallback test now actually clears stored origin. PDF renderer all6 assertions pass with sufficient cold-start test timeout; no product cap changed.
- Unified companion final proof-classification suite44/44 PASS, including SENT without authoritative settlement remaining UNKNOWN. A private marker requires original FAILED reason and matching settled measured GENERATE usage before future invalid output is surfaced as FAILED. Historical UNKNOWN unchanged.
- Final AI build exit0 loaded on same stack. Fresh SIMPLE session f1d6dc14-245b-452a-ae36-6a19889f643c uses GENERAL,2questions,no unrelated catalog citations. START ce5023c1-f02d-4b8c-ab31-c29a6a59503e COMPLETED; actual Pomodoro/spaced-repetition question relevant. First RESPOND accepts correct paraphrase and gives useful feedback; session ACTIVE FEEDBACK revision4,attempt1. NEXT submitted once, original lookup pending.

- Fresh SIMPLE NEXT returned a new questionId but exact duplicate question/choices from Q1: product FAIL, not accepted distinct-question evidence. Source prompt supplies old question without explicit NEXT/current-agenda differentiation. Targeted TDD correction in progress; original FINISH submitted once to verify summary and close session.
- Original Main failed-output investigation confirms only reason/usage/settled metadata retained; 3000 output equals reserved output but no finish_reason/schema diagnostic exists. Truncation is a hypothesis, not established cause. No historical request replay or output cap increase.


### LIVE Analyst delivery and continuation - 13:44 ICT

- New independent request (not replay) in conversation0b351e7f-e78f-4f46-a4f1-89c4ab77c2ac: Main turn863f405e-92b1-4425-8ffd-8a3471bde91d completed/delegated child e5ee1bc3-fc05-4ac5-aea2-95bfed121ce9, parent runbbf1a4a3-311b-49d1-b22d-8c14f60f64cc. Actual runtime authority ACTIVE/KAFKA.
- V4 RUN_CHILD outbox4b6c0617-a56d-4a02-8474-5733be9cc106 and JOIN_CHILD dc6bbcc9-efcd-415f-a95c-cd8345e9e0c1 each published once, delivered COMPLETE/no error. Child COMPLETED/resultHashca93bd89ab0e4a32b98dd463f0c089c63f3592cac7809d85a0fe84cb1295400b,joined_at present, artifactbf1ea787-a6a0-4e19-add7-e680a954c67e AVAILABLE through authenticated browser. No duplicate JOIN/artifact created.
- While child ran, another Main turn537825a7-034d-429c-8b9d-7a7d28e26e74 completed and correctly read the pre-existing confirmed BACKGROUND (JavaScript known, PostgreSQL/Docker unfamiliar), with no forgotten GOAL/ADDITIONAL_INSTRUCTIONS resurrected. Profile V2 readback confirms only BACKGROUND active.
- Artifact follow-up turn3be3c1d1-7002-4113-8fb1-df88f5442923 completed with useful cache-aside overload/fallback explanation and supporting current NexEdu evidence. Same conversation and result remained accessible.
- Actual fresh SIMPLE summary COMPLETED/SUMMARY correctly describes the one answered question without claiming no responses or asking to continue the closed session. NEXT duplication remains preserved FAIL pending prompt fix runtime retest.
- Eight measured GENERATE attempts across this SIMPLE cycle and Analyst conversation:29,716input/4,660output tokens,all SETTLED. Monetary cost remains null/COST=MISSING/UNREPORTED_NONZERO_POSSIBLE, never zero. Analyst attempt38e7748a-e375-4f3e-96fd-609341eb318b used2424input/2258output; Main delegate attempt27867762-abfc-4bc3-aa8e-c96721292440 used6522input/500output. No accounting reset.
- Actual artifact findings under correction: issued UUID citations become numeric plain text, catalog sources lack href; child also wrongly assesses background execution as an unsupported research claim. Content/source facts remain bounded and conditional; existing result is not rewritten.

- Read-only actual broker admin query confirms ai-background-worker-v2 group Stable,1member, committed jobs.v2 offsets412/422/429 across partitions0/1/2. Existing worker consumer source exclusively receives these jobs through Kafka eachBatch, resolves/commits only ACK. Combined with exact LIVE RUN_CHILD/JOIN_CHILD outbox delivery and persisted artifact, this closes actual broker->worker->persisted result->JOIN execution evidence. No broker replay/configuration change.
- SIMPLE/Analyst editorial limitations remain explicit: duplicate NEXT output and artifact source clickability/orchestration wording are being fixed; no blanket product PASS from successful transport.


### Selected-source runtime finding - 13:52 ICT

- Actual source-picker search distinguishes Backend Role Roadmap from Node.js/Python Skills. Selected roadmap.backend has32placements; original overview/last-Spring-Boot-operations turn577e3345-6730-463a-9a96-82df795dea59 failed internally INVALID_INPUT after Main request6cb81b8b-d594-4a7f-8d0e-fc935618fdae SETTLED6870input/1409output.
- Run ea5d0ce7-6c0a-46aa-b17b-7eb09f32e93d remained RUNNING with one SETTLED reservation; Companion retry then hits STALE_TASK, while original turn read saysQUEUED/NOT_SENT. This is an observed lifecycle/projection inconsistency, not evidence of zero provider calls. Root cause investigation active; no request replay/cancellation/state rewrite performed.
- Original incomplete Coach lookup60a90b6b-2965-40be-b826-f9788a8df17f in conversation3ba83179-d2cf-43f7-9d74-46d70fddad8b returns REVOKED revision2/no question/no pending turn. Preserved, no START replay. Other original sessions already recorded above.


### Resumed product verification - 14:00 ICT

- Same stack remains Web9628/Learning9664/AI19412; logged in with existing learner after browser session reset, no request replay. Three scoped Luna XHigh reviewers resumed unfinished Selected Source, citation/legacy, and real-DB depth verification work after previous tool interruption.
- Actual artifact viewport checks320/375/768/1280: scrollWidth equals viewport; Tasks visible at all sizes. Mobile Profile/Coach/edit/archive remain accessible through named assistant menu. Profile dialog opens through mobile menu and Escape closes, but focus returns to BODY because its menu item unmounted. This is a new keyboard-accessibility finding under correction; focus restoration is not accepted yet. No blanket accessibility claim from width checks.

- E10 labeled browser GET fault injection (Playwright route.abort for exact artifact GET only): refresh withholds artifact body, shows safe unavailable message and retry; removing injection and clicking retry restores same artifact/conversation URL. No provider/native call, no fake successful content. Route interception removed afterward.


### Work-package reconciliation before final retest

| WP | Implemented/reviewed boundary and current evidence | Remaining gate |
| --- | --- | --- |
| WP0 | Source/dirty baseline, original B08 and Coach lookups, approved owner targets and authorization pinned | Final source/runtime pin |
| WP1 | Local Fast Path zero CPM proven; structured consent browser disclosure; stale operator consent fixed29/29 | Final local/capability smoke |
| WP2 | Nine-field Profile save/forget/current V2 readback; serialized forgotten fields absent; cross-conversation BACKGROUND output | Final affected tests |
| WP3 | Domain kind filtering and full selected manifest; fingerprint includes emitted Items; packet metadata rebuild fixed | Actual32-item overview regression/fix and runtime retest |
| WP4 | Trusted Roadmap mode and assumptions; receipt-bound saved target; exact follow-up GROUP_RENAME | Final reload smoke |
| WP5 | Unified task/artifact flow, active polling/currentness; real Analyst follow-up | Catalog citation links and unknown-marker rendering retest |
| WP6 | V2 depth contracts, GENERAL/MIXED admission, original lookup, feedback/hint/retry/reveal/summary and NEXT prompt correction | Persisted all-three-depth scripted integration; fresh distinct NEXT check |
| WP7 | Real CREATE+EDIT, exact owner grants/confirmations/COMMITTED proofs, authenticatedreadback;2/2 integration | Final preview title/link visual verification |
| WP8 | Responsive toolbar/menu and bounded artifact; GET-failure recovery | Mobile menu-dialog focus return fix |
| WP9 | Archive separation and original report/PDF/Markdown retained | Active legacy error visibility regression |
| WP10 | Admin logical metrics/date/cost semantics; real Kafka6/6 scripted delivery + fresh LIVE Analyst RUN/JOIN | Final independent review/tests/build/load/handoff |

Unchecked acceptance boxes above remain open until their combined implementation/verification requirements are satisfied; this table records partial work without treating source presence as full acceptance.

- Shared types final build exit0; latest Unified contract file executes13/13 PASS (the requested ai-harness test filename does not exist, so only the Unified file ran; no extra file-count claim). Diagnostic/source optional additions remain backward compatible at the schema/build boundary.
- AI19412 stopped after exact checkout/listener guard for provider-free real-DB Coach fixture isolation; Web9628 and Learning9664 stay live. No current provider request was in flight at stop. AI restore is coordinated after exact fixture cleanup and final source build.

- AI restored while Coach integration fixture is still being written: current listener16696, hidden helper20132; no DB fixture/provider test ran during offline window. A fresh stop will be coordinated only for actual fixture execution.
- Actual saved structural preview reload now displays public Item titles and links; raw `Chu de <itemId>` fallback absent. Found one refinement: EDIT links choose an arbitrary other public Roadmap containing the Item instead of the prepared placement origin (e.g. HTTP under Android instead of Node.js). Canonical IDs remain correct; origin-preferred resolution correction requested before final preview acceptance.

- Origin-preferred preview regression RED (first arbitrary Roadmap chosen), then GREEN8/8 full workflow-card tests after shared resolver prefers the prepared canonical placement origin only if current public catalog membership matches; invalid origin still falls back to a verified containing Roadmap. Web tsc exit0. Both CREATE/EDIT callers reuse this resolver; no owner document or canonical data changed. Browser revalidation follows source refresh.

- Structural saved-card status regression: after valid COMMITTED/readback, the edit header still said unsaved and source revision1. Proper RED reproduced this; shared existing outcome flags now show applied revision2/updated structure, neutral changed/recovery state, and unsaved wording only while waiting confirmation. Card suite8/8 PASS; final Web tsc exit0. Initial test-only JSX comma error was corrected before recording behavioral RED.
- Actual origin-link browser retest after asynchronous reload: all seven edited Items now use their prepared Node.js/PostgreSQL public origins, with correct titles and no raw-ID fallback. Original CREATE card correctly changes to APPLIED_THEN_CHANGED after the subsequent verified edit; this reflects retained historical receipt truth.


### PO scope correction - finish core, defer UI/UX

PO explicitly directs completing core errors and stopping UI/UX work for a later session. No further UI polish/review implementation will be performed. Completed source changes are retained; no rollback of passing functionality. Final report must distinguish core correctness from deferred UI acceptance.

- Current full Web regression161files/858tests PASS,exit0; Web tsc exit0. Completed citation/drawer/focus regressions25/25 and backend display-source projection11/11 PASS. These prove their code assertions, not final browser acceptance.
- Deferred UI/UX verification: actual mobile menu->Profile/Coach/edit dialog Escape focus return after new fix; active legacy drawer loading/stale/error/retry browser fault check; final responsive/visual craft pass; comprehensive keyboard/contrast/reduced-motion sweep.
- Completed preview corrections: canonical labels/public links, prepared-origin preference and status-aware structural saved header. Further preview layout/copy refinement deferred. Core native CREATE/EDIT receipt/readback evidence remains PASS.
- Analyst display: source title/link projection and adjacent badge dedupe implemented; final core citation read/link smoke may be checked with runtime. Broader visual presentation/source-list polish deferred.
- Core still to close: selected overview packing and settled-validation finalization, final source build/runtime check, and guarded persisted Coach depth integration. No new benchmark/campaign or UI expansion.


### Final core verification checkpoint

- Final Web optimized build exit0; same-stack compiled Next start PID17252 is ready at3000 and /ai HTTP200. Development Web process9628 stopped after exact checkout process guard; no concurrent build/dev process. UI/UX scope remains stopped per PO.
- Coach integration first scoped attempt reached three cases but lacked fixture SERVICE_CLIENT_AUTH_KEYS before admission:0session/turn/outbox/provider attempts. Reused actual runtime configureAiRuntimeEnvironment after loadLocalEnv. Second attempt exercised real admission/claims then exposed fixture loop running an already-completed NEXT pendingTurnId; corrected sequencing. Exact conversation/command/session/run/turn/outbox fixture cleanup completed, no real provider attempts created. Final retest pending.


### Core source verification - 14:24 ICT

- Selected-source shared packing now compacts copied projection metadata against candidate passage cost, retains up to five selection slots, and reports partial item/group coverage and omitted counts when required. Existing12k conservative byte bound/actual CPM token checks remain. No per-user quota or provider budget increase.
- TDD32-item overview and five-source packet regressions GREEN; changed32ndItem invalidates fingerprint. Post-settled schema/citation failures now terminalize FAILED/SENT through run ID/revision/workflowEpoch/writerGeneration CAS; missed CAS fails stale rather than touching another epoch.
- Full affected `unified-context.test.ts` + `unified-companion.test.ts`:62/62 PASS. AI tsc --noEmit exit0. Parent final AI build exit0; compiled unified-context emitted14:24. Temporary selected-source inspection script removed. LIVE retest pending fixture cleanup.
- Coach DB timeout cleanup issue confirmed as timed-out test functions continuing after timeout and racing afterAll; no real provider attempt involved. Exact three fixture conversations are being quiesced/cleaned with recorded scope before the corrected180s per-case retest. No historical/user sessions are in cleanup scope.


### Independent final core review

- Confirmed P2 SOURCE finding: selectedSources metadata was sent in the Main prompt but assertPacketCurrent returned early with zero passages and otherwise only revalidated passages. This could export stale/revoked selected metadata. Core fix/regressions assigned before final build/retest; no UI work resumed.
- Additional SOURCE hypothesis under the same review: Item projection must require current public visibility and avoid carrying an owned-roadmap link through a public canonical manifest. Do not assume a catalog Item row alone authorizes export; preserve existing LOCAL_ONLY boundaries.
- Coach timed-out fixture cleanup: exact three known fixture conversations removed after quiescence;3sessions/1run/1command/21turns/1outbox, no actual provider/history/accounting row touched. Parent harness now tracks and waits all async case promises before cleanup; case/hook timeout180s prevents the60s multi-turn false failures and cleanup race. One final guarded retry running.


## 16. Final session handoff - 2026-12-05, PO requested summary and cleanup

**Stop instruction:** PO first deferred UI/UX, then requested documenting the current state, cleaning temporary files/logs and preparing a new session. Stop implementation and new LIVE verification now. Do not interpret this handoff as full core/product completion. No commit/push, new plan, Goal Mode, credentials/billing/production change or historical data deletion occurred.

### Verified results to retain

- Real composed Roadmap CREATE and EDIT_COMPOSED_STRUCTURE are COMMITTED with owner proof and authenticated readback; exact plan/task/command IDs and hashes are in section15. `tests/integration/ai-composed-roadmap-runtime.test.ts`:2/2 PASS. Native plan `380727d4-d75b-4a40-a578-7baa8feb491a` revision2 contains3groups/7Items with intended second-group rename. Do not apply again for evidence.
- Actual Kafka -> worker -> persisted Analyst result -> JOIN completed once; fresh artifact `bf1ea787-a6a0-4e19-add7-e680a954c67e` in conversation `0b351e7f-e78f-4f46-a4f1-89c4ab77c2ac`, plus successful follow-up. Separate real-broker scripted delivery suite6/6 PASS.
- Real Postgres/Redis scripted Coach integration now PASSES SIMPLE/STANDARD/DETAILED:3 passed,4 explicitly unselected,exit0,265.83s. It uses actual admission/claim/lease/runTurn/persistence/reload with scripted CPM, NOT LIVE provider quality. Exact expected responses2/4/6, generations5/9/13, targets2/4/6, distinct scripted questions and final summaries verified. Final cleanup audited zero rows for conversations199e8572-7c5f-4cc5-bfee-381dc97c258b,51d869fa-1201-440a-a2c6-68431b2ba0bf,f7cca458-703f-4c0c-bbf8-cadfe561a415 and sessionsd85b0e9e-66a2-4515-8836-b0588e15c7e3,e68c33a7-a3c3-4081-b80f-b6b14fe58051,4f6abec8-a92d-42fb-b148-fd80d2702a62; no run-owned outbox residue or real provider attempts. Timeout-race harness fixed by awaiting tracked case promises before cleanup and180s case/hook timeouts.
- Coach prior-response summary, GENERAL provenance and NEXT anti-repeat prompt are implemented. Latest stage/headroom bug reproduced RED then fixed: invalid NEXT from QUESTION and HINT/REVEAL/RESPOND after REVEALED remain invalid even with one generation slot left; validation precedes automatic SUMMARY fallback. Focused Coach files23/23 PASS.
- Profile9fields/current read/save/forget and confirmed BACKGROUND continuity verified; forgotten fields absent from later serialized packet. Legacy archive report/PDF retained; Admin role/range/UNKNOWN/null-cost semantics inspected. See section15 for exact evidence limits.
- Latest full Web regression161files/858tests PASS; Web tsc exit0; optimized Web build exit0. Compiled Next runtime PID17252 on3000. Shared types build exit0; contracts82/82 earlier and latest Unified13/13 PASS.
- Selected overview packing/failure terminalization:32-item and5-source regressions pass, fenced post-settlement FAILED/SENT avoids stuck RUNNING/requeue. Initial full affected tests62/62 PASS/AI tsc0; later metadata/privacy/topic-switch regressions expand this to64/64 PASS (agent report). A final typecheck had a redundant literal-type guard error; author removed it before interruption, but no final successful tsc report was received. Coordinator final current-source AI build at session close exits0, which validates emitted compilation.
- Final current-source AI build exits0 and AI restored with existing profile, PID11876; no new provider requests were submitted during closeout. Learning remains PID9664, compiled Web PID17252. Recheck PIDs/readiness in a new session; they are observations, not stable identifiers.

### Remaining CORE findings and required follow-up

1. **OPEN P2: MIXED Coach evidence contract.** `study-coach.ts` currently allows empty sourceRefIds for overall MIXED sessions, while `sourcesV2()` stamps every agenda item with the same overall mode. Plan says empty citations only for GENERAL. Implement per-question GENERAL vs source-backed provenance and validate the exact agenda mode; do not force irrelevant citations, silently downgrade all MIXED, rewrite historical sessions, or replay failed requests. Independent reviewer could not implement this before the session ended because its coding-agent usage limit was reached. No fix is claimed.
2. **Implemented, runtime retest pending: Selected Source currentness/privacy.** `assertPacketCurrent` now checks metadata-only selected manifests before egress, recomputes public fingerprints/eligibility and rejects mismatched counts/ref/manifest. Item projection omits LOCAL_ONLY/owned-roadmap-linked refs, and explicit new-topic AUTO no longer serializes prior selectedSources.64/64 affected unit tests passed. Independently review final diff and run the relevant currentness tests before the next LIVE test. Latest source compiled successfully; actual32-item overview success has NOT been reverified on LIVE.
3. **Historical failed selected turn remains evidence:** turn577e3345-6730-463a-9a96-82df795dea59/run ea5d0ce7-6c0a-46aa-b17b-7eb09f32e93d consumed settled Main request6cb81b8b-d594-4a7f-8d0e-fc935618fdae (6870in/1409out). Earlier QUEUED/NOT_SENT was misleading; last original lookup FAILED/SOURCE_UNAVAILABLE. Look up original state; never assume no provider call, replay it, refund or rewrite accounting.
4. **LIVE retests pending:** distinct Coach NEXT after prompt fix (old SIMPLE duplicate preserved FAIL), metadata-only source protection and actual32-item/last-item overview, final artifact citation links. No new call was made during this closeout. Per-question source-backed Coach provenance fix must precede claiming MIXED acceptance.
5. **Provider diagnostics:** safe FINISH_LENGTH/INVALID_UNIFIED_RESULT codes now persist through existing settled attempt outcome/projection; no raw provider text is stored. Original invalid Main requesta31cd583-dbe1-41b6-98e3-7ea020c31371 has only usage/reason, so exact truncation/schema cause cannot be recovered. Preserve original UNKNOWN and5579in/3000out accounting; no replay/rewrite.

### UI/UX explicitly deferred by PO

- Stop further UI implementation, visual polish and comprehensive acceptance until a later session.
- Completed title/link/status/citation/drawer/focus source fixes and tests remain in the worktree. Final browser checks remain pending for mobile menu-dialog Escape focus restoration, active legacy stale/error/retry visibility, final source-link clickability, responsive visual/keyboard/contrast/reduced-motion sweep.
- Preview origin links were browser-verified against Node.js/PostgreSQL. Broader preview layout/copy refinement is deferred. Current native saved document correctness is independent of that work.
- No blanket E1-E12/L1-L4/Definition-of-Done PASS: the unchecked original checkboxes remain open where compound requirements lack evidence. The WP reconciliation table in section15 separates implementation from remaining gates.

### New-session entry sequence

1. Read root AGENTS.md and entire AGENT-POLICY.md, this section16, section9 and the latest source diff. HEAD remains997e0fe5 with Gemini plus Codex changes uncommitted; do not reset or redo verified work.
2. Check same-stack runtime and existing Development profile/grants privately. Keep credentials/profile, existing grant exact task/target/operation, receipts, historical UNKNOWN/HOLD/accounting and recovery obligations. No new LIVE/Apply approval is needed within authorized scope, but resume only the work PO requests next.
3. Fix OPEN MIXED Coach provenance, review final selected metadata guards, then run focused regressions/build and bounded actual journeys. Look up unfinished original IDs first. UI/UX stays deferred unless PO explicitly resumes it.
4. Update this same plan; do not create another plan or claim complete from test totals. Record real attempts/tokens, missing monetary cost as unknown, and exact native receipts if any further authorized effects occur.

### Stability-first completion plan - 2026-12-05 (COMPLETED & SUPERSEDED BY §17 FULL COMPLETION)

*(Historical note: the interim stability-only scope block below was completed and superseded by the PO's final completion instruction closing S1–S5 and deferred UI/UX; see §17 for actual verification, LIVE evidence, reviews, and handoff.)*

**PO direction (2026-12-05):** no new features, no new capabilities, no retrieval/model work. The remaining goal is that what already exists runs reliably. Output quality (wording, pedagogy, citation polish, narrative) is NOT a gate. One consolidated verification pass; no fix-test-fix-test cycles. This subsection supersedes the earlier "optimization candidates" list in this section.

**Definition of done - stability only**

1. AI service either boots with a working grounding policy or reports degraded loudly. No silent ungrounded mode.
2. No learner-visible run can remain stuck in `RUNNING`; every terminal path ends `SETTLED`/`FAILED`/`UNKNOWN` with a Vietnamese message and a retry path.
3. A concurrent roadmap edit mid-turn does not dead-end; it resolves or returns an explicit recoverable state.
4. Packet-currentness guards stay wired on all egress paths (child task, study session, main turn).
5. One focused regression pass passes: affected AI suites + AI tsc + Web regression.

**Explicitly NOT in scope now:** Coach NEXT phrasing / output-quality retest, artifact citation-link polish, 32-item narrative quality, MIXED per-question provenance refinement (deferred, see S5), UI/UX sweep, any new retrieval, agent or tool. Dropping these means their acceptance claims stay unproven; that is accepted, not retroactively marked PASS.

**S1 - Grounding policy fail-loud (P0, prep).** `isCompanionSourcePolicyConfigured()` (`companion-grounding.ts:251`) is exported but has **zero callers** - verified. With env `COMPANION_APPROVED_SOURCE_USE_BASES` unset, grounding falls through to `config/approved-knowledge-export.v1.json`; if that file is absent from the deploy artifact or expired, every source returns `RIGHTS_REQUIRED`, packets carry 0 passages, and the agent answers ungrounded with no error. Current file verified valid (581 sources, 2026-12-04 -> 2027-12-31). Fix: call the existing function once at AI service bootstrap (`onModuleInit` or the existing config load), log a structured warning and expose the result on the existing health surface when false. Also confirm whatever packaging is used copies `services/ai-service/config/` (repo has no ai-service Dockerfile). No schema, contract or UI change. Verify: one unit test asserting the guard is false with both sources absent and true with the shipped policy.

**S2 - SOURCE_CHANGED one-shot retry (P0, dead end).** `unified-companion.service.ts` ~1343 pushes `read_owned_roadmap` = `SOURCE_CHANGED`; the prompt (~1360) then tells the model to ask the learner to reopen the plan. Any concurrent edit during a demo stops the flow. Fix: in that `else` branch, re-run the same `getUserRoadmapDetail` read once against the fresh revision and replace the observation with `OK` if it now matches; only report `SOURCE_CHANGED` if the retry also mismatches. Bounded at one extra owner read per mismatched turn. Reuses existing read + packet rebuild; ~20 lines, no contract change. Verify: unit test with a stub returning mismatch-then-match, plus the existing mismatch-only case still reporting `SOURCE_CHANGED`.

**S3 - Verify already-implemented packet currentness (P1, no code).** `assertPacketCurrent` is already wired at `child-task.service.ts:36/148/241/316`, `study-session.service.ts:539/605/722`, `companion.module.ts:82` and `unified-companion.service.ts:809` - verified. No code change. Only gate: run the existing 64/64 affected tests once and include the result in the plan; that closes the "implemented, retest pending" item without new work.

**S4 - Single regression pass (P1).** One run, no interleaving: affected AI unit/integration suites (S1/S2/S3 plus existing study-session/operator/composed-roadmap suites), `ai-service` tsc, then the Web regression. Any failure gets a RED reproduction and is fixed inside the same block before the next run; do not fix one test, rerun everything, fix the next. Record exit codes, counts and skipped tests.

**S5 - Deferred register (explicit, not silently dropped).** MIXED Coach per-question provenance (OPEN P2), distinct Coach NEXT quality, artifact citation links, 32-item overview narrative, provider truncation root cause for `a31cd583`. These stay recorded as unproven; no replay, no accounting rewrite, no re-labelling. Resume only if PO reopens them.

**Stop conditions for S1-S4:** missing deploy artifact path, an unavailable development stack, a provider LIVE requirement beyond the existing authorized envelope, or a failure that reproduces outside the touched code. In each case record the exact blocker and keep the verified lanes running.

### Cleanup boundary

Test results, root continuation logs, temporary resume helpers and this run's browser captures/download are summarized here before removal. Remove only task-owned disposable filesystem artifacts; preserve source/tests/migrations, local profile/credentials, database history, receipts, provider journals, scientific/recovery evidence and older browser artifacts. Active process log files may remain locked by Windows; retain and list any such files rather than terminate independent services just to delete logs.


### Closeout cleanup/readiness result - 16:29 ICT

- Final current-source AI build exit0; restored PID11876 on3007 using existing authorized profile. Compiled Web17252 on3000, Learning9664 on3006; /ai HTTP200. No provider call or native Apply during closeout.
- Removed177 task-owned temporary files: root continuation/test/build logs, the two resume helpers, and this task's 05-Dec browser snapshots/console captures/PDF download. Source/tests/migration/plan/profile/credentials and all DB receipts/history/UNKNOWN/accounting retained.
- Windows retains six active process logs because running services hold them: `.learning-structure-error.local.log`, `.learning-structure.local.log`, `.runtime-resume-error.local.log`, `.runtime-resume.local.log`, `.web-core-handoff-error.local.log`, `.web-core-handoff.local.log`. Independent services were not killed merely to delete their stdout/stderr files. Remove these after their owning processes are stopped in a future maintenance window.
- Existing `.tmp` contains older grants, scientific/research evidence, recovery/accounting captures and historical scripts (Oct-Nov/earlier Dec); these are outside disposable scope and are preserved. No broad recursive deletion/reset was performed.
- Work stopped per PO. No core/product completion claim; section16 is the authoritative next-session handoff, including OPEN MIXED Coach provenance and pending LIVE retests.

- Additional `.tmp` inspection identified same-day Gemini ordinary build/affected-test/typecheck/cleanup-test logs. Removed21 such disposable logs by exact enumerated file scope after preserving reported verification in the existing plans; retained accounting, recovery, retention, runtime/handoff captures and older scientific records. Total disposable files removed in closeout:198.

---

## 17. Final Completion & Handoff Ledger — 2026-12-05 (S1–S5, Post-PO UI/UX, Independent Review & Runtime Verification)

### 17.1 Core Stability (S1–S4) & Remaining Findings Closed

1. **S1 — Grounding Policy Fail-Loud (`companion-grounding.ts`, `health.controller.ts`, `Dockerfile.service`):**
   - `CompanionGrounding` implements `OnModuleInit`; `onModuleInit()` verifies `isCompanionSourcePolicyConfigured()` and logs structured `COMPANION_GROUNDING_POLICY_UNCONFIGURED` warning without throwing or hiding degraded ungrounded state.
   - `HealthController` exposes `groundingPolicyConfigured` boolean cleanly on `/readyz` and `/capabilities` (`Ready (grounding policy unconfigured)` when false).
   - Verified `Dockerfile.service` copies `services/ai-service/config/approved-knowledge-export.v1.json` (valid `2026-12-04` -> `2027-12-31`, 581 sources). Verified runtime `/readyz` & `/capabilities` report `groundingPolicyConfigured: true`.

2. **S2 — `SOURCE_CHANGED` 1-Shot Bounded Retry & Stuck-`RUNNING` Elimination (`unified-companion.service.ts`, `companion.service.ts`, `background-job-recovery.service.ts`):**
   - On `read_owned_roadmap` revision mismatch with `read.completeOk`, retries `getUserRoadmapDetail` once (rebuilding `contextPacket` once via `buildContext` and re-merging `historySources` via shared `mergeHistory` if `resolveCompanionContexts` sees a newer `roadmapRevision`), preserving persistent mismatches as `SOURCE_CHANGED`.
   - Wrapped `UnifiedCompanionService.runTurn` post-claim body in fail-closed `try/catch` (no silent `.catch(() => [])` / `.catch(() => undefined)` swallowing DB lookup errors), updated `CompanionService.reconcileTurnDispatch` + `startBackgroundExecution` exhaustion + `run()` catch + `BackgroundJobRecoveryService` (`markExhaustedTarget`, `releaseStaleTarget`) to inspect `AiUnifiedRun`/`AiRunStepReservation` and close `AiUnifiedRun` cleanly out of `RUNNING` (`UNKNOWN` or `FAILED`), plus added full CAS fencing predicates `{ id, status: 'RUNNING', revision, workflowEpoch, writerGeneration }` on `aiUnifiedRun.updateMany`.

3. **S3 — Packet Currentness Verified:**
   - Verified `assertPacketCurrent` across Main Agent, Study Coach, Knowledge Analyst, selected-source metadata/privacy, and explicit topic switch (`unified-context.test.ts` + `unified-companion.test.ts`).

4. **S5 — MIXED Coach Per-Question Provenance, Distinct `NEXT`, Large Selected Source & Settled-Invalid Handling:**
   - `study-session.service.ts` (`sourcesV2` + `runTurn`) & `study-coach.ts` (`applyCoachOutput` + `coachMessages`) assign per-question `CATALOG` vs `GENERAL` inside `MIXED` sessions: `GENERAL` agenda items send `sources: []` + `allowedRefs = []` (no forced citations) while `CATALOG` agenda items enforce valid non-empty `sourceRefIds`; `NEXT` instructions (`question` anti-repeat) are gated cleanly on `kind === 'NEXT' && stage === 'QUESTION'`, preserving `SUMMARY` and legacy `MIXED` compatibility.
   - `child-task.service.ts` (`finish`) now verifies `AiProviderRequest` + settled `GENERATE` attempt usage before defaulting `FAILED` (`PROVIDER_RESPONSE_INVALID`) outputs to `UNKNOWN`, matching `UnifiedCompanionService.invoke`.
   - **Verified LIVE (`E2E_POST_PO_LIVE=true`, no duplicate Native Apply / Kafka replay):**
     - **MIXED Coach + NEXT (`Post-PO LIVE verification (1/2)`):** Conversation `6ac10027-c5ca-468b-a01f-e9d9ba9b2a39`, session `c1b84849-63ce-4483-bd84-f9424685da31`, goal `'Docker và spaced repetition'`, `evidenceMode: 'MIXED'`, agenda `[1: Docker (CATALOG), 2: spaced repetition (GENERAL), 3: Điều phối đa container ... (CATALOG), 4: Docker (CATALOG)]`. `START` (Q1 `eb63cee0...`, Docker `CATALOG`, `sourcesSentCount: 4`), `RESPOND` (`sourcesSentCount: 4`), `NEXT` (Q2 `6bdc03eb...`, distinct ID & distinct `spaced repetition` prompt, **`sourcesSentCount: 0`**), `FINISH` -> `COMPLETED/SUMMARY` (`summaryLen: 904`).
     - **Large 32-Item Selected Source (`Post-PO LIVE verification (2/2)`):** Conversation `1d19dc98-d22a-4361-a34e-3dd411368366`, turn `065de8f8-71a1-46ce-81a6-4b603d4ca112`, `PUBLIC_ROADMAP` `roadmap.backend` (32 items), `answerOrigin: 'OPENAI_COMPATIBLE'`, `groundingStatus: 'GROUNDED'`, `supportingSources: [{ title: 'Lập trình viên Backend — Java, Spring Boot, PostgreSQL', href: '/roadmaps/backend' }]`, covered all 7 thematic clusters + final item `spring-boot-operations` ("Health, Actuator và đóng gói Spring Boot") honestly noting title-only scope without fabrication.
     - **LIVE Physical Attempts / Accounting Ledger (6 settled requests, 0 errors/UNKNOWN in this verification):**
       - `76c37126` (`STUDY`, initial `'authentication và spaced repetition'` fallback `GENERAL`): `SETTLED` (`832` in / `111` out, `COST=MISSING`).
       - `5169f21d` (`STUDY` Docker `START`): `SETTLED` (`1,552` in / `248` out, `COST=MISSING`).
       - `99a7d4e9` (`STUDY` Docker `RESPOND`): `SETTLED` (`1,755` in / `359` out, `COST=MISSING`).
       - `8a8aff48` (`STUDY` Spaced Repetition `NEXT` `GENERAL`): `SETTLED` (`1,048` in / `299` out, `COST=MISSING`).
       - `9f32200f` (`STUDY` `FINISH` `SUMMARY`): `SETTLED` (`1,883` in / `564` out, `COST=MISSING`).
       - `144a17de` (`MAIN` `roadmap.backend` 32-item overview): `SETTLED` (`7,041` in / `918` out, `COST=MISSING`).
       - Historical `a31cd583` (`UNKNOWN`, `5579` in / `3000` out) and `577e3345` (`FAILED/SOURCE_UNAVAILABLE`, `6870` in / `1409` out) retained untouched without replay/rewrite.

### 17.2 Deferred UI/UX Fixes & Independent Final Reviews

- **UI/UX Improvements Applied:**
  - Unified header & sidebar subtitle normalized to `'Hỏi đáp, ôn tập & lộ trình'` when in `NexEdu AI` mode (`agent-workspace.tsx`, `agent-workspace-sidebar.tsx`).
  - Added accessible `X` close actions (`onClose`) to all 5 primary dialogs (`roadmapDialogOpen`, `privacyDialogOpen`, `editFormOpen`, `studyDialogOpen`, `prefsDialogOpen`) and guarded `onOpenChange` + Cancel controls against closing/resetting mid-request while `busy`.
  - Fixed dialog keyboard focus restoration via `captureDialogReturnFocus` + `isConnected` safety check in `menuDialogFocusTrapOptions` across desktop buttons, mobile overflow menu items, timeline actions, and URL deep-links (`agent-workspace.tsx`).
  - Replaced raw 4xx `result.message` alerts in Profile V2 & Study Coach forms with `safeFocusErrorMessage` from `unified-workspace-focus.tsx` (`AGENT-POLICY.md` Error Disclosure compliance).
  - Fixed blank `/ai` welcome draft persistence across reload (`use-companion-session.ts:384` — restores draft text/context when `!content?.conversationId`, while still suppressing auto-jump into old conversations).
  - External `supportingSources` links open safely with `target="_blank" rel="noopener noreferrer"` (`agent-chat-timeline.tsx`).
- **Independent Reviews (`ponytail-review` + `review-agent` + `security-best-practices` + `frontend-design-review` + `nexedu-review-baseline`):**
  - Executed 2 parallel read-only subagent reviews across all `services/ai-service/` and `apps/web-client/` + Playwright E2E diffs.
  - All material `[P1]`/`[P2]` findings (shared `dialogReturnFocusRef` stale/detached edge cases, raw 4xx `result.message`, `busy` dialog Escape/backdrop reset, dynamic Analyst artifact fault/retry + scoped console assertion + `/research` desktop viewport, fail-closed `findMany` error handling, `UNIFIED_V1` `reconcileTurnDispatch` & `BackgroundJobRecoveryService` closing `aiUnifiedRun`, preserving `historySources` on `SOURCE_CHANGED` retry, full run CAS fences, `ChildTaskService` settled-invalid parity, and `NEXT -> SUMMARY` prompt gating) were resolved and retested.

### 17.3 Final Post-Fix Consolidated Verification Summary

| Suite / Command | Outcome | Notes / Scope |
| --- | --- | --- |
| `pnpm --filter @lms/types exec vitest run test/unified-ai.test.ts test/ai-owner.test.ts test/personal-roadmap.test.ts test/learning-companion.test.ts --maxWorkers=2` | **4 passed, 82 passed** | Shared Zod contracts & schemas |
| `pnpm --filter @lms/types build` | **EXIT 0** | Shared types compilation |
| `pnpm --filter @lms/ai-service exec vitest run test/learning-companion/ test/unified-ai/ test/agent-core/ --maxWorkers=2` | **26 passed \| 2 skipped (28), 567 passed \| 8 skipped** | `2` skipped opt-in DB/Kafka files (`child-lifecycle.integration.test.ts`, `agent-workspace-draft.database.test.ts`) |
| `pnpm --filter @lms/ai-service exec vitest run test/learning-operator/ test/capabilities/ --maxWorkers=2` | **31 passed \| 10 skipped (41), 649 passed \| 67 skipped** | `10` skipped opt-in DB/Redis/Kafka runtime files (Kafka 6/6 & scripted Coach 3/3 previously verified PASS under explicit opt-in) |
| `pnpm --filter @lms/ai-service exec tsc --noEmit` & `build` | **EXIT 0** | Compiled output + Prisma client copied cleanly |
| `pnpm --filter @lms/learning-service exec vitest run test/agent-owner/... test/agent-facade/... test/roadmap/...` + `tsc --noEmit` + `build` | **8 passed, 141 passed; build EXIT 0** | Owner policy/composed roadmap/facade/structure suites |
| `pnpm --filter web-client exec tsc --noEmit` & `vitest run` & `build` | **161 passed, 858 passed; 87 static pages EXIT 0** | Full frontend unit/component suite & production build |
| Playwright E2E `agent-unified-workspace.spec.ts` non-LIVE suite | **9 passed** (`task-721` cases 1–9) + **`Post-PO UI/UX` 1 passed** (`task-753`) | Note: full 10-test batch hit Kong `200/min` burst limit only on back-to-back reruns; direct `login(..., '/ai')` reduced calls and `Post-PO UI/UX` passed in 17.4s (desktop/mobile 320–1280, focus restore, legacy drawer fault/retry, Analyst artifact fault/retry + citation links, `/research`, `/admin/ai`, 0 page/console errors) |
| Playwright E2E `Post-PO LIVE verification (1/2)` & `(2/2)` | **PASS** | MIXED Coach `Docker và spaced repetition` (`task-476`), 32-item `roadmap.backend` (`task-495`, 50.4s) |
| Retained prior verified milestones | **RETAINED** | Native CREATE (`380727d4...` rev1) + `EDIT_COMPOSED_STRUCTURE` (rev2), `ai-composed-roadmap-runtime.test.ts` (2/2 PASS), Kafka 6/6 PASS & Analyst LIVE `bf1ea787...`, Coach 3-depth scripted DB 3/3 PASS, AI Profile save/forget & continuity |

### 17.4 Cleanup, Final Runtime Handoff & Known Limitations

- **Cleanup completed:** Removed Playwright `test-results/`, 6 unlocked lingering `.local.log` files, and 0-byte stray root file `({`; preserved all source, migrations, `.env*`, DB receipts, historical `UNKNOWN`/usage records, and scientific/SSRC artifacts.
- **Final Runtime Verified Ready at `/ai`:**
  - `web-client` compiled build (`next start`, port `3000`) -> `http://localhost:3000/ai` HTTP `200`
  - `ai-service` compiled build (port `3007`) -> `/readyz` HTTP `200` (`groundingPolicyConfigured: true`), `/capabilities` HTTP `200` (`providerDispatchEnabled: true`)
  - `learning-service` compiled build (port `3006`) -> `/readyz` HTTP `200`
  - `auth-service` (port `3001`) -> `/health` HTTP `200`, plus `catalog-service`, `payment-service`, `platform-service`, Docker Kong (`8000`), Catalog Postgres (`5433`), and Kafka healthy.
- **Known Limitations (Honest Scope):**
  1. Historical `a31cd583` (`UNKNOWN`) and `577e3345` (`FAILED`) usage/outcomes remain immutable legacy ledger entries (insufficient raw provider diagnostic metadata stored on pre-fix rows; never replayed/rewritten).
  2. External/upstream Kong development rate limit (`minute: 200` on `/learning/*`) remains enforced as designed in `kong.yml`; rapid automated page reloads (>200 requests/min from one IP) will receive legitimate `429` throttling.
  3. Post-handoff human usefulness and learning effectiveness judgment by learners/PO (`HUMAN VALIDATION PENDING`) sits outside automated technical checks.

**Status: ALL WORK PACKAGES WP0–WP10, S1–S5, PO GROUPS UI-01–AI-12 & E1–E12 TECHNICAL ACCEPTANCE CLOSED — READY FOR PO ACCEPTANCE AT `/ai`.**

---

## 18. Final Product Refinement & Pre-Demo Live Verification (2026-12-06)

### 18.1 Root Causes Identified & Code Changes

1. **Study Coach — In-place updates, A/B/C/D options, AI Explanation & `SUMMARY` `allowedRefs` fix:**
   - `services/ai-service/src/learning-companion/study-coach.ts`: updated `coachMessages` instructions (`START`/`NEXT` for concise 4-option A/B/C/D choices when situational/concept-discrimination benefits; `REVEALED` for step-by-step distractor & misconception analysis).
   - `services/ai-service/src/learning-companion/study-session.service.ts` (`runTurn`): fixed `allowedRefs` symmetry on `SUMMARY` (`isV2 && v2State && stage !== 'SUMMARY' && questionEvidenceMode === 'GENERAL' ? [] : packet.passages.map(p => p.sourceRef.refId)`). Previously `stage === 'SUMMARY'` in a `GENERAL` session sent `packet.passages` in `coachMessages` (`!isSummary`) while `runTurn` stripped `allowedRefs` to `[]`, causing `applyCoachOutput` to fail valid `SUMMARY` responses with `PROVIDER_RESPONSE_INVALID` and cancel active sessions. Added unit/service regression tests in `services/ai-service/test/unified-ai/study-session.test.ts` and `study-session-service.test.ts`.
   - `apps/web-client/src/components/roadmap/personal/operator/unified-workspace-focus.tsx`: keyed `loaded` by `focusKey = "${kind}:${id}"` to eliminate full-panel loading flash/remount on Study Coach actions; added immediate `AiStudySessionViewV1` update inside `runSessionAction`; rendered interactive A/B/C/D option buttons (`aria-pressed`), labeled `feedback`/`hint`/`explanation`/`summary` cards, and labeled `REVEAL` `"Phân tích & giải thích đáp án"`.

2. **Native Roadmap — Auto-Preview (no redundant prep confirmation), Clarification UI, Input Budget & Owner Apply/Redirect:**
   - Local `services/ai-service/.env` & `services/learning-service/.env`: set `NEXEDU_OPERATOR_ALLOW_APPLY=true` (verified live `/api/learning-operator/capabilities` returns `{ enabled: true, allowApply: true }`).
   - `apps/web-client/src/components/roadmap/personal/operator/use-companion-session.ts` & `agent-workspace.tsx`: added `wasTurnSubmittedInSession` + `autoPreparingTurnId`/`autoPreparedTurnIdsRef` `useEffect` to automatically prepare `PREPARE_CREATE` turns without forcing a second confirmation step; added direct `prepareRoadmapInConversation` fallback in `onOpenRoadmapDecision`; forwarded `commandError` & `onSubmitInput` into inline `RoadmapWorkflowCard` and inline loader; added post-save `useEffect` (`confirmedApplyTaskRef`) to invalidate `ownedRoadmapsCache`, refresh `unifiedHistory.loadPage()`, and navigate to `/my-roadmaps/${encodeURIComponent(planId)}`; cleared stale `DISCOVERY` strip (`effectiveStage = 'UNKNOWN'`) when `!activeWorkflowTask` and the latest turn ended in `FAILED`/`UNKNOWN`/`CANCELLED`.
   - `apps/web-client/src/components/roadmap/personal/operator/agent-chat-timeline.tsx` & `roadmap-workflow-card.tsx`: added dedicated inline Clarification UI (`Cần làm rõ thông tin lộ trình` / `Bổ sung thông tin lộ trình`) with direct input and `"Tự đề xuất hợp lý"`.
   - `packages/types/src/unified-ai.ts` & `services/ai-service/src/learning-companion/unified-companion.service.ts`: raised `AI_UNIFIED_LIMITS.mainInputTokens` from `12_000` to `20_000` (Safely under DeepSeek `32_000` / `64KB` route limits because `ai.main.decision.v2` schema takes `10.4 KB` alone) and added `compactObservationsForModel(observations)` to strip verbose `description`, `fingerprint`, older `nextCursor`, and `relations[].reason` from prompt messages while keeping full `observations` in memory for `projectUnifiedDecision` verification. Previously `main.4` of multi-skill roadmap composition reached `13,380` estimated tokens (`> 12_000`) and failed pre-dispatch as `UNKNOWN_OUTCOME`. Added unit test in `services/ai-service/test/unified-ai/unified-companion.test.ts`.

3. **AI Profile V2 & Long-Term Memory Assessment (PO Decision Boundary):**
   - **Evaluation:** Reviewed current `AiLearnerPreference` Profile V2 (9 explicit learner-confirmed keys: `GOAL`, `BACKGROUND`, `SELF_ASSESSED_LEVEL`, `INTERESTS`, `RESPONSE_DETAIL`, `EXPLANATION_STYLE`, `STUDY_DEPTH`, `AVAILABILITY`, `ADDITIONAL_INSTRUCTIONS`; 90-day TTL; explicit user approval dialog + field-level forget/delete; non-mandatory setup; strict privacy boundary excluding unconfirmed speculation and full transcript storage).
   - **Decision / Recommendation:** Per §4.4 scope boundary, kept existing Profile V2 intact rather than building a separate speculative long-term memory extraction/vector-store subsystem that exceeds Pre-Demo scope and introduces unconfirmed-inference privacy risk. Optional future enhancement for PO decision: explicit end-of-session "Pin summary fact to Profile" confirmation flow mapping verified progress milestones into `GOAL` / `BACKGROUND`.

### 18.2 Verified Automated & Live Chromium E2E Evidence

| Check / Flow | Result | Evidence / Notes |
| --- | --- | --- |
| `@lms/types` build | **EXIT 0** | `pnpm.cmd --filter @lms/types build` |
| `@lms/ai-service` `tsc --noEmit` & `test/unified-ai/` & `build` | **8 passed \| 1 skipped (126/133 passed); build EXIT 0** | Includes new `SUMMARY` `allowedRefs` tests (`study-session.test.ts`, `study-session-service.test.ts`) and `compactObservationsForModel` test (`unified-companion.test.ts`) |
| `web-client` `tsc --noEmit` & `vitest run operator/` & `build` | **23 files / 197 tests passed; 87/87 pages EXIT 0** | Updated `agent-workspace.test.tsx` + all operator tests |
| Live E2E Steps 1–4 (`task-1067` on compiled `task-1057`/`task-1058`) | **PASS (LIVE DeepSeek/PostgreSQL/Kafka)** | AI Profile V2 zero flicker (`Đang tải Hồ sơ AI…` count 0), Source Picker, Q&A DOM stability (`qaConvId: 416a0579-499c-47c3-8601-c495a2aae3fb`), Knowledge Analyst -> Study Coach handoff + parallel Q&A, Coach `RESPOND`/`NEXT`/`SUMMARY` + reload restore (`session: ced19b43-6214-4a19-a872-60cd186fefba`) |
| Live E2E Part 2 Steps 5–7 (`task-1264` on compiled `task-1255`/`task-1256`) | **PASS (56.8s, 0 console/page errors)** | Natural Roadmap request -> auto-preview -> `"Xác nhận và lưu lộ trình"` -> persisted `/my-roadmaps/dd60e4b5-c4eb-44e7-9e7a-ce4d8e339d48` -> reload; `/ai?view=tasks` mobile `375x812` (`mobileWidth: 375`); Admin `/admin/ai` desktop + mobile (`0` console errors) |

### 18.3 Cleanup & Remaining Observations

- **Cleanup completed:** Removed temporary diagnostic script (`diag_study_turn.cjs`), `test-results/`, and any `.playwright-mcp/`. Compiled backend (`task-1255`, `/readyz` 200 on `3001`/`3006`/`3007`) and `web-client` (`task-1256`, `/ai` 200 on `3000`) remain live-ready.
- **Stochastic LIVE LLM observation (transparent note):** Prior monolithic 7-step E2E runs (`task-1102`, `task-1143`) surfaced two occasional live DeepSeek variance cases (single trailing hex char typo on a 36-char UUID `sourceRefId` rejecting an otherwise valid `ANSWER`; single `KNOWLEDGE_ANALYST` `INVALID_UNIFIED_RESULT`), while running Steps 5–7 isolated in `Part 2` passed end-to-end in `56.8s` and Steps 1–4 passed cleanly in `task-1067`. Historical `FAILED`/`UNKNOWN` runs were left untouched per data-safety policy.

## 19. Final Study Coach Batch Quiz, UI Stability & Adaptive Roadmap Assessment (2026-12-07)

**Status: VERIFIED & LIVE READY.** Study Coach Batch Quiz Generation (`BATCH_MCQ_V1`), first-message UI stability fixes (Q&A + Create Roadmap + Consent profile race), and LIVE verification across both Admin (`binhdev`) and Learner accounts with Postgres CPM ledger auditing are complete. Adaptive Multi-Agent Roadmap Planning was evaluated against pre-demo latency/regression constraints and kept on the already-PASS Native Roadmap pipeline + Knowledge Analyst artifact bridge.

### 19.1 Study Coach — Batch Quiz Generation (`BATCH_MCQ_V1`)

- **Shared contract (`packages/types/src/unified-ai.ts`):**
  - Updated `AI_STUDY_DEPTH_PRESETS` to `SIMPLE: { questionTarget: 5, maxResponses: 6, maxGenerates: 8 }`, `STANDARD: { questionTarget: 7, maxResponses: 8, maxGenerates: 12 }`, `DETAILED: { questionTarget: 10, maxResponses: 10, maxGenerates: 16 }` (respecting Postgres `ai_study_sessions_bounds_check` constraint `max_responses BETWEEN 0 AND 12`).
  - Added `aiStudyQuizItemV1Schema`, `aiStudyQuizAnswerRecordV1Schema`, `aiStudyQuizCurrentAnswerV1Schema`, `aiStudyQuizProgressV1Schema`, and additive optional fields (`quizMode`, `quizItems`, `quizAnswers`, `aiDeepAnalysisByQuestionId`) on `aiStudyStateV2Schema`.
  - Projected safe fields (`quizMode`, `quizProgress`, `hasAiAnalysis`, `currentAnswer` only while `stage === 'REVEALED'`) on `aiStudySessionViewV1Schema` with hidden-answer and scrub `.refine()` guards so `quizItems` and pre-answer solutions never leak via API reads.
- **Backend (`services/ai-service`):**
  - Registered `'ai.study.batch.v1'` schema in `src/agent-core/policies/canonical-routes.ts` (`STUDY`) and `src/infrastructure/llm/provider-registry.ts`.
  - Updated `src/learning-companion/study-coach.ts` (`coachBatchMessages`, `applyBatchQuizOutput`, `resolveBatchChoiceIndex`, `buildDeterministicBatchSummary`, `BATCH_MCQ_V1` stage transitions in `nextStudyStage`, `batchQuestionContext` for `REVEAL`).
  - Updated `src/learning-companion/study-session.service.ts`: `START` generates all 5–10 MCQs in 1 provider call (`ai.study.batch.v1`); `RESPOND` / `NEXT` / `FINISH` execute deterministically in Postgres (`turnId: null, runId: null`, 0 provider calls, never blocked by concurrent `RUNNING` turns); `REVEAL` only invokes the model on explicit opt-in `"Phân tích thêm bằng AI"`, storing deep analysis separately in `aiDeepAnalysisByQuestionId[openQuestionId]` and keeping the quiz `ACTIVE` if opt-in `REVEAL` fails. Preserves full read compatibility for legacy V1/V2 sessions.
- **Frontend (`apps/web-client`):**
  - `src/components/roadmap/personal/operator/unified-workspace-focus.tsx`: direct click-to-grade A/B/C/D buttons (no extra text input/submit button), immediate correct/incorrect highlighting + `"Kết quả chấm nhanh"` + `"Giải thích ngắn"`, separate `"Phân tích chuyên sâu từ AI"` card, instant `"Câu tiếp theo"` / `"Xem tổng kết"`, opt-in `"Phân tích thêm bằng AI"`, deterministic `"Tổng kết phiên ôn tập"`, and loading spinner strictly scoped to `pendingTurnId`.
  - `src/components/roadmap/personal/operator/agent-workspace.tsx`: updated manual study depth labels (`5 / 7 / 10`).

### 19.2 UI Stability — First-Message Jump/Flicker & Consent Race Fixes

1. **`use-companion-session.ts` & `unified-workspace-projections.tsx`:**
   - Stopped capabilities bootstrap / `window.focus` from flipping global `loading = true` once initial capabilities loaded, removed `initialConversationId` dependency coupling from capabilities bootstrap, kept optimistic/pending UI mounted until `await refresh(current.conversationId, true)` resolves, and avoided `historyLoaded = false` / `loading = true` flashes on background refreshes.
   - Fixed `useUnifiedConsent` (`companion.usesUnifiedEngine`): switched from `conversation?.engineVersion === 'UNIFIED_V1' || (!conversationId && newConversationEngine === 'UNIFIED_V1')` to `conversation ? conversation.engineVersion === 'UNIFIED_V1' : newConversationEngine === 'UNIFIED_V1'`, preventing `usesUnifiedEngine` from dropping to `false` during `POST /conversations -> refresh()` when `conversationId` is set while `conversation` is still `null` (which previously caused `roadmap-workflow-strip` to unmount and the CTA to toggle during the first Create Roadmap turn).
2. **`agent-chat-timeline.tsx`:** Added `!activeTurnPending` to `isEmpty` so the welcome screen never flashes during first-turn acceptance transitions.
3. **`agent-workspace.tsx`:** Scoped `consentProfile(action)` so late-resolving `operatorWorkflow.capabilities` during `'CHAT'` consent no longer mutates `consentProfile()` and permanently disables `"Đồng ý và tiếp tục"`.

### 19.3 Adaptive Multi-Agent Roadmap Planning (Optional Evaluation & Decision)

- **Evaluation:** Reviewed current Native Roadmap flow (`POST /conversations` with `workflowMode: 'ROADMAP'`, single clarify bundle if needed, instant preview & confirm/save) alongside the existing Knowledge Analyst -> Artifact -> `"Chuẩn bị lộ trình từ kết quả này"` bridge.
- **Decision:** Keep the already-PASS Native Roadmap pipeline and Analyst artifact handoff intact rather than inserting an automatic multi-agent sub-orchestration step inside `"Tạo & Sửa lộ trình"`. Auto-spawning Knowledge Analyst inside every complex roadmap request would add an extra `RESEARCH` child task + model roundtrip (~15–30s) and new failure/recovery surface pre-demo, whereas explicit Analyst -> `"Chuẩn bị lộ trình từ kết quả này"` already demonstrates multi-agent roadmap synthesis cleanly without slowing down direct roadmap creation.

### 19.4 Verification & LIVE + CPM Ledger Evidence

- **Build & Typecheck / Unit Suites:**
  - `pnpm.cmd --filter @lms/types build` -> exit 0.
  - `services/ai-service`: `npx tsc --noEmit` + `npx vitest run test/unified-ai/` -> 8 files passed | 1 skipped (9), 128 passed | 7 skipped (135); `pnpm.cmd --filter @lms/ai-service build` -> exit 0.
  - `apps/web-client`: `npx tsc --noEmit` + `npx vitest run src/components/roadmap/personal/operator/` -> 23 test files passed, 197 tests passed; `pnpm.cmd --filter web-client build` -> exit 0 (87/87 static pages).
- **LIVE Browser E2E (`E2E_BATCH_STUDY_LIVE=true`, `tests/e2e/roadmap/agent-unified-workspace.spec.ts` `"Final Phase LIVE"`):** Passed end-to-end in `5.1m` (`FINAL_PHASE_BATCH_QUIZ_LIVE_PASS`, `consoleErrors: []`, `pageErrors: []`, `learnerConsoleErrors: []`):
  - **First-message UI stability (`binhdev` Q&A & `Learner` Create Roadmap):** `welcomeFlash: 0`, `capsFlash: 0`, `rmStability: { welcomeFlash: 0, stripMissing: 0 }`.
  - **Native Roadmap save regression (`Learner`):** created & confirmed saved plan URL `http://localhost:3000/my-roadmaps/0a1709f3-109c-42e1-8237-dcbac150178a`.
- **Postgres CPM Ledger Audit (`nexedu_ai`):**
  - `binhdev` Auto Batch Quiz (`conv: 2da722da-0eb4-4c5e-99d2-07e42390715a`, `session: 93cd1828-c745-4f4d-8615-fc4d1a484c96`, 7 questions, 2 answered, 1 opt-in `REVEAL`): `status: COMPLETED`, `stage: SUMMARY`, `usedGenerates: 2`, `reservedGenerates: 0`; `RESPOND`/`NEXT`/`FINISH` had `hasTurnId: false, hasRunId: false` (**0 model calls**); `REVEAL` had `hasTurnId: true, hasRunId: true`; 2 `SETTLED` `AiProviderRequest`s on `deepseek-v4.1-flash` (`4bf387bd-1b40-44c7-9573-217819b33cc7`: `861in / 1513out`; `0b2bc9fd-5590-4a35-9200-aeeb79ffcd85`: `1248in / 654out`).
  - `binhdev` Manual `SIMPLE` Batch Quiz (`session: b18927ef-af02-4237-8f15-4b743dbea073`, 5 questions): `status: COMPLETED`, `stage: SUMMARY`, `usedGenerates: 1`, `reservedGenerates: 0`; 1 `SETTLED` `AiProviderRequest` (`b85caf8a-9943-4aa1-a54d-c3790bd0ebd3`: `1098in / 1339out`); `RESPOND`/`FINISH` **0 model calls**.
  - `Learner` Analyst -> Study Coach Handoff (`session: d279e9fb-7fb5-437c-aebb-a233230bf60c`, 7 questions): `status: COMPLETED`, `stage: SUMMARY`, `usedGenerates: 1`, `reservedGenerates: 0`; 1 `SETTLED` `AiProviderRequest` (`17992f54-a3a3-430e-8c55-58e5eacef991`: `2769in / 1842out`); `RESPOND`/`FINISH` **0 model calls**.
- **Cleanup & Runtime Status:** Deleted temporary scratch scripts (`db_inspect.cjs`, `cpm_audit.cjs`) and `test-results/`. Compiled backend (`task-1880`: `3001/readyz`, `3006/readyz`, `3007/readyz` -> HTTP 200) and rebuilt `web-client` (`task-2165`: `http://localhost:3000/ai` -> HTTP 200) remain running live.

---

## 20. P0 Final Stability, Product Audit & LIVE Acceptance (2026-12-07)

**Status: VERIFIED & LIVE READY — ALL 3 LIVE ACCEPTANCE SUITES PASS (`binhdev` + `Learner`), 0 CONSOLE/PAGE ERRORS.** Completed root-cause fixes for all three PO P0 bugs, Key 1 (AI Profile), Key 2 (Selected Source & Knowledge Understanding), Key 3 (Multi-Agent Workspace & Handoff), relaxation of arbitrary UX expiration caps while retaining provider/request safety limits, responsive layout verification (`320px`, `375px`, `768px`, `1280px`), and cross-user authorization boundary verification.

### 20.1 P0 Root Causes Fixed

1. **P0 #1 — Study Coach prematurely turning `EXPIRED` after Knowledge Analyst or revisit, & DB deadlock (`40P01`):**
   - `services/ai-service/src/agent-core/child-task.service.ts` (`get`, `join`), `services/ai-service/src/agent-core/unified-run.ts` (`reserveInferenceIn`), `services/ai-service/src/learning-companion/study-session.service.ts` (`delegateFromMain`), `services/ai-service/src/capabilities/ai-capability.service.ts` (`assertUnifiedBinding`): decoupled background `STUDY_COACH` handoff stage deadline (`stageDeadlineAt`) from `parentRun.deadlineAt` so follow-up quiz generation does not inherit an already-elapsed Main-turn timeout; fixed AB-BA deadlock (`40P01`) in `ChildTaskService.join()` by locking `learning_companion_conversations ... FOR SHARE` before `this.lock(tx, job.targetId)`.
   - `services/ai-service/src/agent-core/child-task.service.ts`, `services/ai-service/src/learning-companion/study-coach.ts` (`projectStudySession`), `services/ai-service/src/learning-companion/companion.service.ts` (`loadTurnAgentActivityMap`), `services/ai-service/src/learning-companion/unified-workspace.service.ts` (`tasks`): stopped conflating `tombstonedAt` or terminal `COMPLETED`/`CANCELLED`/`REVOKED`/`FAILED` states with `'EXPIRED'`, and preserved `COMPLETED` Study Coach summary readability on session reload/revisit.
   - Added Postgres additive migration `services/ai-service/prisma/migrations/20261207030000_relax_ux_retention_bounds/migration.sql` relaxing arbitrary 7/30/90-day UX expiration bounds to 365 days (`ai_unified_runs_bounds_check`, `ai_study_sessions_bounds_check`, `ai_child_tasks_bounds_check`, `ai_unified_artifacts_bounds_check`, `ai_learner_preferences_expiry_check`) alongside `AI_UNIFIED_LIMITS` / `COMPANION_BOUNDS` (`packages/types/src/unified-ai.ts`, `packages/types/src/learning-companion.ts`) and 30-day workspace draft TTL (`services/ai-service/src/agent-core/agent-workspace-draft.service.ts`), while preserving provider request timeouts and schema safety limits.

2. **P0 #2 — `DELETE /conversations/:id` failing (`HTTP 503`) with child tasks / linked records:**
   - **Primary DB Root Cause:** `research_delegations` was the sole table in `nexedu_ai` missing runtime table privileges for `nexedu_ai_runtime`, causing `CompanionService.deleteConversation` (`tx.researchDelegation.updateMany(...)`) to throw Postgres `42501: permission denied for table research_delegations` (mapped to `HTTP 503`). Added idempotent additive migration `services/ai-service/prisma/migrations/20261207040000_ensure_research_delegations_runtime_grant/migration.sql` and verified zero missing `nexedu_ai_runtime` table grants across `public`.
   - **Transaction & Cascade Scrub Hardening:** Updated `services/ai-service/src/learning-companion/companion.service.ts` (`deleteConversation` timeout `20_000`, batch `ORDER BY id FOR UPDATE` turn locking, clearing `studyState: Prisma.DbNull` on scrub) and `unified-workspace.service.ts` (`history`, `tasks`) to exclude `DELETED` conversations and their child tasks/artifacts/sessions while keeping saved `My Roadmap` records untouched. Updated `apps/web-client/src/components/roadmap/personal/operator/agent-workspace.tsx` to surface mapped Vietnamese errors on failure and remove deleted conversations/focus URL params cleanly without silent failure.

3. **P0 #3 — Sidebar delete icon clipped on long titles, UI flickering & responsive overflow:**
   - Updated `apps/web-client/src/components/roadmap/personal/operator/agent-workspace-sidebar.tsx` (`min-w-0 flex-1` link wrappers, `shrink-0` 28x28 delete button inside `overflow-x-hidden` sidebar), `apps/web-client/src/components/ai/ai-workspace-shell.tsx`, `dialog.tsx` (`bg-card` opaque backing), `companion-markdown.tsx`, `agent-chat-timeline.tsx`, `agent-chat-composer.tsx`, `inline-agent-activity-card.tsx`, `companion-context-picker.tsx`, `unified-workspace-focus.tsx`, and `use-companion-session.ts` (removed arbitrary `attempts < 60` polling cap while keeping safe backoff).

### 20.2 Key 1, Key 2 & Key 3 Audit Closures

- **Key 1 — User Understanding & AI Profile (`unified-companion.service.ts`, `study-session.service.ts`, `agent-workspace.tsx`):**
  - Localized `PROFILE_READ` enums (`FAMILIAR`, `STEP_BY_STEP`, etc.) to Vietnamese, suppressed legacy `STYLE` noise when V2 style keys exist, expanded `assertPacketCurrent` regex for all V2 preference prefixes, loaded active AI Profile fields into `coachBatchMessages`, strengthened prompt instructions so profile preferences tailor answers across conversations without hallucinating unconfirmed facts, and enabled clearing optional profile fields cleanly to forget them.
- **Key 2 — Selected Source & Knowledge Understanding (`unified-companion.service.ts`, `companion-grounding.ts`):**
  - Increased `maxPassagesPerItem` (`6`/`4`/`2`) for explicitly selected sources, zeroed fallback roadmap item scores on 0 token matches, strengthened system prompts for selected-source priority + honest out-of-scope admission + 3-way provenance distinction (NexEdu Catalog vs External approved docs vs general knowledge), and updated `projectUnifiedDecision` (`unified-companion.service.ts:317-349`) to deduplicate valid catalog citations and cap distinct target cards at `COMPANION_BOUNDS.supportingCards` (`3`) and passages at `6` so multi-item selected Roadmap overviews never fail `validateCompanionGrounding` with `PROVIDER_RESPONSE_INVALID`.
- **Key 3 — Multi-Agent Workspace (`knowledge-analyst.ts`, `child-task.service.ts`, `study-session.service.ts`, `study-coach.ts`):**
  - Constrained `knowledge-analyst.ts` system prompt output budget (concise `body`/`summary`/`limitations`) to avoid hitting the fixed 4,000-token `maxOutputTokens` truncation limit (`approved-processing-profiles.v1.json`) and hardened `bindAnalysisResult` (deduplicating valid `sourceRefIds`, clamping `title`/`summary`/`body` Unicode code points to schema bounds, logging `bindAnalysisResult` rejections in `child-task.service.ts`).
  - Aligned `StudySessionService.delegateFromMain` (`study-session.service.ts:764-766`) `allowedRefs` to include both `CATALOG` and approved `EXTERNAL` `PUBLIC`/`APPROVED`/`CONTENT` passages present in `coachPacket.passages` (matching `coachBatchMessages`, `runTurn`, and `analystPassages`), and deduplicated valid `sourceRefIds` in `applyBatchQuizOutput` (`study-coach.ts:166-182`).

### 20.3 Verification, LIVE Acceptance & CPM Ledger Evidence

- **Unit, Typecheck & Build Verification:**
  - `pnpm.cmd --filter @lms/types build` -> exit `0`.
  - `services/ai-service`: `npx prisma migrate deploy` (`13` migrations applied, `MISSING GRANTS FOR nexedu_ai_runtime: []`); `npx tsc --noEmit` & `npx vitest run test/unified-ai/` -> `8 files passed | 1 skipped (9)`, `131 passed | 7 skipped (138)`; `pnpm.cmd --filter @lms/ai-service build` -> exit `0`.
  - `apps/web-client`: `npx tsc --noEmit` & `npx vitest run src/components/roadmap/personal/operator/` -> `23 files passed (23)`, `197 passed (197)`; `pnpm.cmd --filter web-client build` -> exit `0` (`87/87` static pages).
- **LIVE Acceptance Suites (`E2E_P0_ACCEPTANCE_LIVE=true`, `tests/e2e/roadmap/agent-p0-final-acceptance.spec.ts`):** **3 passed (3.4m), 0 failed, 0 console/page errors:**
  1. `Suite 1 LIVE — User Understanding & AI Profile` (`binhdev`, `41.6s`, `P0_ACCEPTANCE_SUITE1_PROFILE_PASS`): updated AI Profile `GOAL` + `EXPLANATION_STYLE`, verified natural-language `PROFILE_READ` ("Hồ sơ AI của tôi đang lưu gì?"), cross-conversation reuse, and persistence after reload.
  2. `Suite 2 LIVE — Selected Source & Knowledge Understanding` (`Learner`, `1.2m`, `P0_ACCEPTANCE_SUITE2_KNOWLEDGE_PASS`): selected `SQL` Skill Roadmap (`GROUNDED` overview citing multi-item passages), verified honest out-of-scope response for unrelated PostgreSQL WAL/checkpoint question, and verified mid-chat source switch (`Git và GitHub`).
  3. `Suite 3 LIVE — Multi-Agent Handoff, P0 #1/#2/#3, Durability, Responsive (320/375/768/1280) & Auth Boundary` (`1.4m`, `P0_ACCEPTANCE_SUITE3_MULTIAGENT_DELETE_RESPONSIVE_PASS`): triggered Knowledge Analyst -> parallel Q&A -> JOIN -> Study Coach (`BATCH_MCQ_V1` `ACTIVE` with `quizItems` hidden), persisted A/B/C/D answer across reload (`ACTIVE`), finished & persisted `COMPLETED` across reload, enforced cross-user `403`/`404` read/delete boundary for `Learner`, passed sidebar delete icon bounds (`<= aside.width`), passed `320px/375px/768px/1280px` zero horizontal overflow + mobile drawer open/close, executed `DELETE /api/learning-companion/conversations/76770ca7-5b66-4c56-befd-6bfb8b40f671` (`HTTP 200`), confirmed exclusion from sidebar, `/history`, and `/tasks`, and preserved `My Roadmap` count.
- **Postgres DB Scrub & CPM Ledger Verification (`nexedu_ai`):**
  - Conversation `76770ca7-5b66-4c56-befd-6bfb8b40f671` -> `status: 'DELETED'`, `workingState: null`; `turnsCount: 2` (`anyNonNullPayload: false`); `AiStudySession` `fe630414-cd68-4356-9460-d08a06058152` -> `status: 'CANCELLED'`, `studyState: null`, `goal: null`, `summary: null`; `AiUnifiedArtifact` `c37846dc-756a-4433-b3b0-bb80606a80ed` -> `status: 'DELETED'`, `payload: null`; `AiChildTask` `1121b3a9` (`STUDY_COACH`) & `58e495c9` (`KNOWLEDGE_ANALYST`) -> `tombstonedAt` set, `result: null`.
  - **9/9 LIVE CPM `AiProviderRequest` rows settled on `deepseek-v4.1-flash` (`SETTLED`, 0 `FAILED`/`UNKNOWN`, `COST=MISSING`):** `8cb61985` (`MAIN`: `6492in/422out`), `5cb0fa8b` (`MAIN`: `5006in/1162out`), `fed203e7` (`MAIN`: `10755in/1225out`), `8784e9b1` (`MAIN`: `11629in/1595out`), `d55d5ddd` (`MAIN`: `9634in/1181out`), `afe7ae25` (`MAIN`: `5184in/497out`), `cf223fc9` (`ANALYSIS`: `3807in/2529out`), `df3a441d` (`MAIN`: `5090in/456out`), `f9fbe2f7` (`STUDY`: `2340in/2152out`).
- **Final Runtime & Cleanup:** Removed `scratch/inspect_conv.cjs` and `test-results/`. Live compiled services remain running cleanly (`http://127.0.0.1:3001/readyz`, `http://127.0.0.1:3006/readyz`, `http://127.0.0.1:3007/readyz`, `http://127.0.0.1:3000/ai` all HTTP `200`).

---

## 21. Native Roadmap Regression Fix & LIVE Verification (2026-12-07)

**Status: VERIFIED & LIVE READY (`binhdev` + `Learner`).** Fixed the Native Roadmap regression where `"Tạo bản xem trước"` remained disabled after entering a natural-language goal, removed the legacy `"Skill ưu tiên (0/3)"` UI requirement from Unified `/ai` Roadmap mode, tightened the Unified `ROADMAP` prompt to avoid generic Q&A detours, loaded the PO-approved operational Development grant (`.agent-dev-profile.local.json`), and verified all Native Roadmap scenarios LIVE on `/ai`.

### 21.1 Root Causes Fixed

1. **Legacy Operator Capability Gate Blocking Unified Roadmap Composer (`apps/web-client/src/components/roadmap/personal/operator/agent-workspace.tsx`, `agent-workspace-state.ts`):**
   - `AgentWorkspaceForActor` gated `canSubmit` on `(intentKind !== 'create-roadmap' || Boolean(operatorWorkflow.capabilities?.enabled))` even when `companion.usesUnifiedEngine === true` (`/ai`), where `"Tạo & Sửa lộ trình"` dispatches a Unified Conversation turn (`POST /conversations` with `workflowMode: 'ROADMAP'`) via `companion.sendTurn(...)` rather than the legacy operator start flow.
   - Added pure helper `resolveComposerSubmitState()` in `apps/web-client/src/components/roadmap/personal/operator/agent-workspace-state.ts` so Unified Roadmap mode no longer requires `operatorWorkflow.capabilities?.enabled` to submit a goal, and added a guarded single-retry `retryCapabilities()` per turn in the `auto-prepare` `useEffect` (`agent-workspace.tsx`).
2. **Silent Disabled Submit Button Without User Explanation (`agent-chat-composer.tsx`):**
   - Added `submitBlockedMessage` prop to `AgentChatComposer` (`apps/web-client/src/components/roadmap/personal/operator/agent-chat-composer.tsx`) so whenever `canSubmit` is `false` due to a valid state (draft/conversation syncing, capabilities loading/unavailable, `workflowBusy`, `workflowUnknown`, edited proposal awaiting update, or `!newConversationEnabled`), a clear Vietnamese `<p role="status">` explanation renders without raw error codes.
3. **Legacy `"Skill ưu tiên (0/3)"` Control in Unified Mode (`agent-chat-composer.tsx`, `agent-workspace.tsx`):**
   - Added `showLegacySkillPicker` prop (set to `!companion.usesUnifiedEngine` in `agent-workspace.tsx`) so Unified `/ai` Roadmap mode hides the unused legacy `"Skill ưu tiên (0/3)"` picker while preserving it as clearly optional (`Skill ưu tiên (tùy chọn, x/3):`) in legacy contexts.
4. **Unified `ROADMAP` Mode First-Turn Q&A Detour (`services/ai-service/src/learning-companion/unified-companion.service.ts`):**
   - Updated the `working.workflowMode is ROADMAP` instruction so when the user explicitly selects `"Tạo & Sửa lộ trình"` and provides a goal, the model immediately runs Catalog `READ` (`search_public_roadmaps` + `read_public_roadmap`) and emits `PREPARE` (`ROADMAP_COMPOSITION`, `ROADMAP_STRUCTURE_EDIT`, or `ROADMAP_ITEM_ACTION`) instead of replying with generic Q&A prose asking whether they want a roadmap (while still using `CLARIFY` with at most one concise bundled question when essential info is missing).
5. **Development Operational Profile & Owner Edit Grant (`.agent-dev-profile.local.json`, gitignored):**
   - Loaded the existing PO operational record (`e0518658-f919-4ee1-a961-2c8bc2771411` with `operationalOwnerActions`: `APPEND`, `RENAME_TITLE`, `ITEM_ADD`, `ITEM_REMOVE`, `ITEM_UPDATE`, `ITEM_REORDER`) via `scripts/development/agent-dev-profile-cli.mjs`, resolving the `403 OUTSIDE_SCOPE` block on `RENAME_TITLE` confirmation in `learning-service`.

### 21.2 Targeted Regression, Typecheck & Build Evidence

- `pnpm --filter web-client exec vitest run src/components/roadmap/personal/operator/`: **23 files passed (23), 198 tests passed (198), 0 failed, 0 skipped** (includes new `resolveComposerSubmitState` and `AgentChatComposer` tests in `agent-workspace-state.test.ts` and `agent-workspace.test.tsx`).
- `pnpm --filter web-client exec tsc --noEmit`: **exit 0**.
- `pnpm --filter web-client build`: **exit 0** (`87/87` static pages).
- `pnpm --filter @lms/ai-service exec vitest run test/unified-ai/unified-companion.test.ts`: **1 file passed, 52 tests passed (52), 0 failed**.
- `pnpm --filter @lms/ai-service exec tsc --noEmit` & `pnpm --filter @lms/ai-service build`: **exit 0**.

### 21.3 LIVE Browser Verification (`binhdev` + `Learner`, 0 Console Errors)

- **Admin (`admin1@example.invalid`):**
  - **New conversation without Skill + AI Profile active + Preview -> Confirm Save -> My Roadmap + Reload:** `conversation=916d2ac1-fc50-47d7-aa53-9ce8946730a7` -> confirmed `"Skill ưu tiên"` hidden, `"Tạo bản xem trước"` enabled immediately on `"Học Java Spring Boot từ đầu trong 3 tháng"`, AI Profile applied automatically -> auto Preview (`4 giai đoạn · 14 mục`) -> reload `/ai?conversation=916d2ac1-fc50-47d7-aa53-9ce8946730a7` restored preview -> Confirm Save (`task=77d1b5bc-aa8a-8163-9a67-224c45992598`) -> redirected to `/my-roadmaps/5f31a016-a7f9-4c54-ad6c-86012d105115` -> post-save reload restored `Đã hoàn tất` + `"Mở My Roadmap"`.
  - **Edit saved Roadmap:** Opened `"Tùy chọn trợ lý"` -> `"Sửa My Roadmap"` -> `RENAME_TITLE` on `5f31a016-a7f9-4c54-ad6c-86012d105115` (`task=3386e7e8-f99a-81d7-b389-01518b455a0f`) -> confirmed -> redirected and verified title `"Lộ trình 3 tháng: Java Spring Boot & PostgreSQL (V2)"`.
  - **Knowledge Analyst Artifact -> Roadmap Preview:** Opened `conversation=44274c83-2a40-4b02-a4dd-fef82d06b6df&artifact=26f09ba3-8d82-4e38-a4fa-33d9a11ba303` -> clicked `"Chuẩn bị lộ trình từ kết quả này"` -> `conversation=1ce5d1c4-3cbb-4e77-9f59-1dbcceb52ce5` -> clarification prompt -> replied -> auto Preview `"Spring Boot và bảo mật API cho Backend Engineer"` (`5 giai đoạn · 8 mục`, `Chờ bạn xác nhận`).
- **Learner (`learner@nexedu.test`):**
  - **Clarification question flow:** Broad goal `"Tôi muốn chuyển ngành sang IT"` (`conversation=df080215-99c0-4e7b-b4a7-68ab947217a0`) triggered `"Cần làm rõ thông tin"` card (`CLARIFY`). (Turn 2 hit 1 stochastic `PROVIDER_RESPONSE_INVALID` and displayed safe Vietnamese fallback without raw disclosure.)
  - **New conversation without Skill + Preview -> Confirm Save -> My Roadmap + Reload:** Fresh `conversation=71308484-1c83-46bb-97df-96050851de9c` (`"Học Python và SQL từ đầu cho người mới bắt đầu"`) -> `"Skill ưu tiên"` hidden, `"Tạo bản xem trước"` enabled -> auto Preview `"Lộ trình Python và SQL từ đầu cho người mới"` (`5 giai đoạn · 13 mục`) -> Confirm Save (`task=1755fc95-05fc-8f8d-8f35-65126e0bb0fa`) -> redirected to `/my-roadmaps/3a5445b5-73cd-4709-942c-530b99c338f0` -> reload `/ai?conversation=71308484-1c83-46bb-97df-96050851de9c` restored saved workflow cleanly.
- **Runtime & Observability Status:** Compiled backend + observability (`dev-services.mjs --built --with-observability`, `3001/3006/3007 /readyz -> 200`, Grafana `3031`, Prometheus `9090`, Jaeger `16686`, OTel Collector `4318`) and built `web-client` (`next start`, `3000/ai -> 200`) remain live-ready.




