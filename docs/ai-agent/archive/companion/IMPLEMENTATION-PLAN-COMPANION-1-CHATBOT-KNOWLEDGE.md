> **HISTORICAL / SUPERSEDED - consolidation 2026-11-02.** All CURRENT/authority/active/PASS labels in the preserved body describe dated checkpoints only, not current architecture, backlog or authorization. Read the [current entry](../../README.md) for the two Agent authorities. Preserve PO decisions, findings and evidence; G1 remains PARTIAL. No A0-A7 or G2-G6 implementation is authorized.

# Companion Plan 1 — Chatbot Foundation & NexEdu Knowledge Implementation Plan

> **For agentic workers:** development C1-01–C1-06 đã được PO authorize trong phiên 2026-10-24; TDD cho behavioral changes, `systematic-debugging` khi có lỗi, review theo `nexedu-review-baseline`, `verification-before-completion` trước claim. Không tự commit/deploy hoặc suy quyền live inference từ development authorization.

**Status:** PARTIAL — PLAN 1 FUNCTIONAL CORE VERIFIED, RECOVERY + STATIC MULTI-GEMINI ROUTING — 2026-10-25. Functionality, focused regression và bounded browser acceptance có bằng chứng mới bên dưới; full live journey/availability vẫn PARTIAL do gián đoạn runtime. Grounded-live vẫn **DEFERRED BY PO CHOICE**. Các số liệu 2026-10-24 bên dưới là checkpoint lịch sử. **Priority:** P0. **Effort:** 14–22 person-days, complexity L; không gồm corpus editorial/provider waiting.
**Goal:** learner hỏi kiến thức công nghệ và nhận answer hữu ích kèm nguồn NexEdu đúng nghĩa trong UI chat gọn.
**Architecture:** read-only Companion trong Learning, deterministic passages trước một typed generation, reuse Gemini/Redis/owner APIs. Durable Conversation/Turn tối thiểu bảo vệ idempotency/refresh/privacy; history browser và handoff mới ở Plan 2.
**Tech Stack:** stack hiện có TypeScript/NestJS/Zod/Prisma/PostgreSQL/Redis, Next/React và NexEdu UI; không dependency/service/database/framework mới.
**Spec:** [Companion Master](AI-LEARNING-COMPANION-ROADMAP.md); product authority [Master Product Plan](../../../roadmap/MASTER-PRODUCT-PLAN.md) §0/§4/R8–R9. Kế thừa ALC-00/01/03 và foundation của ALC-02/04/06.

## 1. Scope, constraints và entry/exit

**Continuation amendment — 2026-10-25 (current authorization):** PO yêu cầu hoàn thiện Plan 1 bằng Gemini thật và tái sử dụng Multi-Gemini; không mở Plan 2–4, commit/deploy/reset DB. Bỏ allowance câu hỏi cố định cho Student vì Free Tier: các biến `NEXEDU_COMPANION_TURNS_PER_ACTOR_DAY` / `NEXEDU_COMPANION_TURNS_PER_PROFILE_DAY` đã nghỉ dùng; capability trả hai giá trị `null`. Các cap 12/20/200 trong checkpoint bên dưới là lịch sử, không còn là admission hiện tại. Giữ một in-flight/actor, hai slots dùng chung Operator, bounded backlog/input/output/history/deadline, request-hash/revision/lease fencing, Redis project/model RPM/TPM/RPD và accounting. UNKNOWN không tự retry/refund/rotate, payload vẫn purge theo policy; không xóa journal lịch sử. GENERAL + server-projected related links vẫn là source-use profile, grounded-live chưa mở.

**Ownership/config handoff cho Agent 2:** Agent 1 không sửa ENV. Tên chuẩn duy nhất là `NEXEDU_GEMINI_PROJECTS_JSON`; loader còn đọc alias lịch sử `NEXEDU_OPERATOR_GEMINI_PROJECTS_JSON` khi tên chuẩn chưa tồn tại, không merge hai registry. Agent 2 đã chuyển registry và key 1 về **`services/learning-service/.env`**, root `.env` không còn chứa Gemini key/registry trong kiểm tra chỉ đọc cuối; key 2/3 chưa có. Entry giữ nguyên `{projectId, apiKeyEnv, enabled, verified, authorized, freeTier, modelLimits}`; projectId/key fingerprint phải khác nhau, secret chỉ nằm trong biến được `apiKeyEnv` tham chiếu. `modelLimits` giữ ba model hiện được adapter hỗ trợ (`gemini-3.5-flash-lite`, `gemini-3.1-flash-lite`, `gemini-3.8-flash`), mỗi model có integer dương `rpm/tpm/rpd` không vượt quota thực đã xác minh trong AI Studio. Không coi `verified=true` do cấu hình là bằng chứng Google đã xác minh project.

| Variable | Ý nghĩa / nơi thêm |
|---|---|
| `NEXEDU_GEMINI_PROJECTS_JSON` | Registry chung được nạp vào Learning runtime. Sao chép cấu trúc entry Project 1 để thêm project hợp lệ 2/3, thay projectId và apiKeyEnv; không ghi secret vào JSON. |
| `GEMINI_API_KEY` | Key 1 hiện có; entry 1 tham chiếu `apiKeyEnv: "GEMINI_API_KEY"`. |
| `GEMINI_API_KEY_2` | Thêm key project 2 tại `services/learning-service/.env`; thêm entry project 2 vào registry cùng file, tham chiếu `apiKeyEnv: "GEMINI_API_KEY_2"`. |
| `GEMINI_API_KEY_3` | Thêm key project 3 cùng file và entry tương ứng với `apiKeyEnv: "GEMINI_API_KEY_3"`. |
| `NEXEDU_COMPANION_GEMINI_PROJECT_ID` | Chọn tĩnh một project đủ điều kiện trong registry; bỏ trống giữ entry hợp lệ đầu tiên để tương thích runtime cũ. Project được chỉ định nhưng không hợp lệ thì fail closed. |
| `NEXEDU_COMPANION_GEMINI_MODEL` | Chọn tĩnh một model đã hỗ trợ; mặc định model đầu registry hiện có. Không cần sửa business logic Companion khi đổi sang model được hỗ trợ khác. |

