# NexEdu — AI Simplification, Authentication & Final Recovery

**Quyết định PO · 2026-11-28 ICT · IMPLEMENTATION.** Phần này là phạm vi đang triển khai. Các quyết định về quản lý quyền AI và mô hình trên Dashboard ở bản trước đã hết hiệu lực.

## Quyền sử dụng và xác thực

- Mọi tài khoản đã đăng nhập hợp lệ, đang hoạt động được dùng Career AI, Learning Assistant (Companion và Operator) và Research Advisor. Xóa AI email allowlist, quyền theo role, capability grant, deepseek-routing grant và AI user allowlist trong ENV. Giữ xác minh actor và tài khoản hiện hành tại các điểm thực thi.
- Google OAuth dùng danh tính và email do Google xác minh. Giữ liên kết an toàn theo subject và canonical user ID, có chứng minh quyền sở hữu với tài khoản hiện hữu. Email/password xác minh khi đăng ký, giữ đăng nhập và khôi phục mật khẩu. Dùng owner attestation/bootstrap hiện có cho hai Admin đáng tin cậy đã được PO xác nhận.
- Admin lấy quyền từ whitelist ENV do PO cấu hình. Dashboard và API không cấp role Admin hoặc sửa whitelist.

## Dashboard và bảo trì

- **Mức sử dụng AI** đọc ledger hiện có, thống kê lượt, token đầu vào và đầu ra theo người dùng, tính năng, mô hình và thời gian. Giữ lịch sử và phản ánh dữ liệu token chưa đầy đủ.
- **Quản lý tính năng AI** lưu bền vững trạng thái Trợ lý học tập, Career AI và Research Advisor. Tạm bảo trì chặn yêu cầu mới của nhóm tương ứng. Tác vụ đã nhận được xử lý theo các ràng buộc thực thi và ghi nhận sử dụng hiện có. Lịch sử, trạng thái và kết quả còn truy cập được theo quyền sở hữu.
- Dùng PageHeader và các thành phần NexEdu, với bản desktop/mobile được kiểm tra trực tiếp trên trình duyệt. Dashboard tập trung vào usage và trạng thái ba nhóm. Routing thuộc backend. Credits, wallet, billing và giới hạn token người dùng nằm ngoài phạm vi.

## Thực thi và nghiệm thu

- Groq GPT-OSS 120B mặc định, DeepSeek V4 Flash dự phòng. Career Roadmap Generation và Research Advisor ưu tiên DeepSeek. Giữ gateway portability và kiến trúc pricing-agnostic.
- Giữ authentication, account status, resource ownership, privacy, consent, native confirmation, safeguards, accounting và UNKNOWN recovery. Bảo toàn bảng và migration đã áp dụng, lịch sử, audit và công việc Creator.
- Thực hiện theo [Recovery Plan](NEXEDU-AI-STABILIZATION-AND-RECOVERY-PLAN.md). Tách riêng bằng chứng source/test, runtime sau restart, Browser E2E và provider LIVE. Dùng [B6 LIVE Evidence](../evidence/AI-RECOVERY-B6-LIVE-EVIDENCE.md) cho ca lịch sử đúng phạm vi. PO đã duyệt Groq và DeepSeek LIVE cho toàn đợt triển khai và kiểm chứng hiện tại. Giữ giới hạn kỹ thuật theo tác vụ, accounting và UNKNOWN.

<details>
<summary>Bản kế hoạch và các checkpoint lịch sử trước quyết định AI Simplification</summary>

# NexEdu — AI Access Governance, Model Management & Quality Improvement Master Implementation Plan

> **For agentic workers:** Sau khi PO authorize triển khai, dùng `superpowers:executing-plans` hoặc phương thức subagent được PO chọn; thực hiện từng WP theo RED → GREEN → verification → review. PO đã phê duyệt WP0–WP7 cùng amendment pricing-agnostic/routing ngày 2026-11-28; không cấp quyền billing, credentials hoặc production.

**Ngày:** 2026-11-28 ICT. **Trạng thái:** PO APPROVED — IMPLEMENTATION IN PROGRESS.  
**Goal:** Khôi phục sử dụng AI đúng quyền, đưa access/feature/model management lên Dashboard và cải thiện chất lượng trên centralized provider infrastructure hiện hành.  
**Architecture:** Giữ sáu service/owner databases sau Database Architecture & Data Lifecycle Phase 1–3. Auth sở hữu canonical identity và AI access grants; AI sở hữu feature/model configuration, registry integration, execution và accounting. Learning tiếp tục sở hữu Career/My Roadmap và native effects.  
**Stack:** TypeScript, NestJS, Next.js/React, Prisma/PostgreSQL, Redis/Kafka, Zod, LangGraph.js, Vitest/Playwright hiện có. Không thêm dependency hoặc provider subsystem.

## 1. Scope, authority và giới hạn bằng chứng

PO phê duyệt triển khai toàn bộ WP0–WP7; không mở lại Database Phase 1–3, không reset/rebuild/reseed DB, tự thay credentials, billing, production deploy, commit hay push. Existing `.tmp` deletions ngoài scope.

**PO amendment 2026-11-28 — supersedes Free-Tier-only/$0/commercial quota gates:** NexEdu pricing-agnostic; PO quản lý quota/credits/billing trên Provider Dashboards. Default Groq GPT-OSS 120B primary → DeepSeek V4 Flash fallback cho mọi capability tương thích; riêng CV/JD Roadmap Generation và Research Advisor: DeepSeek primary → Groq fallback. Consent/access/export/compatibility/UNKNOWN và finite execution vẫn enforce, không replay SENT/UNKNOWN. Không mở Creator Plan 2 ngoài shared dependencies thật sự cần thiết.

Authority theo thứ tự: yêu cầu PO của task này → [AGENT-POLICY](../../AGENT-POLICY.md) và [Master Product Plan](MASTER-PRODUCT-PLAN.md) → [Agent Standards](../ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md) §§5,9–10 → checkpoint mới nhất [Unified Plan](../ai-agent/AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md) §§22–24 → [Admin Dashboard Plan](NEXEDU-ADMIN-DASHBOARD-MASTER-IMPLEMENTATION-PLAN.md) §§10–11. Những đoạn Gemini/OpenRouter hoặc Learner-only lịch sử không được ghi đè quyết định mới. [Database plan](NEXEDU-DATABASE-ARCHITECTURE-AND-DATA-LIFECYCLE-MASTER-PLAN.md) giữ nguyên closure Development và các gate production/retirement đã hoãn; không nhầm Database Phase 3 với Agent Phase 3 lịch sử.

Các thay đổi contract được đề xuất để PO duyệt trong plan này:

- Learner-only → thêm Admin hợp lệ; capability allowlist không phải Admin account allowlist.
- Always-Enabled vẫn có nghĩa health không tự tắt cấu hình; PO nay yêu cầu Admin có quyền chủ động bật/tắt. Quyền ghi mới phải được cập nhật trong Standards/Admin contract khi triển khai, không lách guard cũ.
- Bỏ serving commercial spend/per-user daily limits theo quyết định mới; giữ provider capacity, workflow bounds và finite evaluation authorization.
- Roadmap từ CV/JD mặc định DeepSeek V4 Flash; các chức năng còn lại giữ baseline được kiểm chứng.

**Evidence baseline của lượt lập plan:** audit source/tài liệu; runtime/evaluation mới ghi ở implementation checkpoint. Root cause guard được xác nhận bằng source; trạng thái process, effective ENV, tài khoản cụ thể và lỗi Learning Assistant ở runtime chưa xác minh. Số test/LIVE trong tài liệu cũ là historical evidence, không phải kết quả chạy mới. Không coi việc đọc source hoặc kế hoạch này là functional acceptance.

## 2. AS-IS và findings

### 2.1 Access, identity và lỗi người dùng

