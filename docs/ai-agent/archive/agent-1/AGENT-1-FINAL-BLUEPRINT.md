> **HISTORICAL / SUPERSEDED - consolidation 2026-11-02.** All CURRENT/authority/active/PASS labels in the preserved body describe dated checkpoints only, not current architecture, backlog or authorization. Read the [current entry](../../README.md) for the two Agent authorities. Preserve PO decisions, findings and evidence; G1 remains PARTIAL. No A0-A7 or G2-G6 implementation is authorized.

# NexEdu Agent 1 — Final Blueprint

> **G1 continuation — 2026-11-01:** the authorized delta includes selected public/owned-roadmap contextual help, typed CHAT/READ/WRITE tool decisions and exact-confirmed native Skill append through Learning. Earlier GENERAL-only/LOCAL_ONLY and create-only descriptions below are dated Text/Core checkpoints. They do not override the current G1 contracts or establish live acceptance; current technical disposition and remaining gates are maintained in the existing [G1 Final Review](../../../testing/G1-FINAL-REVIEW-CLOSURE-2026-10-30.md).

> **CURRENT topology / G1 final review — 30/10/2026:** Companion/Operator orchestration, conversation/task persistence and centralized providers now belong to independent `services/ai-service/` with its own Neon database and shared Redis quota. Web/BFF → Kong → Learning façade → AI; AI calls Learning internal owner APIs for LOCAL_ONLY context and native prepare/confirm/execute/receipt/readback. Learning retains business effects, owner fences and atomic native receipts. G1 final review found and fixed regressions; current disposition is **G1 PARTIAL**, with evidence/remaining gates in [Final Review & Closure](../../../testing/G1-FINAL-REVIEW-CLOSURE-2026-10-30.md) and [G1 ledger §12](../../../superpowers/plans/2026-10-30-nexedu-g1-agent-1-ai-service-master-plan.md#12-execution-ledger-and-next-boundary). Earlier Text/Core acceptance below is historical bounded evidence, not proof of post-cutover closure. PO Manual UAT, F-FORMAT P2, Image/Practice Live and R8/R9 qualification remain separate.

**Final implementation update: 27/10/2026; Learner eligibility amendment: 28/10/2026. Scope: development Agent 1 V1 Text/Core and PO Manual UAT.**

**Refinement — 28/10/2026:** kế hoạch Product UAT duy nhất tại [§C](#c-product-uat-refinement-plan--28102026). **U → W → S → R IMPLEMENTED / BOUNDED TECHNICAL ACCEPTANCE PASS; PO MANUAL UAT PENDING.** §A–B giữ baseline trước refinement; kết quả và giới hạn mới ghi tại §C.10. G/I giữ gate riêng, không mở Plan 5.

**AGENT 1 V1 TEXT/CORE — TECHNICAL COMPLETE / READY FOR PO MANUAL UAT** within the bounded acceptance below. Known P2 **F-FORMAT remains PARTIAL**; this status does not mean every defect is fixed, PO UAT passed, or Master R8/R9 closed.

Agent 1 hiện có hai luồng dùng chung nền kỹ thuật: **Learning Companion** để hỏi đáp công nghệ và **Learning Operator** để chuẩn bị, xác nhận tạo My Roadmap. Bốn Blueprint được yêu cầu tương ứng bốn `IMPLEMENTATION-PLAN-COMPANION-1…4` dưới đây. Không tạo một Agent thứ hai hoặc triển khai mọi capability từng được đề xuất.

Tài liệu này là **bản tổng hợp hiện hành của Agent 1** trong phạm vi task này. [Master Product Plan](../../../roadmap/MASTER-PRODUCT-PLAN.md) vẫn là authority sản phẩm/phase; source và cấu hình đang chạy quyết định behavior. Blueprint 1–4, báo cáo, ledger và plan Agent 1 cũ giữ nguyên để truy vết, kể cả checkpoint thất bại. Những nhãn “NOT STARTED”, “FULLY PASSED”, “runtime running/stopped”, timeout 15s và allowance 12/ngày trong các checkpoint không được dùng thay kết quả đối chiếu hiện tại.

**Final disposition:** GENERAL text chat, multi-turn/history, related resources, local context and native roadmap actions remain CORE. Recovery backend, owner journey and synthetic PREPARED consent/reload checks PASS within the bounded scope below. **F-FORMAT remains PARTIAL/P2: the prompt improvement did not eliminate literal escapes in Live output.** Image Live, Live Practice, grounded serving, personalization and advanced retrieval remain DEFERRED. PO Manual UAT is separate and PENDING; this does not close original Blueprints 1-4 or Master R8/R9.

## A. Product & Business Blueprint

### A.1. Vai trò và giá trị thực tế

Giúp Student/Learner hiểu khái niệm công nghệ, tìm tài nguyên NexEdu liên quan và chuyển một mục tiêu học công khai thành My Roadmap có thể xem trước. Người học quyết định có tạo roadmap hay không; các lối học/tạo roadmap thủ công vẫn sử dụng độc lập.

Agent không phải giảng viên chấm điểm, nguồn chứng nhận kiến thức hay bộ điều khiển toàn hệ thống. Related links là gợi ý học tiếp do NexEdu dựng từ catalog, **không chứng minh Gemini đã đọc hoặc dùng nguồn đó để trả lời**. Local context là dữ liệu được NexEdu đọc trong quyền hiện có, **không có nghĩa Gemini đã nhận nội dung**.

### A.2. Phạm vi cuối cùng

`CORE` là mức cần thiết; `COMPLETED`, `OPTIMIZE`, `DEFERRED`, `BLOCKED` là disposition. Một capability có thể CORE nhưng acceptance chỉ bounded hoặc còn gap; không gộp “cần có” với “đã đạt toàn bộ”.

| Capability | Phân loại cuối | Behavior và giới hạn được giữ |
|---|---|---|
| Hỏi đáp công nghệ, giải thích code/so sánh | **CORE / COMPLETED trong bounded GENERAL scope** | Gemini thật, tiếng Việt/Anh theo câu hỏi; không chạy code; nhãn GENERAL và cảnh báo kiểm tra lại |
| Follow-up trong cùng hội thoại | **CORE / COMPLETED bounded** | Recent history tối đa 16 messages và tổng input 12k tokens; không unlimited memory hoặc tự tóm tắt bằng model |
| Related learning resources | **CORE / PASS bounded SQL follow-up; broader relevance PARTIAL** | Existing public catalog/ranking, owner freshness checks, max 3 cards. Eligible GENERAL history supports follow-up; explicit SQL-topic filter excludes unrelated Items. No match means no cards; owner failure means SOURCE_UNAVAILABLE. This is related reading, not proof of grounded generation. |
| New/open/history/reload/delete | **CORE / COMPLETED bounded** | Owner-only server history, keyset pagination; delete payload không xóa roadmap/task/progress/receipts |
| Public goal -> preview -> feedback -> exact confirm -> My Roadmap | **CORE / PASS bounded technical acceptance** | Existing Operator composes 1-3 whole public Skills. Exact consent/request/revision/hash binding, durable PREPARED replay, no roadmap before confirm, one owner effect with proof/readback. Legacy missing replay material cannot create a replacement task. |
| Consent, account/owner checks, UNKNOWN/accounting | **CORE / giữ nguyên controls** | Consent Companion và Operator riêng; không tự gửi lại/refund/đổi key/model sau uncertain dispatch; không nới quota để tạo PASS |
| My Roadmap/Skill/Item/lesson local preview | **COMPLETED bounded / giữ LOCAL_ONLY** | Explicit chọn và preview; đọc theo owner/access/exact lesson pin. Không export private title/order/progress/lesson sang Gemini hoặc Operator goal |
| Informal practice, hint/reveal | **DEFERRED Live; COMPLETED phần SCRIPTED technical fixture** | Không quảng bá generated Live practice; runtime Gemini hiện `practice=false`. Không điểm, mastery, assessment/progress write |
| Private image upload/storage foundation | **COMPLETED trong isolated acceptance; giữ code OFF** | Đã có actual DB/bytes/local-storage acceptance; không có nghĩa shared Neon/Cloudinary/image inference đang sẵn sàng |
| Gemini Image Q&A Live | **DEFERRED / SAFE-OFF theo PO** | Không picker/allocation/inference mới trong current policy; không kiểm lại Live hoặc đổi model/provider để mở ảnh |
| Source-grounded/public contextual serving và private/premium export | **DEFERRED khỏi Text/Core** | GENERAL+links không thay grounded AC; D4 purpose/rights/provider/consent và implementation/evaluation phải có trước mở lại |
| Persistent personalization, semantic/vector/hybrid retrieval | **DEFERRED** | Chưa có demonstrated need hoặc residual-miss evidence; không thêm DB/service/framework/index |
| Generic edit/undo/archive qua chat, tự mua/enroll, autonomous agent | **DEFERRED/ngoài bản này** | Manual/native owner controls hiện có giữ riêng; không quảng bá chat có generic undo/task-list |

### A.3. User journeys và nghiệp vụ

1. **Hỏi và học tiếp:** mở `/my-roadmaps/operator` → nhập câu hỏi/code công khai không nhạy cảm → đọc và chấp nhận Companion consent → theo dõi trạng thái → đọc GENERAL answer → mở related resource nếu cần. Từ chối consent giữ draft, không inference. Không có nguồn phù hợp vẫn có thể trả lời kiến thức chung, không dựng citation.
2. **Tiếp tục hội thoại:** mở đúng history hoặc URL `?conversation=<uuid>` → đọc các trang history → nhập follow-up. Refresh/GET không gọi inference; consent hiện hành vẫn cần cho lượt mới. History hiển thị được nhiều hơn model window; không hứa AI nhớ toàn bộ.
3. **Tạo roadmap:** bấm Chuẩn bị Roadmap hoặc intent chỉ mở dialog → learner review public goal và consent Operator riêng → existing task search/read current public Skills → native preview → góp ý cùng task nếu cần → xem preview mới → bấm exact confirmation → owner ghi một roadmap PRIVATE → receipt/readback và link. Gõ “OK” không thay confirmation; preview không ghi roadmap. Whole Skill không phải lời hứa AI cắt được riêng phần fundamentals.
4. **Dùng ngữ cảnh local:** explicit chọn My Roadmap/Skill/Item/lesson → xem phạm vi/omissions/quyền → attach/remove. Lane hiện LOCAL_ONLY; những local answers/navigation không được gọi là Gemini contextual tutoring. Nếu muốn GENERAL question thì bỏ context, tự nhập public question mới; không dùng private-derived text/history để vòng policy.
5. **Errors and recovery:** keep BUSY/quota/OFF/UNKNOWN truthful. Refresh/readback never silently resends inference or refunds uncertain usage. PREPARED recovery uses the original requestId and server-owned command after explicit consent. A legacy row may bind only an already verified same-owner task; otherwise report recovery unavailable. Never guess revision/hash or create a replacement for uncertainty.
6. **Xóa/rút consent:** xóa hội thoại → owner tombstone/purge payload; browser bỏ transcript/context/actor hints. Native task đã admit và roadmap đã commit vẫn có lifecycle riêng. Trước khi xóa chat có task, giữ URL task detail để xem/dừng qua native controls; hiện không có API/UI liệt kê mọi Operator task thất lạc URL.

### A.4. Quyền hành động và giới hạn

- **PO eligibility amendment — 28/10/2026:** Companion và Native Operator Text/Core dành cho mọi Learner ACTIVE, đã đăng nhập hợp lệ và có email được Auth xác minh. Không cần thêm actor ID; `ALLOWED_ACTORS` chỉ giới hạn SCRIPTED/technical fixtures, evaluation dùng membership của batch riêng. Creator/Admin, Guest, tài khoản bị khóa hoặc chưa xác minh không có quyền Agent. Các feature/provider approval, consent, quota và SAFE-OFF vẫn là gate độc lập; không authorize production rollout.
- Model chỉ trả lời hoặc search/read/prepare trên tools được whitelist. Chỉ deterministic owner lane sau exact operation/revision/hash confirmation mới tạo My Roadmap.
- Giữ source freshness, CAS, request/hash idempotency, owner proof/receipt/readback, pending/UNKNOWN fences. Published catalog PREVIEW không được nâng thành SUPPORTED từ lời model hoặc số test.
- Không AI grading/mastery, certificate, payment, entitlement, enrollment, publish decision; không auto-ingest notes/private URLs/source/code, arbitrary fetch/SQL, web crawling, MCP/Agent 2 hoặc background rewriting.
- Current text approval chỉ public, non-sensitive development questions. Không suy consent là quyền export private/premium content, source-use hay image-purpose approval.

### A.5. PO Manual UAT và tiêu chí chốt

**Entry:** <http://localhost:3000/my-roadmaps/operator>. Tài khoản development Student `learner@nexedu.test`; mật khẩu lấy từ ignored root `.env` bằng cơ chế development hiện có, không ghi vào tài liệu. Không reset/reseed account/database để bắt đầu UAT.

PO có thể thử: câu hỏi ngắn → follow-up sau refresh; mở/xóa hội thoại UAT của mình; preview LOCAL_ONLY; public-goal preview → sửa/cancel hoặc exact confirm → xem roadmap; mobile/composer/copy/status. Mỗi confirm hợp lệ có thể tạo roadmap thật. Không bật image/practice/memory để hoàn thành checklist này.

**Text/Core acceptance:** core journeys require technical evidence, recovery safety and usable runtime. PO Manual UAT is a separate acceptance step; technical fixtures and Agent review cannot establish human usefulness/effectiveness/WTP.

## B. Technical & Implementation Blueprint

### B.1. Kiến trúc và service ownership

```text
Browser / Next chat + native Operator controls
  → same-origin Next BFF
  → Kong (JWT → trusted actor headers)
  → Learning (Companion conversations/turns, Operator tasks, native roadmap owner)
      → Course owner APIs (published catalog / exact versioned lesson context)
      → Gemini adapter (approved public input; count → quota → generate)
      → configured Redis (atomic project/model quota)
      → Learning PostgreSQL (journal/leases/results/tasks/owner receipts)
      → Media internal owner APIs (attachment foundation; inference OFF)
Auth owns active accounts; Course owns published content; Media owns private bytes.
```

| Owner / existing source | Trách nhiệm và dữ liệu |
|---|---|
| [Shared Companion contract](../../../../packages/types/src/learning-companion.ts), [Operator contract](../../../../packages/types/src/learning-operator.ts) | Strict Zod DTOs, statuses, bounds, no arbitrary actor/grant fields |
| [Web panel](../../../../apps/web-client/src/components/roadmap/personal/operator/learning-companion-panel.tsx), [native controls](../../../../apps/web-client/src/components/roadmap/personal/operator/learning-operator-panel.tsx), [Companion BFF](../../../../apps/web-client/src/lib/server/learning-companion-bff.ts) | One chat composer, history/context/action UI, same-origin/body/actor/no-store guards; task deep links giữ nguyên |
| [Kong](../../../../kong.yml), Auth | JWT/identity forwarding, active-account checks; browser không gọi owner service bằng identity tự khai |
| [Companion service](../../../../services/learning-service/src/learning-companion/companion.service.ts), [module](../../../../services/learning-service/src/learning-companion/companion.module.ts), [controller](../../../../services/learning-service/src/learning-companion/companion.controller.ts) | Conversation/turn lifecycle, admission/shared slots, owner/hash/revision, queue/lease/journal, retention, history và handoff binding |
| [Grounding](../../../../services/learning-service/src/learning-companion/companion-grounding.ts), [context](../../../../services/learning-service/src/learning-companion/companion-context.ts), [lesson access](../../../../services/learning-service/src/learning/lesson-context-access.ts) | Dynamic owner reads, lexical/alias/intent ranking, safe related cards; LOCAL_ONLY context/exact enrollment pin, no cross-service DB read |
| [Provider](../../../../services/learning-service/src/learning-companion/companion-provider.ts), [Gemini transport](../../../../services/learning-service/src/learning-operator/gemini-operator-provider.ts), [AI policy](../../../../services/learning-service/src/ai/ai-policy.ts) | Typed `answer_learning`, token/body/usage validation, task-specific static route; source passages/metadata stripped from GENERAL Gemini input |
| [Task service](../../../../services/learning-service/src/learning-operator/operator-task.service.ts), [write boundary](../../../../services/learning-service/src/learning-operator/operator-write-boundary.ts), [roadmap owner](../../../../services/learning-service/src/roadmap/personal-roadmap.service.ts) | Same native task for handoff, read/preview/feedback, exact confirm, atomic native effect+receipt/proof and readback |
| [Learning schema](../../../../services/learning-service/prisma/schema.prisma) | `LearningCompanionConversation/Turn`; `LearningOperatorTask/Operation/UsageAttempt/DailyUsage`; native `PersonalRoadmap/Command`. CHAT/ACTION_HANDOFF/PRACTICE payloads use bounded existing JSON, no independent practice/memory/agent store |
| [Redis quota](../../../../services/learning-service/src/learning-operator/gemini-quota-store.ts), [budget](../../../../services/learning-service/src/learning-operator/operator-budget.service.ts) | Redis atomic RPM/TPM/RPD reservations; PG durable usage/uncertainty. Redis quota không phải actual-usage ledger hoặc long-term learner memory |
| [Media attachment owner](../../../../services/media-service/src/media/companion-attachment.service.ts), [decoder](../../../../services/media-service/src/upload/companion-image-file.ts) | Private binding/bytes/decode/sanitize/revoke/expiry/purge. Current OFF; isolated storage acceptance không authorize shared schema changes |

Không tạo service, database, queue/orchestration framework hoặc provider mới. Kafka là hạ tầng hiện hữu, không cần event pipeline mới để chat/native roadmap CRUD. [ADR-007](../../../decisions/ADR-007-enrollment-pinning-and-learner-evidence.md), [ADR-008](../../../decisions/ADR-008-assessment-lifecycle-and-grading-engine.md), [ADR-010](../../../decisions/ADR-010-lesson-ai-context-boundary.md), [ADR-014](../../../decisions/ADR-014-retrieval-purpose-and-fixed-policy.md), [ADR-015](../../../decisions/ADR-015-unified-claim-level-knowledge-state.md), [ADR-018](../../../decisions/ADR-018-phase-23-safe-draft-assistance-foundation.md) giữ pinning/provenance/deterministic evidence/explicit apply boundaries; Creator metadata approval không mở Companion private serving.

### B.2. API, data flow và controls đang hoạt động

Browser prefix `/api/learning-companion`; BFF qua Kong `/learning/api/learning-companion`. Native Operator tương ứng `/api/learning-operator` → `/learning/api/learning-operator`. Giữ `ApiResponse<T>{success,code,message,data,trace_id}`; business reason trong `data.reason`.

| API sau Companion prefix | Business/technical effect |
|---|---|
| `GET /capabilities` | Effective actor flags/current terms/profile/bounds; enabled không đồng nghĩa mọi dependency/quota/provider request sẽ thành công |
| `POST /conversations`; `GET /conversations`; `GET/DELETE /conversations/:id` | Explicit consent, owner/request idempotency, paged history/read/purge; GET không inference/TTL extension |
| `POST /conversations/:id/turns`; `GET …/turns/:turnId`; `POST …/cancel` | Strict body, same request/hash/revision; durable enqueue/claim/journal before dispatch; truthful terminal states |
| `POST /contexts/resolve` | 1–3 explicit refs, local preview/read checks; no inference/reservation/write grant |
| `POST /conversations/:id/actions/roadmap` | Separate current Operator consent → PREPARED/BOUND handoff to existing task; **chưa tạo roadmap** |
| Native `/tasks/:taskId/messages`, `/proposal`, `/confirm`, `/cancel`, `/recover` | Feedback/correct/recover reuse owner contract. Confirm binds `requestId,expectedTaskRevision,operationId,proposalRevision,recipeHash,effectiveHash` |
| `POST …/practice/:turnId/reveal` | Owner/monotonic hint/explanation receipt; no LLM call, grade/mastery/progress write; generation lane OFF in current live runtime |
| Attachment descriptor/upload/complete/content/delete routes | Foundation giữ nguyên; current image admission/dispatch fail closed. Không dùng generic public Media route để bypass |

**Text:** admission/owner/current consent → persist request hash+turn → worker lease/shared slot → public related-resource retrieval (không passages tới Gemini) → same approved count/generate protocol → Redis reservation/durable accounting → typed answer validation → server related-card projection → persist status/result → browser GET/poll. GENERAL supporting refs rỗng. Related-source failure không thành câu trả lời SCRIPTED thay Gemini.

**Native action:** persist handoff → existing task read/search/preview → frozen recipe/source hashes → learner feedback làm stale proposal cũ → exact confirm → deterministic owner transaction ghi roadmap+receipt+proof → verify/readback. Retry đúng command không duplicate; uncertain owner effect cần proof, không inference để đoán. Conversation delete không cascade native effects.

**Context:** resolve actor/ownership hoặc active enrollment + exact pinned CourseVersion/LessonVersion; chỉ approved verbatim transcript là transcript. Thiếu transcript vẫn có thể phát video theo Master amendment. All current source lanes LOCAL_ONLY; service xử lý local/deny trước provider. Private-derived query/history không được “rửa” qua GENERAL hoặc action goal.

### B.3. Gemini, bounds và effective configuration

- Source policy Companion chọn `gemini-3.5-flash-lite`; một project/model được chọn tĩnh từ approved registry. Shared registry có ba model; **không hứa Companion automatic failover/load balancing**. Current Operator UAT profile là public-goal/Catalog Primary 3.5 riêng đã duyệt, dù default role trong source là Advanced 3.8. Capabilities thực tế thắng mô tả default/chain lịch sử.
- Registry/key nằm trong ignored Learning `.env`; chỉ kiểm configured/eligible flags và actual calls trong phạm vi cho phép, không in key, không coi flag `verified` là external account verification. Không thêm key/project/model, không paid fallback/billing change.
- Text ≤4.000 chars / BFF JSON ≤16KiB; answer ≤12.000 chars/3.000 tokens; model history ≤16 messages, input ≤12.000 tokens; retrieval/context deadline 3s; current turn/shared function timeout **90s**. Operator giữ 8 decisions/12 tools/120s active-task và exact owner bounds.
- Fixed per-actor/profile daily Companion allowance hiện **null**, không phải “12 lượt/ngày” và cũng không phải unlimited. One in-flight/actor, 2 shared worker slots, bounded workload20, provider/project-model RPM/TPM/RPD và accounting vẫn áp dụng; không reset quota/UNKNOWN journals.
- **Conflict cần giữ rõ:** Master R8 AC vẫn timeout ≤15s và grounded/evaluation floors. Source 90s cùng bounded successful calls 20–28s chỉ chứng minh development Text/Core; không đáp ứng hay sửa ngầm R8. Không giảm timeout lại hoặc đổi Master trong task này.
- Payload thông thường ≤7 ngày, metadata ≤30 ngày; UNKNOWN payload purge sớm, minimal uncertainty/accounting fence giữ tới đối soát theo exception đã duyệt. GET/retry không reset retention. Browser lưu actor-scoped UUID hints, không raw transcript/goals/private source trong persistent storage.

### B.4. Tổng kết riêng Blueprint 1–4

#### Blueprint 1 — Chatbot Foundation & NexEdu Knowledge

Nguồn: [Blueprint 1](../companion/IMPLEMENTATION-PLAN-COMPANION-1-CHATBOT-KNOWLEDGE.md), current continuation 25/10; [remediation §8](../reviews/COMPANION-PLAN-1-3-FINAL-REVIEW-REPORT.md#8-báo-cáo-khắc-phục-kỹ-thuật-remediation-report--2026-10-26), [Plan4 closure §13](../companion/IMPLEMENTATION-PLAN-COMPANION-4-MULTIMODAL-PERSONALIZATION.md#13-final-closure--remaining-work).

| Mặt đối chiếu | Kết luận |
|---|---|
| Functional | GENERAL explanations/code/comparison/follow-up + related learning links; giúp hiểu câu hỏi và tìm nơi học tiếp |
| Business logic | ACTIVE verified Learner/current consent under the 28/10 eligibility amendment; read-only answer, no code execution; GENERAL ≠ grounded; no-source khác unavailable |
| Technical | Learning Conversation/Turn + shared Gemini transport/Redis/accounting; Course owner lexical retrieval; existing BFF/chat UI |
| Completed | C1-01/02 và bounded C1-03/05 technical acceptance đã báo cáo; real Gemini individual/four-case journeys. Historical 9 admitted =7 completed+2 UNKNOWN được giữ, không thay bằng success rate mới. Fresh session ở B.5 bổ sung 2/2 actual text turns |
| Remaining | Overall C1-04/06 availability/full qualification vẫn partial; long history/long answers/quota không có SLA. Fresh literal-escape formatting và follow-up related-card relevance tại B.6 |
| Blockers | Không thiếu key/Redis/DB cho current text slice trong preflight này; grounded-live là PO DEFERRED, không blocker Text/Core |
| Optimization | Giữ static route/current lexical baseline; xử lý output formatting có case thật; không dựng failover/vector hoặc tăng quota để làm đẹp PASS |

#### Blueprint 2 — Conversation & Agent Integration

Nguồn: [Blueprint 2](../companion/IMPLEMENTATION-PLAN-COMPANION-2-CONVERSATION-AGENT.md), [Report 2](../reviews/IMPLEMENTATION-REPORT-COMPANION-2.md), [Plan3 §10.7–10.8](../companion/IMPLEMENTATION-PLAN-COMPANION-3-CONTEXT-PRACTICE.md#107-po-approved-primary-operator-profile-và-action-continuation).

| Mặt đối chiếu | Kết luận |
|---|---|
| Functional | History/open/new/delete/reload; từ câu hỏi sang native roadmap preview/revision/confirm/readback |
| Business logic | Owner-only pagination; chat consent không thay Operator consent; “chuẩn bị” không tạo roadmap; cancel/delete không tự undo owner effect |
| Technical | ACTION_HANDOFF JSON trong existing Turn, reference existing Operator task; native `/messages`/exact confirm/write boundary, không task engine thứ hai |
| Completed | Reported bounded DB/race/history/native MCP happy paths; Plan4 CL-03 ghi exact-confirm replay cùng plan/one roadmap. Không gọi đó là fault-injected lost-ACK UI PASS |
| Remaining | Historical PREPARED defect is addressed by the 27/10 delta in B.6. The new evidence is bounded, not exhaustive two-tab/qualification coverage. Original C2 checkboxes do not close Master R8/R9. |
| Blockers | Recovery fix cần coordinated Learning reload để áp dụng; current task/history/detail/ordinary confirm vẫn dùng được. Task discovery khi mất URL không có owner-list; giữ native detail URL |
| Optimization | Sửa đúng recovery receipt/consent bằng existing dialog/owner API; không lưu raw goals browser hoặc nới hash/grant. Report cũ `/message`, 4k-token history và scripted fallback không là current contract |

#### Blueprint 3 — Contextual Learning & Practice

Nguồn: [Blueprint 3 §10.8–10.10](../companion/IMPLEMENTATION-PLAN-COMPANION-3-CONTEXT-PRACTICE.md#108-final-disposition--po-manual-uat--2026-10-25), remediation source/units ngày26/10.

| Mặt đối chiếu | Kết luận |
|---|---|
| Functional | Explicit My Roadmap/Skill/Item/lesson local preview/navigation; informal question→hint→reveal fixture |
| Business logic | Local read không cấp provider-use rights; exact enrollment/version/approved transcript, fresh access/revocation; practice không official assessment/mastery |
| Technical | Existing context resolver, owner Course APIs/Learning pin helper; JSON practice/reveal receipts; no new assessment producer/store |
| Completed | C3-00 bounded action integration; local context MCP; lesson article/video/pin v1→v2/no-transcript/revoke technical scenarios; SCRIPTED practice hidden-key/reveal/reload/delete và focused DB evidence |
| Remaining | C3-01…05 overall PARTIAL: full public/private source-serving projection/lineage/evaluation và Live Practice chưa hoàn tất/duyệt. Local reply không thay Gemini contextual answer |
| Blockers | D4a/D4b/c và D5 chỉ khi mở lại các lane tương ứng; không chặn Text/Core hoặc local preview |
| Optimization | Giữ owner resolver và current lexical retrieval; cancellation đã có AbortSignal/subscriber isolation trong current Course client, không mang finding cũ “chưa hỗ trợ abort” thành backlog mới |

#### Blueprint 4 — Multimodal & Personalization

Nguồn: [Blueprint 4 §12.6.2](../companion/IMPLEMENTATION-PLAN-COMPANION-4-MULTIMODAL-PERSONALIZATION.md#1262-acceptance-continuation--isolated-runtime-2026-10-26) và §13.

| Mặt đối chiếu | Kết luận |
|---|---|
| Functional | Accepted private attachment groundwork; original screenshot+question→AI text answer là extension được defer, không advertised V1 |
| Business logic | Owner/conversation/purpose-consent/decode/expiry/revoke/purge; current image policy false. Image approval không mở private context/Practice |
| Technical | Media owner bytes + existing storage/decode, Learning journal/auth bridge, same BFF/Gemini adapter; no OCR/image service riêng |
| Completed | Isolated PG16/local-storage: 25 actual API/storage assertions; Learning DB12/12; SCRIPTED integrated Web→Kong→Learning→Media, 201-record history, purge/restart/OFF/UNKNOWN. Seeded200 history records không phải200 provider calls |
| Remaining | Actual Gemini Image calls/answers/count/generate/usage **0** trong acceptance; shared Neon image schema chưa apply, configured Cloudinary chưa verified; original C4-02/05 image-inclusive acceptance PARTIAL |
| Blockers | Không có blocker ảnh cho Text/Core. Image reopening cần separate PO purpose/data-use/account/region/free bounds/DB-storage authorization và actual Live evidence |
| Optimization | C4-03 memory/C4-04 advanced retrieval DEFERRED. Giữ foundation code và image SAFE-OFF; không chạy lại storage PASS, migration hay đổi model để cố đóng toàn Plan4 |

### B.5. Evidence register và runtime verification phiên này

| Nhãn | Chứng minh được | Không chứng minh |
|---|---|---|
| **SOURCE PASS** | Code/strict contract/guards và focused unit assertions có origin rõ | Actual network/provider/DB/human outcomes |
| **SCRIPTED PASS** | Runtime/transport double/soạn sẵn được công khai đúng origin | Gemini inference hoặc chất lượng generated content |
| **RUNTIME PASS** | Owner API/DB/storage/browser thật, ghi môi trường/phạm vi | Nếu model scripted thì vẫn không là Gemini Live |
| **LIVE PASS** | Actual credentialed Gemini cho turn/capability đã chạy, kết hợp server journal/DB/owner readback khi có | SLA, semantic accuracy toàn corpus, actual lost-ACK fault injection, R8/R9 hoặc PO nghiệm thu |
| **RETAINED / REPORTED** | Evidence đã ghi trong các dated acceptance, được reuse | Không là fresh rerun hôm nay |
| **DEFERRED / SAFE-OFF** | Chủ động ngoài promised scope hoặc gate đóng | Không phải FAILED, cũng không phải implemented/Live PASS |

**Runtime đầu phiên:** fresh localhost probes trả unreachable ở3000/3001…3006/8000; Docker chỉ Course PostgreSQL healthy. Điều này giải quyết mâu thuẫn trạng thái runtime của các checkpoint, không phủ nhận từng journey trước đó.

**Khôi phục:** existing `pnpm dev:services --with-web` (daily mode, **không bootstrap**) chạy background hidden, reuse Docker Course PostgreSQL/Kafka/Kong và năm Neon owner DB. Existing development guard đã kết nối **READ ONLY** đúng cả6 targets. Không migration/reset/reseed/new stack, không đổi provider/key/policy flags. Không dừng runtime sau kiểm chứng. Runtime logs nằm trong ignored `logs/agent1-uat-runtime*.log`, là log process đang phục vụ UAT.

**Fresh observations 26/10/2026:**

| Check / journey | Kết quả trong phiên này |
|---|---|
| Web + owner readiness + Gateway | Web `/login`200; Auth3001/Course3002/Payment3003/Media3004/Notification3005/Learning3006 `/readyz`200; Kong8000 `/learning/readyz`200. Readiness chủ yếu DB/service, không tự chứng minh Gemini/Redis |
| Learning Redis | Configured Redis `PING=PONG`, `isReady=true`; không flush/đổi keys/quota |
| Effective capabilities | Companion `enabled=true,developmentPreview=false`; history/actions/context=true; practice/images/memory=false; turn timeout90000; daily allowances=null. Operator public-goal/Catalog Primary profile enabled/allowApply, existing consent binding |
| Consent + new fixture chat | Playwright MCP tạo hội thoại riêng `92c90b54-2457-451f-aa0a-9aba7ea27d9a` trên reusable development Student. Reject giữ draft, accept mới gửi. Không mở/sửa/xóa conversation/task/roadmap có sẵn của PO |
| Actual Gemini text + follow-up sau reload | Turn `39aa283d-c9e0-4035-891d-2dc338f66cc2` SQL JOIN/UNION và `1105bc6b-850a-483b-99a2-14cf7fbce54d` UNION ALL đều **COMPLETED/GEMINI/GENERAL**. First turn0 supporting/3 related cards. Read-only Learning DB xác nhận cả2 `dispatchState=SENT`, journal originGEMINI; elapsed accepted→updated **28,05s /20,31s** (không phải p95/provider-only timing). Follow-up hiểu ví dụ trước; không claim đã chạy SQL |
| Formatting thực tế | First Gemini response chứa literal backslash-n trong prose/code fences; UI giữ literal nên hiển thị chưa tốt. Ghi OPTIMIZE B.6, không global-unescape để phá code strings |
| Native action Live qua UI→BFF→Kong→Learning→Gemini→owner DB | Public Java goal + separate consent tạo task `e355d508-1cab-45bb-8a07-6b5f1191d7f1`, 3 decisions/3 tools → WAITING_CONFIRMATION. DB trước confirm: operation `a8b0c765-6a1f-4460-9d8b-80376d30085a` DRAFT/planId=null. UI exact confirm202 → COMPLETED/revision4/OWNER_READBACK_VERIFIED, plan `80f21106-937a-4a45-9ec7-ed6fbdc37612`, revision1, 5 canonical placements; owner page render đúng Java Skill. Không claim AI đã lọc chỉ phần fundamentals |
| Exact confirm replay | Cùng requestId `b15d8ccc-b968-46ea-836e-ce5430307df2`, operation/revision/hashes trả202 COMPLETED; DB vẫn1 operation/1 distinct plan, proof tồn tại. **LIVE/RUNTIME PASS exact replay**, không fault-inject lost ACK và không đóng PREPARED handoff recovery. Một replay đầu nhận401 do auth-state fixture tự đặt cookie TTL10 phút hết hạn; renew test session rồi replay thành công, không provider retry/config change |
| Local context thật | Từ owner roadmap page→“Hỏi AI về lộ trình”→preview/explicit attach→hỏi mục học tiếp. Turn `20220d5a-53a4-4427-8cab-8347cab646aa` COMPLETED, API originSCRIPTED, contextLOCAL_ONLY; DB `dispatchState=NOT_SENT`, journal không providerMode. Local response chỉ đúng5 placements/progress0%/mục tiếp theo, **không Gemini Live contextual PASS** |
| Mobile/OFF | MCP390×844 document width390, desktop1440×900 document width1440; image file inputs0, Practice disabled. Chỉ bounded layout/flag check, không full accessibility matrix |
| Cleanup riêng fixture | UI delete hội thoại trả DELETED, articles0; read-only DB4 turns/0 input-result payloads còn giữ. Archive đúng plan fixture qua owner API200 → ARCHIVED/revision2; native receipts/proof/accounting giữ, không hard-delete historical journal. Không sửa/xóa dữ liệu hoặc evidence PO có sẵn |
| Final health / handover | Kiểm lại Web, cả6 owner `/readyz` và Kong `/learning/readyz`: **8/8 HTTP200**. Checkpoint bàn giao23:51 ngày26/10/2026 (UTC+7). Background development stack được giữ chạy; đóng riêng browser kiểm thử. Temporary auth-state/fixture locator/MCP snapshot-console của phiên đã dọn; runtime logs đang dùng được giữ |

Existing evidence được giữ, không rerun storage/migrations/201-history/load/corpus benchmark: Plan1 continuation (focused152 PASS/10 SKIP, DB8, Web401, types9); Plan3 §10.8 (Operator DB21, selected feedback DB1, impacted Web21 và bounded MCP); remediation §8 (Companion112/12 DB SKIP, Operator211/61 DB SKIP, types367 và focused Markdown/BFF); Plan4 §12.6.2 isolated/scripted acceptance và §13 dated source/live reports. Các con số thuộc runs khác nhau, **không cộng thành một full suite PASS**. Historical Web support-context typecheck/Career holdout/Media unrelated authorization failures giữ nguyên origin; không claim whole-repo green hoặc sửa ngoài scope.

### B.6. Final implementation and acceptance delta - 27/10/2026

B.5 retains the 26/10 observations. Evidence below is fresh delta verification; historical Blueprint 1-4 PASS evidence is retained, not rerun or added together as a whole-suite result.

| Capability | Acceptance |
|---|---|
| Gemini Text, multi-turn, history and LOCAL_ONLY context | **PASS bounded**: fresh Gemini/history evidence plus retained Blueprint 1-4 local-context acceptance |
| PREPARED recovery, consent, exact replay, native preview/feedback/confirm/readback | **PASS bounded**: fresh DB, synthetic browser and Live owner evidence below |
| SQL follow-up related resources | **PASS bounded**; broader-domain relevance **PARTIAL** |
| Gemini Markdown/code formatting | **PARTIAL**, observed open P2; preserve code bytes/copy |
| Image Live, Live Practice, grounded serving, personalization, advanced retrieval, expanded Agent capabilities | **DEFERRED**, no scope or gate change |

| Finding | Final implementation / disposition | Fresh evidence |
|---|---|---|
| **F-RECOVERY / P1 - PASS bounded** | Existing action endpoint accepts strict create/recovery bodies. PREPARED stores original revision/Operator consent, raw request fingerprint and a separate masked replay fingerprint. Browser sends no replacement goal. Server rechecks owner/TTL/Companion admission/current consent and Operator policy before starting the same command. Explicit recovery dialog fixes the stale React closure. Legacy missing command material can only bind an existing task with verified owner/request/kind/goal/policy/hash; otherwise fail closed. | Existing DB regressions **3/3 PASS**: crash before start, lost ACK after start/before bind, reconstructed service, exact replay, changed revision/raw goal including same-mask collisions, feature OFF/actor removal/consent/profile changes, mismatched task. Existing UNKNOWN no-replacement and owner-readback **2/2 PASS**, selected. Existing browser synthetic matrix **1/1 PASS**: lost prepare ACK -> reload PREPARED -> consent unchecked -> explicit re-consent -> exact recovery body without goal; verified legacy bind; zero confirm/provider calls. |
| **F-FORMAT / P2 - PARTIAL, known limitation** | Added real-Markdown-newline/code-escape instructions; no global unescape or renderer/provider/model change. This is a probabilistic improvement, **not a deterministic fix**. Preserve raw code/copy rather than guessing whether a code string escape is a formatting separator. | Gemini turn `ee5309a0-e366-4c83-9f4f-c502cff7c9a6` rendered **1 table/2 SQL blocks** correctly. Follow-up `6581c59a-7132-4c55-b5cb-6e1f545b6788` still contained literal backslash-n and a wrong fence-language label. Prompt regression and existing Markdown **4/4 PASS** preserve code escapes but cannot prove provider compliance. **F-FORMAT is not resolved and must remain visible in PO UAT.** |
| **F-RELATED / P2 - PASS bounded SQL; broader ranking PARTIAL** | Reuse lexical ranking and owner reads. Only eligible latest GENERAL history supports ambiguous/SQL continuation; exclude context/private/action/practice/image/lineage. Passages remain current-query-only and are stripped from GENERAL provider input. Filter each candidate by relevance; explicit SQL topics require SQL/PostgreSQL/MySQL in Item title/aliases/tags. No match returns empty cards; needed owner lookup failure reports SOURCE_UNAVAILABLE. | First Live follow-up before the final filter still emitted PostgreSQL/Microservices/JDK; that attempt was not PASS. Regression with a Markdown/code distractor was RED then GREEN. After final filter, the **actual configured Course owner adapter**, with the frozen question/history, returned only PostgreSQL Joins/Tutorial/Aggregate cards and **0 passages**, without another Gemini call. Service history-to-retrieval/private exclusion and grounding **28/28 PASS**. This does not qualify broad-domain precision/recall. |

**Runtime:** initial application Node processes were absent and Web/Learning/Kong probes unreachable. Started the existing `node scripts/dev-services.mjs --with-web` daily path hidden; READ ONLY guards verified the existing development targets. No bootstrap/migration/reset/reseed, new stack, model/provider/quota/policy change. Keep the runtime running for PO at <http://localhost:3000/my-roadmaps/operator>. Active process logs: ignored `logs/agent1-final-runtime*.log`. Final health: **8/8 HTTP200** (Web, six owner readiness endpoints and Kong Learning readiness); this is not an SLA.

**Fresh Gemini/native journey, through Browser/BFF/Kong/owners:**

- Own conversation `40f463f5-7a3d-484a-a853-da6adc5403d0`: SQL -> refresh -> UNION ALL, both COMPLETED/GEMINI. DB after cleanup retains SENT/GEMINI journals and confirms input/result payloads purged. GENERAL answers are not grounded-serving acceptance.
- Task `732ccb2c-cc49-4ace-a83b-404c2b606ae0`: intentionally dropped the successful prepare ACK202; refresh read the same task. SQL/Python preview was genuine, but used 8 decisions; feedback became PARTIAL/QUOTA_EXCEEDED. Operation REJECTED/planId=null/no proof. No cap increase, automatic retry or claim that this feedback attempt passed.
- Task `f6083b10-9cab-4848-b59c-eaac3daabd3c`: Java preview used 3 decisions. Feedback on the same task changed the title to **Java Agent 1 Final UAT**, proposal revision1->2; old operation REJECTED. Read-only DB before confirmation: DRAFT/planId=null/no proof.
- Exact confirm request `2aa07439-0753-43e1-bab0-1a3ff15cd334`: task revision4, operation `2b15f6ab-9462-4e58-84a7-bd514e409074`, proposal revision2, exact recipe/effective hashes. Browser dropped ACK202/APPLY_QUEUED; **same-body replay202 COMPLETED**, task revision6/OWNER_READBACK_VERIFIED. DB: exactly **1 COMMITTED operation/1 plan/proof**. Owner API and browser roadmap `4e4f4bd9-558c-4239-b593-89b93397c408` rendered the revised title, 5 canonical placements, revision1. No owner roadmap write before exact confirmation.
- Cleanup: archive only that fixture roadmap via owner API200->revision2, delete only the fixture conversation200->DELETED. Preserve task receipts/proof/accounting. Media returned attachmentPurgePending although no image was used; its existing missing image-foundation column remains outside SAFE-OFF scope, not hidden by migration. One synthetic task left by intentional RED was removed by exact test task/owner/request IDs; regression cleanup now removes only its unique random test owner. PO data and historical evidence were untouched.

**Fresh focused checks:** Learning provider/grounding/context/service **97/97 PASS, 4 files**; Web BFF/Markdown **15/15 PASS, 2 files**; shared Companion contracts **11/11 PASS**; Learning build and no-emit TypeScript PASS. BFF regression rejects recovery-injected goal/accepted=false before proxy. Independent review found raw-hash collision, admission/consent bypass and a private-history test gap; these were corrected and checked. Two final independent source reviews found no confirmed P0/P1 in the reviewed scope. The synthetic UI fixture initially returned a conversation in place of a history list and crashed; it was corrected before the final clean matrix **1/1 PASS (18.6s)**. That failed fixture was not an application regression or provider failure.

**Limits retained:** F-FORMAT is an observed open P2. General resources are related reading, not citations. Explicit SQL filtering may omit resources without a recognized SQL title/alias/tag. Decision/token/quota/deadline/UNKNOWN controls are unchanged. Detached Windows Nest watch has a historical taskkill failure; no service-manager/uptime claim. Whole-repo tests were not run. Existing panel lint findings and a Web typecheck failure in malformed generated `.next/dev/types` mean no whole-Web build/typecheck PASS is claimed. Image/Practice/personalization/advanced retrieval/source serving and Master R8/R9 remain DEFERRED. PO Manual UAT and human usefulness/effectiveness/WTP remain **PENDING**.

**Eligibility verification (28/10/2026):** Auth now projects `emailVerifiedAt`; Agent-only API guards, workers and owner-write callbacks recheck current role/status/verification. Both local actor lists are empty. Real Auth/Kong checks: Guest401; unverified/SUSPENDED/BANNED403 on Companion and Operator; new/old verified Learners200/enabled, both with COMPLETED/GEMINI turns. New Student browser consent -> chat -> native task `fb05a50c-989f-4d68-8fb3-c84801228144` -> exact confirm -> OWNER_READBACK_VERIFIED; owner page renders plan `0852fcfe-2360-40fe-9c98-2193bfbc6646` with 5 Java placements. Cross-owner conversation/task/plan reads404. The actual new Google Learner passes the Auth-owner check without using its PO session. Only development fixtures received synthetic verification metadata; temporary account/chats were removed and the fixture plan archived, journals/proof retained. Focused Learning134/Auth3 tests, selected queue/claim DB2 and evaluation mutation/cancel DB1 PASS; Auth/Learning typechecks PASS. Independent review's evaluation-membership finding was fixed and rechecked. After an unexpected Windows Course watcher taskkill cascade, the existing UAT tasks were restored with Turbo `--continue`; final health8/8 HTTP200. No provider/model/quota change, migration/reset, commit or deploy.

### B.7. Phần DEFERRED và điều kiện mở lại

| Capability | Lý do giữ ngoài hiện tại | Điều kiện tối thiểu nếu PO yêu cầu mở lại |
|---|---|---|
| Gemini Image Live | PO đã chọn SAFE-OFF; no actual Google image evidence | Separate image-purpose/data class/provider/account/region/terms/free-bounds approval, approved DB/storage target; actual same-image count/generate/usage/quality/recovery. Không tự apply shared migration/Cloudinary test |
| Public contextual/grounded answers | Current GENERAL_ONLY; nguồn public không tự là provider-use rights | D4a exact fields/use bases/purpose/consent; hoàn tất existing source projection/lineage và bounded Live/evaluation đúng owner |
| Personal roadmap/private/Premium lesson export | LOCAL_ONLY và private-data boundary | D4b/c exact projection/rights/provider-use/retention/revocation; không mở bằng checkbox chung hoặc enrollment |
| Live informal Practice | D5 structured-purpose chưa mở; current feature false | Purpose/consent/quota/model approval riêng, existing structured output/key/reveal/accounting/quality acceptance; không official grade/mastery |
| Preferences/memory | Chưa repeated need/D6-memory | Explicit need, opt-in/edit/delete/expiry/limited fields; reuse owner PG nếu authorize, không inferred profile |
| Advanced retrieval | Current lexical/alias baseline chưa có representative residual misses justify new tech | Frozen misses/rights/budget/D6-retrieval và baseline comparison; normalization/lexical/PG trước embeddings/vector/service |
| Formal R8/R9, WP07 closure, production/human study | Bounded development evidence không đủ Master floors/undo/comparison/holdout/grounding/SLA | Separate authorization và đúng Master acceptance; không tự đổi floors, recruit human, production deploy hoặc phase closure |

### B.8. PO Manual UAT checklist and stop boundary

Entry: <http://localhost:3000/my-roadmaps/operator>. Reuse the Student in A.5; password stays in ignored root ENV. Do not reseed/reset to start UAT.

- [ ] Chat SQL/code, refresh, follow-up; inspect formatting/copy and relevance. F-FORMAT is still P2; a well-formatted first turn does not establish every-turn PASS.
- [ ] Prepare a public goal; review separate consent and preview. No roadmap before confirmation.
- [ ] Give feedback on the same task; inspect the revised preview, exact-confirm, open My Roadmap/readback. Budget exhaustion must remain truthful PARTIAL.
- [ ] Refresh/reconnect with the same request/task. PREPARED requires explicit recovery/consent; legacy missing binding reports unavailable. UNKNOWN uses owner readback/recovery, never a replacement task to guess the result.
- [ ] Cancel/delete only your UAT fixtures. Committed roadmaps retain their separate owner lifecycle.

No Plan 5/Agent 2/new framework/service/vector/memory, Image Live, shared migration/reset, commit/push/deploy. Only this Final Blueprint is updated; Blueprint 1-4 and historical PASS evidence remain unchanged. Technical acceptance and PO Manual UAT are separate.

## C. Product UAT Refinement Plan — 28/10/2026

> **For agentic workers:** chỉ triển khai sau authorization lượt sau; dùng `executing-plans` hoặc phương thức PO đã chọn, TDD cho thay đổi behavior và `verification-before-completion` trước claim. Checklist dưới đây là công việc tương lai, chưa thực hiện; không tự commit/deploy.

**Goal:** Learner dùng một hội thoại để hỏi, ôn tập, tìm nơi học và yêu cầu tạo My Roadmap; giữ shell/sidebar/chat panel/màu sắc NexEdu và các capability hiện có.

**Architecture:** Browser → Next BFF → Kong → Learning Companion/Native Operator; Course giữ catalog và nội dung, Media giữ bytes riêng tư. Đổi cách trình bày và orchestration nhỏ trong owner hiện tại; không Agent/router model, service, database, vector index, OCR hoặc framework mới.

**Tech Stack:** Next/React, NexEdu components/tokens, TypeScript/Zod, Nest/Prisma, Gemini adapter, Redis quota và owner APIs đang có; không dependency mới.

**Spec/authority:** feedback PO của task này; [Master Product Plan](../../../roadmap/MASTER-PRODUCT-PLAN.md) §0/§4/§10–11; §A–B phía trên; [Blueprint 1](../companion/IMPLEMENTATION-PLAN-COMPANION-1-CHATBOT-KNOWLEDGE.md), [2](../companion/IMPLEMENTATION-PLAN-COMPANION-2-CONVERSATION-AGENT.md), [3](../companion/IMPLEMENTATION-PLAN-COMPANION-3-CONTEXT-PRACTICE.md), [4](../companion/IMPLEMENTATION-PLAN-COMPANION-4-MULTIMODAL-PERSONALIZATION.md). Giữ checkpoint lịch sử và các giới hạn acceptance, không đóng lại blueprint/phase bằng refinement.

### C.1. Baseline và kết luận khả thi

**Evidence lượt lập kế hoạch:** đọc source working tree, bao gồm các thay đổi có sẵn; đối chiếu Final Blueprint và phần contract/disposition liên quan của Blueprint 1–4. Playwright MCP thử mở `http://localhost:3000/my-roadmaps/operator` trả `ERR_CONNECTION_REFUSED`; **không có fresh rendered-UI/runtime acceptance**. Không start/restart service để vượt phạm vi PLAN ONLY. Các PASS tại §B và Blueprint 1–4 là historical evidence, không được tái gắn ngày cho lượt này.

Kiểm tra ENV chỉ xác nhận có key cấu hình, không đọc/in secret: Learning có DB/Gemini registry/key và Companion switches; Media có DB/storage provider/Cloudinary URL. Sự hiện diện này **không xác minh** credential hợp lệ, tier/region, image-compatible model, deployed schema hoặc private storage. Không cần PO cung cấp lại key để lập kế hoạch.

| Hiện trạng/source | Ý nghĩa cho refinement |
|---|---|
| [Panel](../../../../apps/web-client/src/components/roadmap/personal/operator/learning-companion-panel.tsx): header có Ngữ cảnh/New chat; composer có CHAT/PRACTICE và Chuẩn bị Roadmap; sidebar đã có New chat/history | Bỏ control trùng lặp ngay sau khi được phép implement; không cần đổi shell hay backend. Empty-state hiện quảng bá trắc nghiệm dù Live OFF cũng cần sửa. |
| [Provider](../../../../services/learning-service/src/learning-companion/companion-provider.ts): `answer_learning`, recent messages và prompt giải thích/read-only; [service](../../../../services/learning-service/src/learning-companion/companion.service.ts): durable turns/history | Đủ nền cho giải thích và ôn tập hội thoại. Chưa có acceptance bảo đảm hỏi từng câu/đợi learner/trả lời rồi hỏi tiếp; cần prompt refinement và bounded technical run. |
| Panel `detectRoadmapIntent`/`resolveGoalFromConversation` nhận một số câu qua regex, có suy goal từ history và fallback UI; backend đã có native handoff | Không phải unified intent routing hoàn chỉnh: “chọn” dễ bị hiểu thành tạo, câu chưa rõ thành lỗi UI, nhánh đọc related `kind=ROADMAP/SKILL` hiện không khớp resource DTO. Cần thu hẹp action intent và bỏ suy goal không đáng tin. |
| [Context picker](../../../../apps/web-client/src/components/roadmap/personal/operator/companion-context-picker.tsx): loại nguồn + select + preview + attach, tối đa 3; không search/tick đơn | Đổi trong component hiện có. Public picker chỉ có ITEM/SKILL_ROADMAP; chưa chọn được canonical ROLE_BASED Roadmap. |
| [Resolver](../../../../services/learning-service/src/learning-companion/companion-context.ts): mọi ref trả LOCAL_ONLY; `buildCompanionContextProjection` còn trả passages/lineage rỗng sau eligibility gate | Chọn nguồn chưa làm Gemini đọc nguồn. Public Skill chỉ có metadata; local answer chung bỏ qua nội dung câu hỏi (`_query`). My Roadmap có local progress/next-placement theo owner, không phải AI tutoring. |
| Service `processTurn` xử lý LOCAL_ONLY rồi return trước provider; khi GEMINI xóa toàn bộ passages; [AI policy](../../../../services/learning-service/src/ai/ai-policy.ts) là GENERAL_ONLY, context lanes false | Public catalog readable ≠ provider-use eligible. Không giải quyết grounding bằng đổi tên nút, đính title vào prompt hoặc flip flag. |
| [Grounding](../../../../services/learning-service/src/learning-companion/companion-grounding.ts): rank Item, đọc current Item, chiếu reviewed Resource; [shared DTO](../../../../packages/types/src/learning-companion.ts) chỉ nhận ARTICLE/VIDEO/TUTORIAL/DOCUMENTATION/COURSE | “Học thêm” hiện không có Roadmap/Skill card. Phải đổi projection/contract nhỏ ở shared + Learning + Web, không chỉ filter UI. |
| [Catalog search](../../../../packages/types/src/career-catalog-search.ts) `searchCareerCatalog(...,{includeItems:false})` đã có, nhưng chỉ tìm SKILL_BASED; [Course client](../../../../services/learning-service/src/roadmap/course-roadmap-client.ts) có public snapshot | Reuse search/aliases/ranking, thêm lựa chọn tìm ROLE_BASED khi caller cần; giữ default của các caller Career/Operator. Không cần search service. |
| [Media attachment owner](../../../../services/media-service/src/media/companion-attachment.service.ts), [decode bounds](../../../../services/media-service/src/upload/companion-image-file.ts), [Learning bridge](../../../../services/learning-service/src/learning-companion/companion-attachment.client.ts), upload/history UI đã có | Plan 4 là foundation có thể reuse, không phải Image Live readiness. Shared Neon image schema/Cloudinary chưa được accepted theo §B; giữ SAFE-OFF. |

**Thuật ngữ:** Roadmap ở đây là canonical `ROLE_BASED`; Skill là canonical `SKILL_BASED` trong published Course roadmap snapshot, cùng URL `/roadmaps/:slug`. Creator Skill với Course discriminator `SKILL` là aggregate khác; không trộn ID, entitlement hoặc tự mở thêm catalog integration trong refinement. My Roadmap là bản riêng tư thuộc Learning owner.

### C.2. Một composer, các nghiệp vụ khác nhau

| Trải nghiệm | Request/behavior đích | Phần reuse và giới hạn |
|---|---|---|
| “JOIN khác UNION thế nào?” | CHAT → Gemini GENERAL giải thích | Existing `answer_learning`, current consent/quota/history; không claim chạy code hoặc đọc nguồn không có. |
| “Giúp tôi ôn SQL, hỏi từng câu” | CHAT → một câu hỏi → đợi trả lời → góp ý/giải thích → câu tiếp theo khi phù hợp | Chỉ text hội thoại GENERAL. Không gọi `generate_learning_practice`, reveal endpoint hay tạo exercise workflow. Không tính điểm/đúng-sai chính thức, không attempt/evidence/mastery/progress writes. |
| “Tìm Skill SQL” / “Có Roadmap Backend không?” | Existing catalog lookup → card/link phù hợp ngay trong hội thoại | Không khởi tạo Operator task chỉ để tìm catalog. Không auto attach context từ kết quả, không export catalog metadata sang Gemini trong GENERAL_ONLY. |
| “Tạo My Roadmap học Java cho tôi” | Review public goal + consent riêng → existing `/actions/roadmap` → Native proposal → feedback/preview → exact confirm | Existing Operator chọn 1–3 whole public Skills; không hứa tạo tùy ý từ ROLE roadmap hoặc cắt một phần Skill. Chưa confirm thì không có roadmap. |
| “Cái này là gì?” không có antecedent / “Chọn cái đó” có nhiều kết quả | Hỏi một câu làm rõ; không đoán nguồn/goal hoặc tạo task | GENERAL prompt xử lý thiếu thông tin; selector/action review giữ quyết định cụ thể ở learner. |

**Hỏi đáp vs Structured Practice hiện có:** CHAT không có object bài tập; nội dung và câu trả lời learner là các lượt chat bình thường, mỗi lượt inference dùng quota hiện tại. PRACTICE là request `mode:'PRACTICE', practice:{count:1..5,format:'MCQ'|'SHORT_ANSWER'}` → dedicated `generate_learning_practice` → parse question/options/answer/hint/explanation → server lưu answer key trong Turn JSON. [Practice projection](../../../../services/learning-service/src/learning-companion/companion-practice.ts) chỉ trả prompt/options trước; `POST …/practice/:turnId/reveal` mở HINT/EXPLANATION đơn điệu, owner/revision/request-hash protected, không inference. [Practice card](../../../../apps/web-client/src/components/roadmap/personal/operator/companion-practice-card.tsx) hiển thị phần này; đây cũng không phải official assessment/grading.

Current service chỉ admit/generate PRACTICE khi SCRIPTED; Gemini Live `features.practice=false`, source policy `generalEnabled=false/contextualEnabled=false`. Adapter có code cho Live nhưng approval riêng chưa có. **Bỏ tab không chuyển PRACTICE sang CHAT bằng cách mở gate:** giữ backend/reveal và historical cards, bỏ affordance sinh bộ bài mới. Ôn tập hội thoại là refinement text GENERAL cần PO duyệt trong package này; không quảng bá “Live Practice”. Nếu PO chưa duyệt nhánh ôn tập text, vẫn làm cleanup và các nhánh text đang có; không mở D5 để giải quyết.

### C.3. Nhóm U — UI cleanup, có thể triển khai đầu tiên

**Dependency:** chỉ authorization implementation refinement; không chờ Image/grounding/D5. **Files:** panel hiện có; kiểm regression tại [Companion E2E](../../../../tests/e2e/roadmap/learning-companion.spec.ts). Dùng [components.json](../../../../apps/web-client/components.json), [globals.css](../../../../apps/web-client/src/app/globals.css), AppShell/Button/Dialog hiện hữu; không đổi palette/font/layout/navigation hoặc thêm UI package.

- [ ] Bỏ Ngữ cảnh và Trò chuyện mới ở header; giữ sidebar New chat/history và nút mở sidebar trên mobile. Giữ title ngắn, bỏ copy quảng bá trắc nghiệm/live capability đang OFF.
- [ ] Bỏ tab Hỏi đáp/Luyện tập, count/format controls và nút Chuẩn bị Roadmap riêng; composer luôn gửi CHAT hoặc explicit feedback vào task hiện tại. Không xóa renderer/history/backend Practice chỉ vì bỏ tab.
- [ ] Giữ Gửi, chọn nguồn, bỏ/đổi lựa chọn, copy, stop/read-status/recovery khi cần, native proposal feedback/cancel/exact confirm và delete có xác nhận. Image attachment không xuất hiện khi OFF. Không xóa consent hoặc recovery controls dưới tên “cleanup”.
- [ ] Đổi thuật ngữ learner-facing: GENERAL → “Kiến thức chung của AI”; LOCAL_ONLY → “Chỉ dùng trong NexEdu; chưa gửi nội dung cho AI”; PREPARED/UNKNOWN → thông báo và thao tác khôi phục dễ hiểu. ID/hash/revision giữ ở contract, không thành nhãn mặc định; vẫn hiển thị thiếu nguồn, quota và uncertainty đúng nghĩa.
- [ ] Verify bằng browser hiện hữu khi runtime được phép chạy: desktop 1440px, mobile 390px, keyboard/IME/Enter vs Shift+Enter, focus/Escape của selector/dialog, 200% zoom, long Vietnamese/error text. Một composer và một Gửi; không mất draft khi lỗi/từ chối consent; không overflow. Không thêm test leaf cho đổi copy/control hiển nhiên.

**Acceptance U:** bố cục/identity giữ nguyên; các control PO yêu cầu bỏ không còn ở header/composer; New chat/history vẫn truy cập được trên mobile; không fake-ready Image/Practice; consent/recovery/native exact confirm vẫn dùng được. Bỏ nút riêng không được làm mất cách yêu cầu roadmap qua chat — nhánh W phải được kiểm trước bàn giao package.

### C.4. Nhóm W — Unified conversation và native handoff

**Dependency:** U cho UI cuối; GENERAL/current Operator capability đã có. **Files:** panel (`send`, `detectRoadmapIntent`, `resolveGoalFromConversation`, `openRoadmapDialog`), provider prompt; service `processTurn`/eligible-history/retrieval; existing provider/service/BFF/E2E suites. Không thay native owner-write API hay task state machine.

- [ ] Extend test trước: ôn SQL 3 lượt vẫn là CHAT; tìm catalog không POST `/actions/roadmap`; “đừng tạo”, câu hỏi “tạo roadmap là gì?” và “chọn” chưa rõ không tạo task; public goal rõ mới mở review; “OK” không gọi `/confirm`. RED phải do behavior thiếu, không do fixture hỏng.
- [ ] Sửa prompt GENERAL để hỏi từng câu khi được yêu cầu ôn, đợi learner, đưa gợi ý/giải thích bằng text, không chấm điểm hoặc tạo official evidence. Yêu cầu mơ hồ hỏi một câu ngắn; đổi chủ đề dừng nhịp ôn. Không thêm mode/session/router LLM hoặc trạng thái Practice mới.
- [ ] Thu hẹp intent heuristic sẵn có: câu tìm/xem/chọn nguồn ưu tiên discovery; chỉ yêu cầu rõ tạo/chuẩn bị My Roadmap mới mở public-goal review. Không dùng một regex như authorization. Backend owner/capability/consent/hash vẫn quyết định admission. Trong review dialog hiện có, goal thiếu thì để trống và hỏi “Bạn muốn học chủ đề nào?”; giữ nguyên draft tới khi learner tiếp tục/hủy, không tự điền “phát triển phần mềm”. Những mơ hồ kiến thức khác đi CHAT để AI hỏi lại.
- [ ] Bỏ fallback goal từ arbitrary old query, assistant text hoặc related resource DTO giả kind. Chỉ dùng goal learner vừa nói rõ, hoặc một lựa chọn public cụ thể learner chủ động chấp nhận trong review. Không tự lấy private title/order/progress, selected LOCAL_ONLY source hay image-derived text. Sau tainted conversation yêu cầu nhập public goal mới như boundary hiện có.
- [ ] Tái dùng dialog review/Operator consent hiện tại, không bắt learner nhập lại goal đã rõ. Sau consent mới handoff; proposal/feedback vẫn nằm trong cùng chat/task. Feedback không khởi tạo task mới. Gửi “đồng ý” trong chat không thay native exact confirmation.
- [ ] Reuse PREPARED/BOUND recovery, same requestId/body/revision và owner proof/readback. Giữ `requestId, expectedTaskRevision, operationId, proposalRevision, recipeHash, effectiveHash` cho confirm. Cancel/reload/mất ACK/UNKNOWN không mint replacement task, redispatch hoặc refund. Delete chat không xóa roadmap/receipts.
- [ ] GREEN focused tests + bounded GENERAL live technical scenario khi được authorize: giải thích → ôn từng câu → follow-up sau reload; sau đó public goal → preview → feedback → exact confirm → owner readback, replay cùng command chỉ một effect. Không chạy Live image/structured Practice để nghiệm thu W.

**Acceptance W:** Learner không chọn mode; câu ôn là chat thường, không score/evidence; discovery không tạo task; action rõ mở đúng existing review/consent, không write trước confirm; hủy/từ chối giữ input; quota/UNKNOWN truthful. Recent context chỉ trong bounded window (16 messages/12k input tokens), không hứa nhớ toàn bộ lịch sử. Prompt unit test chứng minh protocol, chỉ actual bounded Live run mới chứng minh chất lượng hỏi đáp tương tác.

### C.5. Nhóm S — Chọn Roadmap hoặc Skill để hỏi

**Dependency:** U; không phụ thuộc public grounded serving. **Files:** context picker/panel, `packages/types/src/learning-companion.ts` và contract test, resolver/context tests; search helper và [search tests](../../../../packages/types/test/career-catalog-search.test.ts); route parser [operator page](../../../../apps/web-client/src/app/(learning)/my-roadmaps/operator/page.tsx) + existing page test khi thêm ref.

- [ ] Thay entry bằng đúng **“Chọn Roadmap hoặc Skill để hỏi”** ở composer. Reuse picker surface, một ô tìm, danh sách kết quả có dấu tick; chỉ **một** lựa chọn hiện hành (single-select, không multi-checkbox). Hàng title + public/private scope + Đổi/Bỏ nằm ngay phía trên composer; không đồng thời duy trì hai bộ selection state giữa picker và panel.
- [ ] Public section tìm canonical ROLE_BASED/SKILL_BASED trong public published snapshot; `PREVIEW` nếu hiển thị phải mang nhãn “Bản xem trước”, không nâng thành SUPPORTED. Private “My Roadmap của tôi” là nhóm riêng, chỉ load khi mở nhóm; giữ owner pagination, không biến nó thành catalog public. Lesson/Item deep links hiện có vẫn resolve/preview trong compatibility flow, không quảng bá Item/lesson trong search mặc định.
- [ ] Reuse `searchCareerCatalog(dataset,input,limit,options)`: thêm optional `roadmapKinds?: Array<'ROLE_BASED'|'SKILL_BASED'>`, default vẫn chỉ SKILL_BASED; caller picker truyền cả hai và `includeItems:false`. Cập nhật label theo kind, không đổi behavior callers Career/Operator hiện có. Query quá ngắn/không match có trạng thái rõ; không lấy Item để bù.
- [ ] Giữ `SKILL_ROADMAP` cho Skill; thêm ref strict `{kind:'PUBLIC_ROADMAP',id:catalogId}` cho ROLE_BASED, tránh dùng UUID MY_ROADMAP hoặc giả Skill. Resolver owner-read public snapshot, validate kind/status, trả metadata/hash LOCAL_ONLY. Đưa ref mới qua shared unions/snapshot/schema, request parsing, picker labels/route deep link và các exhaustive consumers; không migration hoặc public grant mới.
- [ ] Tick một kết quả là yêu cầu resolve/preview, **không inference/consent**. Show phạm vi và “Chỉ dùng trong NexEdu; chưa gửi nội dung cho AI”; chỉ áp dụng lựa chọn khi resolve hợp lệ, đồng ý dùng trong preview. Đổi/hủy không làm mất lựa chọn trước; actor switch/delayed response/stale snapshot phải invalidate đúng request. Revalidate ở send/worker; không silently chọn bản mới khi hash/revision đổi.
- [ ] Giữ local owner trả progress/next step cho My Roadmap. Với public metadata, giải thích giới hạn thay vì lặp metadata rồi nói đã giải thích nội dung: “NexEdu mới kiểm tra thông tin nguồn này; AI chưa được đọc nội dung. Bạn có thể mở nguồn, hoặc bỏ chọn và nhập một câu hỏi kiến thức chung mới.” Không tự strip refs rồi gửi nguyên câu/private-derived history sang GENERAL.
- [ ] Kiểm `isTaintedCompanionTurn`, history projection và action-goal filters: local context/image/context snapshots không lọt vào Gemini hoặc Operator qua follow-up, bỏ chọn, reload hay review goal. Không xóa privacy guards để làm trải nghiệm “mượt”. New chat/account switch/delete clear selection/actor hints theo lifecycle hiện có.

**Acceptance S:** tìm/tick/preview/use → chip một lựa chọn → đổi/bỏ hoạt động cả mobile/keyboard; ref ROLE và Skill đúng published owner; My Roadmap foreign trả unavailable không lộ title. LOCAL_ONLY có **0 Gemini dispatch**, không hiển thị claim AI đã đọc nguồn; unknown/stale/revoked không auto send. User được chọn nhiều hơn một ref trong history cũ vẫn đọc được; UI một ref không thu hẹp backend 1–3 và làm hỏng compatibility.

**Điều kiện để AI thật sự trả lời dựa trên nguồn — nhánh G, chưa mở:** PO phải thay quyết định GENERAL_ONLY cho đúng public purpose/field/use-basis/consent (D4a); Course bảo đảm quyền provider-use của các excerpt. Sau đó mới implement existing `buildCompanionContextProjection` thành bounded passages + ref/hash/locator/source lineage, worker đưa actual eligible excerpts vào provider thay vì xóa, validate refs/claim và revalidate khi dispatch/return/history. Không coi metadata title hoặc related cards là đọc đầy đủ Roadmap/Skill. Nội dung không đủ phải nói thiếu, không suy từ kiến thức chung rồi gắn citation. My Roadmap/private/premium lesson vẫn LOCAL_ONLY theo D4b/c riêng; enrollment/public URL/consent chung không cấp export rights. Grounded Live cần source/privacy/injection/stale/abstention evaluation theo Blueprint 3 và Master R8; không hạ floor bằng checklist refinement. **G không là dependency của U/W/S/R.**

### C.6. Nhóm R — “Học thêm trên NexEdu” đúng nguồn và chủ đề

**Dependency:** catalog/source reuse có sẵn; search-kind option tại S có thể thực hiện trước phần UI S. **Files:** shared Companion schemas/test; grounding retrieval/projector/tests; service/tests; panel/E2E. Dùng [Course public action](../../../../apps/web-client/src/app/actions/roadmap.ts) và Course client hiện có, không browser gọi private owner DB.

- [ ] Mở rộng contract **additive**: `CompanionRelatedLearningCard = {kind:'ROADMAP'|'SKILL',roadmapId,slug,title,href,reason}` với strict schema, catalog ID/slug và safe bounded strings; optional `relatedLearning` tối đa 3, unique roadmapId/href trên KnowledgeBundle và Answer. Không fake `resourceId/itemId` để nhét Roadmap vào resource DTO. Giữ `relatedResources` cũ để parse historical JSON; panel chỉ dùng `relatedLearning ?? []` cho section mới, không quảng bá legacy external/Item resources dưới nhãn này. Không backfill/migration hoặc sửa câu trả lời lịch sử.
- [ ] Trong retrieval/projector hiện có, dùng public dataset + search/ranking để sinh Roadmap/Skill candidates. Discovery lấy query learner và eligible topic; câu hỏi chi tiết có thể reuse matched Item như **tín hiệu nội bộ** để tìm parent Skill/Roadmap liên quan, không hiển thị Item hoặc mọi parent roadmap chứa nó. Chỉ giữ candidate có title/slug/alias/scope match đúng chủ đề; incidental body match hoặc chỉ parent membership không đủ. Reuse normalize/alias/intent rules, không model chọn URL.
- [ ] Mặc định related cards chỉ lấy `SUPPORTED` trong **published public snapshot**; DRAFT/RETIRED/private không có. `PREVIEW` có thể xuất hiện ở picker có nhãn nhưng không được tự đề xuất trong section học thêm. Không nhầm status trong dataset draft với đã publish. URL do server dựng `/roadmaps/${encodeURIComponent(slug)}`, current public owner phải resolve cùng ID/kind; link source ngoài, Creator course và Item nhỏ không đi vào section này.
- [ ] Dùng current query để quyết định chủ đề; follow-up mơ hồ lấy **latest eligible GENERAL topic chain** cùng hội thoại, bounded trong history window. Mở rộng logic hiện chỉ dựa lượt trước + SQL sang generic follow-up bằng eligible user turns và alias/ranking đã có; ví dụ SQL → UNION ALL → “cho thêm ví dụ” vẫn SQL, nhưng “giờ chuyển sang React” thay topic. Không nối toàn transcript/assistant prose hoặc private/action/practice/image/lineage. Nếu antecedent không xác định thì hỏi lại hoặc bỏ cards, không đoán.
- [ ] Discovery chạy catalog lookup trong existing service turn path, trả server-projected links; không thêm provider tool/router để search và không cần Gemini bịa metadata. Thêm predicate server `isCatalogDiscoveryQuery(text:string):boolean` cạnh các query helpers hiện có, chỉ nhận yêu cầu tìm/xem Roadmap/Skill rõ; giải thích khái niệm và câu mơ hồ vẫn đi CHAT. Sau owner/current-consent/context checks, lookup hoàn tất `NOT_SENT`, không provider reservation/inference. Kết quả lưu marker server `answerPurpose:'CATALOG_LOOKUP'` trong Turn JSON và chiếu field optional cùng tên trên TurnView; không nhận marker từ client, không mode/API/table mới. Giữ origin SCRIPTED nhưng UI ghi “Kết quả tra cứu NexEdu”, không ghi “nội dung minh họa soạn sẵn”; local context nhận diện bằng existing contextSummary. Hỏi kiến thức vẫn dùng GENERAL như cũ và nhận related cards tách biệt.
- [ ] Provider history bỏ toàn bộ assistant catalog-result text/metadata bằng marker trên, như đã bỏ local context/image; chỉ public user query không tainted được dùng làm tín hiệu topic cho retrieval. Không gửi selected source title/URL/body hoặc câu dẫn đường có title nguồn sang Gemini qua follow-up. Test reload/GET giữ marker và link projection, legacy rows không có marker vẫn parse; không suy rằng mọi SCRIPTED answer là catalog lookup.
- [ ] Trước response và GET/history, projector kiểm lại public availability/slug/kind/status; changed/retired link phải bỏ. Catalog owner lỗi → SOURCE_UNAVAILABLE và không cards chưa verify; không match → 0 cards, ẩn section. Có 1 hoặc 2 kết quả tốt thì giữ đúng số đó; không đặt mục tiêu đủ 3. Supporting citations vẫn rỗng trong GENERAL.
- [ ] TDD mở rộng grounding/service/shared tests: SQL follow-up không JDK/Microservices; Java không JavaScript; React sau SQL không giữ SQL; chuỗi follow-up mơ hồ; greeting/no-match; ROLE/SKILL/current slug; draft/retired/private/owner failure; legacy result không crash; tainted history không dùng. Reuse fixtures nhỏ, không chỉnh frozen holdout/corpus để đạt điểm. Browser mở từng link qua public route và kiểm trang đúng title/ID, không chỉ HTTP200 của generic shell.

**Acceptance R:** 0–3 public published SUPPORTED Roadmap/Skill cards đúng câu hỏi/eligible follow-up, 100% displayed links resolve đúng entity tại bounded run; không Item/external/legacy filler hoặc stale cards. Lookup lỗi khác không match. Related links vẫn là học tiếp, **không** citation/grounded-generation evidence. Relevance rộng hơn SQL phải được kiểm, không kế thừa bounded SQL PASS thành toàn catalog PASS.

### C.7. Nhóm I — Một ảnh + câu hỏi: khả thi nhưng SAFE-OFF

**Đề xuất tối thiểu nếu PO mở lại:** một JPEG/PNG/static WebP + text hỏi code/error/sơ đồ công nghệ không nhạy cảm; preview/remove trước gửi, image-purpose consent riêng. Reuse attachment allocate/upload/complete/content/delete của Plan 4, Media private bytes, Gemini `inlineData` trong count/generate. Không OCR pipeline, image generation, media service mới, URL fetch, Files API, nhiều ảnh, PDF/video hoặc camera/live stream. “Image Live” ở đây nghĩa inference ảnh thật, không phải Google Live API.

Google có [image understanding bằng inline bytes](https://ai.google.dev/gemini-api/docs/image-understanding) và [multimodal token counting](https://ai.google.dev/gemini-api/docs/tokens) (đối chiếu 28/10/2026); đây là tính khả thi API, **không chứng minh** model/project/profile hiện cấu hình đã chạy được ảnh. Giữ adapter REST/tool protocol hiện có; docs minh họa model/SDK khác không authorize migration hay fallback.

| Gate trước khi mở I | Thiếu gì / bước nhỏ nhất sau PO authorization |
|---|---|
| Purpose/data-use/audience | Freeze đúng loại ảnh, account/audience/region và approved model/project/tier. [Gemini terms](https://ai.google.dev/gemini-api/terms) hiện nêu unpaid input/output có thể dùng cải thiện sản phẩm và human review, không gửi dữ liệu nhạy cảm/cá nhân/bí mật; yêu cầu tuổi/region áp dụng riêng. Consent không tự thay quyền nội dung hoặc biến Free thành no-training. Giữ bounded development public/synthetic screenshots; không tự mở cho mọi verified Learner chỉ vì text eligibility đã mở. |
| Consent/retention | Image terms/profile/disclosure riêng trước allocation/send; từ chối giữ text draft và không upload/inference. Bytes TTL 24h, metadata/tombstone 30d theo foundation; image-derived text/answer/summaries cũng phải unavailable/purge khi attachment hết hạn/revoked/delete, không sống tiếp theo text 7d để bypass. Không hứa xóa bản đã gửi tại provider. |
| DB/storage | Kiểm target/migration trạng thái thật của Media [image migration](../../../../services/media-service/prisma/migrations/202610260001_companion_private_attachments/migration.sql); §B ghi shared image column còn thiếu. Chỉ apply vào đúng approved development target sau authorization, không reset. Verify configured Cloudinary/private content/revoke/purge retry thực; có URL ENV không đủ. Giữ isolated PG/local-storage historical PASS, không lập stack mới để thay configured-target evidence. |
| Quota/protocol | Reuse one-image ≤5MiB, ≤20MP, cạnh ≤8192px; 2 pending/20 non-purged per actor/200 profile, atomic admission và real decode/sanitize. Count và generate cùng sanitized bytes/hash/MIME/model/context; cap image protocol 8MiB khác browser JSON16KiB. Tính cả image input/thinking/output vào shared Redis/accounting; không thêm pool hoặc daily allowance, không retry/rotate/refund UNKNOWN. Chưa có actual image usage evidence. |
| Security/lifecycle | Giữ owner+conversation+request binding, active verified learner/current consent ở admission/dispatch, Media internal-secret/trusted-service checks, bytes integrity và no public delivery URL. Không đồng thời image + contextRefs/PRACTICE/feedback; image-derived history/goal không export lại. Follow-up muốn xem lại ảnh phải chọn ảnh còn hạn và consent lại theo current profile, không ngầm nhớ ảnh. |
| Actual acceptance | Bounded real Gemini run với known screenshot/expected visual facts, same-image count/generate/usage và answer nhìn đúng dữ kiện; unreadable/cropped image phải hỏi lại hoặc nêu thiếu. Kiểm injection trong ảnh không gọi native action; foreign/expiry/revoke/delete/OFF, failure/purge retry và UNKNOWN/reload không resubmit. Mock/SCRIPTED/decoder test không là Live PASS. |

**Disposition I:** DEFERRED / SAFE-OFF đến khi PO duyệt đầy đủ gate riêng; source policy `imagePolicy.enabled=false`, không picker/allocation/provider calls mới. Không sửa policy/ENV/DB/storage ở lượt planning. Nếu model/project không hỗ trợ image protocol/không đạt chất lượng trong limits đã duyệt, giữ OFF và báo đúng gap; không tự chuyển paid/model/provider để cố PASS. I không chặn refinement text.

### C.8. Phân loại, thứ tự và quyết định PO

| Nhóm | Phân loại / thứ tự | Dependency và điểm PO duyệt |
|---|---|---|
| U | **UI làm ngay sau approval**, bước 1 | Existing shell/components; không chờ capability mới. Bàn giao kèm W để giữ entry roadmap qua chat. |
| W | **Workflow/prompt cần implement**, bước 2 | Reuse GENERAL/history + native handoff. PO duyệt ôn tập text không score, giữ goal review/consent và exact confirmation. |
| S | **UI + contract/resolver nhỏ**, bước 3 | Search-kind extension chung làm trước; một selection; local source disclosure là bắt buộc khi grounding OFF. |
| R | **Retrieval/projection/history logic cần implement**, bước 4 | Reuse Course catalog/search và freshness; additive cards, chỉ published SUPPORTED canonical Roadmap/Skill, không Item. Có thể làm trước UI S sau search extension. |
| G | **Cần PO quyết định riêng**, không trong U/W/S/R | Khuyến nghị tiếp tục LOCAL_ONLY/GENERAL_ONLY đợt này. Nếu muốn Gemini dựa nội dung public đã chọn thì phê duyệt D4a và scope Blueprint 3 cụ thể; private D4b/c không mở kèm. |
| I | **Cần PO quyết định riêng; giữ DEFERRED**, sau text nếu được yêu cầu | Purpose/data-use/age-region/model-project/free quota/current consent/approved DB-storage + actual acceptance ở C.7. Không duyệt hoặc chưa đủ gate → giữ OFF, tiếp tục text. |
| Existing capabilities | **Chỉ reuse, không viết lại** | Conversation/turn/history/delete, GENERAL adapter, catalog clients/search, local owner reads, shared quota/accounting/leases, Native preview/feedback/confirm/recovery, Media foundation. |
| Ngoài refinement | **DEFERRED** | Live Structured Practice/D5, scoring/mastery/evidence, private/premium export, memory/personalization, vector/advanced retrieval, generic edit/undo/archive qua chat, Agent 2/MCP, Plan 5, production/real-money operations/full R8–R9 closure. Không biến thành blocker U/W/S/R. |

**Đề xuất duyệt ở lượt sau:** authorize U → W → S → R và bounded development technical checks; chấp nhận selector LOCAL_ONLY có disclosure, ôn tập CHAT GENERAL, catalog canonical SUPPORTED cho related cards. Giữ G/I/Structured Practice và các phần deferred OFF. Nếu PO muốn mở G hoặc I, chỉ bổ sung quyết định tương ứng vào mục này, không tạo plan/song song hay suy approval từ việc duyệt cleanup. Đây là đề xuất, **chưa có PO acceptance hoặc implementation authorization**.

### C.9. Verification, review và bàn giao implementation

**Global constraints:** eligibility Learner ACTIVE/email verified theo §A.4; Gateway identity/current-account checks, ApiResponse envelope, owner isolation, strict input, same-origin/no-store BFF, current terms/profile, quota/shared slots/accounting, lease/hash/CAS/idempotency/UNKNOWN fences giữ nguyên. Current text bounds: 4000 chars, 12k input tokens/16 history messages, 3000 output tokens/12k answer chars, retrieval 3s và turn/provider 90s; không quay về timeout15s hoặc allowance12/ngày từ lịch sử. Retention text 7d/metadata30d và UNKNOWN accounting exception không đổi. Không thêm migration cho U/W/S/R; privacy/source-serving changes không được ngầm qua UI.

**Review Focus — gắn vào các bước test tương ứng:**

1. W: mơ hồ/negation/discovery/“OK” không tạo task hoặc confirm ngoài ý muốn; canceled review giữ draft.
2. S/W/R: bỏ context, đổi actor hoặc follow-up không rửa local/image/history thành public Gemini prompt hay Operator goal.
3. R: chuỗi follow-up và đổi chủ đề không sinh card lệch; retired/slug đổi/owner outage không giữ link cũ.
4. U/S: selection state, IME và focus/dialog trên mobile không mất input hoặc chặn gửi; không giả Image/Practice ready.
5. W: lost ACK/reload/stale preview/UNKNOWN giữ cùng request/task/effect và đòi exact confirm; không tăng quota hoặc auto-retry.

**Các lệnh dự kiến ở lượt implementation, chưa chạy trong planning** (PowerShell, từ repo root; unit tests trước, runtime sau):

```powershell
pnpm.cmd exec vitest run packages/types/test/learning-companion.test.ts packages/types/test/career-catalog-search.test.ts
pnpm.cmd --filter @lms/learning-service exec vitest run test/learning-companion/companion-provider.test.ts test/learning-companion/companion-context.test.ts test/learning-companion/companion-grounding.test.ts test/learning-companion/companion.service.test.ts
pnpm.cmd --filter web-client exec vitest run --config vitest.config.ts src/lib/server/learning-companion-bff.test.ts src/components/roadmap/personal/operator/companion-turn-privacy.test.ts src/components/roadmap/personal/operator/learning-operator-state.test.ts
pnpm.cmd --filter @lms/learning-service build
pnpm.cmd --filter web-client exec tsc --noEmit
```

Chỉ chạy nhóm khớp delta trước, bổ sung page/search/route tests khi sửa các caller tương ứng; không mặc định whole-repo suite hoặc sửa unrelated failures để xanh. Khi W thay handoff/recovery branch, reuse opt-in `companion.database.test.ts` và Operator database suite qua existing development DB wrapper (`RUN_DATABASE_TESTS=true`), không dùng unit mock làm owner-effect evidence. Shared schema mở rộng phải kiểm exports và old JSON parse; BFF giữ strict request/response guards, không rewrite proxy chỉ để hiển thị card.

Browser acceptance dùng Playwright MCP normal development Web/Kong/owner APIs và reusable identities; không ad-hoc runner/test stack. Mở rộng maintained `tests/e2e/roadmap/learning-companion.spec.ts` cho các journey quan trọng nêu trên; suite có các switch opt-in riêng, nên ghi rõ UI transport simulation vs `E2E_COMPANION_LIVE=true`, không gọi SKIP hoặc fixture là Live PASS. Lệnh suite sau khi preflight đúng scope/account: `pnpm.cmd exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/roadmap/learning-companion.spec.ts`; dùng switch của scenario đã chọn, không bật toàn bộ Live để kiểm cleanup. Giữ draft/consent/copy/format/history/links, accessibility và native action negatives; tình huống lỗi có thể inject transport nhưng happy-path text/native phải có real owner/provider evidence nếu claim Live.

**Exit từng nhóm:** có RED→GREEN cho behavior mới, browser/API evidence đúng origin, review delta theo `nexedu-review-baseline`, không P0/P1 security/owner/native regression. G/I chỉ có readiness assessment thì vẫn ghi DEFERRED; không gộp thành implemented. F-FORMAT P2 hiện có được giữ và quan sát, không tự mở formatting rewrite; nếu prompt mới gây regression thì xử lý đúng phạm vi trước bàn giao. Cleanup chỉ fixture/artifact mới do run tạo qua owner APIs, giữ receipts/journal/historical evidence; không commit/deploy.

**Handoff sau triển khai:** cập nhật kết quả ngay tại checklist này (ngày/source state/lệnh/actual outcome/open risks), không thêm recap/report/plan mới. Technical development PASS không thay PO Product UAT; human usefulness/effectiveness/WTP vẫn **HUMAN VALIDATION PENDING**, không yêu cầu người thật để làm technical scope. Lượt hiện tại chỉ rà soát và ghi kế hoạch; không code/runtime/provider/DB change và không claim nhóm U/W/S/R đã PASS.

### C.10. Implementation checkpoint — 28/10/2026

**Authorization mới:** PO yêu cầu triển khai trực tiếp U → W → S → R và actual development Web/Kong/Learning/Gemini/database acceptance bằng Learner cũ/mới. Các câu PLAN ONLY/chờ duyệt ở C.1–C.9 là trạng thái lúc lập kế hoạch; authorization này thay giới hạn đó cho đúng U/W/S/R. Không thay G/I/source-use/Structured Practice policy, không commit/deploy/reset database.

**Disposition:** U/W/S/R đã implement; các journey development được chạy dưới đây PASS đúng phạm vi. Các checklist C.3–C.9 là yêu cầu tham chiếu; bảng kết quả này phân biệt implementation, evidence đã chạy và phần Manual UAT còn mở. Không đóng Blueprint 1–4, Master R8/R9, production hoặc human validation từ checkpoint này.

#### C.10.1. Kết quả implementation

| Nhóm | Đã triển khai | Evidence / giới hạn |
|---|---|---|
| U | Giữ shell/sidebar/chat palette; bỏ header context/New chat, composer tabs/count/format và Prepare riêng; bỏ sidebar starter đi legacy form. Giữ sidebar New chat/history, stop/status/delete, native recovery/confirm. Dialog roadmap có accessible name/description. | Actual desktop cũ/mới PASS; synthetic matrix có IME, consent/error/reload/recovery và mobile360 không overflow. Chưa full WCAG/200% zoom/keyboard-focus matrix. Deep links native task vẫn giữ để recovery, không xóa legacy owner APIs. |
| W | Composer CHAT; prompt ôn từng câu/đợi trả lời, không structured Practice/score/evidence. Explicit create intent; discovery/negation/definition không tự mở action. Không suy goal từ arbitrary history/card/private title; sau tainted history phải nhập public goal mới. | Ba lượt thật mỗi journey: giải thích → yêu cầu ôn SQL → learner reply đều COMPLETED/GEMINI. Task dùng consent riêng/preview/exact confirm; replay command kiểm cùng plan. Hỏi một câu và yêu cầu learner trả lời được quan sát trong fixture SQL; đây không phải human usefulness/effectiveness PASS. |
| S | Một selection do panel sở hữu; search Role/Skill, tick → owner preview → explicit use, chip Đổi/Bỏ; PREVIEW có nhãn; nhóm My Roadmap riêng lazy-load/pagination. PUBLIC_ROADMAP ref strict; legacy Item/lesson refs vẫn parse. | Actual SQL Skill preview/chọn/local turn và public Role resolver PASS. LOCAL_ONLY không dispatch Gemini. Reviewer phát hiện close/reopen catalog race và My Roadmap second-read revision race; cả hai đã sửa, revision race có regression. Không claim Gemini đọc nội dung. |
| R | Optional relatedLearning strict DTO, only current published SUPPORTED canonical Roadmap/Skill; safe canonical href, dedup/max3/no filler; history marker không export assistant catalog metadata. Owner outage khác no-match; generic eligible follow-up chain, current topic thắng. | Catalog lookup thực là CATALOG_LOOKUP/SCRIPTED/NOT_SENT. Owner freshness/outage/retired/wrong slug/kind/topic/legacy contracts có focused tests. Catalog hiện có61 PREVIEW/0 SUPPORTED nên related section rỗng hợp lệ; chưa có positive Live displayed-card destination matrix. Không tự nâng corpus status để tạo PASS. |

Reuse Companion Turn/Conversation, Native Operator, Course catalog/search, shared quota/accounting và API/BFF hiện có. Không dependency/service/database/schema migration mới; không sửa `ai-policy.ts` hoặc bật G/I/Structured Practice. Eligibility mọi ACTIVE/email-verified Learner và giới hạn allowlist SCRIPTED là **baseline PO amendment có sẵn**, không phải mở policy trong refinement. Các dirty Auth/operator/recovery changes trước task được giữ, không review/ghi nhận thành code mới của U/W/S/R.

#### C.10.2. Fresh verification

| Check đã chạy | Kết quả |
|---|---|
| Shared Companion + Career search contracts | 2 files / **17 PASS**; types build PASS |
| Learning provider/context/grounding/service focused | 4 files / **114 PASS**, exit0; Learning build PASS sau final backend fixes |
| Learning durable database regression qua development target wrapper, RUN_DATABASE_TESTS=true | **15 PASS** /95.25s; real DB fixture tests admission/replay/owner/revision/delete/cancel/UNKNOWN, không provider evidence |
| Web BFF/privacy/native-state/intent focused | 4 files / **24 PASS**, exit0 |
| Web tsc --noEmit | **PASS**, exit0 sau regenerate route types; một lần lỗi ở generated `.next/dev/types/routes.d.ts` bị trailing corruption. `next typegen` sinh bản root hợp lệ, thay đúng generated dev route file; không đổi tsconfig/source hoặc loại test để bỏ lỗi. |
| Browser old Learner | **1 PASS /1.8min** — `approved bounded Companion refinement journey...`, E2E_COMPANION_REFINEMENT=true, reusable `nexedu-canonical-student-free` |
| Browser new Learner | **1 PASS /1.5min** — cùng journey, fixture verified/ACTIVE `agent1-refinement-20261028`; thêm refresh/re-consent, exact same-body confirm replay202 và GET cùng plan |
| Synthetic UI recovery matrix trên Web thật | **1 PASS /18.2s**; transport simulation, không Gemini/owner-effect evidence. PREPARED reload/re-consent/exact original request, legacy bind-only recovery, no confirm, delete, IME và viewport360 |
| Independent review | Contract/resolver/backend/Web reviewed. Đã xử lý out-of-scope positive relevance, owner-source failure, explanation-vs-search guard, picker race, exact My Roadmap revision, accessible dialog và standalone starter link. Không còn confirmed P0/P1 source finding trong delta. Positive Live card identity vẫn là limitation bên dưới. |

Browser chạy bằng maintained `tests/e2e/roadmap/learning-companion.spec.ts` trên Web → BFF → Kong → Learning → actual Gemini → owner database. Test flags không đổi serving policy. MCP cũng đã quan sát guest viewport390, document width390, một composer, zero image inputs; không gọi đó là authenticated mobile acceptance.

#### C.10.3. Browser/API/database evidence

| Scenario | IDs / observation |
|---|---|
| Old Learner full journey | Conversation `aa06aeb9-b99d-4eb5-9ba1-7d51fd5debc4`; GENERAL turns `4885d002-eaad-4ed2-a770-cb873c85f727`, `8c83bfaa-eb3f-403f-b12d-09e5d4f591c8`, `5400ec2c-8b56-4732-a1f9-14b189d80345` đều SENT/GEMINI. Catalog `de98ee11-c449-4a47-9bd9-f33ac332938b`, local source `285e8aa8-6737-48a6-ba6d-daf9e2dd769d` đều NOT_SENT, không provider journal. |
| Old native action | Task `154b5f30-b9d6-48f9-8368-925b7f19e572` → WAITING_CONFIRMATION → exact confirm202 → COMPLETED; owner API200 plan `d97d8fe2-540e-4705-b83b-b197135f2cf5`. DB có đúng một COMMITTED operation với proof. |
| New Learner final journey | Conversation `59af99f8-e2a0-4e03-b503-e96513c723e9`; GENERAL turns `649d0e1a-1f0c-442c-b083-34bbff291d77`, `4cfe3e76-3d13-472e-993a-9647d9ed2e79`, `ac25a58c-b707-4769-a7d2-424354fa57ad` đều SENT/GEMINI. Catalog `f80cbe60-e6cb-460a-8f5b-88cb11598974`, local `a057abbe-f5ec-4cf3-b317-a30df5338d7a` đều NOT_SENT, journal không providerMode. |
| New native/replay | Task `d06a7fd6-ff58-4491-bb59-720d15077b91` → preview → exact confirm202 → COMPLETED; same-body replay202/COMPLETED; GET task và owner readback cùng plan `1ce4b84f-8cc6-4e92-ae25-199e9309dafc`. DB đúng một COMMITTED operation/proof/plan cho task. |
| Owner isolation | New fixture conversation `d2df15cb-a729-4c0b-a263-533bcf352921`: owner GET200, old Learner GET404, sau đó DELETE200. Guest Web/Kong caps401. Negative inactive/foreign/native confirmation behavior còn được bảo vệ bằng focused/DB regression; không claim rerun mọi auth permutation. |
| Public Role + policy | New fixture role context `roadmap.ai-ml-engineer` resolve200/LOCAL_ONLY; turns `3c5eba06-00c3-41eb-8c4b-e9957de6a410` lookup và `52323fac-2bd8-474f-abab-a4a19378a890` context: DB COMPLETED/NOT_SENT, payload đã purge, không Gemini journal. |

Read-only Learning DB đối soát các IDs trên sau cleanup xác nhận full journey payload đã purge, SENT/GEMINI journals được giữ, local/catalog/action-handoff không có provider dispatch; không dùng mỗi origin label UI để suy điều đó. Owner readback là API thật; không claim `operation.readback` JSON luôn populated (field này null ở operation được đọc, trong khi proof và owner API readback đã xác minh).

#### C.10.4. Failed attempts, recovery và runtime disposition

- Các lượt đầu bị ngắt trước turn admission khi source hot reload; lượt frozen tiếp theo tái hiện Auth success toast che Gửi và hover làm pause toast. Test dùng thao tác thật đóng thông báo, không force click; chưa thay global Auth toast layout. Selector consent cũ và disclosure trùng hai node đã được sửa theo UI hiện tại. Những failed attempts không là Gemini failure/PASS.
- Hai probe tiếng Việt qua PowerShell stdin bị hỏng encoding, không match discovery và đã gọi Gemini thật: turns `368b9494-c738-4da2-aa85-ccd35f30f4fb`, `c03ab53a-b248-45e5-aade-d841da34d7ca`. Đối soát DB giữ SENT/GEMINI/accounting, chat đã xóa. Sau dùng ASCII payload, lookup đúng NOT_SENT; kết luận “runtime stale” ban đầu **không được giữ làm root cause** của sai lệch này.
- Normal dev bootstrap không chạy migration/reset. Notification watcher từng làm Turbo dừng stack; rerun với continue giữ phạm vi development. Sau đó Nest watcher recompile/restart lặp tạo 503 trong polling, dù task `64f4ccef-9fd9-4f7d-946b-e44c98ffec05` vẫn WAITING_CONFIRMATION. Dừng đúng repo Nest watchers, chạy cùng owner services bằng existing `dist/main.js`/service-local ENV; Web/Kong/Docker/database không đổi kiến trúc. Bounded GET polling chịu transient5xx, không retry inference/confirmation. Task đó được cancel202/CANCELLED, DB operation REVOKED/plan=null/proof=false.
- Một new-learner run đã tạo plan `3bddfd52-9336-4b43-aee9-84835b532017` nhưng test đọc outcome ở confirm ACK sai contract. Sửa assertion: ACK status rồi GET task/readback. Giữ đúng một COMMITTED proof của task `ce310a60-bf3f-4556-b67e-a23d33d563f4`; archive fixture plan. Không thay API để pass test. Final new run PASS nêu trên.
- Các lỗi lúc chạy checker/cleanup tạm đã được sửa và chạy lại; không giữ file script/checker mới. Không nới quota, deadline, source-use, paid/provider model hoặc UNKNOWN accounting. Không production/SLA/uptime claim từ runtime này.

**Cleanup:** ba roadmap tạo trong acceptance đều ARCHIVED/revision2 qua owner API, gồm old plan, earlier new plan và final new plan. Chỉ fixture chats bị DELETE/purge; task receipts/proofs/journals/accounting và historical evidence giữ nguyên. Auth fixture mới và refresh tokens đã xóa; reusable Learner cũ không đổi. Một active fixture chat còn lại từ lượt 503 (`781d5313-b712-4851-9cb8-ae2f2235ef9a`) đã DELETE200 sau audit. Temporary test output/MCP artifacts của lượt này đã dọn; ignored logs của runtime đang chạy giữ để phục vụ UAT.

**Final read-only cleanup/proof check:** fixture Auth accounts0, active fixture chats0; final native task đúng1 COMMITTED operation/proof, plan ARCHIVED/revision2; final conversation6 turns đều purge payload, gồm3 SENT/GEMINI và3 NOT_SENT. Final Web `tsc --noEmit` và `git diff --check` exit0. Không còn run kiểm thử/provider nào đang chờ; runtime owner builds/Web tiếp tục chạy cho PO.

#### C.10.5. PO Manual UAT và phần chưa mở

Entry vẫn `http://localhost:3000/my-roadmaps/operator`; dùng reusable Learner hiện có, password trong ignored development ENV. Account “Learner mới” ở evidence đã cleanup, không dùng lại như tài khoản PO. Runtime owner processes đang chạy bản build hiện tại; sửa backend tiếp cần build/restart đúng owner thay vì suy watcher vẫn hoạt động.

- [ ] Thử cách hỏi/ôn tập tự nhiên của PO, đọc câu hỏi và phản hồi từng lượt; không điểm/mastery hoặc official assessment. Kiểm usefulness và F-FORMAT: literal escapes vẫn được quan sát trong một câu ôn SQL, giữ P2 đã biết, không claim đã giải quyết formatting toàn bộ.
- [ ] Tìm/chọn/đổi/bỏ Roadmap/Skill, đọc nhãn PREVIEW và LOCAL_ONLY; câu source-specific không được hiểu là Gemini đã đọc nguồn. Kiểm thêm My Roadmap riêng tư, lesson/Item deep-link compatibility, keyboard/focus/200% zoom/full accessibility bằng Manual UAT nếu muốn chốt product matrix rộng hơn.
- [ ] Từ public goal mới → review consent → preview → góp ý cùng task → exact confirm → mở My Roadmap; thử cancel và recovery. Technical evidence không thay PO chấp nhận chất lượng đề xuất hoặc human workload. Quan sát transient Auth toast ở vị trí Gửi và đóng thông báo khi cần; global toast redesign chưa thuộc refinement.
- [ ] Quyết định riêng nếu muốn “Học thêm” bao gồm PREVIEW có nhãn. Mặc định đã implement chỉ SUPPORTED; current catalog0 SUPPORTED nên không có thẻ Live để mở kiểm từng destination. Positive supported-card ID/kind/slug/freshness được kiểm bằng fixtures; chưa claim every-card Live destination PASS. Không publish/nâng status dữ liệu trong task để lấp gap.

G public grounding, private/premium export, I Image Live, Live Structured Practice/D5, memory/personalization/vector/advanced retrieval và Plan5 vẫn DEFERRED/SAFE-OFF theo gate riêng C.7–C.8. Shared Media image columns/Cloudinary acceptance chưa mở; missing image schema warnings không được sửa bằng migration. Không commit/deploy/reset database. **PO PRODUCT UAT / HUMAN USEFULNESS VALIDATION PENDING**, technical development scope đã nêu không authorize production hoặc phase closure.

#### C.10.6. UI/UX Final Review & Refinement Checkpoint — 28/10/2026

**Mục tiêu hoàn thành:** Rà soát và hoàn thiện giao diện NexEdu Agent 1 sau triển khai U → W → S → R, giữ nguyên nhận diện Light-Blue Glass, không redesign layout, không thay đổi policy/database.

1. **Các chỉnh sửa UI/UX đã thực hiện:**
   - **Markdown & Code block:** Thêm hàm chuẩn hóa `normalizeProseChunk` xử lý literal `\n` và `\r\n` (vấn đề F-FORMAT P2) trong các đoạn văn xuôi thông thường mà không unescape hay làm biến dạng nội dung bên trong code blocks (` ``` `) và inline code (`` `code` ``). Bổ sung render an toàn cho markdown links `[text](url)` và blockquotes (`> text`).
   - **Picker & Context Drawer:** Xử lý đóng panel ngữ cảnh trên mobile (`setContextPanelOpen(false)`) ngay khi người học chọn "Dùng lựa chọn này", giải quyết triệt để lỗi drawer che khuất composer và nút gửi trên viewport hẹp (360px). Bổ sung resolver `findPublicRoadmap` hỗ trợ cả `PUBLIC_ROADMAP`, `SKILL_ROADMAP` và `ITEM` qua `placements` trong catalog để hiển thị link điều hướng chính xác. Truyền catalog từ Server Component `page.tsx` vào `CompanionContextPicker` loại bỏ server-action race condition khi xem trước nguồn.
   - **Cards "Học thêm trên NexEdu":** Tinh chỉnh UI card với badge nhận diện rõ `Roadmap` vs `Skill`, icon điều hướng `ArrowRight` với micro-interaction hover, container rỗng cho catalog lookup gọn gàng và dễ nhìn.
   - **Conversation & Responsive layout:** Thêm nút "+ Trò chuyện mới" truy cập nhanh trên header khi sidebar thu gọn/mobile. Tối ưu nút xóa hội thoại trong sidebar để người dùng cảm ứng mobile có thể tương tác dễ dàng (`opacity-70`). Điều chỉnh empty state greeting trên mobile (`py-4 sm:py-16`, heading `text-xl sm:text-3xl`) loại bỏ tình trạng icon bị đẩy lên sát mép trên. Bổ sung tokens dark mode (`dark:text-amber-300`, `dark:hover:text-green-200`) đảm bảo độ tương phản chuẩn WCAG.

2. **Kết quả kiểm chứng thực tế:**
   - Web vitest suite: **29/29 PASS** (5 files: `learning-companion-bff.test.ts`, `companion-turn-privacy.test.ts`, `learning-operator-state.test.ts`, `companion-markdown.test.tsx`, `learning-companion-intent.test.ts`).
   - Learning service focused suite: **114/114 PASS** (4 files: provider, context, grounding, service).
   - Playwright synthetic UI recovery matrix: **1 PASS** (13.9s) kiểm chứng đầy đủ: consent dialog, IME enter, draft recovery sau 429 quota, timeout unknown outcome, reload không gửi lại turn, escaped code, roadmap action prepared / reload recovery / exact request binding, mobile 360px không horizontal scroll, và owner delete.
   - Browser verification qua Playwright MCP trên Desktop (1280x800) và Mobile (360x780): Chụp ảnh thực tế, kiểm tra layout, dialog "Chuẩn bị My Roadmap", context picker search SQL, selected context chip, conversation history và code blocks.
   - Typecheck: `pnpm --filter web-client exec tsc --noEmit` exit 0, không có hydration warning hay console error.

3. **Vấn đề còn tồn tại & lưu ý cho PO Manual UAT:**
   - Catalog hiện có 61 PREVIEW / 0 SUPPORTED nên mục "Học thêm trên NexEdu" hiển thị empty state thông báo hợp lệ khi tra cứu, không có card LIVE SUPPORTED thực tế do dữ liệu catalog chưa có canonical published SUPPORTED.
   - Thông báo Auth toast đăng nhập ("Đăng nhập thành công") nằm cố định góc dưới bên phải (`z-[110]`), có thể che nút Gửi trong vài giây đầu sau đăng nhập; người dùng có thể bấm nút "Đóng thông báo" trên toast nếu cần gửi ngay.
   - Trạng thái các dịch vụ phát triển (Web 3000, Kong 8000, Auth 3001, Course 3002, Learning 3006) đang hoạt động phục vụ PO Manual UAT. Không có DB migration/reset hoặc deploy mới.
