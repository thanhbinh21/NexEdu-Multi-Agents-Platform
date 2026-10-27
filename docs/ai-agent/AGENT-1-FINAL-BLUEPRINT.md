# NexEdu Agent 1 — Final Blueprint

**Ngày hợp nhất: 26/10/2026. Phạm vi: development Text/Core và PO Manual UAT.**

Agent 1 hiện có hai luồng dùng chung nền kỹ thuật: **Learning Companion** để hỏi đáp công nghệ và **Learning Operator** để chuẩn bị, xác nhận tạo My Roadmap. Bốn Blueprint được yêu cầu tương ứng bốn `IMPLEMENTATION-PLAN-COMPANION-1…4` dưới đây. Không tạo một Agent thứ hai hoặc triển khai mọi capability từng được đề xuất.

Tài liệu này là **bản tổng hợp hiện hành của Agent 1** trong phạm vi task này. [Master Product Plan](../roadmap/MASTER-PRODUCT-PLAN.md) vẫn là authority sản phẩm/phase; source và cấu hình đang chạy quyết định behavior. Blueprint 1–4, báo cáo, ledger và plan Agent 1 cũ giữ nguyên để truy vết, kể cả checkpoint thất bại. Những nhãn “NOT STARTED”, “FULLY PASSED”, “runtime running/stopped”, timeout 15s và allowance 12/ngày trong các checkpoint không được dùng thay kết quả đối chiếu hiện tại.

**Kết luận sản phẩm:** giữ GENERAL text chat, follow-up, related links, history/delete, local context và native roadmap actions. Giữ image foundation đã nghiệm thu nhưng **Gemini Image Live SAFE-OFF/DEFERRED**. Live Practice, source-grounded serving, preference memory và retrieval nâng cao không phải việc bắt buộc để hoàn thiện Text/Core. **Text/Core technical acceptance: PARTIAL vì PREPARED recovery còn lỗi; các journey khác có thể tiếp tục PO UAT. PO Manual UAT chưa nghiệm thu; R8/R9 và toàn bộ original Blueprint 1–4 chưa được đóng.** Gap recovery ở B.6 không được che bằng happy-path PASS.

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
| Related learning resources | **CORE / COMPLETED bounded; relevance cần OPTIMIZE** | Public published/reviewed Course catalog, server kiểm nguồn/link/freshness; tối đa 3 cards; lookup lỗi thì bỏ card chưa xác minh và báo đúng trạng thái. Follow-up vẫn có thể nhận card lệch chủ đề (B.6) |
| New/open/history/reload/delete | **CORE / COMPLETED bounded** | Owner-only server history, keyset pagination; delete payload không xóa roadmap/task/progress/receipts |
| Public goal → preview → feedback → exact confirm → My Roadmap | **CORE / COMPLETED happy path; recovery PARTIAL** | Reuse native Operator; 1–3 whole eligible public Skills, không tạo canonical nội dung mới; gap PREPARED reload tại B.6 cần đóng trước full core acceptance |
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
5. **Lỗi và recovery:** BUSY/quota/off/source-unavailable hiển thị trung thực, giữ draft khi phù hợp. UNKNOWN chỉ đọc trạng thái/proof theo native policy, không tự resend/refund/rotate. Cancel không hứa thu hồi dữ liệu đã gửi provider hoặc undo owner effect đã commit. PREPARED reload có gap riêng tại B.6; không bấm tạo task thay thế để né uncertainty.
6. **Xóa/rút consent:** xóa hội thoại → owner tombstone/purge payload; browser bỏ transcript/context/actor hints. Native task đã admit và roadmap đã commit vẫn có lifecycle riêng. Trước khi xóa chat có task, giữ URL task detail để xem/dừng qua native controls; hiện không có API/UI liệt kê mọi Operator task thất lạc URL.

### A.4. Quyền hành động và giới hạn