| ID | Finding và bằng chứng | Kết luận / xử lý cần thiết |
|---|---|---|
| A1 | [`AgentAccountClient.assertActive`](../../services/ai-service/src/integrations/auth/agent-account.client.ts:15) từ chối role khác learner trước khi gọi Auth; cuối hàm lại yêu cầu `account.role === LEARNER`, ACTIVE và emailVerifiedAt. [Auth internal endpoint](../../services/auth-service/src/internal/agent-account.controller.ts) và [internal service](../../services/auth-service/src/internal/internal.service.ts:127) cung cấp account authority. Standards §9 vẫn có Learner-only. | Nguyên nhân source xác nhận khiến Admin bị từ chối Research/Agent. Không phải bằng chứng Auth outage. Phải sửa cả admission và recheck, không chỉ đổi câu lỗi hay frontend role. |
| A2 | [Companion BFF](../../apps/web-client/src/lib/server/learning-companion-bff.ts) proxy authenticated actor; [Research form](../../apps/web-client/src/components/roadmap/personal/operator/research/research-form.tsx:122) phụ thuộc capabilities và consent. Nhiều dependency có thể trả 403/503. | Lỗi tải trạng thái/gửi/lưu Learning Assistant **chưa có root cause runtime**. WP0 bắt buộc trace request thật; không quy mọi lỗi về A1, không bỏ persistence/consent để sửa UI. |
| A3 | [Admin email allowlist](../../services/auth-service/src/auth/admin-email-allowlist.ts), [AdminSync](../../services/auth-service/src/auth/admin-sync.service.ts) và Admin Plan §11 quản lý login/role bằng ENV. | Đây là quyền trở thành Admin, khác quyền dùng AI. Giữ nguyên role admission; thêm AI grant không promote role, không sync lại password/session. |
| A4 | [Google OAuth](../../services/auth-service/src/auth/google-oauth.service.ts:233) resolve theo `(provider, providerSubject)`. Email đã có owner nhưng chưa link trả EXISTING_ACCOUNT; linking dùng recent reauthentication. [Auth service](../../services/auth-service/src/auth/auth.service.ts) dùng cùng user/session authority cho credentials. | Tái dùng canonical `userId`; không auto-merge theo email và không tạo tài khoản AI riêng. Token/browser email không là authority. |

### 2.2 Provider, management, accounting

| ID | Finding và bằng chứng | Hệ quả / quyết định |
|---|---|---|
| P1 | [`ai-policy.ts`](../../services/ai-service/src/agent-core/policies/ai-policy.ts:191) định nghĩa Groq `openai/gpt-oss-120b`; `loadVibiServingProfile` chỉ chấp nhận exact URL Vibi và literal `deepseek-v4-flash`, chỉ Development và một số capabilities. | Provider hiện hành là **Groq**, không phải xAI Grok. Đổi Base URL hiện bị từ chối; portability chưa đạt. |
| P2 | [Registry](../../services/ai-service/src/infrastructure/llm/provider-registry.ts:1302), [shared Chat Completions transport](../../services/ai-service/src/infrastructure/llm/groq-provider.ts), [manager](../../services/ai-service/src/capabilities/ai-capability.service.ts) đã xử lý Groq/Vibi và journal. Manager còn branch provider, account pools, diagnostics, research authorization. | Generalize tại các điểm này; chỉ đổi ENV không đủ. Không xây router mới, không xóa historical decoder/provider IDs. |
| P3 | [Research authorization](../../services/ai-service/src/qualification/vibi-research-authorization.ts) pin model, profile, actor, request hash và publisher; manager recheck export/consent tại fence. | AI allowlist không thay quyền gửi CV/JD hoặc context riêng tư ra gateway. Không mở DeepSeek private serving chỉ vì Admin được cấp grant. |
| P4 | [Admin AI controller](../../services/ai-service/src/admin/admin-ai.controller.ts) có read `runtime/providers/usage/tasks/research/incidents`, `AdminGuard` + `ai.read`; usage lấy tối đa 50 requests, mỗi request tối đa 3 attempts, UNKNOWN count toàn cục. | Đã có AI-owned Admin API; không dựa finding cũ nói chỉ có Learning sample. Nhưng response này chưa phải aggregate theo khoảng ngày và không thể cộng trang mẫu thành tổng usage. Chưa có CRUD/model-switch write bền vững ở đây. |
| P5 | [Admin AI page](<../../apps/web-client/src/app/(admin)/admin/(operations)/ai/page.tsx>) sáu tabs, tải cả sáu nguồn; `formatUsdMicros` chuyển `null` qua Number thành 0. [AI schema](../../services/ai-service/prisma/schema.prisma) có request, attempt, daily usage, runtime authority, job/outbox. | Chuyển thành bốn nhóm PO yêu cầu, giữ diagnostics ở detail. Không dùng null→0; DailyUsage chỉ có cost/reservation, không là token aggregate. |
| P6 | `AI_POLICY` còn actor/global spend ceilings, `resourceScope` và manager spend admission; Companion/Research còn workflow call/token/tool/time bounds. Database closure đã drop `career_ai_usage_receipts` / `career_ai_daily_usage` ở Learning. | Không tái tạo quota cũ. Phân biệt commercial limit cần bỏ với technical bounded execution cần giữ; không xóa ledger/reservation/UNKNOWN hoặc mọi field tên budget. |
| P7 | [Learning Career service](../../services/learning-service/src/modules/roadmap-knowledge/career-intelligence/career-intelligence.service.ts:398) lấy profile `career-intelligence`, chỉ nhận provider gemini/groq, gửi AI analysis qua cùng purpose. Matching/canonical recommendation và My Roadmap là owner logic. | Muốn chỉ đổi model tạo Roadmap cần phân biệt operation; không đổi toàn capability career-intelligence sang DeepSeek hoặc gửi nguyên CV để chọn canonical IDs. |

ENV restrictions xác nhận trong `ai-policy.ts`: Development-only gating, `NEXEDU_OPERATOR_ENABLED`, `NEXEDU_COMPANION_ENABLED`, `CAREER_AI_ENABLED`, `NEXEDU_RESEARCH_ENABLED`, `NEXEDU_RESEARCH_GRAPH_ENABLED`, `NEXEDU_RESEARCH_GRAPH_ACTORS`, `NEXEDU_RESEARCH_V2_ENABLED`, `NEXEDU_GEMINI_ENABLED`, `AI_PROVIDER_DISPATCH_ENABLED`, qualification mode và Redis/authority prerequisites. `isResearchGraphEnabled`/`isResearchV2Enabled` vẫn có actor list theo ENV; đây là rollout control cần chuyển sang DB capability policy, không chỉ thay Learner guard. Không bỏ environment/production authorization fence khi chuyển access list; operational HOLD/worker/secret/source rights vẫn riêng.

Auth `admin.service.ts` còn typed setting `ai_features_enabled`; tracked-source search chỉ thấy definition này, chưa chứng minh runtime consumer. WP2 phải loại bỏ quyền ghi độc lập của setting đó: redirect UI tới AI-owned config/readback hoặc giữ compatibility read alias có owner rõ, không có hai global toggles mâu thuẫn. Bằng chứng mới không cho phép coi flag Auth là backend enforcement AI đã hoạt động.

### 2.3 Inventory routing chính xác theo bằng chứng hiện có

Đây là **source/default + approved cutover**, không phải snapshot effective deployment. WP0 xuất private-config-derived redacted snapshot trước implementation: capability/operation/model role, configured/enabled/qualified, primary/ordered fallback, scope/consent, endpoint binding revision, authority generation và reason unavailable. Không in key/URL chứa credential; không dispatch để dò readiness.

