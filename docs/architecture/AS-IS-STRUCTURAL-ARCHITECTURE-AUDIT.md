# Báo cáo Kiểm toán Kiến trúc Cấu trúc Hiện trạng (AS-IS Structural Architecture Audit)

> **Ngày thực hiện:** 2026-11-08  
> **Phạm vi kiểm toán:** `READ-ONLY` 100% trên toàn bộ 7 backend microservices (`course-service`, `learning-service`, `ai-service`, `payment-service`, `auth-service`, `media-service`, `notification-service`) và 7 shared packages (`@lms/types`, `@lms/nestjs-common`, `@lms/kafka-client`, `@lms/cache`, `@lms/logger`, `@lms/env-validator`, `@lms/db-prisma`).  
> **Tài liệu chuẩn đối chiếu:** [MASTER-PRODUCT-PLAN.md](../roadmap/MASTER-PRODUCT-PLAN.md), [NEXEDU-SYSTEM-ARCHITECTURE.md](./NEXEDU-SYSTEM-ARCHITECTURE.md), [NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md](../ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md), và chuỗi ADR (`ADR-001` đến `ADR-018` tại `docs/decisions/`).  
> **Nguyên tắc đánh giá:** Không mặc định số lượng module nhiều hay file dài là lỗi. Mọi phát hiện trong tài liệu này đều dựa trên bằng chứng cụ thể về **vi phạm phân tầng (layering violation)**, **chồng chéo bounded context / đa thế hệ domain cùng tồn tại**, **nhân bản connection pool / logic nghiệp vụ**, **code/schema mồ côi sau cutover**, hoặc **lệch chuẩn ADR**.

---

## Phần 1. Tổng quan Toàn cục & Các Vấn đề Kiến trúc Xuyên suốt (Workspace-Wide / Cross-Service Issues)

### 1.1. Bức tranh định lượng toàn hệ thống (`services/*` & `packages/*`)