- Current Companion dành cho active Student, development actor allowlist; login không tự cấp feature/provider permission. Creator/Admin không được suy quyền dùng learner Companion từ role cao hơn.
- Model chỉ trả lời hoặc search/read/prepare trên tools được whitelist. Chỉ deterministic owner lane sau exact operation/revision/hash confirmation mới tạo My Roadmap.
- Giữ source freshness, CAS, request/hash idempotency, owner proof/receipt/readback, pending/UNKNOWN fences. Published catalog PREVIEW không được nâng thành SUPPORTED từ lời model hoặc số test.
- Không AI grading/mastery, certificate, payment, entitlement, enrollment, publish decision; không auto-ingest notes/private URLs/source/code, arbitrary fetch/SQL, web crawling, MCP/Agent 2 hoặc background rewriting.
- Current text approval chỉ public, non-sensitive development questions. Không suy consent là quyền export private/premium content, source-use hay image-purpose approval.

### A.5. PO Manual UAT và tiêu chí chốt

**Entry:** <http://localhost:3000/my-roadmaps/operator>. Tài khoản development Student `learner@nexedu.test`; mật khẩu lấy từ ignored root `.env` bằng cơ chế development hiện có, không ghi vào tài liệu. Không reset/reseed account/database để bắt đầu UAT.

PO có thể thử: câu hỏi ngắn → follow-up sau refresh; mở/xóa hội thoại UAT của mình; preview LOCAL_ONLY; public-goal preview → sửa/cancel hoặc exact confirm → xem roadmap; mobile/composer/copy/status. Mỗi confirm hợp lệ có thể tạo roadmap thật. Không bật image/practice/memory để hoàn thành checklist này.

**Điều kiện hoàn thiện Text/Core:** các journey core có evidence đúng origin, gap recovery core B.6 được đóng hoặc PO explicitly chấp nhận giới hạn có phạm vi, runtime/config usable và PO xác nhận Manual UAT. Không cần mở ảnh/private export/memory, không cần Plan 5. Technical scenario/Agent review không thay PO acceptance hoặc nghiên cứu hiệu quả học; usefulness/effectiveness/WTP vẫn **HUMAN VALIDATION PENDING**.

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
| [Shared Companion contract](../../packages/types/src/learning-companion.ts), [Operator contract](../../packages/types/src/learning-operator.ts) | Strict Zod DTOs, statuses, bounds, no arbitrary actor/grant fields |
| [Web panel](../../apps/web-client/src/components/roadmap/personal/operator/learning-companion-panel.tsx), [native controls](../../apps/web-client/src/components/roadmap/personal/operator/learning-operator-panel.tsx), [Companion BFF](../../apps/web-client/src/lib/server/learning-companion-bff.ts) | One chat composer, history/context/action UI, same-origin/body/actor/no-store guards; task deep links giữ nguyên |
| [Kong](../../kong.yml), Auth | JWT/identity forwarding, active-account checks; browser không gọi owner service bằng identity tự khai |
| [Companion service](../../services/learning-service/src/learning-companion/companion.service.ts), [module](../../services/learning-service/src/learning-companion/companion.module.ts), [controller](../../services/learning-service/src/learning-companion/companion.controller.ts) | Conversation/turn lifecycle, admission/shared slots, owner/hash/revision, queue/lease/journal, retention, history và handoff binding |
| [Grounding](../../services/learning-service/src/learning-companion/companion-grounding.ts), [context](../../services/learning-service/src/learning-companion/companion-context.ts), [lesson access](../../services/learning-service/src/learning/lesson-context-access.ts) | Dynamic owner reads, lexical/alias/intent ranking, safe related cards; LOCAL_ONLY context/exact enrollment pin, no cross-service DB read |
| [Provider](../../services/learning-service/src/learning-companion/companion-provider.ts), [Gemini transport](../../services/learning-service/src/learning-operator/gemini-operator-provider.ts), [AI policy](../../services/learning-service/src/ai/ai-policy.ts) | Typed `answer_learning`, token/body/usage validation, task-specific static route; source passages/metadata stripped from GENERAL Gemini input |
| [Task service](../../services/learning-service/src/learning-operator/operator-task.service.ts), [write boundary](../../services/learning-service/src/learning-operator/operator-write-boundary.ts), [roadmap owner](../../services/learning-service/src/roadmap/personal-roadmap.service.ts) | Same native task for handoff, read/preview/feedback, exact confirm, atomic native effect+receipt/proof and readback |
| [Learning schema](../../services/learning-service/prisma/schema.prisma) | `LearningCompanionConversation/Turn`; `LearningOperatorTask/Operation/UsageAttempt/DailyUsage`; native `PersonalRoadmap/Command`. CHAT/ACTION_HANDOFF/PRACTICE payloads use bounded existing JSON, no independent practice/memory/agent store |
| [Redis quota](../../services/learning-service/src/learning-operator/gemini-quota-store.ts), [budget](../../services/learning-service/src/learning-operator/operator-budget.service.ts) | Redis atomic RPM/TPM/RPD reservations; PG durable usage/uncertainty. Redis quota không phải actual-usage ledger hoặc long-term learner memory |
| [Media attachment owner](../../services/media-service/src/media/companion-attachment.service.ts), [decoder](../../services/media-service/src/upload/companion-image-file.ts) | Private binding/bytes/decode/sanitize/revoke/expiry/purge. Current OFF; isolated storage acceptance không authorize shared schema changes |