| Lane / model role | AS-IS primary và fallback eligibility | TO-BE mặc định |
|---|---|---|
| Career CV Analysis | Groq GPT-OSS 120B theo Standards §10.4, Learning profile parser và registry. Gemini chain còn trong code nhưng bị fence nếu Gemini disabled; chưa có serving DeepSeek Career profile. | Groq primary → DeepSeek fallback nếu compatible/access/consent/export đủ; schema/canonical merge hiện hành. |
| Career CV–JD Matching | Learning deterministic ranking/canonical matching và evidence từ analysis; không có bằng chứng mỗi thao tác match là một provider call riêng. | Giữ deterministic matching; inference nếu có dùng Groq primary → DeepSeek fallback hợp lệ. Không thêm call chỉ để có model label. |
| CV/JD → Roadmap | Hiện chưa có model role độc lập cho bước generation trong profile Career; native preview/create vẫn thuộc Learning. | Logical DeepSeek V4 Flash primary → Groq fallback cho bước tạo đề xuất; CV extraction/matching giữ nguyên. Learning validate, preview, confirm và save. |
| Companion initial/read/synthesis | Groq GPT-OSS 120B cutover. DeepSeek candidate cho fallback nhưng manager giới hạn GENERAL/export/consent; private owned context không mặc nhiên đủ quyền. | Giữ model chính; fallback DeepSeek chỉ khi actor có capability grant và quyền dữ liệu tương ứng. Nếu không đủ, dùng chain phổ thông đã qualified hoặc báo unavailable. |
| Operator decision/refinement | Groq GPT-OSS 120B. Fallback DeepSeek conditional như Companion; native effect không phải model authority. | Giữ model/owner proof/confirmation; mọi fallback vẫn qua access + export + manager fence. |
| Research V2 PLAN/DECIDE/ANALYZE/SYNTHESIZE | DeepSeek ưu tiên khi có quyền task/profile; Research Groq vẫn là route theo consent phù hợp. `getCapabilityCandidates` khác actual dispatch eligibility. Không tự failover sau SENT/UNKNOWN. | DeepSeek primary → Groq fallback ở các role tương thích; quản trị binding trong cùng registry. Không biến Groq thành đường né Research allowlist. |
| Creator metadata/titles | Groq GPT-OSS 120B; legacy Gemini profiles chỉ eligible khi explicit reactivation/qualification. | Groq primary → DeepSeek fallback cho title/metadata/thumbnail-related text tương thích, giữ creator role/credential/scope. |
| Draft assistance, practice, multimodal, transcription và lane khác | Capability registry có cả SAFE_OFF/unconfigured và Gemini legacy; không suy support từ có adapter. | Inventory mọi registry entry tại WP0; giữ availability hiện tại, không tự bật hoặc xóa. |

Standards §10.4, Unified §§22.13/23.6 là current cutover; các `geminiTasks` constants riêng lẻ không chứng minh effective provider. Qwen/OpenRouter giữ provenance lịch sử, không đưa vào active chain. Deployment-specific facts chưa kiểm chứng phải để `NOT VERIFIED`, không tự điền giá trị.

## 3. TO-BE và lựa chọn thiết kế

**Chọn:** mở rộng các owner hiện hành bằng policy data + revisioned snapshots; một Central Provider Manager, một request ledger. So với thêm AI gateway service riêng, ít hop và ít consistency risk hơn. So với ENV-only allowlist/model switching, có CRUD/audit/revocation thực tế và không cần redeploy. Không gom identity và provider config vào một DB: giữ service isolation sau Phase 1–3.

Đường gọi: Browser → authenticated BFF → Kong → owner API → Auth current account/access decision → AI configuration + registry compatible route → manager admission/dispatch fence → adapter → persisted result/receipts → owner readback. Internal service calls tiếp tục dùng signed service-auth scopes; không tin `x-user-role` do client tự gửi hoặc email trong request.

### 3.1 Access matrix đề xuất cho Demo

Mọi use lane yêu cầu canonical account ACTIVE + verified email + existing business role/entitlement. “Phổ thông” nghĩa không cần AI allowlist, không nghĩa anonymous.

| Capability sản phẩm (key đề xuất) | Learner | Admin | Instructor/Creator | Restricted rule |
|---|---|---|---|---|
| `learning-assistant` | Phổ thông | Grant explicit | Giữ policy hiện hành; không tự mở toàn Agent | Groq primary phổ thông; DeepSeek fallback cần grant riêng bên dưới. |
| `learning-operator` | Phổ thông, owner commands riêng | Grant explicit, chỉ resource do chính actor sở hữu và owner hỗ trợ | Giữ policy hiện hành | Không giả role Learner để gọi owner. |
| `career-analysis`, `career-matching` | Phổ thông theo existing Career eligibility | Grant explicit, resource riêng | Giữ policy hiện hành | Inference giữ Groq primary, DeepSeek fallback cần grant/consent. Matching deterministic không tạo thêm provider call. |
| `career-roadmap-generation` | Allowlist | Allowlist | Chỉ nếu existing Career policy cho phép + grant | Restricted bất kể model Admin chọn. |
| `research-advisor` | Allowlist | Allowlist | Giữ role scope, muốn mở cần quyết định riêng | Restricted cả direct, child task, handoff, Groq fallback. |
| `deepseek-routing` | Allowlist | Allowlist | Existing lane scope + allowlist | Bổ sung gate route cho mọi lane dùng DeepSeek, cả primary do Admin chọn và fallback; không tự cấp quyền lane gốc. |
| Creator assist và lane khác | Theo existing role/entitlement | Grant không thay ownership/CreatorCredential | Existing policy | DeepSeek nếu về sau được chọn luôn đi qua restricted route gate. |

Admin không tự động được Research chỉ nhờ có quyền quản trị. Access Management cấp grant cho Admin như tài khoản khác; quyền quản trị allowlist và quyền sử dụng AI độc lập. Không cấp cross-user read/native effects. WP0 phải đối chiếu eligibility ở Learning owner để bảo đảm Admin thực sự dùng được các flow được mở; deny rõ capability owner chưa hỗ trợ, không claim toàn bộ Admin AI PASS từ sửa guard ở AI.

Hai grant restricted chính `research-advisor` và `career-roadmap-generation` được UI chọn kèm `deepseek-routing` khi default route cần DeepSeek, hiển thị rõ effective quyền trước lưu. Backend vẫn kiểm cả lane và route, kể cả khi Admin sau đó đổi model. Restricted Career ở đây chỉ là **AI proposal generation**; native manual preview/create và khả năng đọc/sửa Roadmap hiện có tiếp tục theo owner policy, không biến toàn My Roadmap thành allowlisted feature.

Policy conjunction ở admission **và trước mỗi dispatch/tool/native effect**: current canonical account → role/lane eligibility → feature enabled → capability grant nếu restricted/Admin → candidate model compatibility/qualification → gateway/data-export/consent rights → capacity/abuse/deadline → receipt/fence. Fallback chạy cùng checks, không bypass vì request đã qua primary. API read capabilities trả trạng thái đúng actor; read history/cancel/reconcile được giữ khi feature tắt hoặc grant bị thu hồi nếu account hiện tại và ownership vẫn cho phép. Suspension giữ policy account security, không dùng rule này để bypass.

### 3.2 Canonical identity và allowlist CRUD

Auth DB thêm `AiAccessGrant` theo pattern owner grant hiện có: id, normalizedEmail, canonicalUserId nullable, capabilityKey, status ACTIVE/REVOKED/PENDING, revision, createdBy/updatedBy, reason, timestamps. Unique current `(normalizedEmail, capabilityKey)`; khóa transaction chống hai grants khác email bind vào cùng user/capability. Không FK sang AI DB. Audit before/after và actor được ghi cùng transaction, không log email ngoài kênh Admin có quyền.

- Normalize theo Auth hiện hành (trim/lowercase); không tự xóa dấu chấm/Gmail `+tag`, không dùng provider name làm identity.
- Add email chưa có tài khoản → PENDING, không cấp quyền. Chỉ Auth bind khi xác nhận unique current account có đúng email đã verified. Duplicate/ambiguous identity → fail closed và hướng dẫn linking hiện có.
- Google login cùng account đã link và credentials login phải resolve cùng `userId`, cùng grants. Email trùng chưa link dùng reauth/link flow hiện hành, không merge theo OAuth email claim.
- Email edit là revoke binding cũ + tạo pending/new verified binding trong một transaction với audit, không chuyển quyền ngầm. Account đổi email hoặc mất verification làm grant cũ ineffective; cần verify email mới và Admin cấp lại. Email được tái sử dụng bởi userId khác không tự nhận grant của account cũ.
- Capability edit là replace set atomic theo expectedRevision; remove là revoke/tombstone, không xóa lịch sử. Concurrent stale edit → 409, giữ input cho refresh/review; write idempotency key chống double submit.
- `ai.access.manage` là Auth Admin capability mới, distinct `ai.read`; existing recent reauth/admin write proof được áp dụng. Không cần thêm financial dual control cho AI settings nếu existing Admin contract không yêu cầu; tuyệt đối không bỏ dual control tài chính đang có.
- Giữ nguyên Admin Plan §3.2 chống tự cấp quyền: Admin không add/edit grant AI-use cho canonical account của chính mình, kể cả qua alias/email đổi hoặc pending binding. Một Admin khác có quyền và recent reauth thực hiện; first bootstrap do PO/owner-authorized command có audit, không endpoint self-grant. Pending email khi bind phải kiểm lại grant creator/target để không tạo đường né self-grant; thu hồi quyền của chính mình được phép. Đây là actor-separation cho cấp quyền, không thêm workflow hai người duyệt mọi model/feature setting.