Companion thu hẹp shared route xuống đúng project/model được chọn, không pool/failover theo quota. 429 đã bị từ chối trước inference được ghi FAILED/NOT_SENT với `PROVIDER_QUOTA_EXCEEDED`; timeout sau dispatch giữ UNKNOWN với `PROVIDER_TIMEOUT_UNKNOWN`, không trả câu giả. Adapter Operator cũ chưa được qualify lại để áp cùng policy ngoài Companion; phần shared AI/ENV/Career thuộc Agent 2. Trước khi ownership được xác nhận trong phiên, Agent 1 đã sửa `operator-policy.ts` (canonical registry alias, chain array) và `gemini-operator-provider.ts` (Companion no-rotation/429 classification) cùng regression; không ghi đè các thay đổi peer tiếp theo.

**Fresh checkpoint — 2026-10-25:**

| WP | Disposition hiện tại |
|---|---|
| C1-01 | **TECHNICAL PASS:** contract không áp fixed daily allowance; shared 9/9 PASS. |
| C1-02 | **TECHNICAL PASS (GENERAL + related links):** retrieval/projector giữ freshness/ownership; không gửi passages hoặc metadata nguồn tới Gemini. Grounded-live vẫn deferred. |
| C1-03 | **TECHNICAL PASS (bounded acceptance):** DB 8/8 PASS, gồm admission lượt 22 sau 21 historical failed fixtures, replay/foreign/revision/cancel/delete/UNKNOWN và queued recovery sau đổi profile/terms/allowlist/off. Reviewer phát hiện queued-stale rồi re-review fix, không còn finding trong phạm vi review. |
| C1-04 | **FUNCTIONAL PASS / AVAILABILITY PARTIAL:** genuine Gemini cho Java, so sánh, SQL, follow-up, no-source và code có individual PASS; latest completed four-case SQL → refresh/follow-up → no-source → Java code journey **1/1 PASS**, origin GEMINI, 0 supporting refs. Java code kết quả dự kiến 6, không claim chạy code. Các full-six attempts bị gián đoạn 502/504/service hot reload hoặc capabilities unavailable; không claim full-six suite PASS. Một Java lượt khác COMPLETED/SOURCE_UNAVAILABLE, giữ đúng câu trả lời thật khi Course chậm. |
| C1-05 | **BOUNDED UI PASS / FULL MANUAL MATRIX PARTIAL:** synthetic transport matrix 1/1 PASS cho consent accept/reject, IME, quota giữ draft, timeout UNKNOWN/refresh không resend, HTML escaping/code, 360px và delete; không provider calls trong matrix. Live journey kiểm refresh/re-consent/links/mobile. MCP guest xác nhận 360px không overflow, một composer, manual learning links. Chưa có human UAT. |
| C1-06 | **PARTIAL:** review/focused/DB/build/browser đã chạy; full availability/qualification chưa đóng. Key 2/3 mới kiểm cấu hình bằng fixture, chưa có key thật để live verify; không coi đó là live multi-project PASS. **HUMAN VALIDATION PENDING**. |

Verification: Learning focused Companion + shared Gemini/policy/quota/budget **152 PASS / 10 opt-in/DB SKIP**; DB riêng **8 PASS**; Web **401 PASS**, Companion route/BFF **7 PASS**, shared types **9 PASS**, Learning build và changed-panel ESLint PASS. Broad Learning run trước đó **1008 PASS / 5 FAIL / 66 SKIP**; sau peer fixes, re-run Career service + shared AI + holdout **41 PASS / 1 FAIL**, remaining `career-intelligence-holdout.test.ts` catalog hash mismatch ngoài Companion. Không sửa holdout/fixtures để đổi điểm. Không claim whole-repo green.

Recovery: retrieval timeout không chặn general inference nếu turn deadline còn; related-link lookup thất bại không thay lời giải thích thật bằng canned text, bỏ card không xác minh và báo SOURCE_UNAVAILABLE. Cleanup chạy khi off, kết thúc QUEUED/NOT_SENT lỗi thời bằng CONSENT_STALE hoặc PROVIDER_DISABLED; dispatched/UNKNOWN/journal giữ nguyên. Không tăng timeout, thêm provider retry, xoay key, tạo stack mới, reset/migrate DB hay commit/deploy. Fixtures của từng run được xóa qua owner API hoặc test cleanup; các lần DELETE bị 502 đã được dọn lại qua Kong, giữ accounting.

**Continuation authorization — 2026-10-24:** PO yêu cầu tiếp tục phần còn thiếu của Plan 1, không làm lại foundation, không mở Plan 2–4. PO đã chọn **RECOMMENDED** cho Gemini live development: một reusable Student development 18+ tại Việt Nam, chỉ câu hỏi/code công khai không nhạy cảm, consent nêu Free data-use/human review; tối đa **12 lượt/ngày kể cả lượt lỗi**, shared quota thấp hơn vẫn thắng, không paid fallback/production/commit/deploy/reset. Đây là live approval giới hạn, không tự authorize source-use hoặc thay retention; hai quyết định đó đang hỏi riêng trong phiên. Technical work độc lập tiếp tục; formal R8/R9 chưa mở.

**PO retention decision — continuation:** đã duyệt **RECOMMENDED**: payload tối đa 7 ngày hoặc xóa sớm; metadata thông thường tối đa 30 ngày; riêng UNKNOWN giữ journal/fence tối thiểu đến khi đối soát, không giữ nội dung chat. Không auto-refund/redispatch UNKNOWN, không cần thêm model/migration chỉ để giữ exception này. Consent phải nói rõ ngoại lệ. Source-use vẫn chờ quyết định riêng; có thể kiểm chứng GENERAL với 0 approved passages khi các gate live khác hoàn tất.

**PO source-use decision — continuation:** chọn **“Chỉ trả lời GENERAL + link học thêm; chưa gửi bất kỳ passage NexEdu nào”**. Live profile sẽ giữ approved source bases rỗng, không item approval manifest, không gửi NexEdu passage/resource body/title/URL tới Gemini. Câu trả lời live phải GENERAL, citation refs/supporting cards rỗng; related cards do server dựng từ public reviewed Course resources và tách riêng. Grounded citation capability chỉ giữ source/tests fail-closed, **không được mở**. Inventory không là quyền provider-use: public Items có 101 `NEXEDU_AUTHORED` và 28 `BOOTSTRAP_PARAPHRASE`; source `useBasis` là 334 chuỗi tự do, một số có no-copy/link-only. Không tạo manifest/framework theo phương án PO đã không chọn. Retention/live approvals ở trên đã có hiệu lực; source-grounded live là **DEFERRED BY PO CHOICE**, không còn là câu hỏi đang chờ.

