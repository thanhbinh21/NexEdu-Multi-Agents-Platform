# NextEdu Product Simplification & Reconciliation Plan

> **STATUS: SUPERSEDED FOR PRODUCT DIRECTION (2026-10-10)**  
> **Authority mới:** [`docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md`](../../../docs/product/ROADMAP-CENTRIC-PRODUCT-DIRECTION.md) & [`tasks/audits/roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md`](../roadmap-centric/NEXEDU-ROADMAP-CENTRIC-MASTER-PLAN.md).  
> **Lưu ý:** Kế hoạch tinh giản cũ, hiện đã được thay thế bởi **Roadmap-Centric Product Direction**. Giữ lại làm **HISTORICAL EVIDENCE**.

> **Forward reconciliation — 2026-10-08:** [M6 register](M6-product-optimization-register.md) và M6-1–M6-6 là implementation plans hiện hành theo Cover Note mới. Knowledge/path/Creator/compatibility findings được reuse; selection-only target mở rộng thành editable personal paths. Rebrand/all-catalog population/pending-policy wording bên dưới là historical proposal; source đã có catalogSelection/studyGuide/creatorContent và policy dispatch được verify/finish theo M6 plans. **M6 planning authorized; implementation NOT AUTHORIZED / NOT STARTED; STOP AFTER PLANS.** Historical evidence/acceptance không rewrite.

Ngày audit/research: **2026-10-07**. Trạng thái: **PROPOSAL — READY FOR PO REVIEW**.

Đây là **một master plan duy nhất** cho direction mới trong yêu cầu PO: scope reduction trước M6. Chỉ audit source, research và đề xuất. Không implementation, seed, migration, sửa source/ENV/runtime, commit hoặc mở stage. Tài liệu này không tự cập nhật product authority, không authorize execution và không thay acceptance lịch sử.

**M1–M5 CLOSED trong accepted scope hiện hành; M6/M7 NOT OPENED.** Giữ published versions, history, enrollment/order/certificate/evidence và M5 SAFE-OFF/REJECT/DEFER. Human usefulness, learning effectiveness, reviewer capacity/SLA/WTP: **HUMAN VALIDATION PENDING**.

## 1. Current product problems và căn cứ audit

### 1.1 Authority và giới hạn bằng chứng

- [Master Product Roadmap](../../../docs/roadmap/MASTER-PRODUCT-ROADMAP.md) là authority hiện hành. Closure: [M1 §§15–16](M1-product-commitment-and-platform-responsibility.md), [M2 §18](M2-knowledge-foundation.md), [M3 §17 final PO closure](M3-continuous-learning-journey-and-grounded-personalization.md), [M4 §§19–19.5](M4-creator-ecosystem-with-additive-value.md), [M5 §21](M5-ai-capability-platform.md). Không reopen vì product presentation mới.
- [Pre-M6 plan](PRE-M6-PRODUCT-AUDIT-AND-RECONCILIATION-PLAN.md) là baseline/checkpoint cũ. Các finding runtime/DB ngày 2026-10-06 trong đó chỉ là lịch sử; không dùng để claim state ngày hôm nay.
- Audit này đọc **working-tree source hiện tại**, gồm nhiều thay đổi Pre-M6 chưa commit. Source presence không chứng minh migration đã apply, data đã populate, service đã chạy hoặc E2E PASS. Không query DB, gọi API local hoặc start service trong lượt này.
- Research mới truy cập roadmap.sh bằng Playwright MCP; official/reputable documentation bằng HTTP read trong MCP. Không login/submit vào nguồn ngoài, không sao chép bài học. Không chạy test có mutation hoặc acceptance runtime. Các acceptance bên dưới đều **PLANNED, NOT RUN**.
- Chỉ tạo file plan này; không sửa roadmap, register, baseline trước, ADR hoặc historical artifacts. Nếu được triển khai sau này, direction reconciliation cần ghi forward-looking theo approval mới; historical claims vẫn nguyên bản.

### 1.2 Findings cụ thể từ source

| Finding | Source chuẩn | Ý nghĩa đối với direction mới |
|---|---|---|
| Navbar đưa Lộ trình, Khóa học, Khám phá, Technology, Creator, Community, Support ngang hàng; Home có copy kiến thức nhưng fetch/list Course nổi bật, chưa đưa catalog topic/role lên trước | [navbar](../../../apps/web-client/src/components/shared/shared-navbar.tsx), [Home](../../../apps/web-client/src/app/page.tsx), [Home CTA](../../../apps/web-client/src/components/home/home-auth-actions.tsx) | Quá nhiều hướng cạnh tranh; đổi hierarchy/UI, không thêm capability |
| `/learning-packs` hiện chứa cả catalog paths và “Gói kiến thức bổ sung”; `/dashboard/paths` vẫn là view của dashboard có GoalOnboarding/Foundation/GoalCatalogMembership | [public list](../../../apps/web-client/src/app/learning-packs/page.tsx), [dashboard-content](../../../apps/web-client/src/components/learning/dashboard-content.tsx), [membership](../../../apps/web-client/src/components/learning/goal-catalog-membership.tsx) | Taxonomy kỹ thuật còn lộ ra; catalog membership chỉ đối chiếu pack pin, không phải saved full-path progression |
| Catalog đã có `PlatformLearningPath/Version`, exact pack-version/unit references, sections/modules, prerequisites, aliases, review hash, lifecycle/replacement, optional Course resources | [Course schema](../../../services/course-service/prisma/schema.prisma), [catalog owner](../../../services/course-service/src/catalog/learning-path-catalog.service.ts), [catalog DTO/policy](../../../packages/types/src/learning-path-catalog.ts) | Reuse catalog; Interview là mode/role composition của cùng model, không subsystem riêng |
| Có hai path domain nội bộ: `LearningPath/Version/Item` trước đây thiên Course/skill và `PlatformLearningPath/Version` catalog mới | Course schema; [Learning course-client](../../../services/learning-service/src/lib/course-client.ts) | Không truyền catalog ID vào `GoalPlan.pathVersionId`: field đó đang dùng `/internal/learning-path-versions/:id/snapshot` của domain cũ |
| GoalPlan hiện pin một pack, optional path cũ; enum `FOUNDATION/INTERVIEW/TECHNOLOGY_UPDATE`, nhiều trường timeframe/budget/implementation intention; create đòi pack cùng goal và requirements không rỗng | [GoalPlan schema](../../../services/learning-service/prisma/schema.prisma), [foundation controller](../../../services/learning-service/src/foundation/foundation.controller.ts), [onboarding](../../../apps/web-client/src/components/learning/goal-onboarding.tsx) | Gộp form chưa đủ. Cần additive catalog selection và save cho practice-only; không làm giả requirements/mastery để qua validator |
| Java population source có 16 Units, 4–7 core ideas ở bảng `javaBackendCore`, practice có explanation/source; pack `JAVA_BACKEND_FOUNDATION` có `goalId: FOUNDATION`, `requirements: []`, `targetClaims: []` | [Java content](../../../services/course-service/src/scripts/data/java-backend-foundation.ts), [core ideas](../../../services/course-service/src/scripts/data/java-backend-core.ts), [population helpers](../../../services/course-service/src/scripts/data/pre-m6-learning-path-population.ts) | Có nội dung tái dùng, nhưng chưa đáp ứng saved GoalPlan cũ. Ví dụ Unit đầu chỉ 4 quiz; cần review/bổ sung cho version mới, không rewrite published body |
| Coverage policy chỉ công nhận exact `GOAL_PUBLIC_WEB_API_FOUNDATION v6` đủ O1–O4; nội dung khác là exploration/planned | `deriveCatalogModuleCoverage` trong catalog DTO/policy | Có bài/quiz không tự mở rộng M2 accepted supported-live hoặc xác nhận toàn role |
| Course mutable authoring dùng Chapter/Lesson; publish thành SectionVersion/LessonVersion, CoursePromise và CompletionPolicy | [Course version publisher](../../../services/course-service/src/course/course-version.service.ts), [shared contracts](../../../packages/types/src/phase2.ts), [Studio create](<../../../apps/web-client/src/app/(instructor)/instructor/courses/create/page.tsx>) | Một chapter/section và một video vẫn reuse Course aggregate; user không cần quản lý các tầng này |
| `CONTENT_ONLY` hiện bị từ chối nếu giá > 0; default free mới có thể chọn content-only | `buildPublishedSnapshot` trong publisher | Paid single-video không assessment là domain conflict thực sự, không phải copy change |
| `supportPromise` có sẵn; Course Q&A create hiện chỉ kiểm active enrollment, chưa gate bằng promise; tạo notification đến Creator | [promise validator](../../../services/course-service/src/course/course-version.validator.ts), [Learning Q&A](../../../services/learning-service/src/learning/learning.controller.ts), `createQuestion` | Hide nút không chặn nghĩa vụ/notification qua API; cần policy áp dụng riêng version mới, bảo toàn thread/quyền legacy |
| Completion reconciler tạo certificate khi decision COMPLETED, không thấy gate riêng cho content-only mới trong flow đã đọc | [completion service](../../../services/learning-service/src/learning/completion.service.ts), [evaluator](../../../services/learning-service/src/learning/completion-evaluator.ts) | New content engagement cần tách certificate eligibility; không nới policy cũ hoặc dùng watch/quiz làm mastery |
| Media đã authorise Course content theo exact pinned version; Course schema chưa có resource manifest riêng cho bundle tips/files/source | [Media attachment authorisation](../../../services/media-service/src/media/course-attachment-authorization.service.ts), [Course internal](../../../services/course-service/src/internal/internal.controller.ts) | Reuse delivery, thêm immutable resource binding; tên “attachment” không chứng minh generic file resources đã đủ end-to-end |
| Discovery v2 có PATH/TECHNOLOGY ngoài COURSE/PACK/UNIT/CREATOR; return intent có allowlist route/query/version | [discovery DTO](../../../packages/types/src/public-discovery.ts), [discovery v2](../../../services/course-service/src/discovery/public-discovery-v2.service.ts), [return intent](../../../packages/types/src/return-intent.ts) | Reuse lexical search; đổi grouping/ranking/labels và allowlist bounded, không vector/RAG |
| Demo manifest ghi stable Course/version/identity, free và paid có sẵn trong development fixtures | [demo manifest](../../../scripts/fixtures/pre-m6-demo-manifest.json), [demo population](../../../scripts/seed/pre-m6-demo.mjs) | Không reseed toàn bộ, không đổi ID/email/history vì branding; source manifest không chứng minh live DB hay real sales |

