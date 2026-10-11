# Pre-M6 Product Audit & Reconciliation Plan

> **STATUS: SUPERSEDED FOR PRODUCT DIRECTION (2026-10-10)**  
> **Authority mới:** [`docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md`](../../../docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md) & [`tasks/audits/roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md`](../roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md).  
> **Lưu ý:** Kế hoạch audit và reconciliation Pre-M6 cũ, hiện đã được thay thế bởi **Roadmap-Centric Product Direction**. Giữ lại làm **HISTORICAL EVIDENCE**.

> **Forward reconciliation — 2026-10-08:** [M6 register](M6-product-optimization-register.md) và M6-1–M6-6 là implementation plans hiện hành. Checkpoint/research/proposal lịch sử bên dưới không authorize resume S0–S8, populate toàn catalog hoặc bind orchestration/model cũ. Knowledge/source/flow findings và partial work carry-forward ở register §§3–5. **M6 planning authorized; implementation NOT AUTHORIZED / NOT STARTED; STOP AFTER PLANS.** Historical evidence/acceptance không rewrite.

Hoàn thiện plan: **2026-10-07**. Source/runtime/DB và research được quan sát ngày **2026-10-06**, không phải runtime được kiểm lại ngày hoàn thiện. Phạm vi: toàn journey Guest/Learner sau M1–M5 và các owner/API/data liên quan. **AUDIT + RESEARCH + MỘT MASTER PLAN**, không phải authorization implementation hoặc mở stage.

**M1–M5 giữ CLOSED trong phạm vi accepted hiện tại. M6/M7 NOT OPENED.** Không sửa source/schema/ENV/data/runtime; không seed/reseed/migration, OAuth authorization, provider-money operation, commit hoặc rewrite lịch sử. Mọi thiết kế và acceptance bên dưới là **PROPOSAL — CHƯA IMPLEMENTED/CHƯA CHẠY**.

## 1. Verdict, bằng chứng và giới hạn

**Verdict: core architecture có thể reuse, nhưng mô hình và presentation sản phẩm cần reconciliation trước implementation.** Gap ưu tiên là cấu hình Google Auth, return intent, Learning Path representation, dashboard/discovery, dữ liệu public và feed Technology. Không có căn cứ reopen closure M1–M5; acceptance kỹ thuật hữu hạn không bảo đảm toàn bộ product surface đã hoàn chỉnh.

Các quan sát mới:

- Auth local ENV có Google client ID/secret/redirect, **thiếu WEB_APP_URL**. Callback trỏ **http://localhost:8080/api/v1/auth/google/callback**, lệch canonical ADR-011 **http://localhost:8000/auth/google/callback**. Presence không chứng minh credential hợp lệ. Source đã có signup/linking Google; Register thiếu CTA.
- Course DB có một Foundation published **GOAL_PUBLIC_WEB_API_FOUNDATION v6, 4 Unit**, đúng accepted O1–O4. Các retry/auth/SQL/frontend packs và contribution companions không phải Foundation.
- Technology DB có **2.265 PUBLISHED/non-hidden item**: 1.679 ARTICLE ingested, 446 MODEL_RELEASE, 80 PAPER, 38 LIBRARY_RELEASE, 16 REPOSITORY, 6 EDITORIAL ARTICLE. **2.067** item cũ hơn30 ngày; **2.051** khớp event-retention predicate mặc định. ARTICLE cũ nhất 2016, MODEL_RELEASE 2015. Source retention có sẵn, không phải “chưa có cleanup”.
- Source anthropic-news enabled, lastSuccessAt null, **57 consecutive failures**; các source khác có lastSuccessAt mới. Không kết luận toàn ingestion hỏng.
- Community có **1 public QUESTION và 2 public replies** theo predicate non-hidden/non-deleted. Hai question COURSE riêng không tính public.
- Course có profile “M3 Journey Acceptance”, “M4 technical continuity fixture”, “NexEdu M4 Development Creator”. Auth public eligibility predicate khớp **M3 Journey Acceptance**. Hai Course acceptance published đã có source catalog/search exclusions, không suy mọi fixture leak.

**Fresh runtime:** Playwright MCP mở localhost:3000 nhận ERR_CONNECTION_REFUSED; Node HTTP cũng ECONNREFUSED. Kong /health trả200, nhưng /auth/health, /course/api/public/discovery?q=HTTP&limit=3, /course/api/technology-opportunities?limit=1&tab=latest và /learning/api/community?limit=1 trả502 upstream; Auth port3001 refused. Kong health không chứng minh owner khỏe. Không start/restart vì user cấm đổi runtime.

**DB observation:** SELECT mới trên các owner development Neon targets được xác định bằng scripts/lib/development-targets.mjs; dùng BEGIN READ ONLY/ROLLBACK, timeout giới hạn. Network sandbox ban đầu không kết nối; lần network read được auto-review cho phép mới lấy được counts. Query Community ban đầu thử tên community_threads trả42P01; đọc schema rồi query đúng questions/answers thành công. Không import Nest worker, không gọi owner mutation/seed, không xuất secret/email/token/connection string/private content.

Không có fresh Learner login/browser, callback Google thành công, mobile screenshot, contrast/focus measurement hay full E2E. Visual findings là **PO-REPORTED + SOURCE-INFERRED**, không render-confirmed. Counts DB không phải API/UI PASS. Không chạy suite/build vì audit không thay behavior, nhiều journey tests có mutation. Không yêu cầu PO đóng vai learner/reviewer.

| Nhãn | Ý nghĩa |
|---|---|
| ACCEPTED M1–M5 | Acceptance/contract lịch sử đúng ngày, không fresh runtime PASS |
| CURRENT SOURCE | Source/config working tree hiện tại, không chỉ HEAD |
| DB OBSERVED | SELECT mới trên development owner DB |
| PO-REPORTED | Vấn đề PO báo, chưa độc lập tái hiện nếu Web unavailable |
| RESEARCH INSPIRATION | Pattern nguồn ngoài, không NexEdu authority |
| PROPOSAL | Thay đổi chờ PO review, chưa implemented |
| UNKNOWN | Chưa đủ evidence; nêu bước xác minh, không tự gán root cause |

Working tree ban đầu có thay đổi/artifact M5 chưa commit. Giữ nguyên chúng. File này là output tài liệu duy nhất của audit.

## 2. Authority và contract giữ nguyên

[Master Product Roadmap](../../../docs/roadmap/MASTER-PRODUCT-ROADMAP.md), đầu file/authority map/§4 là status/direction hiện hành. Closure nằm tại [M1 §15–16](M1-product-commitment-and-platform-responsibility.md), [M2 §16.1/§18](M2-knowledge-foundation.md), [M3 final §17](M3-continuous-learning-journey-and-grounded-personalization.md), [M4 §18–19.5](M4-creator-ecosystem-with-additive-value.md), [M5 §21](M5-ai-capability-platform.md). Checkpoint cũ NOT CLOSED không override closure mới.

1. Audience accepted đọc được biến/điều kiện/array; O1–O4 v6 có bridge HTTP/JS/JSON/Promise miễn phí. Không claim Java/interview/job-ready/beginner-to-expert supported.
2. Free Foundation gồm kiến thức/ví dụ/practice/feedback/replacement. Account lưu self-check/history; self-practice không VERIFIED/mastery/SLA. Purchase không là prerequisite Foundation.
3. Course sở hữu definition/content/version/review/publish; Learning sở hữu GoalPlan/pin/progression/practice/evidence; Auth sở hữu identity/Creator eligibility. Không runtime service đọc DB owner khác. Audit SELECT nhiều owner không là đề xuất cross-DB architecture.
4. Published versions/history immutable; version change cần xác nhận. Không đổi producer/claim/requirements hash, regrade hoặc chuyển attempt xuyên path chỉ vì cùng nhãn. ADR-006/007/008/009 tiếp tục pinning/grading/completion/certificate lifecycle.
5. [ADR-011](../../../docs/decisions/ADR-011-sepay-and-google-oauth-boundaries.md): canonical Google callback, single-use state/handoff, provider-subject unique, inactive account denied. Payment completion từ trusted webhook/outbox, không browser return.
6. [ADR-014](../../../docs/decisions/ADR-014-retrieval-purpose-and-fixed-policy.md)/[ADR-015](../../../docs/decisions/ADR-015-unified-claim-level-knowledge-state.md): deterministic owner policy; reading/purchase/News/community không mastery evidence.
7. Creator contribution bổ sung theo exact reviewed revision/rights/lifecycle, không platform knowledge authority. Human workload/SLA/usefulness/WTP **HUMAN VALIDATION PENDING**.
8. M5 deterministic discovery ON; generative capabilities giữ §21 SAFE-OFF/REJECT/DEFER, production NOT QUALIFIED. Không bật AI/Agent/RAG/vector/graph/new service/provider experiment.
9. ApiResponse giữ success/code/message/data/trace_id; client qua Kong; JWT/header/internal-secret/actor-ownership/payment signature/idempotency giữ. Contract mới chỉ additive/versioned có consumer compatibility.

## 3. Evidence và affected-source index

Các symbol/endpoint là locator, không lấy screenshot hoặc test mock làm proof runtime.