Internal Auth decision mở rộng từ agent account API, typed DTO: canonical actorId, role, status, emailVerified, effective capability keys, accessRevision; không trả email cho AI nếu không cần. Auth-owned lookup/bind/write; AI không đọc Auth DB. Khả năng cache phải fail closed trên dispatch khi không xác minh được revision/current account; không dựa TTL dài để hứa immediate revoke.

API contract đề xuất (thêm trong owner/controller hiện có, qua BFF/Kong, không public internal route): Auth `GET/POST /api/admin/ai-access`, `PATCH/DELETE /api/admin/ai-access/:id`. List dùng cursor/search/capability/status; create dùng email + capabilityKeys + reason + idempotencyKey; edit/revoke thêm expectedRevision. Return canonical binding status, effective grants và audit receipt, không credentials. Internal eligibility read dùng signed current endpoint mở rộng, không cho browser tự gửi accessRevision để authorize.

### 3.3 Feature/model configuration và propagation

AI DB thêm singleton `AiGovernanceConfig` revisioned gồm global enabled và typed feature entries: enabled, accessMode, primary/fallback logical model IDs theo operation/model role. Capability keys map vào existing `AiCapability` enum; thêm operation discriminator chỉ ở chỗ hiện chưa phân biệt Career generation. Không tạo arbitrary JSON router hoặc cho Admin nhập prompt/code/endpoint/key.

Thêm immutable `AiGovernanceRevision` ghi actor, reason, before/after config, expected/new revision, idempotency key/request hash, time. Dùng audit infrastructure hiện có để discover các records AI-owned qua API; không dual-write sang Auth audit rồi giả atomic. Request/task routingSnapshot pin config/access/route/model version; dùng JSON snapshot sẵn có, chỉ thêm typed columns/index nếu query thật cần.

Admin `ai.features.manage` / `ai.models.manage` qua current-account Auth authorization. Write validates registry-compatible qualified models, updates bằng CAS, ghi audit atomic rồi trả receipt + readback. Không đủ quyền → 403; stale revision → 409; config invalid → 422; owner dependency unavailable → 503. Giữ ApiResponse<T> envelope và trace_id; use safe stable business codes trong data.

AI owner APIs đề xuất: `GET /api/admin/ai-governance` trả config/revision + compatible model choices + redacted availability; `PATCH /api/admin/ai-governance/features` và `/models` nhận typed patch, expectedRevision, reason, idempotencyKey. Mutations phân quyền theo endpoint, không nhận arbitrary config JSON. Existing runtime/providers/journal endpoints tiếp tục read; usage summary thêm `view=summary&from&to&capability&model&groupBy` vào usage API, giữ paged journal compatibility. Kong strip/inject identity theo contract hiện hữu; Web server action không gọi owner URL trực tiếp để tránh route authorization.

Không cần redeploy cho feature/access/model edits: AI API và worker đọc authoritative revision tại admission/fence. Redis invalidation chỉ tăng tốc, không là nguồn đúng duy nhất; Pub/Sub miss, restart hoặc stale cache không được làm lệnh disable/revoke vô hiệu. Transactional serialization cùng existing dispatch claim xác định thứ tự config commit và NOT_SENT→SENT. Auth decision qua service không atomic với AI DB: định nghĩa cutoff tại successful fresh authorization fence; call đã được authorize trước revoke có thể đang in flight, không hứa thu hồi provider request đã gửi. Không thêm distributed transaction hoặc đọc chéo DB.

Explicit disable/revoke chặn new admissions và **next unsent step** của queued/running workflows, ghi reason PAUSED_BY_POLICY (mapping vào lifecycle existing trước khi thêm enum mới). In-flight call được settle/account, late result lưu theo existing fencing; không gọi step tiếp, không tự apply owner effect. Không xóa job/task/history, không tái dispatch UNKNOWN. History/readback/reconciliation tiếp tục an toàn; user có thể cancel. Re-enable không tự chạy historical paused job; resume phải revalidate current actor, consent, deadline, source revisions và original task/idempotency. Model switch chỉ tác động new logical work; task hiện hữu pin route, không đổi giữa step nếu chưa có explicit safe migration. Emergency process kill switch/HOLD vẫn ưu tiên hơn Dashboard; health/cooldown không ghi enabled=false.

## 4. Model-centric DeepSeek portability

### 4.1 Identity và config contract

Phân tách rõ:

1. Logical model ID ổn định `deepseek-v4-flash`, label **DeepSeek V4 Flash**, giữ cho Career/Research/UI.
2. Gateway binding có gatewayId/accountAlias, protocol `OPENAI_CHAT_COMPLETIONS`, base URL, credential reference, upstream model identifier, terms/export/qualification revision. Business logic chỉ biết logical model + capability requirement.
3. Provider execution snapshot giữ gatewayId, upstream identifier, route/config/profile versions và historical provider. Khác endpoint không được tự đổi logical model.

Canonical ENV: `DEEPSEEK_API_KEY`, `DEEPSEEK_BASE_URL`, `DEEPSEEK_MODEL` (upstream ID). Không default về Vibi endpoint. Base URL là API root, normalize đúng một `/chat/completions`, hỗ trợ trailing slash; reject embedded credentials/query/fragment, non-HTTPS, private/reserved destinations và redirects trong serving. Endpoint do deployment owner cấu hình, không form Admin. Test endpoint loopback chỉ trong isolated transport test dependency, không whitelist localhost ở serving. Credential chỉ ở secret ENV hiện có; DB/audit/client không chứa key hoặc raw Authorization.

Ưu tiên canonical ENV **theo tuple nguyên vẹn**. Legacy-only `VIBI_*` được đọc trong một compatibility release, giữ cảnh báo chỉ tên key bị deprecated. Canonical incomplete hoặc cả hai tuple khác nhau → fail closed diagnostic, không ghép key của gateway A với URL gateway B. Không tự edit `.env` hay rotate key. Import binding từ current config chỉ sau owner review, không biến một key tồn tại thành export permission.

Key/base URL/upstream ID đổi bằng deployment config reload an toàn (không business code); model selection/feature/access changes bằng Dashboard không redeploy. Không hứa secret ENV thay đổi trong process cũ tự có hiệu lực: operational reload/restart có fencing, hoặc dùng existing secret reload nếu có. Portability contract áp dụng cho gateway **cùng protocol và requirement đã qualified**; gateway khác privacy/terms cần qualification/consent update, dù wire compatible.

### 4.2 Phạm vi sửa và bảo toàn lịch sử

- `ai-policy.ts`: bỏ endpoint/model pin mang tên Vibi khỏi serving, map logical model tới generic binding; giữ legacy decoder/qualification records. `provider-registry.ts`: route theo requirements, không provider business branch.
- `groq-provider.ts`: tái dùng adapter chung, capability metadata phân biệt strict JSON schema/JSON mode/tool calls/usage. Chỉ đổi tên module nếu cần cho comprehension/callers, không rename toàn repo chỉ để sạch tên.
- `ai-capability.service.ts`: generalize dispatch fence, candidate compatibility, route snapshot, pool IDs, pricing provenance và diagnostics; giữ certainty/idempotency/UNKNOWN. `vibi-research-authorization.ts`, qualification/runtime/profile schemas đọc logical ID + binding revision thay vì exact upstream literal; legacy manifests vẫn đọc được, không renew grant.
- `@lms/types`, `@lms/env-validator`, scripts/ENV templates, Learning profile decoder, BFF/model DTO/UI, unit/DB/E2E fixtures, runtime launcher và provider docs phải cùng thay đổi. Inventory `rg` toàn tracked source cho `VIBI|vibi|vibi.top|VB|deepseek-v4-flash`; phân loại active behavior, legacy reader, historical evidence. Không search/dump ignored secrets hoặc rewrite evidence cũ.
- Tracked coupling inventory còn có `scripts/development/dev-services.mjs`, `scripts/lib/runtime-environment.mjs`, `services/ai-service/.env.example`, AI `main.ts`, `runtime-bootstrap.ts`, `learning-research/{research-task,research-runner}.service.ts`, `qualification/{runner,vibi-qualification}.ts` và tests `research-v2-foundation`, policy, manager, adapter, qualification. Đây là callers/config bắt buộc của WP3, không chỉ rename ba ENV key ở policy.
- Không UPDATE historical `provider='vibi'` thành tên mới. New snapshot dùng gateway provenance và logical ID; old rows giữ provider/model/terms/price/account alias. Group mới có thể map historical DeepSeek rows nếu mapping chắc chắn, luôn giữ raw provenance drilldown; ambiguous → legacy/unknown.
- Quota capacity pools theo actual upstream account, không theo API key fingerprint/model label. Đổi key cùng account không reset pool. Gateway/account mới có capacity scope mới nhưng historical accounting, reservations và UNKNOWN vẫn ở account gốc, global accounting không reset. Hai URL cùng upstream quota phải khai báo shared scope, không tự nhân capacity.