Không tạo service, database, queue/orchestration framework hoặc provider mới. Kafka là hạ tầng hiện hữu, không cần event pipeline mới để chat/native roadmap CRUD. [ADR-007](../decisions/ADR-007-enrollment-pinning-and-learner-evidence.md), [ADR-008](../decisions/ADR-008-assessment-lifecycle-and-grading-engine.md), [ADR-010](../decisions/ADR-010-lesson-ai-context-boundary.md), [ADR-014](../decisions/ADR-014-retrieval-purpose-and-fixed-policy.md), [ADR-015](../decisions/ADR-015-unified-claim-level-knowledge-state.md), [ADR-018](../decisions/ADR-018-phase-23-safe-draft-assistance-foundation.md) giữ pinning/provenance/deterministic evidence/explicit apply boundaries; Creator metadata approval không mở Companion private serving.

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

Nguồn: [Blueprint 1](IMPLEMENTATION-PLAN-COMPANION-1-CHATBOT-KNOWLEDGE.md), current continuation 25/10; [remediation §8](COMPANION-PLAN-1-3-FINAL-REVIEW-REPORT.md#8-báo-cáo-khắc-phục-kỹ-thuật-remediation-report--2026-10-26), [Plan4 closure §13](IMPLEMENTATION-PLAN-COMPANION-4-MULTIMODAL-PERSONALIZATION.md#13-final-closure--remaining-work).

| Mặt đối chiếu | Kết luận |
|---|---|
| Functional | GENERAL explanations/code/comparison/follow-up + related learning links; giúp hiểu câu hỏi và tìm nơi học tiếp |
| Business logic | Active allowlisted Student/current consent; read-only answer, no code execution; GENERAL ≠ grounded; no-source khác unavailable |
| Technical | Learning Conversation/Turn + shared Gemini transport/Redis/accounting; Course owner lexical retrieval; existing BFF/chat UI |
| Completed | C1-01/02 và bounded C1-03/05 technical acceptance đã báo cáo; real Gemini individual/four-case journeys. Historical 9 admitted =7 completed+2 UNKNOWN được giữ, không thay bằng success rate mới. Fresh session ở B.5 bổ sung 2/2 actual text turns |
| Remaining | Overall C1-04/06 availability/full qualification vẫn partial; long history/long answers/quota không có SLA. Fresh literal-escape formatting và follow-up related-card relevance tại B.6 |
| Blockers | Không thiếu key/Redis/DB cho current text slice trong preflight này; grounded-live là PO DEFERRED, không blocker Text/Core |
| Optimization | Giữ static route/current lexical baseline; xử lý output formatting có case thật; không dựng failover/vector hoặc tăng quota để làm đẹp PASS |

#### Blueprint 2 — Conversation & Agent Integration

Nguồn: [Blueprint 2](IMPLEMENTATION-PLAN-COMPANION-2-CONVERSATION-AGENT.md), [Report 2](IMPLEMENTATION-REPORT-COMPANION-2.md), [Plan3 §10.7–10.8](IMPLEMENTATION-PLAN-COMPANION-3-CONTEXT-PRACTICE.md#107-po-approved-primary-operator-profile-và-action-continuation).

| Mặt đối chiếu | Kết luận |
|---|---|
| Functional | History/open/new/delete/reload; từ câu hỏi sang native roadmap preview/revision/confirm/readback |
| Business logic | Owner-only pagination; chat consent không thay Operator consent; “chuẩn bị” không tạo roadmap; cancel/delete không tự undo owner effect |
| Technical | ACTION_HANDOFF JSON trong existing Turn, reference existing Operator task; native `/messages`/exact confirm/write boundary, không task engine thứ hai |
| Completed | Reported bounded DB/race/history/native MCP happy paths; Plan4 CL-03 ghi exact-confirm replay cùng plan/one roadmap. Không gọi đó là fault-injected lost-ACK UI PASS |
| Remaining | PREPARED recovery sau reload có defect hiện tại B.6; exhaustive lost-ACK/two-tab/full qualification chưa chứng minh. Không blanket giữ checkbox C2-01…04 PASS làm verdict toàn capability |
| Blockers | Recovery fix cần coordinated Learning reload để áp dụng; current task/history/detail/ordinary confirm vẫn dùng được. Task discovery khi mất URL không có owner-list; giữ native detail URL |
| Optimization | Sửa đúng recovery receipt/consent bằng existing dialog/owner API; không lưu raw goals browser hoặc nới hash/grant. Report cũ `/message`, 4k-token history và scripted fallback không là current contract |

#### Blueprint 3 — Contextual Learning & Practice

Nguồn: [Blueprint 3 §10.8–10.10](IMPLEMENTATION-PLAN-COMPANION-3-CONTEXT-PRACTICE.md#108-final-disposition--po-manual-uat--2026-10-25), remediation source/units ngày26/10.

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

Nguồn: [Blueprint 4 §12.6.2](IMPLEMENTATION-PLAN-COMPANION-4-MULTIMODAL-PERSONALIZATION.md#1262-acceptance-continuation--isolated-runtime-2026-10-26) và §13.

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

### B.6. Remaining, blockers và hướng tối ưu có căn cứ

| ID / mức | Vấn đề và ảnh hưởng | Việc nhỏ nhất / điều kiện đóng |
|---|---|---|
| **F-RECOVERY / CORE P1 — SOURCE finding** | PREPARED card sau reload set consent state rồi gọi handler trong cùng closure; handler vẫn thấy false. Ngoài ra replay hash chứa original `expectedRevision`, còn UI dựng current revision, server projection không cung cấp original revision. Masked projected goal có thể khác original hashed request. R05 projection/unit PASS không chứng minh whole replay flow. Source/callers đã đối chiếu độc lập; không cố tạo crash/PREPARED thật trên actor UAT để reproduce, chưa có fresh fault-injected runtime result | Reuse existing consent dialog, giữ exact owned requestId; server cung cấp/reconstruct một recovery command hợp lệ từ durable original receipt/binding, giữ owner/current consent/TTL/hash và masked-goal semantics; không guess `currentRevision-1`, không tắt hash check, không raw browser storage. RED→GREEN request-replay tests + synthetic UI và bounded start-before-bind/reload/lostACK check; zero replacement task/provider dispatch. **Chưa sửa/activate trong phiên này vì sửa Learning source đang watch sẽ reload runtime PO; cần cửa sổ bảo trì được đồng ý.** |
| **F-FORMAT / OPTIMIZE P2** | Actual first text Live turn dùng literal `\\n`, code-language label cũng bị ảnh hưởng; content có nhưng readability/copy SQL chưa đạt tốt | Kiểm đúng provider structured-output/formatting boundary, ưu tiên instruction/typed blocks phù hợp và regression với literal `\\n` trong code; không global replace escapes hoặc thay Markdown stack. Không chặn học/chat/native ownership; chưa sửa trong task consolidation |
| **F-RELATED / OPTIMIZE P2** | Follow-up UNION ALL trả lời đúng chủ đề SQL nhưng cards là Redis/Microservices/JDK, không hữu ích cho câu hỏi đó. Links có thật không chứng minh relevance; preliminary Recall@5 8/8 cũ không phủ case này | Freeze case thực tế này; sửa nhỏ topic continuity/ranking từ public GENERAL history hợp lệ hoặc bỏ cards không đủ match; dùng existing lexical/owner path, không gọi model phụ/vector/framework. Kiểm lại source-unavailable/no-match và private-history isolation; chưa sửa vì cần Learning reload |
| **F-AVAILABILITY / OPTIMIZE bounded** | Historical503/timeout/UNKNOWN; fresh two turns20–28s. Không có availability/SLA/representative correctness evidence; multi-project failover không được current route thực hiện | Giữ 90s development/status/cancel/UNKNOWN controls; chỉ điều tra case cụ thể nếu PO gặp, đo bounded đúng runtime. Không tuning loop, model rotation hoặc tăng quota/timeouts thêm. Full R8≤15s qualification giữ DEFERRED |
| **F-DOC / resolved bằng consolidation** | README/Roadmap/plan/report cũ lệch NOT STARTED/PASS/count/path/default model/timeout/runtime | Dùng Final Blueprint hiện hành và current source; giữ lịch sử. Không viết lại Blueprint1–4/ledger hoặc tạo thêm plan/report |
| **F-OPS / hạn chế vận hành** | Detached dev stack/watchers không phải service manager/SLA; process/máy/Docker dừng có thể làm UAT mất kết nối; auth refresh có TTL | Đã start và giữ chạy; health/log/readiness khi PO báo lỗi, không tự cleanup/dừng/restart trong UAT. Không xây supervisor/stack mới để claim uptime |

**PO decisions:** không cần quyết định mới để tiếp tục Text/Core UAT. Khi muốn đóng F-RECOVERY, chọn (a) **RECOMMENDED:** một maintenance window ngắn để sửa/test/activate đồng bộ đúng owner rồi trả runtime; hoặc (b) giữ UAT happy paths và ghi recovery PARTIAL, chưa tuyên bố toàn core complete. Không dùng task mới thay request uncertain. Grounded/Live Practice/Image/memory/retrieval chỉ hỏi lại khi PO muốn mở chính capability đó, không xin approval hàng loạt.

**F-RECOVERY source anchors:** panel `operatorConsent` init/guard/recovery click ở dòng516/921–927/1672–1689; service `turnView` projection420–427, full-request fingerprint và prior lookup766–775, persisted masked goal/creation revision804–829; `operator-task.service.ts` masking27–33. Existing `companion-context.test.ts` R05 case487–526 chỉ kiểm projection. Không có fresh regression suite PASS/RED được claim cho finding này; temporary reviewer probes đã gỡ. **Activation của fix hiện BLOCKED bởi ràng buộc không gián đoạn runtime UAT**, không bởi thiếu credential/người thật hoặc Image Live.

**Review cuối:** hai audit độc lập Blueprint1–2 và3–4; main đối chiếu source/runtime. Review draft đã sửa anchor Plan4, làm rõ Core PARTIAL và thay placeholder bằng observed results. Không production-source fix trong phiên, không rerun toàn bộ test suite; local document links/anchors38/38 và whitespace/section checks PASS. Không claim unit/build mới từ historical test counts.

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

### B.8. Work scope còn lại để chốt Agent 1

1. **Bắt buộc cho core recovery:** đóng F-RECOVERY trong cửa sổ không ảnh hưởng PO; chỉ sửa receipt/projection/consent/caller và regression liên quan, không tái xây native engine. Nếu PO chấp nhận giới hạn tạm thì ghi rõ core recovery PARTIAL.
2. **Ưu tiên nhỏ theo UAT:** F-FORMAT/F-RELATED có reproduction thật; sửa đúng boundary khi được thực hiện an toàn. Availability chỉ xử lý actual failing case, không full provider benchmark hoặc mở failover.
3. **PO Manual UAT:** PO tự xác nhận kết quả các journey A.5; Agent không tự ký PASS. Giữ runtime và dữ liệu PO sử dụng; chỉ dọn đúng fixtures/artifacts của phiên kiểm chứng.
4. **Dừng tại đây:** không Plan5, provider/service/framework/vector/memory mới, image Live, migrations/reset, commit/push/deploy. Không viết lại acceptance đã PASS để tăng số xanh. Một Final Blueprint này đủ làm contract phạm vi và danh sách phần còn lại.
