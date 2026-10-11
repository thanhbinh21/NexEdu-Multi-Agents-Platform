# NexEdu Roadmap Learning Platform

NexEdu là nền tảng học công nghệ lấy roadmap làm trung tâm, kế thừa kiến trúc LMS microservices. Người học chọn Role-based hoặc Skill-based roadmap, học kiến thức cốt lõi miễn phí và tài nguyên bổ sung, theo dõi tiến độ và tùy biến lộ trình cá nhân theo Master Plan. Runtime hiện có một web client và sáu backend service:

| Thành phần | Vai trò | Port local |
|---|---|---:|
| `apps/web-client` | Next.js web/BFF | 3000 |
| `auth-service` | Identity, role, session | 3001 |
| `course-service` | Catalog, course và lesson | 3002 |
| `payment-service` | Order, SePay, earnings, payout | 3003 |
| `media-service` | Upload và protected media delivery | 3004 |
| `notification-service` | Notification | 3005 |
| `learning-service` | Enrollment, progress, assessment, learning foundation and certificates | 3006 |

Client chỉ gọi backend qua Kong Gateway. Các service không truy cập database của nhau; internal HTTP cần `x-internal-secret`. Public và protected response dùng `ApiResponse<T>` với đủ `success`, `code`, `message`, `data`, `trace_id`.

## Product authority

[Final Product Direction & Master Plan](docs/roadmap/MASTER-PRODUCT-PLAN.md) là authority duy nhất cho direction, domain model, coverage, phases và next work package. Source đã có roadmap foundation; Master Plan phân biệt phần đó với target chưa triển khai. M-register, roadmap và plan cũ là historical evidence, không là backlog active. Technical acceptance không chứng minh human learning effectiveness, mastery hoặc provider settlement; kế hoạch không tự authorize implementation hoặc production operations.

## Local development

Tạo các file local từ `.env.example` và `services/*/.env.example`; không commit secret. Sau đó dùng đúng workflow hằng ngày:

```bash
# Terminal 1: infrastructure, database readiness, migrations, shared packages and backend services
pnpm dev:services
pnpm dev:services:bootstrap   # first setup or after schema/dependency changes
pnpm dev:services:daily       # daily start with lower RAM pressure

# Terminal 2: Web
pnpm dev:web

# Optional development data (idempotent)
pnpm dev:seed
pnpm dev:seed:accounts       # synchronize only stable verification accounts; keep learning fixtures

# Optional clean development reset (development targets only)
pnpm dev:reset

# Tests prepare their own fixtures and browser seed automatically
pnpm test
```

`pnpm dev:services` chạy daily mode: dùng Docker Compose cho Kafka/Kong, kiểm tra target development rồi khởi động sáu core service mà không lặp warmup database, migration, Prisma generate hoặc build shared. Dùng `pnpm dev:services:bootstrap` sau khi pull migration/dependency; `pnpm dev:services:daily` giới hạn Turbo concurrency ở mức 3 để giảm RAM.

`pnpm dev:seed` tạo canonical goal packs cùng dữ liệu demo tự nhiên cho Admin, Creator và Learner. Chạy lại không tạo duplicate và mặc định giữ runtime state; dùng `pnpm dev:seed -- --reset-runtime` khi cần đưa các progress/order/assessment state về fixture ban đầu. `pnpm dev:reset` xoá application tables của sáu owner-service development database, giữ migration history, rồi reseed. Script sẽ từ chối target không khai báo `NODE_ENV=development`.

Roadmap dùng một canonical model tại `packages/types/src/roadmap.ts`. `pnpm exec tsx scripts/roadmap-centric/export-catalog.ts` validate và xuất corpus/coverage hiện tại; `pnpm exec tsx scripts/roadmap-centric/import.ts` chỉ validate theo mặc định, thêm `--apply` để seed bản nháp qua Kong. Development publish cần `--publish --reviewed-hash <hash> --review-note "<review note>"` và reviewer actor độc lập; `--check-published` đối chiếu draft/publication với dataset. CAS chống ghi đè; Roadmap không có content version, conversion adapter hoặc pinning. Course/enrollment/payment giữ versioning riêng.

Khi kết thúc phiên local, dùng `pnpm docker:down` và `pnpm dev:kill-ports` để dọn process/infrastructure.

## Baseline runtime verification commands

Reusable Student/Instructor/Admin verification identities use the ignored root `.env`: `E2E_STUDENT_FREE_EMAIL`, `E2E_INSTRUCTOR_EMAIL`, `E2E_ADMIN_EMAIL`, and the existing shared `E2E_PASSWORD`. Set a generated development-only password; the demo/Plan 2 aliases use that same local value. `pnpm dev:seed:accounts` synchronizes password, role and ACTIVE status without resetting learning data or changing stable user IDs. Normal `pnpm dev:seed` and Playwright config load these values; scenario-specific users remain separate. Never put credential values in tracked files or verification reports.

```bash
pnpm test:architecture
pnpm --filter @lms/auth-service test
pnpm --filter @lms/media-service test
pnpm --filter @lms/payment-service test
pnpm --filter @lms/learning-service test
pnpm --filter web-client build
```

Prisma generation có thể chạy với URL placeholder hợp lệ cho mục đích generate. Agent được phép kiểm tra và chạy migration trên Neon development database hiện tại, kể cả reset development data hoặc dựng lại migration baseline khi task cần. Không chạy thao tác này trên production/shared database nếu chưa được yêu cầu rõ.

## Documentation

Product direction, phase tiếp theo, technical invariants và historical evidence map: xem [Master Plan](docs/roadmap/MASTER-PRODUCT-PLAN.md). Source/config và fresh runtime quyết định behavior hiện tại.
