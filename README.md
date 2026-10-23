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

# Tests verify development targets; runtime suites use their own bounded fixtures
pnpm test
```

`pnpm dev:services` chạy daily mode: dùng Docker Compose cho Kafka/Kong, kiểm tra target development rồi khởi động sáu core service mà không lặp warmup database, migration, Prisma generate hoặc build shared. Dùng `pnpm dev:services:bootstrap` sau khi pull migration/dependency; `pnpm dev:services:daily` giới hạn Turbo concurrency ở mức 3 để giảm RAM.

`pnpm dev:seed` và `pnpm dev:reset` là công cụ bootstrap/reset development lịch sử, không phải bước chuẩn bị Manual UAT R1–R7. `dev:reset` xóa application tables của sáu owner rồi reseed; không chạy khi cần bảo toàn canonical data, CourseVersion, enrollment, payment hoặc progress. Task stabilization hiện tại chỉ dùng account synchronization và demo updates có phạm vi rõ, không broad seed/reset. Product direction hiện tại theo Master Plan; Goal/Pack creation đã retired.

Bộ demo R1–R7 đã được chuẩn bị tại runtime hiện tại. `node scripts/seed/development-demo.mjs` chỉ xem kế hoạch, không ghi dữ liệu; thêm `--apply` để chạy scoped updates qua owner API trên development targets đã xác minh. Giữ ignored `tmp/uat-development-demo/receipt.json` khi chạy lại: receipt giữ provenance và IDs, seed từ chối đoán khi trạng thái không khớp. Công cụ này không publish shared Roadmap draft, tạo order/settlement hoặc cấp quyền Premium. Không cần chạy lại để đăng nhập hay làm Manual UAT.

Roadmap dùng một canonical model tại `packages/types/src/roadmap.ts`. `pnpm exec tsx scripts/roadmap-centric/export-catalog.ts` validate và xuất corpus/coverage hiện tại; `pnpm exec tsx scripts/roadmap-centric/import.ts` chỉ validate theo mặc định, thêm `--apply` để seed bản nháp qua Kong. Development publish cần `--publish --reviewed-hash <hash> --review-note "<review note>"` và reviewer actor độc lập; `--check-published` đối chiếu draft/publication với dataset. CAS chống ghi đè; Roadmap không có content version, conversion adapter hoặc pinning. Course/enrollment/payment giữ versioning riêng.

Khi kết thúc phiên local, dùng `pnpm docker:down` và `pnpm dev:kill-ports` để dọn process/infrastructure.

## Baseline runtime verification commands

Reusable Learner/Creator/Admin/Independent Admin Reviewer identities use the ignored root `.env`. `NEXEDU_DEMO_PASSWORD` is the development credential for explicit account synchronization; `E2E_PASSWORD` remains a fallback and test aliases resolve to the demo value. Default emails are `learner@nexedu.test`, `creator@nexedu.test`, `admin@nexedu.test`, and `knowledge-reviewer@nexedu.test`; existing `E2E_*_EMAIL` overrides for the first three remain supported. `pnpm dev:seed:accounts` synchronizes the four stable Auth users, Vietnamese names, avatars, password hashes, roles and ACTIVE status without resetting learning data or changing stable IDs. Manual email/password login uses the Auth database and does not need E2E environment variables in the running app. Scenario-specific users remain separate. Never put credential values in tracked files or verification reports.

```bash
pnpm test:architecture
pnpm --filter @lms/auth-service test
pnpm --filter @lms/media-service test
pnpm --filter @lms/payment-service test
pnpm --filter @lms/learning-service test
pnpm --filter web-client build
```

Prisma generation có thể chạy với URL placeholder hợp lệ cho mục đích generate. Agent được phép kiểm tra và chạy migration trên Neon development database hiện tại, kể cả reset development data hoặc dựng lại migration baseline khi task cần. Không chạy thao tác này trên production/shared database nếu chưa được yêu cầu rõ.

Payment can run locally while SePay setup is deferred: set `SEPAY_ENABLED=false` in `services/payment-service/.env`. This mode is development-only; priced checkout and SePay webhooks return 503 while the remaining Payment APIs and database readiness stay available. The API token may be stored now without enabling the provider. To enable SePay later, remove this flag or set it to `true` and provide the complete confirmed sandbox configuration. Production cannot use the disabled mode.

### Machine-specific development database targets

When an explicitly authorized development setup uses different Neon endpoints, create the ignored root `development-targets.local.json`. Each owner (`auth`, `learning`, `payment`, `media`, `notification`) may pin `endpointId` (without `-pooler`), `projectId` and `branchId`; use `null` for unknown project/branch metadata. Do not put credentials or URLs in this file. Unlisted owners retain the repository defaults. The guard still checks the exact endpoint, Neon hostname, database, schema and read-only connectivity before database commands. Course cannot be overridden and must use `127.0.0.1:5433/course_db` with `DATABASE_TARGET_MODE=local`.

```json
{
  "auth": {
    "endpointId": "ep-your-authorized-development-endpoint",
    "projectId": null,
    "branchId": null
  }
}
```

For a fresh local Course volume, initialize PostgreSQL using an ignored `docker-compose.override.yml` with `POSTGRES_USER=course_user`, `POSTGRES_DB=course_db` and a development-only `POSTGRES_PASSWORD` matching the Course owner ENV. The external volume name is declared in `docker-compose.yml`; create it before the first start. Preserve or import existing development data before applying migrations; startup does not copy data from Neon.

## Documentation

Product direction, phase tiếp theo, technical invariants và historical evidence map: xem [Master Plan](docs/roadmap/MASTER-PRODUCT-PLAN.md). Source/config và fresh runtime quyết định behavior hiện tại.

Kiểm thử sản phẩm theo vai trò tại development runtime: [Manual Product UAT R1–R7](docs/testing/R1-R7-MANUAL-PRODUCT-UAT-GUIDE.md). Guide ghi các tài khoản ổn định, điểm bắt đầu, kết quả mong đợi và giới hạn đang được giữ; không cần reset hoặc seed toàn hệ thống để đăng nhập thủ công.