| ID | Source/location |
|---|---|
| E01 | [LoginForm](../../../apps/web-client/src/components/auth/LoginForm.tsx) startGoogleLogin; [RegisterForm](../../../apps/web-client/src/components/auth/RegisterForm.tsx); [register](../../../apps/web-client/src/app/register/page.tsx). |
| E02 | [Auth controller](../../../services/auth-service/src/auth/auth.controller.ts) start/link/callback/exchange; [Auth service](../../../services/auth-service/src/auth/auth.service.ts) getGoogleOAuthConfig/completeGoogleCallback/safeOAuthReturnTo/register; [Google verifier](../../../services/auth-service/src/auth/google-oauth.ts). |
| E03 | [Kong](../../../kong.yml); [Web callback](../../../apps/web-client/src/app/auth/google/callback/route.ts); [BFF](../../../apps/web-client/src/lib/api-client.ts); [auth actions](../../../apps/web-client/src/app/actions/auth.ts). |
| E04 | [ENV validator](../../../packages/env-validator/src/index.ts), validateAuthServiceEnv/googleOAuthEnvSchema; [ENV loader](../../../services/auth-service/src/lib/load-env.ts); [dev launcher](../../../scripts/dev-services.mjs). Local ENV presence/URL kiểm tra sanitized; effective process ENV UNKNOWN. |
| E05 | [Auth schema](../../../services/auth-service/prisma/schema.prisma), User/GoogleOAuthIdentity/State/Handoff; [OAuth tests](../../../services/auth-service/test/auth/google-auth.service.test.ts)/[crypto tests](../../../services/auth-service/test/auth/google-oauth.test.ts). |
| E06 | [Search](../../../apps/web-client/src/app/search/page.tsx); Course [discovery service](../../../services/course-service/src/discovery/public-discovery.service.ts)/[ranker](../../../services/course-service/src/discovery/public-discovery.query.ts)/[controller](../../../services/course-service/src/discovery/public-discovery.controller.ts); [shared DTO](../../../packages/types/src/public-discovery.ts). |
| E07 | [Pack list](../../../apps/web-client/src/app/learning-packs/page.tsx)/[detail](../../../apps/web-client/src/app/learning-packs/[packKey]/page.tsx); [Unit](../../../apps/web-client/src/app/learn/unit/[unitId]/page.tsx); [pack owner](../../../services/course-service/src/goal-pack/goal-pack.controller.ts); [fixture visibility](../../../services/course-service/src/goal-pack/goal-pack-visibility.ts). |
| E08 | [Course schema](../../../services/course-service/prisma/schema.prisma), LearningPath/Version/Item và GoalLearningPack/Version/LearningUnit; [Foundation controller](../../../services/course-service/src/foundation/foundation.controller.ts). |
| E09 | [Journey policy](../../../packages/types/src/goal-journey.ts), getFoundationCoverage; [Learning journey](../../../services/learning-service/src/foundation/goal-journey.service.ts); [Learning schema](../../../services/learning-service/prisma/schema.prisma), GoalPlan/FoundationPracticeAttempt; [knowledge owner](../../../services/learning-service/src/foundation/knowledge-state.service.ts). |
| E10 | [Corpus](../../../scripts/seed/canonical-content.ts)/[publisher](../../../scripts/seed/canonical.ts)/[development seed](../../../scripts/seed/canonical-development.ts); [v1–v6 recovery](../../../scripts/seed/foundation-recovery/goal-public-web-api-foundation-history.json). |
| E11 | [Dashboard](../../../apps/web-client/src/app/dashboard/overview/page.tsx)/[data action](../../../apps/web-client/src/app/actions/dashboard.ts); [GoalOnboarding](../../../apps/web-client/src/components/learning/goal-onboarding.tsx); [Foundation panel](../../../apps/web-client/src/components/learning/learning-foundation-panel.tsx); [DashboardNav](../../../apps/web-client/src/components/dashboard/dashboard-nav.tsx). |
| E12 | [Resource discovery](../../../apps/web-client/src/components/learning/goal-resource-discovery.tsx)/[policy](../../../packages/types/src/goal-resource-discovery.ts); [Course detail](../../../apps/web-client/src/app/courses/[slug]/page.tsx)/[enroll CTA](../../../apps/web-client/src/app/courses/[slug]/enroll-button.tsx). |
| E13 | [Tech page](../../../apps/web-client/src/app/technology/page.tsx)/[controller](../../../services/course-service/src/technology/technology.controller.ts); [ingestion](../../../services/course-service/src/technology/technology-ingestion.service.ts)/[retention](../../../services/course-service/src/technology/technology-retention.service.ts)/[ranking](../../../services/course-service/src/technology/pipeline/ranking.ts)/[dedup](../../../services/course-service/src/technology/pipeline/deduplicator.ts). |
| E14 | [AI blog adapter](../../../services/course-service/src/technology/adapters/ai-official-blog.adapter.ts)/[GitHub adapter](../../../services/course-service/src/technology/adapters/github-trending.adapter.ts); [Radar filters](../../../apps/web-client/src/components/technology/radar-filters.tsx)/[cards](../../../apps/web-client/src/components/technology/radar-card.tsx). |
| E15 | [Community owner](../../../services/learning-service/src/community/community.service.ts)/[policy](../../../services/learning-service/src/community/community.policy.ts); [Community page](../../../apps/web-client/src/app/community/page.tsx)/[composer](../../../apps/web-client/src/components/community/community-composer.tsx)/[thread](../../../apps/web-client/src/components/community/community-thread-view.tsx)/[seed](../../../scripts/seed/community.ts). |
| E16 | [Auth public eligibility](../../../services/auth-service/src/internal/internal.service.ts), getPublicCreators; [Instructor controller](../../../services/course-service/src/instructor/instructor.controller.ts)/[Creator page](../../../apps/web-client/src/app/instructors/[slug]/page.tsx); [Course catalog](../../../services/course-service/src/course/course.controller.ts), publicCourseCatalogWhere. |
| E17 | [Return intent](../../../apps/web-client/src/lib/return-intent.ts), AuthService.safeOAuthReturnTo; [navbar](../../../apps/web-client/src/components/shared/shared-navbar.tsx)/[Home](../../../apps/web-client/src/app/page.tsx)/[Home CTA](../../../apps/web-client/src/components/home/home-auth-actions.tsx)/[Dashboard layout](../../../apps/web-client/src/app/dashboard/layout.tsx)/[Support](../../../apps/web-client/src/app/support/page.tsx)/[support context](../../../apps/web-client/src/app/actions/support-context.ts). |
| E18 | [AppShell](../../../apps/web-client/src/components/layout/AppShell.tsx)/[public shell](../../../apps/web-client/src/components/shared/public-page.tsx)/[footer](../../../apps/web-client/src/components/shared/shared-footer.tsx)/[tokens](../../../apps/web-client/src/app/globals.css)/[pagination](../../../apps/web-client/src/components/ui/pagination.tsx)/[component config](../../../apps/web-client/components.json). |
| E19 | Fresh runtime/DB quan sát §1; counts không phải public API totals. |

## 4. Reconciliation register

Mỗi R ghi problem/evidence/root cause, target/solution, reuse/change, files/services/data, dependency/migration, acceptance/risk/priority/slice. Một implementation order duy nhất ở §10.

### R01 — Google Login/Register/link/session — P0, S1

**Problem/evidence:** E01–E05, E19 và PO report. Login có CTA; Register chỉ credentials. Local Auth thiếu WEB_APP_URL và redirect sai canonical. Không gọi authorization GET trong audit vì tạo OAuthState.

**Root cause:** config gap xác định; validator chỉ bắt bộ ba Google, chưa bắt Web URL khi OAuth enabled; UI không reflect provider unavailable. Google Console URI/consent/test-user/client validity, inherited ENV, rendered gateway/cookie callback: **UNKNOWN**. Không khẳng định config là nguyên nhân duy nhất.

**Target/solution:** Login/Register chung “Tiếp tục với Google”, cùng authorize/callback/exchange; Google mới tạo canonical LEARNER, account cũ login/link cùng ID, Creator qua application/eligibility cùng account. Local canonical callback8000/auth/google/callback, Web origin3000; production theo public origins thực. Validate đủ Google+Web config, exact Google Console URI; sanitized read-only capability cho UI/error Việt. Không thêm Google register identity silo.

**Flow giữ:** Web → Kong GET /auth/google → Auth state10phút + PKCE cookie /auth/google → Google → Kong callback → consume state/verifier, token exchange/JWKS/aud/iss/nonce/verified email → transaction subject-first rồi existing-email/link/new user → handoff2phút → Web callback → Kong POST exchange → active-user/session/refresh → HttpOnly cookie → safe return. Protected /auth/google/link giữ bearer/BFF, không JWT URL/public hóa endpoint.

**Identity risks có source:** credentials register lưu email nguyên case; Google lower-case; unique string có nguy cơ case-variant duplicate. Current duplicate/history **UNKNOWN**. Read-only collision inventory trước normalized-key migration; normalize input credentials/reset/link nhất quán, không strip dots/+ hoặc auto-merge history. Concurrent unique conflict cần owner reread/retry bounded, không orphan user. Google new role STUDENT vs credentials LEARNER là legacy drift; enum vẫn hỗ trợ, canonical new records thôi, không bulk rewrite history. Same-email auto-link hiện có cần D04 trust review, không đổi policy ngầm.

**Reuse/change/affected:** E01–E05/OAuth tests; reuse state/crypto/handoff/session, đổi validator/CTA/config/role/input normalization/intent/cookie helper. Auth owns identity, Web cookies/UX, Kong routing. Google callback luôn persistent7ngày, credentials có rememberMe/session; thống nhất policy rõ, không tự kéo TTL; reuse domain cookie clear/replace để tránh cookie stale cùng tên.

**Dependency/data:** S0+D04, runtime/Console config ở S1. Không xin key/sửa ENV lượt này. Khi integration authorized, agent tự kiểm config rồi hỏi credential ngoài nếu thật sự cần. Không OAuth schema mới mặc định; email normalization migration chỉ sau collision report, collision resolution riêng không auto-merge.

**A01:** new/repeat Google một user/identity; existing same identity giữ Goal/attempt/enrollment/order/history; case/race không duplicate/orphan; conflict subject-owned-elsewhere; banned/suspended denied; state/nonce/JWKS/expired/cancel/replay recovery; protected link no spoof; refresh/logout/cookies; Register/Login exact return; no token URL. Real configured callback/session gate chưa chạy, mocks không thay provider evidence.

**Risk:** account takeover do linking trust/email owner change; config fix che return/session/source bugs; Creator signup không tự publish permission.

### R02 — Guest/Learner return intent/recovery — P0, S1–S2

**Evidence/root cause:** E17 Web không allow /search, /dashboard/courses, /dashboard/support, /dashboard/qa hoặc Home root; caller Navbar/Dashboard có thể bỏ intent và fallback. Auth pack regex không nhận underscore của GOAL_PUBLIC_WEB_API_FOUNDATION, Web nhận; Auth không /support,/search, budget300 khác Web2048/depth3. Creator detail E16 không propagate returnTo. Không kết luận navigation hoàn toàn hỏng, đây là grammar/caller gaps.

**Target/solution:** shared pure safe route/query/depth policy ở packages/types cho Auth/Web; nhận audited destinations/exact pack/version/Unit/goalPlan/Course resourceVersion/search query&page; giữ version-review confirmation. Cancel quay Login/Register với origin/draft, không auto-submit. Creator detail giữ origin. Không cho arbitrary redirect hoặc JWT URL. Giữ URLs /learning-packs và /instructors để compatibility.

**Reuse/affected:** E03/E07/E12/E16/E17, draft/CAS/idempotency/account-context/exact-pin recovery hiện có; không service/session store mới. Learner Unit có heartbeat ghi observation nên không dùng authenticated visit để “read-only audit”.

**Dependency/data:** S0 grammar/S1, không migration hoặc history rewrite; sessionStorage keys scoped user/unit/goal/version giữ compatibility.

**A02:** Home/Search → underscore pack v6 → Unit → Google/email/Register → đúng origin; dashboard subroute/support continuity; cancel/retry giữ input; query/page/filter roundtrip; external/encoded slash/backslash/dot/control/hash/duplicate nested/depth quá mức denied; A logout/B login không restore A data; retired/withdrawn notice/replacement không silent latest; uncertain mutation không tự replay.

**Risk:** grammar quá rộng open redirect, quá chặt mất intent, route namespace change phá bookmarks.

### R03 — Learning Path/Foundation product model — P0, S0/S3

**Evidence:** E07–E10/E19. Một Foundation v6/4 Unit; retry/auth/SQL/frontend packs3 Unit/pack và companions1 Unit. UI ưu tiên goalId/version/coverage/governance prose. getFoundationCoverage hard-code key/v6, DTO exploration vẫn baseline O1–O4 v6. Legacy LearningPathVersionItem bắt buộc Course.

**Root cause:** acceptance scope nhỏ trở thành representation mặc định; thiếu hierarchy/section/catalog metadata; goal/pack/path/evidence bị lẫn. Unit content giàu đã có. Không chữa coverage bằng đổi tên/card lớn/seed titles để giả supported.

**Target:** hierarchy product-facing thống nhất “Lộ trình học” → “Phần học” → “Chủ đề kiến thức” (Knowledge Module), theo §12. Bài học/quiz/tự luyện là nội dung trong module; pack/Unit là reference/version implementation, không bắt user hiểu thêm một taxonomy. O1–O4 là outcome nội bộ của module “Đọc và xử lý API trên giao diện”, nằm dưới HTTP & API và có thể tham chiếu từ Web. Exact v6 vẫn supported ở module, không toàn path rộng.

**Solution/reuse/change:** Course giữ packs/Units/publish/review/rights/lifecycle. Thêm additive **platform catalog composition**: CatalogPath/version → ordered sections → exact packVersionId + unitKeys/IDs; optional resources tách required core. Metadata titleVi/aliases/audience/prereq/outcome/technologyKeys/status, coverage từ exact accepted scope. Không reuse legacy Course-only LearningPath như truth, không new service.

Published catalog cần immutable persisted manifest Course (schema nhỏ catalog/version + validated JSON composition là baseline; relationalize khi query/editor có need). Unique key/version, missing/duplicate/cycle reference fail publish. Additive DTO/endpoint có version, không đổi PACK enum thành PATH im lặng. UI grouping trước có thể đọc được nhưng không claim saved multi-pack progression.

Learning hiện pin một pack. First rollout “Lộ trình của tôi” projection active/archived GoalPlans qua membership, one-active behavior giữ. Full multi-pack saved progression cần **additive Learning PathPlan snapshot** nếu D03 duyệt; aggregate reference compatible self-practice, không migrate attempts/claims. Không gọi domain change này UI-only.

