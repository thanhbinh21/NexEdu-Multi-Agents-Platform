# NexEdu — Creator Experience & Commerce Lifecycle Master Implementation Plan

> **CURRENT PO AUTHORIZATION — FULL CREATOR COMPLETION.** PO mở triển khai CB1–CB6 với D1–D4, trên checkout Development hiện tại. Giữ công việc Gemini, dữ liệu được bảo vệ và giới hạn provider. Lượt này không reset/reseed, đổi credentials, chạy SePay Test Mode mới khi chưa có quyền tương ứng, thao tác tiền thật, deploy, commit hoặc push. Các ghi chú audit-only bên dưới là lịch sử của lượt trước.

> **HISTORICAL PO SCOPE — 28/11/2026, audit sau handoff.** Creator có đúng **một loại sản phẩm công khai: Khóa học**. Content là thành phần authoring riêng của Creator. [§13–§18](#creator-completion-planning) ghi baseline và quyết định D1–D4, ưu tiên hơn mô hình Content + Path ở §§1–11. Kết quả triển khai sau khi PO phê duyệt được ghi tại §19.

> **HISTORICAL PO AUTHORIZED IMPLEMENTATION — 28/11/2026, before stop/handoff.** PO approved all 14 WPs, 22 findings, V01–V28, autonomous technical decisions, independent security review and SePay Test Mode configuration/simulation. This historical amendment is superseded for continuation by §12.4 and the current audit-only scope above. No real money/Live configuration/new credential/production/reset/reseed/commit/push authority is granted. Original source worktree `C:/Users/iambi/.codex/worktrees/d719/nexedu`, branch `codex/creator-commerce-lifecycle`, shared the one existing Development environment; integration/cleanup receipt is in the handoff. Preserve concurrent AI dirty changes in `F:/khoaluan_final/nexedu`.

> **For agentic workers:** Triển khai theo CB1–CB6, D1–D4 và quyền Development ở banner đầu. Giữ TDD, kiểm chứng độc lập và các giới hạn môi trường. Dùng checkpoint §12.4 để tái sử dụng bằng chứng lịch sử.

**Goal:** Hoàn thiện hành trình khám phá, gia nhập, biên soạn, vận hành và kinh doanh của Creator; chứng minh quyền học và nghĩa vụ tài chính nhất quán từ publication đến payout.

**Architecture:** Giữ sáu owner services: Auth, Catalog, Learning, Payment, Platform và AI. Web là client, gọi owner API qua Kong. Redesign Public/Studio trên design system hiện có; sửa contract và truy vấn tại owner, giữ immutable publication, enrollment pinning và transactional outbox. SePay signed webhook tiếp tục là authority duy nhất xác nhận thành công đơn trả phí.

**Tech Stack:** Next.js/React, Tailwind và NexEdu UI components; NestJS, Prisma/PostgreSQL, Kafka, Redis, Platform Media/Notification; SePay Test Mode. Không đề xuất dependency hoặc service mới.

**Spec:** [Brief và giới hạn được giao](#1-brief-authority-và-ranh-giới), [Master Product Plan](MASTER-PRODUCT-PLAN.md), [Service Ownership](../architecture/SERVICE-OWNERSHIP.md), ADR-004/006–009/011.

**Trạng thái:** `AUDIT + RESEARCH + IMPLEMENTATION PLANNING`; lập ngày **28/11/2026 ICT**. Baseline checkout `e0369d1855eac96157150b8d6b4e02b01895b00e` cùng working tree hiện hữu. Đây là **Master Plan 2 độc lập** với [AI Access Governance & Quality Improvement Plan](NEXEDU-AI-ACCESS-GOVERNANCE-AND-QUALITY-IMPROVEMENT-MASTER-PLAN.md).

## 1. Brief, authority và ranh giới

### 1.1 Kết quả cần đạt

- Guest/Learner tìm được Creator và Content/Path phù hợp, hiểu tác giả, giá, phạm vi và thứ tự học, đi tiếp/đi ngược không mất ngữ cảnh.
- Ứng viên cung cấp hồ sơ chuyên môn, được Admin xử lý, xác thực lời mời và kích hoạt identity Creator đúng contract; Creator ACTIVE sử dụng Studio trọn vẹn.
- Creator biên soạn Content/Course/Skill và Path, quản lý media, assessment, học viên, Q&A, reviews, analytics, hỗ trợ, hồ sơ và tiền; control hiển thị phải có owner flow hoạt động.
- Free/paid Course và Creator Path chạy đúng từ discovery, checkout, SePay, Payment, Learning đến earning, refund, reconciliation và payout. Số liệu có owner, kỳ tính, đơn vị và trạng thái dữ liệu rõ ràng.
- Cho phép redesign toàn bộ composition, navigation, Dashboard, bảng và detail workflow khi giúp hoàn thành các việc trên; không thay thương hiệu hoặc mô hình thương mại.

### 1.2 Authority đã đối chiếu

| Nguồn | Quyết định áp dụng trong plan |
|---|---|
| [AGENT-POLICY](../../AGENT-POLICY.md) | Scope audit/doc hiện tại; Development target guards, data preservation, disclosure, evidence và Git boundaries. Không reset/rebuild/reseed DB, không commit/push/deploy. |
| [Master Product Plan](MASTER-PRODUCT-PLAN.md), amendments đầu tài liệu và §3 | Canonical Roadmap/Item và học miễn phí giữ vị trí chính. Creator Content/Paths là lựa chọn bổ sung. Amendment 17/11 về Path self-publish thắng câu cũ “Path mới cần review” trong body. |
| [Service Ownership](../architecture/SERVICE-OWNERSHIP.md), [Database Master Plan, checkpoint 28/11](NEXEDU-DATABASE-ARCHITECTURE-AND-DATA-LIFECYCLE-MASTER-PLAN.md#phase-3-development-closure-continuation--2026-11-28) | Sáu owner hiện hành; Catalog ở `catalog-service`/Docker PostgreSQL, Platform gộp Media/Notification. Không dùng đường dẫn service đã retire làm implementation anchor. Các DB/recovery artifacts hiện hữu được giữ nguyên. |
| [Guest/Learner UX Plan](../superpowers/plans/2026-11-25-nexedu-v1-2-guest-learner-ux-redesign-plan.md), Master §R7 checkpoint 26/11 | Reuse Public shell, reader, return intent, design tokens, dialogs và các flow đã nghiệm thu. Finding lịch sử phải kiểm lại source; ví dụ Path search hiện không còn `take` trước `q`, nhưng vẫn tìm trong bộ dữ liệu toàn bộ bằng JS. |
| [Admin Master Plan](NEXEDU-ADMIN-DASHBOARD-MASTER-IMPLEMENTATION-PLAN.md), §§10–11 | Latest remediation và completion reports supersede phần §9 cũ. Reuse capability, reauthentication, masked bank reveal, dual control, policy approval và payout transfer attempt. Không mở lại mọi finding lịch sử. Gap mới từ source vẫn được ghi tại §4. |
| [Payment Architecture](../architecture/NEXEDU-PAYMENT-FLOW.md), [ADR-004](../decisions/ADR-004-payment-model-reframing-reconciliation.md), [ADR-011](../decisions/ADR-011-sepay-and-google-oauth-boundaries.md) | Operational Order + append-only events/receipts, atomic Payment transaction/outbox, fulfillment bất đồng bộ. API token, redirect, UI polling và reconciliation import không tự complete đơn. |
| [ADR-006](../decisions/ADR-006-course-versioning-and-publish-command.md), [ADR-007](../decisions/ADR-007-enrollment-pinning-and-learner-evidence.md) | Sole publish command; immutable CourseVersion/LessonVersion, pinned enrollment/order, append-only evidence. Không repin người đã mua khi Creator sửa bài hoặc publish lại. |
| [ADR-008](../decisions/ADR-008-assessment-lifecycle-and-grading-engine.md), [ADR-009](../decisions/ADR-009-completion-decision-certificate-media-contracts.md) | Assessment version/attempt/grade thuộc Learning; CompletionDecision/certificate không suy từ phần trăm hoặc tự kiểm tra. Canonical asset refs; caption chỉ approved verbatim. Transcript optional theo amendment, không dựng lại publish gate bắt buộc transcript. |
| [Agent Standards](../ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md), [Unified latest checkpoint](../ai-agent/AGENT-1-UNIFIED-MVP-STABILIZATION-PLAN.md) | Chỉ để giữ shared boundaries: Creator assistance hiện hữu là dependency, AI không quyết định publish, grading, tiền hoặc entitlement. Không đổi model routing, grants, quota, provider configuration hay AI architecture. |

Một số tài liệu kỹ thuật còn link `course-service`, `media-service`, `notification-service` đã đổi vị trí. Source hiện hành và owner map thắng đường dẫn lịch sử; WP0 cập nhật link thuộc handoff Creator/Commerce, không viết lại lịch sử acceptance. ADR-004 mô tả manual payout cũ phải đọc cùng contract mới trong Admin Plan/source, đặc biệt approval khác settlement.

### 1.3 Global constraints

1. Hiện tại **chỉ audit/research/plan và chuẩn bị browser/Test Mode prerequisites**. Chưa sửa product code, schema, ENV, dashboard webhook hoặc tạo giao dịch.
2. Không reset/rebuild/reseed Development databases; không phục dựng legacy product slices đã retire; không xóa orders, receipts, ledger, evidence, manifests hoặc recovery artifacts.
3. Implementation tương lai dùng đúng Development stack hiện có; schema change nếu thật sự cần phải additive/forward, có target guard và compatibility/recovery review riêng.
4. Client qua Kong; actor từ JWT/Gateway, owner kiểm resource/capability/account/credential. `/internal/*` có secret và caller scopes; không đọc DB owner khác.
5. Creator identity riêng: Learner có thể nộp hồ sơ bằng email chưa đăng ký khác, không đổi role trên Learner identity và không mất lịch sử học. Admin approval phát invite/allowlist; activation mới cấp credential, không vòng duyệt thứ hai.
6. Creator account và credential ACTIVE mới được author/publish. Path self-publish sau readiness/ownership/revision; Admin hậu kiểm. Creator archive và Admin hide là hai trạng thái độc lập; republish không tự bỏ hide.
7. Giữ published versions, purchased snapshots, path mode/order, enrollment pins và assessment/evidence. Hide/sale-pause chặn khám phá/mua mới theo contract, không tự thu hồi quyền đã có.
8. Chỉ signed SePay webhook complete **paid order**; free enrollment/zero-charge Path đi owner flow miễn phí. Không gọi synthetic callback là provider E2E.
9. Không tiền thật, tài khoản nhận tiền Production, billing, key creation/rotation hoặc permission changes. Credentials mới và thao tác ngoài Test Mode cần quyền riêng. Không bỏ HMAC hoặc public toàn internal stack.
10. UI tiếng Việt an toàn, lỗi có cách phục hồi; không raw exception/provider message, nội bộ readiness, SQL, secret hoặc PII trong UI/log/evidence. `0` chỉ khi owner chứng minh zero.
11. Giữ baseline functions độc lập đang hoạt động. Không xóa reviews, assessment, historical authoring hay access để giảm scope hoặc đạt PASS.

### 1.4 Cách đọc bằng chứng

`S` = source hiện tại đã đọc; `R` = quan sát runtime read-only trong lượt này; `H` = evidence được tài liệu cũ báo cáo; `U` = chưa kiểm chứng. “Source có guard” không đồng nghĩa guard đã PASS real integration. Không chạy direct DB audit query, role mutation, publication, order, callback, payout hoặc full E2E trong lượt này. Public HTTP reads vẫn chạy owner database queries theo service code; không có before/after DB fingerprint để khẳng định không có server-side logging/lazy-read effects.

Audit độc lập gồm Public UI/UX, Studio, Payment/Commerce và backend/data/security bằng **`gpt-6-luna`, High**; đây là model khả dụng thay cho exact label “GPT-6 Luna High” không có trong danh sách. Root đối chiếu findings với source, latest amendments và một số Public runtime reads. Không coi báo cáo subagent là runtime evidence.

## 2. AS-IS: ownership, pages và workflows

### 2.1 Owner/data contract map

| Owner | Authoritative records/commands trong phạm vi | Projection hoặc consumer cần kiểm |
|---|---|---|
| Auth | `User`, Creator application/access request/invite, `CreatorCredential`/decisions, account/session, support tickets/replies, Admin grants/reauth, commercial policy configuration access | Catalog lấy public-eligible IDs và credibility qua scoped API; UI không lấy credential chỉ từ role/JWT cũ. Platform gửi invite/OTP; account bị revoke phải ngừng writes. |
| Catalog | Course/Content/Skill, draft revision, CourseVersion/SectionVersion/LessonVersion, Creator Path publication/feedback/moderation, InstructorProfile, Reviews, Item resource proposals, publish/readiness | Learning/Payment lấy version/manifest qua API. EnrollmentSignal/count/rating fields là projection, cần freshness/definition; không thay Learning evidence hoặc Payment ledger. |
| Learning | Enrollment/EntitlementSource, immutable CreatorPathEnrollmentManifest, progress/resume/completion evidence, assessment versions/attempts/grades, CompletionDecision/certificates, learner activity/Q&A/FAQ/practical reviews | Nhận Payment completion/refund qua Kafka; replay do Learning quản lý. Catalog count/Platform notification chỉ sau effect phù hợp. |
| Payment | Order/lines/quotes, commercial snapshot, provider transaction, webhook audit, OrderEvent, earning/allocations, payout/attempts, refund/events, reconciliation, outbox | Atomic receipt + completed order + eligible earning + outbox; consumer effects không cùng transaction DB. Finance UI đọc Payment, không cộng sample Course rows thành tổng tiền. |
| Platform | Media bytes/metadata/upload completion/private delivery; notification inbox/delivery/broadcast | Giữ `/media` và `/notification` public prefixes, internal module scopes riêng. Không chuyển authority entitlement/publish/payment sang Platform. |
| AI | Existing metadata/thumbnail/transcription assistance | Dependency hiện hữu; errors/retry/author confirmation được kiểm ở UI, không chạy provider hoặc đổi routing trong plan này. |

Schemas hiện tại: `services/{auth,catalog,learning,payment,platform}-service/prisma/schema.prisma`; các models không có cross-database FK không cho phép bỏ owner validation. Payment receipt unique `(provider, providerTransactionId)`, earning unique `orderId`, payout idempotency/settlement reference, entitlement source và publication command receipts là các fence phải giữ.

### 2.2 Public pages và data paths

| Route | AS-IS và owner path | Disposition/verification |
|---|---|---|
| `/creator-paths` | Navbar ghi “Nội dung Creator” nhưng route chỉ render Paths; `listPublicCreatorLearningPathsAction({limit:100})` → `/course/api/creator-learning-paths`. Client lọc price và show-more 12; `q`/`creatorId` ở URL. | Rebuild discovery composition/query state; bổ sung standalone Content discovery, không chỉ đổi tên Path thành Content. F01/F03/F04. |
| `/creator-paths/[slug]` | Published Path, goal/stages, FREE/SEQUENTIAL, quote/order/free registration, learning links. Component `creator-learning-path-public-detail.tsx`. | Giữ snapshot/access/checkout; thống nhất shell, ownership-aware pricing và mode copy. Mobile read-only đã mở một free Path; chưa click ghi danh. |
| `/creators` | `listInstructorsAction(page,20,q,sortBy)` → `/course/api/instructors` → Auth public creator projection + Catalog profiles/stats. UI không có pagination. | Redesign toàn bộ Directory, giữ URL/return intent và owner eligibility. F02/F05/F06. |
| `/creators/[slug]` | Catalog profile + six Course summaries/stats; Web chỉ lấy `profile`, sau đó song song Paths và public Community activity. | Published Content đang bị bỏ qua. Đưa Content/Paths/professional info/rating đúng provenance lên profile; secondary activity lỗi không làm mất profile. |
| `/courses` | Compatibility redirect sang `/creator-paths`, giữ một phần query. | Giữ old deep links; không dùng redirect này như bằng chứng standalone Content catalog đã có. |
| `/courses/[slug]`, `/courses/[slug]/resources/[versionId]` | Detail/preview/versioned Content, price/enroll/checkout/review; Web actions qua Catalog/Learning/Payment. | Card phải trỏ đúng published/version context; kiểm path/Item return, ownership, preview vs protected bytes. |
| `/roadmaps/[slug]/items/[itemId]`, My Roadmap reader | Creator resource mapping/proposal projection và optional purchase | Integration regression; không redesign canonical Roadmap hoặc AI workspace trong plan này. |
| `/learn/[courseId]`, `/learn/[courseId]/lesson/[lessonId]`, `/dashboard/creator-paths`, `/dashboard/courses`, `/dashboard/orders` | Learning pins/access/completion, paid status và history | Regression contract bắt buộc; không coi paid receipt là entitlement ready. |

Source anchors: [Public catalog](<../../apps/web-client/src/app/(public)/creator-paths/page.tsx>), [DiscoveryLayout](../../apps/web-client/src/components/discovery/DiscoveryLayout.tsx), [Directory](<../../apps/web-client/src/app/(public)/creators/page.tsx>), [Profile](<../../apps/web-client/src/app/(public)/creators/[slug]/page.tsx>), [Catalog instructor controller](../../services/catalog-service/src/modules/instructor/instructor.controller.ts), [Path service](../../services/catalog-service/src/modules/creator-path/application/creator-learning-path.service.ts).

### 2.3 Onboarding, Studio và management inventory

Prefix route Studio: **`/creator/studio`**; source root **`apps/web-client/src/app/(creator)/creator/(workspace)/studio`**. Route groups trong source không thêm URL segments.

| Page/flow | AS-IS owner, source và verdict | TO-BE cần đạt |
|---|---|---|
| `/contribute`, `/contribute/status`, `/creator/request-access`, `/register/creator` | Auth application/invitation/OTP/credential. `/creator/apply`, `/creator/application`, `/become-instructor` là entry/compatibility; layout + action fail closed với eligibility snapshot. `actions/instructor/requests.ts`. S; chưa chạy application/activation. | Một trạng thái hồ sơ rõ, evidence riêng tư, trạng thái gửi lại/reject/expire, invite activation và return đúng identity. |
| Studio layout/overview | Workspace gate, sidebar và Course + Q&A queries. `studio/page.tsx`; false zero/partial counts được chứng minh. | Work queue và số liệu authoritative, source/as-of, không fake zero. |
| `/contents`, `/contents/create`, `/contents/[courseId]`, `/detail` | Catalog Content authoring/readiness/publish; Platform media, Learning practice/assessment. Existing Content editor reusable. | List thật có filter/paging, saved/draft/public diff, recovery và readiness dễ hiểu; VIDEO/ARTICLE/PDF đúng contract. |
| `/learning-paths`, `/learning-paths/[pathId]` | `creator-learning-paths-home.tsx`, `creator-learning-path-editor.tsx`; save/publish/upload controls có handlers, command IDs/CAS và feedback. | Composer Content cùng tác giả; mode/order rõ, independent moderation state, immutable purchased manifest. |
| `/courses`, `/courses/new`, `/courses/create`, `/courses/[courseId]`, `/detail`, `/curriculum`, `/single-video` | Catalog Course compatibility/current authoring; curriculum sections/lessons, Skill snapshot import, publish, media/transcripts. `/skills`, `/skills/create`, `/skills/[courseId]`, `/detail` cùng aggregate discriminator. | Giữ functional authoring/old pins; không retire trước replacement/caller review. Stale publish race F08 phải sửa trước acceptance. |
| Assessment trong authoring | `assessment-author-panel.tsx` → Learning draft/version/publish; selector nhiều versions dùng trùng draft ID (F17). MCQ defaults 80%, 3 attempts, ON_SUBMIT là cấu hình hiện hữu, chưa chứng minh là lỗi. | Chọn/mở đúng version, giữ versioned assessment và answer-release policy, deterministic evidence. Không đổi default nếu không có product reason. |
| `/courses/[courseId]/learners` | Learning-backed paged table (20 rows), filters, CSV hiện chỉ current page. `csvCell` không neutralize formulas; failed filter load giữ/export được old rows (F18). | Owner-scoped learner data, scope-bound results, export có nhãn phạm vi, quyền và CSV safety. |
| `/learning-analytics` | Learning Path analytics kỳ 7/30/90 ngày, learner panel/search/status/page/detail/reminder; có request-generation guards. | Giữ version-aware filters và opt-out/idempotent reminder; không thay bằng counts từ UI. |
| `/qa`, Content question insights, course `/faqs` | Learning Q&A có course/date/status/page, sequencing và idempotent answer; private notes, FAQ workflow. | Unified learner-work queue, URL/deep link, private note vs public answer tách rõ, moderation/read-only/retry. |
| `/reviews` | Live practical-assessment review queue; đây không chỉ là Course rating page. | Giữ grading/review/evidence workflows; review/rating được đặt tên khác nhau, không xóa vì sidebar chưa có entry. |
| Course ratings/reviews | Catalog Review/moderation, Learner submit theo access; profile stats từ Course average fields. | Định nghĩa mean/count/eligibility, no reviews khác `0/5`, refresh đúng sau moderation. |
| `/analytics` | Payment earnings/summary + Catalog Course stats; chart sáu tháng từ `earning.createdAt`, summary all-time. Có error/retry; không tìm thấy fake sample stats trong source đã đọc. | Kỳ tính, gross/net/refund/payout không lẫn; label/owner projection phải đủ và không tính toàn kỳ từ trang sample. |
| `/settings` | Payment payout capability/profile/request/history + account config; finance hiện nằm chung settings. | Tách navigation “Thu nhập & rút tiền” khỏi account settings; giữ endpoint/state guards và bank snapshot. |
| `/profile` | Catalog InstructorProfile + account avatar/media | Preview public, public field allowlist, private evidence riêng, link/slug change recovery. |
| `/support` | Auth private ticket/replies + owner evidence; Platform notification | Chỉ requester/Admin đọc, CLOSED read-only, no raw payment payload hoặc attachment URL leak. |
| `/certificates`, `/communities` | Source hiện **redirect** sang `/courses` và `/support?topic=community`; không phải UI control giả. | Giữ compatibility/obligation; certificate decisions vẫn Learning. Không khôi phục legacy community hub. |
| Orders/Media/Finance riêng | Không thấy top-level Studio orders/media page; functions nằm trong authoring, analytics/settings và Admin/Learner history. | Đề xuất surface hợp nhất cho Creator-owned sales/media operations, reuse APIs; thiếu screen không tự chứng minh owner flow hỏng. |

### 2.4 API inventory theo owner

Các prefix dưới là **Kong-facing**, trừ mục ghi rõ internal. Response business giữ `ApiResponse<T>` (`success, code, message, data, trace_id`); SePay acknowledgement là provider-specific exception hiện hữu. Resource IDs do server kiểm, không tin filter `creatorId` từ client để cấp quyền.

| Boundary | Endpoint families đã lần theo | Contract cần giữ/test |
|---|---|---|
| Auth onboarding | `POST /auth/creator/application`, `GET /auth/creator/application/me`; `GET /auth/admin/creator/applications[/stats,/:id]`; `PUT /auth/admin/creator/applications/:id/{approve,reject}`; access requests/invitations validate và Admin approve/reject/revoke/reissue | Application + evidence ownership, unused target email, sealed decision, invite single-use/TTL; role + credential ACTIVE recheck. Legacy instructor aliases vẫn phải có caller review. |
| Catalog profile/discovery | `GET /course/api/instructors`, `GET /course/api/instructors/:slug`, `GET /course/api/instructors/:slug/courses`; `GET/PUT /course/api/instructors/profile` | Public eligibility allowlist; separate public/private DTO; list `page,limit,q,sortBy`, course list level/price filters. |
| Catalog Course/Content | `/course/api/courses` list/detail/create/update, `/:id/publish`, `/:id/curriculum`; `/course/api/instructor/courses` list/detail, `/:id/{publish-guard,publish-preflight,draft-save,skill-imports,draft-archive,draft-restore,preview,workflow,submissions}`; submissions withdraw, curriculum/chapter/lesson, Item proposals và certificate templates | Ownership, discriminator, revisions/fingerprint, sole publish, Skill snapshot import, CourseVersion immutability/readiness. Read `GET publish-guard`, `POST publish-preflight` đúng contract, không invent endpoint `/readiness`. Callers: `actions/instructor/{courses,curriculum}.ts`, `actions/creator-course.ts`. |
| Catalog Paths public | `GET /course/api/creator-learning-paths`, `/paginated`, `/:slug` | Existing paginated response `{items,total,page,limit,hasMore}`; deterministic ordering, published/moderation/sale visibility; list vs detail DTO. |
| Catalog Paths Creator | `/course/api/creator/learning-paths` GET/POST; `/references`; `/:pathId` GET/DELETE; `/:pathId/{draft-save,submit,publish,archive,thumbnail-suggestion}` POST; feedback threads/messages | Current self-publish canonical command; old review submit not reintroduced as precondition; command receipt/revision and hidden state independent. |
| Catalog Paths Admin | `/course/api/admin/creator-learning-paths` list/detail; `/:pathId/moderation`, `/moderation-history`, feedback thread/message/status endpoints; legacy `/:pathId/review` returns 410 | Capability/resource authorization, version-bound feedback, reason/audit, old review history preserved. |
| Learning learner operations | `/learning/api/creator/learners` list, `/:learnerId` detail, `/:learnerId/reminders`; Creator path analytics/question insights; course learners; Q&A/FAQ/practical review and assessment endpoints | Learning-owned aggregate/page/evidence; IDOR and PII boundary; question notes private, reminder command/idempotency/opt-out. |
| Learning access | Free enroll, enrollment status, Creator Path enroll/manifest, lesson evidence, assessments/grades, completion/certificates | Exact current free version and purchased snapshot version; restore/revoke per entitlement source, no duplicate enrollment/progress. |
| Payment Learner | `POST /payment/api/orders`; `GET /api/orders/my`, `GET /api/orders/:id`, `POST /api/orders/:id/continue`; Path `GET /api/creator-paths/:pathId/quote`, `POST /api/creator-paths/:pathId/orders` (all under `/payment`) | Actor/eligibility, price/version/ownership recheck, quote 5m, order instructions 15m, exact amounts, pending-order/idempotency policy, owned/revoked access handling. |
| SePay | **`POST /payment/api/sepay/webhook`**; owner route `/api/sepay/webhook` | Raw body HMAC + timestamp, inbound/account/code/whole-VND/time; atomic receipt/order/earning/outbox, duplicates and reconciliation. |
| Payment Creator | `/payment/api/instructor/earnings`, `/earnings/summary`, `/payout-profile` GET/PUT, `/payout-capability`, `/payouts/my` GET, `/payouts` POST | Owner actor, integer VND, mature available balance, FIFO partial reserve, request idempotency, destination snapshot; no bank secret in public/analytics DTO. |
| Payment Admin | `/payment/api/admin/orders`, `/revenue-analytics`, `/payouts` list/PATCH/detail/reveal/transfer/start/uncertain/reconcile-not-sent/settle; `/commercial-policy` proposals/approve/reject/history; `/payment-reconciliation` list/import/resolve; `/reconciliation` scan/resolve/verify; `/orders/:id/refund`, `/refunds/:id/{confirm,fail}` | Capability + active account + scoped reauth where required; dual control, exact transaction/reference/attempt, audit; ledger reconcile never fabricate payment authority. |
| Platform | Media create/upload/complete/metadata/preview/private read/range/delete; notification inbox and owner delivery | Asset ownership/finalize/replay/hash/size/MIME; protected evidence vs public profile media; entitlement on each protected read; caller scopes. |
| Internal/event | Catalog purchase manifest, media authorization; Auth eligibility/public creator projection; Payment entitlement/earning/support evidence; Learning owner reconciliation; Kafka events | Gateway blocks client access to internal; caller allowlist, bounded DTO, receipt/event identity and cross-owner timeout/fail-closed semantics. |

Nguồn endpoint cụ thể: `services/auth-service/src/{instructor-request,auth,internal}`, `services/catalog-service/src/modules/{course,creator-path,instructor,curriculum}`, `services/learning-service/src/modules/{learning,enrollment,assessment,community}`, `services/payment-service/src/{order,sepay,earnings,payout,reconciliation}`, `services/platform-service/src/{media,notification}`. WP0 phải freeze registry từ decorators/callers với guard/DTO/test mapping trước sửa; bảng này inventory theo family, không tuyên bố từng endpoint đã runtime PASS.

**Các API Studio bổ trợ đã đối chiếu trực tiếp từ action callers:**

| Workflow | Existing wire routes và caller file (`apps/web-client/src/app/actions/`) |
|---|---|
| Curriculum | `/course/api/courses/:courseId/chapters` create; chapter update/delete; `/chapters/reorder`; chapter `/:chapterId/lessons` create/update/delete và `/lessons/reorder`. Caller `instructor/curriculum.ts`; IDs không tự chứng minh ownership. |
| Category/certificate templates | `/course/api/categories`, `/course/api/instructor/categories`; instructor certificate-template list/create/update/delete và course certificate-template GET/PUT. Caller `instructor/courses.ts`. Author template khác Learning certificate issuance. |
| Upload/playback | `POST /media/api/upload/{presigned,complete,external}`; `/course/api/course-versions/:versionId/lessons/:lessonVersionId/playback`; `GET /media/api/media/:mediaAssetId/delivery`. Callers `instructor/media.ts`, `learning.ts`. Direct upload theo ticket, không đi public tunnel webhook. |
| Transcript/manual | `GET /course/api/lessons/:lessonId/transcript`, `POST .../transcript/manual`, `POST .../transcript/review`. Caller `instructor/transcript.ts`. |
| Existing AI transcription | Base `/course/api/creator/courses/:courseId/lessons/:lessonId/transcription`: `GET /capability`, `GET /transcripts`, `POST /jobs`, `GET /jobs/:jobId`, `POST /transcripts/:id/{save,select,review}`. Caller `instructor/transcription.ts`; giữ providerConsent/commandId/revision. Không dispatch trong audit. |
| Existing metadata assistance | `/course/api/creator/courses/:courseId/metadata-assistance` và operation routes từ `instructor/metadata-assistance.ts`; unchanged AI binding. |
| Item proposal/resource access | `/course/api/creator/roadmap/{resources,mappings}`, mapping update/withdraw; Admin mapping review; public `/course/api/public/creator-resources/:id`, `POST /learning/api/resource-access/resolve`. Caller `creator-course.ts`; selector/version và entitlement vẫn riêng. |
| Q&A | `GET /learning/api/creator/qa-inbox`, course `/qa` GET/POST, `/qa/:questionId/answers` POST, `/learning/api/qa/my`, `/learning/api/qa/:id`; `PUT /learning/api/creator/questions/:questionId/note`. Callers `qa.ts`, `learning.ts`. Public answer và private note khác DTO/permission. |
| Analytics/roster/review | `GET /learning/api/creator/path-analytics?days=30` (7/30/90 supported), creator learners/detail/reminders; `GET /learning/api/instructor/courses/:courseId/learners`; `GET /learning/api/instructor/practical-reviews/queue`, `POST /learning/api/practical-submissions/:submissionId/review`. Callers `learning.ts`, `instructor/courses.ts`. |
| Assessment | `/learning/api/assessments` GET/POST, `GET /assessments/authoring`, `PUT /assessments/:id/draft`, `POST /assessments/:id/publish`; `/assessment-attempts/{start,:id,:id/answers,:id/submit,knowledge-checks}` theo methods trong `assessment.ts`. Assessment ID và immutable version ID không interchange. |
| Support | `POST /auth/support/tickets`, `GET /tickets/my`, `GET /tickets/:id`, `POST /tickets/:id/replies`; Admin list/detail/replies ở `support/support.ts`. Admin evidence/reconcile/revoke/completion/regrade `/learning/api/admin/support/*` ở `support/support-ops.ts`, không cấp cho Creator. |

Route fragments `...` chỉ viết ngắn cùng base đã nêu, không là wildcard authorization. WP0 dùng exact action/controller method và input schema khi thay behavior; không mở toàn `/api/*` vì có cùng prefix.

## 3. Commerce lifecycle AS-IS và invariant xuyên owner

### 3.1 State và atomicity

| Chặng | AS-IS source-backed behavior | Điều kiện acceptance |
|---|---|---|
| Apply → approve → activate | Auth quản application/evidence, invitation/allowlist và CreatorCredential | Không nâng role Learner; invite/OTP/reject/expire/reissue race rõ; inactive/revoked deny writes. |
| Draft → published | Catalog Content/Course versions và Path publication; active credential, readiness, ownership, revision | Publish command duy nhất; draft mới không chui vào publication cũ, preflight stale conflict, Admin hide độc lập. |
| Discovery → quote | Catalog public visibility/sale/publication; Payment đọc current manifest/price + Learning access | Public list/card và checkout thống nhất; display list price không phải personalized payable amount. |
| Free Course | Learning enroll-free kiểm published version và access; không Payment paid-success | One active access/source theo owner policy, no earning giả. |
| Free/zero-charge Path | Learning free registration/manifest với mode/order; reuse existing Content access | Mixed paid/owned/free không tự grant paid-unowned; all-owned không tạo duplicate tiến độ/charge. |
| Paid Course | Order PENDING, version + commercial snapshot và paymentCode server-generated | Learner không tự đặt price/share/version; pending reuse/continue/expiry không duplicate charge. |
| Paid Path | Quote 5 phút → revalidated Order/OrderLines, Path revision/fingerprint/mode/order/version, owned lines giá 0 | Publication/price/access drift phải 409/requote; một Creator attribution đúng snapshot. |
| Webhook | Payment raw HMAC + time window, exact recipient/code/whole VND, valid transaction time | Browser return/QR/API lookup không complete. Wrong amount/account/code/signature không tạo entitlement/earning. |
| Commit Payment | Một owner transaction: receipt unique + COMPLETED + OrderEvent/audit + earning đủ điều kiện + outbox | Crash/replay/concurrency không tạo double financial effects. Không đợi consumer trong DB transaction. |
| Fulfillment | Outbox → Kafka → Learning enrollment/source/manifest pinned; Learning enrollment event → Catalog/Platform projection | UI “Đã thanh toán — đang cấp quyền” khác “Có thể học”; verify exactly-one source/manifest, private bytes sau owner access. |
| Earnings | Amount/share/policy từ order snapshot, held rồi available; default hold 168h nhưng policy snapshot là authority | `gross = creatorNet + platformFee`, whole VND; zero/free/fully-owned không tạo positive earning; không hardcode 70/30 ở UI. |
| Payout | Available → partial FIFO RESERVED → approval → transfer attempt → settled PAID hoặc reject/release; UNKNOWN giữ reservation | Approval không là bank transfer. Reconcile phải có proof; không retry bất định. Gap F09/F10 cần đóng. |
| Refund | REQUESTED/EXECUTION_PENDING/CONFIRMED/FAILED riêng; confirmation Development gated, `providerVerified:false`; payout liabilities được kiểm | Request refund không là đã hoàn tiền; revoke đúng order source, giữ independent entitlement/progress/evidence, không xóa earning/audit. Real refund settlement chưa qualified. |

Source chính: [Payment order](../../services/payment-service/src/order/order.controller.ts), [SePay transaction](../../services/payment-service/src/sepay/sepay.controller.ts), [earning lifecycle](../../services/payment-service/src/lib/earnings-service.ts), [payout](../../services/payment-service/src/payout/payout.controller.ts), [Learning Kafka consumer](../../services/learning-service/src/infrastructure/messaging/kafka-consumer.ts).

### 3.2 Events, recovery và UI semantics

- `payment.order.completed`, `payment.creator-path.order.completed.v1` cấp quyền qua Learning; corresponding refund events xử lý thu hồi theo source. Enrollment events cập nhật Catalog/Platform, không phải paid authority mới.
- Giữ event IDs/dedupe keys; Payment owns outbox dispatch/requeue, Learning owns integration DLQ/replay, Platform giữ notification consumer identity hiện hữu. Không đổi consumer group/rewind offsets để làm lại timeline.
- Existing retry policy: ba processing attempts, hai durable delays 30s; outbox FAILED không mất payload. Kiểm effective runtime/config khi execution, không suy từ code default.
- Outbox published payload TTL 7 ngày giữ receipt/dedupe/event metadata; PENDING/FAILED/UNKNOWN và business audit không được prune để cleanup E2E. Retention có ảnh hưởng replay phải được review.
- Late callback: transaction thực hiện trong order window nhưng delivery muộn được xử lý khác chuyển tiền thực sự sau expiry; test cả hai. Wrong account/amount/second transfer phải có reconciliation đúng loại.
- UI không mở protected learning dựa trên `Order.status === COMPLETED` đơn lẻ. Đồng thời không bắt Learner trả lần nữa chỉ vì Learning chưa xử lý event; offer status refresh/support theo trạng thái owner.

## 4. Findings, root causes và priority

Mức **P1**: nguy cơ sai publication, duplicate money/privileged export hoặc chặn core task. **P2**: discovery/usability/operational truth và scale có giới hạn. **P3**: copy/docs. Không tìm thấy paid-success bypass đã chứng minh; không tuyên bố hệ thống không có lỗ hổng chỉ vì kiểm source.

| ID / priority / evidence | Finding và root cause | Quyết định / WP |
|---|---|---|
| **F01 P1 S+R** | “Nội dung Creator” navbar trỏ `/creator-paths` nhưng page chỉ render Paths; `/courses` redirect về đó. Standalone Content thiếu entry discovery đầy đủ; profile cũng bỏ returned courses. `shared-navbar.tsx:45`, public catalog `page.tsx:19–27`, profile `page.tsx:42`. | Public discovery phải có Content và Paths; reuse Catalog, giữ old URLs. C01/C02. |
| **F02 P2 S+R** | Directory nhận `page,total,limit` nhưng không render pagination. `creators/page.tsx:16–24,82–145`. Chưa có dataset >20 trong runtime sample, nên truncation là source-proven boundary. | URL-backed paging/results count/out-of-range recovery. C02. |
| **F03 P1 S** | Public Path page lấy tối đa 100; show-more chỉ slice 12 từ mảng đã tải. Price filter/count không toàn catalog, không trong URL. `creator-paths/page.tsx:19`, `DiscoveryLayout.tsx:26–44,160–179`. | Dùng existing paginated API, filter/sort/count server trước paging; no hard ceiling. C01/C02. |
| **F04 P2 S+R** | `listPublicPaginated` khi có `q` bỏ `skip/take`, load/parse toàn published snapshots rồi JS filter; mỗi result `toPublicView` lại query Course và trả stages đầy đủ. `creator-learning-path.service.ts:680–716,836–847`. Root cause list dùng detail materialization. Warm API sample chưa cho thấy saturation. | Bounded owner search + card summary + batch hydration, measure query/payload. C01; không thêm search service mặc định. |
| **F05 P2 S** | Directory fetch toàn Auth instructor/public IDs, load profiles và group stats, search/sort/page trong JS; GET còn lazy `ensureInstructorProfile` với fallback slug/time có thể không bền. `instructor.controller.ts:314–397`, đặc biệt `341–361`. | Query scope có giới hạn, public GET read-only, stable slug; preserve credential fail-closed. C01/C03. |
| **F06 P2 S** | “Tìm theo tên hoặc chuyên môn” nhưng backend chỉ match `displayName/headline`, không expertise/specialization. Rating lấy mean của Course averages, zero-review fallback 0; định nghĩa sample/count chưa rõ trên card. `instructor.controller.ts:366–390`, profile aggregate `:622–660`. | Search contract match advertised fields; weighted review mean/count hoặc label rõ metric khác. No-review/unavailable tách zero. C01/C02. |
| **F07 P1 S** | Studio `Promise.allSettled` bỏ failures, catch/reset về 0; KPI null cũng hiển thị 0. `studio/page.tsx:36–56,127–135,166,216`. | Typed available/partial/unavailable state + retry/as-of; aggregate từ owner, không fanout per Course khi có projection phù hợp. C04. |
| **F08 P1 S** | `CourseVersionService.publish()` build snapshot/fingerprint trước transaction; lock Course xong không so lại current revision/fingerprint trước rotate/create versions. Edit xen giữa có thể publish snapshot cũ. `services/catalog-service/src/modules/course/application/course-version.service.ts:609–652`; sibling `course-publish.service.ts:221–239` gọi service này cho owned COURSE/SKILL/CONTENT; curriculum writes bump draftRevision. | CAS/revalidate dưới Course lock, không silent stale publish; old active version nguyên vẹn khi conflict. C05, concurrency regression bắt buộc. |
| **F09 P1 S** | `transfer/reconcile-not-sent` chỉ nhận attemptId + reason, đổi UNKNOWN→FAILED và mở retry; chưa có verified-proof/reauth binding cho kết luận “chưa chuyển”. `payout.controller.ts:935–958`; Admin Plan S30 yêu cầu chứng cứ xác minh. | Evidence-bound owner reconciliation, scoped reauth và decision control; không mở transfer mới từ note đơn lẻ. C10. Không thực hiện chuyển ngân hàng. |
| **F10 P1 S** | UNKNOWN có đường “not-sent”, nhưng `settle` chặn mọi UNKNOWN; chưa có đường xác minh “đã chuyển” để settle cùng attempt khi bank proof đến sau. `payout.controller.ts:915–958,1023–1032`. | Resolve confirmed-sent bằng original attempt + verified evidence/reference, settle allocations một lần; không tạo attempt thay thế. C10. |
| **F11 P2 S** | Completed-order webhook luôn tạo reconciliation `DUPLICATE_PROVIDER_TRANSACTION`, kể cả đúng receipt ID retry; money idempotency vẫn giữ. `sepay.controller.ts:141–153`; test `sepay.controller.test.ts:183–196` chưa assert queue classification. | Same receipt → audit/no new pending anomaly; different transaction → real second-transfer reconciliation. Giữ unique receipt/fences. C08. |
| **F12 P1 S** | Course learner CSV chỉ quote escape, user-controlled name/email có thể thành spreadsheet formula. `courses/[courseId]/learners/page.tsx:41–43,95–110`. Export hiện current page 20 rows; label chưa nói scope. | Reuse formula-neutralization policy có ở `lib/admin-users-export.ts:33–53`, giữ caller permissions, label page/filtered scope, revoke Blob URL. C07. |
| **F13 P2 S** | Discovery copy nói có thể mở bài bất kỳ (`DiscoveryLayout.tsx:21,51–54`) dù Path có SEQUENTIAL mode. | Catalog nói rõ mode, detail/owned manifest quyết định lock; không hứa free-order cho mọi Path. C02/C06. |
| **F14 P3 S** | Free-course paid-order error chứa `course-service` và tiếng Việt thiếu dấu (`order.controller.ts:847–853`). Enroll UI hiện map theo code, nên chưa chứng minh raw text xuất hiện ở UI đó. | Safe business message tại owner + regression API; audit các callers khác, không báo sai là leak UI đã tái hiện. C08/C11. |
| **F15 P2 R/U** | Public detail sample có navbar nhưng không footer; composition khác catalog/profile. Directory hero/filter dùng nhiều chiều cao trước results. 390px sample không overflow; chưa kiểm full focus/contrast/200%/loading failure. | Redesign có chủ đích với shell/compact header, list-first; footer có thể là deliberate reading mode nhưng phải nhất quán navigation. C02, visual/a11y gate. |
| **F16 P2 U** | Current full onboarding, publish, refund, payout, broker retries và SePay dashboard delivery chưa được audit runtime. Historical Nov7/Nov27 evidence không chứng minh post-cutover current full lifecycle. | Verification debt riêng, không tự gọi defect. C00E/C12; nghiệm thu đúng owner boundary. |
| **F17 P2 S** | Assessment selector flatten mọi version nhưng option value/lookup đều `draft.id`, vì vậy hai versions trong cùng draft không chọn độc lập. `assessment-author-panel.tsx:239–258`. | Selection identity dùng version ID, vẫn giữ assessment ID riêng cho author/save contract; test hai versions cùng draft và hai drafts. C05/C07. |
| **F18 P2 S** | Course learner table failed filter/page load chỉ set error, giữ data/KPI/rows cũ và export enabled. `courses/[courseId]/learners/page.tsx:57–67,143–179,235–326`. | Bind result to loaded filter/resource key hoặc clear on failure, disable stale export; latest-request guard/retained results có nhãn rõ. C07. |
| **F19 P2 S/U** | Profile avatar-delete unexpected catch render `deleteError.message`; review queue lacks explicit loading/retry và thrown-action catch. `studio/(account)/profile/page.tsx:216–220`, `instructor-practical-review-queue.tsx:43–56`. Ordinary API transport đã được callApi enveloped; chưa chứng minh live raw exception leak. | Safe fallback ở unexpected exception boundary, pending/error/retry rõ; test thrown Server Action riêng khỏi ordinary API failure. C07/C11. |
| **F20 P2 S / semantics cần chốt** | Retry FAILED refund lưu reason mới vào RefundEvent nhưng không đổi `Refund.reason`; confirm/downstream vẫn dùng reason gốc. `order.controller.ts:2231–2260`. Có thể là immutable case reason chủ đích, chưa đủ gọi money defect. | Đề xuất giữ original case reason immutable, hiển thị retry reason như attempt/event reason riêng; assert đúng value ở confirm/event/UI, tránh silently overwrite history. C10. |
| **F21 P1 R / config readiness** | Authenticated SePay Test Mode webhook metadata: một webhook active HMAC-SHA256/inbound, destination HTTPS Dev Tunnel nhưng path **`/api/v1/webhooks/sepay`**, khác canonical Kong **`/payment/api/sepay/webhook`**. Webhook thứ hai inactive API Key cũng dùng path cũ. Không thấy tunnel host process; chưa có evidence về rewrite proxy. | C00E cập nhật đúng Test webhook URL/route-restricted ingress và verify signed delivery khi implementation mở; chưa kết luận delivery fail từ một callback thực vì task chưa gửi callback. Không chạm Live webhook hoặc rotate secret. |
| **F22 P1 R / config readiness** | Test payment-code recognition đang bật nhưng hai structures enabled đều suffix min/max **8**, không có prefix NEX. Active webhook dùng verify-payment + skip-if-no-code + một prefix filter; server order code cần **NEX + 30**. Webhook JSON/inbound/HMAC đã đúng; retry-on-error hiện tắt. | C00E cấu hình recognition NEX/30/alphanumeric và matching webhook prefix trong Test Mode, bật retry phù hợp; simulate fresh transaction sau sửa, không replay payload đã thiếu code để mong tự nhận lại. Chưa sửa trong audit. |

Các finding F08–F12 và F17–F20 phải được reproduce/test hoặc chốt semantics ở implementation trước khi sửa; source evidence đủ để lên kế hoạch, không phải quyền thay dữ liệu hoặc settlement. Điểm đã có cần bảo toàn: Auth public eligibility gate, Q&A sequencing/idempotency, learner panel server paging, Path CAS/self-publish, Payment HMAC/receipt/outbox, payout reservation và refund guards.

## 5. TO-BE product/UI architecture và quyết định thiết kế

### 5.1 Lựa chọn kiến trúc

| Phương án | Trade-off | Đề xuất |
|---|---|---|
| Chỉ polish pages hiện có | Diff nhỏ nhưng standalone Content, pagination, metric truth và finance recovery vẫn thiếu | Không đủ cho scope. |
| Redesign composition + hoàn thiện owner APIs/workflows hiện có | Giữ contracts/history, dễ chia WP có test; cần quản lý shared UI và API compatibility | **Chọn làm đề xuất của plan**. |
| Marketplace/payment engine mới, search service hoặc ledger mới | Tăng migration, reconciliation và vận hành; chưa có bằng chứng hiện tại buộc thay architecture | Không chọn. |

Quyết định dưới là **đề xuất để review**, chưa phải PO approval triển khai. Aesthetic authority là design system NexEdu, không tạo PRODUCT/DESIGN file hay brand system thứ hai trong task này.

### 5.2 Public discovery, Directory và Profile

**Discovery:** đề xuất route `/creator-content` cho “Nội dung Creator”, với hai view `Content` và `Lộ trình Creator`; `/creator-paths` tiếp tục là Path view/deep link hiện hữu, dùng chung discovery composition. Nếu review chọn giữ một route hiện tại, vẫn phải có Content view rõ và query semantics tương đương; không tạo hai nguồn catalog. `/courses/[slug]` và versioned resource URLs giữ nguyên. Canonical `/roadmaps` vẫn là main learning discovery.

```text
Nội dung Creator                     [Tìm theo tên/chủ đề/tác giả]
[Content] [Lộ trình Creator]          [Lọc] [Sắp xếp]
Kết quả + active filters + xóa lọc    [trạng thái đang cập nhật]
Card: nội dung / tác giả / loại / giá / mode nếu là Path
Pagination: trước, số trang, sau     URL có thể chia sẻ/quay lại
```

- Query đề xuất: `q`, `type=content|path`, `creatorId`, `price=all|free|paid`, `sort=newest|title|price_asc|price_desc`, `page`, `limit`. Directory giữ `sortBy` hiện hữu hoặc normalize alias tại boundary, không silently break link. Chỉ thêm expertise/type facet khi owner có dữ liệu/aggregate thật.
- Filter/search/count/sort chạy cùng scope **trước pagination**; ổn định với secondary ID ordering. Limit 12 mặc định Public, max 50 cho contract mới; existing Path endpoint max100 giữ compatibility cho caller cũ đến khi chuyển xong. Page invalid normalize/400 thống nhất; page beyond total có recovery, không giả “không có Content”.
- Content card: thumbnail/VIDEO|ARTICLE/PDF, title hai dòng, tác giả/link profile, scope ngắn, free/listed price, rating + count khi verified. Path card: mục tiêu, Creator, số Content authoritative, FREE/SEQUENTIAL label, giá niêm yết; checkout mới tính phần chưa sở hữu. Không dùng “thịnh hành”, “học viên” hoặc badge chuyên gia không có nguồn.
- Directory: header ngắn, search lớn, field chuyên môn thật, sort/count và paging; card ưu tiên avatar 64–80px + tên/headline/specialization, bio ngắn, Content/Path counts thật. “Đã duyệt hồ sơ Creator” mô tả quyền đóng góp; không bảo chứng chất lượng mọi bài. Demo có nhãn rõ, không suy từ regex bio làm trust authority lâu dài.
- Profile: header professional, intro và chuyên môn/links public; Content/Paths tabs/sections có pagination, rating definition/count. Private application evidence không trở thành public proof links mặc định. Reuse `/instructors/:slug/courses` và add discriminator/public-version fields nếu thiếu, không render nhầm legacy COURSE như current Content.
- Back/forward/reload/deep links giữ `q/filter/sort/page/tab/returnTo` và scroll thích hợp; search debounce hiện hữu có thể reuse, nhưng pending/cancel phải tránh stale response. Chỉ push history khi meaningful navigation; gõ liên tục dùng replace nếu review chọn.

**Responsive:** desktop max-w-7xl và shared shell; Directory 3 cột đọc rõ thay 4 card hẹp nếu nội dung dài, discovery 3; tablet 2; mobile 1 cột, controls stack/filter Sheet có Apply/Clear, counts/action còn thấy. Card có một primary navigation target, Creator link không nested trong linked card; load-more nếu dùng phải thật sự fetch page và có URL restoration.

### 5.3 Studio information architecture

```text
Tổng quan
Nội dung       Content · Lộ trình · Course/Skill đang quản lý
Học viên       Hoạt động · Hỏi đáp/FAQ · Đánh giá thực hành · Ratings
Kinh doanh     Doanh thu · Đơn bán · Thu nhập & Rút tiền
Tài khoản      Hồ sơ công khai · Cài đặt · Hỗ trợ
```

Không đổi toàn bộ route chỉ để đổi sidebar. Nhóm navigation/deep links vào screen hiện hữu trước; chỉ tạo route mới cho owner-backed work chưa có chỗ, ví dụ Creator-owned sales view hoặc finance đang nằm trong settings. Course/Skill compatibility không bị ẩn khỏi người có tài sản hiện hữu. Reviews thực hành và ratings là hai việc khác nhau.

- **Overview:** “Việc cần làm” (draft chưa publish, câu hỏi cần trả lời, payout cần bổ sung, moderation feedback), Continue editing, số liệu ít nhưng có source/period/as-of. Khi một owner lỗi, phần độc lập còn dùng được; partial aggregate ghi rõ phạm vi thiếu, không tổng 0.
- **Management lists:** một toolbar search/status/type/date khi API hỗ trợ; result count/pagination; row action có trạng thái loading, permission, reason/confirm. Desktop tables và mobile list, không bắt scroll toàn viewport. Status business tách `draft/public`, `creator archived`, `Admin hidden`, `sale paused`, `serving unavailable`.
- **Editor:** content/curriculum/media/assessment + preview/readiness; save state/unsaved navigation guard/revision conflict giữ input, compare và reload chủ động. Publish xác nhận chính revision/fingerprint; không auto overwrite draft khi 409. Path editor hiển thị Content cùng tác giả, prerequisites/mode, ordered steps, price snapshot preview và effect đối với người đã mua.
- **Learner operations:** filter theo Content/Path/version/kỳ; course count/percentage không là grading evidence. Q&A detail giữ context; private notes không public. Reminder opt-out và idempotency giữ nguyên.
- **Business:** tách Sales (orders/gross/refund) khỏi Earnings (accrued/held/available/reserved/settled). Payout shows request/destination masked/policy snapshot/attempt history/UNKNOWN hướng support; không nút “rút lại” hay “thử chuyển lại” khi bất định.
- **Support:** issue category, affected content/order/payout safe reference, status/replies và owner evidence được redact. Không đẩy internal service configuration lên Creator.

### 5.4 Reusable UI, states, accessibility và performance

Reuse `AppShell`, `PublicPageShell`, `PageHeader`, `SectionHeader`, `Button/LinkButton/IconButton`, `UserAvatar/InstructorAvatar`, `StatusBadge`, `EmptyState/ErrorState/LoadingState`, existing tables/pagination, Form + Zod, `ConfirmDialog`, custom Dialog/Select/Sheet contracts. `components.json` và `globals.css` giữ light blue-glass semantic tokens/font/radius. Không thêm UI kit, chart library, query-state dependency hay design preset.

Mọi surface có loading skeleton đúng hình, empty có next action, filtered-empty có clear, partial/unavailable có retry, forbidden có safe exit, stale revision giữ dữ liệu, success có owner readback. Confirmation failure không đóng mất form; double-submit bị chặn. Long Vietnamese text, no avatar/thumbnail/rating, zero/big amount và expiry phải render được.

A11y gate: WCAG 2.2 AA cho changed journeys; 390×844, 820×1024, 1440×900 và zoom 200%; keyboard/focus restore/trap/Escape/labels/live status, no nested links, contrast qua glass, reduced motion và safe-area của sticky CTA. Axe zero serious/critical cộng manual checks; viewport emulation không là physical touch-device evidence. Không claim compliant chỉ từ CSS grid hoặc snapshot.

Performance: server paging/card DTO trước; batch owner metadata, không N+1 Course hydration per Path card; defer full stages tới detail. Parallel independent reads, cache public metadata có invalidation theo publish/hide/profile/credential; không cache personalized price/eligibility/private data chung. Reuse installed framework/tools; query-plan/index proposal chỉ sau measurement, no unconditional index migration. Không virtualize bảng 12/20 rows hoặc thêm Elasticsearch cho dataset nhỏ.

## 6. SePay browser/Test Mode và Development readiness

### 6.1 Quan sát fresh trong lượt audit

| Prerequisite | Trạng thái và bằng chứng | Còn phải làm |
|---|---|---|
| Browser mở cho PO | Generic Chrome DevTools đã mở `/login`, nhưng PO không thấy cửa sổ. Đã chuyển sang **headed persistent `google_ai_studio_b`**. PO xác nhận thấy cửa sổ rồi báo **đã đăng nhập**; navigate same persistent profile giữ authenticated session. Không xem/copy auth state/profile files. | **READY cho read-only khảo sát**; session expiry vẫn có thể yêu cầu PO đăng nhập trực tiếp lại. |
| Account session/Test Mode entitlement | **VERIFIED READ-ONLY:** dashboard `/testmode/dashboard`, checkbox Test Mode checked; mở được Test webhook/history. Dashboard hiển thị simulation0/500, webhooks2/50, bank accounts4/50, API Access2/50 tại thời điểm quan sát. Chuyển view sang Test Mode không đổi Live resources. | Entitlement/UI hiện hữu đủ cho khảo sát; không tăng quyền/quota hoặc tạo tài nguyên. Quota/session không là callback/financial verification. |
| Test webhook configuration | Một webhook active **HMAC-SHA256**, HTTP delivery, JSON/inbound, specific-bank mode với một bank selected, verify-payment/skip-if-no-code và một prefix filter. Retry-on-error **off**. Một webhook inactive API Key. Active destination HTTPS Dev Tunnel, path `/api/v1/webhooks/sepay`; không xuất hostname/secret/account details. Read-only edit panel đã đóng, không Save. | **CONFIG MISMATCH / DELIVERY UNVERIFIED:** canonical path `/payment/api/sepay/webhook`; chưa verified rewrite. Sửa Test URL/ingress/retry ở implementation rồi signed callback. Recipient identity và local/dashboard secret equality còn chưa chứng minh; không reveal secret. |
| Payment-code configuration | Đã mở `/testmode/configuration`: recognition enabled; hai enabled structures đều min8/max8/alphanumeric, **không có NEX**. Active webhook chỉ gửi khi có recognized payment code. | **BLOCKER E2E hiện tại:** cần NEX +30 suffix và webhook prefix filter tương ứng; current server payment code không khớp structures đang thấy. Không Save/sửa config trong audit. |
| Delivery history | Tab Test Mode “Lịch sử gửi” truy cập được, current page có25 rows. Không mở payload detail, copy body hoặc gửi/replay transaction. | Chưa xác minh kết quả callback fresh; old log entries không chứng minh current endpoint/secret working. |
| Existing local Payment config | Private presence/equality-only check: test mode, Test secret, API token, sandbox API host, recipient alias equality và sandbox-confirmed đều có. Local `PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED=true` có sẵn trước task; refund-confirm, payout creation/manual approval/settlement/sandbox-approved flags không được cấu hình true. Audit không thay flag. Không in secret values. | Chưa chứng minh token còn hiệu lực, dashboard secret khớp hoặc process đang dùng cùng config. Xác minh effective flags trước implementation; không tự tắt checkout có sẵn như cleanup của task. |
| Local runtime | Listener 3000, Gateway8000 và các service ports hiện hữu. Read-only HTTP `/auth/health`, `/course/health`, `/learning/health`, `/payment/health`, `/media/health`, `/notification/health` qua Kong đều **200**. | Health không là verified DB identity/readiness/worker proof. Trước mutation chạy target guard trong chính process/execution path. Không cần dựng stack mới. |
| Tunnel tools | `devtunnel` và `cloudflared` đã cài; không thấy process host của các tool này/ngrok lúc kiểm. | External reachability **NOT READY/NOT VERIFIED**; chưa start tunnel hoặc sửa webhook trong phase audit. |
| Kong callback/HMAC | S: explicit POST webhook allowlist, internal route blocks; raw-body verifier HMAC/freshness hiện hữu. | Chưa gửi callback trong lượt này. Verify public endpoint deny unrelated/internal routes và exact signed bytes ở implementation. |
| Real SePay provider E2E | H: Nov7 sandbox callback/path unlock được Master báo cáo. Fresh: **NOT EXECUTED**. | Chạy Course + Path scenarios khi implementation mở; không dùng local signer làm provider evidence. |

### 6.2 Research hiện hành và lựa chọn ingress

Đọc tài liệu primary ngày 28/11/2026:

- [SePay Test Mode](https://docs.sepay.vn/test-mode.html): dữ liệu sandbox tách Live; UI switch cần entitlement/quyền hiện hữu; token sandbox dùng API v2 sandbox. Không cần copy tài khoản Live để làm bằng chứng Test Mode.
- [Webhook Test Mode](https://developer.sepay.vn/vi/tien-ich-khac/test-mode/tao-webhook): JSON inbound webhook và HMAC, có provider retry; hỗ trợ public URL hoặc receive qua SePay CLI. Default form có thể là no-auth, vì vậy phải chọn HMAC rõ ràng. CLI là phương án khảo sát, chưa cài/chưa qualified trong checkout.
- [SePay authentication](https://developer.sepay.vn/en/sepay-webhooks/xac-thuc): ký `timestamp.raw_body`, gửi `X-SePay-Timestamp` và `X-SePay-Signature: sha256=...`; verifier local dùng constant-time compare và ±300s. Không parse rồi stringify lại body để ký.
- [Dev Tunnels security](https://learn.microsoft.com/en-us/azure/developer/dev-tunnels/security): mặc định private; callback public cần anonymous ingress có giới hạn. Anonymous tunnel tới toàn Gateway mở rộng bề mặt, nên không copy nguyên hướng dẫn cũ mà bỏ route restriction.

**Ưu tiên:** reuse Dev Tunnel hiện có nếu còn account/tunnel, nhưng bind tới ingress chỉ nhận **POST exact `/payment/api/sepay/webhook`**, rồi forward nguyên body/headers tới Kong8000; không forward Kong Admin8001, DB, Redis, Kafka hoặc service ports. Có thể dùng route-restricted existing proxy/tunnel configuration hoặc official SePay CLI đã chứng minh chuyển nguyên signature tới Kong. Chọn cách nhỏ nhất có allowlist/negative evidence. `HMAC` vẫn bắt buộc trong mọi phương án. Không dùng third-party request bin để nhận payload/payment secrets.

Không thêm public health endpoint chỉ để probe: kiểm health local, external negative routes 404/deny, delivery proof lấy từ callback Test Mode. Tunnel free-tier/session lifetime/hostname được xác minh khi dùng, không hứa hostname ổn định hoặc giá miễn phí vĩnh viễn.

### 6.3 Runbook implementation đã được PO cho phép về phạm vi Test Mode

- [ ] Reuse authenticated Test Mode readback ở §6.1, kiểm sandbox account, JSON/account filter/payment-code recognition và delivery history còn thiếu. Chỉ ghi allowlisted trạng thái/opaque resource references, không secret, bank number hoặc account menu dump.
- [ ] Kiểm config privately; validate existing sandbox token ở đúng API v2 chỉ khi thuộc account đã xác minh. Nếu token/secret thiếu/expired cần credential mới, xin đúng quyền riêng; không rotate hoặc lấy Live fallback.
- [ ] Reuse/start các dependencies hiện hữu cần thiết, target guard Auth/Catalog/Learning/Payment/Platform và effective Kong binding. Không start AI workload để test Commerce.
- [ ] Chọn route-restricted HTTPS ingress tới Kong; verify unrelated paths/internal prefixes không public, body/header không bị rewrite. Ghi hostname/session expiry private trong runtime handoff, không commit ephemeral secret URL.
- [ ] Trong **Test Mode** update existing active HMAC webhook destination từ path cũ sang canonical Kong path qua route-restricted ingress; giữ existing secret nếu hợp lệ, không đụng Live. Payment code recognition phải nhận toàn `NEX` + 30 uppercase alphanumeric/hex suffix của server code. Verify receiver account/event `in`, JSON, retry settings.
- [ ] Enable Development checkout theo effective approved config chỉ trong scenario cần; tạo fixture qua owner flow, log IDs privately. Cả free/paid Course và Path, partial-owned/zero-charge, new revision và expiry/replay cases có assertions riêng.
- [ ] Provider Dashboard simulation → SePay delivery history → Kong trace → verified receipt/order event/earning/outbox → Kafka/worker → Learning manifest/access → learner private lesson read. Exactly-one effects được readback bằng owner API/guarded owner query.
- [ ] Negative signed payload/concurrency/fault injection dùng regression/synthetic lane có nhãn; không sửa real provider payload/history để làm PASS. Same provider delivery retry và distinct second transaction có kết quả reconciliation khác nhau.
- [ ] Giữ receipts/accounting/fences/audit/UNKNOWN; chỉ cleanup disposable run-owned data bằng owner lifecycle. Stop tunnel/scenario flags do run bật sau test; giữ normal serving flags/capabilities có quyền hiện hành. Không tự vô hiệu hóa functionality đã hoạt động.

Guide/helper hiện hữu: [SEPAY-LOCAL-TEST](../../services/payment-service/scripts/SEPAY-LOCAL-TEST.md), [limited signer](../../services/payment-service/scripts/sepay-local-webhook.mjs). Guide cũ publish tunnel toàn port8000 phải được thu hẹp trước reuse. Signer có unknown-order probes **ghi audit/reconciliation**, nên không chạy như read-only health check; task này chưa chạy.

## 7. Work Packages và thứ tự implementation

Tất cả WP dưới **PROPOSED / NOT STARTED**. Không checkbox nào đại diện code đã sửa. Mỗi WP kết thúc bằng owner/API/UI evidence + reviewer verdict, trước khi tích hợp bước phụ thuộc. Ước lượng effort chỉ chốt sau WP0 measurements; không bịa ngày hoàn thành.

**Order:** WP0 → C05 publication safety và C10 finance safety → C01 contracts → C02 Public / C03 onboarding / C04 Studio → C06 Path / C07 learner ops / C08 checkout / C09 fulfillment / C11 account-support → C12 acceptance. C00E session/readiness chạy song song phần độc lập; C08/C09 provider gate phụ thuộc C00E, không chặn thiết kế Public. C05/C10 sửa safety sớm; không phải mọi WP phải đợi tất cả UI redesign.

### WP0 — Freeze current baseline, contract registry và shared dependencies

**Files:** tài liệu này; `docs/architecture/{SERVICE-OWNERSHIP,NEXEDU-PAYMENT-FLOW}.md`, scoped source/controller/Prisma/test files tại §§2–4; existing Development scripts. Không tạo audit framework hoặc schema inventory mới nếu bảng trong plan đủ.

**Consumes:** user brief, latest product/Admin/Learner/DB amendments, dirty working tree. **Produces:** per-family endpoint→guard→DTO→owner→test registry, metric dictionary, redacted runtime/config identity và fixture/evidence scope trong chính execution ledger.

- [ ] Read current source/scoped policy, diff từ audit commit; reproduce F01–F22 phù hợp bằng read-only/UI hoặc failing regression; loại finding đã được task khác sửa.
- [ ] Chốt Content discovery route đề xuất §5.2, exact wire query/response giữ compatible aliases, metric definitions §8.2 và safety contracts C05/C10. Không mở unresolved financial behavior bằng implementation mặc định.
- [ ] Verify đúng Development target/process trước mutations; preserve protected history và current capabilities. Ghi routes hiện hữu nào compatibility, route nào thực sự mới.
- [ ] Review baseline độc lập; tạo red/green test cycle cho WP behavior, không chạy migration/reset/seed để có baseline sạch.

**Acceptance:** developer mới xác định được owner, callers, changed files và expected assertions; latest Admin completion không bị coi là lỗi cũ. Registry liệt kê endpoint chi tiết trong family, không chỉ count. **Depends:** none.

### C00E — SePay session, account và webhook ingress readiness

**Files:** `services/payment-service/scripts/SEPAY-LOCAL-TEST.md`, existing runtime/tunnel config nếu cần; Payment `src/lib/sepay.ts`, `src/main.ts`, `kong.yml` chỉ đổi khi có reproduced configuration bug. Không tạo credentials tự động.

**Consumes:** PO login signal + existing Test credentials + §6 runbook. **Produces:** readiness rows `READY/UNVERIFIED/NEEDS_EXTERNAL_INPUT` với owner cho từng blocker, bounded ingress và provider test procedure.

- [ ] Thực hiện readback/checks §6 theo phase đã mở; không thay Live config.
- [ ] Verify negative ingress paths và HMAC preservation trước Dashboard simulation; regression `test/lib/sepay.test.ts`, `test/sepay/sepay.controller.test.ts`, existing gateway architecture tests phải giữ security asserts.
- [ ] Ghi delivery evidence scope; failure không tự cho phép secret rotation, permission change hoặc real money.

**Acceptance:** visible browser session verified, Test Mode/account/secret binding đủ proof, endpoint reachable đúng route, dependencies/target guard ready; hoặc blocker có exact input/action để unblock. Không claim E2E từ config booleans. **Depends:** WP0 cho mutation; login preparation độc lập.

### C01 — Public query contracts, summary DTO và owner query efficiency

**Files:** `services/catalog-service/src/modules/{instructor/instructor.controller.ts,creator-path/api/creator-learning-path.controller.ts,creator-path/application/creator-learning-path.service.ts,course/course.controller.ts}`, Catalog public visibility helpers; `packages/types` existing Creator types; `apps/web-client/src/app/actions/{creator-learning-path.ts,instructor/profile.ts}`.

**Consumes:** published visibility/eligible creator projection và §5.2 query. **Produces:** typed page response `{items,total,page,limit,hasMore}`, card summaries có discriminator/version-safe href, price/mode/author/rating provenance. Reuse `/creator-learning-paths/paginated` và `/instructors/:slug/courses`, không parallel catalog engine.

- [ ] RED: page 1/2 with >100 total, q match outside first page, same-title stable ordering, price/creator/type combined counts, invalid/beyond page; draft/hidden/private excluded, no unauthorized fields.
- [ ] Apply q/filter/sort trước page tại owner; existing JSON snapshot search dùng bounded/indexable PostgreSQL predicate hoặc owner-local fields nếu measurement cần. Schema addition/index chỉ khi justified và separately reviewed forward migration.
- [ ] Batch Content/author metadata cho page, summary DTO không full stages/detail document. Public GET không lazy create profile; bảo đảm stable slug/profile creation bằng owner lifecycle.
- [ ] GREEN + query/payload measurements với same dataset, cold/warm label; existing Catalog `creator-learning-path*`, profile/discovery tests và Web action consumers pass. Test HTTP/Kong error/empty/eligibility dependency unavailable.

**Acceptance:** không hard 100 cap, no all-catalog search materialization, page counts/filter semantics đúng; no N+1 per-Path Course query trong card list. Existing array callers giữ behavior cho đến migration caller hoàn tất. **Depends:** WP0.

### C02 — Public Content, Directory và Profile redesign

**Files:** public route files §2.2; `components/discovery/{DiscoveryLayout,SearchBar}.tsx`, `components/creator-directory/*`, `components/creator-path/creator-learning-path-cards.tsx`, shared navbar và existing course card. Create `/creator-content/page.tsx` chỉ nếu route proposal được chấp nhận khi review.

**Consumes:** C01 page summaries và shared shell/tokens. **Produces:** §5.2 layouts, complete URL state và cross-page navigation; current detail/preview/checkout links giữ version/return intent.

- [ ] RED/component cases: URL filter/sort/page/reset/back/reload, profile Content visible, no-review vs unavailable, mode text, long Vietnamese/no image/no Content.
- [ ] Implement compact discovery/Directory/profile composition; one primary card action, no fake credibility/stats; separate Content/Path/view counts và profile empty/error boundaries.
- [ ] Verify via Development browser at 390/820/1440, zoom200%, keyboard/mobile filter/dialog, loading/failure/retry and anchor/scroll return; serious/critical Axe zero.
- [ ] Reuse/extend `tests/e2e/creator/creator-public-catalog.spec.ts`; add paging/profile assertions in existing suite or adjacent focused spec, no broad new harness.

**Acceptance:** Public finds standalone Content and Paths, every page reachable, professional profile useful, profile→Content/Path→Creator/reader/back works. **Depends:** C01; existing checkout safety C08 before purchase acceptance.

### C03 — Application, private evidence, approval, activation và eligibility

**Files:** `services/auth-service/src/{instructor-request,auth/creator-access.service.ts,auth/creator-invitation-outbox.ts,internal}`, relevant Platform Media authorizations; `actions/instructor/requests.ts`, `/contribute[/status]`, `/creator/request-access`, `/register/creator`, Creator workspace layout, Admin application list/detail.

**Consumes:** Auth application/invite/credential contract, existing Admin controls. **Produces:** clear lifecycle/readback and backend enforcement parity cho Creator operations; không role upgrade Learner.

- [ ] RED: existing Learner alternate unused email accepted without changing identity; same registered email conflict; missing/malicious evidence, private evidence IDOR, rejected/revoked/suspended writes, expired/replayed invite, stale double Admin decision.
- [ ] Complete UX/status/action gaps được reproduce; seal evidence/decision version, private delivery, invite send/activation recovery. Không duplicate approval/publish gate.
- [ ] Verify Auth tests `creator-application.service`, `creator-access.service`, `creator-invitation-outbox`; Catalog `creator-eligibility-writes`, `creator-authoring-role-guard`; E2E `admin-creator-application-decision`, `creator-evidence-review`, `creator-application-file-picker` với controlled fixtures.

**Acceptance:** guest/Learner application→Admin decision→Creator activation→Studio works, old Learner history intact; each owner denies revoked/wrong-owner despite forged client state. **Depends:** WP0; scoped Platform/e-mail config nếu actual invitation delivery được test. Live email/recipient rights riêng, no external unsolicited delivery.

### C04 — Studio navigation, overview và metric truth

**Files:** Creator workspace `layout.tsx`, `studio/page.tsx`, management pages/components và existing data actions; owner aggregate endpoint chỉ khi current DTO không đủ.

**Consumes:** §5.3 IA, C01/C07/C10 owner summaries. **Produces:** discoverable work queues và metric state `{available|partial|unavailable}` theo data facts; actual type theo existing conventions, không dựng metrics framework.

- [ ] RED: all-success zero, partial Q&A failure, all-failed, loading, stale response after account/filter change; zero khác unknown.
- [ ] Replace false-zero branches, chỉ sum scope đầy đủ hoặc label partial; show owner/period/as-of. Reuse authoritative aggregate thay fanout Course requests nếu already available.
- [ ] Group sidebar, active route/deep link/mobile drawer đúng; preserve authoring/reviews access and historical redirects; warn unsaved edit before navigation.
- [ ] Component regression + browser mobile/desktop task completion; failed one owner không khóa other areas.

**Acceptance:** không KPI giả, mỗi nav entry có valid destination/permission/empty/error, key actions đến đúng resource. **Depends:** WP0; các UI có thể compose song song C01, integration sau owner contract ổn định.

### C05 — Content/Course/Skill, curriculum, media, assessment và publish safety

**Files:** `services/catalog-service/src/modules/course/application/course-version.service.ts`, course management/publish commands, curriculum lesson/chapter services; authoring components `components/instructor/course-authoring/*`, Content editor; Platform media; Learning assessment modules khi changed contract cần. Regression mới đề xuất: `services/catalog-service/test/course/course-publish-concurrency.database.test.ts` (guarded real-DB interleaving), cạnh version/publish suites hiện hữu.

**Consumes:** current sole publish/preflight, draft revision/fingerprint, active Creator, canonical media/assessment refs. **Produces:** atomic stale-draft protection và complete author workflow, immutable published output.

- [ ] RED deterministic race: pause after `preparePublishSnapshot`, commit lesson/metadata edit, resume publish; assert 409/no retirement/no stale version. Fresh readiness then retry success; idempotent same fingerprint publish unchanged.
- [ ] Revalidate canonical revision/fingerprint dưới shared Course lock/CAS; audit mọi authoring mutation có cùng fence. Giữ existing published version, draft edits, Skill source snapshot metadata và owner eligibility.
- [ ] Verify VIDEO UPLOAD/YOUTUBE, ARTICLE/PDF, attach size/MIME/owner/replay, interruption/complete retry, private/public asset policy; no durable signed URLs. Optional transcript absence vẫn playable/publishable; approved caption provenance giữ.
- [ ] Assessment selector RED với hai versions cùng draft; option/selection dùng version ID, giữ assessment ID đúng khi save/restore. Verify draft/save/publish/CAS, answer-key release, regrade append-only và completion triggers; no client completion booleans.
- [ ] Existing Catalog publish/version/price/Skill composition tests + focused real DB concurrency + E2E course-authoring/curriculum-assessment/version-access/video-upload-recovery; pinned old learner readback before/after publication.

**Acceptance:** no stale publish race, no old-pin/evidence/media regression, every author control performs real owner action or explicit unsupported state. **Depends:** WP0/C03 for eligibility; start safety fix early, UI integrate C04.

### C06 — Creator Path composer, self-publish, moderation và manifest

**Files:** `services/catalog-service/src/modules/creator-path/{api,application}`, Path document/shared types; `components/creator-path/{creator-learning-paths-home,creator-learning-path-editor,creator-learning-path-public-detail}.tsx`; Admin Path/feedback UI; Learning Path registration modules.

**Consumes:** C05 published Content, same creator ownership, Path revision/mode/order, independent Admin moderation. **Produces:** versioned public Path và immutable purchase/learning manifest; two-way feedback tied to publication.

- [ ] RED: foreign/unpublished Content, invalid reorder/mode, stale save/publish, repeat command, hidden path republish/unhide vs Creator archive, feedback thread auth, delete published path blocked.
- [ ] Complete composer/readiness/preview/diff/media actions; self-publish không preapproval, current old submission history chỉ read/compatibility.
- [ ] Verify publish v2 after learner owns v1: old mode/order/courseVersion stays, new Content not silently entitled; existing owned Content reused, no duplicate progress. FREE và SEQUENTIAL lock/unlock dùng pinned manifest.
- [ ] Catalog `creator-learning-path`, `creator-path-governance` tests + existing Path full-ui/moderation/workflow specs and Learning snapshot assertions.

**Acceptance:** path discovery/new purchase follows visibility, old purchaser access preserved, revision drift conflicts safely. **Depends:** C05, C01/C02 cho public display, C09 cho learning readback.

### C07 — Learners, Q&A/FAQ, practical reviews, ratings và learning analytics

**Files:** Learning `modules/{learning/creator-learners.controller.ts,assessment,community}`, relevant Catalog Review controller; `components/creator-content/{learning-analytics,creator-learners-panel,creator-question-insights}.tsx`, `components/instructor/reviews/instructor-practical-review-queue.tsx`, Studio Q&A/reviews/learning analytics/course learners page; `lib/admin-users-export.ts` reuse policy cho CSV.

**Consumes:** Learning permission/evidence/version data và owner pagination; Catalog rating source. **Produces:** actionable learner queues, correct analytics scope và safe export.

- [ ] RED: wrong Creator/Path/course/student, cross-version attempt, no answer-key leak, hidden/moderated Q&A, closed support constraints, private notes, remind opt-out/repeat command, stale filtering response.
- [ ] CSV cases names `=1+1`, leading whitespace+`+SUM`, `-1`, `@`, tabs/newlines/quotes; neutralize as text, explicitly label “trang hiện tại” nếu giữ current-page export. Không mở all-learner export/PII capability mới chỉ để đổi label.
- [ ] Filter A đã load → filter B fail: old A rows/KPI không được gắn nhãn B hoặc export như B; late A response sau B không overwrite current result. Test courseId/account change và page retry cùng loaded-key logic.
- [ ] Queue thrown-action failure có retry/finally và retained draft; separate practical review from rating; summary owner aggregate đủ scope, no sample sum as total.
- [ ] Extend existing content-learning-analytics, qa-faq-workflow, curriculum-assessment E2E và owner tests; verify learner detail/answer/review saved/reload and privacy via wrong actor API.

**Acceptance:** all visible filters/actions work, no spreadsheet formula from exported PII, learner detail đúng owned resource/version; learning statistics không claim mastery/human effectiveness. **Depends:** C03/C04/C05; do not retire reviews.

### C08 — Checkout, pricing, SePay verification và order lifecycle

**Files:** Payment `src/{order/order.controller.ts,sepay/sepay.controller.ts,lib/sepay.ts,lib/payment-reconciliation.ts}`, Web `actions/payment.ts`, `PaymentStatusPanel.tsx`, course enroll button/Path checkout UI.

**Consumes:** Catalog publication/price/manifest, Learning entitlement, commercial policy snapshot, C00E readiness. **Produces:** safe free/paid checkout và correct replay/anomaly classification.

- [ ] RED: stale quote/content price, own partial/all, zero-charge, revoked access, simultaneous Course/Path purchase, invalid whole VND/currency/account/code/signature/timestamp, expired payment and in-window transaction delivered late.
- [ ] Same receipt replay audit/no pending manual anomaly; distinct transaction same completed order creates reconciliation, no second earning/outbox/enrollment. Cross-order reused receipt rejected safely.
- [ ] Preserve raw-body HMAC and atomic completion; fix safe business messages and UI “đã thanh toán/đang cấp quyền”. No manual paid-success endpoint.
- [ ] Payment unit/HTTP/DB concurrency plus synthetic negative lane; provider Test Mode Course + Path delivery through Kong required separately C12. Poll failure/timeout/reload/continue doesn't create another order needlessly.

**Acceptance:** payable amount/version/share server-derived, exactly-one paid effects, no stale quote purchase/no fake success. **Depends:** C01/C05/C06/C00E; pure regression work independent of dashboard login.

### C09 — Fulfillment, entitlement, learning, Kafka/outbox và recovery

**Files:** Payment outbox/reconciliation; Learning `infrastructure/messaging/kafka-consumer.ts`, enrollment/Path/evidence modules; Catalog enrollment projection; Platform notification/media; learner payment/reader/Path UI.

**Consumes:** stable Payment event/order/line IDs và purchased versions. **Produces:** idempotent owner effects/readback, usable learning after async recovery.

- [ ] RED: duplicate/delayed/out-of-order event, Kafka/consumer interruption, crash after DB commit before ACK, three attempts/DLQ, same event requeue, refunded source and another independent entitlement.
- [ ] Real Development outbox→Kafka→Learning→projection; use bounded faults only within fixture/lane, không dừng shared DB toàn bộ để tạo failure nếu adapter/owner fault đủ. Drain/restore any run-owned process changes.
- [ ] Verify exact manifest/order/version/mode, one entitlement source, protected lesson/range requests and completion evidence/assessment/certificate; ownership/entitlement failure cannot leak media.
- [ ] Admin requeue/owner replay shows accepted vs verified effect; no paid learner repurchase to recover missing entitlement; recovery original event/source, not fabricated receipt.

**Acceptance:** completed order eventually fulfills or visible actionable owner failure; refund/revoke does not erase independent access/evidence; current public/publication remains untouched. **Depends:** C08/C06; real broker/owners required.

### C10 — Earnings, commission, refund, payout và finance reconciliation

**Files:** Payment `src/{lib/earnings-service.ts,lib/revenue-share.ts,earnings/earnings.controller.ts,payout/payout.controller.ts,order/order.controller.ts,reconciliation}`, Payment schema chỉ nếu evidence obligation thật sự chưa lưu được; Creator analytics/settings/finance views, Admin payouts/reconciliation BFF/routes; Auth reauth operation type nếu cần. Regression mới đề xuất: `services/payment-service/test/payout/payout-uncertainty.database.test.ts`, test same-row/attempt races trên đúng Payment Development target.

**Consumes:** order commercial snapshot, payment receipts, eligibility, ledger/allocations, current Admin capability/dual-control/reauth contracts. **Produces:** reconciled liability states và proof-bound UNKNOWN recovery, never a bank-transfer implementation.

- [ ] RED ledger arithmetic/rounding and policy-change-after-order; HELD maturity, AVAILABLE partial FIFO reserve, two concurrent requests, reject release, no double settled allocation; refund after hold/reserve/paid states (respect current unsupported/blocked cases).
- [ ] RED F09/F10: missing/mismatched/expired proof cannot clear UNKNOWN; same attempt actually-sent proof settles original reservation exactly once; proven-not-sent resolution allows one new attempt; uncertain stays blocked; races with settle/reject/resolve and reused idempotency key conflict.
- [ ] Design owner command contract for verified reconciliation result: original payout/attempt, exact amount/currency/destination fingerprint, evidence locator/hash/reference/time, actor/reason, expected state and command ID. Reuse existing `PayoutAttempt`/audit/reauth where possible; avoid parallel ledger. New endpoint/name/reauth operation finalized in this WP's reviewed contract before code.
- [ ] Bind `finance.payout.settle` + active account + scoped reauth/hash and independent decision control to high-impact resolution; lock same payout row with all competing transitions. F09 fix không chỉ thêm required text field. No proof → retain UNKNOWN and reservation. **Không có verified bank lookup adapter hiện hữu:** controlled Admin evidence/attestation workflow phải định nghĩa rõ và review; không giả provider proof từ uploaded filename.
- [ ] Hold release/order status/refund/reconciliation compare original accounting; missing earning repair audited/idempotent, mismatched amount investigation, không overwrite cho khớp. Refund request/confirm/failed/unknown, payout request/approval/recorded transfer giữ business distinction.
- [ ] Chốt original refund case reason immutable và retry attempt reason riêng theo F20; test retry→confirm→Learning event/UI hiển thị đúng semantics, không gọi việc giữ reason gốc là mất lịch sử.
- [ ] Payment payout/refund/earning/reconciliation tests + guarded real DB races; Creator/Admin UI readback with two identities and synthetic settlement clearly labeled; SePay receipt simulation không xác nhận payout/refund bank transfer.

**Acceptance:** financial invariant §8.2 holds, no UNKNOWN retry from reason alone, sent resolution is usable, old receipts/allocations immutable; no real bank operation. **Depends:** WP0; coordinate existing Admin payout/reauth contracts, start safety contract early. Requires PO review of new reconciliation proof contract before implementation, not a new approval for every technical step.

### C11 — Profile/settings, Creator sales/support workflows và disclosure

**Files:** Studio profile/settings/support/analytics, relevant `actions/instructor/{profile,earnings}.ts`, Auth support, Platform media/notification; Payment Creator-owned order read projection nếu chưa có.

**Consumes:** public/private field allowlists, Payment summary/order ownership, Auth support actor/closed-state. **Produces:** profile preview and reliable account/business/support tasks.

- [ ] RED bank/account/profile changes cannot rewrite existing payout snapshot; public profile cannot reveal application files/contact/bank; Creator sales list cannot show another Creator's order/PII. Sales table exposes minimum learner information and no payer bank metadata.
- [ ] Reuse current finance/settings forms, move navigation only where helpful; if adding Creator sales endpoint, derive actor from Gateway and return owner-filtered page, not reuse unrestricted Admin orders endpoint.
- [ ] Ticket create/reply/close/readonly and evidence permission, safe Vietnamese validation/toast/loading/error; raw technical messages/logs redacted; no broken save success on failed owner response.
- [ ] Existing support/contribution/earnings-statement specs + profile/finance component regression; real readback/reload and requester's privacy.

**Acceptance:** visible controls perform real authorized changes and fresh owner readback; private data stays private; support can reference order/payout without exposing payload secrets. **Depends:** C03/C04/C10; no new notification channel/provider.

### C12 — Integrated acceptance, performance, independent review và handoff

**Files:** existing `tests/e2e/creator/*`, `tests/e2e/admin/*`, service tests, this plan execution ledger; only add focused cases next to existing suites.

**Consumes:** all WP artifacts, C00E account/environment readiness. **Produces:** scenario matrix actual verdicts/IDs/commands/limits, reviewer results và PO reviewable handoff.

- [ ] Execute §8 matrix, focused failing-regression→fix→retest; include full two-role Creator/Learner and two Admin lifecycle, free/paid Course/Path, real Test Mode callback.
- [ ] Compare owner API/DB truth with UI, Kafka/outbox and notification state; verify no touched protected history or silent repins. No provider evidence claim from synthetic helper or unit mocks.
- [ ] Measure same dataset query counts/payload/warm/cold timings, browser interactions and a11y/manual keyboard. Performance gate thresholds below, no percentiles from 3 samples.
- [ ] Independent reviewer reads actual diff/callers/contract/evidence; resolve P1s and any new trust/data-integrity issue. Human product usefulness/finance operation remains separately pending.
- [ ] Deliver release/rollback scope, open limitations, exact next authorized action; no commit/push/Production deploy in this master-plan task.

**Acceptance:** matrix required scenarios executed without skip substitution, no unresolved P1 within Creator/Commerce baseline, browser/Test Mode blockers explicit; PO decides implementation/product acceptance, not automatic phase promotion.

## 8. Verification matrix và evidence contracts

### 8.1 Scenario coverage

Tất cả rows là **planned**, trừ fresh read-only rows ở §9. `DB` trong bảng luôn là approved Development owner DB qua guard; fixtures run-owned, accounting/history không disposable. Negative tests có thể synthetic/unit; functional integration phải real owners/Kong/DB/broker.

| ID | Actor / scenario | Required real boundary | Assertion / evidence | WP |
|---|---|---|---|---|
| V01 | Guest discovers Content/Path/Creator | Web/Kong/Catalog/Auth | Search/filter/sort/page, >100 boundary; total/URL/back/reload đúng; hidden/private excluded | C01/02 |
| V02 | Public profile/content/path navigation | Web + public owner APIs | Professional info, Content/Paths/rating/count/source, no private evidence, return context preserved | C02/11 |
| V03 | Public UI states/a11y/performance | Browser at 390/820/1440/200% | Loading/empty/error/partial, keyboard/dialog/focus/contrast/motion, no serious/critical Axe | C02/12 |
| V04 | Learner applies with alternate email | Web/Auth/Platform scoped evidence | Original identity/history unchanged, application submitted/sealed, unused email rule | C03 |
| V05 | Admin approve/reject/reissue → activate | Web/Kong/Auth/notification per approved scope | Stale/replay/expiry conflict, invite single-use/OTP; one Creator identity/ACTIVE credential, no second approval | C03 |
| V06 | Wrong role/owner/revoked credential | BFF/Kong/each affected owner | Server deny despite direct API/forged UI/identity headers, no write/read/private bytes | C03/05/07 |
| V07 | Author VIDEO/ARTICLE/PDF/media | Catalog/Platform/Learning | Draft save/reload/upload interruption/finalize, correct owner asset refs, readiness and optional caption | C05 |
| V08 | Concurrent edit/preflight/publish | Catalog real DB + owner tests | Stale revision conflicts before version flip; current published and old pin unchanged; fresh retry succeeds | C05 |
| V09 | Course/Skill version/assessment | Catalog/Learning real owners | Imported Skill snapshot immutable, chọn đúng assessment version, deterministic grading/evidence/regrade, no answer key leak | C05/07 |
| V10 | Path FREE/SEQUENTIAL/save/publish | Catalog + Learning | Same-author Content, CAS/idempotency, mode/order snapshots, old manifests stable after republish | C06 |
| V11 | Admin hide/unhide/feedback + Creator archive | Catalog/Auth + Web | Hide blocks new discovery/checkout, feedback private/version-bound, neither side auto-unhides other | C06/08/09 |
| V12 | Free Course / free Path registration | Web/Kong/Catalog/Learning | No positive charge/earning, correct version/manifest, one source/progress, paid-unowned not free-granted | C06/08/09 |
| V13 | Paid Course Test Mode | Web/Kong/SePay/Payment/Kafka/Learning/Platform | Provider simulation delivery trace + unique receipt/order/earning/outbox + pinned learn/private read | C00E/08/09 |
| V14 | Paid Path none/some/all owned | Same real boundaries as V13 | Personal payable vs list price, one order, lines 0 for owned, zero-charge owner path, original ownership unchanged | C08/09 |
| V15 | Quote/order drift and concurrent purchase | Catalog/Learning/Payment real DB | Price/publication/access drift requote/409; Course and Path overlap no double charge/grant | C08 |
| V16 | Signature/account/direction/amount/currency | Payment HTTP/Kong + synthetic negative | Whole VND exact, signed raw body/time, wrong values no completed order/earning/access; safe audit | C08 |
| V17 | Same receipt replay vs second transfer | Payment real DB/concurrency; provider retry if available | Exactly-one money effects; same receipt no false pending anomaly; second tx reconciled, not lost | C08 |
| V18 | Expired/failed/late payment/continue | Payment + Web; Test Mode for supported provider cases | In-window transfer delivered late vs real late transfer, no stale success or repeated charge; correct recovery | C08 |
| V19 | Kafka/outbox/consumer fault/restart | Existing Payment/Kafka/Learning/Platform/Catalog | Durable 3 attempts, DLQ/requeue original IDs; accepted action vs verified readback, no duplicate effects | C09 |
| V20 | Learner studies then republish/refund | Learning/Catalog/Platform | Same pin/mode/order/evidence, completion/assessment/caption authorization, refund source revoke not independent source | C05/06/09/10 |
| V21 | Creator learner operations | Web/Learning/Catalog | Ownership/paging/filters/detail/reminder opt-out, no stale filter rows/export, Q&A/FAQ/private notes, practical review/loading/retry, rating definition | C07 |
| V22 | Export hostile account text | Web component + owner-scoped fixture | Formula-neutralized CSV, quote/newline/UTF8 safe, scope label/current page accurate, no unauthorized PII | C07 |
| V23 | Earnings attribution/policy/hold | Payment real DB/worker | Snapshot share/rounding, `gross=net+fee`, availableAt, held→available once, reconciliation no overwrite | C10 |
| V24 | Partial payout/reserve/reject/settle | Payment + two Admin identities + Creator UI | FIFO allocations, concurrent withdraw, request/settle idempotency, independent approver/settler, bank snapshot | C10 |
| V25 | UNKNOWN transfer recovery | Payment DB + scoped Auth reauth + Admin UI | No proof=no retry; actual-sent settles original attempt once; proven-not-sent unlocks one new attempt; race-safe | C10 |
| V26 | Refund request/confirm/fail/payout limits | Payment/Learning/Kafka + Web | Requested != completed refund; settled liabilities blocked/current policy, source revoke only after confirmed, no real-money claim | C10 |
| V27 | Finance reconciliation/support | Payment/Auth/Learning/Platform | Missing earning repair idempotent, mismatch investigation, support CLOSED private/read-only, safe evidence | C10/11 |
| V28 | Nonregression + handoff | Public/Creator/Learner/Admin | Existing Course/Skill authoring/history, canonical free core, profile/learning links and all current capabilities remain | C12 |

### 8.2 Metric và financial invariant dictionary

| Metric | Authority/definition cần dùng | Điều không được suy |
|---|---|---|
| Published Content/Paths | Catalog current visibility/publication, count cùng filter scope | Client loaded-page length không là total toàn catalog |
| Creator rating | Catalog eligible published reviews; đề xuất weighted mean theo review count và explicit count | Average of course averages không mặc nhiên là average learner rating; no reviews không `0/5` |
| Learner/enrollment count | Learning active/source/version scope; Catalog EnrollmentSignal chỉ projection có timestamp | One Learner có nhiều Content/enrollment không tự là nhiều unique learners |
| Learning progress/completion | Pinned Learning manifest/CompletionDecision/evidence | Tick/self-check, order completion hoặc card `%` không là grade/mastery |
| Gross sales/refunds/net sales | Payment completed/refund lifecycle, currency, event/effective date và window | Pending order không revenue, requested refund không refunded cash |
| Creator accrued/held/available | Payment earning/order snapshot + availableAt + order/refund policy | HELD không withdrawable; unknown/error không zero; gross không net |
| Reserved | Sum active RESERVED allocations across eligible PENDING/APPROVED payouts, exactly once | Không trừ hai lần khi earning.status vẫn AVAILABLE và có allocation |
| Paid/settled | Owner settled allocations/paid payout, verified technical attestation/proof status | Admin approval hoặc SePay sale receipt không chứng minh Creator bank payout |
| Path payable | New-unowned charged lines from current valid quote | Catalog list price không personalized price; shared access không duplicate grant |

Mỗi aggregate có `asOf`, currency, period/timezone (**Asia/Ho_Chi_Minh** cho business report) và provenance/known state. Ratio/policy được snapshotted trên order, không hardcode 70/30 hay seven-day hold cho mọi lịch sử. Whole-VND amounts dùng existing exact arithmetic/Decimal/string/minor-unit contracts; JS conversion chỉ khi safe integer và wire contract yêu cầu.

### 8.3 Commands và gates khi execution mở

Không chạy các commands mutation/integration dưới đây trong lượt planning. Read package scripts trước khi dùng; environment guards và fixture scope là prerequisite, không đổi target để có PASS.

```powershell
# Existing checkout; owner target verification before DB operations
node scripts/assert-development-env.mjs --service course --connect
node scripts/assert-development-env.mjs --service learning --connect
node scripts/assert-development-env.mjs --service payment --connect

# Narrow regression suites; exact subsets follow the changed WP
pnpm --filter @lms/catalog-service test -- test/course/course-version.service.test.ts test/course/creator-learning-path.test.ts
pnpm --filter @lms/payment-service test -- test/sepay/sepay.controller.test.ts test/payout/payout.controller.test.ts test/order/refund-order.test.ts
pnpm --filter @lms/auth-service test -- test/instructor-request/creator-application.service.test.ts test/auth/creator-access.service.test.ts

# Guarded Development database regressions planned by C05/C10; create RED tests first
node scripts/with-development-database.mjs --service course -- pnpm --dir services/catalog-service exec vitest run test/course/course-publish-concurrency.database.test.ts --maxWorkers=1
node scripts/with-development-database.mjs --service payment -- pnpm --dir services/payment-service exec vitest run test/payout/payout-uncertainty.database.test.ts --maxWorkers=1

# Existing E2E harness; target guards already run in global-setup, no reseed
$env:E2E_DISABLE_ARTIFACTS='true'
$env:E2E_SKIP_SEED='true'
pnpm exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/creator/creator-path-bundle-checkout.spec.ts
pnpm exec playwright test --config tests/e2e/playwright.config.ts tests/e2e/creator/creator-wallet-payout-admin.spec.ts
```

Owner key của development guard cho Catalog là **`course`**, dù directory/package đã là `catalog-service`/`@lms/catalog-service`; `--service catalog` không hợp lệ trong resolver hiện tại. Catalog package `test` đã chạy qua guarded wrapper, vì vậy đọc script/fixture trước run và không coi đó là pure offline command. Hai `.database.test.ts` ở commands trên là **planned new files**, chưa tồn tại/chưa chạy trong audit; implementation phải tạo focused RED regression theo C05/C10 trước run. `pnpm test:creator:ui` chỉ match subset trong `playwright.creator.config.ts`; không đủ thay V01–V28, wallet/moderation/bundle/analytics specs ngoài subset phải gọi rõ. E2E transcription/metadata/AI variants có thể dispatch provider: **không chạy broad suite mù**, bind existing authorization hoặc chạy non-provider subset và giữ provider part unverified.

Typecheck/build theo affected packages, Web `tsc --noEmit`, focused lint/UI tests; broader suites chỉ khi regression/cross-owner risk yêu cầu. Không cắt assertion/skips để green. Integration/DB tests dùng `with-development-database`; no SQLite/in-memory substitute. Preserve no auth/payment secrets in trace/video/HAR/screenshots; safe screenshots của Public UX được phép riêng.

### 8.4 Performance acceptance đề xuất

Đây là **Development regression gate**, chưa là Production SLO: reuse Master R7 bounded criteria cho affected read APIs (30 sequential warm reads × 3 batches sau warmups, mỗi request ≤2s; cold first sau task-owned restart ≤5s khi authorized), ghi dataset/cache/process/region/payload/query count. Không restart shared service chỉ để đo cold trong planning. Nếu không đạt, điều tra/sửa hoặc report open; không tự hạ threshold.

Public local filter/paging interaction phải không khóa input; card summaries không serialize full stages, query count không tăng tuyến tính theo số Path trong một page. Profile parallel secondary reads không chặn phần identity đã có. API payload/query count trước–sau cùng fixture scale 12/50/100+; không invent p95 từ sample nhỏ. Tải đại diện lớn và production capacity giữ future qualification.

## 9. Fresh audit evidence, limitations và ledger

### 9.1 Evidence thực sự đã chạy

| Action / tool | Result | Giới hạn |
|---|---|---|
| `git rev-parse --show-toplevel`, `git rev-parse HEAD`, `git status --short` | Root đúng `F:/khoaluan_final/nexedu`, baseline commit ở header. Pre-existing three tracked `.tmp` deletions + untracked AI master plan được giữ. | Không commit hoặc sửa dirty work của task khác. |
| Working tree drift trong lúc audit | Sau baseline xuất hiện thêm thay đổi AI/Auth/types/tests/schema từ công việc song song. Creator audit không tạo/sửa các file này. | Không rollback, stage hoặc tính chúng vào Creator deliverable. WP0 rebase source facts/caller contracts trên final workspace delta trước implementation; header commit không pin toàn dirty tree. |
| Read policy/instructions, source/ADR/plans; four independent subaudits | Findings/source refs §§2–4; root verified high-priority publish/payout/CSV/source branches. | Không fresh DB inspection hoặc behavior test. |
| Existing Development health reads via Kong | Auth/Catalog/Learning/Payment/Media/Notification all HTTP200 | Không chứng minh credentials binding/migrations/worker/fulfillment. |
| Playwright Public read-only | `/creators` renders 9 Creator cards; 1440×900 screenshot inspected; `/creators` at390×844 không horizontal overflow. `/creator-paths` at390 shows 12 cards + 5 remaining (17 Paths); profile `demo-backend` shows 5 Path links và 0 Course links; one free Path detail renders, không click enroll. | Dataset demonstration, không fake-stat/human proof; chưa full keyboard/contrast/200%/error/loading/role audit. No purchase/application mutation. |
| Browser console on opened Path detail | 0 errors, 0 warnings, 6 development informational messages at sample | Chỉ current page/session sample, không all-site zero errors. |
| Local browser Navigation Timing samples | Path catalog mobile: TTFB≈497ms, DOM ready≈1150ms. Free Path detail: TTFB207ms, DOM ready1053ms, document transfer12595B. | Single Development navigation samples, không production p95/LCP/CWV hoặc load benchmark. |
| Public paginated Path API via Kong,3 reads/query | `page=1&limit=12`: HTTP200 all3; 12 items/total17/hasMore true;43438 UTF8 bytes; elapsed2443/217/270ms. `q=SQL`:HTTP200 all3;3 items/total3;11165B;163/180/185ms. | No process restart/cache flush; first slow request không khẳng định cold cause. Full stage DTO vẫn có, no query count instrumentation. Không gọi p95/scale PASS. |
| Local ENV presence-only + installed tools/process check | Test settings present/equal và sandbox host configured; devtunnel/cloudflared installed, no detected host process | No secret output; chưa API-token/account/secret/process parity verification. `Get-Process` no-match không chứng minh không có port-forward proxy khác. |
| Headed browser + SePay Test Mode readback | PO báo login hoàn tất. Same persistent profile authenticated, Test Mode checked, quotas/webhook metadata/history/config inspected read-only; F21 route mismatch và F22 NEX/length mismatch; JSON/inbound/specific-bank/HMAC đúng, retry off. | Không export session/secret, không Save webhook/config, create token/account hoặc send simulation. Chỉ chuyển dashboard view vào Test Mode; Live resources untouched. External callback chưa chạy. |

Source-only finding không tự là live defect reproducer. Historical finance E2E ngày7/11 và Admin/DB closure ngày27–28/11 được giữ theo scoped claims; không biến thành fresh Creator full-lifecycle PASS. Không dùng historical counts từ DB Plan làm current query result.

### 9.2 Implementation tracking

| WP | Status hiện tại | Exit record cần điền khi execution |
|---|---|---|
| WP0 | Baseline, isolation and integration coordination established | One shared stack; source/restart windows and owned-file sync guards in §12 |
| C00E | Actual Test Mode delivery verified | Callback-only ingress5/5, signed provider E2E1/1; NEX priority persisted, awaiting next simulation readback |
| C01 | Query contracts integrated and current-data verification passed | SQL/count/paging, summary DTO; Auth500 capacity now fails closed, broader scale validation open |
| C02 | Public render correction reviewed and populated browser journey passed | Component5/5; positive-card journey1/1 and profile1/1; true browser200% zoom not claimed |
| C03 | Auth80/80 offline; runtime investigation in progress | Apply/approval/privacy and actual invitation delivery/OTP remain acceptance gates |
| C04 | Studio implementation and source review complete | Metrics/navigation/loading; real operational journeys ongoing |
| C05 | Safety changes integrated and verified | Catalog531/531, stale publish/pin DB2/2; extended media/legacy runtime checks pending |
| C06 | Provider Path purchase verified; composer checks continuing | Read-only conflict comparison restored; failed draft-save status checks being diagnosed |
| C07 | CSV/stale/assessment/review fixes implemented | Focused UI tests pass; Q&A privacy/FAQ runtime test corrected to authoritative QA route |
| C08 | Actual signed COURSE and Path completion verified | Original transfer recovery/replay and exact-one earning; remaining negative scenarios tracked |
| C09 | Actual outbox and Learning grants verified; fault recovery preparation ongoing | One-resource proxy/real DLQ/requeue still pending; no shared DB outage |
| C10 | Payment259/259 and real two-Admin browser3/3 passed | UNKNOWN proof/uniqueness/manual attribution reviewed; broader refund/Creator payout cases remain |
| C11 | Sales API/UI and safe profile errors integrated | Owner-scoped projection tests; extended support/profile operational checks remain |
| C12 | In progress | Independent reviews recorded; final compatibility, full verification matrix and handoff not closed |

Mỗi exit update ngay bảng này: source/runtime revision, command/native exit, tests run/skipped, fixture ownership/cleanup disposition, owner readback và evidence limits. Không tạo thêm campaign/ledger trùng chỉ để ghi PASS.

## 10. Security, data integrity, risks và rollback

### 10.1 Trust-boundary review

| Boundary / abuse | Control và negative gate |
|---|---|
| Forged Creator/client actor or stale credential | Kong strip/inject identity, owner current account/role/credential/resource check; direct wrong-actor tests |
| Public professional profile → private application proof | Public allowlist + explicit approved public links, private Media access per requester/Admin; no email/bank/application blob passthrough |
| Draft/publish race | Shared lock/CAS and canonical fingerprint under transaction, stale reject before immutable version change |
| Media upload/delivery | Creator asset ownership, MIME/size/finalize/hash/replay, URL protocol/domain policy, private no-store/range entitlement checks |
| Webhook spoof/replay/amount tamper | Raw HMAC/freshness/account/inbound/code/whole-VND, unique receipt + transaction/outbox; signed input still semantically validated |
| Payout uncertainty/retry abuse | Original attempt/reservation retained; evidence-bound independent reconciliation, scoped reauth/hash/CAS; no note-only unknown reset |
| CSV export/PII | Formula neutralization + exact export scope + owner permission; no unrestricted Admin API reuse |
| Event replay/DLQ | Same event/source IDs, owner-scoped handlers, idempotent grants/notifications; no new consumer timeline to replay blindly |
| UI diagnostics/support | Approved safe messages, correlation metadata, field allowlist/redaction, closed/private support enforced server-side |

No new high-risk service trust boundary or payment architecture is proposed. C10 adds a financial owner command and therefore requires focused abuse-case/security review before execution; không tự mở bank API integration.

### 10.2 Risks và mitigation

- **Publication concurrency:** source race F08 có thể tạo unexpected published snapshot. Fix/test trước broaden authoring; compare old published hashes/pins, không “sửa” bằng repin.
- **Payout UNKNOWN:** money có thể đã ra ngoài, action retry phải fail closed cho đúng attempt; nếu không xác minh được thì giữ reservation và mở support. Technical Development acceptance có thể test synthetic proof workflow, không claim external settlement qualified.
- **Cross-owner eventual consistency:** receipt success chưa access; expose retry/support đúng stage, reconcile original facts. Chậm consumer không được tạo đơn mới hay synthetic entitlement bằng DB edit.
- **Query redesign/visibility:** pushdown/batch/cache có thể vô tình include draft/hidden/credential-revoked data hoặc personalized price. Same predicate contract tests trước tối ưu; invalidate theo publication/moderation và current eligibility.
- **Historical obligations/post-cutover:** giữ DB Plan recovery sources và schema lineage; chỉ forward changes. H1 historical recovery trong Master là issue riêng theo provenance, không tự phục dựng data hoặc claim recovered bởi Creator redesign.
- **Shared UI collisions:** Admin/Learner dùng Dialog/Select/export/format helpers; search every caller trước đổi props/policy, run affected shared regression. Không global theme overhaul.
- **Test Mode account/network:** session/entitlement/tunnel expiry có thể chặn provider cases; independent UI/unit/owner work vẫn tiến hành. Ghi actual blocker/config cần, không bypass signature.

### 10.3 Rollout và rollback

1. Tách reviewable slices theo WP, giữ backward-compatible read contract/aliases đến khi callers chuyển hết; default query unchanged cho callers lịch sử.
2. UI composition rollback trả route/component cũ nhưng không xóa new records/receipt/learning evidence hoặc revert ownership. Published Course/Path snapshots và financial history không rollback bằng overwrite.
3. Nếu có schema/index migration, forward-compatible additive stage; rollback application giữ columns/data; forward corrective migration sau target guard. Không reset/drop/reseed hoặc sửa applied migration.
4. Sau external/provider effect bất định, không rewind DB/Kafka hoặc resend; lookup/reconcile original receipt/attempt/event. Payout/refund đã có proof giữ append-only lineage.
5. Tunnel/Test webhook rollback chỉ cấu hình Test resources do run đổi, restore destination nếu an toàn; Live untouched. Cleanup chỉ disposable owned fixtures, financial/audit/UNKNOWN retained.
6. Không automatically disable existing AI/Creator capability hoặc standalone safe lane do một WP failed. Stop đúng affected operation; record cause/recovery conditions.

## 11. Independent review và implementation handoff

### 11.1 Review focus

Năm failure classes phải được reviewer kiểm trong diff và tests:

1. Concurrent edit sau readiness nhưng trước publish lock → C05/V08.
2. Pending/UNKNOWN transfer thực sự đã gửi vs chưa gửi, hai Admin/race → C10/V25.
3. Same webhook receipt retry khác second real transaction → C08/V17.
4. Public/catalog count và Creator KPI biến thiếu dữ liệu thành zero hoặc total sample → C01/C04/V01/V23.
5. Path republish/refund/partial-owned làm đổi pin hoặc thu hồi independent entitlement → C06/C09/V14/V20.

CSV formula/PII, private professional evidence và current eligibility nằm trong security gates C03/C07/C11, không bị bỏ vì chỉ có năm review-focus rows.

### 11.2 Review requirements

- Planning reviewer độc lập đối chiếu user brief→AS-IS→finding→WP→verification và latest authority; không rubber-stamp từ subaudit summary. Những source claims chưa chứng minh được phải chuyển U hoặc sửa trước handoff.
- Implementation reviewer đọc actual callers/DTO/guard/schema/event và evidence; no P1/security/data-integrity unresolved trong scope mới được technical acceptance. Build/unit green không thay real integration/Test Mode gate.
- UI reviewer kiểm rendered states/mobile/focus/metrics/copy; backend reviewer kiểm owner isolation/publish/entitlement/idempotency/ledger; finance recovery cần independent review rõ.
- Human usability, learning usefulness, creator professional credibility ngoài evidence được cung cấp, willingness-to-pay, operational finance transfer và Production launch vẫn có acceptance riêng. Không yêu cầu PO tuyển người thật để agent hoàn thành technical tests.

### 11.3 Handoff checklist

- [ ] PO review plan và các đề xuất Content route, Studio IA, metric definitions, payout proof contract; implementation phase chưa mở bởi việc lưu tài liệu này.
- [ ] Fresh baseline delta/owner targets, exact changed files và test commands được chốt ở WP0.
- [ ] F08/F09/F10/F12 có focused safety regression trước UI/finance acceptance; C01 pagination/visibility contract và C03 credential/evidence parity không bị bỏ.
- [ ] SePay visible session status, Test Mode account/secret binding, ingress và remaining external inputs cập nhật §6, không gửi credentials trong chat.
- [ ] Author→publish→Public→checkout→provider callback→order→entitlement→study→earning→finance/payout matrix có actual evidence; free/paid Course/Path tách rõ.
- [ ] Rollback/data-preservation/fixture accounting/UNKNOWN obligations và independent review recorded.
- [ ] Shared dependencies với AI Plan chỉ gồm components, Auth identity/session/capability helper, Platform media/notification và Creator assistance endpoint hiện hữu. Không có WP nào sửa AI architecture/model routing hoặc đòi hoàn thành AI Plan mới làm Creator Commerce.

### 11.4 Independent planning review thực hiện ngày 28/11/2026

Fresh reviewer `gpt-6-luna` High đọc plan và đối chiếu source đã yêu cầu sửa guard alias Catalog (`course`, không `catalog`), làm rõ sáu owner so với Web client, mở đầy đủ source path F08, bổ sung F17–F20 và exact planned database regressions. Những điểm này đã sửa; reviewer kiểm lại, xác nhận existing test/E2E paths có thật và cho verdict **READY cho handoff planning**. Không có tests/DB/provider/browser operations do reviewer chạy; verdict không là implementation hoặc E2E acceptance.

F21/F22 là evidence browser do root bổ sung sau lượt review source: URL Test webhook và payment-code recognition không khớp current contract. Chúng đã có C00E ownership, prerequisite/acceptance và trạng thái chưa sửa; không thay Payment Architecture hoặc mở implementation. C10 proof contract vẫn là nội dung cần PO review trước code, không bị coi là đã duyệt bởi reviewer. Root self-check toàn user brief→WP→V01–V28, source links và phase boundaries trước bàn giao.

**Delivery boundary:** hoàn thành tài liệu audit/research/plan và browser preparation không đồng nghĩa đã sửa các findings hoặc chạy SePay E2E. Implementation sẽ bắt đầu bằng WP0 + C05/C10 safety contracts khi được PO mở phase; current Development và Production status không bị tài liệu này tự nâng cấp.

## 12. Authorized Development execution checkpoints

> **Latest PO direction: STOP FURTHER FIXES.** Chốt phần hiện có, hợp nhất code và dọn worktree. Các mô tả “in progress/continuing” bên dưới là lịch sử checkpoint; không cho phép tự tiếp tục sửa hoặc nâng chúng thành PASS. Trạng thái bàn giao và phần chưa hoàn tất nằm tại [Implementation handoff](../evidence/CREATOR-COMMERCE-IMPLEMENTATION-HANDOFF.md).

### 12.1 Bootstrap and first safety slices — 28/11/2026

- Native managed worktree created from `e0369d18`; only existing local Development configuration copied privately. No new DB/infrastructure stack. Existing dirty AI/Auth/Learning files remain untouched. AI thread coordination reserves shared source/process windows and SePay B browser.
- Frozen dependency install with scripts disabled completed; offline attempt lacked a tarball, online frozen install recovered without lockfile/dependency change. Shared packages built; existing six Prisma clients generated, no migration/reset/reseed.
- Preflight resolves overlapping WPs into disjoint Public, Studio, publish-safety and root Payment/SePay scopes. No automatic commits. User authorization delegates C10 proof-contract decision; independent review remains mandatory.
- Payment unit baseline32/32. F11 receipt-retry regression observed RED (1failed/11passed), then GREEN12/12: receipt ID/order/amount/account equality avoids false reconciliation; second transfer and changed receipt facts remain reconciled. No runtime/provider acceptance implied.
- C11 new actor-scoped Creator sales read API `/payment/api/instructor/orders` uses bounded pagination/filtering and snapshot titles; no buyer/bank/provider metadata. Tests observed RED2missing-method cases then GREEN11/11 including existing earning tests. Studio integrates typed action/page.
- C05 publication fence and Public/Studio implementation in progress; root owns C10 proof contract, Payment migration, Test Mode setup and all shared runtime mutations.

### 12.2 Integration, independent review and actual provider checkpoint — 28/11/2026

**Current phase: IMPLEMENTATION / DEVELOPMENT VERIFICATION.** Historical planning-only statements describe the audit baseline; the PO implementation amendment controls current execution. This checkpoint does not close V01–V28 as a group.

- C01/C02 source integrated into the existing F: checkout: SQL Directory aggregation/filter/count/sort/paging, SQL Path search with correlated profile matching, card-summary DTO/batched hydration, standalone Content discovery and profile/navigation improvements. Catalog and Web typechecks pass. Real APIs returned Directory9, Path17 and Content54 on the sampled dataset; public browser acceptance passed2/2, with further zoom/performance checks recorded separately.
- C04/C07/C11 Studio implementation and independent source review complete: truthful partial/unavailable metrics, navigation, owner sales UI, current-page safe CSV, stale response fences, assessment version selection and review recovery. Focused Web tests11/11; integrated browser operations remain in progress. No failed owner call is converted into a fabricated zero.
- C05 checks include the post-snapshot draft-revision lock, readiness revision from the same snapshot, canonical saved thumbnail through the owner entry point, and guarded database verification preserving an already published version and immutable lesson snapshot. Final focused Catalog106/106 offline plus2/2 guarded DB cases; the full regression run exposed four obsolete query fixtures, which were corrected and passed21/21 across affected files plus DB safety.
- C10 proof is an independent Admin's manual bank-evidence attestation, not provider verification. Definitive non-execution is required for NOT_SENT; an ambiguous or pending instruction stays UNKNOWN. SENT reserves the original bank reference and original attempt as VERIFIED_SENT, blocks reject/start, and settles once. Exact durable receipt, reauth payload binding, immutable initiator and reference uniqueness were independently reviewed. Three nullable Payment columns and indexes applied through the approved migration target; no reset/reseed/new database.
- Payment owner regression259/259 included guarded real database races; final parser/receipt/refund focused39/39 and independent Payment73/73 passed. Admin payout drawer cross-target reveal/reauth state and stale async updates were corrected and independently accepted at source level. Real Auth/two-Admin browser verification is in progress.
- C00E/C08/C09 actual Test Mode: NEX recognition enabled (30 suffix characters), canonical HTTPS callback, NEX prefix filter and retry persisted/read back. Callback-only loopback ingress, request budget, exact-byte forwarding and generic errors independently reviewed;5/5 offline ingress tests. No entire Gateway/internal owner was exposed.
- **New finding F23:** an existing shorter SePay prefix extracted10 characters from a valid33-character NEX memo. Real signed callback reproduced ORDER_NOT_FOUND. The parser now accepts only the observed matching truncated prefix or an unambiguous matching full code; conflicting explicit codes fail closed. RED/GREEN tests cover the observed case and conflicts. Original provider transaction55308 was replayed through Test Mode, completed its original order once, published its outbox and granted the original CourseVersion. Another replay produced DUPLICATE_COMPLETED without another earning. The original unmatched reconciliation item was resolved through the existing authenticated OWNER_REVIEWED command with its actual receipt reference.
- Fresh provider E2E passed1/1: COURSE order `813e249e-b992-49f9-a7e2-6baab6533a5f`1000VND, then partially-owned CREATOR_PATH order `a63b06fc-866f-40d3-8215-b2d6548218a9`2000VND. Actual SePay simulations, HMAC-verified callbacks, owner orders/earnings, real Kafka/outbox and Learning grants were observed. None-owned Path quote3000; partial quote2000; all-owned quote0; original enrollment not duplicated. Test fixtures were archived/suspended through owners after success; financial/evidence histories retained.
- C03 offline Auth80/80 passed. Real apply/approval/privacy work continues; invitation OTP observation is a separately documented prerequisite. No test bypasses OTP by inserting a ticket or deleting audits.
- Runtime remains the one existing Development stack. Only reviewed Payment/Catalog children were replaced, with process identity/target guards and coordination with AI Plan1. Its dirty Auth/AI/Learning/packages/metadata sources remain preserved. No AI Architecture/model-routing change belongs to this plan.

Execution evidence and remaining boundaries: [Creator Commerce verification record](../evidence/CREATOR-COMMERCE-VERIFICATION-2026-11-28.md). Independent reports and exact command logs remain in the task SDD workspace; durable handoff evidence is progressively copied into `docs/evidence`.

### 12.3 Continued browser and finance verification

- Final Catalog regression531/531 and Web657/657 passed. These totals precede the latest small Public render correction; targeted checks follow that correction rather than reclassifying earlier evidence.
- Real two-Admin payout acceptance3/3 passed through current Auth, Kong, Payment and Web: revealed-account/reauth isolation, delayed responses, SENT original-attempt settlement and definitive NOT_SENT recovery. Fixture run and exact retained payouts are recorded in the verification record. No actual bank transfer occurred.
- **New finding F24:** server-filtered Path cards were discarded by a mistaken UI predicate whenever `priceCounts` was present. Actual Creator Path browser journeys reproduced the missing published Path. The predicate now keeps the owner-filtered page and applies client filtering only to legacy responses without facets. Independent focused review/regression is underway.
- The Path conflict workflow again exposes a read-only server document comparison before the explicit revision-load command. The local input remains intact until that command. Browser regression continues through publication/free access and recovery.
- C07 analytics and C03 onboarding continue under a replacement agent after the earlier subagents reached their usage limit. Their incomplete browser runs are not passing evidence. Runtime Admin login/logout windows are coordinated with AI Plan1; ordinary Creator test fixtures use the second existing Admin where possible.
- C09 bounded fault-injection preparation is assigned separately. It must target one run-owned CourseVersion only, keep all ordinary owner traffic intact, and restore the original environment. No shared database outage or Learning replacement has been performed for that lane yet.

### 12.4 PO stop and integration handoff

PO yêu cầu dừng sửa, hoàn thiện tài liệu phần đang làm và hợp nhất/dọn worktree. Các agent đã dừng; không kích hoạt proxy/DLQ campaign, không tạo thêm giao dịch và không tiếp tục fix các ca E2E còn lỗi. Handoff ghi riêng PASS, chuẩn bị chưa chạy và failure cuối cùng. Đây là checkpoint PARTIAL, không nghiệm thu toàn bộ14WP/V01–V28.

Code Creator được hợp nhất cục bộ theo manifest riêng; bảo toàn mọi thay đổi AI/Auth/Learning và shared files của agent khác. Không push/Production deployment, không reset/reseed và không xóa lịch sử tài chính/evidence. Tài liệu handoff cùng các review được lưu trong `docs/evidence`; dữ liệu vận hành riêng tư và log gốc được giữ ở khu vực task-local, không commit credentials hoặc browser state.

<a id="creator-completion-planning"></a>

## 13. Completion audit & product scope amendment — 28/11/2026

### 13.1 Authority, phương pháp và trạng thái

**Scope hiện tại: AUDIT & COMPLETION PLANNING ONLY.** Đây là phần tiếp nối Master Plan này, không phải Master Plan mới hoặc lệnh tiếp tục 14 WP cũ. Baseline source tại lượt audit: checkout `F:/khoaluan_final/nexedu`, HEAD `b746d1c2e4130a52e447431a61669e38a0e7cd50` và working tree đang có thay đổi AI Recovery/Governance. Không start/stop/restart/build service, đổi Payment, gọi provider, tạo application/content/path/order/payout hoặc truy vấn DB trực tiếp. Đăng nhập bằng Creator Development hiện có để đọc UI; không dùng Admin1, không logout/revoke phiên của người khác.

Đã đối chiếu: [handoff cuối](../evidence/CREATOR-COMMERCE-IMPLEMENTATION-HANDOFF.md), [verification checkpoint](../evidence/CREATOR-COMMERCE-VERIFICATION-2026-11-28.md), các report Public/Studio/Publication/Finance/Security và DRAFT DLQ trong `docs/evidence/creator-commerce/`, §§7–12 ở trên, [Guest/Learner UX Plan](../superpowers/plans/2026-11-25-nexedu-v1-2-guest-learner-ux-redesign-plan.md), Admin Master Plan §§10–11, Master Product Plan, ADR-006/007, schemas/source/callers hiện hành. Unified Agent Plan §24 và Agent Architecture Standards chỉ được đọc để giữ ranh giới Gemini; không đổi hướng hay sửa công việc AI. Một số link lịch sử `tasks/plans/creator/*` không còn tồn tại trong checkout; không coi chúng là plan execution hiện hành.

Ký hiệu phần bổ sung: **S** source đã đọc; **R** browser read-only mới; **H** kết quả thực thi lịch sử được handoff báo cáo; **U** chưa kiểm chứng. Không đổi H thành fresh PASS. Không xem loading snapshot hoặc test chưa chạy là defect. Audit gồm route inventory toàn Studio, source các editor/owner liên quan và browser các trang có thể đọc bằng tài khoản hiện có; chưa phải kiểm thử mọi thao tác editor.

### 13.2 Kết luận previous implementation review

| Nhóm | Đã triển khai / đã giải quyết, cần tái sử dụng | Còn lại đúng phạm vi |
|---|---|---|
| Public query / Directory / Profile, C01–02 | SQL filtering/count/paging/sort, bounded card hydration, URL state, profile có Content, sửa predicate làm mất Path cards. H: populated Public journey và profile từng 1/1; component 5/5. | S+R: target vẫn Content + Path; đổi composition/caller/filter về khóa học. Auth projection 500 fail-closed là giới hạn dung lượng, không lỗi đã tái hiện ở 9 Creator. Không viết lại query subsystem. |
| Studio C04/07/11 | Navigation/mobile focus trap; số liệu có unavailable state; CSV chống formula/current-page scope; stale response fences, assessment version identity, review retry, safe profile fallback; sales API owner-scoped. | UI hiện ưu tiên Content/Path, nhiều thuật ngữ kỹ thuật, màn Học viên chỉ Path, Q&A hai ngữ cảnh. Runtime cho form/list/empty có bằng chứng đọc; operational writes và privacy/FAQ đầy đủ vẫn U. |
| Publication C05 | Lock + draftRevision recheck, readiness gắn snapshot revision, canonical thumbnail, command replay, immutable versions/pins. S: CourseVersionService; H: 106 offline và 2 DB cases, full Catalog 531/531 ở checkpoint. | Không mở lại stale publish race như lỗi chưa sửa. Reuse locks khi mở lại Course creation và dùng Content trong Course; kiểm integrity media/assessment khi thay composition. |
| Payment / Security C08/10 | Signed SePay authority, parser truncated-prefix regression, same receipt idempotency; earning/outbox, UNKNOWN original-attempt reconciliation, scoped reauth, independent bank-evidence attestation, bank-reference uniqueness, reveal isolation. | H: Payment 259/259, provider Test Mode 1/1 (COURSE + Path), two-Admin 3/3 là baseline. Không kiểm lại toàn bộ Payment hoặc bật lại tunnel/config chỉ vì đổi UI. Sửa chính xác các caller bị mô hình khóa học tác động. |
| Fulfillment C09 | H: real outbox/Kafka/Learning grants cho giao dịch đã chạy, owned-line quote và entitlement pins. | DLQ/fault-recovery chỉ DRAFT, chưa có campaign. Không được gọi thiếu test là mất entitlement thực tế. COURSE fulfillment không cần Catalog lookup như Path; bỏ yêu cầu fault lane Path khỏi đường nghiệm thu bán mới nếu Path đã retire. Giữ recovery nghĩa vụ lịch sử. |
| Onboarding C03 | Auth application/approval/invitation/OTP/credential guards hiện hữu; H: Auth 80/80 offline. | Lần E2E cuối không thấy submit button sau login; chưa submit/approve/invite/OTP. Đây là failure journey cần chẩn đoán, chưa chứng minh lỗi Auth backend. Account fixture suspension chưa readback trong handoff. |
| Composer C06 | Path CAS/read-only conflict comparison/publication và provider purchase có evidence một phần. | Hai ca composer cuối fail draft-save status 5 giây; tăng wait chưa rerun. Không tiếp tục redesign Path thành sản phẩm thứ hai; reuse kỹ thuật phù hợp ở Course và giữ reader/history cũ. |
| Media / legacy / tài chính còn lại | Có video/manual transcript/PDF, statements, refund/payout controls và safety gates. | Media recovery chưa chạy; spec có duplicate manual transcript POST cần kiểm source trước sửa. Broader refund/source revocation, missing earning repair, payout creation và support CLOSED/privacy chưa nghiệm thu đầy đủ. Không xóa các capability để đóng task. |

Các số 531/531 Catalog và 657/657 Web là **H tại checkpoint worktree trước các thay đổi AI hiện tại**, không phải kết quả chạy lại trong audit. Toàn bộ C12/V01–V28 vẫn PARTIAL; không lặp toàn bộ test matrix cũ nếu scenario thuộc mô hình đã bỏ. Giữ regression bảo vệ các quyền/lịch sử còn phục vụ.

### 13.3 Finding còn hiệu lực và lệch mục tiêu mới

| ID / mức / bằng chứng | Vấn đề, tác động và cách xử lý nhỏ nhất |
|---|---|
| CP01 / P1 product / S+R | `course.controller.ts:1242` chặn Creator tạo mọi kind khác CONTENT. `/courses/create` redirect `/contents/create`; sidebar không có Khóa học, `/courses` ghi “Khóa học cũ”. Không thể đạt yêu cầu mới chỉ bằng đổi label Path. Mở lại flow COURSE trong owner và UI, giữ ACTIVE/ownership/validation. |
| CP02 / P1 product / S+R | Public `/creator-content` query kind CONTENT; Profile gọi CONTENT + Path riêng; Content creation có giá/free-paid, Path bán gộp. Ba bề mặt thương mại trái brief. Chỉ Course mới được discovery/quote/checkout mới; xử lý tại owner cùng Web, không chỉ ẩn tab. |
| CP03 / P1 contract gap / S | Skill import hiện chỉ nhận source SKILL đã PUBLISHED/RETIRED, target COURSE, cùng owner và có rule premium Skill. Composition refs/fingerprint và snapshot copy có sẵn; không có source CONTENT → Course hoàn chỉnh. Đây là phần thích nghi hiện hữu cần thiết, không phải đã hỗ trợ reuse chỉ vì Course dùng chung bảng. Không thêm product/library entity. |
| CP04 / P2 mobile / R | `/creator-content` tại 390×844: form một hàng, textbox rộng **26px**, nút Áp dụng có right≈414px ngoài viewport 390px; document scrollWidth vẫn 390 vì vùng ngoài bị cắt. Screenshot và DOM bounds cùng xác nhận. Completion phải kiểm control bounds/khả năng thao tác, không chỉ scrollWidth. |
| CP05 / P2 UI / R+S | Directory 390px: card đầu bắt đầu y≈579px, cao≈447px; bio dài chiếm nhiều diện tích, hiển thị hai count Content/Path. Profile vẫn hai shelf và card hiển thị `0 bài` ở sample mà catalog cùng nội dung hiển thị `1 bài`. Kiểm summary DTO/mapper trước khi sửa; chưa kết luận dữ liệu owner sai. |
| CP06 / P2 UI / R | Analytics hiển thị “API”, “Payment Service”, “Course Service”, “Gross”, “NET EARNING”; reviews có “evidence/provenance/criterion”. Không phải raw exception đã tái hiện, nhưng là implementation copy không giúp Creator quyết định. Dùng tiếng Việt nghiệp vụ và metric definitions ngắn. |
| CP07 / P2 workflow / S+R | Dashboard hướng “Tạo Content”; Học viên chỉ theo Path; Q&A tách Course và Content; Orders filter Content/Path. Sắp xếp lại ngữ cảnh khóa học, không bỏ dữ liệu/handler Q&A, grading, analytics hoặc export. |
| CP08 / P2 lifecycle / S+R | Legacy Courses còn review-status/admin approval copy; source Content/library phải publish như sản phẩm công khai mới dùng được trong Path. Tách “lưu nội dung để dùng trong khóa học” khỏi “xuất bản khóa học”, dùng direct-publish owner hiện hữu, không thêm approval vòng mới hay version-management UI. |

CP01–03/08 là chênh lệch với **chỉ đạo PO mới**, không kết luận tác giả implementation cũ làm sai baseline đã được duyệt. F08/F09/F10/F12/F17/F18 đã có remediation; chỉ mở lại khi fresh regression chứng minh hỏng.

## 14. Mô hình sản phẩm đơn giản và tái sử dụng source

### 14.1 Quyết định và lựa chọn

**Đã chốt bởi PO:** Khóa học là sản phẩm công khai duy nhất; Creator sở hữu nội dung nhỏ để biên soạn/tái sử dụng. Không public catalog/mua Content hoặc Creator Path. Không thêm entity/subsystem, Marketplace/LMS feature, version manager hoặc approval workflow mới.

Khuyến nghị kỹ thuật: **Course/CourseVersion làm aggregate sản phẩm; Course kind CONTENT hiện hữu làm thành phần thư viện riêng**; Skill/CreatorLearningPath còn lại phục vụ compatibility cần thiết. Tên model/kind nội bộ không đưa lên navigation. Tái sử dụng editor, draft locks, composition JSON, asset refs và publish command thay vì đổi tên bảng hoặc tạo `Product`/`ContentLibrary`/`SharedLesson`.

Hai phương án đã cân nhắc: (a) chỉ đổi tên Path thành Khóa học ít thay UI nhưng vẫn quote theo Content và giữ hai commerce/enrollment semantics; không giải quyết mô hình; (b) tạo aggregate Course mới thay cả hai làm tăng migration/subsystem và vi phạm yêu cầu. Chọn mở lại Course hiện có; Path composition chỉ là nguồn tham khảo/reuse, không phải mô hình bán mới. Đây là khuyến nghị kỹ thuật, không hỏi PO chọn tên bảng/API.

| Khái niệm | Vai trò sau completion | Cần bảo toàn |
|---|---|---|
| Course kind COURSE | Khóa học: identity/slug, syllabus, giá khóa học, preview, publish/enroll/order. Có thể chỉ một bài nếu đáp ứng readiness hiện hữu; không ép số bài tùy tiện. | CourseVersion/SectionVersion/LessonVersion, saved draft, promise, completion/assessment contracts. |
| Course kind CONTENT | Nội dung của tôi: video/bài đọc/PDF, practice/assessment và canonical media hiện hữu. Lưu nội dung trong Studio; không giá bán, không public product publish/checkout. | Ownership, draftRevision, content document và immutable source snapshot nếu cơ chế hiện hữu cần; không xóa record đã có refs. |
| Skill | Không một loại sản phẩm hoặc module mới. Nhập/duy trì dữ liệu cũ khi cần qua compatibility; bỏ entry tạo mới và thương mại riêng. | Composition/source fingerprint/media/transcript refs cũ, không rename ID hoặc source history. Canonical Roadmap Skill không bị thay đổi. |
| CreatorLearningPath | Ngừng bán mới, bỏ active authoring/discovery. Reader/manifest/order history cũ vẫn đọc được khi tồn tại. Không bắt Creator rà soát/chuyển đổi demo. | Immutable publications/manifests, FREE/SEQUENTIAL behavior cho người đã có quyền, receipt/order lines. |
| Canonical Roadmap/Item | Giữ vai trò nền tảng và learner flow đã có. Mapping tài nguyên không được biến Content thành sản phẩm bán lẻ trở lại. | Owner/access checks, existing reader/return intent và knowledge evidence; không mở redesign Roadmap/AI. |

### 14.2 Nội dung dùng chung: cập nhật có chọn lựa, không live-link

**PO đã chọn:** sửa nguồn một lần; Creator chủ động cập nhật **từng bản nháp khóa học**, xuất bản riêng. Không tự đồng bộ mọi bản nháp, không thay khóa học đang bán hoặc phiên bản người đã ghi danh chỉ vì nguồn đổi.

Luồng tối thiểu bằng cơ chế hiện có:

1. Creator lưu nội dung thư viện. Tận dụng draft/source snapshot hiện hữu; snapshot nội bộ không đồng nghĩa public publication của thành phần. Không xây hệ thống revision mới. Không để content chưa lưu lọt vào Course publish.
2. Thêm nội dung cùng owner vào Course draft bằng composition refs/source fingerprint + bản sao nội dung vào curriculum của Course. Adapt đường `skill-imports` hiện có, không tạo service mới. Bỏ commercial premium-source gate cho **nội dung riêng mới** vì nguồn không bán; giữ legacy semantics nơi history còn cần.
3. Khi sửa nguồn, Course đã dùng vẫn giữ snapshot đang có. Hiển thị bản nguồn thay đổi trong vị trí chọn/cập nhật nội dung hiện hữu, không dashboard dependency mới. Tra composition JSON/ref hiện có tại Catalog theo owner; chưa cần graph/index subsystem.
4. Creator chọn một khóa học để cập nhật. Xác nhận nếu replacement ghi đè sửa riêng ở phần nhập; giữ local input khi conflict. Reuse `commandId`, `expectedRevision`, owner lock, atomic draft write, replay receipt. Cùng source fingerprint thì no-op/idempotent; không tạo thay đổi giả.
5. Kiểm lại media/private delivery, article/PDF document, practice, assessment/outcome mapping, completion rules và các stable keys của draft. Không coi Skill import hiện tại đã copy đầy đủ CONTENT/PDF/assessment. Source archive/delete không được phá byte/version còn được Course/enrollment tham chiếu.
6. Xuất bản Course bằng sole publish command sẵn có. Chỉ thay latest-public pointer và snapshot mới; pins, lesson evidence/resume/completion, certificate, order/fee snapshot, earning/refund/payout lịch sử giữ nguyên. Không backfill/repin tự động, không bulk publish, background sync hay learner-upgrade flow.

**“Không cần version” của PO:** không phát triển hoặc phô bày quản lý phiên bản cho Creator/Learner. Bảo toàn snapshot/pin kỹ thuật đã có theo yêu cầu ban đầu và ADR-006/007; không làm dự án xóa version/pins, không thêm version chooser/diff/migration capability. UI chỉ nói “Bản nháp”, “Đã lưu”, “Có thay đổi chưa xuất bản”, “Đang công khai”. Nếu PO muốn thay đổi cả quyền học của enrollment cũ, đó là thay đổi contract khác, không tự suy từ việc bỏ version UI.

### 14.3 Lifecycle và dữ liệu demo

Creator ACTIVE tự xuất bản **trực tiếp sau readiness hợp lệ**, không chờ Admin duyệt. Reuse thao tác xuất bản hiện có; không thêm job tự publish theo save. Admin duyệt **gia nhập Creator** vẫn giữ vì scope registration → approved; bỏ duyệt trước mỗi khóa học. Admin moderation/security controls đã có được giữ nhưng không làm một approval gate mới. Không republish để bỏ moderation hide.

Ngừng bán Content/Path cũ ở cutover; PO xác nhận dữ liệu hiện là demo, **không cần vòng Creator rà soát/migration nghiệp vụ**. Nếu cần có thể seed lại demo khóa học trong execution được mở sau này. Không giữ bán cũ chỉ để tránh sửa demo. Audit này không seed/reset. Seed sau này dùng script owner hiện có, phạm vi demo rõ, không blanket reset/reseed toàn stack, không xóa receipts/ledger/grants/evidence/AI history; không chuyển ProductType hoặc rewrite order cũ thành COURSE. Reader/history compatibility giữ bằng đường hiện có, không xây “legacy platform” mới.

## 15. Comprehensive UI/UX inventory và disposition

### 15.1 Quan sát trực tiếp và giới hạn

Browser MCP đọc `localhost:3000`, desktop 1280px và mobile 390×844 ngày 28/11/2026. Public quan sát được **54 Content**, **9 Creator**, profile `/creators/demo-platform` có hai shelf. Creator hiện có đọc được Studio overview, Content create, Path empty và analytics zero-data sau khi tải xong. Đã mở các route list/operations/account ở bảng dưới; một số snapshot ban đầu chỉ loading và không được dùng để khẳng định data load PASS. Không bấm create/save/publish/upload/bank/payout/reminder. Tài khoản này không có nội dung: các dynamic detail/editor có **S**, chưa có runtime thao tác trên fixture sở hữu hợp lệ. Không giả mạo ownership hay tạo fixture để lấp audit.

Screenshot desktop analytics xác nhận shell blue-glass hiện có, header/copy dài, chart empty chiếm phần lớn viewport trước số liệu và bảng kê. Screenshot mobile Content xác nhận CP04. Directory có card bio dài; cần tiết chế composition trong design system hiện hữu, không đổi brand/font/preset/global CSS. Chưa chạy Axe, full keyboard/contrast/true browser zoom hoặc đo production performance trong lượt này.

### 15.2 Route-by-route completion inventory

Prefix `S/` dưới đây = `/creator/studio/`; source tương ứng ở `apps/web-client/src/app/(creator)/creator/(workspace)/studio`. **Giữ chức năng** không đồng nghĩa giữ nguyên mọi màn riêng.

| Bề mặt / mức quan sát | Giữ / hợp nhất / đơn giản / bỏ khỏi active experience | Completion UX |
|---|---|---|
| `/contribute`, `/contribute/status`, `/creator/request-access`, `/register/creator`; S, H fail C03 | Giữ application → Admin approve → invite/OTP → ACTIVE; aliases `/creator/apply`, `/creator/application`, `/become-instructor` một return flow. | Một trạng thái hồ sơ, private evidence, lỗi gửi lại/expire; phân biệt tài khoản Learner và Creator, không đổi role Learner. Chẩn đoán submit-button failure trước kết luận. |
| Studio shell + overview; S+R | Giữ AppShell/sidebar/focus trap; primary **Tạo khóa học**, library là secondary. | Tổng quan → Khóa học → Nội dung của tôi → Học viên → Thu nhập; Q&A/reviews/support và Hồ sơ vẫn truy cập được. Đưa việc cần làm lên trước KPI/biểu đồ, zero khác unavailable. |
| `S/contents`, `/create`, `/[courseId]`, `/detail`; S+R list/create, S detail | Giữ thư viện riêng và editor/preview, bỏ pricing/free-paid, discovery/public-product publish. | Tên, định dạng, cập nhật, sử dụng trong khóa học; thêm vào/chọn cập nhật Course từ composer. Tạo/lưu xong có đường quay lại khóa học; bảo toàn input sau lỗi. |
| `S/courses`, `/new`, `/create`; S+R | Trở thành quản lý khóa học chính; bỏ “cũ”, bỏ redirect tạo Content. | List/search/status và primary tạo khóa học, không duplicate Content/Path catalogs. Draft/published/hidden/paused có nghĩa riêng. |
| `S/courses/[courseId]`, `/detail`, `/curriculum`, `/single-video`; S | Reuse `CreatorResourceEditor`, preview và single-video editor; curriculum alias mở đúng step. | Một workspace: Thông tin → Nội dung → Giá & xuất bản; chọn nội dung thư viện hoặc biên soạn bằng control hiện có; không wizard sản phẩm mới. Save/preview/publish rõ, readiness có link tới chỗ cần sửa, không hiển thị nội bộ fingerprint/owner. |
| `S/skills`, `/create`, `/[courseId]`, `/detail`; S+R list | Không active nav/tạo/bán; giữ mở record cũ nếu được tham chiếu. | Không bắt người dùng hiểu Skill/Content/Course cùng lúc; canonical Skills không đổi. |
| `S/learning-paths`, `/[pathId]`; S+R list, S editor | Bỏ active create/publish/sale; không redesign Path composer mới. | Lấy lại pattern reorder/CAS/conflict khi có ích cho Course; giữ historical links, không redirect pathId thành courseId giả. |
| Assessment/media/practice trong editor; S | Giữ upload/readiness/manual transcript/PDF/practice/assessment; không thêm AI assistance mới. | Trạng thái upload/lỗi/thử lại/lưu rõ; chọn đúng existing assessment context; kiểm private asset access từ reused content trong Course. |
| `S/courses/[courseId]/learners`, `S/learning-analytics`; S+R analytics | Đưa quản lý học viên về Course; table/filter/export và historical Path analytics còn đọc đúng context. | Không nav “Học viên” rồi chỉ thấy Path. Giữ scoped pagination/current-page CSV/stale fence; chi tiết tiến độ đọc Learning thật. Không tạo BI module. |
| `S/qa`, course `/faqs`; S+R QA | Hợp nhất lối vào theo khóa học; private note và FAQ vẫn hai quyền khác nhau. | Chưa trả lời trước, tìm đúng bài học; không lặp hai queue gây nhầm Course/Content; FAQ chỉ public qua thao tác có quyền, không public private note. |
| `S/reviews`; S+R | Giữ chấm thực hành/rubric/evidence tại Learning. | Việt hóa “Bài cần phản hồi”, tiêu chí, trạng thái lưu; loading/error/retry, quyền reviewer giữ nguyên. |
| `S/analytics`, `S/orders`, `S/settings`; S+R | Nhóm dưới Thu nhập: tổng quan + đơn hàng + nhận tiền/rút tiền; không bắt buộc gộp toàn bộ thành một component. | Số dư/việc cần làm trước chart; labels doanh số/phí/thu nhập/đang giữ/đã chi, kỳ tính rõ. Order mới chỉ khóa học, lịch sử loại cũ vẫn mô tả thật. Không đổi fee/hold policy hoặc gate Payment. |
| `S/profile`, global `/profile`; S+R Studio | Hồ sơ công khai Creator riêng mục đích với account settings; bỏ các đường vòng không cần thiết. | Bio/avatar/chuyên môn/liên kết, xem hồ sơ công khai; account/avatar privacy, upload/delete failure retention. |
| `S/support`, `S/communities`, `S/certificates`; S+R mở route | Support giữ; Communities source redirect `/support?topic=community`; Certificates redirect courses. Không dựng lại module đã retire. | Support đóng ticket/reply/private attachments có recovery; chứng chỉ giữ trong chức năng Course/Learning hiện có, không module quản lý mới. |
| `/creator-content`; S+R desktop/mobile | Giữ URL làm **danh sách khóa học** để giảm chuyển route, metadata/copy/query kind COURSE. Không danh sách bán nội dung lẻ, không tab Path. | Search, creator, giá, sort, pagination theo owner; mobile search full row, filters wrap/grid, button trong viewport. One card → course detail. |
| `/creators`; S+R desktop/mobile | Giữ Directory; chỉ count/shelf khóa học công khai thay Content/Path. | Card ngắn tên/chuyên môn/tóm tắt/count, bio dài ở profile; không fake trust/rating, không xóa demo disclosure. Empty Creator profile vẫn hợp lệ. |
| `/creators/[slug]`; S+R sample | Giữ profile và **một shelf khóa học**, bỏ shelf Content/Path. Community không thành requirement mới. | Intro gọn, chuyên môn/liên kết, course list/paging; secondary API failure không làm mất profile. Giải CP05 card counts. |
| `/courses/[slug]`, `/resources/[versionId]`; S | Reuse Course detail/preview/checkout; tài nguyên là preview hoặc học qua quyền Course, không thêm nút mua từng phần. | Nội dung học, tác giả, giá toàn khóa, ai phù hợp, yêu cầu, CTA đăng ký/mua/học tiếp đúng quyền; return intent từ directory/profile. |
| `/creator-paths`, `/creator-paths/[slug]`, `/courses` aliases; S | List cũ về course catalog có query mapping; detail cũ chỉ compatibility có nghĩa, không silent slug/id remap. | Ngừng CTA bán/ghi danh mới loại cũ ở owner và Web; người có quyền đi tiếp reader, lịch sử đơn nguyên vẹn. |
| `/dashboard/courses`, `/dashboard/creator-paths`, `/dashboard/orders`, `/learn/*`, Roadmap resources; S | Không redesign ngoài ranh giới integration. | Mua Course → chờ cấp quyền → học/resume đúng pin; access cũ và lịch sử không mất; không bán Content trở lại qua Roadmap entry. |

### 15.3 Tiêu chuẩn thiết kế và nghiệm thu giao diện

Reuse `AppShell`, `PublicPageShell/Header`, `PageHeader`, semantic tokens trong `globals.css`, Button/LinkButton, existing Form/Zod, Table/Pagination, EmptyState/ErrorState/LoadingState, ConfirmDialog. Tham chiếu composition Guest/Learner và Admin đã hoàn thiện, không copy implementation diagnostics/copy từ chúng. Operate cho Studio; Public ưu tiên hiểu khóa học và hành động đăng ký. Không thêm font/dependency/design system.

Desktop: header ngắn + một primary action; library/course list là vùng chính; editor có content outline cạnh vùng soạn; secondary actions gom đúng chỗ. Mobile: sidebar đóng mặc định, focus trap/restore; header/actions xuống hàng; search full width, filter 1–2 cột; table dùng vùng cuộn có nhãn hoặc row layout phù hợp; actions học/lưu/xuất bản luôn thao tác được. Không dùng overflow hidden để che control lỗi. Dashboard/thu nhập đặt số liệu hữu ích trước chart empty; giữ dữ liệu cũ có nhãn khi refresh, không giả zero.

Mọi surface có loading/empty/error/partial/success phù hợp, keyboard/focus, pending/double-submit protection, input retention, tiếng Việt và safe business errors. Nghiệm thu bằng viewport thật 390px và 1280px, 200% browser zoom, long text, positive cards và keyboard; Axe là hỗ trợ, không thay kiểm thực tế. Không coi thiếu PRODUCT.md/DESIGN.md là lý do tạo thêm dự án brand trong task này.

## 16. Main workflow, API và integration disposition

| Bước | Owner/đường hiện hữu | Hành vi completion và ranh giới |
|---|---|---|
| Đăng ký → duyệt → kích hoạt | Auth application/invite/OTP; Web contribute/activation | Giữ một lần duyệt gia nhập, eligibility ACTIVE ở Web và owner. Không seed credential để giả PASS activation. |
| Biên soạn nội dung riêng | Catalog instructor/course draft + Platform media | Giữ content formats/documents; private library saves không công khai bán; cấm cross-owner edit/reference. |
| Kết hợp thành khóa học | Catalog `course.controller.ts`, `creator-skill-composition.ts`, `course-version.service.ts` | Tái sử dụng composition/draft locks; thích nghi CONTENT → COURSE và private source snapshots. Không `latest` mutable lookup khi Learner đọc published curriculum. |
| Xuất bản | `POST /course/api/courses/:id/publish`, preflight/publish-guard | Direct publish có readiness/ownership/revision; không Admin course approval, không update status qua PUT để bypass. |
| Khám phá | `/creator-content`, `/creators`, profile → Catalog public Course query | kind COURSE only, public eligibility/moderation/sale policy, paging/count/summary đúng; no new Path/Content sale surface. |
| Miễn phí / thanh toán | Learning free-enroll; Payment COURSE quote/order/SePay | Giá toàn khóa, không cộng giá từng Content, không tự trừ “đã sở hữu bài lẻ”. Order pin và fee snapshot hiện có. Path line quote chỉ dùng historical contract còn nghĩa vụ. |
| Fulfillment → học tập | Payment outbox/Kafka → Learning enrollment/entitlement → `/learn/*` | COMPLETED khác access ready; retry owner idempotent; progress/resume/assessment/completion gắn pin. Không duplicate enrollment/earning từ shared content. |
| Thu nhập → nhận tiền | Payment earnings/refund/payout + Auth scoped proof | UI dùng API hiện có, không tính net từ course cards. Duyệt payout khác settlement; UNKNOWN giữ original attempt, không tạo lại transfer. Không mở Live/billing/config. |

Phạm vi source phải reach khi execution: Public pages/cards/Navbar/Footer/home links; Creator workspace/layout và editor callers; `actions/instructor/{courses,requests,...}`, `actions/creator-learning-path`; BFF hiện có nếu route có BFF, `api-client.ts` → Kong; Catalog course/path/instructor controllers/query/publish/domain; `packages/types` resource/content/composition; Learning media delivery/entitlement/assessment và Payment quote/order/sales tại đúng owner. Không thêm public prefix hoặc đổi Kong topology chỉ để rename UI.

Ngừng bán ở **tất cả owner entry mới**: public list/detail CTA, free-enroll cho Content/Path, quote/order Path và standalone CONTENT, kể cả direct API/deep link/roadmap resources; read history/fulfillment đã thanh toán vẫn giữ. Không reject callback/fulfillment/reconcile của order đã có vì sản phẩm bị ngừng bán. Cutover cần phân biệt order pending trước cutoff với **new order**: khuyến nghị tiếp tục xử lý order đã phát hành theo snapshot/expiry hiện hữu, không tạo thêm order legacy; không hủy hoặc sửa tiền trong audit. Không xóa API read/internal version/receipt/DLQ chỉ vì bỏ navigation.

## 17. PO decisions, trade-offs và phạm vi đã chốt

PO trả lời trong chính lượt audit; không hỏi lại quyết định kỹ thuật thường lệ.

| ID | Quyết định PO | Áp dụng và trade-off |
|---|---|---|
| D1 — CONFIRMED | Khóa học là sản phẩm công khai duy nhất; nội dung nhỏ chỉ authoring/content management. | Public và commerce mới về COURSE. Library không có giá/sales. Chấp nhận phải thích nghi owner creation/import; không rename Path để tránh việc này. |
| D2 — CONFIRMED | “Cập nhật từng bản nháp, xuất bản riêng”. | Có thêm thao tác chọn cập nhật nhưng Creator kiểm soát tác động; không cập nhật dây chuyền hoặc đổi quyền học cũ. |
| D3 — CONFIRMED | “Ngừng bán… dữ liệu demo… không cần… rà soát… cần thì seed lại”. | Bỏ content-review/conversion campaign và không giữ hai thị trường trong chuyển tiếp. Chuẩn bị demo Course bằng existing seed nếu cần khi mở execution; không audit mutation, không reset dữ liệu AI/financial evidence. |
| D4 — CONFIRMED | “Tự động… không cần Admin duyệt… không cần version… tối ưu hiện có, không phát triển mới”. | Creator ACTIVE xuất bản trực tiếp bằng command hiện có sau readiness. Không pre-publication approval, không version-management UI/upgrade feature. Snapshot/pin kỹ thuật đã có giữ để an toàn; không thêm auto-publish worker. Admin duyệt gia nhập và safety moderation không bị suy ra là phải xóa. |

**Không còn quyết định nghiệp vụ bắt buộc đang chờ PO** cho hướng completion ở trên. Phần giải nghĩa “không version” đã được nêu lại với PO: bỏ quản lý version khỏi UX, giữ cơ chế kỹ thuật hiện hữu; không đánh dấu PO đã yêu cầu xóa immutable history. Cutover xử lý order pending bằng contract hiện hữu là khuyến nghị kỹ thuật bảo toàn nghĩa vụ, không tạo feature kinh doanh mới. Nếu execution phát hiện đòi thay quyền lợi đã ghi nhận hoặc xóa snapshot/pin thì dừng đúng thay đổi contract đó để làm rõ; tiếp tục các UI block độc lập.

## 18. Final Completion Blocks — plan only, implementation NOT OPEN

Áp dụng `writing-plans` trong **chính Master Plan** theo yêu cầu PO. Đây là các block completion thay cho tiếp tục feature list cũ. Bắt đầu UI/UX và product simplification; không tạo plan song song hoặc mở Marketplace/LMS. Mọi checkbox dưới đây còn mở. Execution sau này dùng Superpowers workflow, TDD cho behavior change, targeted verification và independent review; không commit/push/deploy tự động.

### CB1 — Studio shell, course-first IA và toàn bộ trang quản lý

**Reach:** Creator workspace `layout.tsx`, Studio overview, `(content)/{courses,contents,skills,learning-paths}` entry pages và operations/account pages; components hiện hữu trong §15. **Depends:** D1–D4 đã chốt. Không bật CTA gọi API còn chặn COURSE trước CB3.

- [ ] Thiết kế lại hierarchy và copy theo §15: Khóa học/Nội dung của tôi rõ vai trò; Q&A/reviews/support/profile/finance có lối vào nhất quán. Giữ route aliases cần thiết, bỏ active Path/Skill creation.
- [ ] Hoàn thiện lists, filters/paging, empty/error/partial/retry, header/actions, mobile sidebar và các finance/support/profile screens; không chỉ đổi menu. Các control chưa đủ owner contract phải được nối hoàn chỉnh trong CB3 trước acceptance, không dùng placeholder thành phẩm.
- [ ] Reuse PageHeader/tokens/forms/tables; giảm chart empty/giải thích kỹ thuật, không đổi business policy/số liệu. Kiểm privacy, CSV, focus trap/input retention từ các fixes cũ.
- [ ] Browser desktop/mobile trên positive/empty/error data; navigation/deep-link/back không mất context. Gate: mọi active Studio route trong §15 có verdict và hành động chính đúng; không dead-end hoặc “Khóa học cũ”.

### CB2 — Public catalog, Directory, Profile và course detail

**Reach:** Public `creator-content`, `creators`, profile, `courses/[slug]`, cards, navbar/footer/home/aliases/return intent; instructor/public query consumers. **Depends:** course display contract CB3 trước nghiệm thu integration; không phát hành UI Course giả từ Path.

- [ ] Một catalog khóa học và một shelf trên profile; cards dùng Course summary thống nhất. Reuse owner paging/filter/count/sort hiện có; giữ eligibility/moderation/public-safe creator projection.
- [ ] Sửa CP04 bằng reflow search/filter/actions; thu gọn Directory card, giải CP05 count mismatch từ source/DTO. Detail chỉ giá toàn khóa, syllabus/creator/promise và một CTA đúng access state; preview không bán từng bài.
- [ ] Bỏ public Content/Path tabs/CTA và remap old list links có ý nghĩa. Giữ old protected read/deep-link/history theo §16; không redirect ID khác aggregate.
- [ ] Reuse positive-card Public regressions; verify API titles/count/paging khớp UI, search reload/back, creator filter, 390px controls nằm trong viewport, keyboard/200% zoom. Không chỉ dùng overflow assertion.

### CB3 — Khóa học dùng nội dung thư viện và xuất bản trực tiếp

**Reach:** Catalog `course.controller.ts` create/draft/import/publish; `creator-skill-composition.ts`, `course-version.service.ts`, course management/publish/query; `packages/types/src/{creator-resource,creator-content}.ts`; `CreatorResourceEditor`, Content create/editor, Course composer/preview/actions; media/assessment consumers. **Depends:** D1–D4. Đây là thích nghi capability có sẵn, không subsystem mới.

- [ ] RED: mở rộng tests hiện có để chứng minh Creator ACTIVE tạo COURSE được, non-owner/revoked bị từ chối; private CONTENT không được public discovery/quote/enroll; không thể giả kind/IDs để lấy dữ liệu owner khác.
- [ ] Adapt create restriction CP01 và existing editor flow; library Content bỏ giá bán/public-product CTA. Reuse source snapshot/composition mechanism cho CONTENT → COURSE; không yêu cầu thành phần phải công khai bán trước khi dùng.
- [ ] RED → GREEN: một nguồn trong hai Course; sửa nguồn không đổi hai Course đã công khai; cập nhật chỉ draft A, B và enrollments cũ bất biến; stale revision/replay không ghi kép; source archive không phá pinned read. Chứng minh article/video/PDF/practice/assessment/completion/media bindings giữ đúng contract; không giả reuse bằng copy text mất asset/evidence refs.
- [ ] Giữ sole publish, owner lock/revision guard và readiness; bỏ course pre-approval trong trải nghiệm/flow mới, không bypass ACTIVE/media/assessment/security. Không thêm version editor/upgrade job/auto publication.
- [ ] Verify focused Catalog/shared types/Web regressions + guarded real DB interleaving/pins tại owner bị đổi + browser save/preview/publish/conflict trên fixture mới. Gate: library không sản phẩm bán; tạo một Course từ các nội dung riêng và xuất bản trực tiếp thành công, source update chọn từng draft.

### CB4 — Retire bán Content/Path và nối workflow học/tiền

**Reach:** Catalog public eligibility, Learning enrollment/path registration, Payment order/quote/Creator sales, Web enroll/checkout/dashboard/readers/Roadmap-resource entry; original-order callback/fulfillment/recovery. **Depends:** CB2–3 trước cutover.

- [ ] RED → GREEN các entry mới từ §16 từ chối mua/ghi danh Content/Path, kể cả direct API; Course free/paid đúng ownership/version/price. Order cũ còn hiệu lực, callbacks/refund/earning/grants/history giữ nguyên. Không thay order line type, không cascade delete, không reset receipts.
- [ ] Đơn COURSE giá toàn khóa, không owned-line deduction từ bài lẻ; học viên được Learning pin/read/resume/completion theo Course. Giữ signed webhook-only paid success, outbox/idempotency và original UNKNOWN fences.
- [ ] Không làm campaign chuyển đổi/review demo. Nếu demo trống cần dữ liệu mới, chuẩn bị bounded owner seed bằng script hiện có, không reset/reseed toàn DB, không thay record AI/financial evidence. Nêu exact fixture ownership trước khi thực thi.
- [ ] Verify free-enroll/read và quote/order/fulfillment regression tại boundary thay đổi. Tái sử dụng SePay Test Mode evidence H; chỉ chạy provider mới nếu thay payment contract cần evidence và có quyền Test Mode hữu hiệu, không đổi cấu hình trong audit. Payout proof/reauth/dual control không bị tác động bởi việc đổi catalog.

### CB5 — Đóng các journey còn dang dở và ổn định chức năng

**Reach:** Existing C03/C06/C07/media/support/finance tests và đúng owner khi fresh defect chứng minh cần fix; `tests/e2e/creator`, `tests/e2e/helpers/creator-scenario.ts`. **Depends:** các block UI/contracts liên quan; không tiếp tục composer Path như sản phẩm mới.

- [ ] Chẩn đoán C03 submit-button failure trên flow gia nhập thật; sửa đúng root cause nếu còn; xác minh application/private evidence/Admin approve/invite/OTP/ACTIVE → Studio, và suspended/revoked bị chặn. Không coi offline 80/80 là activation PASS.
- [ ] Chuyển composer acceptance sang Course/library flow: save/reload/conflict/local draft retention/publish. Kiểm timing từ response/observable save state; không chỉ tăng timeout để lấy PASS. Path conflict regression chỉ giữ nơi compatibility bị thay đổi.
- [ ] Chạy lại Q&A/FAQ đúng `/qa`, private notes/cross-owner/version-bound behavior; learner filter/CSV/stale results; media upload/manual transcript/PDF recovery và duplicate POST trong spec; support CLOSED/privacy. Không sửa test kỳ vọng để che broken flow.
- [ ] Chọn trong remaining refund/source revocation/missing-earning repair/Creator payout creation những ca bị cutover tác động hoặc có failure/blocker cụ thể còn hiệu lực; hoàn tất trong synthetic Development scope được mở, giữ history/proof/replay. Tái sử dụng H của C10, không chạy lại toàn bộ finance campaign hoặc gửi bank transfer. Ca chưa cần chạy vẫn ghi U, không suy thành defect. Những ca legacy Path không còn đường bán mới ghi RETIRED SCENARIO, không PASS giả; recovery của order/grant cũ vẫn phải bảo vệ.
- [ ] Với C09: chỉ fault-inject khi owner flow còn phục vụ có rủi ro cụ thể cần kiểm. Dùng exact run-owned resource/event, không dừng Catalog DB/shared broker; không triển khai proxy framework chỉ để đóng mục lịch sử. Chưa chạy thì ghi U, không full recovery PASS.

### CB6 — Integrated completion, review và handoff trong tài liệu hiện có

**Depends:** CB1–5. **Reach:** Master Plan này, verification/handoff hiện hữu, affected tests. Không tạo master/ledger trùng.

- [ ] Đi trọn registration → ACTIVE → private library → Course compose → direct publish → Public discovery/Profile/detail → free hoặc paid enrollment → learning/resume → earnings; phân biệt payment completed với fulfillment ready và payout approved với paid.
- [ ] Kiểm riêng một nguồn/two courses/selective draft update/no repin; no legacy new sale/direct API bypass; positive/empty/error states toàn bộ active routes; CSV/privacy/revoked/ownership và focus/input retention.
- [ ] Chạy commands hẹp theo scripts hiện tại: `pnpm --filter web-client exec tsc --noEmit`, affected Web Vitest, `pnpm --filter @lms/catalog-service exec vitest run <affected-tests>` (đối chiếu package name thực trước chạy); tests DB dùng `scripts/with-development-database.mjs --service <owner>` và target guard, existing Playwright config với no-seed fixtures có scope. Không broad build/restart shared runtime khi chưa phối hợp Gemini.
- [ ] Independent review những boundary thực sự thay đổi: private source reuse/media, public-only Course eligibility, sole publish/pins, order-history/callback compatibility, privacy/reauth. Update findings/evidence trên source đã tích hợp; không coi agent report/test listing là PASS.
- [ ] Gate đóng: CB1–6 có actual source/runtime verdict và limitations; không active product split/placeholder/dead CTA; chức năng core dùng được ở stack Development hiện có; fresh failures được sửa và retest. Không tự claim production performance, real-money settlement, human usability hay learning effectiveness. PO nghiệm thu sản phẩm; technical development không phụ thuộc tuyển người thật.

**Thứ tự:** CB1/CB2 định hình và hoàn thiện UI trên contract đã chốt → CB3 nối Course/library → CB4 cutover commerce mới → CB5 đóng remaining journeys → CB6 integrated acceptance. Các sửa UI độc lập có thể làm trước; không public rollout nửa chừng khi owner vẫn chặn COURSE hoặc cho bán Content. Reuse toàn bộ remediation đã có; không mở lại từ WP0/C00E.

**Review focus bắt buộc:** private CONTENT lọt public/order/free-enroll; media refs dùng chung mất ownership hoặc bị xóa khi source archive; replace draft làm mất sửa riêng; republish đổi learner pin/tiến độ; retire sale làm hỏng pending-order callback/earning/receipt. Năm rủi ro này có assertions tại CB3/4/6, không thêm platform mới để xử lý.

**Planning verification — 28/11/2026:** Independent read-only builder check không tìm thấy mâu thuẫn mô hình buộc phải redesign lại; đề nghị cập nhật banner quyết định đã chốt, dùng anchor ổn định và thu hẹp finance retest theo actual impact. Các điểm này đã được tích hợp. Root kiểm cấu trúc §§13–18, đúng sáu CB, bốn quyết định PO, local file links và `git diff --check`; không chạy product test/build hoặc claim runtime acceptance từ kiểm tài liệu.

**Kết quả audit trước khi PO duyệt triển khai:** D1–D4 đã chốt. Snapshot và enrollment pin kỹ thuật tiếp tục được dùng; Creator xuất bản qua workflow hiện có. §19 ghi các thay đổi và kết quả kiểm chứng sau khi PO mở CB1–CB6.

## 19. Triển khai và kiểm chứng Completion Blocks

PO mở CB1–CB6 sau checkpoint ở §18. Trạng thái dưới đây thay cho ghi chú planning-only của lượt trước. Thay đổi nằm trong checkout Development hiện tại.

| Block | Kết quả triển khai và bằng chứng |
|---|---|
| CB1 — Studio | Khóa học có lối tạo và danh sách riêng. Nội dung của tôi dùng chung form tạo nháp và trình biên tập, bỏ định giá và xuất bản riêng. Học viên vào danh sách theo khóa học. Tổng quan đọc số câu hỏi cần trả lời bằng một yêu cầu tới hộp thư Q&A. Trang thu nhập đưa số liệu chính lên trước biểu đồ. Đã đọc giao diện ở 1280px và 390px. |
| CB2 — Public | `/creator-content` hiển thị khóa học. Directory, Profile và các link khám phá dùng cùng mô hình. Link danh sách cũ giữ bộ lọc phù hợp khi chuyển hướng. Form tìm kiếm giữ đường quay lại, allowlist dùng route catalog mới cùng bộ lọc. Đã kiểm tra nút lọc và bounds ở 390px. Catalog Development lúc chụp chưa có khóa học công khai để chụp populated state. |
| CB3 — Thư viện và xuất bản | Creator ACTIVE tạo COURSE bằng idempotency key. Lệnh ghép hiện có kiểm tra hai revision và lưu bản nội dung vào curriculum của khóa học. Course publish tạo snapshot sau preflight và khóa revision. Playwright Development đã ghép một nội dung vào hai khóa học, xuất bản, ghi danh, sửa riêng một bản nháp, xuất bản lại và xác nhận người học cũ đọc nội dung cũ cùng trạng thái tự kiểm tra. Sau khi lưu trữ nguồn, quyền học vẫn truy cập được. |
| CB4 — Bán và ghi danh | Catalog public, Payment và Learning giới hạn giao dịch/ghi danh mới về Course. Luồng tiếp tục thanh toán cũ trả lại mã còn hiệu lực của đúng đơn đã phát hành. Test Payment xác nhận Content cũ không phát sinh đơn thay thế. Khôi phục `/dashboard/courses` từ danh sách ghi danh của Learning và bỏ redirect sang Path. Trang giữ lối vào Path đã mở khóa và chỉ mở trình học cho ghi danh khả dụng. Các callback, grant, manifest và lịch sử cũ tiếp tục dùng snapshot hiện hữu. |
| CB5 — Hành trình còn lại | Playwright Dev đã nộp hồ sơ bằng tài khoản Learner, Admin duyệt, Auth ghi nhận gửi lời mời và Learner giữ lịch sử học. Browser kiểm tra Creator trả lời, ghi chú riêng còn sau khi tải lại, Creator khác bị từ chối và FAQ nháp chỉ được trả về cho học viên sau khi ghim đúng phiên bản. Trang hiển thị FAQ cho học viên còn chờ kết quả Browser. |
| CB6 — Review | Review Luna High đã đối chiếu Course gate, media của nguồn riêng, publish snapshot, Path CTA và ảnh đại diện. Các lỗi media/publish phát hiện trong lúc triển khai được xử lý ở owner và kiểm tra hẹp theo bảng dưới. Trạng thái tích hợp toàn hệ thống vẫn PARTIAL. |

| Bằng chứng | Kết quả |
|---|---|
| Catalog Vitest tập trung | 43/43 qua bốn file. Chạy lại riêng publish controller đạt 34/34 và `tsc --noEmit` đạt sau khi thêm phản hồi 503 an toàn khi transaction hết hạn. |
| Catalog Development DB | `node scripts/with-development-database.mjs --service course -- pnpm --filter @lms/catalog-service exec vitest run test/course/course-publish-concurrency.database.test.ts` đạt 2/2. Target Catalog local Development được guard xác minh. |
| Learning Vitest tập trung | 104/104 qua hai file, gồm pin, nhập nội dung, lời giải và ghi chú riêng. |
| Media Vitest tập trung | 61/61 cho Media controller và 37/37 cho kiểm tra quyền truy cập theo CourseVersion. |
| Auth Vitest tập trung | 27/27 cho Creator invitation outbox và xác thực mã mời/OTP. |
| Payment Vitest tập trung | 36/36 cho contract đơn và Path. 20/20 ở nhóm gồm Path order, outbox và retry; các nhóm có test trùng. |
| Refund và payout | 51/51 test tập trung cho refund/payout. Reconciliation payout với dữ liệu tổng hợp trên Payment Development DB đạt 1/1 qua `with-development-database --service payment`; dùng bằng chứng reauth tổng hợp trong test. |
| Kafka và Learning outbox | Broker Development trả ba group Catalog/Learning/Payment ở trạng thái Stable với một thành viên mỗi group và có topic commerce. Đọc Learning Development DB qua target guard xác nhận mỗi ca ghi danh miễn phí Library và Q&A có đúng một outbox event `learning.enrollment.created` đã PUBLISHED. |
| Web và shared types | `tsc --noEmit` và 13/13 test Web tập trung đạt ở đợt đầu. Web production build đạt trước bản sửa trang «Khóa học của tôi». Bốn suite Web cuối, gồm trang học viên và catalog, đạt 5/5. Typecheck toàn Web sau bản sửa cuối bị dừng sau khi chạy kéo dài. `@lms/types` build đạt và return-intent đạt 132/132 sau khi thêm route catalog. |
| Kiến trúc | 21/21 cho DB isolation, Nest graph và Kafka contract khi chạy riêng. Suite tooling rộng hơn còn lỗi timeout, cổng đã dùng và lỗi ở test launch/Auth hiện tại. |
| Development Browser/Kong | Lượt đầu đạt 2/3, gồm Library/pin và application/approval. Library/pin đạt lần hai cùng public detail và Studio 390px. Các lượt Q&A sau kiểm tra được trình soạn, ghim FAQ và quyền đọc qua API, còn thiếu hiển thị FAQ trên trang học. Catalog Browser xác nhận alias, bố cục 390px, tìm kiếm, lọc giá và giữ bộ lọc sau tải lại. Back trả về đúng URL, nhưng trường tìm kiếm chưa hiện trong thời gian chờ của test. Các lượt khác gặp 502/504 và một transaction xuất bản hết hạn trong Development. Kiểm tra Dev dùng target guard, fixture riêng, `E2E_SKIP_SEED=true`, `E2E_DISABLE_ARTIFACTS=true` và `pnpm test:creator:ui <spec> --reporter=line`. |

Ảnh đại diện: [Catalog desktop](../evidence/creator-commerce/completion-catalog-1280.png), [Catalog mobile](../evidence/creator-commerce/completion-catalog-390.png), [Tạo khóa học desktop](../evidence/creator-commerce/completion-studio-course-create-1280.png), [Tạo khóa học mobile](../evidence/creator-commerce/completion-studio-course-create-390.png).

Các gate còn mở gồm kích hoạt OTP, hành trình từ trang «Khóa học của tôi» đến FAQ và PDF/video trên trình duyệt, và kiểm chứng responsive/accessibility đầy đủ cho mọi trang Creator. Ca Browser đọc «Khóa học của tôi» qua tài khoản thử đã hết thời gian chờ render. Một số spec cũ vẫn mô tả hành trình tạo và bán Path/Content. Cần cập nhật các spec đó theo luồng Course hoặc ca đọc dữ liệu lịch sử trước khi dùng toàn bộ suite Creator để nghiệm thu. E2E SePay Test Mode và payout hai Admin dùng bằng chứng checkpoint §12.4. Lượt này chưa có lượt SePay mới, kiểm chứng đầy đủ recovery Kafka trên giao dịch mới, hoặc đối soát người dùng cuối cho refund/payout/support.

Lượt Browser dừng ở publish do transaction hết hạn. Lần dọn lại qua API sau khi reviewer đăng nhập được đã lưu trữ khóa học thử `ed130575-40c4-475d-851c-b0690b41aa68` và tạm khóa tài khoản Creator của đúng ca đó, cả hai trả HTTP 200. Hai tài khoản thử còn lại đã SUSPENDED.

## 20. Final Stabilization & UI/UX Optimization Checkpoint · 28/11/2026 ICT

- **Chẩn đoán Catalog (`/creator-content`):** Kiểm tra read-only trên `nexedu_catalog` qua `assert-development-env.mjs --service course --connect` xác nhận bảng `courses` hiện có 54 `CONTENT` `PUBLISHED`, 29 `CONTENT` `ARCHIVED`, 3 `CONTENT` `ARCHIVED/VISIBLE`, 18 `COURSE` `ARCHIVED` và **0 `COURSE` `PUBLISHED`**. Nguyên nhân `/creator-content` trả danh sách trống là dữ liệu hiện tại chưa có khóa học (`COURSE`) ở trạng thái `PUBLISHED` sau cutover mô hình Course-only, không phải lỗi query/filter hay cấu hình. Không tạo dữ liệu giả.
- **Redesign `/creator-content` và `/creators`:** Chuẩn hóa `PublicPageShell`, `PublicPageHeader`, thanh tìm kiếm/lọc `glass-panel`, card hierarchy, trạng thái `PublicState` và phân trang. Sửa lỗi mobile CP04 trên `/creator-content` (`390×844`: ô tìm kiếm 324px, nút Áp dụng nằm gọn trong viewport `right=357px`, `overflow: false`).
- **Consistency & Performance:** Sửa link thử lại ở `/dashboard/courses` dùng `next/link`, xóa dependencies không dùng (`motion`, `@hello-pangea/dnd`, `canvas-confetti`, `@types/canvas-confetti`), thay `useReducedMotion` bằng hook nhẹ `src/hooks/use-reduced-motion.ts`, bật `optimizePackageImports`, chặn polling thừa khi tab ẩn hoặc chưa có tác vụ nghiên cứu. Tạo chuẩn [Frontend Architecture Standards](../architecture/FRONTEND-ARCHITECTURE-STANDARDS.md).
- **Kiểm chứng:** `creator-content/page.test.tsx` (2/2), `auth.test.ts` (21/21), `auth-session-restore.test.ts` (23/23), `web-client` `tsc --noEmit` + `next build` PASS. Playwright MCP trên `next start` (desktop `1280×800` + mobile `390×844`) xác nhận `/creator-content`, `/creators`, `/creator/studio`, `/creator/studio/courses`, `/dashboard/courses` hiển thị đúng, 0 console error, 0 overflow. Hiệu năng `next start` (warm): `/` 1670ms→460ms, `/creator-content` 414ms→101ms, `/creators` 708ms→218ms, `/login` 231ms→19ms.

### 20.1 Course-Only Demo Seed & Populated Catalog Verification · 28/11/2026 ICT

- **Cập nhật seed scripts theo mô hình Course-only:** Tạo [creator-courses.mts](../../scripts/seed/creator-courses.mts) (idempotent qua deterministic UUID `nexedu-demo-course-v1:*`, tạo/tái sử dụng `CONTENT` riêng tư và tạo/xuất bản `COURSE` qua Owner APIs: `POST /course/api/courses`, `PUT /course/api/courses/:id`, `POST /media/api/upload/*`, `POST /course/api/instructor/courses/:id/skill-imports`, `POST /learning/api/assessments` + `publish` cho khóa có phí `ASSESSED`, `POST /course/api/instructor/courses/:id/publish-preflight` và `POST /course/api/courses/:id/publish`). Cập nhật [demo-catalog.mjs](../../scripts/seed/demo-catalog.mjs) và `package.json` (`seed:creator-courses`) để không tiếp tục seed Content/Path như sản phẩm thương mại độc lập.
- **Kết quả chạy seed & idempotency:**
  - Pass 1 (`pnpm seed:demo -- --apply --without-orders`): tạo và xuất bản thành công **17 khóa học (`COURSE`)** phân bổ cho 4 demo Creator (`demo-web`: 3, `demo-backend`: 5, `demo-data`: 3, `demo-platform`: 6), giữ 3 empty Creator (`demo-mobile`, `demo-cloud`, `demo-design`: 0 khóa học). Gồm cả khóa học miễn phí (`CONTENT_ONLY`) và khóa học trả phí 49.000₫–99.000₫ (`ASSESSED` có Assessment tổng kết + Q&A `supportTermsSummary`).
  - Pass 2 (`pnpm seed:demo -- --apply --without-orders`): **17/17 `[SKIP] ... already PUBLISHED`**, 0 bản ghi trùng lặp.
- **Kiểm chứng API & Browser (Playwright MCP trên `next start`):**
  - `GET /course/api/courses?page=1&limit=12&creatorResourceKind=COURSE` trả `total: 17` (trang 1: 12 khóa học, trang 2: 5 khóa học); `GET /course/api/instructors?page=1&limit=20` trả `courseCount` khớp (`6, 3, 5, 3, 0, 0, 0`).
  - `/creator-content` (Desktop `1280×800` & Mobile `390×844`): 12 card trang 1, 5 card trang 2, `0` ảnh lỗi (`brokenImgs: 0`), lọc `?q=React&price=free` trả 1 khóa học, `0` overflow, `0` console errors.
  - `/creators/demo-web`: hiển thị 3 khóa học; `/courses/[slug]` hiển thị đúng khóa học miễn phí (`Git: Quản lý thay đổi và phối hợp`) và khóa học trả phí (`Fullstack: Xác thực JWT với Next/Nest` · `Mua khóa học — 79.000đ`).

### 20.2 Course Detail Redesign, Checkout Modal & Rating Removal · 28/11/2026 ICT

- **Cải thiện Course Detail (`/courses/[slug]`):** Bổ sung thumbnail tỷ lệ `16:9`, gom gọn thẻ giá & hành động bên phải (`self-start`, không chèn form thanh toán inline), làm rõ mục tiêu (`Bạn sẽ đạt được gì` với icon `CheckCircle2`), gộp `Đối tượng phù hợp & yêu cầu`, hiển thị giáo trình theo chương/bài với định dạng (`Video` / `Bài đọc`) và ẩn thời lượng khi `= 0`, giữ nguyên thông tin Creator & khóa học liên quan.
- **Loại bỏ toàn bộ UI/callers đánh giá & số sao:** Gỡ khu vực đánh giá học viên trên Course Detail, gỡ hiển thị sao/rating trên `PublicCourseCard`, `/creators` và bộ lọc `Đánh giá cao nhất` trên `InstructorFilters`, dọn imports/callers dư thừa (`getCourseReviewsAction`, `CourseReviewPanel`). Không xóa dữ liệu lịch sử trong DB và giữ nguyên luồng chấm bài thực hành (`/creator/studio/reviews`).
- **Redesign Checkout Modal (`CourseCheckoutModal` + `EnrollButton`):**
  - Bấm `Mua khóa học` mở modal 2 bước dùng shared `Dialog`, `Button`, `StatusBadge`, `toast`: Bước 1 xác nhận thông tin đơn hàng (tên khóa học, tác giả, số tiền) → Bước 2 hiển thị QR chuyển khoản, tên ngân hàng, tên người nhận, số tài khoản, số tiền, nội dung chuyển khoản (kèm nút `Sao chép`), đếm ngược thời gian còn lại và trạng thái thanh toán.
  - Gỡ bỏ hoàn toàn hướng dẫn SePay Test Mode, provider config, internal IDs và API diagnostics khỏi giao diện người dùng (bao gồm cả `PaymentStatusPanel`).
  - Giữ trạng thái đơn hàng đang chờ để khôi phục đúng đơn hiện hữu khi đóng/mở lại modal (`continuePaymentAction`, không tạo đơn trùng). Tự động kiểm tra định kỳ `getOrderAction` + `getEnrollmentStatusAction`; khi `COMPLETED` và `ACTIVE` sẽ thông báo thành công, đóng modal và chuyển thẳng vào `/learn/...`. Giữ nguyên SePay signed webhook, order lifecycle, Kafka/outbox và financial integrity.
- **Kiểm chứng:**
  - `tsc --noEmit` & `pnpm --filter web-client build`: PASS (`0` lỗi).
  - Vitest tập trung (`ai-governance-panel.test.tsx`, `public-course-card.test.tsx`, `creator-content/page.test.tsx`, `auth.test.ts`, `enroll-button.test.tsx`): **5/5 files, 32/32 tests PASS**.
  - Playwright MCP trên `next start` (Desktop `1280×800` & Mobile `390×844`): xác nhận `/creator-content`, `/creators`, `/courses/fullstack-xc-thc-jwt-vi-nextnest` không còn sao/đánh giá, `0` console error; xác nhận Checkout Modal Bước 1 → Bước 2 hiển thị QR/VPBank/NexEdu/số tài khoản/79.000 ₫/nội dung chuyển khoản `NEX697A2042AEFA20CEB72FF725409D08` sạch thông tin kỹ thuật, đóng và bấm `Tiếp tục thanh toán — 79.000đ` mở lại đúng đơn cũ không tạo trùng, mobile `390×844` `overflow: false`.