**Execution boundary (2026-10-24):** PO authorize C1-01–C1-06 development cho Student tech Q&A và public NexEdu knowledge; implementation theo plan hiện có, chia Luna backend/contracts-retrieval/provider, Main tích hợp Web/runtime/review. Không commit/deploy/reset DB, không formal R8/R9. Live inference, provider data-use, exact serving quota và retention chưa được duyệt riêng: Gemini/private-input serving **SAFE-OFF / BLOCKED**; source/unit/scripted development checks không thay approval. Bounds trong §4 là hard ceilings cho implementation, không suy thành quyền serving. Additive migration chỉ vào Learning development target qua guard hiện có.

**Execution sequence:** strict contracts → published retrieval + durable conversation/shared admission → read-only provider mapping → BFF/simple chat integration → bounded tests/runtime/browser → independent review. Không thêm plan/ledger/report. Shared contracts, provider transport, owner database và Web có ownership riêng để tránh source conflict. Giữ Agent 1 WP07 PARTIAL và các manual routes.

**Entry:** PO duyệt D1 scope tutoring, D2 allowed input/source/provider lane/retention và D3 bounds/budget. Có thể hoàn tất source/unit/scripted technical work trong scope được authorize; inference thật là approval riêng. Không mở general tutoring bằng cách nới prompt Operator cũ.

**In:** UC01 giải thích + follow-up, UC02 so sánh/code text, UC03 tìm NexEdu content, UC04 no-source/conflict/unavailable, phần UC09 refresh/cancel/delete/account switch. Tiếng Việt tự nhiên, giữ thuật ngữ/code gốc, đổi ngôn ngữ theo yêu cầu. Chỉ hỏi lại khi thiếu dữ kiện thiết yếu; không đòi form goal/roadmap, không ép tạo plan/mua resource. Không chạy code hoặc claim đã chạy; nêu giả định schema/runtime/version khi ảnh hưởng đáp án.

**Out:** conversation list UI/action handoff (Plan 2), attached private study context/practice (Plan 3), images/memory/advanced retrieval (Plan 4), toàn bộ non-goals trong Master. Existing Agent 1 route/task vẫn dùng được, không rebuild/đóng WP07.

**Exit M1:** source/API/UI và negative/security cases bên dưới được kiểm trong đúng môi trường authorize, bounded turn resume/delete được; không chờ Plan 2–4. M1 là foundation slice, **chưa là MVP đầy đủ**. Full R8 qualification có disposition riêng, không chặn technical development chỉ vì corpus/provider serving chưa mở.

## 2. Source reuse và file ownership

| Reuse source | Việc cần làm, giới hạn |
|---|---|
| [Gemini adapter](../../../../services/learning-service/src/learning-operator/gemini-operator-provider.ts), [provider helpers/prompt](../../../../services/learning-service/src/learning-operator/operator-provider.ts) | Adapter hiện typed Operator-only, reply ≤1.000 chars và scope/proposal-only. Tách tối thiểu transport/route/error/deadline primitives khi thêm consumer; hai typed mappings dùng chung transport, không clone adapter/chain hoặc mở Operator union. |
| [Task service](../../../../services/learning-service/src/learning-operator/operator-task.service.ts), [budget](../../../../services/learning-service/src/learning-operator/operator-budget.service.ts), [Redis quota](../../../../services/learning-service/src/learning-operator/gemini-quota-store.ts) | Reuse masking, admission lock/lease/journal pattern, integer-cost/accounting, quota store. Budget service gắn task/lease: chat không dùng task ID giả, không pool riêng. Operator caller phải được kiểm regression khi tách helper. |
| [Course client](../../../../services/learning-service/src/roadmap/course-roadmap-client.ts), [Course API](../../../../services/course-service/src/roadmap/roadmap.controller.ts), [canonical types](../../../../packages/types/src/roadmap.ts), [search](../../../../packages/types/src/career-catalog-search.ts) | Published data/coreIdeas/examples/provenance/resource mapping. `read_item` Operator chỉ metadata, search có thể che Item bởi Skill và không tìm Role; projector/rank riêng trong Companion, không đổi global Career behavior. |
| [Panel](../../../../apps/web-client/src/components/roadmap/personal/operator/learning-operator-panel.tsx), [state](../../../../apps/web-client/src/components/roadmap/personal/operator/learning-operator-state.ts), [BFF](../../../../apps/web-client/src/lib/server/learning-operator-bff.ts) | Reuse composer/bubbles/poll/guards, giữ legacy task resume. Source/API/token NexEdu hơn upstream component examples; áp dụng UI skills khi code. |
| [AppShell](../../../../apps/web-client/src/components/layout/AppShell.tsx), [tokens](../../../../apps/web-client/src/app/globals.css), [registry](../../../../apps/web-client/components.json) | Light blue-glass, system fonts, existing Button/Dialog/EmptyState; kiểm custom Dialog focus contract, không thay theme/shell hoặc cài UI dependency mới. |

Files dự kiến, chỉ tạo khi WP sở hữu cần:

- Shared: `packages/types/src/learning-companion.ts`, export tại `src/index.ts`; test `packages/types/test/learning-companion.test.ts`.
- Learning: một folder `services/learning-service/src/learning-companion/` với `companion.module.ts`, `companion.controller.ts`, `companion.service.ts`, `companion-grounding.ts`, `companion-provider.ts`; đăng ký tại `src/app.module.ts`. Hai model tại `prisma/schema.prisma`, additive owner migration tương lai. Tests cùng feature `test/learning-companion/companion-grounding.test.ts`, `companion-provider.test.ts`, `companion.database.test.ts`, `companion.controller.test.ts`.
- Shared Gemini transport nếu cần đặt cạnh adapter hiện hữu, không package/framework mới. Giữ compatibility export/callers hiện có và source tests của Operator.
- Web: chỉnh route `src/app/(learning)/my-roadmaps/operator/page.tsx`, panel/state; thêm `src/lib/server/learning-companion-bff.ts` và routes `src/app/api/learning-companion/`. Chỉ tách source view khi panel cần, không composer/shell thứ hai.
- Cross-system: reuse `tests/e2e/learning-operator.spec.ts`; một Companion journey suite chỉ khi session flow không phù hợp suite cũ. Không ad-hoc browser runner/stack/DB.