**Affected/dependency/data:** E06–E12, Course catalog/schema/owner API/shared DTO/Web; Learning schema/state chỉ nếu D03. S0 D01/D02/D03, S2 continuity. Additive migration, mapping v6 giữ versionId/UnitId/claimKey/requirementHash/practice/producer; no rewrite v1–v6/corpus/attempt. New content qua draft/review/publish và PO promotion riêng.

**A03:** path problem/audience/prereq/sections/lesson/free/support rõ; O-codes không tên path; exact v6/history unchanged; whole path partial không supported toàn bộ; exploration không false baseline; old URLs, withdrawal/replacement/pin recovery; no mandatory paid core; no cross-owner DB/false mastery.

**Risk:** hai nghĩa LearningPath, coverage laundering, content/editorial workload, multi-pack state vượt approval.

### R04 — Path ↔ Course Marketplace — P1, S3–S4

**Evidence/root cause:** E08/E12, Home course-heavy; standalone và Course-backed Units/legacy Course paths cùng surface. Mapping/review/access/version ranking đã có. **Không có evidence purchase đang bắt Foundation v6**; purchase independence là invariant giữ.

**Target:** A platform free core/progression; B Creator Course free/paid optional sâu hơn. Course recommendation có section/outcome/reason, tên Creator/price/access/exact version. Core path không mandatory Course-backed Unit, optional “Học thêm” riêng. Missing resource không chặn next lesson.

**Solution/reuse:** course-skill/claim mapping, deterministic rank/eligibility/exact reviewed contribution. Tag/title related≠EQUIVALENT, no evidence reuse chỉ cùng keyword. Version drift yêu cầu review. Free Course reading/video/practice nhẹ **theo published completionPolicy**, không tự disable old assessment/certificate. Lightweight new free policy phải audit owner publish/preflight/complete rules; audit này chưa kết luận mọi free course được publish không assessment. Paid giữ price/order/enrollment/revoke/refund/outbox và SAFE-OFF.

**Affected/dependency/data:** E08/E10/E12, Course publish/version/mappings, Learning enrollment/completion, Payment regression boundaries; S3+D02/D05. Relations additive; không rewrite CourseVersion/policy/pins; no commerce migration mặc định.

**A04:** toàn free core không purchase; Course unavailable không blocking; new free course đủ declared lightweight policy; old assessment/cert enforced; revoked/pending access truthful; browser return không grant; resource-version review/pin history giữ; Creator withdraw không khóa Foundation.

**Risk:** recommendation thành paid prerequisite; simplification phá completion/cert; fake paid demo/revenue.

### R05 — Search/Discovery — P1, S4

**Evidence/root cause:** E06: GET keyword form/native select, COURSE/PACK/UNIT/CREATOR, q required, no Technology/path taxonomy; lexical aliases bounded, 500 candidate/kind, coverage/capped/Creator unavailable có sẵn. Không hiểu intent “tôi muốn phỏng vấn Java” vì term/alias matching, không search engine hỏng toàn bộ. Total là bounded candidates, không corpus total.

**Target/solution:** /search thành “Khám phá”; browse khi q trống, tabs Tất cả/Lộ trình/Khóa học/Người sáng tạo/Công nghệ. Paths trước Courses; Unit sub-result, không primary axis. Facets topic/technology/level/prereq; price chỉ Course, availability chỉ path. Shareable URL/back/forward/reset page khi filter đổi.

Giữ deterministic Vietnamese normalization/controlled Java-JVM-Spring/SQL-HTTP aliases, bounded intent/stop-word rules và explanation. Java intent map Java Foundations rồi Java Backend; actionable path result chỉ khi có usable public subset theo A11. Nếu chỉ PLANNED metadata thì hiển thị coverage notice và available resources, không title-only learning result/Start; related Course sau, không pin supported goal/hứa interview-ready/LLM. No match nói missing coverage + browse.

Native select vài options vẫn hợp lệ; combobox chỉ suggestions có ích với keyboard/aria/debounce/cancel/race. Reuse NexEdu primitives, không cài/update shadcn. Existing kinds/API clients giữ; PATH/TECHNOLOGY là additive versioned capability, rà exhaustive consumers trước. Course aggregate qua Auth eligible projection/owner Tech API, không cross-DB. Candidate targeting trước rank nếu corpus lớn; không new search infra khi chưa đo. Per-kind degradation, capped truth và lifecycle eligibility giữ.

**Affected/dependency/data:** E06/E08/E13/shared DTO/Web navbar; S2 intent/S3 catalog/S6 Tech policy (facet có thể đi trước feed). Cache/index projection versioned/invalidate; không evidence migration.

**A05:** không dấu/có dấu/typo/aliases/Java intent; planned truthful/path-first; browse empty; no-result action; per-kind timeout≠0 toàn hệ; keyboard/loading/race, mobile360/390 no overflow; filters/page/return preserved; stable tie-break/version; no fixture/private/withdrawn hits.

**Risk:** planned items lấn live, intent over-match, enum/API drift, cap gây misleading recall, custom combo accessibility.

### R06 — Dashboard/Goal hierarchy — P1, S5

**Evidence/root cause:** E11 Overview render GoalOnboarding → nhiều Foundation activities → metrics/Courses. Nhiều text-xs/sm; Foundation panel trộn journey/resource/practice/retrieval. **Compact Goal card đã có**, nhưng chỉ khi selection+selectedGoal+hasPinnedGoalPack; intent-only chưa pin vẫn form lớn. Data action dùng instructorId cắt8 ký tự thay display name.

**Target IA:** Tổng quan / Lộ trình của tôi / Khóa học của tôi / Tiến trình & hoạt động. Tổng quan có một **next action owner-derived** trước metrics/marketing; đang học + recent activity nhỏ. Không thêm tab Next action chỉ duplicate CTA. Paths tab current/history/modules; Course tab reuse route hiện hữu. Activity phân biệt reading/self-check/formal assessment/certificate, không mastery gauge tổng hợp.

Chưa Goal → onboarding nổi bật/ít bước, optional timeframe/budget sau. Có Goal kể cả intent-only → card nhỏ “Tìm lộ trình phù hợp/Chỉnh sửa”; pinned → Continue Unit; edit/history riêng. Owner unavailable/stale giữ last-known với trạng thái, không flash giant onboarding như chưa Goal. Self-practice completed không VERIFIED. Withdrawn/revoked → recovery action thay Continue.

**Reuse/affected:** E11/E17/E18/dashboard-courses, journey/recommendation/CAS/history/source-status handling. Reuse tabs/PageHeader/list/token, giảm nested cards; resolve Creator profile thay ID fragment. Không analytics/new goal-save semantics. Optional path aggregate chỉ theo D03.

**Dependency/data:** S2 subroute/S3 path/S4 discovery; no migration ngoài S3 path-state approved; giữ local state compatibility/history.

**A06:** first learner onboarding; returning pinned/unpinned compact; owner unavailable không zero/Goal trống; một primary CTA trước metrics; Course vs Path progress tách; account switch no leak; mobile tab/type readability; empty next action; old pin recovery; không giả multiple active goals.

**Risk:** che recovery/error khi gọn UI, client-tab mất version, self-check thành mastery, multi-path scope creep.

### R07 — Technology storage/ingestion/presentation — P1, S6

**Evidence:** E13/E14/E19/§1. API default trending/limit12/window optional; UI total + archive pagination. AI RSS duyệt toàn entry, broad model/release/introducing regex và generic benefit text không evidence-specific. Cron hourly/cleanup midnight có retention/exemptions; DB2.051 retention candidates còn tồn tại. Anthropic57 failures chưa last success. GitHub source sort tổng stars, thường không measured delta; fallback delta7d=delta24h×5 không actual7d signal.

**Root cause:** thiếu admission age/cap, public không bounded; scheduler execution/effective flags **UNKNOWN**. Có thể cleanup chưa chạy hoặc old RSS được nhập lại sau prune; cần sanitized logs/effective config, không tự chọn một cause. Freshness/trust/release score không popularity proof. Source refreshIntervalMinutes có schema nhưng loop chưa chọn due sources; fetch đọc ETag/Last-Modified nhưng source-success không persist returned validators. Session advisory lock qua pooled Prisma/Neon chưa chứng minh same connection unlock; cần audit deployment semantics.

**Target:** optional “Cập nhật công nghệ”, default **top10 trong7 ngày**, tối đa3 item/vendor hoặc topic ở default để tránh AI flood; mỗi topic tối đa10 trong window. Không archive pagination trăm trang, không lấy2015 lấp10. “Mới nhất”/“Đáng chú ý theo nguồn”; “Phổ biến/Xu hướng” chỉ khi measured signal/window/timestamp. Repository lâu năm là resource discovery, không giả created_at là news event.

| Dữ liệu | Persist/cache | Policy proposal |
|---|---|---|
| Sources/allowlist/refresh/failure state | Course PostgreSQL, reuse TechnologySource | Durable config + latest counters; bounded logs |
| Recent canonical items/minimal excerpts/provenance/dates | Course TechnologyOpportunity | Admission30 ngày; public7; global ingested cap300, per-source50; repo/tool14 ngày last-seen |
| Editorial/owned/reviewed/reference material | Course durable owner record | Exempt generic feed TTL; lifecycle/reference policy riêng, không auto knowledge |
| Top10/topic/latest projections | Existing Course cache/Redis | TTL15 phút, stale-while-revalidate≤24h, last-success timestamp; key filter+policy version |
| Raw RSS/README/body/candidates | Memory/short cache | Entry/body/timeout cap, drop sau xử lý; không persist toàn archive |
| Pruned-item dedup tombstone/external identity | Minimal Course record nếu cần |90 ngày dedup; referenced identity giữ theo D06, không evidence/mastery |
| Rejected/temporary failures/diagnostics | Existing owner/log |7 ngày, aggregate/sanitized; không infinite run history |

300/50 là capacity **proposal**, không measured optimum:8 source×≤50 bounded working set, global300 đủ topic/default feed + recovery buffer; tune theo relevance/cost sau đo. Không promise10/topic nếu thiếu nguồn.

**Solution/reuse:** gate age/valid dates/candidate budget trước canonical upsert. Old pruned không reingest; invalid/future date không fallback-now thành fake recent. Reuse URL/externalKey/hash/coalescing; normalize query order/unique concurrent identity sau collision audit. Per-source cadence news2–6h/releases1–2h/repo6–24h bằng existing interval, backoff/diagnostic/manual owner retry; persist validators/handle304. Timeout/allowlist/redirect budget giữ. Lock/lease/connection semantics phù hợp Neon pooling, không new service. Cleanup bounded batches/caps, stale projection giữ với notice, không fabricated hot hoặc AI generic fact claims.

**Affected/dependency/data:** E13/E14/Course schema/cache, Community NEWS/Support context consumers; D06/S2/S4 contracts. Conditional additive unique/tombstone/lease migration sau collisions/reference inventory. Future prune chỉ sau implementation approval + dry-run, preserve editorial/owned/mapped/history refs; no learning-evidence deletion/no blanket reset.

**A07:** refresh/dedup/cleanup convergent; không reimport archive; top10/window/caps enforced server;304 không delete everything/false fail; no hot thiếu signal; source outage/backoff/manual recovery; partial healthy feed; stale/time rõ; cleanup exemptions/ref tombstone giữ Community/replies; pooling lock safe; no News Goal/evidence/mastery/purchase gate.

**Risk:** prune phá references, timestamp/date error, unique collision, stale giả recent, exempt records tích lũy nếu không explicit reference policy. Current rejected/failure cleanup predicates chỉ dựa status/error/time, không có toàn bộ owner/editorial/reference exemptions như event/repo branches; implementation phải bảo vệ cả các nhánh này. Existing retention không chứng minh mọi referenced item đã được bảo vệ.

### R08 — Creator/sample/demo hygiene — P2; P0 nếu sai history/permission, S2/S7