## 5. Usage Overview và tinh gọn limits

AI owner aggregate trực tiếp `AiProviderRequest` + **tất cả** attempts trong range, không aggregate từ recent-page DTO. Query `from` inclusive / `to` exclusive UTC, default 7 ngày, tối đa 90 ngày cho interactive view; UI hiển thị timezone ICT và filter capability/model, group day/capability/logical model/gateway, allowlisted parameters. Validate range, pagination, bounded query/index trước khi tối ưu thêm materialized view.

Contract: logicalRequests, providerRequests, physicalGenerateAttempts, countTokenAttempts; inputTokens/outputTokens observed; usageKnownAttempts/usageUnknownAttempts; succeeded/failed/pending/unknown logical outcomes, successRate và denominator; asOf, range, coverage/incomplete. Một logical workflow có nhiều fallback requests phải được dedupe qua lineage; step success không là toàn workflow success. Provider success và product outcome là hai tỷ lệ riêng; dùng owner/task outcome read model existing, không query Learning DB trực tiếp.

Token sum chỉ cộng observed values, không cộng COUNT estimate vào GENERATE consumption, không double-count retry/settlement hoặc reasoning/cached tokens vốn là breakdown của total. Partial observation hiện known subtotal kèm coverage, không claim total đầy đủ. Empty known range = 0; missing usage/owner result = null/UNKNOWN. Success rate = terminal known successes / terminal known outcomes, hiện excluded pending/UNKNOWN và sample size; khi denominator 0 trả null. Provider cost không là headline theo yêu cầu mới; history/estimated-vs-reported/reservation vẫn đọc ở diagnostics có quyền. Không suy provider consumption thực tế từ estimated dollar=0; dùng actual calls/tokens/quota headers có timestamp và scope rõ.

| Mechanism | Disposition |
|---|---|
| AI credit/wallet, per-user token cap, daily chat/request quota, commercial actor/global spend ceilings | Không triển khai mới; bỏ enforcement/UI serving dư thừa sau caller inventory và regression. Không recreate Career daily tables đã drop. |
| Provider RPM/TPM/RPD/TPD, Retry-After, cooldown/backoff | Giữ: đó là upstream capacity, không NexEdu commercial quota. Đọc account scope thật, không reset bằng model/key switch. |
| Request max input/output, deadline, tool/iteration bounds, queue/concurrency | Giữ để finite execution/abuse safety; không gọi đây là per-user token allowance. |
| Central receipts, attempt reservations, settlement, UNKNOWN/recovery/idempotency | Giữ bền vững. Reservation accounting có thể tồn tại mà không impose commercial spending cap. |
| Evaluation grant call/token/$/time scope, Owner confirmation | Giữ riêng cho test/operator authorization; finite evaluation không thành daily end-user policy. |

Không thay `0` limit theo phỏng đoán (một số code có thể hiểu 0 là deny); thay admission bằng explicit policy mode typed. Với mỗi removal ghi caller và regression trước/sau, kiểm chứng không ảnh hưởng rate-limit/recovery, không xóa cột/tables lịch sử để giảm complexity.

## 6. Admin AI Agent UI proposal

Dùng current `/admin/ai`, AppShell/PageHeader, light blue-glass tokens và existing tabs/table/form/ConfirmDialog. Hierarchy đề xuất:

```text
AI Agent                       Trạng thái dữ liệu · Cập nhật
Tính năng | Quyền truy cập | Mô hình | Sử dụng
Tính năng: AI toàn hệ thống → từng chức năng → trạng thái cấu hình/khả dụng
Quyền: email + tìm kiếm → capabilities → thêm/sửa/thu hồi → audit receipt
Mô hình: chức năng/model role → model chính → fallback hợp lệ → xác nhận thay đổi
Sử dụng: khoảng ngày → request/tokens/success + coverage → bảng theo chức năng/model
```

Mỗi nhóm có một primary action; desktop table, mobile stacked rows với cùng reading/focus order, không sáu nguồn tải thất bại kéo sập cả trang. Giữ tasks/research/incidents/history qua detail links hoặc secondary drawer từ current UI, có legacy `?tab=` redirects; không xóa recovery controls để đơn giản hóa navigation.

UI tách enabled/configured/readiness/runtime health/execution outcome; không bật toggle khi backend write không có. Disable có impact preview: ngăn new work/next steps, không hủy call đã gửi; model switch cho new task. Hiện receipt/readback revision, stale edit 409, pending/empty/error/retry và input retention. Keyboard focus/trap/restore, labels, trạng thái loading announced, long Vietnamese text ở 375px và desktop. End-user chỉ thấy thông báo tiếng Việt an toàn, ví dụ “Tính năng này đang tạm ngừng. Bạn vẫn có thể xem yêu cầu đã lưu.” Diagnostics Admin chỉ typed/redacted theo quyền, không raw exception/provider payload/key.

## 7. Work packages và thứ tự triển khai

Mỗi WP: đọc source/callers/fixtures/export/config liên quan → viết regression fail → chạy chứng minh RED → sửa tối thiểu → targeted GREEN + relevant build → independent review. Không tự commit. Path mới dưới đây là đề xuất; ưu tiên colocate existing modules hơn tạo layer mới.