## 3. Contracts do Plan 1 sở hữu

Mọi contract ở đây **proposed**, implement strict Zod và `ApiResponse<T>` theo Master; IDs/revisions do server xác minh. Backend prefix `/learning/api/learning-companion`, BFF `/api/learning-companion`; browser chỉ BFF, internal Course qua owner API/secret/scope. Auth active Student, foreign resources không enumerate. GET không dispatch/renew TTL.

| API M1 | Input → output/rules |
|---|---|
| `GET /capabilities` | `enabled`, approved `termsVersion/profileVersion`, feature flags/bounds; flags history/actions/context/practice/images/memory ban đầu false; thiếu config/Redis/policy fail closed. Không secrets/fake readiness. |
| `POST /conversations` | `{requestId,consent:{termsVersion,profileVersion,accepted:true}}` → `{conversationId,revision}`; owner/request hash idempotency, chưa inference. |
| `GET /conversations/:id?cursor=…` | `{conversationId,revision,status,turns,nextCursor}`; turns theo sequence tăng, default 20/max 50, opaque cursor bound owner/conversation. Session list collection GET để Plan 2. |
| `POST /conversations/:id/turns` | `{requestId,expectedRevision,text}` → 202 `{conversationId,turnId,revision}`. Unknown fields từ future context/image bị reject tới khi capability additive được implement. |
| `GET /conversations/:id/turns/:turnId` | `CompanionTurnView`: IDs/sequence/status/revision/time, sanitized input/result khi còn payload, reason/truncation khi cần; không provider internals. |
| `POST /conversations/:id/turns/:turnId/cancel` | `{requestId,expectedRevision}`; idempotent cancel/abort khi có thể. Completed không bị đổi thành cancelled; post-dispatch uncertainty giữ UNKNOWN, không claim chưa gửi. |
| `DELETE /conversations/:id` | Owner-only tombstone/purge, repeat trả cùng safe success envelope; không inference/new admission. Payload biến mất khỏi context/UI; giữ minimal accounting bắt buộc, không cascade Operator/progress. |

Data model tối thiểu, không tạo model Memory/Attachment/Action trước plan sở hữu:

| Model/type | Fields/invariants cần implement |
|---|---|
| `LearningCompanionConversation` | UUID id, ownerId, create requestId/hash, positive revision, ACTIVE/DELETED/EXPIRED, terms/profile acceptance, createdAt/updatedAt/payloadExpiresAt/metadataExpiresAt. Unique `(ownerId,requestId)`, owner/time index; payload TTL không được kéo dài bởi GET. |
| `LearningCompanionTurn` | UUID id, conversationId/ownerId, requestId/hash, monotonic sequence, status, sanitized input/result JSON/refs, bounded usage journal, lease/fence/slot và expiry timestamps. Unique `(ownerId,requestId)` và `(conversationId,sequence)`; journal/dispatch state persisted trước generate. Không third usage model nếu bounded journal đủ. |
| `CompanionKnowledgeBundle` | Query, max 6 `passages`, reviewed `relatedResources`, retrieval reason. Passage có server refId/Item ID/locator/text/contentHash/retrievedAt/source lineage/access/provider-use eligibility. Max 3 distinct supporting targets, nhiều locators có thể chung Item card. |
| `CompanionAnswer` | `{blocks:[{text,evidence,citationRefs:[]}],supportingSources:[],relatedResources:[],groundingStatus}`. Evidence GROUNDED yêu cầu refs đã cấp hỗ trợ đoạn đó; GENERAL không có citation giả. Cards do server dựng, model không trả authoritative href/access/title. |
| Status | Turn `QUEUED/RUNNING/COMPLETED/FAILED/CANCELLED/UNKNOWN`; grounding `GROUNDED/GENERAL/INSUFFICIENT_EVIDENCE/SOURCE_UNAVAILABLE`. Missing evidence/unavailable có thể có GENERAL explanation nhưng không grounded PASS. |

Interfaces nội bộ tại các files tương ứng: `retrieveCompanionKnowledge(query: string, signal: AbortSignal): Promise<CompanionKnowledgeBundle>`; `generateCompanionAnswer(input: CompanionGenerationInput, signal: AbortSignal): Promise<CompanionGenerationResult>`; input gồm approved profile, bounded messages/query/passages, result gồm validated typed answer + usage/dispatch metadata. Service giữ owner/admission/journal, provider mapping không được tự reserve/apply owner command.

### Grounding rules

1. Normalize query tiếng Việt/alias/thuật ngữ xác định; rank Items độc lập, Role metadata bổ sung tại Companion. Không LLM planner/reranker, không full catalog trong prompt.
2. Chỉ published canonical passages; reviewed resource/mapping, availability và approved `useBasis`/provider-use policy trước gửi. Free-form license text không do model phán quyền. Public/provenance chưa đủ thì exclude passage, chỉ trả metadata/link được phép.
3. CoreIdeas/examples hỗ trợ chi tiết; title/summary/scope chỉ hỗ trợ claim tương ứng. Ref giữ Item/coreIdea/example locator + hash hiện tại; Roadmap không có version registry. Source lineage không là bằng chứng đã đọc external URL.
4. Typed `answer_learning` read-only, không write function declarations. Recheck refs/hash/availability trước trả; stale thì bỏ grounding liên quan/ghi thay đổi, không regenerate loop. Unknown refs/unsafe URLs không được render; schema-valid chưa đủ semantic support.
5. **Nguồn hỗ trợ câu trả lời** = passage thực đọc/hỗ trợ claim, citation cạnh đoạn + card. **Học thêm trên NexEdu** = mapping/relevance, lý do/ngôn ngữ/level/free/Premium/access, không chứng minh answer; dedupe Item/URL. Premium listing không cho đọc lesson body; external URLs không fetch trong MVP.
6. No match vẫn có thể GENERAL tech answer. Hỏi chính xác nội dung Item/lesson chưa đọc: INSUFFICIENT_EVIDENCE; retrieval lỗi: SOURCE_UNAVAILABLE, không nói ngoài công nghệ. Conflict nêu phạm vi/phiên bản hoặc thiếu evidence, không ghép thành đồng thuận.

## 4. Runtime bounds, retention và budget

Đây là owner duy nhất của defaults chung; tất cả cần D2–D3 duyệt, không tự đổi ENV/caps hiện tại:

| Bound | Draft contract |
|---|---|
| Input/output | Text ≤4.000 chars, JSON request ≤16 KiB theo bytes; answer tổng ≤12.000 chars/≤3.000 output tokens. Không đổi Operator reply cap 1.000 chars. |
| Context | Flatten tối đa 16 recent messages, tổng system/query/evidence/history ≤12.000 input tokens; ưu tiên current query/evidence, thông báo phần history bị bỏ, không giả memory đầy đủ. |
| Sources | ≤6 passages, ≤3 supporting cards, ≤3 related cards. |
| Deadline | End-to-end turn ≤15s; retrieval ≤3s, countTokens/quota/body-read/generation dùng remaining deadline, không 15s mỗi hop. Một successful generation/turn, không repair/tool loop. |
| Admission | Chung 1 in-flight turn/task/actor và 2 execution slots; draft 20 chat turns/actor/ngày, 200/profile/ngày, account quota thấp hơn thắng. In-flight là đang queued/executing, không chờ user; existing giới hạn 1 live Operator task/actor vẫn riêng và không tăng. |
| Retention | Payload tối đa 7d, minimal terminal metadata tối đa 30d, delete sớm. Anchor payload expiry khi tạo conversation, không sliding bằng GET/message; quá hạn bắt đầu session mới, không tránh daily/global caps. Unresolved reservation/proof safeguards theo lifecycle owner, không giữ raw payload để bảo toàn accounting. |

Reuse admission lock/lease pattern và cùng actor/global daily scope keys/transaction locks của Operator; hai bảng task/turn phải cùng tham gia actor/slot occupancy, không hai independent unique-slot pools. Với Operator, QUEUED/RUNNING/APPLY_QUEUED/VERIFYING chiếm in-flight admission; WAITING_INPUT/WAITING_CONFIRMATION đã release execution slot có thể cho read-only Q&A nhưng vẫn chặn tạo Operator task thứ hai. Dùng shared `LearningOperatorDailyUsage`/existing counters hoặc tách helper tối thiểu, không reset/rename lịch sử. Request/token/day admission vẫn bắt buộc khi giá Free bằng 0; Redis project/model quota nguyên authority, UTC financial day khác Pacific RPD window.

Journal ghi attemptId, dispatch phase/state, reservation/usage/settlement, không prompt/key/raw response. ExpectedRevision + request/hash + lease fence chống hai tab/worker. Retry cùng request trả cùng turn; ambiguous post-dispatch giữ UNKNOWN/full reservation, không refund/redispatch sau restart; chỉ proven pre-dispatch failure mới safe hop trong remaining deadline. User cancel/delete không biến dispatch đã xảy ra thành chưa xảy ra. Cleanup chạy cả feature-off, không xóa owner receipts/progress hoặc mất reservation fence.

## 5. UI/UX và security

Route giữ `/my-roadmaps/operator`; `?conversation=…` mới, `?task=…` cũ vẫn resume Operator. Không đoán task/conversation binding khi cả hai có mặt (binding ở Plan 2). Không top-level navigation mới.

- Consent **popup** trước dispatch: purpose/provider/profile, dữ liệu gửi/retention, AI có thể sai, action confirm riêng; “Đồng ý và tiếp tục”/“Để sau”, không precheck. Dismiss không gửi; draft chỉ memory. Terms/profile thay đổi phải re-consent, rút consent chặn lượt mới nhưng không undo owner effect.
- Một transcript/composer: answer trước source/related; Enter gửi, Shift+Enter newline, IME composition không gửi. Pending ACK → tìm nguồn → sinh answer → terminal; typing indicator không fake streaming/phần trăm. Không token streaming MVP; poll backoff/stop terminal, giữ nội dung khi lỗi.
- Main chat bỏ catalog grid/manual title-Skill form/My Roadmap list. Giữ link `/roadmaps`, `/my-roadmaps/new`, `/my-roadmaps`; optional editor chỉ ở proposal details/manual path. New chat/delete current conversation dùng được M1; history list ở M2.
- Light blue-glass, system fonts, variance 3/motion 2/density 3; existing tokens/shell/components. Dialog named/focus trap/restore/Escape, labels/aria-live vừa đủ, poll không nhảy focus, contrast/reduced motion, composer không bị keyboard che mobile.
- BFF same-origin/no-store, strict schemas/byte cap, service owner/active-account/role kiểm mỗi request; model/source/user là untrusted data. Sanitize Markdown/code, không raw HTML/script/unsafe URL schemes. Không code execution/URL fetch/write tools.
- Browser lưu actor-scoped UUID hints, không raw input/answer/image; account switch abort/clear request body/poll. Log IDs/status/latency/tokens, không prompt/code/lesson/provider body. Masking là bổ trợ, không data-policy approval.

## 6. Work packages và review focus

Review focus năm nhóm: fabricated/unsupported citations (C1-02/04), foreign/deleted/private access (C1-03), duplicate/ambiguous dispatch (C1-03/04), consent/identity/IME/XSS (C1-05), unsupported corpus/false qualification (C1-06). Mỗi WP: failing assertions → chạy đỏ đúng lý do → minimal implementation → narrow green/regression → review; không commit tự động.

### C1-01 — Contract/policy/evaluation baseline (ALC-00, 2–3d)

- [x] Đọc Master D1–D3, freeze DTO/model fields/bounds/feature flags và allowed source/input profile; không tạo options ngoài scope. Ghi unresolved provider/corpus gates, không suy approval từ plan.
- [x] Shared tests fail: byte-vs-char input, GROUNDED refs/GENERAL no refs, unknown future fields, invalid UUID/revision, request-hash mismatch; implement schema/export.
- [x] Freeze versioned ≥60 R8 cases: supported Role/Skill, Q&A/code/so sánh, tiếng Việt/follow-up, answerable/unanswerable/no-source/conflict/stale/injection/access/privacy. Rubric độc lập/split trước run, giữ holdout; không sửa Agent 1 holdout để tăng điểm.

**Disposition: TECHNICAL PASS (contract/evaluation baseline).** Strict contracts/export và **9 shared tests PASS**, gồm truncation/origin và lower-cap capability schemas; server-side request/hash mismatch thuộc Companion DB tests. Fixture `services/learning-service/test/learning-companion/companion-evaluation-cases.ts` v1.0.0 có 64 cases, split 48 development / 16 holdout và rubric riêng, không sửa query/holdout để lấy điểm. D2/D3 live development **đã được PO duyệt giới hạn 12/ngày**, retention exception đã duyệt, source-use chỉ GENERAL + links. Không formal R8/holdout/human run; private input/context/actions vẫn OFF.