**Evidence/root cause:** E10/E16/E19 profile kỹ thuật đủ Auth public eligibility; Course/pack đã có exclusions nhưng hardcoded/duplicated và không bao phủ consistent surfaces. Không suy technical user nào cũng public. Immutable historical snapshot không được sửa tên để “đẹp”.

**Target:** natural public-demo names, small original content, environment/dataset minh họa rõ; public demo/acceptance fixture/stable E2E/archived evidence phân loại trong normal environment, không DB/stack riêng. Inventory referenced IDs trước cleanup; deterministic owned demo namespace/manifest. Current profile display có thể đẹp nhưng actor/provenance ID/history giữ.

**Dataset proposal:**4 creators **Mai Phương** (Web/async/accessibility), **Trần Minh** (Java/backend), **Lê An** (SQL/data), **Vũ Huy** (Git/DevOps), platform **NexEdu — Nhóm biên soạn**. Learners **Khánh Linh, Tuấn Anh, Bảo Ngọc, Hoàng Nam, Thu Hà, Đức Long**. Bio ngắn/self-declared; không credentials/photos/social profile người thật/rating/reputation giả.

6 Courses: “Đọc API và xử lý trạng thái giao diện” (free), “Git trong dự án nhóm” (free), “SQL cho báo cáo đơn giản” (free), “Java Collections qua quản lý sách” (free), “Spring Boot API có validation và kiểm thử” (paid-demo), “Triển khai ứng dụng với Docker Compose” (paid-demo). Mỗi Course2–3 sections/6–10 lessons **chỉ published khi lesson bodies/rights/review/policy thật đầy đủ**. Planned paid demo không buyable khi switches OFF; không fake PAID orders/enrollments. Free lightweight theo R04.

3–4 contributions: outcome-uncertainty/retry companion, request-race debug, đọc Network trace, optional SQL worked example. Foundation relation chỉ exact reviewed revision/rights hiện workflow; seed không tự tạo review approval/evidence.10 path manifests planned +12–16 Knowledge Module bodies mới đầy đủ và references tới exact4 v6 Units; Course lessons là nội dung riêng, không tính chung module. Community §7. Không titles-only “đã có”.

**Reuse/change/affected:** E10/E15/E16/Web provenance/public owner policies. Dataset classification tối thiểu source manifest+owner filtering; thêm owner flag nếu need reusable chứng minh, không regex M* xóa hết. Consolidate visibility policy, detail cũng enforced; stable account ENV/canonical targets reuse.

**Dependency/data:** S2 visibility/S3 catalog/S6 News+D07. S7 future idempotent owner upsert/normal review-publish, no full reseed, no change old IDs/attempts/order/history/certified fixtures. Cleanup task-owned demo rows theo manifest, archive linked content thay delete; rollback new manifest only.

**A08:** public Home/Search/Creator/contribution/Community không fixture names; ops/history provenance intact; repeat seed sameIDs/counts; stable E2E unchanged; demo label/no fake ratings/claims/human/paid/VERIFIED; existing enrollments preserved; eligibility/ownership remains.

**Risk:** provenance loss, public detail filter missing, global reset phá closure evidence, synthetic personas bị hiểu real endorsement.

### R09 — Community density/context — P2, S7

**Evidence/root cause:** E15/E19 chỉ1 public question/2 replies. Source community seed dự tính18 threads, không chứng minh đã chạy; topics derive từ actual public posts. Không endpoint-broken verdict.

**Target/solution:**18 threads/30–36 replies,6–8 topics/8–10 personas tổng,3–4 unanswered, vài follow-up/tradeoff. Question/Answer flat model/context COURSE–NEWS/moderation/drafts reuse; không fake nested reply tree. Context PATH/UNIT hiện chưa enum, dùng tags + canonical links trước; additive validated context chỉ nếu D03/D07 duyệt, không seed invalid enum.

**Affected/dependency/data:** E15+R08 personas/S3 destinations/S6 News/D07; no schema nếu tags/link/current contexts đủ. Relative dates14ngày anchor seed, labelled demo; không claim real activity. Owner validates context qua API, không Learning đọc Course/Auth DB. No bulk fake likes/review/mastery.

**A09:** meaningful topic density/filter/page2; latest/active/unanswered khác; guest read/protected post+reply/draft resume; inactive/mismatch/private/hidden/deleted/locked enforced; stale news context recovery; planned links truthful; replies cụ thể không filler.

**Risk:** synthetic interaction thành human usefulness, course-private Q&A leak, tags thành evidence equivalence.

### R10 — Localization/type/shell/footer — P1 copy/P2 visual, S2/S5/S8

**Evidence/root cause:** E01/E06/E07/E11/E13/E17/E18. Goal/scope/prerequisite/resource/coverage/Supported-live/Learning Pack/Unit/Dashboard/Technology Radar trộn. Body14px/caption12px/overline11px, dashboard text-xs nhiều. Public AppShell min-h-screen không column/main-grow, footer sau content nên floating khi ngắn; pack/Unit custom shell. Exact render/contrast **UNKNOWN**.

**Target glossary:** Lộ trình học / Gói kiến thức / Bài học / Mục tiêu / Nên biết trước / Phạm vi / Tài nguyên / Được NexEdu hỗ trợ / Nội dung khám phá / Tổng quan học tập / Người sáng tạo (Creator) / Cập nhật công nghệ. Giữ Java/HTTP/SQL/API/Git/Promise/Docker/code IDs và attributed source titles. O-code/version/baseline technical vào details, outcome trước; honesty note gọn, access/prereq/withdrawal không giấu.

**Solution/reuse:** blue-glass/tokens/Segoe UI-Noto Sans/PageHeader/states/buttons; reading content16px/line-height1.5–1.7, secondary14px, caption12px metadata. Không blanket global text-body change trước consumer audit. Public min-height100dvh+column/main-grow, footer normal flow không fixed overlay. Shared shell tránh duplicate main/nav/footer. One primary CTA/role-purpose, lower-priority resources clear. Localization gồm aria/pagination/date/error/toast/validation/loading; pagination English aria và BFF account-refresh errors map Việt giữ uncertain-mutation meaning. Home “Nhận tư vấn” nên “Xem trợ giúp” nếu không advisory SLA.

**Affected/dependency/data:** E18/Web routes/copy/error mapper/components, not API enums/history/source identifiers; S2 critical shell/copy/S5 dashboard/S8 cross-journey; no migration/new i18n library/preset/rebrand.

**A10:**1280/1440desktop,360/390/768mobile,zoom200%, keyboard/focus/touch44px/heading order; readable Vietnamese/no overflow; loading/empty/error/short footer bottom, long footer no overlay; duplicate CTA removed; aria/validation Việt, tech terms sensible; contrast/reduced motion đo browser sau approval.

**Risk:** type scale breaks layout; footer che actions; dịch mất retry/financial semantics; simplification làm overclaim; shared props ảnh hưởng Studio/Admin ngoài task.

## 5. Domain/UI hierarchy đề xuất

| Trục | Authority | User surface | Relation/progress |
|---|---|---|---|
| NexEdu Knowledge/Lộ trình học | Platform editorial, Course definitions, Learning state | Chủ đề browse → Lộ trình → Phần học → Chủ đề kiến thức; notes/quiz/tự luyện trong module | Free core, exact scope/version progression, coverage honest |
| Creator Course Marketplace | Creator authoring, Course publish, Learning access/completion, Payment commerce | Người sáng tạo → Course free/paid → sections/lessons/resources | Optional chiều sâu, không knowledge authority |

Foundation là ownership/policy/accepted coverage, không một skill nhỏ user phải đoán. Goal là ý định cá nhân và plan pin, không taxonomy. Goal Pack/Learning Pack/Knowledge Pack chọn một UI “Gói kiến thức”; tên kỹ thuật/legacy DTO giữ compatibility. Technology là facet (Java, Spring, PostgreSQL...), News là reference feed riêng.

**Mapping v6 proposal:** path “HTTP & API: hiểu và xử lý giao tiếp ứng dụng” có phần “Đọc và xử lý API trên giao diện” tham chiếu đúng4 v6 Units: HTTP exchange/O1, success-empty-error/O2, request race/O3, cancel-retry-reconcile/O4. Path Web có thể refer cùng module. Các phần Internet/DNS/API design/auth/pagination còn planned. No rewrite v6 body/key/ID/producer/claim/history, no whole-path support inheritance.

New published catalog manifest pin reference versions, sections/prerequisites/outcomes; missing/cycle/duplicate reference fail publish. Content reading/self-practice progress≠knowledge evidence. Một Unit reused nhiều path reference cùng producer, không clone để double-count. Replacement/withdrawal explicit owner lifecycle, không silent latest; path state snapshot cần D03 nếu multi-pack.

| Coverage projection proposal | User thấy | Không được suy ra |
|---|---|---|
| PLANNED | Outline dự kiến, không Start toàn path | Published/supported |
| DEMO_PREVIEW | Bài mẫu đầy đủ/dataset minh họa | Human validation/full coverage |
| AVAILABLE_EXPLORATION | Published đúng workflow, access/lifecycle kiểm | Auto-supported |
| PARTIALLY_SUPPORTED | Exact supported modules + planned/exploration sections | Entire path supported |
| SUPPORTED_SCOPE | Scope/version đã editorial/technical acceptance + PO promotion | Job-ready/interview-ready/VERIFIED |

Đây là projection proposal khác lifecycle PUBLISHED/RETIRED/WITHDRAWN; không tự thêm enum/replace accepted policy. Guest đọc theo prerequisites gợi ý, không hard-block vì chưa trả tiền; self-report chỉ placement, không mastery skip.

## 6. Proposed NexEdu Learning Path Catalog

**RESEARCH INSPIRATION + PROPOSAL. Không path mới nào đã supported-live.**10 path phù hợp software/web/backend audience biết code cơ bản; Programming Foundations là bridge, không tự mở beginner-to-expert commitment. Core của mỗi path free: kiến thức/examples/self-practice/feedback; Creator resources optional free/paid.

### Research primary sources — truy cập2026-10-06