| WP | Deliverable, files/interfaces | Dependencies và gate |
|---|---|---|
| **WP0 Baseline + incident diagnosis** | Freeze registry snapshot và response trace Learning Assistant: Web route/hooks/BFF → Kong → AI health/capabilities/account Auth → admission → request/conversation/draft write/read. Dùng request/trace IDs, actor/status/verification redacted, code/status và failing dependency; compare Admin với stable Learner. Inventory every capability/ENV restriction, owner guard và active limit. Tái dùng Unified §24 isolation regressions. | First; không provider call để tải readiness. Reproduction có thể provider-off chỉ chứng minh boundary tương ứng. Nếu cần LIVE để tái hiện send, xin finite grant ở WP7, không tự mở. Output root cause confirmed/hypothesis + exact regression case, không sửa theo suy đoán. |
| **WP1 Canonical access** | Auth Prisma forward migration + owner access service/controller; extend internal agent-account DTO/client, `packages/types`; Admin capabilities grants cho `ai.access.manage`; update AI/Companion/Research/Operator/Career/owner checks và BFF route guards đúng matrix. `assertActive` vẫn kiểm status/email; thêm centralized capability decision thay role shortcut. | WP0; tests credentials/OAuth/cross-owner, full grant CRUD, pending/bind/revoke, current account và Admin eligibility ở mọi caller. Scope không đổi Admin login ENV. |
| **WP2 Durable feature/model config** | AI schema forward migration, typed config/revision service trong `capabilities`, `admin-ai.controller.ts` write/read DTOs và authorization, manager registry/fence consumes snapshot; Auth capability keys `ai.features.manage`, `ai.models.manage`. | WP0/1; deny at backend + worker, race/queued/in-flight/restart tests, immutable audit + idempotency. Chưa đổi model defaults. |
| **WP3 Generic DeepSeek binding** | Policy/registry/shared adapter/manager + authorization/qualification compatibility; env validator/templates/launchers/docs. Bind logical ID/gateway/upstream ID; full canonical tuple / legacy alias loader. Reuse existing adapter tests. | WP1/2; portability contract, private-data deny và preserved original UNKNOWN/accounting. New gateway qualification không được tự cấp. |
| **WP4 Career Roadmap model role** | Learning Career service/controller + existing My Roadmap proposal pipeline, AI purpose/operation contract và profile decoder; add `ROADMAP_GENERATION` discriminator within existing Career capability. Explicitly keep analysis/matching operation defaults Groq. Input is reviewed canonical gap/role/skill snapshot + user constraints; DeepSeek outputs proposal only; owner validates IDs/revisions. | WP3; pin DeepSeek role, grant/consent/export checks; deterministic/non-AI baseline còn dùng được khi AI unavailable. Admin native create requires owner-supported actor validation, preview/confirmation/readback. Không fake model-generated output. |
| **WP5 Accounting + limits simplification** | Extend existing `/api/admin/usage` aggregate contract (preserve paged journal via explicit view), AI schema indexes only if query needs; `AiCapabilityService` spend admission mode + provider capacity/receipt rules; UI DTO formatting null-safe. | WP0/2/3; paired fixture aggregate against every raw request/attempt; no journal loss/reset; tests limit removal không bỏ abuse or UNKNOWN safeguards. |
| **WP6 Four-group Dashboard + incident fix completion** | Current AI page, `actions/admin/ops.ts`, existing admin API client/BFF/Kong mappings, forms/drawers/tests. Grant/config/model writes use owner APIs. Feature unavailable UX ở Companion/Research/Career. Complete minimal WP0 root-cause fix + persistence/readback. | WP1–5; browser CRUD/feature/model/range workflows; narrow/desktop accessibility. No credential/endpoint editor. |
| **WP7 Evaluation + integrated qualification** | Reuse `qualification/{corpus,runner,groq-benchmark,research-study,wp-r4-study}.ts`, Learning `career:holdout`, existing database tests và browser tests. Baseline/candidate compare, bounded pricing-agnostic pilot below, then PO UAT. | Technical offline → real backend integration → browser → approved LIVE → independent review. Không claim human quality/UAT từ synthetic. |

Critical order: WP0 → WP1 → WP2 → WP3 → WP4 → WP5 → WP6 → WP7. Có thể chuẩn bị corpus trong WP0, không tuning trước freeze gold/baseline. Không cần dựng worktree/DB/stack thứ hai. Implementation phải cập nhật source authority/docs trong cùng WP chứa contract change, không sửa lịch sử closure để làm PASS.

WP4 interface quyết định: nếu WP0 xác nhận không có generation endpoint riêng, thêm `POST /api/roadmap-intelligence/generate-roadmap` ở Career controller hiện có, request gồm requestId, reviewed analysis/match snapshot + fingerprint, user constraints và consent. Learning không tin canonical IDs/rank/ownership do browser gửi: load catalog và validate snapshot lại, bind actor/hash; mismatch trả stale-review để user rà soát. AI request giữ purpose `career-intelligence`, thêm operation enum `ANALYSIS | ROADMAP_GENERATION` có default legacy ANALYSIS. Internal caller scope phải cho phép đúng operation; không cho browser tự gán operation để né restricted access. Candidate output `{title, skills, careerDraft}` dùng `CareerSkillSelection` và `careerNativeDraftSchema` hiện có, validator kiểm subset/freshness trước khi chuyển tới `POST /api/my-roadmaps/preview`; `POST /api/my-roadmaps` vẫn là sole owner save sau xác nhận, không gọi tự động từ inference. Request replay dùng original requestId/hash và existing manager receipt; khác payload cùng ID trả conflict, không tạo parallel generation subsystem.

Execution checklist để theo dõi trong chính plan, chỉ tick khi có evidence của WP tương ứng:

- [ ] WP0 baseline/incident/caller inventory và locked corpus.
- [ ] WP1 canonical identity + allowlist + Admin full-path eligibility.
- [ ] WP2 config/audit/dispatch enforcement và single global-setting owner.
- [ ] WP3 portability + compatibility + historical recovery protections.
- [ ] WP4 DeepSeek Career generation role, preview/confirmation/readback.
- [ ] WP5 actual usage aggregates + commercial-limit removal regression.
- [ ] WP6 four-group Dashboard và Learning Assistant incident closure.
- [ ] WP7 offline/integration/browser, approved LIVE riêng, independent review và PO UAT disposition.

## 8. Baseline-versus-candidate quality evaluation

Reuse [quality research](../ai-agent/research/LLM-MODEL-QUALITY-EVALUATION.md), Unified §23, Learning [holdout v3](../../services/learning-service/test/career-intelligence/fixtures/career-intelligence-holdout-v3.json) và qualification harness. Freeze hashes cho source/config/prompt/schema/corpus/source snapshots; adjudicate CV gold Role/Skill/Item khác nhau trước tuning. Không tune trên holdout; tách development cases, locked holdout và adversarial cases. Baseline và candidate cùng input/owner state/time/source evidence; đổi thứ tự chạy, blind reviewer với provider label, report numerator/denominator thay percentage đơn lẻ.

| Nhóm | Baseline / candidate và ca bắt buộc | Metric + acceptance đề xuất |
|---|---|---|
| Career | Baseline generation hiện hành (deterministic/owner flow hoặc Groq nếu trace chứng minh có call) vs DeepSeek chỉ cho generation; CV-only/JD-only/combined, negation, duplicate skills, ambiguous seniority, canonical mismatch, Vietnamese, PII/redaction. Analysis/matching gold không đổi theo candidate output. | Chấm mù proposal 1–5: lựa chọn Item từ validated gaps, prerequisite/order, time budget, constraint adherence, coverage và personalization; cùng canonical input snapshot giữa hai arms. Canonical IDs hợp lệ 100%, không vi phạm constraint bắt buộc, owner preview/save/reload đúng; mean rubric không thấp hơn baseline, report raw case verdicts và confidence limitations. Riêng analysis/matching regression giữ Skill/Item precision/recall/F1 và role rank/top-k trên holdout độc lập, không giảm >2 điểm phần trăm, không dùng metrics đó thay generation rubric. Các ngưỡng mới là proposal cho PO, không đổi historical accepted gates. |
| Learning Assistant | Giữ Groq; candidate là prompt/context/retrieval delta. Multi-turn referent, 2 conversations, selected roadmap/lesson, stale source, unanswered question, research handoff, Operator create/refine/title-only edit và deny cross-owner. | Grounded supported claims/citation refs, relevance/personalization blind 1–5; valid schema ≥ baseline, exact target/action/ownership/confirmation 100% trên corpus. Không invented ref hoặc success trước receipt/readback. |
| Research Advisor | DeepSeek baseline roles vs same-model prompt/context/orchestration delta; no-seed goal, version-bound docs, comparison with unavailable pricing, low-source coverage, source failure, injection, conflicting evidence, long PDF/Unicode. | Citation existence + entailment, official/version grounding, coverage verified claims, unsupported comparisons, schema validation, report/PDF semantic consistency. Critical fabricated citation/version/owner effect = 0. Incomplete phải tự nhận limitations, không được nâng COMPLETE để tăng success. |

Tất cả nhóm ghi latency p50/p95, queue/provider/source/validation time tách biệt, timeout/429/503 rate, fallback useful completion, physical calls, input/output/cached/reasoning evidence và upstream provider consumption thực tế. Sample nhỏ báo raw timings/range, không claim population p95/SLO. Functional failures tính vào denominator; quality scoring không chỉ chọn successful outputs. Gate security/owner/citation/schema critical ưu tiên hơn điểm trung bình. Candidate chỉ promote khi không có critical regression, chất lượng không kém baseline và consumption/latency hợp lý; chưa đủ mẫu → giữ baseline, không giả kết luận tốt hơn.

Tối ưu theo evidence, mỗi lần một delta: (1) bỏ prompt/schema lặp, giữ active constraints và recent turns; (2) retrieval theo canonical refs/version/access, deterministic selection/compact context trước tăng tokens; (3) Research dedup excerpts, claim→evidence matrix, ưu tiên versioned official source, chưa đủ evidence thì partial; (4) schema validator và bounded repair chỉ khi đã biết NOT_SENT/settled và có allowance, không retry vô hạn; (5) route model theo role/requirements đã qualified, không thay model để che prompt/retrieval lỗi. Giữ LangGraph/checkpoint, Owner commands và UI isolation đã hoạt động; không refactor framework trong quality WP.