**Over-engineering ở public surface:** chọn Goal rồi chọn Pack rồi tìm catalog; Section/Chapter/Lesson cho một video; timeframe/budget/obstacle ở bước bắt đầu; dashboard nhiều metrics/capability panels; kiến thức cùng loại xuất hiện thành Path/Pack/Unit hits tách biệt. Các policy version, pin, audit hash, grading và payment ownership là bảo vệ contract cần giữ, không phải complexity nên xóa.

## 2. Target simplified product model

Public brand dùng **NextEdu**; wordmark có thể trình bày **NEXT Edu**. Đây là tên cùng một sản phẩm, không tạo thêm “NextEdu Academy” hoặc brand phụ. Nội bộ tiếp tục `nexedu`, Course/GoalPlan/Pack và các ID hiện có.

Sản phẩm có hai giá trị học chính trong **Lộ trình học**:

1. **Học/ôn kiến thức:** chọn topic, học phần quan trọng, tự kiểm tra và biết nguồn/prompt để học sâu.
2. **Luyện phỏng vấn:** chọn role, ôn các nhóm kỹ năng theo hierarchy và luyện giải thích/tradeoff. Không mock interview service, interview scoring hay cam kết interview-pass/job-ready/mastery.

**Creator content** là proposition bổ sung: học cách áp dụng qua trải nghiệm thực tế, một video theo một chủ đề, tips và resources. Không bắt mua để mở core knowledge/quiz/source/prompt; Creator content không tự thay kiến thức do platform quản lý.

Lựa chọn kỹ thuật so sánh:

| Cách làm | Value/complexity | Disposition |
|---|---|---|
| Đổi label/UI trên source hiện có | Nhanh, nhưng không giải quyết catalog pin, claimless save, paid completion, Q&A permission | Là bước đầu; không đủ toàn target |
| Reuse owners + UI simplification + additive snapshot/policy hữu hạn | Giữ contracts, xử lý đúng gap domain; không thêm service | **Chọn cho plan duy nhất này** |
| Domain mới cho Interview/CreatorVideo/Support, thay Course và GoalPlan | Duplicate version/access/history, migration lớn, ít user value | **Bỏ** |

## 3. Before → After concept mapping

| Before | After public | Internal/data disposition | Loại |
|---|---|---|---|
| NexEdu / NexEdu Academy | NextEdu; wordmark NEXT Edu | Internal identifiers, deployment/database/history giữ nguyên | UI simplification |
| Foundation / Goal Pack / Learning Pack | Kiến thức của module trong Lộ trình học | GoalLearningPackVersion/LearningUnit và authority metadata giữ | Hide + reuse |
| Learning Path catalog + “Lộ trình của tôi” + Personalization | Một Lộ trình học: chọn nhu cầu, xem/lưu/tiếp tục | Catalog definition ở Course; selection/progression ở Learning | UI + additive |
| FOUNDATION / INTERVIEW / TECHNOLOGY_UPDATE onboarding | Học/ôn kiến thức / Luyện phỏng vấn | `TECHNOLOGY_UPDATE` chỉ legacy; topic/role không ép đổi pack goalId | UI + domain |
| Course-based LearningPath vs platform catalog | Một tên public Lộ trình học | Hai domain internal tiếp tục compatibility, không gộp FK/IDs | Keep compatibility |
| Path → Section → Module → Pack → Unit | Topic/role → nhóm kỹ năng nếu cần → module | Section chỉ heading; Pack/Unit là exact refs; không thêm lesson taxonomy | Simplify |
| Skill gap/mastery/recommendation subsystem public | “Tiếp theo”, “Nên ôn lại”, lý do ngắn | Evidence policy giữ; chỉ recommendation cần cho selection đang active | Hide + reuse |
| Course → Chapter → Lesson authoring | Nội dung Creator: một chủ đề, một video, tips/resources | One Chapter/Section + one Lesson/Version cho new single-video | UI + additive |
| Khóa học nổi bật theo chapter/duration | Nội dung Creator theo vấn đề, góc nhìn, tài liệu | Course ID/version/enrollment/order giữ | UI simplification |
| Enrollment tự cho quyền hỏi Creator | “Không có hỗ trợ riêng” hoặc quyền được công bố | New explicit versioned support policy; legacy behavior tách | Domain + compatibility |
| Video completion/certificate public prominence | “Đã xem/đã ôn” với nội dung mới | Không mastery; certificate mới mặc định off; certificate cũ giữ | Domain + additive |
| M4 project/review/revision/contribution packs là hướng ngang hàng | Truy cập theo lịch sử/ngữ cảnh; không new-user default | Không delete task/review/thread/rights/recovery APIs | Hide + compatibility |
| Technology/Community/Support là top-level hướng chính | Tiện ích secondary | Giữ route/state/moderation/support obligations | UI simplification |

## 4. Public IA/navigation và branding

### 4.1 IA tối thiểu

- **Public navigation:** Lộ trình học, Nội dung Creator; ô tìm kiếm/icon Khám phá. Community/Technology/Help ở menu “Thêm” hoặc footer. Brand dẫn Home. Login/account/Studio giữ role-aware.
- **Lộ trình học:** dùng `/learning-packs` làm canonical surface trong scope này, đổi tên UI thay vì bắt buộc rename URL. Guest browse topic/role/detail/core được phép theo access hiện tại. Sau login, cùng surface có selection và saved learning; `/dashboard/paths` thành alias/entry vào cùng experience, không một taxonomy khác.
- **Dashboard:** Đang học → Tiếp theo → Nội dung & lịch sử của tôi. Các route courses/activity/orders/certificates/qa/support vẫn truy cập qua nhóm thứ cấp và deep links. Certificate không bị xóa; chỉ giảm prominence.
- **Creator marketplace:** reuse `/courses`, label “Nội dung Creator”; `/instructors` là profile/directory phụ. Studio giữ `/studio` và instructor routes, same account ID/eligibility.
- **Secondary:** `/community`, `/technology`, `/support`, `/help`; không thêm feed/social/workflow mới. Admin/editorial vẫn nhìn terminology/authority kỹ thuật cần thiết.