| Thành phần | Số file `src/` (không tính `generated`) | Tổng LOC `src/` (xấp xỉ) | Số Prisma Models / Enums | Số NestJS Modules trong `AppModule` | Đặc trưng cấu trúc nổi bật |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **`course-service`** | 112 files | ~26,500 LOC | 38 models / 6 enums ([schema.prisma](../../services/course-service/prisma/schema.prisma#L1-L1422)) | 19 modules ([app.module.ts](../../services/course-service/src/app.module.ts#L26-L50)) | Tồn tại song song 5 thế hệ Curriculum/Roadmap; 9/18 module không có Service class; `CourseController` (3,567 dòng) & `InternalController` (2,001 dòng). |
| **`learning-service`** | 118 files | ~31,800 LOC | 41 models / 6 enums ([schema.prisma](../../services/learning-service/prisma/schema.prisma#L1-L1616)) | 16 modules ([app.module.ts](../../services/learning-service/src/app.module.ts#L1-L24)) | 4 thư mục lớn (`learning-companion`, `learning-operator`, `ai`, `measurement` ~8,450 LOC) không wire vào `AppModule` nhưng module đang chạy (`AgentOwnerModule`) vẫn import ngược vào đó; `LearningController` dài 4,016 dòng. |
| **`ai-service`** | 48 files | ~16,400 LOC | 14 models / 3 enums ([schema.prisma](../../services/ai-service/prisma/schema.prisma#L1-L367)) | 6 modules ([app.module.ts](../../services/ai-service/src/app.module.ts#L1-L13)) | Tổ chức module sạch nhất theo [README.md](../../services/ai-service/README.md#L1-L90), nhưng [`CompanionService`](../../services/ai-service/src/learning-companion/companion.service.ts#L1-L5433) (5,433 dòng) ôm trọn 7 trách nhiệm và thiếu Global Exception Filter. |
| **`payment-service`** | 29 files | ~6,950 LOC | 15 models / 6 enums ([schema.prisma](../../services/payment-service/prisma/schema.prisma#L1-L494)) | 9 modules ([app.module.ts](../../services/payment-service/src/app.module.ts#L14-L32)) | 7/8 domain module **rỗng hoàn toàn** (chỉ có Controller, không có Service class); toàn bộ logic nằm ở `OrderController` (1,989 dòng), `PayoutController` (835 dòng) và 16 file procedural `src/lib/*`. |
| **`auth-service`** | 31 files | ~6,800 LOC | 17 models / 12 enums ([schema.prisma](../../services/auth-service/prisma/schema.prisma#L1-L522)) | 7 modules ([app.module.ts](../../services/auth-service/src/app.module.ts#L1-L26)) | `AuthService` (1,882 dòng) & `AdminService` (889 dòng); 2 luồng Creator Onboarding chồng chéo; 3 cơ chế gửi email/outbox khác nhau; trùng lặp code giữa `AdminService` và `SupportService`. |
| **`media-service`** | 22 files | ~4,670 LOC | 1 model / 3 enums ([schema.prisma](../../services/media-service/prisma/schema.prisma#L1-L79)) | 3 modules ([app.module.ts](../../services/media-service/src/app.module.ts#L1-L15)) | Không có `MediaService` hay `UploadService`; 52% code nằm ở `UploadController` (1,100 dòng) & `MediaController` (1,325 dòng); global advisory lock `(0, 0)`. |
| **`notification-service`** | 13 files | ~2,650 LOC | 3 models / 6 enums ([schema.prisma](../../services/notification-service/prisma/schema.prisma#L1-L149)) | 2 modules ([app.module.ts](../../services/notification-service/src/app.module.ts#L1-L10)) | Không có `NotificationService` cho HTTP CRUD/auth email (`NotificationController` dài 1,206 dòng); 2 hàm gửi SMTP bất nhất trong [`mailer.ts`](../../services/notification-service/src/lib/mailer.ts#L1-L327). |

---

### 1.2. Các vấn đề Kiến trúc Xuyên suốt (Cross-Cutting Architectural Defects)

#### [CRITICAL-CC-1] Dual Prisma Client Instantiation (`PrismaService` vs `src/lib/prisma.ts`) nhân đôi Connection Pool trong cùng một tiến trình
- **Hiện trạng & Dẫn chứng:**
  - Trong **`course-service`**: [`PrismaService`](../../services/course-service/src/prisma/prisma.service.ts#L8-L25) khởi tạo `new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 10 }) })` cho NestJS DI, trong khi [`src/lib/prisma.ts`](../../services/course-service/src/lib/prisma.ts#L13-L32) khởi tạo thêm một singleton `new PrismaClient({ adapter: new PrismaPg({ connectionString, max: 10 }) })` độc lập.
  - Trong **`learning-service`**: [`PrismaService`](../../services/learning-service/src/prisma/prisma.service.ts#L5-L17) và [`src/lib/prisma.ts`](../../services/learning-service/src/lib/prisma.ts#L7-L16) đều gọi `new PrismaClient({ adapter: createLearningPrismaAdapter() })` riêng rẽ.
  - Trong **`payment-service`**: [`PrismaService`](../../services/payment-service/src/prisma/prisma.service.ts#L5-L19) và [`src/lib/prisma.ts`](../../services/payment-service/src/lib/prisma.ts#L7-L19) cũng khởi tạo 2 instance `PrismaClient` độc lập.
- **Nguyên nhân gốc rễ:** Khi chuyển đổi từ Express sang NestJS, các HTTP controller/service được inject `PrismaService`, nhưng toàn bộ các module background/procedural trong `src/lib/*` (như `outbox.ts`, `kafka-consumer.ts`, `notification-outbox.ts`, `order-aggregate.ts`, `earnings-service.ts`, `audit.ts`) vẫn giữ `import prisma from './prisma.js'`.
- **Hệ quả:** Mỗi tiến trình service mở **2 connection pool độc lập** tới Neon PostgreSQL, không chia sẻ lifecycle đóng kết nối (`OnModuleDestroy` chỉ đóng `PrismaService`), và không thể chia sẻ transaction context nếu truyền nhầm client.
- **Bất nhất cấu hình Driver:** `auth-service`, `course-service`, `learning-service`, `ai-service` dùng `@prisma/adapter-pg` (`PrismaPg`), trong khi `payment-service`, `media-service`, `notification-service` dùng default Rust query engine của `@prisma/client` mà không có `@prisma/adapter-pg`.

#### [HIGH-CC-2] Sinh Prisma Client trực tiếp vào `src/generated/prisma` trên cả 7 Services
- **Hiện trạng & Dẫn chứng:** Cả 7 file `prisma/schema.prisma` đều cấu hình `output = "../src/generated/prisma"` (ví dụ: [course-service/prisma/schema.prisma](../../services/course-service/prisma/schema.prisma#L5-L8), [learning-service/prisma/schema.prisma](../../services/learning-service/prisma/schema.prisma#L5-L8)).
- **Hệ quả:** Làm phình thư mục `src/` bằng hàng chục file `.js`, `.d.ts`, `.wasm`, `.dll.node` sinh tự động, buộc mọi lệnh `dev` và `build` trong `package.json` phải gắn script workaround `node ../../scripts/prisma-postinstall.cjs --copy-to-dist` ([scripts/prisma-postinstall.cjs](../../scripts/prisma-postinstall.cjs)).

#### [HIGH-CC-3] Bỏ rơi các Shared Packages (`@lms/*`) và Copy-Paste Infrastructure Code qua 6–7 Services
- **Hiện trạng & Dẫn chứng:**
  1. **`@lms/db-prisma` bị bỏ hoang hoàn toàn:** Package [`packages/db-prisma/src/retry.ts`](../../packages/db-prisma/src/retry.ts#L41-L64) định nghĩa hàm `withRetry()` cho lỗi kết nối Neon (`P1001`, `P1017`...), nhưng **không có bất kỳ service nào** khai báo `@lms/db-prisma` trong `package.json`.
  2. **`@lms/env-validator` được định nghĩa nhưng 5/7 service không gọi:** [`packages/env-validator/src/index.ts`](../../packages/env-validator/src/index.ts#L188-L261) viết sẵn `validateCourseServiceEnv`, `validatePaymentServiceEnv`, `validateMediaServiceEnv`, `validateNotificationServiceEnv` (và quên viết `validateLearningServiceEnv`), nhưng thực tế **chỉ có `auth-service`** ([main.ts](../../services/auth-service/src/main.ts#L13)) và **`ai-service`** ([config.ts](../../services/ai-service/src/config.ts#L1)) gọi validator lúc khởi động. 5 service còn lại không validate env qua `@lms/env-validator`.
  3. **Copy-paste `src/lib/load-env.ts`:** 6 bản sao gần như giống hệt nhau tại [auth-service/src/lib/load-env.ts](../../services/auth-service/src/lib/load-env.ts), [course-service/src/lib/load-env.ts](../../services/course-service/src/lib/load-env.ts), [learning-service/src/lib/load-env.ts](../../services/learning-service/src/lib/load-env.ts), [payment-service/src/lib/load-env.ts](../../services/payment-service/src/lib/load-env.ts), [media-service/src/lib/load-env.ts](../../services/media-service/src/lib/load-env.ts), [notification-service/src/lib/load-env.ts](../../services/notification-service/src/lib/load-env.ts) và 1 bản inline trong [ai-service/src/main.ts](../../services/ai-service/src/main.ts#L11-L30).
  4. **Copy-paste `fetchWithTimeout` (`src/lib/http.ts`):** Dù [`@lms/nestjs-common`](../../packages/nestjs-common/src/index.ts#L50) đã cung cấp `fetchBounded`, 5 service vẫn tự viết lại `fetchWithTimeout` tại [auth-service/src/lib/http.ts](../../services/auth-service/src/lib/http.ts#L1-L9), [course-service/src/lib/http.ts](../../services/course-service/src/lib/http.ts#L1-L27), [learning-service/src/lib/http.ts](../../services/learning-service/src/lib/http.ts#L1-L13), [notification-service/src/lib/http.ts](../../services/notification-service/src/lib/http.ts#L1-L13), và [payment-service/src/lib/http.ts](../../services/payment-service/src/lib/http.ts#L1-L65) (riêng `payment-service` tự cài thêm circuit breaker cục bộ chỉ cho `course-service`).
  5. **Copy-paste `ActiveAccountGuard` & `auth-client.ts`:** Logic gọi `auth-service` (`/internal/users/:id`) để kiểm tra trạng thái tài khoản (`ACTIVE`/`SUSPENDED`) và `checkCreatorMutationEligibility` bị copy-paste thành các bản riêng biệt ở [course-service/src/auth/active-account.guard.ts](../../services/course-service/src/auth/active-account.guard.ts), [learning-service/src/auth/active-account.guard.ts](../../services/learning-service/src/auth/active-account.guard.ts), [payment-service/src/auth/active-account.guard.ts](../../services/payment-service/src/auth/active-account.guard.ts), [media-service/src/auth/active-account.guard.ts](../../services/media-service/src/auth/active-account.guard.ts), và viết thủ công thành `requireActiveOwner`/`requireActiveAdmin` trong [notification.controller.ts](../../services/notification-service/src/notification/notification.controller.ts#L232-L290).
  6. **Copy-paste Custom Exception Filters & Thiếu Filter ở `ai-service`:** Dù `@lms/nestjs-common` có [`HttpExceptionFilter`](../../packages/nestjs-common/src/filters/api-exception.filter.ts), chỉ `auth-service` sử dụng nó. 5 service tự viết filter riêng ([`CourseExceptionFilter`](../../services/course-service/src/common/http-exception.filter.ts), [`LearningExceptionFilter`](../../services/learning-service/src/common/http-exception.filter.ts), [`PaymentExceptionFilter`](../../services/payment-service/src/common/http-exception.filter.ts), [`MediaExceptionFilter`](../../services/media-service/src/common/http-exception.filter.ts#L1-L97), [`NotificationExceptionFilter`](../../services/notification-service/src/common/http-exception.filter.ts#L1-L97) — trong đó bản của Media và Notification giống nhau 98%). Nghiêm trọng hơn, **`ai-service` không đăng ký bất kỳ Global Exception Filter nào** trong [`ai-service/src/main.ts`](../../services/ai-service/src/main.ts#L32-L40).
  7. **Thiếu `LoggingMiddleware` ở 3/7 Services:** [`LoggingMiddleware`](../../packages/nestjs-common/src/middleware/logging.middleware.ts) được gắn trong `auth-service`, `course-service`, `payment-service`, `media-service`, nhưng **bị bỏ sót** ở [`learning-service/src/app.module.ts`](../../services/learning-service/src/app.module.ts#L20-L24), [`notification-service/src/app.module.ts`](../../services/notification-service/src/app.module.ts#L6-L10), và [`ai-service/src/app.module.ts`](../../services/ai-service/src/app.module.ts#L9-L13).

#### [MEDIUM-CC-4] Kiểu viết Controller "Express-in-NestJS" (`@Req() req, @Res() res` / `createResponseAdapter`)
- **Hiện trạng & Dẫn chứng:** Hầu hết controller trong `course-service`, `learning-service`, `payment-service`, `media-service`, `notification-service` dùng `@Req() req` + `@Res() res` (hoặc `createResponseAdapter(req)` tại [course-service/src/common/http.ts](../../services/course-service/src/common/http.ts#L1-L40), [learning-service/src/common/http.ts](../../services/learning-service/src/common/http.ts#L1-L40), [payment-service/src/common/http.ts](../../services/payment-service/src/common/http.ts#L1-L40)) và tự gọi `return res.status(...).json(response)` kèm khối `try/catch` thủ công ở từng hàm.
- **Hệ quả:** Vô hiệu hóa cơ chế chuẩn của NestJS (Response Interceptors, Serialization, chuẩn hóa tạo `ApiResponse<T>` tự động, OpenAPI/Swagger metadata) và làm mỗi phương thức controller phình thêm 20–40 dòng boilerplate đóng gói response/error.

---

## Phần 2. Phân tích Chi tiết Cấu trúc AS-IS & Vấn đề theo Từng Service

---

### 2.1. `services/course-service`

#### A. Cấu trúc AS-IS của `course-service`
```text
services/course-service/
├── prisma/schema.prisma          # 1,422 dòng: 38 models, 6 enums
└── src/
    ├── main.ts                   # Bootstrap HTTP + 3 background loops (Kafka consumer, Outbox, NotificationOutbox)
    ├── app.module.ts             # Đăng ký 19 NestJS Modules
    ├── prisma/                   # PrismaModule, PrismaService (Pool #1)
    ├── lib/                      # 16 files procedural: prisma.ts (Pool #2), outbox.ts, kafka-consumer.ts, kafka-producer.ts, ...
    ├── course/                   # CourseController (3,567 LOC), CourseDraftService, CreatorContentService, CreatorLearningPathService, CreatorMetadataAssistance*, CreatorReviewService, LessonChangeRiskService
    ├── chapter/                  # ChapterController (206 LOC) — KHÔNG có Service
    ├── lesson/                   # LessonController (548 LOC) — KHÔNG có Service
    ├── category/                 # CategoryController (329 LOC) — KHÔNG có Service
    ├── instructor/               # InstructorController (728 LOC) — KHÔNG có Service
    ├── admin/                    # AdminController (591 LOC) — KHÔNG có Service
    ├── internal/                 # InternalController (2,001 LOC) — KHÔNG có Service
    ├── reconciliation/           # ReconciliationController (142 LOC) — KHÔNG có Service
    ├── dlq/                      # DlqController (196 LOC) — KHÔNG có Service (Legacy)
    ├── foundation/               # FoundationController (582 LOC) — KHÔNG có Service (Gen 1/2)
    ├── goal-pack/                # GoalPackController (1,966 LOC) — KHÔNG có Service (Gen 3)
    ├── catalog/                  # LearningPathCatalogController + Service (Gen 4 - retired create)
    ├── knowledge/                # KnowledgeController + KnowledgeService + KnowledgeResourceMappingService (Gen 4)
    ├── roadmap/                  # RoadmapController + RoadmapService + CreatorItemMappingService (Gen 5 Canonical)
    ├── discovery/                # PublicDiscoveryController + PublicDiscoveryService + PublicDiscoveryV2Service
    ├── draft-assistance/         # 9 files (~1,544 LOC) AI draft assistance (feature-off)
    ├── technology/               # 8 files (~3,100 LOC) Tech Radar/Digest RSS/GitHub/arXiv ingestion & scheduler
    ├── transcription/            # TranscriptionModule + TranscriptionWorker (embedded 3s polling + ffmpeg/STT)
    └── workers/                  # transcode-worker.ts (standalone script)
```

#### B. Các vấn đề cấu trúc trong `course-service` (Xếp theo mức độ nghiêm trọng)

1. **[CRITICAL] 5 Thế hệ Curriculum / Learning Path / Knowledge Graph cùng tồn tại và dính chặt qua bảng `KnowledgeResourceMapping`:**
   - **Dẫn chứng:**
     - **Gen 1 & 2 (`FoundationModule`):** [`FoundationController`](../../services/course-service/src/foundation/foundation.controller.ts#L1-L582) và 14 bảng Prisma (`SkillDomain`, `Skill`, `LearningPath`, `SkillFramework`, `LearningPathVersion`... tại [schema.prisma](../../services/course-service/prisma/schema.prisma#L291-L618)).
     - **Gen 3 (`GoalPackModule`):** [`GoalPackController`](../../services/course-service/src/goal-pack/goal-pack.controller.ts#L1-L1966) (1,966 dòng) và 6 bảng (`GoalLearningPack`... tại [schema.prisma](../../services/course-service/prisma/schema.prisma#L714-L905)). Các route tạo mới trả về `410 Gone` (`#L876-L881`, `#L938-L943`, `#L1132-L1137`), nhưng hơn 1,900 dòng xử lý update/review/publish/snapshot vẫn tồn tại.
     - **Gen 4 (`CatalogModule` & `KnowledgeModule`):** [`LearningPathCatalogController`](../../services/course-service/src/catalog/learning-path-catalog.controller.ts#L67-L79) và [`KnowledgeController`](../../services/course-service/src/knowledge/knowledge.controller.ts#L103-L132) chặn `410 Gone` cho POST/PUT tạo mới nhưng giữ nguyên [`LearningPathCatalogService`](../../services/course-service/src/catalog/learning-path-catalog.service.ts#L1-L596) (596 dòng) và [`KnowledgeService`](../../services/course-service/src/knowledge/knowledge.service.ts#L1-L619) (619 dòng).
     - **Gen 5 Canonical (`RoadmapModule` & `CreatorLearningPathService`):** [`RoadmapService`](../../services/course-service/src/roadmap/roadmap.service.ts#L1-L316) lưu toàn bộ đồ thị canonical vào **một dòng JSONB duy nhất** (`RoadmapCatalogState.id = 'canonical'` tại [schema.prisma](../../services/course-service/prisma/schema.prisma#L1280-L1288)), còn [`CreatorLearningPathService`](../../services/course-service/src/course/creator-learning-path.service.ts#L1-L717) lại bị đặt nhầm bên trong `src/course/`.
     - **Điểm nghẽn Coupling (`KnowledgeResourceMapping`):** Bảng [`KnowledgeResourceMapping`](../../services/course-service/prisma/schema.prisma#L1239-L1278) bị dùng chung cho cả Gen 4 (`targetKind: 'MODULE' | 'UNIT'` trong [`resource-mapping.service.ts`](../../services/course-service/src/knowledge/resource-mapping.service.ts#L98)) lẫn Gen 5 Canonical (`targetKind: 'ITEM'` trong [`creator-item-mapping.service.ts`](../../services/course-service/src/roadmap/creator-item-mapping.service.ts#L188)), khiến `RoadmapModule` bắt buộc phải import `KnowledgeModule` ([roadmap.module.ts](../../services/course-service/src/roadmap/roadmap.module.ts#L10)) và [`RoadmapService`](../../services/course-service/src/roadmap/roadmap.service.ts#L37) phụ thuộc trực tiếp vào `KnowledgeResourceMappingService`.

2. **[CRITICAL] Thiếu tầng Service ở 9/18 Feature Modules & "God Controllers" ôm trọn Transaction/SQL:**
   - **Dẫn chứng:**
     - 9 module (`ChapterModule`, `LessonModule`, `CategoryModule`, `InstructorModule`, `AdminModule`, `InternalModule`, `ReconciliationModule`, `DlqModule`, `FoundationModule`, `GoalPackModule`) **không có bất kỳ class `@Injectable()` Service nào**.
     - [`CourseController`](../../services/course-service/src/course/course.controller.ts#L1-L3567) (3,567 dòng, 25 endpoints): 21/25 endpoints gọi thẳng `this.prisma.*` bên trong controller, bao gồm khóa dòng `SELECT ... FOR UPDATE` (`#L3514`), nhân bản skill tree `importCreatorSkillIntoCourse` (`#L2538-L2767`), tính toán readiness media, và publish version theo [ADR-006](../decisions/ADR-006-course-versioning-and-publish-gate.md).
     - [`InternalController`](../../services/course-service/src/internal/internal.controller.ts#L1-L2001) (2,001 dòng, 20 endpoints): Trộn lẫn 6 bounded context khác nhau và chứa luôn **5 public/authenticated endpoints `/api/lessons/:id/transcript*`** (`#L1538-L1951`) dù tên class là `InternalController`!

3. **[HIGH] Hai hệ thống AI Authoring / Draft Assistance trùng lặp chức năng:**
   - **Dẫn chứng:** [`DraftAssistanceModule`](../../services/course-service/src/draft-assistance/draft-assistance.service.ts#L1-L409) (9 files, ~1,544 dòng, model `DraftAssistanceProposal` tại [schema.prisma](../../services/course-service/prisma/schema.prisma#L1079-L1119)) hardcode `const enabled = false` ở [`#L118`](../../services/course-service/src/draft-assistance/draft-assistance.service.ts#L118) và hàm `createProposal` ở [`#L189`](../../services/course-service/src/draft-assistance/draft-assistance.service.ts#L189) luôn throw lỗi; trong khi một hệ thống thứ hai là [`CreatorMetadataAssistanceService`](../../services/course-service/src/course/creator-metadata-assistance.service.ts#L1-L491) (cùng model `CourseMetadataProposal` tại [schema.prisma](../../services/course-service/prisma/schema.prisma#L1289-L1324)) được xây dựng riêng bên trong `CourseModule`.

4. **[HIGH] Phân mảnh Discovery (`PublicDiscoveryService` vs `PublicDiscoveryV2Service`) & N+1 Query / In-Memory Search:**
   - **Dẫn chứng:**
     - [`PublicDiscoveryService`](../../services/course-service/src/discovery/public-discovery.service.ts#L140-L340) tải `take: 500` bản ghi mỗi bảng vào RAM để chạy thuật toán khoảng cách Levenshtein bằng tay và thực hiện **N+1 query** `this.prisma.courseVersion.findFirst` trong vòng lặp `Promise.all(courses.map(...))` (`#L455-L470`).
     - [`PublicDiscoveryV2Service`](../../services/course-service/src/discovery/public-discovery-v2.service.ts#L19-L65) lại truy vấn các bảng đã ngừng phát triển (`PlatformLearningPathVersion`, `TechnologyOpportunity`) mà **không hề truy vấn** `RoadmapCatalogState` hay `CreatorLearningPath` của mô hình Canonical hiện hành ([MASTER-PRODUCT-PLAN.md](../roadmap/MASTER-PRODUCT-PLAN.md)).

5. **[MEDIUM-HIGH] Lệch chuẩn ADR-002 / ADR-003 (Dead Kafka Producer & Legacy DLQ) và Embedded Workers ngầm:**
   - **Dẫn chứng:**
     - [`src/lib/kafka-producer.ts`](../../services/course-service/src/lib/kafka-producer.ts#L17-L44): Các hàm `publishEvent` và `publishTypedEvent` không còn bất kỳ caller nào (do đã chuyển sang Outbox theo [ADR-002](../decisions/ADR-002-transactional-outbox-and-idempotent-consumers.md)), nhưng `disconnectProducer()` vẫn được gọi trong [`main.ts`](../../services/course-service/src/main.ts#L93).
     - [`DlqController`](../../services/course-service/src/dlq/dlq.controller.ts#L1-L196) và bảng `FailedEvent` ([schema.prisma](../../services/course-service/prisma/schema.prisma#L266-L289)) vẫn gắn vào `AppModule` dù không có consumer nào trong `course-service` ghi vào bảng này (theo [ADR-003](../decisions/ADR-003-kafka-dlq-and-replay-governance.md), DLQ thuộc `learning-service`).
     - [`TranscriptionWorker`](../../services/course-service/src/transcription/transcription.worker.ts#L24-L29) tự động chạy vòng lặp `setInterval` 3 giây một lần ngay trong HTTP process để chạy `ffmpeg` và gọi AI STT nếu biến môi trường `COURSE_EMBEDDED_WORKERS` không được set tường minh thành `'false'`.
     - [`TechnologyModule`](../../services/course-service/src/technology/technology-scheduler.service.ts#L20-L53) (~3,100 dòng, 4 bảng DB) chạy cron cào RSS/GitHub/arXiv hàng giờ ngay trong tiến trình `course-service`.

6. **[MEDIUM] Lỗi lệch Cache Key khi Invalidate & Nhân bản Helper/Guard:**
   - **Dẫn chứng:** [`CourseController.listCourses`](../../services/course-service/src/course/course.controller.ts#L599-L607) lưu cache vào `'cache:courses:price-range:public-v1'` và `'cache:categories:public-v1'`, nhưng [`AdminController`](../../services/course-service/src/admin/admin.controller.ts#L23-L28), [`CreatorReviewService`](../../services/course-service/src/course/creator-review.service.ts#L34-L39) và [`CategoryController`](../../services/course-service/src/category/category.controller.ts#L37-L42) chỉ xóa `'cache:courses:price-range'` và `'cache:categories:all'`, dẫn tới dữ liệu public bị stale sau khi Admin/Creator duyệt khóa học hoặc sửa danh mục. Ngoài ra, hàm `stableJsonStringify` bị viết lại 5 lần ở 5 file khác nhau.

---

### 2.2. `services/learning-service`

#### A. Cấu trúc AS-IS của `learning-service`
```text
services/learning-service/
├── ({                            # [Tệp rác sinh nhầm ở thư mục gốc service!]
├── prisma/schema.prisma          # 1,616 dòng: 41 models, 6 enums
└── src/
    ├── main.ts                   # Bootstrap HTTP + Outbox worker + Kafka consumers
    ├── app.module.ts             # Đăng ký 16 NestJS Modules
    ├── prisma/                   # PrismaModule, PrismaService (Pool #1)
    ├── lib/                      # 14 files: prisma.ts (Pool #2), kafka-consumer.ts (713 LOC), course-client.ts, outbox.ts...
    ├── learning/                 # LearningController (4,016 LOC!), CompletionService, completion-evaluator.ts, lesson-evidence.ts
    ├── enrollment/               # EnrollmentController (448 LOC) — KHÔNG có Service
    ├── assessment/               # AssessmentController (410 LOC), AssessmentService (612 LOC)
    ├── dlq/                      # DlqController (732 LOC) — KHÔNG có Service
    ├── reconciliation/           # ReconciliationController, ReconciliationService (485 LOC)
    ├── operations-metrics/       # OperationsMetricsController (255 LOC) — KHÔNG có Service
    ├── foundation/               # FoundationController (1,597 LOC), GoalJourneyService, KnowledgeStateService, PersonalPathService
    ├── knowledge/                # KnowledgeLearningController, KnowledgeLearningService (490 LOC)
    ├── roadmap/                  # RoadmapProgressController, PersonalRoadmapController, PersonalRoadmapService (1,492 LOC), 5 helper files
    ├── career-intelligence/      # CareerIntelligenceController, CareerIntelligenceService (385 LOC), public-jd-import.ts
    ├── practice-coach/           # PracticeCoachController, PracticeCoachService
    ├── community/                # CommunityModerationController, CommunityModerationService
    ├── metrics/                  # MetricsController, learning-journey.ts
    ├── agent-facade/             # AgentFacadeController (853 LOC), AgentAiClient (538 LOC)
    ├── agent-owner/              # AgentOwnerController (238 LOC), AgentOwnerService (1,038 LOC)
    │
    │── [CÁC THƯ MỤC MỒ CÔI / UNWIRED KHÔNG ĐĂNG KÝ TRONG AppModule (~8,450 LOC)]:
    ├── learning-companion/       # 7 files (~3,480 LOC, gồm companion.service.ts 1,710 LOC, companion.module.ts)
    ├── learning-operator/        # 11 files (~3,475 LOC, gồm operator-task.service.ts 761 LOC, operator.module.ts)
    ├── ai/                       # 2 files (134 LOC: ai-policy.ts, index.ts)
    └── measurement/              # 4 files (~1,360 LOC: metrics-engine.ts, phase18-rehearsal.ts, phase19-evaluation.ts)
```

#### B. Các vấn đề cấu trúc trong `learning-service` (Xếp theo mức độ nghiêm trọng)

1. **[CRITICAL] Tồn đọng ~7,000 LOC Code & 8 Bảng DB của AI Companion/Operator cũ (Pre-G1 Residue) bị Import ngược vào Module đang chạy (`AgentOwnerModule`):**
   - **Dẫn chứng:**
     - Theo [NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md](../ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md) và [services/ai-service/README.md](../../services/ai-service/README.md#L51), runtime của Companion và Operator đã chuyển sang `ai-service`, còn `learning-service` chỉ giữ `AgentFacadeModule` và `AgentOwnerModule`.
     - Tuy nhiên, toàn bộ thư mục [`src/learning-companion/*`](../../services/learning-service/src/learning-companion/companion.module.ts#L1-L164) (~3,480 dòng) và [`src/learning-operator/*`](../../services/learning-service/src/learning-operator/operator.module.ts#L1-L36) (~3,475 dòng) cùng **8 bảng Prisma** (`LearningCompanionConversation`, `LearningCompanionTurn`, `LearningOperatorTask`, `LearningOperatorOperation`, `LearningOperatorUsageAttempt`, `LearningOperatorDailyUsage`, `CareerAiUsageReceipt`, `CareerAiDailyUsage` tại [learning-service/prisma/schema.prisma](../../services/learning-service/prisma/schema.prisma#L1259-L1567)) vẫn nằm nguyên trong `learning-service` (trùng lặp hoàn toàn với [ai-service/prisma/schema.prisma](../../services/ai-service/prisma/schema.prisma#L31-L241)).
     - Nguy hiểm hơn, module đang hoạt động là [`AgentOwnerModule`](../../services/learning-service/src/agent-owner/agent-owner.module.ts#L9-L29) và [`AgentOwnerService`](../../services/learning-service/src/agent-owner/agent-owner.service.ts#L62-L64) lại **import trực tiếp** `CompanionContextResolver` từ `../learning-companion/companion-context.js`, `operatorError`/`operatorJson`/`TaskActor` từ `../learning-operator/operator-task.service.js`, và `verifyOperatorSnapshot`/`OperatorProof` từ `../learning-operator/operator-write-boundary.js`. Tức là module active đang phụ thuộc vào các file nằm trong hai thư mục module đã ngừng wire!

2. **[CRITICAL] "God Controller" `LearningController` (4,016 dòng) ôm đồm 6 Bounded Contexts không qua Service Layer:**
   - **Dẫn chứng:** [`LearningController`](../../services/learning-service/src/learning/learning.controller.ts#L1-L4016) là file controller lớn nhất dự án (4,016 dòng), chỉ inject `PrismaService` và `CompletionService`, nhưng trực tiếp xử lý bằng Prisma + raw logic cho 6 mảng nghiệp vụ khác nhau:
     1. Tiến độ bài học legacy (`LessonProgress`) và tiến độ gắn version (`LessonResumeState`, `LessonCompletionEvidence`).
     2. Tự kiểm tra bài tập Creator (`CreatorPracticeSelfCheck`).
     3. Cấp phát, tra cứu, thu hồi chứng chỉ (`Certificate`, bao gồm cả `COURSE` và `CREATOR_PATH`).
     4. Diễn đàn hỏi đáp Q&A (`Question`, `Answer`, `CreatorQuestionNote`) và hệ thống FAQ khóa học (`CourseFaq`, `CourseFaqReport`).
     5. Báo cáo theo dõi học viên dành cho Creator (`learner-report`, attention flags).
     6. Các API nội bộ (`/internal/*`) phục vụ cấp phát `CreatorPathEnrollmentManifest`, khôi phục enrollment (`RESTORE_ENROLLMENT`) và kiểm tra điều kiện hoàn tiền.

3. **[HIGH] Thiếu tầng Service ở `EnrollmentModule`, `DlqModule`, `OperationsMetricsModule` & Logic Kafka Consumer phình to trong `src/lib/`:**
   - **Dẫn chứng:**
     - [`EnrollmentController`](../../services/learning-service/src/enrollment/enrollment.controller.ts#L38-L448) (448 dòng) tự gọi HTTP sang `course-service`, mở transaction tạo `Enrollment` + `LearningJourneyEvent` + `OutboxEvent`, và trong `getMyEnrollments` (`#L288-L297`) bắn `Promise.all` gọi HTTP `getCourseById` + `getCourseVersionById` cho từng khóa học của học viên mà không gom batch.
     - [`DlqController`](../../services/learning-service/src/dlq/dlq.controller.ts#L1-L732) (732 dòng) thực hiện toàn bộ máy trạng thái claim/replay/verify hậu điều kiện cho DLQ của cả hệ thống ([ADR-003](../decisions/ADR-003-kafka-dlq-and-replay-governance.md)) ngay trong controller.
     - [`src/lib/kafka-consumer.ts`](../../services/learning-service/src/lib/kafka-consumer.ts#L1-L713) (713 dòng) chứa toàn bộ business logic cấp phát và thu hồi quyền học (`Enrollment`, `EnrollmentEntitlementSource`, `CreatorPathEnrollmentManifest`, thu hồi `Certificate`) dưới dạng hàm rời rạc dùng `src/lib/prisma.ts` (Pool #2).

4. **[HIGH] Đa thế hệ Lộ trình Học tập của Học viên (4 mô hình song song trong cùng DB):**
   - **Dẫn chứng:** Tương ứng với 5 thế hệ bên `course-service`, `learning-service` đang duy trì 4 nhóm bảng & module lộ trình học viên song song:
     1. `GoalPlan` + `LearnerPathSnapshot` + `SkillGapProjection` + `KnowledgeStateProjection` trong [`FoundationController`](../../services/learning-service/src/foundation/foundation.controller.ts#L1-L1597) (1,597 dòng).
     2. `KnowledgeLearningPath` + `KnowledgeReviewAttempt` trong [`KnowledgeLearningService`](../../services/learning-service/src/knowledge/knowledge-learning.service.ts#L1-L490).
     3. `CreatorPathEnrollmentManifest` trong [`LearningController`](../../services/learning-service/src/learning/learning.controller.ts#L35-L49).
     4. `PersonalRoadmap` + `RoadmapItemProgress` + `RoadmapCursor` (Canonical hiện tại) trong [`PersonalRoadmapService`](../../services/learning-service/src/roadmap/personal-roadmap.service.ts#L1-L1492).

5. **[LOW] Tệp rác `({` ở thư mục gốc của Service:**
   - **Dẫn chứng:** Tồn tại file tên là `({` ngay tại `services/learning-service/({` do lỗi gõ lệnh shell trước đó.

---

### 2.3. `services/ai-service`

#### A. Cấu trúc AS-IS của `ai-service`
```text
services/ai-service/
├── README.md                     # Tài liệu phân quyền module cập nhật 2026-11-04
├── prisma/schema.prisma          # 367 dòng: 14 models, 3 enums (DATABASE_URL_AI)
└── src/
    ├── main.ts                   # Bootstrap HTTP (port 3007) — KHÔNG có Global Exception Filter
    ├── config.ts                 # Validate env qua @lms/env-validator + loadAiPolicy
    ├── app.module.ts             # 6 modules: PrismaModule, HealthModule, CapabilitiesModule, IntegrationsModule, CompanionModule, OperatorModule
    ├── agent-core/               # Shared vocabulary: agent-runtime.error.ts, policies/{ai-policy.ts, actor-policy.ts}, tools/{capability-definitions.ts, operator-provider-protocol.ts}
    ├── capabilities/             # Central provider manager: AiCapabilityController, AiCapabilityService (1,238 LOC)
    ├── learning-companion/       # CompanionController, CompanionService (5,433 LOC!), CompanionGrounding (605 LOC), read-journal, read-continuity, composition, providers/
    ├── learning-operator/        # OperatorController, OperatorTaskService (1,138 LOC), OperatorRunnerService (794 LOC), OperatorTools (635 LOC), RemoteOperatorWriteBoundary, jobs/
    ├── integrations/             # IntegrationsModule: auth/, course/, learning/ (RemoteOwnerClient 424 LOC), media/
    └── infrastructure/           # prisma/ (PrismaService), llm/ (AiProviderRegistry, RedisGeminiQuotaStore, GeminiProviderTransport)
```

#### B. Các vấn đề cấu trúc trong `ai-service` (Xếp theo mức độ nghiêm trọng)

1. **[HIGH] "God Service" [`CompanionService`](../../services/ai-service/src/learning-companion/companion.service.ts#L1-L5433) (5,433 dòng trong một class duy nhất):**
   - **Dẫn chứng:** Dù [`services/ai-service/README.md`](../../services/ai-service/README.md#L42-L60) đã tách tốt các tầng `agent-core`, `capabilities`, `integrations`, và `infrastructure`, bản thân class [`CompanionService`](../../services/ai-service/src/learning-companion/companion.service.ts#L1-L5433) dài **5,433 dòng** đang gánh đồng thời 7 trách nhiệm phức tạp:
     1. Quản lý vòng đời Conversation/Turn, slot/lease locking và retention.
     2. Điều phối máy trạng thái đọc nhiều pha (`DECIDE` -> `REFINE` -> `SYNTHESIZE`) cho `search_public_roadmaps`, `search_owned_roadmaps`, `read_public_roadmap`, `read_owned_roadmap`.
     3. Quản lý ngân sách & sổ cái hạch toán nhiều pha (`CompanionBudgetJournalV1` / `V2` và recovery locator).
     4. Điều phối Multi-step Composition (`AgentCompositionV1`) và liên kết sang `OperatorTaskService`.
     5. Khởi tạo, xác thực và đọc byte stream cho Companion Image Attachments qua `CompanionAttachmentClient`.
     6. Sinh bài tập thực hành (`CompanionPractice`) và reveal lời giải.
     7. Kiểm tra grounding citations và tạo câu trả lời fallback.
   - **Hệ quả:** Bất kỳ thay đổi nào ở luồng đọc A2, luồng đính kèm ảnh, hay luồng composition đều phải sửa chung một file 5,433 dòng, làm tăng rủi ro xung đột trạng thái lease/journal.

2. **[HIGH] Thiếu Global Exception Filter & Thiếu `LoggingMiddleware`:**
   - **Dẫn chứng:** [`ai-service/src/main.ts`](../../services/ai-service/src/main.ts#L32-L40) khởi tạo NestJS app nhưng **không đăng ký Global Exception Filter** (`app.useGlobalFilters(...)`) và [`ai-service/src/app.module.ts`](../../services/ai-service/src/app.module.ts#L9-L13) không gắn `LoggingMiddleware`. Mặc dù các controller nội bộ có hàm `sendError` riêng, bất kỳ unhandled exception hoặc lỗi guard/pipe nào xảy ra ngoài `try/catch` của controller sẽ trả về format lỗi mặc định của NestJS thay vì envelope `ApiResponse` chuẩn.

3. **[MEDIUM] Schema Duplication với `learning-service` & Các bảng Legacy không còn dùng trong `ai-service`:**
   - **Dẫn chứng:** [`ai-service/prisma/schema.prisma`](../../services/ai-service/prisma/schema.prisma#L31-L65) định nghĩa 2 bảng `CareerAiUsageReceipt` và `CareerAiDailyUsage`, nhưng trong toàn bộ `ai-service/src/` **không có bất kỳ dòng code nào truy vấn 2 bảng này** (vì `ai-service` dùng `AiProviderRequest`, `AiProviderAttempt`, và `AiProviderDailyUsage`).

---

### 2.4. `services/payment-service`

#### A. Cấu trúc AS-IS của `payment-service`
```text
services/payment-service/
├── prisma/schema.prisma          # 494 dòng: 15 models, 6 enums
└── src/
    ├── main.ts                   # Bootstrap HTTP + 4 background workers (NotificationOutbox, EarningRelease, PaymentOutbox, KafkaConsumers)
    ├── app.module.ts             # 9 modules: PrismaModule + 8 domain modules
    ├── prisma/                   # PrismaService (Pool #1)
    ├── order/                    # OrderModule -> OrderController (1,989 LOC) — KHÔNG có Service
    ├── payout/                   # PayoutModule -> PayoutController (835 LOC) — KHÔNG có Service
    ├── sepay/                    # SePayModule -> SePayController (393 LOC) — KHÔNG có Service
    ├── earnings/                 # EarningsModule -> EarningsController (276 LOC) — KHÔNG có Service
    ├── event-history/            # EventHistoryModule -> EventHistoryController (75 LOC) — KHÔNG có Service
    ├── dlq-replay/               # DlqReplayModule -> DlqReplayController (104 LOC) — KHÔNG có Service
    ├── operations-metrics/       # OperationsMetricsModule -> OperationsMetricsController (240 LOC) — KHÔNG có Service
    ├── reconciliation/           # ReconciliationModule -> ReconciliationController (175 LOC) + ReconciliationService (741 LOC)
    └── lib/                      # 16 files procedural: prisma.ts (Pool #2), order-aggregate.ts (215 LOC), earnings-service.ts (326 LOC), outbox.ts (243 LOC), notification-outbox.ts (315 LOC), payment-reconciliation.ts (268 LOC), commercial-policy.ts, revenue-share.ts, sepay.ts, kafka-consumer.ts...
```

#### B. Các vấn đề cấu trúc trong `payment-service` (Xếp theo mức độ nghiêm trọng)

1. **[CRITICAL] 7/8 NestJS Domain Modules "Rỗng" (Hollow Modules) — Toàn bộ Nghiệp vụ nằm ở Fat Controllers và `src/lib/*`:**
   - **Dẫn chứng:**
     - Kiểm tra tất cả các file `.module.ts`: [`OrderModule`](../../services/payment-service/src/order/order.module.ts#L1-L11), [`PayoutModule`](../../services/payment-service/src/payout/payout.module.ts#L1-L11), [`SePayModule`](../../services/payment-service/src/sepay/sepay.module.ts#L1-L9), [`EarningsModule`](../../services/payment-service/src/earnings/earnings.module.ts#L1-L11), [`EventHistoryModule`](../../services/payment-service/src/event-history/event-history.module.ts#L1-L9), [`DlqReplayModule`](../../services/payment-service/src/dlq-replay/dlq-replay.module.ts#L1-L9), [`OperationsMetricsModule`](../../services/payment-service/src/operations-metrics/operations-metrics.module.ts#L1-L9) **không có bất kỳ Domain Service nào**.
     - [`OrderController`](../../services/payment-service/src/order/order.controller.ts#L1-L1989) (1,989 dòng) và [`PayoutController`](../../services/payment-service/src/payout/payout.controller.ts#L1-L835) (835 dòng) trực tiếp thực thi raw SQL locks (`SELECT pg_advisory_xact_lock(...)` tại [`payout.controller.ts#L118`](../../services/payment-service/src/payout/payout.controller.ts#L118), `SELECT id FROM "instructor_earnings" ... FOR UPDATE` tại [`#L123-L130`](../../services/payment-service/src/payout/payout.controller.ts#L123-L130)), tính toán báo giá bundle/path (`resolveCreatorPathQuote`), đối soát biên lai SePay, xử lý hoàn tiền (`refundOrder`), và thống kê doanh thu.
     - Phần logic được tách ra khỏi controller lại không đưa vào NestJS Service mà đẩy xuống 16 file hàm rời rạc trong `src/lib/*` ([`order-aggregate.ts`](../../services/payment-service/src/lib/order-aggregate.ts#L1-L215), [`earnings-service.ts`](../../services/payment-service/src/lib/earnings-service.ts#L1-L326)).

2. **[HIGH] Chia đôi Prisma Client giữa Controller (`this.prisma`) và `src/lib/*` (`import prisma from './prisma.js'`):**
   - **Dẫn chứng:** Khi [`OrderController`](../../services/payment-service/src/order/order.controller.ts#L317) mở transaction trên `this.prisma` (`PrismaService`) rồi gọi `upsertOrderAggregate(tx, ...)` thì dùng `tx`, nhưng khi các hàm mặc định trong [`order-aggregate.ts`](../../services/payment-service/src/lib/order-aggregate.ts#L98), [`earnings-service.ts`](../../services/payment-service/src/lib/earnings-service.ts#L94), [`outbox.ts`](../../services/payment-service/src/lib/outbox.ts#L101), [`audit.ts`](../../services/payment-service/src/lib/audit.ts) chạy độc lập, chúng sử dụng instance `prisma` thứ hai từ [`src/lib/prisma.ts`](../../services/payment-service/src/lib/prisma.ts#L1-L19).

3. **[MEDIUM] Hardcode Heuristic của Test Fixture ngay trong Production Code (`ReconciliationService`) & Dùng `console.error` thô:**
   - **Dẫn chứng:**
     - Trong [`ReconciliationService.scan`](../../services/payment-service/src/reconciliation/reconciliation.service.ts#L268), code production kiểm tra `const expectedTestFixture = order.userId.startsWith('p2-') || courseId.startsWith('b200');` để hạ mức độ nghiêm trọng từ `CRITICAL` xuống `WARNING` khi đơn hàng đã thanh toán nhưng thiếu enrollment!
     - Trong [`src/lib/earnings-service.ts`](../../services/payment-service/src/lib/earnings-service.ts#L111), worker giải phóng doanh thu dùng `console.error(JSON.stringify(...))` thay vì `@lms/logger`.

---

### 2.5. `services/auth-service`

#### A. Cấu trúc AS-IS của `auth-service`
```text
services/auth-service/
├── prisma/schema.prisma          # 522 dòng: 17 models, 12 enums
└── src/
    ├── main.ts                   # Bootstrap HTTP + ValidationPipe + 2 Outbox workers
    ├── app.module.ts             # 7 modules: PrismaModule, AuthModule, AdminModule, InternalModule, InstructorRequestModule, SupportModule, CleanupModule
    ├── auth/                     # AuthController (489 LOC), AuthService (1,882 LOC), EmailVerificationService (550 LOC), CreatorAccessService (358 LOC), CreatorInvitationOutbox (247 LOC), GoogleOAuthConfig, CurrentAccountGuard
    ├── admin/                    # AdminController (362 LOC), AdminService (889 LOC)
    ├── instructor-request/       # InstructorRequestController (86 LOC), InstructorRequestService (470 LOC)
    ├── support/                  # SupportController (152 LOC), SupportService (341 LOC)
    ├── internal/                 # InternalController (119 LOC), InternalService (300 LOC)
    ├── cleanup/                  # CleanupService (cron dọn token/session hết hạn)
    ├── notification-outbox/      # NotificationOutbox (274 LOC)
    └── lib/                      # redis.ts, jwt.ts, audit.ts, http.ts, load-env.ts
```

#### B. Các vấn đề cấu trúc trong `auth-service` (Xếp theo mức độ nghiêm trọng)

1. **[HIGH] Hai Luồng Onboarding Creator Chồng chéo (`InstructorRequestModule` vs `CreatorAccessService`) & Khởi tạo DI Trùng lặp:**
   - **Dẫn chứng:**
     - Hệ thống tồn tại song song mô hình cũ [`InstructorRequestService`](../../services/auth-service/src/instructor-request/instructor-request.service.ts#L130-L470) (với [`InstructorRequestController`](../../services/auth-service/src/instructor-request/instructor-request.controller.ts#L13-L45) mở đồng thời 2 bộ route trùng nhau `/api/instructor-requests` và `/api/creator-applications`) và mô hình mới [`CreatorAccessService`](../../services/auth-service/src/auth/creator-access.service.ts#L73-L358) (`CreatorInvitation`, `CreatorCapability`).
     - [`CreatorAccessService`](../../services/auth-service/src/auth/creator-access.service.ts#L73) vừa được khai báo trong `providers` của [`AuthModule`](../../services/auth-service/src/auth/auth.module.ts#L13), vừa được khai báo lại trong `providers` của [`InstructorRequestModule`](../../services/auth-service/src/instructor-request/instructor-request.module.ts#L10) (tạo 2 singleton khác nhau), lại vừa có fallback `private readonly creatorAccess: CreatorAccessService = new CreatorAccessService(prisma)` ngay trong constructor của [`InstructorRequestService`](../../services/auth-service/src/instructor-request/instructor-request.service.ts#L131-L134).

2. **[HIGH] Ba Cơ chế Gửi Email / Notification Outbox Bất nhất trong cùng một Service:**
   - **Dẫn chứng:**
     1. [`NotificationOutbox`](../../services/auth-service/src/notification-outbox/notification-outbox.ts#L1-L274): Polling bảng `NotificationOutbox` mỗi 2 giây để gọi sang `notification-service`.
     2. [`CreatorInvitationOutbox`](../../services/auth-service/src/auth/creator-invitation-outbox.ts#L1-L247): Một worker polling thứ hai có cấu trúc gần như y hệt nhưng quét riêng bảng `CreatorInvitationEmailOutbox`.
     3. **Fire-and-forget `setImmediate(() => axios.post(...))` không qua Outbox:** Trong [`EmailVerificationService.dispatchOtpEmail`](../../services/auth-service/src/auth/email-verification.service.ts#L492-L541) và [`AuthService.sendPasswordResetEmail`](../../services/auth-service/src/auth/auth.service.ts#L954-L999), email OTP/Reset được bắn qua `setImmediate` trực tiếp bằng `axios.post` mà không lưu vào bảng outbox.

3. **[HIGH] "God Services" [`AuthService`](../../services/auth-service/src/auth/auth.service.ts#L1-L1882) (1,882 dòng) & [`AdminService`](../../services/auth-service/src/admin/admin.service.ts#L1-L889) (889 dòng):**
   - **Dẫn chứng:** `AuthService` ôm trọn Local Auth, Refresh Token/Session family revocation, Google OAuth PKCE/handoff/exchange (`#L1090-L1579` ~490 dòng), Password Reset, User Profile, và gọi sang `media-service` để verify avatar (`#L1774-L1844`). `AdminService` trộn lẫn quản lý User, máy trạng thái duyệt `CreatorCredential`, `AuditLog`, `SystemConfig`, tập người nhận Broadcast, và quản lý `SupportTicket`.

4. **[MEDIUM-HIGH] Thiếu `@relation` Ngoại khóa trong cùng Database & Copy-Paste Logic giữa `AdminService` và `SupportService`:**
   - **Dẫn chứng:**
     - Trong [`auth-service/prisma/schema.prisma`](../../services/auth-service/prisma/schema.prisma#L226-L289), các trường `InstructorRequest.userId` (`#L226`), `SupportTicket.userId` (`#L256`), và `SupportTicketReply.actorUserId` (`#L289`) nằm chung database với bảng `User` nhưng **không khai báo `@relation`**, buộc code phải query 2 bước (`fetchUsers`) rồi ghép tay trong bộ nhớ.
     - Toàn bộ `SUPPORT_TICKET_SELECT`, `enrichTicket`, `fetchUsers`, và `replySupportTicket` bị copy-paste giữa [`AdminService`](../../services/auth-service/src/admin/admin.service.ts#L67-L166) (và `#L817-L888`) với [`SupportService`](../../services/auth-service/src/support/support.service.ts#L11-L131) (và `#L248-L339`).

5. **[MEDIUM] `ValidationPipe` Vô tác dụng, Truy vấn DB Kép trên mỗi Request & Hardcode Test UUIDs:**
   - **Dẫn chứng:**
     - [`auth-service/src/main.ts`](../../services/auth-service/src/main.ts#L25-L31) bật global `ValidationPipe`, nhưng không có bất kỳ DTO class nào dùng `class-validator`; các controller nhận `@Body() body: any` hoặc `unknown`.
     - [`SupportController`](../../services/auth-service/src/support/support.controller.ts#L11) gắn `CurrentAccountGuard` (chạy `prisma.user.findUnique`), rồi ngay đầu mỗi hàm của [`SupportService`](../../services/auth-service/src/support/support.service.ts#L65-L77) lại gọi `this.assertActiveAccount(userId)` thực hiện lại đúng câu `prisma.user.findUnique` đó một lần nữa.
     - [`InternalService`](../../services/auth-service/src/internal/internal.service.ts#L11-L16) hardcode danh sách `NON_PUBLIC_TECHNICAL_CREATOR_IDS` chứa các UUID tài khoản test ngay trong source production.

---

### 2.6. `services/media-service`

#### A. Cấu trúc AS-IS của `media-service`
```text
services/media-service/
├── prisma/schema.prisma          # 79 dòng: 1 model duy nhất (MediaAsset), 3 enums
└── src/
    ├── main.ts                   # Bootstrap HTTP
    ├── app.module.ts             # 3 modules: PrismaModule, StorageModule, MediaModule
    ├── prisma/                   # PrismaService
    ├── storage/                  # index.ts (606 LOC - chứa cả CloudinaryStorageProvider!), local-storage.provider.ts, s3-storage.provider.ts
    ├── upload/                   # UploadController (1,100 LOC) — KHÔNG có UploadModule hay UploadService; companion-image-file.ts
    └── media/                    # MediaModule (đăng ký cả MediaController & UploadController), MediaController (1,325 LOC) — KHÔNG có MediaService; CompanionAttachmentService (570 LOC), mux-video.service.ts
```

#### B. Các vấn đề cấu trúc trong `media-service` (Xếp theo mức độ nghiêm trọng)

1. **[CRITICAL] Hoàn toàn không có `MediaService` và `UploadService` — 52% Codebase nằm trong 2 God Controllers (`UploadController` & `MediaController`):**
   - **Dẫn chứng:**
     - [`UploadController`](../../services/media-service/src/upload/upload.controller.ts#L228-L1100) (1,100 dòng) trực tiếp đọc byte stream từ request ghi ra đĩa tạm (`spoolPrivateUpload` `#L246-L296`), kiểm tra magic bytes, gọi thẳng `this.prisma.mediaAsset.*`, điều phối upload Cloudinary/S3/Local, khởi tạo Mux video asset (`#L446-L699`), và gọi `await import('@lms/logger')` động ngay bên trong khối `catch` (`#L1090`).
     - [`MediaController`](../../services/media-service/src/media/media.controller.ts#L140-L1325) (1,325 dòng) chứa luôn cả health check (`/health`, `/readyz` `#L149-L178`), bộ biến đổi phụ đề SRT sang WebVTT (`#L131-L138`, `#L554-L565`), ký playback token Mux (`#L351-L398`), và một máy trạng thái dài 255 dòng (`remediatePrivateDelivery` `#L992-L1246`) để di trú tài sản Cloudinary cũ từ public sang authenticated!

2. **[HIGH] Khóa Tuần tự Toàn cục (`SELECT pg_advisory_xact_lock(0, 0)`) làm nghẽn toàn bộ lượt tải ảnh Companion:**
   - **Dẫn chứng:** Trong [`CompanionAttachmentService.allocateAttachment`](../../services/media-service/src/media/companion-attachment.service.ts#L95), khi cấp phát attachment cho AI Companion, hệ thống gọi `await tx.$executeRaw\`SELECT pg_advisory_xact_lock(0, 0)\`` với hằng số cố định `(0, 0)` thay vì khóa theo `ownerId` hoặc `conversationId`, khiến mọi lượt upload ảnh của mọi người dùng trên toàn hệ thống bị xếp hàng tuần tự qua một khóa duy nhất.

3. **[MEDIUM-HIGH] Quá tải Bảng đơn `MediaAsset` & Phân tán Kiểm tra Quyền truy cập (`COMPANION_PRIVATE`):**
   - **Dẫn chứng:** Bảng duy nhất [`MediaAsset`](../../services/media-service/prisma/schema.prisma#L38-L79) gánh cả video/tài liệu khóa học, hồ sơ minh chứng Creator, và ảnh đính kèm tạm thời của AI Companion (`companionConversationId`, `payloadExpiresAt`, `purgedAt`), buộc [`UploadController`](../../services/media-service/src/upload/upload.controller.ts#L842-L844) và [`MediaController`](../../services/media-service/src/media/media.controller.ts#L229-L231) phải rải câu lệnh `if (media.accessClass === 'COMPANION_PRIVATE') return 404` lặp đi lặp lại ở 6 endpoints khác nhau.

4. **[MEDIUM] Phá vỡ DI (`new LocalStorageProvider()`), Dead Code và `@Roles` Decorator không có Guard thực thi:**
   - **Dẫn chứng:**
     - Dù đã inject `StorageService`, [`UploadController`](../../services/media-service/src/upload/upload.controller.ts#L980) và [`MediaController`](../../services/media-service/src/media/media.controller.ts#L411-L466) vẫn gọi `new LocalStorageProvider()` trực tiếp.
     - Toàn bộ `CloudinaryStorageProvider` (570 dòng) bị viết nhét trực tiếp vào barrel file [`src/storage/index.ts`](../../services/media-service/src/storage/index.ts#L88-L598).
     - Các hàm đọc kích thước ảnh thủ công trong [`companion-image-file.ts`](../../services/media-service/src/upload/companion-image-file.ts#L34-L165) là dead code trong runtime (chỉ gọi trong test) vì [`CompanionAttachmentService`](../../services/media-service/src/media/companion-attachment.service.ts#L283) đã chuyển sang dùng `sharp`.
     - [`UploadController`](../../services/media-service/src/upload/upload.controller.ts#L298-L701) gắn `@Roles('creator', 'admin')` nhưng `@UseGuards(AuthGuard)` ở cấp class không có `RolesGuard`, khiến decorator `@Roles` hoàn toàn vô tác dụng (phải kiểm tra lại bằng hàm `ensureUploadRole` bên trong thân hàm).

---

### 2.7. `services/notification-service`

#### A. Cấu trúc AS-IS của `notification-service`
```text
services/notification-service/
├── prisma/schema.prisma          # 149 dòng: 3 models (Notification, NotificationBroadcast, NotificationBroadcastRecipient), 6 enums
└── src/
    ├── main.ts                   # Bootstrap HTTP
    ├── app.module.ts             # 2 modules: PrismaModule, NotificationModule
    ├── prisma/                   # PrismaService
    ├── notification/             # NotificationController (1,206 LOC) — KHÔNG có NotificationService chung; NotificationEventsService (663 LOC - Kafka consumer); NotificationBroadcastService (350 LOC)
    └── lib/                      # mailer.ts (327 LOC), user.ts (109 LOC), http.ts, load-env.ts
```

#### B. Các vấn đề cấu trúc trong `notification-service` (Xếp theo mức độ nghiêm trọng)

1. **[HIGH] Thiếu `NotificationService` cốt lõi — [`NotificationController`](../../services/notification-service/src/notification/notification.controller.ts#L292-L1206) (1,206 dòng) ôm trọn DB & SMTP:**
   - **Dẫn chứng:** 9/16 endpoints trong [`NotificationController`](../../services/notification-service/src/notification/notification.controller.ts#L292-L1206) không đi qua bất kỳ service nào mà trực tiếp chạy Prisma query/transaction và gọi SMTP ngay trong controller, đặc biệt là máy trạng thái gửi email bảo mật `deliverAuthSecurityEmail` (`#L650-L738`), `createAuthSecurityNotification` (`#L740-L882`), dọn dẹp retention (`#L1010-L1056`), và 3 endpoints nội bộ gửi email OTP/Reset/Creator Invitation (`#L1058-L1205`).

2. **[HIGH] Hai Cơ chế Khởi tạo SMTP Transport và Gửi Email Mâu thuẫn nhau trong [`src/lib/mailer.ts`](../../services/notification-service/src/lib/mailer.ts#L1-L327):**
   - **Dẫn chứng:**
     - **Cơ chế 1 (`transporter` + `sendEmail` tại [`#L5-L46`](../../services/notification-service/src/lib/mailer.ts#L5-L46)):** Được gọi bởi [`NotificationEventsService`](../../services/notification-service/src/notification/notification-events.service.ts#L4) cho email thanh toán/ghi danh/hoàn thành khóa học. Cơ chế này đọc `process.env.SMTP_*` **một lần duy nhất lúc nạp module**, không có timeout cấu hình, **không kiểm tra `AUTH_EMAIL_MODE` (`mock` vs `smtp`)**, và **không áp dụng `AUTH_DEV_EMAIL_REDIRECT`**.
     - **Cơ chế 2 (`sendAuthEmail` tại [`#L213-L327`](../../services/notification-service/src/lib/mailer.ts#L213-L327)):** Được gọi bởi [`NotificationController`](../../services/notification-service/src/notification/notification.controller.ts#L10) cho email xác thực. Cơ chế này có kiểm tra `AUTH_EMAIL_MODE`, `AUTH_DEV_EMAIL_REDIRECT`, và timeout (`AUTH_SMTP_TIMEOUTS`), nhưng lại gọi `nodemailer.createTransport(...)` **tạo mới hoàn toàn trên mỗi lần gửi email** (`#L276-L283`) mà không tái sử dụng kết nối.

3. **[MEDIUM] Cập nhật Tuần tự N+1 trong Vòng lặp Khôi phục Lỗi Broadcast:**
   - **Dẫn chứng:** Trong [`NotificationBroadcastService.processNextBatch`](../../services/notification-service/src/notification/notification-broadcast.service.ts#L185-L198), khi gửi batch thất bại, code chạy vòng lặp `for (const recipient of claimed)` và gọi `await this.prisma.notificationBroadcastRecipient.updateMany(...)` tuần tự tới 100 lần thay vì gom nhóm theo trạng thái (`FAILED` vs `PENDING`).

---

## Phần 3. Bảng Tổng hợp Đối chiếu ADR & Ma trận Rủi ro Kiến trúc

| Chuẩn / ADR | Mục tiêu Kiến trúc | Hiện trạng Thực tế trong Source Code (AS-IS) | Mức độ Tuân thủ / Độ lệch |
| :--- | :--- | :--- | :--- |
| **[MASTER-PRODUCT-PLAN.md](../roadmap/MASTER-PRODUCT-PLAN.md)** | Mô hình Canonical duy nhất: `RoadmapCatalogState` + `CreatorLearningPath` + `PersonalRoadmap`. | Code & bảng DB của 4 thế hệ cũ (`Foundation`, `GoalPack`, `PlatformLearningPath`, `KnowledgeGraph`) vẫn nằm chung trong `course-service` và `learning-service`, dùng chung bảng `KnowledgeResourceMapping`, và `PublicDiscoveryV2Service` vẫn đang tìm kiếm trên bảng cũ. | **Lệch cấu trúc nặng (`CRITICAL`)** — Chưa tách/dọn dẹp các tầng di sản sau khi dựng Canonical model. |
| **[ADR-001](../decisions/ADR-001-database-per-service-and-contract-boundaries.md)** | Database-per-service, cô lập dữ liệu qua API/Event contract. | Tuân thủ tốt việc tách DB vật lý giữa các service, **ngoại trừ** 8 bảng AI/Companion/Operator cũ (`LearningOperatorTask`, `LearningCompanionConversation`...) đang bị định nghĩa trùng lặp ở cả `learning-service/prisma/schema.prisma` và `ai-service/prisma/schema.prisma`. | **Tuân thủ một phần (`HIGH` schema residue)** — Cần dọn residue G0 ở `learning-service`. |
| **[ADR-002](../decisions/ADR-002-transactional-outbox-and-idempotent-consumers.md)** | Transactional Outbox & Idempotent Consumers. | Đã áp dụng Outbox cho Kafka events, nhưng worker outbox/consumer trong `course`, `learning`, `payment` dùng `src/lib/prisma.ts` (Pool #2) tách rời khỏi `PrismaService` (Pool #1). `auth-service` vẫn còn gửi email OTP/Reset qua `setImmediate` + `axios` không qua Outbox, và `course-service` vẫn còn file dead code `kafka-producer.ts`. | **Lệch thực thi (`HIGH`)** — Nhân đôi DB pool & bất nhất ở `auth-service`. |
| **[ADR-003](../decisions/ADR-003-kafka-dlq-and-replay-governance.md)** | `learning-service` sở hữu tập trung DLQ & Replay Governance. | `learning-service` đã làm chủ DLQ (`DlqController` 732 dòng), nhưng `course-service` vẫn giữ `DlqModule` + `FailedEvent` mồ côi không có writer. | **Tuân thủ logic, dư thừa code cũ (`MEDIUM`)**. |
| **[ADR-006](../decisions/ADR-006-course-versioning-and-publish-gate.md) / [ADR-007](../decisions/ADR-007-version-bound-enrollment-and-learner-evidence.md) / [ADR-009](../decisions/ADR-009-completion-decisions-and-certificate-lifecycle.md)** | Versioning khóa học, Enrollment gắn version, Completion Decision & Certificate. | Đúng invariant nghiệp vụ, nhưng toàn bộ logic được nhét trực tiếp vào 2 God Controllers: [`CourseController`](../../services/course-service/src/course/course.controller.ts#L1-L3567) (3,567 dòng) và [`LearningController`](../../services/learning-service/src/learning/learning.controller.ts#L1-L4016) (4,016 dòng). | **Vi phạm phân tầng nghiêm trọng (`CRITICAL`)**. |
| **[NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md](../ai-agent/NEXEDU-AGENT-ARCHITECTURE-STANDARDS.md)** | Tách `ai-service` (Companion/Operator/Capabilities) và `learning-service` (`AgentFacade`/`AgentOwner`). | `ai-service` tổ chức đúng chuẩn, nhưng `CompanionService` dài 5,433 dòng; bên `learning-service` vẫn để lại ~7,000 dòng `learning-companion/` và `learning-operator/` không wire vào `AppModule` nhưng `AgentOwnerService` lại import ngược vào đó. | **Rủi ro phụ thuộc ngầm (`CRITICAL`)**. |

---

## Phần 4. 5 Trọng tâm Cốt lõi làm Cơ sở cho Phiên Lập Kế hoạch Tái cấu trúc (Refactoring Plan)

1. **Xử lý phụ thuộc ngược & dọn dẹp di sản G0 / Legacy Domain:**
   - Tách các helper đang bị `AgentOwnerModule` import khỏi `learning-service/src/learning-{companion,operator}`, cô lập/loại bỏ ~8,450 dòng code unwired ở `learning-service` và 4 thế hệ curriculum cũ (`Foundation`, `GoalPack`, `Catalog`, `Knowledge`) ở `course-service`.
2. **Hợp nhất Prisma Lifecycle (Xóa bỏ Dual Pool):**
   - Loại bỏ hoàn toàn `src/lib/prisma.ts` ở `course-service`, `learning-service`, `payment-service` và chuyển các worker/helper sang nhận `PrismaService` qua NestJS DI.
3. **Tách tầng Service khỏi các God Controllers & Hollow Modules:**
   - Trọng tâm là `LearningController` (4,016 LOC), `CourseController` (3,567 LOC), `InternalController` (2,001 LOC), `OrderController` (1,989 LOC), `MediaController` (1,325 LOC), `NotificationController` (1,206 LOC), `UploadController` (1,100 LOC) và 7 module rỗng của `payment-service`.
4. **Chia nhỏ trách nhiệm trong `ai-service/CompanionService` (5,433 LOC) & Đồng bộ SMTP/Outbox ở `auth-service` + `notification-service`.**
5. **Chuẩn hóa Shared Infrastructure vào `@lms/*`:**
   - Hợp nhất `load-env`, `ActiveAccountGuard`, `HttpExceptionFilter` (bổ sung cho `ai-service`), `LoggingMiddleware` (bổ sung cho `learning`, `notification`, `ai`), kích hoạt `@lms/env-validator` và sửa khóa `pg_advisory_xact_lock(0, 0)` ở `media-service`.