| Ref | Nguồn đã đọc trực tiếp | Pattern và giới hạn |
|---|---|---|
| Q1 | [roadmap.sh/packs](https://roadmap.sh/packs); [JavaScript Foundations](https://roadmap.sh/packs/javascript-foundations), [Internet](https://roadmap.sh/packs/internet), [Git](https://roadmap.sh/packs/git) | Catalog observed6 packs: Git/CLI Node/JS/CSS/HTML/Internet; JS15 lessons/15 projects, Internet6, Git14. Detail outcome/ordered short lessons/duration/author/free preview/Pro. Không suy Java/system-design packs đã có; không copy premium corpus, pricing/AI tutor/cadence. Read time≠project learning time. |
| Q2 | [MDN Learn](https://developer.mozilla.org/en-US/docs/Learn_web_development) | Getting started/Core/Extension; isolated tests và integrated challenges, beginner-to-comfortable không expert; external video resource bổ sung, không authority thay articles. |
| Q3 | [Dev.java Learn](https://dev.java/learn/) | First steps → language/OOP → generics/exceptions → collections/streams → tools/JVM; Java foundation tách backend specialization. |
| Q4 | [Spring REST guide](https://spring.io/guides/gs/rest-service) | Concrete build outcome/prereq/run/test/JAR; Java17+ trong guide, demo pin version khi authoring; không đổi NexEdu runtime sang Java. |
| Q5 | [PostgreSQL Tutorial](https://www.postgresql.org/docs/current/tutorial.html) | Relational/SQL → joins/aggregate → FK/transactions/window; không comprehensive. Trang observed PostgreSQL18. |
| Q6 | [Docker workshop](https://docs.docker.com/get-started/workshop/) redirect [run an app](https://docs.docker.com/get-started/tutorials/run-an-app/) | Image/container/Compose/build/share, prerequisites/cleanup; không chạy commands tutorial trong audit. |
| Q7 | [Azure microservices style](https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/microservices) | Bounded context/data ownership/gateway/messages/observability và consistency/operations cost, không mặc định microservices tốt hơn. |
| Q8 | [AWS Well-Architected](https://docs.aws.amazon.com/wellarchitected/latest/framework/welcome.html) | Tradeoff reliability/security/performance/cost/operations/sustainability; guidance không production qualification NexEdu. |
| Q9 | [Google OAuth web-server](https://developers.google.com/identity/protocols/oauth2/web-server) | Exact authorized redirect URI/state-CSRF/server secret cho R01. URL thử identity/openid-connect trả404, không citation thành công. |

Không copy corpus/graph/assets/paywall code. Link-only attribution, original NexEdu examples, source locator/review date/version/rights theo existing workflow. Không dependency/library mới; nếu sau này reuse code phải review license riêng. Inspiration không chứng minh sample content đạt coverage.

### C01 — Nền tảng lập trình (Programming Foundations)

**Problem/audience:** đọc được code nhỏ nhưng yếu decomposition/data/debugging; bridge trước Java/Web. **Prerequisite:** editor/terminal/files cơ bản; beginner hoàn toàn cần D01. **Outcome:** tách vấn đề thành hàm, xử lý dữ liệu và đọc lỗi/kiểm thử ví dụ; không DSA/interview mastery.

**Sections →12 lessons:** (1) input/output/state; variables/types/comparisons; conditions/loops. (2) function contracts; scope/mutation; list/map/record. (3) JSON/parse/validation; missing vs error; async/Promise introduction. (4) trace/debugger; boundary example tests; complexity trực quan.

**Project:** CLI thống kê chi tiêu JSON,5 input-output/bad-input cases. **Foundation:** bridge variables/array/JSON/Promise cho v6, O1–O4 không toàn programming. **Course:** JS/Java basics optional alternatives, không paid prerequisite.

**Free/demo:** whole core free proposal;2 complete original sample lessons “Tách hàm tính tổng giỏ sách”, “JSON chưa chắc đúng dữ liệu”, self-check/rationale/source/project brief. **Status:** PLANNED; chỉ bridge accepted hiện hữu giữ phạm vi. Q1/Q2.

### C02 — Git & kỹ năng làm việc trong dự án

**Problem/audience:** coder sợ mất sửa đổi/không hiểu branch/team history. **Prerequisite:** C01/equivalent, editor/terminal. **Outcome:** status/diff/stage/commit/remote/recovery có lý do, changes dễ review.

**Sections →12 lessons:** (1) repo/worktree/index; status/diff; commits/history. (2) branch/HEAD; fetch/pull/push; PR/review/merge-vs-rebase theo team. (3) conflict; restore/revert/shared-history safety; stash. (4) README/run; issue/acceptance nhỏ; secrets/ignore/local checks.

**Project:** hai practice branches, resolve conflict và revert published mistake trên repo practice. **Foundation:** tooling hỗ trợ practice O3/O4, không evidence equivalence. **Course:** Git workshop free, release/CI deeper optional.

**Free/demo:**1 status/diff lesson +1 conflict walkthrough, không cần remote người thật. **Status:** PLANNED; không git mutations audit. Q1 Git inspiration, examples tự viết.

### C03 — Phát triển Web: từ trang đến ứng dụng

**Problem/audience:** biết code nhưng chưa nối HTML/CSS/JS/API/state. **Prerequisite:** C01/equivalent, C04 bridge; C02 recommended. **Outcome:** semantic/responsive form/UI gọi API và recovery bounded, framework-neutral.

**Sections →15 lessons:** (1) DOM/browser; semantic headings/landmarks; forms/labels. (2) cascade/box; flex/grid; responsive/type/focus/accessibility. (3) events/state; modules; Promise/fetch/JSON. (4) loading/success/empty/error; response identity/race; cancel/retry/input. (5) DevTools; API-UI cases; mini-app review.

**Project:** catalog sách responsive/search/form với slow/error/empty/stale cases. **Foundation:** reference exact4 v6 via C04, không clone; React exploration không prerequisite React cho supported module. **Course:** HTML/CSS/JS/React deeper optional.

**Free/demo:**1 semantic-form original sample +4 v6 reference/project brief. **Status:** toàn path PLANNED; partial module supported chỉ khi composition approved, không frontend job-ready. Q1/Q2.

### C04 — HTTP & API: hiểu và xử lý giao tiếp ứng dụng

**Problem/audience:** không đọc exchange/UI sai khi network failure; audience đúng M1. **Prerequisite:** variables/conditions/array, free JS/JSON/Promise bridge. **Outcome:** đọc HTTP, state/race/cancel/retry/unknown outcome trong scoped contract.

**Sections →12 lessons:** (1) URL/DNS/ports/HTTPS; request-response/headers/status **O1**; payload/JSON/content type. (2) success-empty-error **O2**; identity/race **O3**; cancel/retry/reconcile **O4**. (3) methods/resources/idempotency; pagination/errors; auth/session/CORS. (4) retry budget/Retry-After; key/timeout cases; Network traces/tests.

**Project:** deferred A/B search, empty/error, pending-confirmed-unknown mutation traces. **Foundation:** chỉ exact4 v6 Units supported hiện tại; remaining lessons planned, bridge scope theo source. **Course:** API/reliability resources optional, không enroll mandatory.

**Free/demo:** reuse4 Unit không đổi ID/content/attempt;1 new URL/trace preview sau authoring/review. **Status:** existing module SUPPORTED_SCOPE, wider path PARTIALLY_SUPPORTED proposal; extension PLANNED. Q1 Internet/Q2; sources MDN/RFC/AWS của v6 giữ.

### C05 — Java Foundations

**Problem/audience:** biết code cơ bản, muốn Java cho backend/phỏng vấn. **Prerequisite:** C01/equivalent/editor/terminal, Git recommended. **Outcome:** chương trình Java nhỏ OOP/collections/exceptions/tests; không interview-ready/JVM expert.

**Sections →15 lessons:** (1) JDK/JVM/bytecode; compile/run/debug; types/control/methods. (2) classes/encapsulation; interface/composition; equality/hashCode/immutability. (3) List/Set/Map; generics; lambda/stream/iteration. (4) exceptions; files/try-with-resources; boundary tests. (5) packages/build; thread-safety intro; reasoning project.

**Project:** quản lý mượn sách in-memory, validation/duplicate/equality/test cases. **Foundation:** chưa Java supported; v6/shared JSON/error vocabulary không cấp Java competence. **Course:** Collections free, JVM/performance deeper optional.

**Free/demo:**2 original sample lessons container choice và equals/hashCode; Java/tool version pin khi authoring. **Status:** PLANNED; aliases Java/JVM/OOP/phỏng vấn Java, không promise đậu interview. Q3.

### C06 — Java Backend với Spring

**Problem/audience:** biết Java chưa làm API/data/test/recovery. **Prerequisite:** C05/equivalent +C04 +C08 SQL core. **Outcome:** small REST API validation/authz/data/error/testing boundaries; không production certification.

**Sections →15 lessons:** (1) project/build/config; controller/DTO/JSON; validation/errors. (2) service/domain; repository; transactions/migrations. (3) auth/session/token; resource ownership; idempotency/retry. (4) unit/service tests; HTTP integration; pagination/access negative cases. (5) logs/health; JAR/container/config; timeout/recovery.

**Project:** borrow REST API PostgreSQL, duplicate-command và resource-owner cases. **Foundation:** v6O1/O4 bounded client reasoning, existing auth/retry/SQL exploration cần review, không auto Spring competence. **Course:** Spring workshop free/paid optional.

**Free/demo:**1 complete DTO/input-validation sample +project contract/traces, không dựng Spring runtime NexEdu. **Status:** PLANNED; maintainership/review Java domain chưa established. Q3/Q4/Q5.

### C07 — Backend Development: contract, dữ liệu và reliability

**Problem/audience:** đã làm endpoints nhưng thiếu permission/concurrency/failure reasoning. **Prerequisite:** C04, một backend language basic, C08 SQL basics. **Outcome:** tách validation/authz/transaction/side effect, recovery bounded; language-neutral khác Java syntax specialization.

**Sections →12 lessons:** (1) routing/schema; resource/pagination; version/errors. (2) authentication vs authorization; session expiry/rotation; ownership. (3) transaction; concurrent/lost updates; idempotent commands. (4) timeout/retry budget; outbox/dedup intro; traces/recovery.

**Project:** đặt chỗ unique operation key/concurrent update, before-after commit traces, không real money. **Foundation:** existing retry/auth packs3+3 exploration Units, v6O4 bounded support; không backend-wide promotion. **Course:** Node/Express/Nest/Java specializations optional.

**Free/demo:**1 “Timeout chưa xác nhận rollback” lesson +existing exact exploration links sau review. **Status:** PLANNED/exploration references, chưa toàn backend supported. Q4/Q7/existing AWS/OWASP source corpus.

### C08 — Database & SQL Foundations

**Problem/audience:** biết CRUD nhưng joins/cardinality/index/transaction yếu. **Prerequisite:** C01 data basics, free SQL-client/setup bridge. **Outcome:** small relational schema/join/report/EXPLAIN/transaction boundary reasoning.

**Sections →12 lessons:** (1) table/types/null; keys/constraints; minimum normalization. (2) SELECT/filter/order; join/cardinality; aggregate/window intro. (3) writes safety; transaction/isolation; concurrency constraints. (4) index/selectivity; plan estimate-vs-observed; migration/backfill/backup.

**Project:** borrow schema/reports, duplicate join cases/transaction invariant. **Foundation:** existing SQL3 Units nonfoundation/exploration, không broad DB supported; transaction không distributed rollback. **Course:** SQL reports free, tuning/admin deeper optional.

**Free/demo:**1 join-multiplies-rows sample +1 transaction worked example/source/date/version. **Status:** PLANNED; no fake VERIFIED learner seed. Q5.

### C09 — Microservices & giao tiếp phân tán

**Problem/audience:** backend dev muốn service boundaries/event/consistency, không beginner. **Prerequisite:** C07+C08+operational basics C10. **Outcome:** tradeoff monolith/services, owner API/messages/failure, không distributed mastery.

**Sections →12 lessons:** (1) monolith/modular monolith/services; bounded contexts; deploy/data ownership. (2) gateway/trust; sync timeout; events/version. (3) outbox; consumer dedup; retry/DLQ/compensation limits. (4) traces; degraded dependencies; reconciliation/replay owner.

**Project:** synthetic order/enrollment state traces/failure matrix, không provider-money. **Foundation:** v6O4/retry prerequisites, không full distributed coverage; NexEdu source illustration không yêu cầu học toàn repo. **Course:** Kafka/distributed implementations optional.

**Free/demo:**1 outbox-before-after-commit lesson +1 duplicate-delivery trace. **Status:** PLANNED, không production-ready. Q7.

### C10 — Thiết kế hệ thống & vận hành ứng dụng

**Problem/audience:** xây được app nhưng khó design/deploy/debug/operate. Gộp entry Architecture+DevOps để không hai broad empty paths. **Prerequisite:** C02+C04+C07+C08; C09 advanced optional, không cycle. **Outcome:** constraints/data/API/security/reliability design, Docker/Compose/log/health/development recovery; không Kubernetes/cloud/interview-ready.

**Sections →16 lessons:** (1) functional/nonfunctional constraints; latency/throughput estimates; context/API/data model; monolith baseline/tradeoffs. (2) index/cache invalidation; queue/jobs; consistency; secure/failure assumptions. (3) Linux/process/ports/config; image/container; Compose/network/volume; CI/artifact/rollback. (4) logs/metrics/traces; readiness/degradation; backup/restore/runbook; resource/cost budget.

**Project:** design+runbook thư viện học liệu, app Compose/failure/restore trên development sau authorization, không audit-run. **Foundation:** v6 HTTP/recovery portion, ops/design chưa supported. **Course:** Docker/system-design case resources optional, không paid cloud prerequisite.

**Free/demo:**1 image-vs-container lesson +1 design-constraints worksheet. **Status:** PLANNED; advanced Kubernetes/cloud deferred; split DevOps/System Design chỉ khi maintainer/content có căn cứ. Q6/Q7/Q8.

### Hierarchy, prerequisite graph và sample depth

Browse groups: Nền tảng (C01–C02), Web/API (C03–C04), Java/Backend (C05–C07), Dữ liệu (C08), Hệ thống/Vận hành (C09–C10). Technology facets cross-cutting, không hard-coded evidence equivalence.

Prerequisites: C01/equivalent→C02/C05; C01+C04bridge→C03; C04+language+C08→C07; C05+C04+C08→C06; C02+C04+C07+C08→C10; C07+C08+C10operations→C09. C10 không bắt C09 nên no cycle. Prerequisite instruction mềm cho guest; formal gate nếu cần owner policy riêng.

Demo proposal10 metadata manifests +12–16 Knowledge Module bodies mới đầy đủ +references tới exact4 v6 Units;16 sample bodies C01–C10 là candidate để author thành modules theo §12, có thể chọn12 cho batch đầu. **Không claim toàn bộ lesson trong outline đã có.** New modules preview/exploration sau rights/editorial/technical review; seed không promotion. Each body theo template cô đọng §12, gồm quiz/explanations/provenance; practice optional, reading time tách project time. Outline lessons ở C01–C10 là topic inventory để research/grouping, không quota tạo từng trang dài.

**Sample original draft C05:** “List, Set hay Map cho sổ mượn sách?” Prereq class/loop; outcome chọn structure theo invariant. Borrow history giữ order/repeats bằng List; tập copy IDs dùng Set; lookup copyId dùng Map. Không dùng bookTitle làm unique key vì hai copy cùng title. Practice: vừa tra CP-102 vừa giữ toàn lịch sử; dùng Map lookup+List history, không Set xóa repeat events. Feedback giải equality/ordering/key-value. Draft chưa reviewed/compiled/published, không Java supported claim.

**Sample C04 project:** inputA rồiB, B response trướcA →visibleB/no stale overwrite;200empty→empty, parse/network failure giữ input/last-known; mutation timeout→unknown/reconcile, không blind retry. Reuse exact v6 scope/lab/examples; không project grader/verified outcome giả.

**“Tôi muốn phỏng vấn Java”:** deterministic intent Java/interview map C05 rồiC06, C04/C08 prerequisites. Chỉ hiển thị actionable public Learning Path khi đã có usable subset đạt A11; related free/paid Course thực sự available phía dưới. Nếu Java chưa có subset: thông báo “Lộ trình Java đang lên kế hoạch; hiện có các tài nguyên khám phá sau”, không render title-only path như learning result/Start/Goal hoặc interview-ready. Metadata-only C05/C06 giữ planning/PO preview; recommendation≠knowledge claim.

**Gate promotion mới:** named platform responsibility/maintainer, complete target lessons/free practice/feedback/alternative, source rights/version review, positive-negative/access/lifecycle technical acceptance và PO nhận exact scope/limits. Human usefulness/learning-effectiveness vẫn HUMAN VALIDATION PENDING, không yêu cầu người thật cho technical acceptance.

## 7. Community/demo interactions proposal

18 threads/30–36 replies/6–8 topics, persona minh họa của R08. Có3–4 unanswered,4–5 follow-ups, thảo luận tradeoffs; không tất cả answered tức thì, không thousands fake data. Relative timestamp trải14 ngày khi seed sau approval, labelled demo; không chứng minh cộng đồng có người thật hoạt động.

| Topic | Thread mẫu | Persona/relationship | Nội dung reply dự kiến |
|---|---|---|---|
| HTTP & API | API200 trả mảng rỗng nên hiện gì? | Khánh Linh, C04/O2 | Mai Phương empty≠error; Tuấn Anh giữ query/input; follow-up204 |
| HTTP & API | POST timeout: gửi lại có tạo hai bản ghi? | Tuấn Anh, C04/O4/C07 | Trần Minh confirmed/unknown/key, changed-payload follow-up |
| Web | Kết quả cũ ghi đè từ khóa mới | Bảo Ngọc, C03/O3 | Phương request identity/cleanup; Linh B-before-A trace |
| Web | Focus form biến mất khi đóng hộp thoại | Hoàng Nam, C03 | Phương labels/focus restore, keyboard reproduction |
| Web | Mini catalog đầu tiên cần framework chưa? | Thu Hà, C03 | DOM baseline vs framework tradeoffs, không tuyệt đối |
| Java | Set vẫn có hai đối tượng sách giống nhau | Đức Long, C05 | Minh equality/hashCode/copy identity, không title uniqueness |
| Java | Khi nào interface thay inheritance? | Linh, C05 | Composition/dependency example, không “luôn interface” |
| Java | Validation ở DTO hay service? | Nam, C06 | Minh input shape/domain invariant, null/duplicate cases |
| Java | API list trả page metadata gì? | Ngọc, C06/C04 | Offset/cursor/contract, free docs, không scale claim |
| Database | Join làm tổng số sách gấp đôi | Tuấn Anh, C08 | Lê An cardinality/input rows; Hà query+expected output |
| Database | Query10 dòng nhanh,100.000 dòng chậm | Long, C08 | An EXPLAIN estimate/actual/index, không speed measurement giả |
| Database | Transaction rollback email được không? | Ngọc, C08/C07 | DB vs external side effects/outbox |
| Git & engineering | Commit nhầm file cấu hình xử lý sao? | Hà, C02 | Vũ Huy local/shared history; secret recovery policy, no secret dump |
| Git & engineering | Conflict chọn ours hay theirs? | Nam, C02 | Đọc behavior/check cả hai, không shortcut |
| Hệ thống/vận hành | Compose không gọi được DB | Long, C10 | Huy host/service network/readiness diagnosis |
| Hệ thống/vận hành | Dự án nhỏ cần microservices không? | Tuấn Anh, C09/C10 | Modular monolith/operations cost tradeoff |
| Cập nhật công nghệ | Release mới buộc đổi project học không? | Hà, NEWS optional | Source/version/changelog, không automatic Goal/credit |
| Học theo lộ trình | Java cơ bản: HTTP hay Spring trước? | Linh, C05→C04/C06 | Prereq/path/free alternatives, Courses sau, no job promise |

Links PATH/UNIT dùng canonical body links/tags ban đầu; contexts enum hiện chỉ COURSE/NEWS. Follow-up theo flat Answer model, không giả parentReplyId chưa tồn tại. Topic labels Việt map stable keys, tags technical; private course Q&A không public.

Learner interaction scenarios giới hạn: fresh-noGoal; intent-only; pinned-v6 partial self-check; completed-self-practice; archived/retired-notice scenario. Reuse stable E2E identity, không reseed account/history. Free Course enrollment chỉ future owner command được approve. Paid demo không tạo PAID/settlement/rating/evidence giả; M4 review/claim fixtures giữ technical/private scope.

## 8. Guest + Learner journey audit matrix

Đã đọc route/caller/owner liên quan mọi điểm; **fresh full browser journey NOT VERIFIED** vì Web unavailable. Account-scoped behavior là source/historical contract, không fresh learner PASS.

| Journey point | Current/source | Reconciliation | Negative/degraded/mobile acceptance |
|---|---|---|---|
| Home | E17 goal prompt + Course-heavy public shell | Path-first value/CTA/copy R03/R04/R10 | Catalog down không che Home; một primary CTA;360px/no unsupported career claim |
| Search | E06 lexical4 kinds/query/coverage | Browse+taxonomy+intent/return R02/R05 | No q/no match/partial owner/loading/error; back/page/filter; no private/fixture |
| Learning Path | E07 thực tế là pack list/detail/version/lifecycle | Hierarchy/section/coverage R03 | Invalid version/missing/planned/partial/withdrawn/retired; shared shell |
| Unit | E07 guest/auth load/user-unit-goal remount/pending history | Free đọc/tự thử, login lưu R02/R03/R10 | Input/unknown save same-key, account isolation, correct pin; future authenticated heartbeat writes chỉ approved development |
| Login/Register | E01–E05 GoogleLogin/credentialsRegister | Shared Google/config/identity/session R01/R02 | Cancel/expired/replay/conflict/unavailable provider, exact return |
| Dashboard | E11 source-status/current goal/library/cert | Tabs/next action/compact goal R06 | Stale≠zero/no Goal; mobile tabs, blocked backend permissions |
| Goal | E09/E11 CAS/pin/snapshots/history/intent categories | Intent vs supported path/module R03/R06 | Outside-coverage intent truthful;409 reload/no overwrite; explicit version switch |
| Course | E12 free enroll/paid order/resource review | Optional resources/lightweight declared free policy R04 | Unavailable≠unenrolled; pending/revoked/old pin; no browser payment grant |
| Creator | E16 profile/courses/contributions/eligibility | Natural names/return/self-declared distinction R02/R08 | Suspended/revoked excluded, dependency error, no fake reputation |
| Community | E15 public read/protected posts/replies | Small meaningful data/contexts R09 | Draft login return, private/hidden/deleted/locked/actor-context controls |
| Technology | E13/E14 paginated trending/current total | Bounded10/recent/source/stale R07 | Provider/304/dedup/prune-reference recovery; no Goal/mastery authority |
| Support | E17 guest help/auth contextual support | Preserved origin/exact pin/honest SLA R02/R10 | Ownership denial/unknown mutation/retry/stale content, one submit CTA |

Related bounded gaps ghi trong R: baseline string on exploration; role drift/email-case risk; ID fragment Creator name; refresh interval/ETag/lock/signal/date concerns; pagination aria/filter reset/mobile behavior. Không mở social graph, broad analytics, certification mới hoặc AI tutor.

## 9. Contradictions/decisions cần PO review

Đây là concrete decision table của cùng master plan, không hỏi PO cung cấp người thật/đóng vai reviewer hoặc key trong audit. Defaults dưới đây là recommendation, **chưa accepted**; không sửa M1–M5 để phù hợp.

| ID | Contradiction/decision | Recommendation | Nếu chọn khác |
|---|---|---|---|
| D01 | Programming/Java/interview rộng hơn accepted audience/coverage | Giữ audience có chút code; programming bridge, interview là intent/no readiness promise | Beginner/career outcomes cần scope/maintainer/content/support contract mới |
| D02 |10 paths vs4 supported Foundation Units | Approve taxonomy10/outline cho planning/PO preview; public path cần usable subset A11, only exact4 supported; expand C04/C03/C07 trước Java/SQL | All10 supported cần authorize content production/review/acceptance, không metadata seed |
| D03 | Full saved multi-pack paths vs GoalPlan one-pack/one active | First catalog composition + existing GoalPlan projection; PathPlan additive chỉ nếu multi-pack semantics duyệt | Multi-active/multi-goal thêm owner state/schema/acceptance, không frontend-only |
| D04 | Auto-link verified Google email vs email casing/ownership trust | Normalize/no duplicate/subject-primary; review trust; non-Google-authoritative email nên authenticate existing account trước explicit link nếu ownership-reassignment risk chưa resolved | Security behavior đổi cần accepted decision mới, không auto-merge old histories |
| D05 | Free Course lightweight vs old completion/assessment/certificate policy | Lightweight chỉ new published versions theo declared policy; existing/paid rules giữ | Mass disable assessment cần policy/version change riêng |
| D06 | Bounded feed storage vs NEWS Community/Support refs | Admission30/public7/top10/caps300–50/tombstone/reference-aware; editorial durable; no unmeasured hot | Broad archive cần purpose/cost; cache-only cần detail/reference fallback |
| D07 | Natural demo vs historical evidence/human honesty | Small labelled namespace/original complete bodies/normal review, technical fixtures excluded not deleted | Global reset/rename immutable fixture snapshots phá evidence |
| D08 | Việt/compact copy vs governance text dày | Glossary R10/outcomes trước/details sau/type16px target, API identifiers giữ | English-first/global type rewrite cần consumer/accessibility review |

UNKNOWN operational facts không nhất thiết PO decisions: effective ENV/Console/rendered Kong/upstreams, identity collisions, cleanup/reingestion logs, browser/a11y measured behavior, free Course publish-policy allowance. Agent tự kiểm khi được authorize, không chuyển mọi evidence gap thành việc PO cung cấp.

## 10. Implementation order duy nhất — chỉ proposal

**Entry:** PO review/approve plan và authorize selected implementation slices. Approve plan không tự mở M6/M7 hoặc authorize production/shared data/provider money/human study/AI/all-domain promotion. Nếu PO muốn execution ở stage mới cần authorization riêng; hiện **M6 NOT OPENED**.

| Slice | Thứ tự/priority | Work/owner | Dependency/migration/data | Acceptance/risk gate |
|---|---|---|---|---|
| S0 |1/P0 | D01–D08, exact-v6/M1–M5 baseline, inventory references/consumers/classification | Read-only freeze, không migrate | One glossary/model, truthful coverage/history |
| S1 |2/P0 | Google config/validator/CTA/role/email/link/session/shared intent; Auth/Web/types/Kong | S0; future dev config; normalized-email migration chỉ nếu needed after collision report | A01/A02, real configured development callback; ID/history/permission/no-token proof |
| S2 |3/P0 journey/P1 copy | Return destinations/version recovery/critical shell-footer-copy/public visibility guards | S1; mostly UI/no DB migration, no fixture delete | A02/A08/A10; Guest→Unit→Auth→resume/Support/account isolation |
| S3 |4/P0 model/P1 relation | Course catalog/versioned composition/v6 mapping, bounded path state nếu D03 | S0+D02/D03/S2; additive Course and optional Learning schema, no old pins/attempt rewrite | A03 exact4 coverage/history, no paid core, disable new projection rollback |
| S4 |5/P1 | Discovery/path-first intent/filters, optional Course mapping, Technology facet contract | S3/S2; additive DTO/API/index-cache, not new search system | A04/A05, Java planned honesty, partial/capped/mobile/version |
| S5 |6/P1 | Dashboard tabs/next action/compact intent/type/display names | S3/S4; reuse owner history/status, no goal migration | A06/A10, unavailable≠zero/newGoal, no mastery inference |
| S6 |7/P1 | Tech admission/cadence/cache/retention/dedup/signal/failure/reference recovery | D06/S4; conditional unique/tombstone/lease migration; future dry-run scoped prune only | A07 convergence/304/outage/ref retention/no AI summary |
| S7 |8/P2 | Natural personas/Courses/usable knowledge subsets/quiz/sources/reviewed contributions/Community18 threads | S3–S6+D07; stable schema/model/navigation/ownership/versioning/acceptance gate §13; verified dev idempotent population/owner review-publish, no baseline reseed | A08/A09/A11 usable subset/no human-paid-mastery evidence |
| S8 |9/P1–P2 | Integrated source/API/browser/localization/accessibility/responsive/degraded review | S1–S7; main reconciliation trước full journeys on normal runtime/stable dev identities | A01–A11 fresh evidence, residual owner/trigger, no stage/closure overclaim |

Read-only operational diagnostics có thể xác minh sớm khi runtime available; không plan phụ/authorization runtime change. P0 history/data/permission mới phát hiện chặn polish. Toàn bộ lesson dự kiến không phải dependency bắt buộc S8: chỉ approved complete subset published, remainder planned honest.

### Verification sau implementation authorization

- Auth existing services/auth-service/test/auth/google-auth.service.test.ts và google-oauth.test.ts: meaningful normalization/race/state/token/intent boundary; mock PASS không provider callback proof.
- Shared packages/types/test/goal-journey.test.ts, goal-resource-discovery.test.ts, knowledge-state.test.ts; owner Learning foundation tests/Course goal-pack tests: pin/history/no mastery/no paid core.
- Course test/discovery/public-discovery.*.test.ts: bounded/partial/eligibility/intent/new facets, compatibility; không tests mirror markup.
- Course test/technology/{retention,deduplicator,ranking,technology-ingestion,upsert-pipeline}.test.ts: admission/reimport/304/failure/reference/idempotency delta.
- Playwright MCP trên normal services/Kong/Neon/Web, desktop/narrow/keyboard/zoom/loading/empty/error/cancel/recovery; stable development Student/Instructor/Admin identities reuse. Authenticated Unit heartbeat/observations là authorized technical-development mutation lúc implementation, không human evidence. Scenario-specific rows/artifacts cleanup theo manifest.
- Existing @playwright/test journey regression chỉ thêm case dài hạn giá trị, không ad-hoc runner/stack/database. Fresh API qua Kong + owner read-only DB parity sau scenario: IDs/pins/hash/attempts/permissions/revocation/CAS/no secret logs.
- Paid flows chỉ existing sandbox/SAFE-OFF boundaries; no real settlement/payout. Review dựa fresh source/runtime, no inherited test report as current PASS. Không broad test rerun nếu narrow checks đủ và không concern mới.

## 11. Reuse / simplify / remove / defer

| Disposition | Components/direction |
|---|---|
| REUSE | Kong/Auth PKCE/JWKS/handoff/provider identities/same-ID Creator; ApiResponse/BFF recovery; pack/Unit version/publish/review/rights/lifecycle; GoalPlan CAS/pins/history; deterministic practice/knowledge/retrieval; Course access/completion/commerce; reviewed contribution/resource rank; Community privacy/moderation/draft; Tech adapters/dedup/coalescing/retention/cache; UI tokens/shell/primitives |
| SIMPLIFY | One next-action/dashboard tabs, compact intent-only Goal, outcomes-first/details, Vietnamese glossary, discovery filters, top10 bounded feed, new free-course declared lightweight policy, small complete demo |
| REMOVE FROM PUBLIC SURFACE | O1–O4/baseline/IDs làm product names; technical fixture display; default archive total/pagination; unmeasured hot/generic AI feature claims; repeated CTA/goal wizard; Creator ID fragment như display name |
| KEEP COMPATIBILITY | Course-only LearningPath models/API, GoalPack/Unit DTO kinds, STUDENT/INSTRUCTOR historical roles, /learning-packs và /instructors URLs; không destructive drop/rename |
| DEFER / NOT AUTHORIZED | All10 supported/domain promotion/full corpus chưa duyệt; multi-active/multi-goal ngoài D03; job/interview promises; human study/usefulness/WTP; real commerce/payout/production qualification; generative AI/Agent/RAG/vector/graph/new microservice/social-network/bulk data; M6/M7 |

Remove/simplify là public product surface hoặc future deprecation có consumer audit, **không xóa internal IDs/contracts/evidence/history**.

## 12. NexEdu Knowledge Content Model — PROPOSAL ONLY

Phần bổ sung này là direction để PO review, chưa implementation và không thay accepted M1–M5. NexEdu không lưu toàn bộ kiến thức Internet hoặc trình bày toàn bộ một lĩnh vực. Product loop là **định hướng → cô đọng kiến thức nền → kiểm tra hiểu biết → chỉ nơi học sâu hơn → kết nối Course phù hợp**.

### Content hierarchy và boundary

**Learning Path → Section → Knowledge Module** là hierarchy product-facing. Module giúp user hiểu vấn đề, nhận ra concept quan trọng, tự kiểm tra hiểu biết và tìm nguồn đào sâu. Knowledge Module là proposal về tổ chức nội dung; chưa kết luận phải tạo entity/schema mới. Course owner cần reconcile module với exact pack/Unit composition ở R03: có thể là một Unit hoặc nhóm Unit phù hợp, giữ version/producer/claim/history. Không rename hoặc viết lại bốn Unit v6 để ép vào template mới.

Platform Learning Paths quản lý kiến thức nền cô đọng và free core. Creator Courses cung cấp walkthrough dài, project chuyên biệt, chiều sâu hoặc advanced content. Course liên quan nằm ở “Học sâu hơn”, có lý do recommendation/access/price rõ; không prerequisite bắt buộc để hoàn thành free Foundation. Tài liệu external bổ sung phần chuyên sâu, nhưng core phải đủ để làm quiz/practice đã khai báo; không bắt user mua Course hoặc mở tài liệu ngoài để hiểu một câu hỏi core chưa được giải thích.

| Thành phần mỗi Knowledge Module | Nội dung yêu cầu |
|---|---|
| Tên chủ đề + mục tiêu học | Tiếng Việt rõ ràng, audience/prerequisite và outcome bounded |
| Kiến thức cốt lõi | Khoảng4–7 ý, mỗi ý ngắn, có quan hệ với problem/outcome; không hàng chục đoạn dài để đạt quota |
| Ví dụ/counterexample | Ngắn, tự viết, chỉ thêm khi giúp phân biệt concept hoặc boundary |
| Lỗi hiểu sai | Những nhầm lẫn có liên quan, giải thích vì sao sai |
| Quiz ôn tập | Câu hỏi, đáp án, giải thích ngắn theo policy dưới đây |
| Tài liệu học thêm | Official/reviewed source, title/URL/version hoặc review date; phân biệt core/deeper |
| Practice/project | Optional, brief/input/expected behavior hoặc rubric/rationale; không bắt mọi module có project |

Các số lượng là authoring guideline, không động cơ kéo dài hoặc chia nhỏ bài giả tạo. Section overview tóm tắt các module; không duplicate toàn lesson bodies. Nội dung dài hợp lý có thể dẫn sang Course/reference, core vẫn readable trên mobile.

**Ví dụ Java Backend → Java Core:** section overview chỉ nhóm Type/control flow/method; OOP/object model; Collections/generics; Exception/error handling; Functional/Stream cơ bản; JVM/tooling cần biết. Mỗi nhóm có module representative với core notes, quiz, source và practice nếu hữu ích; không liệt kê toàn syntax/classes/API của Java. C05 Java Foundations có thể cung cấp exact module references cho C06, không clone evidence.

### Quiz policy — practice, không tự trở thành evidence authority

- Module nhỏ khoảng4–10 câu; module lớn hoặc section recap có thể10–20 câu. Chỉ dùng số lượng lớn khi outcomes cần, không copy quiz trùng giữa module/recap.
- Ưu tiên concept, scenario, trade-off, counterexample và misconception; có đáp án + giải thích ngắn, rationale cho lựa chọn sai khi cần. Không chỉ trivia/thuộc lòng; mọi câu hỏi trace được tới core note/outcome và source phù hợp.
- Practice quiz feedback giải thích cách reasoning; completion/score chỉ là practice state theo owner policy. Không tự cấp mastery, VERIFIED, certificate, formal grade hoặc quyền skip prerequisite từ quiz/seed.
- Nếu muốn persistent quiz attempts: audit/reuse Learning practice contract trước; chỉ thêm version-bound quiz definition/attempt state khi existing contract thiếu và được approve. Không ghi practice answers vào formal assessment hoặc tái sử dụng attempt khi nội dung/answer key đổi. Guest tự thử; login để lưu nếu capability được duyệt, giữ account isolation/return intent.
- Quiz mới không thay deterministic grading/claim policy M2–M3. Historical attempts và v6 requirements hash giữ nguyên. Accessibility/feedback không chỉ dựa màu; đáp án và lời giải tiếng Việt, code/technical terms giữ chính xác.

### Research/source policy cho authoring tương lai

Agent phải research **từng path được chọn trước khi tạo dataset**. Q1–Q9 là research đã quan sát; các nguồn bổ sung bên dưới là **planned research**, chưa claim đã đọc trong audit này:

1. roadmap.sh/packs và roadmap liên quan để tham khảo hierarchy/prerequisite/order, đối chiếu scope và audience NexEdu. Với Java, nghiên cứu thêm [Java roadmap](https://roadmap.sh/java), Dev.java và Spring official documentation.
2. Official technology documentation làm nguồn chính cho semantics/API/version. Dùng authoritative/reputable sources cho trade-off hoặc topic thiếu một official owner; kiểm tra author/date/version và đối chiếu claim quan trọng.
3. Viết notes/examples/quiz riêng bằng tiếng Việt; không copy nguyên graph, bài viết, pack, premium content hoặc answer bank. Attribution không tự cấp quyền sao chép; reuse snippet/assets cần license/rights review theo workflow hiện có.
4. Gắn provenance tại module và source mapping tới concept/quiz trọng yếu: URL/title, owner/author nếu có, accessed/reviewed date, applicable version, rights và review status. Link kiểm được; ghi rõ source không truy cập được hoặc semantics còn UNKNOWN, không publish như fact đã xác minh.
5. Research xác định topic hierarchy, prerequisite, learning order, concept và references; không dùng roadmap bên ngoài làm NexEdu mastery/coverage authority. Technical/editorial review xác nhận examples/answer keys và exact scope trước publish; PO promotion riêng nếu muốn supported-live.

### Data population strategy và acceptance seeded knowledge data

S7 chỉ bắt đầu population khi **schema, Learning Path model, navigation, ownership, versioning, acceptance logic và UI/logic liên quan đã ổn định** qua gate §13. Agent tự research/author/fill approved paths khi implementation/data population được authorize; không yêu cầu PO tự viết content. Ưu tiên subset nhỏ usable, không hundreds empty modules.

Catalog10 vẫn là proposal taxonomy. Metadata-only outline có thể xuất hiện trong planning/PO preview, nhưng **không đưa path rỗng vào demo/public discovery như nội dung học usable**. Path được đưa vào demo/public surface phải có một subset coherent gồm metadata, sections/modules, concise notes, quiz/explanations, provenance và Course relations phù hợp; practice optional. Phần chưa có body ghi PLANNED, không Start giả hoặc claim whole-path supported. Nếu chưa có Course phù hợp, hiển thị honest empty state, không bịa relation.

Batch đầu dùng12–16 Knowledge Module bodies mới representative của §6 như capacity proposal, không quota mọi path. Chọn một số paths/module theo D02 và độ đầy đủ; metadata10 không buộc public cả10. C04 reference exact4 v6 Units, các modules Java/SQL mới preview/exploration sau review. Demo label không thay editorial/rights/technical acceptance.

**Java Web/Java Backend subset minh họa:** Java Core → HTTP/API → SQL/Database → Spring Boot → Validation/Error Handling → Persistence/JPA → Testing → Security basics → Docker/deployment basics. Đây là learning-order proposal cần research/review; có thể reuse exact modules từ C04/C05/C08/C10, không claim toàn chuỗi được author hoặc supported. Mỗi phần giữ core + quiz + sources, advanced content tới official docs/Creator Courses.

**A11 — acceptance cho seeded knowledge data, chỉ chạy sau authorization:**

- Inventory approved path/version/subset và stable demo namespace rõ. Mỗi public/demo usable path theo Path → Section → Knowledge Module, có metadata/ordered sections/module bodies; exact packVersion/Unit references hợp lệ, không cycle/dangling link/placeholder/empty title-only lesson. Exact4 v6 scope/history không đổi. Planned remainder hiển thị truthful.
- Mỗi mới authored module có mục tiêu, khoảng4–7 core ideas hợp lý, misconceptions, resolvable source/review/version provenance và quiz4–10 câu cho module nhỏ,10–20 chỉ khi module lớn/section recap cần; exceptions có editorial rationale. Examples/practice nếu cần. Quiz có correct key + explanation, trace tới outcome/core/source; ambiguous hoặc version-dependent answers được sửa trước publish.
- Representative examples/quiz được technical/editorial review theo owner workflow; code nếu có được kiểm tra bằng tool/runtime phù hợp khi authorized. Agent-generated review là technical evidence, không human learning effectiveness. Không auto-seed approval/VERIFIED.
- Guest đọc free core/tự thử và tìm nguồn đào sâu; Learner lưu practice đúng policy nếu implemented; mobile/keyboard/feedback/return intent hoạt động. Course relation optional, availability/version/price truthful; missing/paid Course không khóa core.
- Seed idempotent theo manifest/owner boundary, không truy cập DB service khác ở runtime, không rewrite baseline IDs/pins/attempts/claims/order/history. Rerun không duplicate module/quiz/reference; rollback chỉ task-owned subset, preserve referenced records.
- Quiz practice không đổi mastery/certificate/commerce/permissions. Public new content scope/coverage đúng projection; seed không promote supported-live. Fresh integrated runtime evidence mới quyết định technical PASS; usefulness vẫn HUMAN VALIDATION PENDING.

**Affected/dependencies/data/risk:** R03/R04/R08, E08–E12 và shared types/Web; Course sở hữu definitions/version/provenance, Learning sở hữu practice state nếu approved. Quiz persistence hoặc module mapping thiếu cần additive contract/schema được review ở S3, không migration mặc định. S7 phụ thuộc stable gates S3–S6, D02/D03/D07; A11 bổ sung A03/A08. Risk chính: scope/content workload, copied material, sai answer keys, thin public paths và practice bị hiểu thành mastery. Ưu tiên P1 content contract/gates, P2 bounded population; không thêm service/AI authoring product capability.

## 13. Future implementation orchestration — PROPOSAL ONLY

Chỉ áp dụng **sau khi PO duyệt toàn bộ logic/product model Pre-M6 và authorize implementation**. Lượt hiện tại không spawn implementation agents, không đổi runtime và không mở M6. S0–S8 vẫn là một master implementation order; thứ tự là dependency/integration gates, các việc độc lập có thể overlap sau khi gate tương ứng đạt.

**Main coordinator dùng model 6.0.1** theo yêu cầu PO, chịu architecture, product decisions/consistency, dependency, owner/API/schema decisions, integration, reconciliation và final acceptance. Sub-agent dùng **Luna 6 Extra High**. Theo chỉ dẫn PO mới nhất, **không giới hạn cứng số lượng sub-agent**; main tự mở nhiều sub-agent song song theo phần việc độc lập và năng lực thực tế của môi trường để giảm thời gian hoàn thành. Quy định này thay proposal tối đa2 sub-agent trước đó. Trước execution phải xác minh exact model IDs/reasoning settings được môi trường hỗ trợ; không silent substitute nếu model yêu cầu không khả dụng. Chưa có model binding/runtime capability claim trong proposal này.

Main chọn subdivision theo dependency và file/service ownership, không chia chỉ để tăng số agent. Có thể chia tiếp subdivision khi scope đủ độc lập. Các workstream ứng viên: Auth/OAuth; Guest journey; Learning Path/Foundation; Course Marketplace; Search/Discovery; Dashboard; Technology/News; Community; localization/UI; seed/content research; knowledge data; quiz; testing/review. Đây là lựa chọn phân công, không thêm feature scope hoặc bắt buộc mở đủ mọi workstream.

Shared types/schema/Kong/navigation/coverage policy có một người sở hữu thay đổi trong mỗi wave; sub-agent không tự đổi cross-domain contract. Task giao phải có scope, files ownership, dependencies, acceptance và handoff; tránh hai agent sửa cùng ownership/file, conflict/invariant reconciliation do main xử lý. Không concurrent writes cùng fixture/history/schema hoặc seed trước gate. Sub-agent có thể research song song roadmap.sh/official docs/nguồn phù hợp để xây taxonomy/content; source/rights/version policy §12 áp dụng cho tất cả kết quả.

| Wave gắn S0–S8 | Main coordinator | Subdivision có thể chạy song song, Luna 6 Extra High, không giới hạn cứng số agent | Gate |
|---|---|---|---|
| S0–S3: contract/core | Chốt accepted model, identity/security, navigation, ownership/versioning/quiz contract, migrations nếu authorized | Auth/return journey và Knowledge catalog/definition chỉ overlap khi shared return/types/route contract đã freeze và files không xung đột | P0 identity/history/permission + catalog/version gates đạt, không population |
| S4–S6: product surfaces | Reconcile taxonomy, discovery DTO, next-action policy, API consumers và shared shell | Discovery/Dashboard subdivision và Technology/reference-feed subdivision, hoặc chia khác theo thực tế | Stable schema/model/navigation/UI/ownership/versioning/acceptance logic; main kiểm integration trước S7 |
| S7: content/data | Chọn approved usable subsets, validate source/rights/review/seed manifest, bảo vệ historical data | Knowledge research/authoring population và Creator/Community demo population khi owner boundaries độc lập; dùng owner commands, không shared seed writes | A11 + A08/A09, repeatability/coverage/permission và no-placeholder public data |
| S8: reconciliation/final | Reconcile toàn subdivision, resolve contract/copy/data/state drift **trước final runtime test**; main owns final acceptance | Narrow review/verification theo domain khi cần, không delegate kết luận final cho từng agent | Integrated Guest/Learner/API/browser/data acceptance A01–A11 trên normal runtime; residuals rõ |

Research/authoring notes có thể chuẩn bị sau approved product model, nhưng **content/data population không bắt đầu trước stable gate**. Nếu schema/model/acceptance thay đổi sau gate, dừng population liên quan, main reconcile lại trước tiếp tục; không dùng seed để ép UI/contracts chạy.

Các hàng S0–S3/S4–S6 là nhóm pha, không cho phép chạy song song toàn bộ slices bất chấp dependency §10. S7 entry gate là stable S3–S6 + approved usable subset/source/rights/manifest; A11/A08/A09 là exit acceptance sau population, không điều kiện phải PASS trước khi tạo data.

S7 được mở rộng thành usable knowledge subset theo §12, không titles-only. S8 bao gồm A11; partial domain PASS không thay integrated PASS. Main review và integrate kết quả của **tất cả sub-agent**. Final loop: main reconcile toàn subdivision → integrated normal runtime acceptance → independent review source/contracts/fresh evidence → resolve findings hoặc disposition rõ → chạy lại affected checks/journeys nếu có thay đổi hoặc concern chưa đóng → main final acceptance. Blocking history/permission/version/payment/evidence findings không được waive để claim complete. Independent reviewer không thay final authority của main.

Main đối chiếu cả platform free core và Marketplace commerce/access, News optional/reference, localization/mobile và history/permissions. Không vì chạy song song mà hạ boundary history, permission, version, payment, evidence hoặc accepted M1–M5 contracts. Mục tiêu là **parallelize tối đa phần độc lập để giảm thời gian, main vẫn là authority cuối cùng và không integrate kết quả sub-agent một cách mù quáng**. Technical PASS không mở stage/production hoặc chứng minh human validation. **M6/M7 NOT OPENED trong toàn orchestration này.**

## 14. Final disposition

1. **Verdict:** source/config/DB chứng minh các bounded product gaps; core reusable. Fresh full Guest/Learner acceptance chưa có vì Web/upstream unavailable; không gọi toàn hệ PASS hoặc M1–M5 failure.
2. **Contradictions:** D01–D08 tại §9, trọng tâm coverage/audience, catalog preview vs supported, multi-pack state, linking trust, lightweight completion và news references.
3. **Order:** S0 → S1 → S2 → S3 → S4 → S5 → S6 → S7 → S8 là dependency/integration gates, không bắt buộc mọi task tuần tự; main parallelize phần độc lập theo §13. P0 identity/history/permissions/journey/model trước content breadth/polish; S7 stable-entry/A11-exit và S8 reconciliation/runtime/independent-review/final-acceptance rõ.
4. **Reuse/remove:** giữ owners/pins/evidence/commerce/review; simplify representation, exclude fixtures/unsupported labels khỏi public, bounded optional news. Historical M1–M5 giữ nguyên.
5. **Evidence:** audit/research/plan, không runtime fix PASS. Human usefulness/learning effectiveness/workload/SLA/WTP **HUMAN VALIDATION PENDING**; không yêu cầu PO cung cấp người thật cho technical scope.

**PRE-M6 PLAN READY FOR PO REVIEW**

**DỪNG. Không implementation trước PO approval.**

**M1–M5 CLOSED**  
**M6/M7 NOT OPENED**