**AC:** strict contract dùng được bởi controller/BFF/provider; no-match khác missing-evidence; eval inputs/corpus eligibility và allowed dispatch scope rõ, chưa live run.

### C1-02 — Published retrieval/source projection (ALC-01, 3–5d)

- [x] Grounding tests fail: Java≠JavaScript, SQL Item không bị Skill che, Role match, Vietnamese aliases, PENDING/retired/useBasis-unknown excluded, no-match vs unavailable.
- [x] Implement `retrieveCompanionKnowledge`/passage/card projector và freshness recheck; fixture hash đổi giữa read/return không cite cũ, provenance URL không thành external-read claim.
- [x] Kiểm Recall@5 trên answerable retrieval subset đã freeze, không seed/publish/promote để đạt threshold; report semantic miss cho Plan 4 thay vì cài vector.

**Disposition: TECHNICAL PASS cho retrieval/related links; GROUNDED LIVE DEFERRED BY PO.** Grounding focused **23/23 PASS**. Public Course catalog 61 roadmaps / 129 Items; owner snapshot validation 0 errors. Preliminary development-only Recall@5 từ **7/8 → 8/8 (100%)**, giữ nguyên query `C1-D-R08: test a Java application`, toàn bộ frozen development query và holdout. Sửa lexical alias/article/Vietnamese question words, title anchors và representative tie-break; không vector/framework/seed/publish. Ba prompt runtime chính hiện chọn `java-fundamentals`, `typescript-fundamentals` + Java, và `sql` thay vì Bash/engine internals. Related resources được dedupe/diversify theo Item, reviewed, safe URL. Basis runtime `[]`; Gemini service còn cưỡng chế 0 passages dù cấu hình basis sai và không cho refs/grounded output/history vào live profile. Không suy public/useBasis free text thành provider-use rights. Course fetch chưa nhận AbortSignal: deadline dừng chờ nhưng request network có thể kết thúc sau đó (KNOWN ISSUE). 8-case metric chỉ preliminary, không formal R8/semantic qualification.

**AC:** Recall@5 ≥90%; 100% refs/locators có thật và draft/private/unauthorized passages bị loại; citation/source-vs-related semantics bảo toàn.

### C1-03 — Conversation/Turn và shared admission (ALC-02 foundation, 2–3d)

- [ ] DB tests fail cho owner/replay/hash/revision/two-worker lease, cancel/delete/TTL, restart UNKNOWN, shared chat+Operator occupancy/quota, cleanup khi off.
- [x] Additive Learning models/migration và CRUD/turn worker/controller sau authorization; reuse actual module pump/lease pattern, không queue/framework mới. Persist journal trước dispatch, shared accounting/slot fences cả hai lanes.
- [ ] Verify retry/lost ACK trả một turn, expired/deleted data không vào context, purge không cascade roadmap/task/proof; migration rollback bằng feature off, không drop/reset.

**AC:** owner detail/resume/current-delete chạy độc lập history list; no duplicate generation/reservation bypass sau restart, no secret logs; existing Operator vẫn đúng caps.

**Disposition: PARTIAL; bounded owner/DB acceptance PASS.** Additive migration `20261024110000_learning_companion_c1_03` đã apply và record riêng bằng guarded `prisma db execute` + `prisma migrate resolve --applied` trên Learning development target (project `purple-silence-92746698`, branch `br-cool-wave-aomwg864`). Không chạy migration Creator `20261022130000_creator_course_faq` đang pending; không reset/drop. Final guarded Companion DB **2/2 PASS**: owner/replay/hash/revision/cancel/delete, expired dispatched lease UNKNOWN và reservation giữ nguyên. Learning build + tsc PASS; focused service/controller/module/free-budget **6/6 PASS**. Cả hai lanes dùng cùng admission lock, worker slots và DailyUsage; free-tier $0 vẫn có request/day/token caps. Claim bắt buộc allowlisted owner + current profile/terms; GET/history reproject source trước trả/gửi provider; history truncation có flag. Retention thông thường anchor 7d payload/30d metadata từ create, GET/delete không kéo dài.

**Continuation checks:** live caps hiện là **12/actor/day và 12/profile/day**, kể cả lỗi; GEMINI config >12 bị từ chối. UNKNOWN xóa ngay input/result/cancel receipt, giữ journal/reservation, không tự requeue/refund; PO đã duyệt exception metadata tối thiểu vượt 30d đến đối soát, nên retention không còn là approval blocker. Known-usage post-response/schema errors settle SENT + FAILED; chỉ dispatch/usage mơ hồ mới UNKNOWN. History lược theo bounds, chỉ GENERAL/no-ref text được vào Gemini và không gọi Course để dựng cards không cần thiết trong model context. Source read GET vẫn revalidate cards. Fresh Companion non-DB **63 PASS / 4 DB SKIP**; DB continuation **3/4 PASS** rồi stale-UNKNOWN case PASS riêng sau dừng old Learning pump gây race (không claim cùng một full DB run 4/4). Learning tsc/build PASS.

**Known limits:** toàn bộ two-worker/cancel/TTL/off-state matrix chưa qualified. Historical Operator task DB có 3 capacity assertion failures vì development WAITING_INPUT task có sẵn; giữ nguyên task, không tăng cap hoặc xóa để đạt PASS. Case nhạy capacity: `serializes 21 admissions and three worker claims; cancellation fences old leases`, `keeps owner read paths error-free under two active tasks and an 18-task backlog`; Operator budget DB 1/1 PASS. Stale queued Companion turn thuộc profile đã tắt có thể làm chậm age-fairness barrier của Operator: deferred, không thay ownership/write boundary. Cleanup fixture DB prefix đã xác nhận 0 conversations/tasks/usage rows; actual live fixture payload xóa qua owner API, journal/counter vẫn giữ.

### C1-04 — Answer generation (ALC-03, 4–6d)