Không cần URL đẹp mới để đổi brand. Nếu sau này PO chọn `/learning-paths`, chỉ thêm alias/redirect một chiều, preserve query/pin/returnTo; không trộn việc đó vào mandatory scope hiện tại.

### 4.2 Home hierarchy/CTA

Thứ tự: hero “Học theo lộ trình NEXT Edu” → selector Học/ôn hoặc Luyện phỏng vấn + topic/role → paths có nội dung khả dụng → “Học kinh nghiệm thực tế từ Creator” + content cards → secondary links/footer.

Hero có một CTA chính **Chọn lộ trình học**, một link phụ **Khám phá nội dung Creator**. Path card CTA tiếp tục đúng selection/module, không login generic làm mất intent. Creator card trình bày chủ đề, tác giả, tài liệu, Free/Paid và support summary; không số chapter như value metric. Không filler highlights, stats giả hoặc CTA Community/Technology ngang hero.

### 4.3 Branding boundary

Thay visible text/alt/aria, root metadata/page title/OG, navbar/footer/auth/Studio/dashboard/support copy và logo wordmark nếu chứa tên. Reuse mark SVG/component/token hiện có; không redesign identity. Public template email tương lai có tên brand thì đổi copy, không sender/domain credential. Published body, promise, old receipts, certificate title/issuer snapshot, approval/historical evidence không global-replace. Có thể hiển thị current shell NextEdu quanh historical snapshot NexEdu với provenance rõ.

Không rename service/database, Prisma maps, Kafka topics, package scopes, ENV keys, cookie/localStorage keys, provider asset paths, OAuth origins, domains hoặc internal `nexedu.invalid`. Không đổi callback/payment config vì branding. [UI identity](../../../apps/web-client/src/app/globals.css), [component config](../../../apps/web-client/components.json), AppShell/PageHeader/Button/EmptyState tiếp tục reuse; không framework/theme migration.

## 5. Learning Path / Interview Path model và taxonomy

### 5.1 Selection và saved path

Trong cùng Lộ trình học: chọn **mode → topic/role → mức hiện tại hoặc focus nếu cần → Xem/Lưu lộ trình**. Mức hiện tại là self-report để chọn điểm bắt đầu, không proficiency proof. Không bắt chọn timeframe, weekly budget, obstacle/action, Foundation, Pack hoặc version kỹ thuật. Version chỉ xuất hiện trong lịch sử/replacement hoặc khi cần xác nhận thay đổi.

Course sở hữu immutable catalog composition. Learning lưu một active selection trên GoalPlan, kế thừa concurrency/idempotency/history transition hiện có. Selection snapshot đề xuất gồm `catalogVersionId`, mode `KNOWLEDGE/INTERVIEW`, topic hoặc role key, optional focus/experience, ordered module keys và exact Unit/pack refs lấy từ Course. Snapshot do owner resolve, không tin arbitrary client composition.

**Additive cần thiết:** nullable `GoalPlan.catalogSelection` JSON có schemaVersion + composition hash + exact refs; response thêm field optional cùng tên. Không reuse `pathVersionId` cũ cho platform catalog. Không tạo LearnerInterviewPath table/service. Module-level attempt hiện có giữ exact `packVersionId/unitId/practiceKey`; GoalPlan catalogue không ép tất cả vào một pack pin.

API save mở nhánh request mới cho catalog selection, tách khỏi legacy pack/path request; reject request trộn hai authority. `goalId` legacy có thể reflect mode nhưng catalog branch không dùng same-goal pack constraint để buộc FOUNDATION Units đổi thành INTERVIEW. Null catalogSelection tiếp tục xử lý v1 nguyên trạng.

Claimless modules được lưu **self-practice plan**, requirements trống hợp lệ riêng nhánh mới; không gọi claim-based placement để biến trống thành VERIFIED. GoalPlan cũ và O1–O4 vẫn giữ requirement snapshot/hash/producer policy. Catalog progress là “đã xem/đã tự kiểm tra/còn nội dung”, không course completion hoặc knowledge mastery.

Recommendation deterministic: resume unfinished current module; sau đó module tiếp theo có content và prerequisite phù hợp; self-report focus có thể đưa section lên trước với lý do. Không hard-block việc ôn bằng prerequisite graph; phân biệt prerequisite advice và access policy. Với node chỉ có external source: hiển thị “Tham khảo ngoài NextEdu”, không “Bắt đầu quiz” giả. `PLANNED/UNAVAILABLE` không nextAction actionable.

Update catalog không tự repin. Đổi mode/topic/focus hoặc chọn replacement tạo selection mới theo explicit confirmation/CAS; prior plan vào history. Resume old version chỉ khi lifecycle cho phép. Withdrawn giữ notice/reason/reference, không body bị thu hồi; missing version trả unavailable, không fallback latest ngầm.

### 5.2 Taxonomy research-backed, không coverage promise

roadmap.sh phân biệt **role-based** và **skill-based**; NextEdu dùng cùng nguyên tắc để tránh Java vừa role vừa topic không rõ. Topic reusable; role chỉ là selection + thứ tự các topic/module. Tool cụ thể là example/optional focus, không một path mới cho mọi framework.

| Topic key/nhãn đề xuất | Nhóm module cốt lõi | Reuse ban đầu |
|---|---|---|
| `java` — Java | Types/control; object/equality; collections/generics; exceptions; concurrency overview khi có content | JAVA_TYPES_CONTROL, JAVA_OBJECT_COLLECTIONS, JAVA_EXCEPTIONS; không claim concurrency đã có |
| `web-frontend` — Web/Frontend | HTML/CSS/accessibility; JS state/async; HTTP/UI; framework state; testing/performance | O1–O4 exact v6 + JavaScript/HTTP sources; HTML/CSS/React content còn cần authoring |
| `backend` — Backend | Request/API contract; validation/errors; auth/ownership; persistence; testing; delivery/reliability | Java HTTP/validation/security/JPA/testing/deploy Units, gắn language context |
| `database` — Database/SQL | Modeling/constraints; joins; transactions/isolation; indexes/query plans; concurrency | SQL Units hiện có + PostgreSQL reference; không mọi DB engine |
| `api-auth` — API & Auth | HTTP semantics; contracts; authentication vs authorization; session/token; retry/idempotency | O1–O4, Java HTTP/security; OWASP/RFC |
| `system-design` — System Design | Requirements/constraints; latency/throughput; data/cache; reliability; consistency; tradeoff explanation | Distributed/operations subset và sources; không complete large-scale design coverage |
| `microservices` — Microservices | Boundaries; sync vs async; idempotency; outbox; failure/recovery; observability | Distributed communication Units; không course về mọi infrastructure |
| `devops` — DevOps | Linux/network; Git; container; CI/CD; deployment/config; observability; orchestration optional | Git/Docker/operations subset; Kubernetes chỉ nguồn khi thiếu core module |
| `testing` — Testing | Unit/integration; boundary cases; contracts; E2E/recovery | Java testing Unit, references; topic shared |

Git/programming prerequisites là bridge/module reusable, không phải hai flagship path mới. Không cần khai trương tất cả taxonomy cùng lúc.

| Role | Skill hierarchy rút gọn, mỗi node dùng cùng knowledge model |
|---|---|
| Full Stack | Frontend → Backend → Database → API/Auth → Testing → Deployment. Git/HTTP là bridge; System Design nâng cao tùy chọn |
| Backend | Language fundamentals → API/Auth → Database/persistence → Testing → Reliability/Microservices → Deployment/observability |
| Frontend | HTML/CSS/accessibility → JavaScript/TypeScript fundamentals → UI/state/async → API/Auth integration → Testing/performance → Deployment |
| Java Backend | Java → HTTP/API → Spring DI/MVC/validation → SQL/JPA/transactions → Testing/security → Delivery/distributed basics |
| DevOps | Linux/network → Git/scripting → Containers → CI/CD → Deployment/config → Observability/recovery; Kubernetes/IaC chỉ optional có nguồn |