### 8.1 LIVE evaluation — pricing-agnostic, bounded execution

PO authorize representative evaluation trên provider/model đã cấu hình. Không xác minh Free/Paid Tier, giá $0, remaining credits/commercial quota trước dispatch. Không mua credits/đăng ký billing/thay credential. Giữ credentials/configured route, access/consent/data-export, protocol compatibility và provider rate-limit/error handling.

Dùng phạm vi kỹ thuật một đợt test: 24 giờ, concurrency 1, tối đa 60 physical calls, 100.000 input / 40.000 output tokens; Career 16, Learning 16, Research 24, gateway portability 4. Đây là safety bounds, không commercial/user quota. Bind exact cases/hashes, stable Development actors, account/model/profile, synthetic/public data trong existing manifest. COUNT/GENERATE/retry/tool-triggered physical calls đều đếm, không reset meter. Không pricing eligibility hoặc dollar gate.

Stop tại UNKNOWN, wrong account/actor/model, privacy/export mismatch, owner uncertainty hoặc execution bound/deadline. Giữ accounting/reservations và original requests; không replay qua gateway khác. Native effects cần exact trusted confirmation; mặc định evaluation preview-only. Gateway B LIVE chỉ khi đã có cấu hình/credential/quyền hợp lệ; không fake contract test thành LIVE acceptance. Không coi pricing/Free Tier là blocker. Production/human UAT giữ riêng.

## 9. Verification matrix và evidence gates

Tất cả dòng dưới là **PLANNED / NOT RUN** trong task này. Unit mock dùng cho regression/fault injection; integration/E2E phải dùng current Development owners thật, không SQLite/in-memory DB/stack khác. Trước DB mutations chạy `scripts/assert-development-env.mjs --service <owner> --connect`, wrapper và verified test process target theo policy. Fixture ghi exact IDs, không cleanup receipts/UNKNOWN/audit/history.

| ID | Verification | Cấp / assertions quyết định |
|---|---|---|
| V01 | Allowlist CRUD | Unit + Auth DB integration + Browser: add/edit/revoke, normalized duplicate, pending account, unsupported capability, empty set, CAS 409, double submit receipt, audit atomic; non-Admin/thiếu `ai.access.manage` deny; self-grant/alias/pending bind vào grant creator deny, second authorized Admin grant thành công, bootstrap owner receipt và self-revoke hợp lệ. |
| V02 | Admin eligibility | Auth/AI/Learning API integration: ACTIVE verified Admin có grant được dùng từng capability; no grant/disabled/suspended/unverified deny. Không đổi role; Admin không đọc task/attachment/roadmap của Learner. |
| V03 | Credentials + Google | Auth integration/E2E: linked Google và password cùng canonical actor/grants; unlinked existing email giữ conflict/reauth link; providerSubject mismatch, email change/reuse/revoke không chuyển grant. Không export auth state. |
| V04 | Learning Assistant incident | Browser network + BFF/Kong/API/DB readback: capabilities load, valid submit lưu một conversation/turn/draft, reload giữ đúng owner; dependency down/recover, schema/consent mismatch và expired session không mất input hoặc success giả. Root-cause regression từ WP0 bắt buộc. |
| V05 | Feature enable/disable | Real owner/worker integration: global/từng feature deny trước dispatch; race commit vs claim; queued, running in-flight, next step, Redis disconnect/restart; audit/readback config bền vững, history/cancel/reconcile còn đúng quyền. Health không auto-disable. |
| V06 | Model switching | API + DB + browser: chỉ qualified compatible options; wrong tool/schema/context/data rights deny, stale revision/conflict; new task dùng config mới, old task pin, receipts/provenance giữ đúng. CV analysis/matching không đổi khi generation chuyển DeepSeek. |
| V07 | Gateway portability — deterministic contract | Existing adapter/manager tests với injected local OpenAI-compatible HTTP endpoint A rồi B, B có URL và upstream model ID khác. Egress deny mọi provider thật. Đổi tuple config, cùng logical DeepSeek ID/capability payload; PLAN/ANALYZE/SYNTH và Career proposal schemas pass; timeout/429/503/malformed JSON/missing usage/redirect/auth header isolation. Serving validation vẫn chặn loopback; test transport injection không thành production bypass. **Đây là contract/fault test, không real-provider PASS.** |
| V08 | Gateway portability — real acceptance | Sau grant: endpoint B thật tương thích và được phép theo current config/data rights, đổi key/base/upstream ID bằng configuration, không sửa Career/Research code; đi full serving path, reload result + accounting. Assert A history unchanged, B provenance mới, no quota/accounting reset, no replay A UNKNOWN. Nếu B chưa có cấu hình/quyền phù hợp → NOT VERIFIED LIVE, không dùng fake B để đóng acceptance. |
| V09 | Config compatibility + rollback | Unit/real process config load: canonical-only, legacy-only, incomplete/conflicting tuples, slash, missing secret, invalid endpoint; restart/reload binding, pin old in-flight; rollback binary/config không xóa new rows, legacy history còn đọc. |
| V10 | Usage aggregation | DB integration fixtures nhiều ngày/capabilities/models/gateways/fallback/COUNT/retries, partial/null/UNKNOWN, >3 attempts và >50 requests; exact raw ledger reconciliation, UTC range boundary/ICT display, empty range vs missing evidence, denominator correctness, no double-count, no Number(null)=0. |
| V11 | Recovery/concurrency/abuse | Real Redis/DB/worker/broker: provider 429/backoff, known-not-sent fallback eligible/denied, SENT/UNKNOWN preserved, settlement duplicates, lease expiry/late result fencing, original lookup, atomic idempotency. No per-user daily cap; request/time/tool/concurrency protection còn hiệu lực. |
| V12 | Backend integration | Actual BFF/Kong/Auth/AI/Learning boundaries, signed internal auth, forged identity headers, invalid body, stale consent/profile, denied owner command, receipt/readback. Admin settings mutation không tạo provider probe. |
| V13 | Browser E2E | Admin four groups CRUD/filter/switch/off/on, reload/deep link/legacy tabs, keyboard dialog focus/error retention; Learner/Admin Companion/Research/Career, desktop 1280×800 + mobile 375×812, safe messages, no credentials/raw backend diagnostics/console leak. |
| V14 | Quality | Frozen baseline/candidate rubric §8 + approved finite LIVE §8.1, coverage/latency/calls/tokens per case. Wrong owner/action/critical fabricated citation = fail regardless average score. PO usefulness/UAT = HUMAN VALIDATION PENDING đến khi PO review. |

Reuse command entry points ở thời điểm triển khai (không chạy ở lượt plan):

- `pnpm --filter @lms/ai-service test -- test/agent-core/policies/ai-policy.test.ts test/capabilities/ai-capability.service.test.ts test/learning-research/vibi-research-routing.test.ts` và existing auth/qualification/adapter regressions cùng WP; không xóa legacy tests để tên mới pass.
- `pnpm --filter @lms/learning-service career:holdout` sau xác minh CLI flags/fixture mode để không tự gọi LIVE; harness phải pin no-provider/replay hoặc approved grant tương ứng.
- `pnpm --filter @lms/auth-service test`, AI database targeted tests và Web targeted Vitest theo files thật từng WP; integration command cần explicit verified target/fixtures trước chạy.
- Affected packages typecheck/build; regression Playwright dùng MCP và existing `@playwright/test` suites. Báo commands/exit/tests run/skipped, target/config revision và evidence boundaries, không ghi PASS toàn hệ thống từ targeted tests.

## 10. Migration, rollout, rollback và risks

Additive forward migrations chỉ ở Auth/AI owners: grants/audit/config/revisions và necessary indexes. Không rollback bằng drop/reseed; không đổi sáu DB boundary. Backfill configuration từ redacted verified current deployment snapshot, preserving enabled/disabled và model baseline; import legacy access chỉ khi đã chứng minh grant authority, không auto-allow mọi ENV Admin. Bootstrap capability-manager permissions qua existing Auth grant mechanism có audit; không mở public endpoint để tự cấp quyền. PO chọn first operational Admin/grants bằng owner command ở giai đoạn triển khai.