- [ ] Provider tests fail cho typed answer/invalid refs, GENERAL vs missing-evidence/unavailable, follow-up “cách kia”/đổi chủ đề, code fence/conflict/injection, token truncation và timeout phases.
- [x] Add `generateCompanionAnswer` mapping, shared transport/quota extraction tối thiểu và read-only declaration; preserve Operator mappings/current tests. Deadline bao trùm retrieval/countTokens/reserve/read/generate.
- [ ] Verify pre-dispatch safe hop và ambiguous timeout không hop/refund/redispatch; provider/off/quota lỗi có manual fallback, không nâng cap hoặc prompt-tuning loop.

**AC:** UC01–04 trả lời hữu ích trong scope, không ép action/cite giả hoặc bị chặn chỉ vì action manifest thiếu chủ đề; latency/bounds/UNKNOWN contract đúng.

**Disposition: LIVE FUNCTIONAL PASS cho các use case cốt lõi; AVAILABILITY PARTIAL.** `answer_learning` reuse Gemini transport/Redis quota/accounting, không Operator write tools. Internal protocol dùng existing validated **48.000 bytes**, giữ nguyên BFF **16 KiB**, input 12k/output 3k tokens/15s. Exact payload sizing + lược history cũ, giữ query/evidence; cờ truncated hiển thị thật. Proven pre-dispatch errors phân biệt với ambiguous generation; known usage settle SENT/FAILED. GENERAL-only live enforcement nằm ở service/output/history, không chỉ dựa ENV rỗng. Focused provider/retrieval/Gemini/quota **89 PASS / 2 opt-in SKIP** (4 files).

Gemini thật: Java intro, Java–TypeScript, JOIN–UNION, SQL follow-up sau refresh/re-consent, Java code với kết quả dự kiến **6**, và LSEQ/CRDT ngắn đều COMPLETED/GEMINI/GENERAL/0 refs ít nhất một lần. Tổng **9 admitted live turns = 7 COMPLETED + 2 UNKNOWN**; 2 UNKNOWN là follow-up ở run đầu và câu LSEQ/CRDT dài trong history ở run sau. Không tự resend/refund, không tăng timeout/quota; payload cả 2 đã xóa và journal UNKNOWN giữ nguyên. Câu LSEQ/CRDT ngắn là request mới trong conversation mới, không recovery/redispatch request cũ. Terminal FAILED/UNKNOWN khiến cả hai multi-case browser test runs overall FAIL dù các individual steps PASS; không báo suite PASS giả. No-source short API verification PASS độc lập. Availability cho câu dài/history vẫn KNOWN ISSUE; không claim 100% reliability hoặc formal p95/semantic accuracy.

**Review ruling:** giữ failover Free route hiện có chỉ khi proven pre-dispatch; PO duyệt “Gemini Free hiện có”, không giới hạn một model duy nhất. Không thêm model/key/project, không paid fallback, không hop sau ambiguous dispatch; không mở Agent 1 live failover qualification/WP07. Ruling không tự authorize nới quota.

### C1-05 — Consent/simple chat UI (ALC-04 foundation, 2–3d)

- [x] BFF tests fail cho origin/body/no-store/owner và schema parity; implement routes/panel integration, giữ old task deep link và manual routes.
- [ ] Browser MCP normal runtime: consent accept/reject/re-consent, draft/error/empty/quota/timeout/cancel, refresh/delete/account switch, code/tiếng Việt dài, 360px/desktop, keyboard/IME/focus/motion/contrast và sanitized Markdown.

**AC:** không dispatch trước consent, một composer, source/related riêng, no catalog/manual form/list trong chat chính; không mất input ngoài hành vi được giải thích, no XSS/focus regression.

**Disposition: PARTIAL; bounded UI/BFF acceptance PASS.** Web suite **401/401 PASS** (105 files), BFF Companion + Operator **9/9 PASS**, final route + Companion BFF **7/7 PASS**, lint changed Web files PASS, Impeccable detector `[]`. Playwright normal-runtime safe-off **1/1 PASS**: Student login, không turn POST, draft giữ, manual learning links hoạt động. Playwright MCP guest ở 360px: document width 360px, đúng một composer, không manual creation form/catalog trên chat. `?task=<uuid>` vẫn mở Operator; `?conversation=<uuid>` mở Companion, binding cả hai bị từ chối. Model text được React escape và code fences dùng `<pre><code>`, chỉ server-projected card được hyperlink. Consent/scripted disclosure tách rõ; stale-consent giữ draft để tạo conversation mới, rút consent qua server DELETE.

**KNOWN ISSUE:** Web `tsc --noEmit` lỗi có sẵn ở `src/lib/support/support-context.test.ts:44` (fixture còn field `status` không thuộc contribution context contract), ngoài source Companion; không sửa unrelated test để lấy PASS. Không claim Web production build PASS. Scripted browser có failed run do Auth/Course dừng trong lúc restart và một run nhận SOURCE_UNAVAILABLE vì payload legacy trước đổi format envelope; đây không phải AI/provider evidence.

Legacy `tests/e2e/roadmap/learning-operator.spec.ts` không được chạy formal trong lượt này; các assertion tạo Operator từ trang root cũ cần được chuyển sang flow sở hữu khi Plan 2 đưa action entry trở lại. Task deep link/API/write boundary vẫn giữ, nhưng không claim toàn bộ old root-creation E2E còn PASS sau đổi root sang chat. Browser error/quota/cancel/XSS/re-consent matrix đầy đủ còn PARTIAL; không biến bounded Java journey thành full acceptance.

### C1-06 — Foundation acceptance (ALC-06 phần đọc, 1–2d)

