# NexEdu LMS Platform

NexEdu là LMS theo kiến trúc microservice. Runtime hiện có một web client và sáu backend service:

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

## Product truth hiện tại

- Product direction hiện hành là goal-oriented learning: `Goal → Knowledge Gap → Key Knowledge → Minimal Learning → Practice/Verification → Mastery → Next Action`.
- Course vẫn là content/commercial container; course version và entitlement tiếp tục là access authority.
- Phase 19 engineering evaluation vẫn `HOLD`; Phase 20 đang sửa learning correctness, evidence lineage, pinned content lifecycle và exact action context trước khi mở rộng UX/content/AI. Xem [capability register](docs/status/CAPABILITIES.md) và [roadmap](docs/roadmap/ROADMAP.md).
- Certificate/completion, payment, media và support vẫn thuộc các owner contracts hiện có; payout creation mặc định safe-off (`PAYOUT_CREATION_ENABLED=false`).
- AI/Agent là hướng dài hạn sau foundation, không phải runtime capability mặc định. Xem [product strategy](docs/product/STRATEGY.md).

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

# Optional clean development reset (development targets only)
pnpm dev:reset

# Tests prepare their own fixtures and browser seed automatically
pnpm test
```

`pnpm dev:services` chạy daily mode: dùng Docker Compose cho Kafka/Kong, kiểm tra target development rồi khởi động sáu core service mà không lặp warmup database, migration, Prisma generate hoặc build shared. Dùng `pnpm dev:services:bootstrap` sau khi pull migration/dependency; `pnpm dev:services:daily` giới hạn Turbo concurrency ở mức 3 để giảm RAM.

`pnpm dev:seed` tạo canonical goal packs cùng dữ liệu demo tự nhiên cho Admin, Creator và Learner. Chạy lại không tạo duplicate và mặc định giữ runtime state; dùng `pnpm dev:seed -- --reset-runtime` khi cần đưa các progress/order/assessment state về fixture ban đầu. `pnpm dev:reset` xoá application tables của sáu owner-service development database, giữ migration history, rồi reseed. Script sẽ từ chối target không khai báo `NODE_ENV=development`.

Khi kết thúc phiên local, dùng `pnpm docker:down` và `pnpm dev:kill-ports` để dọn process/infrastructure.

## Baseline runtime verification commands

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

- [Current documentation index](docs/README.md)
- [Product strategy](docs/product/STRATEGY.md)
- [Canonical roadmap](docs/roadmap/ROADMAP.md)
- [Capability status](docs/status/CAPABILITIES.md)
- [Historical discovery baseline](docs/discovery/README.md)

Tài liệu discovery là baseline lịch sử/khảo sát. Source, active config và fresh runtime evidence là nguồn sự thật cho runtime hiện tại; các phase documents chỉ là historical evidence khi được gắn nhãn trong canonical index. Mô tả Community/AI trong lịch sử git không biểu thị capability đang bật.