Đây là hierarchy kiến thức để ôn, không syllabus nghề đầy đủ. roadmap.sh Full Stack đang ưu tiên React/Node và có project/checkpoints; NextEdu không biến lựa chọn đó thành bắt buộc, không copy project chain, AI tutor hoặc job-ready language. Java Backend compose Java + backend + Spring; không nhân bản toàn bộ câu hỏi thành interview bank khác.

**Coverage trước M6:** giữ exact O1–O4 v6 supported-live; reuse Java Backend hiện có như exploration tự luyện có nguồn. Role Java Backend là representative end-to-end đầu tiên vì content overlap cao. Các role khác có outline + links + available nodes rõ; chỉ cho lưu tiếp tục khi thật sự có module actionable. Không claim full Full Stack/DevOps support để lấp grid marketing.

### 5.3 Research đã truy cập ngày 2026-10-07

| Nguồn | Kết quả và cách dùng |
|---|---|
| [roadmap.sh](https://roadmap.sh/) | Đọc live role/skill catalog; taxonomy inspiration, không NextEdu authority |
| [Packs](https://roadmap.sh/packs) | Đọc live Git/JS/CSS/HTML/Internet/Node CLI listings; topic có mục tiêu nhỏ, nguồn học sâu. Không bê số lessons/projects, AI tutor hay content |
| [Full Stack](https://roadmap.sh/full-stack), [Backend](https://roadmap.sh/backend), [Frontend](https://roadmap.sh/frontend), [Java](https://roadmap.sh/java), [DevOps](https://roadmap.sh/devops), [System Design](https://roadmap.sh/system-design) | Đọc body/roadmap nodes live; rút hierarchy ở trên. Cắt AI/Agent/RAG và advanced tool catalog khỏi đề xuất |
| [SQL](https://roadmap.sh/sql), [Spring Boot](https://roadmap.sh/spring-boot) | HTTP 200/title verified; dùng supplementary entry points, không claim đã review sâu mọi node |
| [Dev.java Learn](https://dev.java/learn/), [JLS SE25 types](https://docs.oracle.com/javase/specs/jls/se25/html/jls-4.html) | HTTP 200, đọc headings/structure; official basis cho language vs API/JVM. Giữ content-version reference SE25 hiện có, không tự upgrade corpus lên latest JDK |
| [MDN Web](https://developer.mozilla.org/en-US/docs/Learn_web_development), [RFC 9110](https://www.rfc-editor.org/rfc/rfc9110) | HTTP 200, headings/structure; Web fundamentals/HTTP semantics, không NextEdu beginner-to-expert claim |
| [Spring Boot reference](https://docs.spring.io/spring-boot/reference/), [PostgreSQL 18 tutorial](https://www.postgresql.org/docs/18/tutorial.html), [Isolation](https://www.postgresql.org/docs/18/transaction-iso.html) | HTTP 200; official deeper references. Living Spring docs cần pin supported version khi authoring, không coi URL latest là snapshot |
| [Docker](https://docs.docker.com/get-started/), [Kubernetes concepts](https://kubernetes.io/docs/concepts/) | HTTP 200; container/delivery hierarchy và optional orchestration, không deployment lab scope |
| [AWS Builders Library](https://aws.amazon.com/builders-library/), [Idempotent retries](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/), [OWASP Authentication](https://cheatsheetseries.owasp.org/cheatsheets/Authentication_Cheat_Sheet.html) | HTTP 200; reputable tradeoff/reliability/security reference; không đưa cloud operation vào task |

Official HTTP checks xác nhận nguồn và structure, **không full editorial review nội dung**. Publication sau này phải verify locator/assertion/version/license của từng module. Không scrape/import cả roadmap, diagram, lesson bank hoặc archive; viết lời giải độc lập, link/attribution. Không coi open access là giấy phép copy.

## 6. Knowledge module/content/quiz/source/prompt model

Public module đủ nhỏ để đọc/ôn trong một phiên; khoảng **4–7 core ideas**, không 4–7 chương lý thuyết. Path/role có bao nhiêu module tùy scope; không ép 4–7 cho toàn role.

| Field public | Rule | Reuse/additive |
|---|---|---|
| Title + câu hỏi/module outcome | Một vấn đề rõ, prerequisite ngắn | title/summary/prerequisiteKeys |
| Core ideas | 4–7 ý, mỗi ý một đoạn ngắn; giải thích cần để làm quiz | Reuse mentalModel; typed `studyGuide.coreIdeas` additive cho new Unit khi cần |
| Example + misconception | 1–2 example/trap có ngữ cảnh, optional tradeoff nhỏ | examples/misconceptions/counterexamples/workedExample |
| Quiz | 5–10 câu/module; >10 phải có editorial reason, ưu tiên tách module thay nhồi | practiceItems hiện có; không new assessment subsystem |
| Lời giải | Expected answer + vì sao đúng/sai, source locator; không chỉ đánh dấu đáp án | expectedAnswer/acceptedAnswers/explanation/feedback |
| Sources | 1–3 nguồn chính cho module, exact URI/owner/version/locator/review date/use basis | sourceReferences/learnMore có sẵn |
| Prompt học sâu | 1–2 mẫu copy thủ công, module-specific; yêu cầu giải thích/đối chiếu nguồn/luyện thêm | Optional `studyGuide.deepStudyPrompts`; không provider call |
| Status/availability | “Có nội dung tự luyện”, “Có hỗ trợ trong phạm vi…”, “Tham khảo ngoài”, “Chưa có nội dung” | Coverage authority và content availability tách; không đổi enum cũ ngầm |

New `LearningUnit.studyGuide` nullable JSON versioned là payload nhỏ cho coreIdeas/prompt có cấu trúc nếu content hiện lưu text không đủ. Legacy null render mentalModel/practice/source hiện có; không chạy parse heuristic rồi overwrite published Units. Prompt có thể render deterministic từ template + title/sources cho legacy; không persist vào old version. Prompt explicit do editor viết là snapshot của version mới.

Ví dụ prompt độc lập: “Giúp tôi ôn transaction isolation. Hỏi từng tình huống ngắn, chờ câu trả lời rồi giải thích tradeoff; đối chiếu PostgreSQL 18 mục 13.2 và nói rõ chỗ phụ thuộc DB engine. Đây là tự luyện, không đánh giá mastery.” User copy sang ChatGPT; không gửi history/PII tự động, không cần ChatGPT login/API trong NextEdu.

Quiz dùng foundation/self-practice owner flow hiện có; deterministic feedback khi câu có answer phù hợp, câu mở là self-check theo rubric/explanation. Current schema nhận `selfReportedCorrect`: vẫn phải label là self-report, không authority. Nếu UI muốn score objective từ lựa chọn thì tính/validate đáp án trong owner branch practice; không nâng thành AssessmentAttempt/evidence producer.

Lượt luyện giữ user/plan/module/Unit/pack version/practiceKey/idempotency, không chỉ question title. Reading, prompt-copy, self-check, Creator purchase, Community answer không VERIFIED/mastery, không grade/regrade/certificate trigger. ADR-008/014/015 giữ grading/evidence purpose của assessment/formal retrieval cũ. Không yêu cầu delayed recall/project/reviewer để dùng default knowledge/role path.

## 7. Creator single-video content model

### 7.1 Public và authoring

Một nội dung mới gồm **chủ đề cụ thể + một video chính + description/tóm tắt + tips/kinh nghiệm + resources/files/code/links + sources nếu có + Free/Paid + support summary**. Value thể hiện vấn đề giải quyết, kinh nghiệm của tác giả và tài liệu; không chapter count.

Studio default form: thông tin chủ đề → video → tips/resources → access/support disclosure → preview/publish. Các field CoursePromise bắt buộc hiện có được lấy từ scope/audience/prerequisite/video duration/usage summary trong form ngắn và kiểm tại publisher; không fabricated learning outcomes để qua validation. Advanced curriculum editor không là entry mặc định. New multi-section nằm ngoài pass này; legacy editor còn dùng khi cần maintain compatibility.

Reconciliation: Course tiếp tục commercial/content owner. New draft được đánh dấu `SINGLE_VIDEO`; owner tạo một Chapter/Section và một Lesson/Version dưới cùng aggregate, hide containers khỏi creator/consumer UI. Server đảm bảo đúng một primary VIDEO, không inferred format chỉ từ `totalLessons === 1` của historical course. Stable section/lesson keys giữ qua retry; không append duplicate khi mất response.

Description reuse Course/version; tips có thể reuse Lesson.content nhưng structured resources/policy cần snapshot riêng. Đề xuất nullable `authoringDraft.creatorContent` và immutable `CourseVersion.creatorContent` JSON, cùng schemaVersion, gồm format, primary lesson stable key, tips, resource manifest, sources và explicit support policy. Old version null là legacy, không guessed/migrated single-video.

Resource item có stable key/title/kind/description, URI hoặc canonical Media asset ID, license/rights nếu cần. Không signed URL trong durable snapshot. Course sở hữu binding/rights/version; Media sở hữu upload/storage/delivery; Learning kiểm entitlement. Resource bundle phải nằm trong publish fingerprint, validation và exact-version DTO; đổi tips/files/video tạo draft/version mới qua sole publish command, không sửa published JSON in place.

External resources: chỉ safe HTTP(S), không javascript/data/file URL; private paid file không public qua copy-link. File delivery reuse Media COURSE_CONTENT với pinned resource membership; internal Course reference lookup phải bao gồm manifest tài nguyên mới, vì lookup video hiện hữu chưa đủ. Unknown owner/source/provenance fail closed theo media rules. Paid content không dùng public external video URL như access control; giữ readiness/canonical delivery policy hiện có, không mở provider mới.

### 7.2 Completion/certificate conflict và đề xuất nhỏ nhất

**Phải resolve trước paid single-video:** current `CONTENT_ONLY` free-only khác target Paid video/resources không assessment. Không thêm quiz giả để qua publisher, không sửa old required assessments.

Đề xuất additive **completion policy schemaVersion mới cho SINGLE_VIDEO**: cho content-only ở Free hoặc Paid, phân biệt consumption status với educational outcome; `certificateEligible: false` mặc định cho new single-video. Course publish validator/policy fingerprint và Learning completion/certificate consumers phải cùng hiểu policy version mới. Old schemaVersion/field-absent dispatch giữ semantics/evaluator/issuance cũ.

Video resume/watch/acknowledge giữ current source-specific rules; UI nói “đã xem/đã hoàn tất nội dung”, không VERIFIED/mastery. Certificate issuance phải gate trước khi tạo/supersede certificate, không revoke historical certificate khi gặp policy mới. Do schema-v1 chưa khai báo eligibility, không default false cho toàn corpus. Không thêm badge/certificate system cho một video.

Paid publication/purchase mới vẫn off nếu commercial authorization hiện không cho phép. Có thể hoàn thiện model/validator và test bằng development scenario sau authorization implementation; không tự triển khai paid sale, provider-money hoặc payout.

## 8. Free vs Paid support/access rule

| Offer/version mới | Video/tips/resources | Dedicated Creator Q&A/support | Public disclosure |
|---|---|---|---|
| Free SINGLE_VIDEO | Theo free access hiện có; account khi cần lưu/private asset grant | **NONE mặc định** | “Miễn phí; không bao gồm hỏi đáp/hỗ trợ riêng từ Creator” |
| Paid SINGLE_VIDEO, không support | Khi có active exact-version entitlement | **NONE**, không tự cấp từ price/enrollment | “Video và tài liệu; không bao gồm hỗ trợ riêng” |
| Paid có explicit included support | Theo entitlement | Chỉ channel/type/time/limits công bố và thực thi | Phải thấy trước purchase; chưa authorize activation trong pass này |
| Legacy version, policy mới absent | Giữ quyền/mô hình đã cấp | Giữ threads và behavior/obligations cũ; không claim unlimited SLA | Tách “Trao đổi khóa học” khỏi guarantee; lịch sử promise không overwrite |

`CourseSupportPromise` đã có `hasDirectSupport/supportedTypes/expectedResponseWindowHours/supportTermsSummary/exclusions`: reuse cho description. New explicit policy phân biệt `NONE/INCLUDED`; Free new không publish INCLUDED trong default scope. Paid INCLUDED cần terms có phạm vi, expiry/duration và limit nếu quảng bá; field bổ sung chỉ khi chuẩn bị activation có authorization riêng. **Không capacity/admission/SLA engine trong scope reduction này.**

Backend Q&A create/answer access dùng enrollment exact version + new support policy; **price/enrollment alone không đủ** cho version mới. Với NONE, không tạo dedicated Creator question/notification, dù gọi API trực tiếp. Community chung vẫn posting/moderation bình thường, volunteer discussion không support entitlement và không auto ping/assign Creator. Auth Support ticket cho lỗi access/order/platform vẫn tồn tại; không redirect người mua mất entitlement vào Community để né nghĩa vụ.

Old Course Q&A đọc/answer/moderation tiếp tục context/ownership; không xoá thread, không strip quyền người đã được cấp. Policy mới chỉ áp dụng version mới explicit; absent/null phải dispatch legacy. Outage owner policy trả unavailable/retry, không auto allow, không hiểu thành purchase không support.

Order snapshot đã pin CourseVersion theo ADR-007; support bundle version immutable là basis của entitlement. Nếu policy thay đổi khi checkout đang pending, owner xác nhận đúng offer/version, không lấy latest khi fulfill. Refund/revocation suspend new private access/support theo contract hiện có; history vẫn đọc theo privacy policy. Không thay signature/outbox/idempotency/payment return trust boundary.

## 9. Legacy compatibility / migration strategy

Strategy là **additive, forward-only publication**, không conversion job toàn corpus.

1. Inventory consumers trước mọi deprecation: catalog/search/Home/Studio, lesson/player/media, assessment, enrollment/order/refund, completion/certificate, notifications, support, return intent, demo/tests. Distinguish free/paid, active/pinned/draft, supported v6/claimless contributions. Audit implementation sau này lấy counts bằng read-only owner queries; plan này không có fresh counts.
2. Add nullable fields và optional DTO branches; no rename/drop/squash historical migrations. Old clients/old records tiếp tục v1; new consumer hiểu both. Không đánh dấu existing single-lesson course là format mới chỉ vì shape giống.
3. New content/catalog publish theo new policy; old published snapshots giữ hash/IDs. Nếu muốn revised knowledge body/quiz/brand trong body thì author draft/version mới và review; không UPDATE version cũ.
4. Public projection có thể merge/hide taxonomy hoặc giảm prominence, nhưng owned library/history/deep link luôn tìm được theo access/lifecycle. “Read-only legacy” chỉ default experience, không khóa owner sửa draft/lifecycle/correction hợp lệ hoặc tước quyền học đã có.
5. Map old labels/topic aliases ở presentation; exact membership chỉ dựa version refs. Không remap attempts sang role/path khác, không backfill requirement hash/goal ID, không auto transfer progress nhờ cùng conceptKey/title.
6. Catalog legacy chỉ có pack pin không được giả định từng lưu full path. Show “Lộ trình trước đây” hoặc suggested matching path riêng; muốn full catalog selection thì user xác nhận selection mới. Hai paths chứa cùng pack không đủ căn cứ tự chọn một.
7. Preserve retired version access nếu policy cho phép; withdrawn/missing giữ notice/history/recovery. Không rehost resource thiếu rights hoặc silently substitute latest.
8. Rollback tắt new authoring/exposure, restore projection labels; không delete new published versions/selections hoặc rewind events. Old dispatch và snapshots vẫn readable.

**Tuyệt đối không destructive:** CourseVersion/SectionVersion/LessonVersion/published Unit/pack/catalog body; stable keys/content/review hashes; enrollment pins; order/revenue/refund snapshots; assessment producer/attempt/grade; completion decision/certificate; GoalPlan/history/events; M1–M5 evidence/approval; private resource provenance. Branding không justify ID/storage/domain migration.

## 10. Search / Dashboard / Home / Community impacts

| Surface | Thay đổi cần làm | Giữ nguyên / giảm scope |
|---|---|---|
| Search/Discovery | Group **Lộ trình & module** trước, **Nội dung Creator** sau; topic/role/mode dùng validated taxonomy; legacy PACK/UNIT đưa vào module/group, dedup presentation theo exact refs; PATH hit preserve version | Reuse discovery v2/lexical; không sửa v1 kinds. Không dedup attempt/history; standalone contribution không tự trở thành platform module. TECHNOLOGY/CREATOR profiles secondary |
| Search availability | Phân biệt có local core/quiz, external-only, planned, unavailable, partial owner failure; mode filter trước pagination/count | Không filter client sau paginate làm total/empty sai; không auto new kind “INTERVIEW” |
| Dashboard | One active learning selection, một next action hữu ích; lịch sử/nội dung Creator của tôi phía sau | Reuse partial failure/stale-source handling. Empty khác failed. Không total-hours/chapter/certificate metrics chiếm focus |
| Home | Path selector/catalog first, Creator second; coverage truthful và hai propositions rõ | Không catalogue grid giả cho role chưa có nội dung; không đa hero CTA |
| Studio | Single-video new authoring, condensed promise, tips/resources/access summary | Legacy advanced editor/history/rights/moderation/recovery giữ. Course-free contribution editor/admin tools hide khỏi default, không delete |
| Learn page | Module: core ideas → quiz/explanation → source/prompt. Creator: video → tips/resources → optional entitled support | Reuse unit/player, version/pin/lifecycle notices. Không platform quizzes bắt buộc cho Creator video mới |
| Community | General voluntary discussion secondary; context module/content optional | Không dedicated support mặc định cho free, không fake engagement/follower workload, không convert answers thành evidence |
| Technology | Giảm prominence, link nếu liên quan hoặc qua secondary | Existing ingestion/retention giữ; không thêm source, archive rewrite hoặc pipeline refactor chỉ vì IA |
| Support/payment | Access/order issue recovery tiếp tục canonical owner | Không mở production checkout/refund/payout hoặc paid-service capacity |
| Return intent | Preserve mode/topic/role/focus/catalog version/Unit/resource version qua login/retry; validate enums/length/allowed query và nested origin | Reuse single same-origin allowlist. Không arbitrary URL, không secrets in URL, không generic dashboard redirect làm mất selection |

Creator optional resource từ path phải giữ return vào **same selection/module/version**, không tự thay active GoalPlan hoặc purchase gate của core. Same-ID Creator/learner switch không làm mất lịch sử. Public query mới phải đồng bộ return-intent tests, server parser, BFF và UI links; existing versionId/catalogVersion/resourceVersionId nghĩa cũ giữ nguyên.

## 11. Data / seed / demo impacts

Không populate bất cứ dữ liệu nào trong audit này. Khi implementation/data population được authorize riêng:

- Reuse manifests/core content và stable IDs hiện có; source chưa đủ để claim live DB shape/count. Kiểm read-only actual dependencies trước mutation.
- Nhóm programming/Git/HTTP bridge thành module reference thay flagship taxonomy trùng. Topic-role mappings là metadata/composition của new catalog versions, không rewrite old pack goalId hoặc historical path.
- Java Units 4–7 ideas hiện có reuse; review quiz thiếu so với 5–10 và thêm prompt/source locator ở version mới. Không tăng câu hỏi bằng duplicates, không flatten O1–O4 v6 accepted body cho vừa template.
- New role representative Java Backend compose exact existing Units + available nodes, không clone interview question bank. Full Stack/Frontend/DevOps chỉ publish actionable supported subset hoặc external-only outline rõ; không pretend full path seeded.
- Existing multi-section demo Course/version/enrollment/order/certificates không convert. New development demo tối thiểu: một Free single-video, một Paid preview/content model với commercial operation OFF, một catalog selection, một legacy continuation. Không seed paid-support promise active trước authorization riêng.
- Demo labels/projection có thể đổi brand; identity IDs/emails (`*.test`), manifests/checkpoints/hash và previously published copy giữ. Không create lại Creator account hoặc application history.
- Demo mới idempotent, bounded, có ownership marker và cleanup chỉ unreferenced disposable draft/runtime data. Published demo/version đã có reference phải preserve lifecycle/history, không delete chỉ để sạch catalog.
- Giữ fixture suppression ở public discovery theo current policy; owned historical fixture vẫn truy cập đúng permissions. Không xóa toàn “M3/M4/NexEdu” rows bằng name matching.
- Không tạo giả học viên, đánh giá, support workload, WTP hay production sales. Development scenario được label **TECHNICAL/DEVELOPMENT EVIDENCE**; human evidence pending.

## 12. Affected services/schema/API/UI và phân loại change

Tên field/API dưới đây là **proposed contract**, chưa tồn tại/chưa chạy. Ưu tiên bổ sung trên owner hiện hữu, không service mới.

| Owner | UI simplification | Domain change | Additive schema/API nhỏ nhất | Compatibility/data |
|---|---|---|---|---|
| Web client | Brand, Home/nav, one path surface, onboarding, dashboard, Studio/content detail, quiz/source/prompt | UI phản ánh consumption vs evidence/support | Optional DTO consumption; query mode/role/focus allowlist; BFF retain ApiResponse | Keep routes/deep links and public v1 labels via adapter; preserve account intent |
| Course/catalog | Hide Pack/Section vocabulary, topic/role metadata | Role is same catalog composition, authority unchanged | Optional classification in versioned catalog metadata (validated JSON composition); DTO mode/topic/role availability; protected internal exact platform-catalog snapshot lookup | Existing versions absent metadata render legacy; new catalog publication only |
| Course/knowledge | Short module rendering | Practice-only content, no claim promotion | Optional LearningUnit.studyGuide JSON; publisher/DTO read fallback; new versions contain coreIdeas/prompts | Legacy Units unchanged; reviewed population only |
| Learning/GoalPlan | Saved selection/next/history via same surface | Catalog practice-only branch, mode independent of pack goal; progression != mastery | GoalPlan.catalogSelection nullable JSON; extend `POST api/goal-plans` with mutually exclusive catalog input; current/history/resume and journey DTO additive, CAS/idempotency retained | `pathVersionId` old domain untouched; pack version-bound attempts retained |
| Learning/practice | Compact quiz/explanation | Validate attempt membership against selection exact refs; self-report stays practice | Extend existing practice validation for multi-pack catalog selection; keep old accepted-pack flow | No producer conversion, no regrade/backfill; old projections unchanged |
| Course/Creator | One video authoring via existing Course draft | Enforce SINGLE_VIDEO; immutable tips/resource bundle; explicit support | Nullable CourseVersion.creatorContent JSON + draft payload, optional version DTO; new policy fields in CompletionPolicySnapshot; include bundle in publish fingerprint | Null = legacy; no bulk format inference; existing sole publish command |
| Learning/Q&A/completion | Only eligible support button; no new-content certificate emphasis | Gate new Q&A by policy; content-only paid and certificate eligibility require version dispatch | Reuse supportPromise plus explicit new policy; schema-versioned evaluator/issuance branch; old fingerprints dispatch kept | Existing thread/access/decision/certificate/history preserved |
| Media | Reuse player/download UI | Resource delivery must verify exact membership + entitlement | Extend Course internal asset-version lookup to creator resources; existing upload/delivery contracts where capable | No permanent signed URLs; no storage/provider rename; no cross-DB reads |
| Payment | Support/offer summary before purchase where existing checkout allowed | Versioned content access remains distinct from included support | Reuse pinned CourseVersion/order snapshots; add disclosure DTO only if current projection omits it, no new order aggregate | No production/real money/payout activation; snapshot mismatch fails, never latest fallback |
| Auth/Notification/Support | Public copy, same-ID roles, distinguish technical ticket from Creator support | Do not notify Creator for NONE policy new content | Existing contracts enough; notification producer respects owner decision | No identity/service/credential rename; historical templates/messages unchanged |

Source owners cần sửa sau approval: `services/course-service/src/{catalog,goal-pack,course,internal,discovery}`, `services/learning-service/src/{foundation,learning,lib}`, `services/media-service/src/media`, shared `packages/types`, Web actions/components/routes. Schema migrations nếu cần là **new additive migrations** ở owner tương ứng; không thực hiện trong lượt này.

Kong giữ existing `/course`, `/learning`, `/auth`, `/media`, `/payment` ownership/routing. Client qua Kong, JWT identity headers; `/internal/*` internal-secret; no DB cross-read. ApiResponse giữ `success/code/message/data/trace_id`. Catalog snapshot unavailable là dependency error, không lịch sử rỗng. Internal lookup mới không public hóa resource/private body.

## 13. Reuse / simplify / hide / deprecate / keep compatibility

| Disposition | Những gì áp dụng |
|---|---|
| **Reuse** | Catalog/version/editorial/lifecycle; LearningUnit/practice/source; GoalPlan history/CAS; Course publish/enrollment/order; Media canonical delivery; search v2; shell/component/token; platform Support |
| **Simplify** | Nav/Home/dashboard; selection form; module hierarchy; Studio one video; Marketplace value/copy; support disclosure |
| **Hide khỏi default public** | Foundation/Goal Pack/Learning Pack labels; personalization engine vocabulary; public skill-gap panels; course-based path distinction; chapter count; admin/editorial policy; advanced contribution/project workflows |
| **Deprecate public entry, giữ route/API** | Separate “Gói kiến thức bổ sung” catalog as competing product; independent “Lộ trình của tôi” taxonomy; TECHNOLOGY_UPDATE as new-user learning mode; new multi-section authoring shortcut |
| **Keep compatibility** | Old Course curricula, assessments, Q&A, completions/certificates, pins/history/version/replacement; same-ID Creator role; M4 rights/review/exit/support; previously published demo/resources |
| **Reject new scope** | Interview service/bank/scorer, knowledge ontology, all-Internet corpus, full career curriculum, AI/Agent/RAG/tutor, paid-support staffing/capacity engine, new payment/provider/production operation, new service, wholesale rebrand migration |

Hide/deprecate là presentation/entry-point policy. Không xóa owner APIs/tables chỉ vì không còn menu. Không gộp authoritative knowledge với Creator contribution chỉ để “một loại content”.

## 14. Risks và biện pháp

| Risk | Hậu quả | Mitigation trong plan |
|---|---|---|
| UI merge được hiểu là data/domain merge | Sai pin, mất history, masquerade full-path progress | Explicit catalog snapshot branch; old domain giữ nguyên; exact-ref acceptance |
| Claimless Java pack bị thêm requirements giả | Mastery/evidence sai, reopen M2 scope | Practice-only save; không promotion; supported-live authority không đổi |
| Paid content-only được nới global validator | Old paid assessment bị bypass; certificate mới tự sinh | Policy schemaVersion dispatch + certificate gate + legacy negative tests |
| Support hide UI nhưng API vẫn notification | Free Creator bị biến thành support obligation | Server gate new explicit NONE, direct API test; legacy threads preserve |
| Null legacy support bị default NONE | Tước quyền/obligation người đã mua/ghi danh | Null legacy branch; inventory exact promises/pins; new policy only |
| Resource URL/file không được version-bound | Paid resource leak hoặc old learner nhận resource mới | Manifest in fingerprint; exact Media membership/entitlement, no signed URL truth |
| Wide role taxonomy trông như full coverage | Promise job-ready/mastery hoặc misleading empty journeys | Availability riêng, subset rõ, một representative role; external-only honest |
| Search dedup/filter sau pagination | Counts sai, nội dung “mất”, authority blurred | Owner grouping/filter trước paginate; exact IDs và v1 API giữ |
| Rebrand global replace | Corrupt evidence/provider bindings/OAuth/IDs | Public copy inventory; published/history exclusion; no internal renames |
| New population “sửa demo” destructive | Mất enrollment/order/version links | Idempotent additive versions; checkpoint hash; lifecycle/hide instead of delete |
| M5 roadmap bị coi như được mở AI/M6 | Scope tăng ngoài authorization | SAFE-OFF giữ; kế hoạch không opening/production approval |
| Source chưa xác nhận live DB/runtime | Underestimate deployment/compatibility | Read-only preflight khi implementation được authorize; không claim runtime PASS trong audit |

## 15. Acceptance scenarios — planned technical evidence

Tất cả dưới đây chạy **sau implementation authorization** trên development runtime hiện hữu/Kong và Playwright MCP; không cần PO đóng vai learner/reviewer, không real-money. Reuse regression fixtures/accounts, không stack/browser harness riêng.

| ID | Scenario | Expected |
|---|---|---|
| A01 | Guest mở Home desktop/mobile | Hai propositions, path/topic/role trước Creator; một main CTA; secondary nav; public brand NextEdu |
| A02 | Chọn Java/knowledge hoặc Java Backend/interview rồi login credentials/Google nếu configured | Return đúng mode/selection/version; không phải chọn Pack/Goal subsystem; inactive user vẫn denied |
| A03 | Lưu Java claimless catalog selection, retry/lost response/double click | Một logical transition theo idempotency/CAS; no fake requirements/mastery; existing active conflict trả recoverable 409 |
| A04 | Role dùng Units từ FOUNDATION pack | Không đổi pack goalId, không clone quiz; Learning validates exact composition; request mixed legacy/catalog hoặc forged refs bị reject |
| A05 | Catalog có multiple packs/modules; luyện câu đúng Unit | Attempt giữ plan/pack/unit/practice key đúng; out-of-selection/mismatched version denied; self-check không formal evidence |
| A06 | Có new catalog/pack version; resume old selection | Old pins/hashes/attempts giữ; replacement chỉ explicit; retired/withdrawn/missing hiển thị đúng lifecycle, không latest fallback |
| A07 | Module mới đọc/quiz/explanation/source/prompt | 4–7 core ideas, 5–10 quiz hoặc approved reason; attribution/version/locator; copy prompt không gọi AI/provider hoặc gửi history |
| A08 | Topic/role chỉ partial/external-only hoặc source outage | Không claim full supported; planned node không Start giả; failed khác empty; recommendation chỉ actionable next node |
| A09 | Creator tạo Free single-video, sửa/retry/publish | Form không chapter taxonomy; one primary video; owner permission/media/rights/preflight; bundle/promise fingerprint và sole publish idempotency |
| A10 | New Free/Paid NONE content gọi Q&A API trực tiếp | Không tạo dedicated question/Creator notification; UI nói không support; Community voluntary còn dùng được |
| A11 | Legacy enrolled Free/Paid Course có Q&A/thread | Read/answer/moderation đúng quyền cũ; không xóa thread; existing promise/history không bị new NONE rule ghi đè |
| A12 | Paid single-video policy mới và old paid assessed Course | New contract content-only không assessment giả; consumption không certificate; old required assessments/evaluator/issuance giữ nguyên; không checkout activation |
| A13 | Thử giả entitlement, refund/revoked/mismatched order-version | Private video/file/support denied theo exact policy; browser return không grant; historical records còn; sandbox fixtures only |
| A14 | File resource version1, republish version2, old enrollment | Old learner chỉ nhận pinned resources; leaked asset URL/no membership/owner outage fail closed; signed URL không persist |
| A15 | Search “Java backend”, filters, pagination và legacy direct links | Paths/modules trước Creator; no duplicate technical products; truthful counts/availability; v1 callers và explicit version links còn hợp lệ |
| A16 | Dashboard empty/partial outage/old saved GoalPlan | “Đang học → Tiếp theo → Nội dung/lịch sử”; stale read-only giữ; old plan không giả full-path enrollment; account switch không leak |
| A17 | Same learner trở thành Creator rồi credential bị revoked/exit | Same-ID learning/order/history/read giữ theo current rights; new authoring denied; support/lifecycle recovery không mất |
| A18 | Review branding/data diff và history checkpoints | Không rename internal identifiers, change published content/review/evidence hashes, enrollment/order/certificate IDs hoặc M-register closure |
| A19 | Keyboard/narrow viewport/long Vietnamese/error/retry | Label/focus/heading/action hierarchy đúng; form giữ input, loading/empty/error distinct; version confirmation accessible |

Evidence cần: focused owner contract tests, shared-policy compatibility tests, architecture isolation/return-intent regressions, development API scenarios và browser journeys A01–A19. Chỉ chạy narrow suites liên quan trước; broaden khi failure/risk cần. Technical PASS không human learning effectiveness, support capacity/SLA/WTP hoặc production settlement. Không đánh dấu PASS từ source/mock/demo population.

## 16. Một implementation order duy nhất theo dependency

Đây là **future order**, chưa execution. Không tự mở M6/M7; không kéo backlog Pre-M6 cũ không liên quan vào pass này.

| Order | Work item và classification | Dependency / output reviewable | Exit acceptance |
|---|---|---|---|
| 1 | PO review direction/conflict + read-only consumer/data preflight — **domain/legacy** | Confirm policy mới cho new single-video, bounded taxonomy và existing obligations; inventory exact old pin/resource/support/certificate consumers | Scope accepted; old/new dispatch rõ; không sửa evidence/status |
| 2 | Shared owner contracts + additive nullable schema planning/execution khi authorized — **additive/legacy** | Catalog metadata/snapshot API, GoalPlan.catalogSelection, Unit.studyGuide, CourseVersion.creatorContent, new completion/certificate policy; compatibility adapters | Old absent/null payloads retain semantics; no destructive migration; contract tests |
| 3 | Course catalog/knowledge resolution và Learning saved-selection/practice/next/history — **domain/additive/reuse** | Exact snapshot internal boundary; practice-only save, multi-pack refs/CAS; reuse claim-based legacy and coverage authority | A03–A08/A16; no fabricated mastery/requirements |
| 4 | Course single-video publisher + Learning completion/certificate/support gate + Media resource binding — **domain/additive/legacy** | Bundle in fingerprint, new schema-version branch, legacy Q&A/evaluator retained; allow paid model without activating commercial operations | A09–A14; old assessed Course cannot bypass; private bundle denied without entitlement |
| 5 | One Lộ trình học UI + return intent + condensed Studio/learn/detail/access copy — **UI simplification** | Depends new owner responses; existing components/routes/tokens; same public/auth experience and version confirmation | A02/A07/A09/A16/A17/A19; no Pack taxonomy in default flow |
| 6 | Public brand/Home/navigation/Search/Dashboard/Community hierarchy — **UI simplification/reuse** | Reuse available paths/content from 3–5; discovery grouping/filter before pagination; support disclosure consistent | A01/A10/A15/A16/A18; no unsupported claims/fake zero states |
| 7 | Bounded content and demo population — **data population/legacy** | Only after format/policy/UI stabilized; reviewed new versions, Java representative role; old manifests/hashes preserved | A07/A08/A14/A18; label technical demo; no bulk conversion or paid support activation |
| 8 | Focused integrated compatibility/runtime/browser review — **technical acceptance/legacy** | Existing development services/Kong/accounts, narrow tests; fix only regressions caused by scope | A01–A19 evidence, closure/history unchanged; human pending/production off retained |

Data population không được làm trước khi schema/publisher/version policy và permission đạt; UI không hardcode giả entitlement/content để bypass dependency. Order 4 là nơi resolve paid-content-only conflict, không trì hoãn xuống sau seed. Order 8 không authorize stage opening hay production deploy/real operation.

Review priority: catalog ID vs old path ID; claimless requirement-empty save; new vs legacy completion/certificate fingerprints; server Q&A gate vs old rights; version-bound resource authorization. Đó là invariant review, không mandatory mở thêm feature/test harness.

## 17. Verdict, scope cuối cùng trước M6 và exact PO decisions

### 17.1 Thực sự nên làm

1. Đổi public brand NextEdu, Home/nav/dashboard hierarchy và gộp một Lộ trình học.
2. Hai mode knowledge/interview trên cùng catalog; reuse modules và sources, saved selection/next/history deterministic với additive snapshot nhỏ.
3. Module ngắn, quiz/explanation/source/prompt; review/bổ sung new content versions hữu hạn thay viết giáo trình dài.
4. Single-video default cho Creator mới trên Course hiện có; tips/resources/value statement và explicit support disclosure.
5. Policy mới cho content consumption/certificate và Q&A permission; server enforcement/legacy dispatch là mandatory, không chỉ hide UI.
6. Non-destructive compatibility cho mọi published/pinned/historical aggregate; demo mới bounded, owned, technical-only.

### 17.2 Nên bỏ vì complexity > value

Bỏ Interview subsystem riêng, role-specific copy banks, ontology/full Internet corpus, path auto-generation/AI tutor/RAG/Agent, proficiency/mastery dashboard cho self-check, mandatory projects/delayed recall/formal review trong default journey, capacity/admission/SLA engine, chapter-count marketplace, service/database/ID rename, bulk flatten/reseed legacy, URL/domain/provider migration chỉ vì branding và production/payment scope mới.

Existing formal learning/review/payment features vẫn compatibility cho người đã dùng; “bỏ” ở đây là không đưa vào scope/new default public promise, không destructive remove.

### 17.3 Scope cuối cùng trước M6

**Một simplification pass:** public rebrand + IA consolidation + một saved learning surface với hai mode + reuse catalog/modules + single-video authoring/presentation + truthful support/access/consumption rules + additive owner contracts cần thiết + bounded content/demo reconciliation + compatibility acceptance.

Content scope ban đầu: **O1–O4 v6 giữ accepted supported-live; Java/Java Backend reuse hiện có với practice/exploration scope; Java Backend là role representative.** Taxonomy các role/topic khác được thiết kế/research nhưng chỉ expose outline/available subsets đúng thực tế; không tạo complete catalog mới. Platform core miễn phí. Paid content model được reconciliation nhưng production sale/paid support activation vẫn không được mở.

Pre-M6 plan cũ không bị rewrite và không còn là checklist mặc định để kéo OAuth/feed/Community expansion ngoài yêu cầu này; source đã có được reuse, unresolved defect chỉ xử lý nếu chặn accepted simplification flow. Không roadmap thứ hai, không stage mở mới.

### 17.4 Exact decisions/blockers cần PO review

| Decision | Vì sao không thể chỉ coi là UI | Recommendation / scope nếu chưa duyệt |
|---|---|---|
| **D1 — New SINGLE_VIDEO consumption policy** | Publisher hiện chỉ free CONTENT_ONLY; Learning hiện issue certificate sau COMPLETED. Target Paid video-only cần change domain theo new policy version | Duyệt content-only Free/Paid cho new explicit format, `certificateEligible:false`; legacy dispatch unchanged. Chưa duyệt: chỉ brand/IA/knowledge và Free authoring theo policy cũ; Paid single-video contract chưa đạt target, không assessment giả |
| **D2 — New explicit NONE support vs legacy enrollment-Q&A** | Enrollment hiện tự cho new question/notification; user yêu cầu Free không default dedicated support | Duyệt NONE mặc định cho new Free và Paid không included support; old absent policy giữ legacy rights/threads. Chưa duyệt: không claim server đã enforce target chỉ bằng copy |

Đây là hai **policy approvals cho implementation tương lai**, không blocker của audit/plan. Catalog practice-only snapshot và taxonomy là recommendation để PO review trong cùng plan, không yêu cầu PO quyết thêm technical naming hoặc cung cấp learner/reviewer thật. Quyết định còn lại đã suy ra từ brief: public-only branding, hai mode, free platform core, additive compatibility, không AI/new service/production.

**Paid INCLUDED support activation không thuộc final scope.** Nếu PO sau này muốn mở, cần authorization riêng và quyết định cụ thể channel/type/duration/limits/recovery obligations/capacity; không có SLA mặc định, không kéo human study vào audit này. Human validation tiếp tục pending; M1–M5 closure không đổi.

NEXT EDU SIMPLIFICATION PLAN READY FOR PO REVIEW
NO IMPLEMENTATION
M1–M5 CLOSED
M6/M7 NOT OPENED