- [ ] Run narrow shared/Learning/Web checks và UC01–04/UC09 negatives trong normal runtime được authorize; giữ source/unit/mock/DB/provider/browser evidence riêng, cleanup task fixtures/artifacts.
- [x] Trước formal R8, kiểm supported owner-published corpus/per-roadmap/outcome/branch editorial evidence và provider budget approval. PREVIEW/fixture chỉ preliminary, ghi corpus gate PENDING; không để nó ngăn hoàn thành bounded technical M1.
- [ ] Nếu authorized/eligible: chạy frozen set theo rubric, record model/profile/context refs/splits/cost/failures, đối chiếu nguyên [Master §4 floors](AI-LEARNING-COMPANION-ROADMAP.md#4-safety-acceptance-và-trạng-thái-phải-giữ). GENERAL không là grounded PASS. Không claim human PASS/production/phase closure.

**AC:** M1 TECHNICAL PASS/PARTIAL có scope/case/limitation; không phụ thuộc history/actions/context/images. R8 disposition riêng, WP07 Agent 1 vẫn PARTIAL.

**Disposition: PARTIAL WITH DOCUMENTED LIMITATIONS — live core hoạt động trong scope PO duyệt.** Fresh shared **9 PASS**; Companion non-DB **63 PASS / 4 DB SKIP**; focused provider/retrieval/shared Gemini/quota **89 PASS / 2 opt-in SKIP**; Web route/BFF **7 PASS**, changed Web lint PASS; historical Web full unit **401 PASS** không rerun toàn suite trong continuation. Learning build/tsc PASS. Web-wide tsc vẫn lỗi unrelated support context fixture ở C1-05. Đã có actual Gemini inference; không formal R8/R9, holdout, production hoặc human validation. Review độc lập + scoped re-review xác nhận fixes: zero-passage/output/history boundaries, cap12, known-vs-ambiguous accounting, consent đúng data flow. **HUMAN VALIDATION PENDING**; grounded live deferred bởi quyết định PO, không coi GENERAL là grounded PASS.

**Browser/runtime cuối:** safe-off journey **1 PASS**, authored-preview journey **1 PASS (22,2s)** trên normal Web/Kong/Learning/Course: consent reject/accept + IME không gửi, “Java là gì?” hiện giải thích/code được soạn sẵn, phân biệt GENERAL với related cards, mở link tài nguyên HTTPS thật, refresh, không gửi khi resume chưa load xong, 360px không horizontal overflow, chỉ UUID hint trong sessionStorage, server DELETE/rút consent + từ chối lượt mới vào conversation đã xóa, logout xóa transcript khỏi UI. Đây là **scripted development evidence**, không phải AI answer/grounded citation PASS. Failed runs trước đó do restart peer services và legacy result format đã được xác định; final build/run PASS, không tăng timeout/quota. Payload fixture legacy đã xóa qua owner API; task WAITING_INPUT có sẵn được bảo toàn.

**Manual UAT hiện tại:** <http://localhost:3000/my-roadmaps/operator>, reusable development Student. Gemini thật, `developmentPreview=false`, turn có server-derived `answerOrigin=GEMINI`; demo cũ được ghi SCRIPTED/“Minh họa soạn sẵn” hoặc chưa xác minh origin, không giả thành Gemini. Profile `companion-general-live-dev-v1`, terms `companion-free-general-20261024-v1`, chỉ actor development allowlist, Free/shared quotas, source text không gửi. Config non-secret đã lưu trong **gitignored Learning development .env** sau explicit PO approvals, không đổi Operator/key/production config. Runtime hôm nay đã dùng **9/12**, còn tối đa **3** cho PO (provider/shared quota thấp hơn vẫn thắng); không reset counter để mở thêm. Thử câu ngắn, source/related labels, follow-up, refresh/re-consent/delete. Tắt rollback bằng `NEXEDU_COMPANION_ENABLED=false` rồi restart Learning; giữ cleanup/read/accounting/manual paths. Backend luôn chặn non-development. Task deep links/API Agent 1 giữ nguyên; không actions/history browser Plan 2.

**Plan 2 disposition:** không triển khai/chuyển Plan 2–4 trong lượt này. Core GENERAL+links đã có actual evidence, nhưng overall Plan 1 vẫn PARTIAL do availability/long-history/full acceptance; PO chưa chấp nhận đóng các giới hạn đó hoặc mở Plan 2. Grounded source/citation chỉ mở khi có authorization riêng, không cần hỏi lại quyết định GENERAL hiện tại. Các việc sau: đo và cải thiện reliability trong 15s/free limits theo work item giới hạn; bổ sung matrix cần thiết; xử lý Web typecheck/legacy UI journey và stale queue fairness. Agent 1 WP07 vẫn PARTIAL; không claim full MVP/production/human PASS.

## 7. Verification, chi phí và rollback

Lệnh **dự kiến sau implementation**, chưa chạy lượt này; xác minh actual paths/scripts trước dùng: `pnpm.cmd --filter @lms/types test test/learning-companion.test.ts`; `pnpm.cmd --filter @lms/learning-service test test/learning-companion/ --no-file-parallelism`; `pnpm.cmd --filter @lms/learning-service build`; `pnpm.cmd --filter web-client exec tsc --noEmit`; focused Web BFF/state tests và maintained journeys. Database suites qua existing development-target guard, live provider/evaluator opt-in riêng; browser MCP trên Web/Kong/services/Redis/database hiện có, không seed/reset để kiểm docs.

Giữ regression `test/learning-operator/gemini-operator-provider.test.ts`, `gemini-quota-store.test.ts`, `operator-task.database.test.ts`, `operator-budget.database.test.ts` và write-boundary khi delta ảnh hưởng; narrow trước, không rerun toàn repo khi không có risk.

Cost turn = input/output theo approved profile + allowed hops + storage/cache; đếm failed attempts/countTokens theo actual provider accounting, không chỉ success. Một successful generation/local retrieval, không embedding/reranker/crawler; Free không bảo đảm latency/capacity/private rights. Metrics p50/p95, timeout/429/UNKNOWN, citation support/top-3 relevance, Recall@5/no-source theo coverage, tokens/turn/bounds rejection; click không chứng minh learning usefulness.

Rollback: tắt Companion admission/provider, cancel/fence pending safe work, giữ read-only history/accounting theo privacy policy và manual content/Agent 1 readback. Không drop migration/reset, xóa UNKNOWN hoặc undo committed roadmap. Source transport helper rollback giữ compatible Operator calls, kiểm regression trước bàn giao.

Research kế thừa 2026-10-24, không refresh/run provider trong lượt chia plan: [function calling](https://ai.google.dev/gemini-api/docs/function-calling), [rate limits](https://ai.google.dev/gemini-api/docs/rate-limits), [terms](https://ai.google.dev/gemini-api/terms). Examples không chứng minh compatibility GenerateContent của repo; quota theo project/model, không nhân bằng nhiều key cùng project/lách terms; unpaid data use/human review/audience/region phải kiểm trước serving. Không paid fallback/billing change tự động.

**Handoff sang Plan 2:** contract types/exports/API đã implement, tests thực chạy, known limitations và M1 disposition tại file này; không tạo recap/audit/ledger mới. Nếu corpus/live lane còn pending, ghi rõ phạm vi mock/development thay vì chặn mọi công việc kỹ thuật.
