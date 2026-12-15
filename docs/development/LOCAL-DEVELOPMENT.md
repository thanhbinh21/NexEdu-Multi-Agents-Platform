# Chạy NexEdu trong môi trường phát triển

Dùng Node.js 24, pnpm 8.15.0 và Docker Compose. Chạy các lệnh từ thư mục gốc. Cài các gói bằng `pnpm install --frozen-lockfile`, sau đó chuẩn bị cấu hình riêng từ các tệp `.env.example` cho thư mục gốc, Web và từng service.

Trước khi chạy bootstrap, cấu hình đúng các database, Redis và quyền migration theo từng service. Trước khi seed hoặc chạy E2E, đặt cả `E2E_ADMIN_EMAIL` và `E2E_ADMIN_SECONDARY_EMAIL` trong `.env` ở thư mục gốc theo hai tài khoản Admin của Auth. Không dùng tài khoản Production.

## Local development

On Windows, run `start-dev.bat` (or cross-platform `pnpm dev`) to start NexEdu without observability: core Docker infrastructure (Catalog PostgreSQL, Kafka KRaft, Kong Gateway) + External Upstash Redis (`REDIS_URL`, `CACHE_REDIS_URL`), all six owner services with workers/AI, and `apps/web-client`. Application logs, audit and CPM accounting remain active. Use `pnpm dev:all` to also start OTel Collector, Prometheus, Jaeger, and Grafana. The former `pnpm dev:ssrc` command is now `pnpm dev`. Open [NexEdu](http://localhost:3000) after Web is ready (`localhost`, not `127.0.0.1`, for Next.js HMR). Use `pnpm stop` (or `stop-dev.bat`) to stop local processes and containers cleanly without removing data volumes.

```bash
# Daily startup (core infra + 6 services + web, without observability)
pnpm dev

# Full startup, including observability
pnpm dev:all

# First-time setup or after schema/dependency changes (warmup + migrate + prisma generate + shared build + start)
pnpm dev:bootstrap

# Debug a single component when needed (web | services | auth | catalog | learning | payment | platform | ai)
pnpm dev:only -- web
pnpm dev:only -- auth

# Operations, logs, and readiness (pnpm dev)
pnpm health -- --without-monitoring
# Include monitoring checks after pnpm dev:all
pnpm health
pnpm logs
pnpm stop

# Explicit development account sync (idempotent; never runs automatically during startup)
pnpm db:seed

# Build, lint, and tests
pnpm build
pnpm lint
pnpm test:unit
pnpm test:architecture
```

`pnpm dev` mặc định chạy toàn bộ ứng dụng với hạ tầng cốt lõi, không khởi động observability và tắt OpenTelemetry exporter. Dùng `pnpm dev:all` khi cần thêm OpenTelemetry và Admin System Monitoring. Auth vẫn được giám sát riêng qua `/livez` với backoff 1/2/4/8/16 giây và isolation bảo vệ các service khác khi một process dừng. Dùng `pnpm dev:only -- <target>` (thêm `--built` để chạy bản build `dist/main.js`) khi cần debug riêng từng thành phần. Sau khi khôi phục, dùng `pnpm health -- --without-monitoring` cho chế độ mặc định hoặc `pnpm health` cho `pnpm dev:all` để kiểm tra container và `/readyz` trên cả 6 owners.


`pnpm db:seed` (tương đương `node scripts/seed/development-identities.mjs`) đồng bộ các tài khoản kiểm thử phát triển ổn định; không có lệnh tự reset DB trong luồng khởi chạy. `node scripts/seed/development-demo.mjs` chỉ xem kế hoạch trừ khi truyền `--apply`.

Roadmap uses one canonical model at `packages/types/src/roadmap.ts`. `pnpm data:export` validates and exports the current corpus and coverage. Course, enrollment and Payment retain their exact version contracts.

## Baseline runtime verification commands

Reusable Learner/Creator/Admin/Independent Admin Reviewer identities use the ignored root `.env`. `NEXEDU_DEMO_PASSWORD` is the development credential for explicit account synchronization (`pnpm db:seed`); `E2E_PASSWORD` remains a fallback. Never put credential values in tracked files or verification reports.

```bash
pnpm build
pnpm lint
pnpm test:architecture
pnpm test:unit
pnpm schema:release:verify
```

Prisma generation accepts valid placeholder URLs. Development uses five Neon databases (Auth, Learning, Payment, AI and Platform on the former Notification project) and Docker PostgreSQL for Catalog. Verify owner targets with `node scripts/assert-development-env.mjs --connect`; preserve the existing volume and source databases. Schema corrections after cutover use forward migrations. Database reset or reseeding is prohibited for this completion task.

Payment can run locally while SePay setup is deferred: set `SEPAY_ENABLED=false` in `services/payment-service/.env`. This mode is development-only; priced checkout and SePay webhooks return 503 while the remaining Payment APIs and database readiness stay available. The API token may be stored now without enabling the provider. To enable SePay later, remove this flag or set it to `true` and provide the complete confirmed sandbox configuration. Production cannot use the disabled mode.

### Machine-specific development database targets

Runtime credentials use an owner-specific restricted role in both `DATABASE_URL` and `DIRECT_URL`. Keep the original migration-owner credential separately in the ignored `services/<owner>-service/.env.migration.local` as `DIRECT_URL` (AI uses `DIRECT_URL_AI`). Guarded migration dev/deploy/status commands read that file, require the same approved database and a distinct role, and never pass migration credentials to the service launcher. Runtime roles have business-table DML, no schema CREATE and no migration-ledger access. Preserve these local migration credentials and their protected recovery copies.

When an explicitly authorized development setup uses different Neon endpoints, create the ignored root `development-targets.local.json`. Each owner (`auth`, `learning`, `payment`, `platform`, `ai`) may pin `endpointId` (without `-pooler`), `projectId` and `branchId`; use `null` for unknown project/branch metadata. Do not put credentials or URLs in this file. Unlisted owners retain the repository defaults. The guard still checks the exact endpoint, Neon hostname, database, schema and read-only connectivity before database commands. Course cannot be overridden and must use `127.0.0.1:5433/nexedu_catalog` with `DATABASE_TARGET_MODE=local`.

```json
{
  "auth": {
    "endpointId": "ep-your-authorized-development-endpoint",
    "projectId": null,
    "branchId": null
  }
}
```

For a fresh local Course volume, set `POSTGRES_USER=course_user`, `POSTGRES_DB=nexedu_catalog` and a matching development-only `POSTGRES_PASSWORD` under `services.catalog-postgres.environment` in the ignored `docker-compose.override.yml`. If an older override uses `services.course-db`, rename that key to `catalog-postgres` and keep its values. The PostgreSQL volume name is declared in `docker-compose.yml`. For an existing Kafka broker on a different volume, set `NEXEDU_KAFKA_DATA_VOLUME` in the local root `.env` to the volume already mounted at `/var/lib/kafka/data` before switching Compose projects. Stop the legacy PostgreSQL, Kafka, and Kong containers before starting the replacement containers on the same ports and volumes. Preserve existing development data before applying migrations.
