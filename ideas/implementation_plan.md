# Báo cáo Service Consolidation — Đánh giá & Kế hoạch Tinh gọn

> **Mục tiêu:** Giảm độ phức tạp hệ thống, loại bỏ sự dư thừa, hợp nhất các service bị tách nhỏ không cần thiết  
> **Ràng buộc:** Không bổ sung service/kiến trúc mới. Chỉ cleanup, consolidation, simplification  
> **Ngày:** 25-06-2026

---

## 1. Tổng quan Kiến trúc Hiện tại

### 1.1 Bản đồ 8 Services

| # | Service | Port | Models | Tổng code src | Kafka | DB riêng | Phụ thuộc vào |
|---|---------|------|--------|---------------|-------|----------|---------------|
| 1 | [auth-service](file:///f:/PROJECT_HK8/nexedu/services/auth-service/src) | 3101 | 6 (User, RefreshToken, AuditLog, SystemConfig, SupportTicket, InstructorRequest) | ~52 KB | ❌ | auth_db | — |
| 2 | [course-service](file:///f:/PROJECT_HK8/nexedu/services/course-service/src) | 3002 | 10 (Course, Chapter, Lesson, Category, Review, Transcript, TranscriptJob, EnrollmentSignal, CertificateTemplate, InstructorProfile) | ~200 KB | ✅ Producer + Consumer | course_db | — |
| 3 | [learning-service](file:///f:/PROJECT_HK8/nexedu/services/learning-service/src) | 3006 | 4 (Enrollment, LessonProgress, Certificate, FailedEvent, OutboxEvent) | ~55 KB | ✅ Producer + Consumer | learning_db | course-service (REST) |
| 4 | [payment-service](file:///f:/PROJECT_HK8/nexedu/services/payment-service/src) | 3003 | 8 (Order, OrderEvent, VNPayAudit, InstructorEarning, InstructorPayoutProfile, Payout, OutboxEvent) | ~95 KB | ✅ Producer + Consumer | payment_db | auth-service, course-service (REST) |
| 5 | [media-service](file:///f:/PROJECT_HK8/nexedu/services/media-service/src) | 3004 | 1 (MediaAsset) | ~55 KB | ❌ | media_db | — |
| 6 | [notification-service](file:///f:/PROJECT_HK8/nexedu/services/notification-service/src) | 3005 | 1 (Notification) | ~22 KB | ✅ Consumer only | notification_db | auth-service (REST) |
| 7 | [community-service](file:///f:/PROJECT_HK8/nexedu/services/community-service/src) | 3007 | 5 (CommunityPost, Question, Answer, QuestionUpvote, AnswerUpvote) | ~56 KB | ❌ | community_db | auth-service, learning-service, course-service (REST) |
| 8 | [ai-service](file:///f:/PROJECT_HK8/nexedu/services/ai-service/src) | 3008 | 1 (AiQuizSession) | ~17 KB | ❌ | ai_db | course-service (REST) |

### 1.2 Chi phí Vận hành mỗi Service

Mỗi service đòi hỏi:
- 1 process riêng (port, memory, startup time)
- 1 database riêng (Neon PostgreSQL — tối đa 10 DB miễn phí)
- 1 Prisma schema + migration riêng
- 1 bộ guards/filters/middleware trùng lặp (~5-8 files boilerplate)
- Kong routes riêng
- Docker container riêng (production)

**Với 8 services → 8 databases, 8 processes, ~40+ files boilerplate trùng lặp**

---

## 2. Đánh giá Từng Service

### 2.1 ✅ GIỮ NGUYÊN — auth-service

| Tiêu chí | Đánh giá |
|----------|----------|
| Ranh giới nghiệp vụ | **Rõ ràng** — Quản lý users, JWT, roles, audit, system config |
| Trách nhiệm độc lập | **Có** — Không service nào khác nên biết cách hash password hay tạo JWT |
| Khối lượng code | Trung bình (~52 KB) — phù hợp cho 1 service |
| Coupling | Thấp — các service khác chỉ gọi internal API để lấy user info |

**Phán quyết: GIỮ NGUYÊN** — Auth là bounded context rõ ràng nhất.

---

### 2.2 ✅ GIỮ NGUYÊN — course-service

| Tiêu chí | Đánh giá |
|----------|----------|
| Ranh giới nghiệp vụ | **Rõ ràng** — Quản lý catalog: courses, chapters, lessons, categories, reviews |
| Trách nhiệm độc lập | **Có** — Là source of truth cho nội dung khóa học |
| Khối lượng code | Lớn (~200 KB) — đã lớn, cần cẩn thận khi merge thêm |
| Coupling | Trung bình — nhiều service khác phụ thuộc (internal APIs) |

**Phán quyết: GIỮ NGUYÊN** — Core domain lớn nhất. Cần tách controller thay vì merge thêm code vào.

---

### 2.3 ✅ GIỮ NGUYÊN — learning-service

| Tiêu chí | Đánh giá |
|----------|----------|
| Ranh giới nghiệp vụ | **Rõ ràng** — Enrollment, tiến độ học tập, certificates |
| Trách nhiệm độc lập | **Có** — Owns access control cho learning content |
| Khối lượng code | Trung bình (~55 KB) |
| Coupling | Trung bình — phụ thuộc course-service cho metadata |

**Phán quyết: GIỮ NGUYÊN** — Bounded context sạch, có transactional outbox và Kafka riêng.

---

### 2.4 ✅ GIỮ NGUYÊN — payment-service

| Tiêu chí | Đánh giá |
|----------|----------|
| Ranh giới nghiệp vụ | **Rõ ràng** — Thanh toán, VNPay, thu nhập, chi trả |
| Trách nhiệm độc lập | **Có** — Dữ liệu tài chính cần cách ly |
| Khối lượng code | Trung bình (~95 KB) |
| Coupling | Trung bình — phụ thuộc auth + course cho validation |

**Phán quyết: GIỮ NGUYÊN** — Tài chính/thanh toán PHẢI tách riêng. Có event sourcing + outbox.

---

### 2.5 ✅ GIỮ NGUYÊN — media-service

| Tiêu chí | Đánh giá |
|----------|----------|
| Ranh giới nghiệp vụ | **Có** — Quản lý file upload, S3 presigned URLs, storage abstraction |
| Trách nhiệm độc lập | **Có** — Storage logic (S3, local, Cloudinary) là concern riêng biệt |
| Khối lượng code | Trung bình (~55 KB) — bao gồm storage interface/implementation |
| Coupling | Thấp — không phụ thuộc service nào |

**Phán quyết: GIỮ NGUYÊN** — Mặc dù nhỏ, media-service có storage abstraction layer (interface + 2 implementations + tests) tạo ranh giới kỹ thuật rõ ràng. Merge vào course-service sẽ làm service đã 200KB càng phình hơn mà không giải quyết vấn đề gì.

---

### 2.6 🔴 HỢP NHẤT — notification-service → auth-service

| Tiêu chí | Đánh giá |
|----------|----------|
| Ranh giới nghiệp vụ | **Mờ nhạt** — Chỉ consume Kafka events và lưu notification |
| Trách nhiệm độc lập | **Không thực sự** — Toàn bộ logic chỉ là: nhận event → tạo record → gửi email |
| Khối lượng code | **Rất nhỏ** (~22 KB tổng cộng, chỉ 1 model, 1 controller, 1 event listener) |
| Coupling | **Cao** — Phải gọi REST đến auth-service để lấy email/name người dùng |

**Lý do hợp nhất:**

1. **Chỉ 1 model (Notification)** — quá nhỏ cho 1 service riêng
2. **Phụ thuộc ngược auth-service** — gọi `/internal/users/:id` để lấy email → nếu merge, truy vấn trực tiếp DB, loại bỏ REST call
3. **Không có business logic phức tạp** — chỉ là Kafka consumer + Prisma upsert + Nodemailer
4. **Giảm 1 database**, 1 process, 1 deployment, ~8 files boilerplate trùng lặp
5. auth-service đã quản lý users — notification gắn liền với user context

**Thành phần cần di chuyển:**

| Từ notification-service | Sang auth-service |
|------------------------|-------------------|
| `Notification` model (schema.prisma) | Thêm vào auth schema |
| [notification.controller.ts](file:///f:/PROJECT_HK8/nexedu/services/notification-service/src/controllers/notification.controller.ts) (308 dòng) | Module mới `notification/` trong auth-service |
| [notification-events.service.ts](file:///f:/PROJECT_HK8/nexedu/services/notification-service/src/notification-events.service.ts) (220 dòng) | Module mới `notification/` trong auth-service |
| [mailer.ts](file:///f:/PROJECT_HK8/nexedu/services/notification-service/src/lib/mailer.ts) | `lib/mailer.ts` trong auth-service |
| [user.ts](file:///f:/PROJECT_HK8/nexedu/services/notification-service/src/lib/user.ts) | **XÓA** — truy vấn trực tiếp DB thay vì REST |

---

### 2.7 🔴 HỢP NHẤT — ai-service → learning-service

| Tiêu chí | Đánh giá |
|----------|----------|
| Ranh giới nghiệp vụ | **Mờ nhạt** — Quiz là phần của trải nghiệm học tập, không phải domain riêng |
| Trách nhiệm độc lập | **Không** — Chỉ CRUD quiz sessions, chấm điểm, tra cứu lịch sử |
| Khối lượng code | **Rất nhỏ** (~17 KB, chỉ 1 model, 1 controller, 1 service) |
| Coupling | **Cao** — Phụ thuộc course-service cho transcript context |

**Lý do hợp nhất:**

1. **Chỉ 1 model (AiQuizSession)** — quá nhỏ cho 1 service riêng với database, boilerplate riêng
2. **Quiz thuộc domain learning** — kết quả quiz đánh giá tiến độ học tập, gắn liền với enrollment/progress
3. **Giảm 1 database**, 1 process, 1 deployment, loại bỏ toàn bộ boilerplate riêng
4. **ai-service có nhiều vấn đề kỹ thuật riêng**: dùng `ioredis` thay vì `@lms/cache`, dùng `class-validator` thay vì Zod, tự tạo `lib/env.ts` thay vì `@lms/env-validator`, `helmet` version cũ
5. Khi merge, quiz vẫn gọi course-service REST cho transcript context (giống learning-service hiện tại đã gọi course-service)

**Thành phần cần di chuyển:**

| Từ ai-service | Sang learning-service |
|--------------|----------------------|
| `AiQuizSession` model (schema.prisma) | Thêm vào learning schema |
| [quiz.controller.ts](file:///f:/PROJECT_HK8/nexedu/services/ai-service/src/quiz/quiz.controller.ts) (73 dòng) | Module mới `quiz/` trong learning-service |
| [quiz.service.ts](file:///f:/PROJECT_HK8/nexedu/services/ai-service/src/quiz/quiz.service.ts) (134 dòng) | Module mới `quiz/` trong learning-service |
| Custom decorators (`UserId`, `TraceId`) | Dùng pattern hiện có của learning-service |
| `lib/cache.ts` (ioredis) | **XÓA** — dùng `@lms/cache` nếu cần, hoặc bỏ |

---

### 2.8 🔴 HỢP NHẤT — community-service → course-service

| Tiêu chí | Đánh giá |
|----------|----------|
| Ranh giới nghiệp vụ | **Gắn chặt với courses** — Q&A tham chiếu courseId/lessonId; Community feed là tính năng phụ |
| Trách nhiệm độc lập | **Không thực sự** — Chức năng Q&A gắn liền với khóa học, cần enrollment check |
| Khối lượng code | Trung bình (~56 KB) nhưng community-service phải gọi REST đến 3 service khác |
| Coupling | **Rất cao** — Phụ thuộc auth-service, learning-service, course-service qua REST |

**Lý do hợp nhất:**

1. **Q&A gắn liền với khóa học** — `Question.courseId`, `Question.lessonId` tham chiếu trực tiếp course data. Nếu merge, truy vấn JOIN trực tiếp thay vì REST calls
2. **Coupling rất cao** — [internal-api.service.ts](file:///f:/PROJECT_HK8/nexedu/services/community-service/src/lib/internal-api.service.ts) gọi REST đến 3 services (auth, learning, course) chỉ để kiểm tra enrollment và lấy tên user
3. **Giảm 1 database**, 1 process, loại bỏ 3 REST dependency calls
4. **Community feed** (CommunityPost) là tính năng nhỏ, không cần service riêng

**Thành phần cần di chuyển:**

| Từ community-service | Sang course-service |
|---------------------|---------------------|
| 5 models (Question, Answer, QuestionUpvote, AnswerUpvote, CommunityPost) | Thêm vào course schema |
| [qa.controller.ts](file:///f:/PROJECT_HK8/nexedu/services/community-service/src/qa/qa.controller.ts) (10.7 KB) | Module mới `qa/` trong course-service |
| [qa.service.ts](file:///f:/PROJECT_HK8/nexedu/services/community-service/src/qa/qa.service.ts) (23.6 KB) | Module mới `qa/` trong course-service |
| [community.controller.ts](file:///f:/PROJECT_HK8/nexedu/services/community-service/src/community/community.controller.ts) (5.7 KB) | Module mới `community/` trong course-service |
| [community.service.ts](file:///f:/PROJECT_HK8/nexedu/services/community-service/src/community/community.service.ts) (9.6 KB) | Module mới `community/` trong course-service |
| [internal-api.service.ts](file:///f:/PROJECT_HK8/nexedu/services/community-service/src/lib/internal-api.service.ts) | **Phần lớn XÓA** — enrollment check gọi learning-service nội bộ, course data đã có sẵn |

> [!WARNING]  
> course-service đã lớn (~200 KB). Merge community vào sẽ tăng thêm ~50 KB. Tuy nhiên, code merge là các NestJS modules tách biệt (`qa/`, `community/`), không làm tăng coupling bên trong. Điều kiện tiên quyết: **tách god controllers trước** (Phase 3 Cleanup Plan).

---

## 3. Tổng kết Consolidation

### 3.1 Bản đồ Trước & Sau

```
TRƯỚC (8 services, 8 databases):              SAU (5 services, 5 databases):
┌─────────────────────┐                        ┌─────────────────────┐
│  auth-service       │                        │  auth-service       │
│  (6 models)         │◄──── merge ────────────│  + notification     │
├─────────────────────┤                        │  (7 models)         │
│  notification-svc   │─────────────┘          ├─────────────────────┤
│  (1 model) ─────────┘                        │  course-service     │
├─────────────────────┤                        │  + community/Q&A    │
│  course-service     │◄──── merge ────────────│  (15 models)        │
│  (10 models)        │                        ├─────────────────────┤
├─────────────────────┤                        │  learning-service   │
│  community-service  │─────────────┘          │  + quiz             │
│  (5 models) ────────┘                        │  (6 models)         │
├─────────────────────┤                        ├─────────────────────┤
│  learning-service   │◄──── merge ────────────│  payment-service    │
│  (4 models)         │                        │  (8 models)         │
├─────────────────────┤                        ├─────────────────────┤
│  ai-service         │─────────────┘          │  media-service      │
│  (1 model) ─────────┘                        │  (1 model)          │
├─────────────────────┤                        └─────────────────────┘
│  payment-service    │  (giữ nguyên)
│  (8 models)         │
├─────────────────────┤
│  media-service      │  (giữ nguyên)
│  (1 model)          │
└─────────────────────┘
```

### 3.2 Lợi ích Định lượng

| Chỉ số | Trước | Sau | Giảm |
|--------|-------|-----|------|
| Số services | 8 | 5 | **-3 (37.5%)** |
| Số databases (Neon) | 8 | 5 | **-3** |
| Số processes chạy đồng thời (dev) | 8 | 5 | **-3** |
| Boilerplate trùng lặp (guards, filters) | ~40+ files | ~25 files | **-15 files** |
| REST cross-service calls | 7 calls | **3 calls** | **-4 calls** |
| Docker containers (production) | 8 | 5 | **-3** |
| Tổng thời gian startup (dev) | ~40s | ~25s | **~15s nhanh hơn** |

### 3.3 REST Calls Loại bỏ Được

| Call hiện tại | Lý do loại bỏ |
|---------------|---------------|
| notification → auth (`/internal/users/:id`) | Merge notification vào auth → truy vấn DB trực tiếp |
| community → auth (`/internal/users/:id`) | Merge community vào course, dùng auth internal API chung |
| community → learning (`/internal/enrollment/check`) | Merge community vào course, gọi learning trực tiếp (giống hiện tại course gọi) |
| community → course (metadata) | Merge community vào course → truy vấn DB trực tiếp |

---

## 4. Impact Analysis Chi tiết

### 4.1 Merge notification-service → auth-service

| Hạng mục | Chi tiết |
|----------|----------|
| **Rủi ro** | 🟢 Thấp |
| **Effort** | 4-6 giờ |
| **Schema changes** | Thêm `Notification` model + enums vào auth-service schema.prisma |
| **Migration** | Cần migrate data từ notification_db sang auth_db (nếu có data production) |
| **Kong routes** | Cập nhật routes `/notifications/*` → trỏ về auth-service port |
| **Kafka** | Thêm `@lms/kafka-client` dependency vào auth-service; di chuyển consumer logic |
| **Frontend** | Không thay đổi — API paths giữ nguyên qua Kong |
| **Dependencies thêm** | `@lms/kafka-client`, `nodemailer`, `@types/nodemailer` |
| **Dependencies xóa** | Toàn bộ notification-service package.json |
| **Files xóa** | ~15 files (toàn bộ `services/notification-service/`) |
| **Files tạo mới** | ~4 files trong `services/auth-service/src/notification/` |
| **Files sửa** | auth-service: `schema.prisma`, `app.module.ts`, `package.json` |

### 4.2 Merge ai-service → learning-service

| Hạng mục | Chi tiết |
|----------|----------|
| **Rủi ro** | 🟢 Thấp |
| **Effort** | 3-5 giờ |
| **Schema changes** | Thêm `AiQuizSession` model vào learning-service schema.prisma |
| **Migration** | Cần migrate data từ ai_db sang learning_db |
| **Kong routes** | Cập nhật routes `/ai/*` → trỏ về learning-service port |
| **Kafka** | Không thay đổi (ai-service không dùng Kafka) |
| **Frontend** | Không thay đổi — API paths giữ nguyên qua Kong |
| **Dependencies thêm** | Không (learning-service đã có mọi thứ cần thiết) |
| **Dependencies xóa** | `ioredis`, `class-transformer`, `class-validator`, `@nestjs/config`, `pino`, `pino-pretty`, toàn bộ ai-service |
| **Files xóa** | ~20 files (toàn bộ `services/ai-service/`) |
| **Files tạo mới** | ~3 files trong `services/learning-service/src/quiz/` |
| **Files sửa** | learning-service: `schema.prisma`, `app.module.ts`, `index.ts` |

### 4.3 Merge community-service → course-service

| Hạng mục | Chi tiết |
|----------|----------|
| **Rủi ro** | 🟡 Trung bình |
| **Effort** | 6-8 giờ |
| **Điều kiện tiên quyết** | ⚠️ Tách god controllers trong course-service trước (Phase 3) |
| **Schema changes** | Thêm 5 models (Question, Answer, QuestionUpvote, AnswerUpvote, CommunityPost) vào course schema |
| **Migration** | Cần migrate data từ community_db sang course_db |
| **Kong routes** | Cập nhật routes `/community/*`, `/qa/*` → trỏ về course-service port |
| **Kafka** | Không thay đổi (community-service không dùng Kafka) |
| **Frontend** | Không thay đổi — API paths giữ nguyên qua Kong |
| **Dependencies thêm** | Không |
| **Dependencies xóa** | `@nestjs/config`, toàn bộ community-service |
| **Files xóa** | ~15 files (toàn bộ `services/community-service/`) |
| **Files tạo mới** | ~6 files trong `services/course-service/src/qa/` và `src/community/` |
| **Files sửa** | course-service: `schema.prisma`, `app.module.ts` |

---

## 5. Kế hoạch Cleanup Tích hợp (5 Giai đoạn)

### Giai đoạn 0 — Dọn dẹp Không rủi ro (1-2 giờ)

| # | Hành động | Rủi ro |
|---|-----------|--------|
| 0.1 | Xóa thư mục trống `services/course-service/src/routes/` | Không |
| 0.2 | Xóa `apps/web-client/src/app/help/` (redirect-only) | Không |
| 0.3 | Xóa `apps/web-client/src/app/careers/` (ngoài phạm vi) | Không |
| 0.4 | Chuyển scripts test thủ công sang `tests/manual/` | Không |

### Giai đoạn 1 — Vệ sinh Dependencies (2-3 giờ)

| # | Hành động | Rủi ro |
|---|-----------|--------|
| 1.1 | Xóa `express` thừa khỏi payment, notification, media | Thấp |
| 1.2 | Xóa `cors` thừa khỏi các services dùng NestJS enableCors | Thấp |
| 1.3 | Đồng bộ `helmet` → `^8.1.0`, `zod` → `^3.23.8` | Thấp |
| 1.4 | Chuyển `bcryptjs`, `pg` từ root sang script-local | Thấp |

### Giai đoạn 2 — Merge notification-service + ai-service (6-10 giờ)

> Hai service nhỏ nhất, rủi ro thấp nhất — merge trước để lấy momentum.

| # | Hành động | Rủi ro |
|---|-----------|--------|
| 2.1 | Thêm `Notification` model vào auth-service schema | Thấp |
| 2.2 | Di chuyển notification controller + events service vào auth-service | Thấp |
| 2.3 | Thêm Kafka consumer vào auth-service | Thấp |
| 2.4 | Cập nhật Kong routes cho notifications | Thấp |
| 2.5 | Xóa toàn bộ `services/notification-service/` | Thấp |
| 2.6 | Thêm `AiQuizSession` model vào learning-service schema | Thấp |
| 2.7 | Di chuyển quiz controller + service vào learning-service | Thấp |
| 2.8 | Cập nhật Kong routes cho quiz API | Thấp |
| 2.9 | Xóa toàn bộ `services/ai-service/` | Thấp |
| 2.10 | Cập nhật seed script, docker-compose, turbo config | Thấp |
| 2.11 | Chạy build + test toàn bộ | — |

### Giai đoạn 3 — Tách God Controllers + Chuẩn hóa Patterns (6-8 giờ)

> Điều kiện tiên quyết cho merge community-service.

| # | Hành động | Rủi ro |
|---|-----------|--------|
| 3.1 | Tách `course.controller.ts` (57KB) → service layer (course.service.ts) | Trung bình |
| 3.2 | Tách `internal.controller.ts` (33KB) → internal.service.ts | Trung bình |
| 3.3 | Chuẩn hóa entrypoint pattern (tất cả dùng `main.ts` hoặc `index.ts`) | Thấp |
| 3.4 | Loại bỏ FaultInjectionMiddleware khỏi production pipeline | Thấp |
| 3.5 | Gộp code trùng lặp trong cùng 1 service (guards, filters) thành 1 pattern thống nhất | Thấp |

### Giai đoạn 4 — Merge community-service (6-8 giờ)

> Thực hiện sau Phase 3 khi course-service đã được restructure.

| # | Hành động | Rủi ro |
|---|-----------|--------|
| 4.1 | Thêm 5 Q&A + Community models vào course-service schema | Trung bình |
| 4.2 | Di chuyển qa/ module vào course-service | Trung bình |
| 4.3 | Di chuyển community/ module vào course-service | Trung bình |
| 4.4 | Thay thế internal-api.service.ts bằng truy vấn DB trực tiếp | Trung bình |
| 4.5 | Cập nhật Kong routes | Thấp |
| 4.6 | Xóa toàn bộ `services/community-service/` | Thấp |
| 4.7 | Cập nhật seed script, docker-compose, workspace config | Thấp |
| 4.8 | Chạy build + test toàn bộ | — |

---

## 6. Những gì KHÔNG làm (và lý do)

| Đề xuất bị loại | Lý do |
|-----------------|-------|
| Tạo `@lms/nestjs-common` package cho guards/filters | Thêm abstraction layer mới — giải quyết sau consolidation, khi chỉ còn 5 services thì 5 bản sao dễ quản lý hơn 8 |
| Tách media-service vào course-service | course-service đã 200KB, media có storage abstraction riêng, merge chỉ tăng complexity |
| Tạo adaptive-service / orchestrator mới | Ràng buộc — không thêm kiến trúc mới trong giai đoạn cleanup |
| Thêm event bus / message queue mới | Kafka đã đủ, không cần thêm |
| Tách auth-service thành auth + admin | Over-splitting — admin là phần mở rộng tự nhiên của auth |

---

## 7. Câu hỏi Cần Phản hồi Trước Khi Thực hiện

> [!IMPORTANT]
> Vui lòng xác nhận các điểm sau:

1. **Đồng ý giảm 8 → 5 services** theo đề xuất? (notification → auth, ai → learning, community → course)
2. **Có data production cần migrate không?** Hay chỉ cần re-seed sau khi merge schema?
3. **Thứ tự ưu tiên:** Bạn muốn thực hiện Phase 0→1→2→3→4 tuần tự, hay muốn điều chỉnh thứ tự?
4. **Có muốn giữ lại thư mục `output/`** (24 files báo cáo) trong repo không?
5. **Script seed 2059 dòng** — giữ nguyên hay tách nhỏ?