Rollout: contract compatibility readers → additive schema → Auth grants + AI config đọc/shadow deny comparisons không dispatch → manager fence enforcement → Dashboard write → portability → Career generation candidate → evaluation → promote từng lane. Không tắt baseline đang hoạt động để benchmark. Model/feature writes chỉ xuất hiện sau backend enforcement; stale builds không được ghi config revision mới.

Rollback: dùng audited CAS revision khôi phục model/feature binding trước đó cho **new work**; legacy binary cần compatibility reader nếu new snapshots không đọc được, kiểm trước rollout. DB rows/history/reservations giữ nguyên. Gateway rollback giữ original IDs/route của task đang chạy và UNKNOWN; không di chuyển/replay sang gateway cũ. Nếu privacy terms thay đổi, rollback config không revive consent; lấy consent hợp lệ trước dispatch. Feature rollback không override emergency HOLD.

| Risk | Mitigation / owner |
|---|---|
| Admin role mở ở AI nhưng Learning owner vẫn Learner-only | WP0 caller/owner inventory + V02/V12 full path; bổ sung policy riêng tại owner, không role impersonation. |
| Email grant hijack/recycle/stale session | Auth canonical binding, verified exact email, current-account check, reauth linking và explicit regrant sau email change. |
| Access revoked nhưng stale cache/worker vẫn dispatch | Fresh decision + authoritative config fence, documented cutoff/in-flight semantics, V05 race/restart test. |
| Gateway wire-compatible nhưng thiếu schema/tools/privacy | Registry metadata qualification và local validator; consent/export gate, fail closed unsupported; compatibility không chứng minh quality. |
| Missing usage bị biến thành zero hoặc success inflated | Nullable/coverage/denominator contract, aggregate whole journal, preserve unknowns. |
| Bỏ spend gate kéo theo bỏ accounting/abuse | Separate admission mode, retain reservations and workflow/provider capacity bounds; V10/V11. |
| Career generation đổi cả analysis/matching hoặc hallucinate canonical IDs | Operation discriminator và owner validator, fixed holdout + request-purpose routing tests. |
| Gateway B chưa cấu hình hoặc provider unavailable | Hoàn tất offline contract tests; LIVE portability NOT VERIFIED đến khi có configured endpoint/quyền hợp lệ; không tự mua credit hoặc đổi credential. |

## 11. Review focus, nguồn nghiên cứu và completion gates

Năm failure modes reviewer phải kiểm cụ thể: (1) email reuse/Google unlinked account nhận grant sai; (2) Research hoặc DeepSeek fallback né allowlist; (3) queued step qua stale worker sau disable; (4) gateway switch reset accounting hoặc replay UNKNOWN; (5) usage samples/null bị báo thành aggregate/zero. Các ca tương ứng đã nằm V01/V03, V06/V11, V05, V08/V09, V10.

Nguồn chính thức đã tra cứu 2026-11-28: [DeepSeek API format/base URL](https://api-docs.deepseek.com/quick_start/agent_integrations/) hỗ trợ OpenAI-compatible format; [Groq API reference](https://console.groq.com/docs/api-reference) và [rate limits](https://console.groq.com/docs/rate-limits) cho Chat Completions/capacity behavior. Đây là cơ sở dùng adapter sẵn có, **không** chứng minh gateway B tương thích đầy đủ, V4 Flash entitlement, giá miễn phí, privacy hay quota của tài khoản NexEdu. Các facts đó cần qualification theo actual account trong triển khai; không thêm SDK hoặc suy token limits từ trang công khai vào runtime.

Plan gate: source-backed AS-IS, explicit unknowns, TO-BE contracts, ordered WPs, migration/rollback và V01–V14 đầy đủ; independent review xử lý findings trước bàn giao. Implementation gate: PO duyệt plan và scope triển khai. LIVE gate: bounded LIVE manifest/data rights, không suy từ approval plan. Development acceptance và production launch giữ riêng; PO UAT/human quality không được tự đánh PASS.

**Independent review — 2026-11-28:** hai subagent audit access/provider chỉ đọc source; một reviewer độc lập **GPT-6 Luna High** (`gpt-6-luna`, reasoning high) đọc plan và đối chiếu source/authority. Reviewer yêu cầu sửa Career generation quality gate (không dùng extraction F1 làm thước đo proposal) và làm rõ self-grant theo Admin Plan. Đã xử lý tại §8 rubric generation riêng, §3.2 actor separation/pending-bind/bootstrap và V01 regression. Parent đã tự đối chiếu các sửa đổi và kiểm local source links/UTF-8/WP0–WP7/V01–V14. Đây là hoàn thành review tài liệu với findings đã được xử lý, không là runtime/LIVE acceptance hoặc PO approval.


## 12. Implementation checkpoint — 2026-11-28

- WP0/WP1 IN PROGRESS; policy/current tree đã đọc lại, Auth access đang triển khai.
- Ruling: dùng checkout/branch binhdevk4 hiện tại, không worktree/DB/stack thứ hai; không commit.
- Ruling: execution call/token/time bounds không phải commercial quota. Pricing không là eligibility gate.
- Master Plan đã được PO phê duyệt; earlier plan-only/evidence statements là lịch sử.

- WP0 runtime CONFIRMED: authenticated Admin capabilities Companion/Research qua Web/BFF/Kong trả 403 từ Learning `active-account.guard.ts` (raw Learner-only message); AI `AgentAccountClient` và `validRole` là downstream guards cũng cần sửa.
- AI governance additive schema + explicit runtime grants đã deploy trên verified Development AI DB; no reset/data deletion. Unit tests 11 PASS; PostgreSQL transaction integration 1 PASS (config/audit/readback/idempotency, rollback fixture).
- Real integration đã bắt và sửa thiếu runtime table ACL, và PrismaPg advisory lock void deserialization (`$executeRaw` dùng cho lock). Manager/worker wiring, UI và LIVE còn pending.

### 12.1 Verification checkpoint — implementation remains open

- Auth regression: 304 PASS; Web: 137 files / 661 PASS. TypeScript/build Auth, shared types/common, Learning and AI passed at the current checkpoints; later changes require focused retest.
- Real PostgreSQL transaction-only checks: Auth allowlist create/edit/bind/revoke/audit/idempotency PASS; AI config/CAS/audit/idempotency and complete-journal aggregation PASS (3 cases), including transcription missingness and Career generation attribution. No reset/rebuild/reseed or historical record deletion.
- Independent review found and fixed downstream Learning Owner Admin eligibility, Companion provider provenance and the isolated AI reauthentication boundary. Companion focused suites: 143 PASS. Latest full AI run still contains legacy-contract failures under remediation; full Learning regression is being diagnosed. WP7 is not closed.
- Real Browser Usage Overview reads historical accounting successfully, shows unknown token coverage without zero substitution, and preserves raw historical model provenance. This is not a new provider quality score.
- Initial read-only identity snapshot found no verified Development test accounts. PO subsequently explicitly attested these existing Development identities as verified (2026-11-28 conversation). Record that attestation through Auth for the exact two stable Admin identities and canonical Learner; preserve ACTIVE, canonical identity, audit and capability checks. This authorizes fixture verification state only, not a runtime email-verification bypass or changes to unrelated accounts.
- API role deployment alone does not prove queued execution. Verify the existing Development worker/dispatcher topology and task recovery before closing the Learning Assistant incident. No SENT/UNKNOWN cross-provider replay, billing, credentials or production actions authorized by this checkpoint.

### 12.2 PO STOP — 2026-11-28

PO yêu cầu báo cáo vào docs rồi dừng, không sửa/kiểm thử tiếp. **WP0–WP7 chưa nghiệm thu hoàn tất.** Báo cáo trạng thái, nguyên nhân kéo dài, findings đang mở, source/build/runtime và dữ liệu bàn giao nằm tại [AI Governance — Stop Handoff](../evidence/AI-GOVERNANCE-IMPLEMENTATION-STOP-HANDOFF.md). Các checkpoint trước chỉ là lịch sử, không thay trạng thái PARTIAL/STOP này. Không tự tiếp tục LIVE, fix/retest hoặc restart từ danh sách bàn giao.

</details>
