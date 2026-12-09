# NexEdu Pre-Deployment Cleanup & Configuration Consolidation Master Plan

**Cập nhật thực tế:** 2026-12-08  
**Trạng thái:** **READY — VERIFIED**  
**Nhánh / phạm vi:** Baseline Development sạch, thống nhất với 2 External Upstash Redis tách biệt (`REDIS_URL` & `CACHE_REDIS_URL`), đã khởi chạy và kiểm chứng thực tế đầy đủ (`pnpm dev`), sẵn sàng bàn giao sang giai đoạn Deployment.

---

## 1. Phạm vi & Nguyên tắc thực hiện

- Giữ nguyên kiến trúc 1 web client (`apps/web-client`) + 6 owner backend services (`auth`, `catalog`, `payment`, `platform`, `learning`, `ai`) qua Kong Gateway và database isolation theo từng owner.
- Không mở rộng kiến trúc, không bổ sung container/công nghệ hạ tầng mới, không refactor nghiệp vụ, không thực hiện LIVE provider calls và không thay đổi credentials hoặc xóa dữ liệu/backup được bảo vệ.
- Phân tách rạch ròi hạng mục đã kiểm chứng trong đợt này (**VERIFIED**) với các hạng mục thuộc pha Deployment sau (**DEFERRED — NOT VERIFIED**).

---

## 2. Trạng thái hoàn thành theo từng Phase

### Phase 1 — Repository Hygiene & Dependency Normalization (`VERIFIED`)

| Nhóm | Thành phần | Quyết định | Ghi chú kiểm chứng |
|---|---|---|---|
| Legacy upload tree | `services/media-service/` (220 file upload cũ, không có source/package) | **REMOVE** | Media đã thuộc `platform-service` (ADR-019); `rg` xác nhận không còn reference runtime nào tới `services/media-service`. |
| Temp / cache / log artifacts | `services/.tmp/`, `.tmp/`, `.playwright-mcp/`, `logs/`, `figures/`, `tasks/`, `scripts/_review/`, `scripts/.tmp-*`, `.agent-dev-evaluation.local.json`, `.env.ai.local` | **REMOVE** | File rác phiên chạy cũ; không phải source hay dữ liệu cần giữ. |
| Script dư thừa / trùng lặp | `scripts/development/kill-dev-ports.ps1`, `scripts/operations/render-kong-production.sh`, `scripts/course-network-audit.mjs`, `scripts/development/agent-mvp-preflight-http.mjs`, `scripts/development/prepare-transcription-fixtures.ps1`, `scripts/maintenance/clean-node-modules.ps1`, `services/learning-service/test/learning-operator/{evaluate-learning-operator-gemini,learning-operator-gemini-quota}.test.ts` | **REMOVE** | Đã thay bằng unified `.mjs` scripts hoặc test mồ côi của script đã rút khỏi `learning-service`. `rg` xác nhận 0 dangling references. |
| Git & workspace ignore | `.codegraph/codegraph.db-{shm,wal}`, `/.superpowers/` | **REMOVE / IGNORE** | Gỡ tracking SQLite WAL/SHM tạm ở `.codegraph/` và bổ sung `/.superpowers/` vào `.gitignore`. |
| Experiment & research fixtures | `scripts/fixtures/m5-*` (109 file) → `archive/m5-fixtures/`, `scripts/research/phase5-*` (3 file) → `archive/research-phase5/` | **ARCHIVE** | Bảo toàn chứng cứ nghiên cứu ngoài production Docker context (`.gitignore` & `.dockerignore` đều loại trừ `archive/`). |
| Protected PO recovery artifacts | `secrets/phase3-recovery/`, `artifacts/release/` | **KEEP** | Giữ nguyên vẹn, không chỉnh sửa. |
| Workspace dependencies & configs | `pnpm-workspace.yaml`, `vitest.config.ts`, `turbo.json`, `apps/web-client/package.json`, `packages/*/package.json`, `services/*/package.json`, `services/catalog-service/tsconfig.json`, `.github/workflows/backend-architecture.yml` | **CONSOLIDATE / FIX** | Đồng bộ phiên bản `zod` (`^4.6.7`), `vitest` (`^4.1.12`), `express` (`5.2.1`), `tsx` (`^4.21.0`), `sharp` (`0.35.5`); gỡ `cors`, `@types/cors`, `ipaddr.js`, `fast-xml-parser` và `@radix-ui/*` không dùng; loại trừ `docs/**` và `archive/**` khỏi `vitest.config.ts`. |

### Phase 2 — Environment & Configuration Consolidation (`VERIFIED`)

- **Shared ENV loader:** Đưa parser/loader `.env` dùng chung vào [load-env.ts](file:///F:/khoaluan_final/nexedu/packages/env-validator/src/load-env.ts) của `@lms/env-validator`; thay thế toàn bộ 6 bản copy-paste ở `auth`, `catalog`, `learning`, `payment`, `platform` và `ai-service` (`process-role.ts`, `runtime-bootstrap.ts`), đồng thời bỏ qua auto-load khi chạy Vitest (`NODE_ENV === 'test' || VITEST`).
- **Startup validation & error hygiene:** Mở rộng [packages/env-validator/src/index.ts](file:///F:/khoaluan_final/nexedu/packages/env-validator/src/index.ts) với `validateLearningServiceEnv()`, kiểm tra điều kiện S3/Cloudinary trong `validatePlatformMediaEnv()`, kiểm tra production (`INTERNAL_SERVICE_SECRET`, `CACHE_REDIS_URL`, `KAFKA_BROKER`) trong `resolveAiServiceEnv()`; nối vào startup của `learning-service` và `platform-service`, giữ `console.error` không lộ secret/field names.
- **Tách biến server-only vs build-time ở Web (`apps/web-client`):** Tạo [apps/web-client/src/lib/env.ts](file:///F:/khoaluan_final/nexedu/apps/web-client/src/lib/env.ts); các server actions dùng `AUTH_PREFIX` / `COURSE_PREFIX` / `LEARNING_PREFIX` / `NOTIFICATION_PREFIX` ưu tiên trước `NEXT_PUBLIC_*`; cấu hình `turbo.json` theo dõi `**/.env.local` và `NEXT_PUBLIC_*`.
- **ENV templates:** Đồng bộ toàn bộ `.env.example`, `.env.production.example`, `apps/web-client/.env.example`, và 6 file `services/*/.env.example`.

### Phase 3 — Full-System Runtime Defaults & Security Safeguards (`VERIFIED`)

- **Admin System Monitoring (`VERIFIED`):** Cập nhật [technical-monitoring.ts](file:///F:/khoaluan_final/nexedu/apps/web-client/src/app/actions/admin/technical-monitoring.ts) loại bỏ short-circuit `DISABLED`/`UNKNOWN` theo môi trường, luôn probe Prometheus/Grafana được cấu hình (hỗ trợ hostname nội bộ Docker và SSH tunnel `127.0.0.1:3031`).
- **AI & Observability defaults (`VERIFIED`):** Bật mặc định `NEXEDU_RESEARCH_GRAPH_ENABLED`, `NEXEDU_RESEARCH_V2_ENABLED`, `NEXEDU_MULTI_AGENT_V1_ENABLED`, `NEXEDU_INFERENCE_FALLBACK_ENABLED` (`'true'`) trong `AI_DEVELOPMENT_ENV_DEFAULTS` của [services/ai-service/src/config.ts](file:///F:/khoaluan_final/nexedu/services/ai-service/src/config.ts); giữ nguyên toàn bộ domain fail-closed contracts, consent, quota/accounting và owner authorization.
- **Notification Kafka readiness (`VERIFIED`):** [notification-events.service.ts](file:///F:/khoaluan_final/nexedu/services/platform-service/src/notification/notification-events.service.ts) cảnh báo có cấu trúc `KAFKA_BROKER_MISSING` và fail-closed `/readyz` trong production khi thiếu Kafka.
- **Fail-closed QA owner check (`VERIFIED`):** Bổ sung guard trong `resolveQaPolicy` tại [learning.controller.ts](file:///F:/khoaluan_final/nexedu/services/learning-service/src/modules/learning/learning.controller.ts) để từ chối `503` thay vì hạ quyền thành learner khi `Course` trả về `instructorId` rỗng/blank cho actor `CREATOR`.

### Phase 4 — Docker & Compose Definition Alignment (`CONFIG VALIDATED — IMAGE/RUNTIME DEFERRED`)

- Đã căn chỉnh cấu hình định nghĩa (syntax/config-level):
  - [.dockerignore](file:///F:/khoaluan_final/nexedu/.dockerignore), [apps/web-client/next.config.ts](file:///F:/khoaluan_final/nexedu/apps/web-client/next.config.ts) (`output: 'standalone'`), [Dockerfile.service](file:///F:/khoaluan_final/nexedu/Dockerfile.service) (`pnpm --filter=... --prod deploy /prod` + `.next/standalone` + `exec node`).
  - Gộp `docker-compose.observability.yml` vào [docker-compose.yml](file:///F:/khoaluan_final/nexedu/docker-compose.yml) (bỏ profile rời rạc, giữ Redis coordination `noeviction` + Redis cache `allkeys-lru`).
  - Chuẩn hóa [docker-compose.production.yml](file:///F:/khoaluan_final/nexedu/docker-compose.production.yml) (Kong nối `ai-internal`, bỏ `profiles: [ai]`, `apache/kafka-native:4.3.1`, đồng bộ URL/storage env, bỏ biến thừa/fault-injection, `mem_limit`, JSON log rotation, `!override`).
- Đã kiểm tra parse syntax (`docker compose ... config --quiet` exit 0 ở đợt rà soát cấu hình trước; **chưa** build image hoặc chạy stack production).

### Phase 5 — Unified Developer Commands, Lint, Tests & Documentation (`VERIFIED`)

- **Unified Commands (`package.json` giảm 65 → 36 scripts):**
  - `pnpm dev`: khởi chạy full-system mặc định (Docker infra + Observability + 6 owner services + Web + OTEL mặc định bật).
  - [dev-services.mjs](file:///F:/khoaluan_final/nexedu/scripts/development/dev-services.mjs): đảm bảo thứ tự an toàn cold-start (`assert-development-env` → `prepare-dev` → `docker:up` → `--connect` → kiểm tra `ai_runtime_authorities` sau khi DB lên → kiểm tra tồn tại `packages/logger/dist/telemetry.js` trước khi gắn `--import`), hỗ trợ `--bootstrap`, `--only=<target>`, `--built`, `--ai-role=<role>`.
  - [stop-dev.mjs](file:///F:/khoaluan_final/nexedu/scripts/development/stop-dev.mjs) (`pnpm stop`), [health-check.mjs](file:///F:/khoaluan_final/nexedu/scripts/development/health-check.mjs) (`pnpm health`), [start-dev.bat](file:///F:/khoaluan_final/nexedu/start-dev.bat), [stop-dev.bat](file:///F:/khoaluan_final/nexedu/stop-dev.bat); gỡ port `3101` đã nghỉ hưu và sửa shebang thừa trong [auth-process-runtime.mjs](file:///F:/khoaluan_final/nexedu/scripts/development/auth-process-runtime.mjs).
- **Xử lý tồn đọng lint, test & contract theo spec hiện hành:**
  - [apps/web-client/eslint.config.mjs](file:///F:/khoaluan_final/nexedu/apps/web-client/eslint.config.mjs): hạ 5 rule React Compiler v7 (`set-state-in-effect`, `refs`, `preserve-manual-memoization`, `immutability`, `purity`) xuống `warn` do `next.config.ts` chưa bật React Compiler; giữ `react-hooks/rules-of-hooks` ở mức `error`.
  - Đồng bộ test fixtures với contract hiện hành ở [learning-companion.test.ts](file:///F:/khoaluan_final/nexedu/packages/types/test/learning-companion.test.ts) (`COMPANION_BOUNDS` 365 ngày), [companion.controller.test.ts](file:///F:/khoaluan_final/nexedu/services/ai-service/test/learning-companion/companion.controller.test.ts), [companion-intent-grounding.test.ts](file:///F:/khoaluan_final/nexedu/services/ai-service/test/learning-companion/companion-intent-grounding.test.ts), [DiscoveryLayout.test.tsx](file:///F:/khoaluan_final/nexedu/apps/web-client/src/components/discovery/DiscoveryLayout.test.tsx), [page.test.ts](file:///F:/khoaluan_final/nexedu/apps/web-client/src/app/(learning)/my-roadmaps/operator/page.test.ts), [course-publish-controller.test.ts](file:///F:/khoaluan_final/nexedu/services/catalog-service/test/course/course-publish-controller.test.ts), [course-draft-revision.test.ts](file:///F:/khoaluan_final/nexedu/services/catalog-service/test/course/course-draft-revision.test.ts), [course-discovery-visibility.test.ts](file:///F:/khoaluan_final/nexedu/services/catalog-service/test/course/course-discovery-visibility.test.ts), [qa-continuity.test.ts](file:///F:/khoaluan_final/nexedu/services/learning-service/test/learning/qa-continuity.test.ts), [learning.controller.test.ts](file:///F:/khoaluan_final/nexedu/services/learning-service/test/learning/learning.controller.test.ts), [development-startup-safety.test.ts](file:///F:/khoaluan_final/nexedu/tests/tooling/development-startup-safety.test.ts).
  - Bổ sung `pricingModel: "PATH_FIXED"` và `priceVnd` tường minh cho 17 lộ trình `schemaVersion: 2` trong [creator-catalog.json](file:///F:/khoaluan_final/nexedu/data/demo/creator-catalog.json).

---

## 3. Bằng chứng kiểm chứng Development Baseline (`VERIFIED`)

| Kiểm tra runtime & regression | Lệnh / Phạm vi | Kết quả quan sát |
|---|---|---|
| Live full-system stack (`pnpm dev`) | Khởi chạy đồng thời Docker infra + Web + 6 owner services + AI (`combined`) + Workers + Observability | **PASSED** sau 3 bản vá phát hiện thực tế: (1) gỡ healthcheck `CMD-SHELL wget` khỏi distroless `otel-collector` trong `docker-compose.yml`; (2) nâng `startupGraceMs` lên `120_000` ms trong [auth-supervisor.mjs](file:///F:/khoaluan_final/nexedu/scripts/development/auth-supervisor.mjs); (3) tách `OTEL_SDK_DISABLED='true'` / bỏ `NODE_OPTIONS` trong `runQuietNodeTool` của [auth-process-runtime.mjs](file:///F:/khoaluan_final/nexedu/scripts/development/auth-process-runtime.mjs) và dùng `process.exitCode` trong [health-check.mjs](file:///F:/khoaluan_final/nexedu/scripts/development/health-check.mjs). |
| Docker Compose infra (9 containers) | `docker compose -p nexedu ps` via `pnpm health` | **9/9 UP:** `catalog-postgres`, `redis-coordination`, `redis-cache`, `kafka`, `kong`, `prometheus`, `grafana`, `jaeger` đạt `(healthy)`; `otel-collector` đang chạy (`4318->4318/tcp`). |
| `pnpm health` runtime HTTP | Web + Kong + 6 owner services + Prometheus + Grafana | **10/10 200 OK:** `web-client` (`3000/`), `kong` (`8000/auth/readyz`), `auth-service` (`3001`), `catalog-service` (`3002`), `payment-service` (`3003`), `platform-service` (`3004`), `learning-service` (`3006`), `ai-service` (`3007`), `prometheus` (`9090/-/healthy`), `grafana` (`3031/api/health`). |
| Read-only probes (Services, Kong, Web, Workers, AI, Observability) | `fetch` chỉ đọc không tạo LIVE provider call hay ghi DB | 6/6 services trả `200 OK` cho `/livez` và `/readyz`; `catalog-service` `/api/courses` trả `200 OK`; Kong chuyển tiếp `/auth/readyz`, `/learning/readyz`, `/payment/readyz`, `/ai/readyz` (`200 OK`) và chặn route protected chưa có JWT (`401 Unauthorized` trên `/course/api/roadmaps`, `/course/api/creator-paths`, `/media/healthz`, `/notification/...`); Web `/`, `/courses`, `/roadmaps` trả `200 OK`; Log xác nhận `Payment outbox worker`, `Payment earnings consumer`, `Learning outbox worker`, `Learning DLQ processor`, `Platform notification consumer`, `Catalog enrollment consumer`, và `AI combined role` + `CompanionService` cleanup đều khởi chạy thành công; Prometheus `/api/v1/targets` (`activeTargets=1 up=1`, `otel-collector:9464`), Grafana (`/api/health` `"database": "ok"`), và Jaeger UI (`16686/`) trả `200 OK`. |
| Admin System Monitoring | Unit + live endpoint verification | Prometheus (`127.0.0.1:9090`) và Grafana (`127.0.0.1:3031`) phản hồi thực tế; [technical-monitoring.test.ts](file:///F:/khoaluan_final/nexedu/apps/web-client/src/app/actions/admin/technical-monitoring.test.ts) đạt **4/4 PASS**. |
| Shutdown & post-live regression | `pnpm stop`, `docker compose config`, tooling tests | `pnpm stop` dừng toàn bộ 9 container gọn gàng và giữ nguyên data volumes; `docker compose -p nexedu -f docker-compose.yml config --quiet` exit 0; `development-startup-safety.test.ts` + `auth-process-runtime.test.ts` + `deployment-runtime-contract.test.ts` đạt **44/44 PASS**. |
| Dọn dẹp `.tmp` / cache dư & legacy upload refs | Quét toàn workspace & `rg` kiểm tra tham chiếu | Đã xóa nốt `services/.tmp/`, `.cache/`, `.next/dev/`, và thư mục log tạm dưới `.superpowers/sdd/`; xác nhận **0 tham chiếu** tới `services/media-service/uploads` hay script đã xóa/archive. |

### Tổng hợp bằng chứng tĩnh & unit/architecture (từ đợt kiểm tra workspace trước đó)

| Kiểm tra | Lệnh thực thi | Kết quả quan sát |
|---|---|---|
| Syntax runtime scripts | `node --check scripts/development/{dev-services,stop-dev,health-check}.mjs` | Exit 0 (PASS) |
| Lint toàn monorepo + backend | `pnpm lint` (`turbo run lint` + `eslint --config eslint.backend.config.mjs "services/*-service/src/**/*.ts"`) | Exit 0 (0 errors; `web-client` 305 warnings không chặn build) |
| Build toàn workspace | `pnpm build` | Exit 0 (**14/14 tasks PASSED**) |
| Architecture, Tooling & Demo Seed | `pnpm exec vitest run tests/architecture tests/tooling tests/seed/demo-catalog.test.ts --maxWorkers=2` | Exit 0 (**24/24 files, 230/230 tests PASSED**) |
| Unit test qua Turborepo | `pnpm exec turbo run test --continue=always --concurrency=2` | **PASSED:** `@lms/env-validator` (1/1, 17/17), `@lms/kafka-client` (1/1, 20/20), `@lms/types` (30/30, 467/467), `@lms/nestjs-common` (15/15, 173/173), `web-client` (176/176, 947/947), `@lms/platform-service` (26/26, 362/362), `@lms/auth-service` (29/29, 304/304). `@lms/learning-service` đạt 124/129 files (4 skipped, 1 timeout `main.lifecycle`), `@lms/payment-service` đạt 31/33 files (1 skipped, 1 timeout `main.lifecycle`), `@lms/ai-service` đạt 120/135 files (14 skipped, 1 timeout `course-public.client`), `@lms/catalog-service` fail ở wrapper DB guard `127.0.0.1:5433` do chưa bật Postgres. |
| Re-run đơn lẻ các file timeout CPU | `vitest run` riêng `payment-service/test/main.lifecycle.test.ts`, `learning-service/test/main.lifecycle.test.ts`, `ai-service/test/integrations/course/course-public.client.test.ts` | Exit 0 (**1/1 + 1/1 + 6/6 PASSED**) |
| Unit test offline `@lms/catalog-service` | `pnpm --filter @lms/catalog-service exec vitest run --exclude "dist/**" --exclude "test/transcription/transcription-database.test.ts" --exclude "test/course/course-publish-concurrency.database.test.ts"` | Exit 0 (**76/76 files, 583/583 tests PASSED**; 2 file DB integration được loại trừ có chủ đích vì chưa bật Postgres cục bộ) |
| Kiểm tra dangling reference | `rg` trên toàn `apps/`, `services/`, `packages/`, `scripts/`, `tests/`, `.github/`, Compose, Dockerfile, `package.json`, `README.md` | Exit 1 (**0 reference lỗi** tới file đã xóa/archive) |

---

## 4. Hạng mục chuyển sang Giai đoạn Deployment (`DEFERRED — NOT VERIFIED`)

Các hạng mục sau **chưa được thực thi hoặc nghiệm thu** trong đợt dọn dẹp baseline Development này và được chuyển nguyên trạng sang giai đoạn Deployment:

1. **Build Production Docker Images (`DEFERRED`):** Chưa chạy `docker build` với [Dockerfile.service](file:///F:/khoaluan_final/nexedu/Dockerfile.service) cho `web-client` và 6 backend services.
2. **Chạy thử Production Compose (`DEFERRED`):** Chưa chạy `docker compose -f docker-compose.yml -f docker-compose.production.yml up` và chưa smoke-test qua Kong/Traefik production network.
3. **Tối ưu tài nguyên & vận hành VPS (`DEFERRED`):** Chưa triển khai lên VPS (Lightsail / Dokploy / Traefik / Let's Encrypt / Cloudflare DNS) và chưa đo đạc mức tiêu thụ RAM/CPU thực tế so với `mem_limit` dự kiến trong [NEXEDU-SYSTEM-ARCHITECTURE.md §13](file:///F:/khoaluan_final/nexedu/docs/architecture/NEXEDU-SYSTEM-ARCHITECTURE.md).
4. **Hoàn thiện Production Secrets & Kong Config (`DEFERRED`):** Chưa tạo các file `.env.production` thực tế ngoài Git, chưa render `kong.production.yml` kèm JWT secret thật, chưa xác minh domain Resend hoặc kích hoạt LIVE SePay/AI credentials.
5. **Production Schema Release & DB Execution (`DEFERRED`):** `pnpm schema:release:verify` hiện fail do `ai-service migration 20261129090000_companion_consent_scope` chưa nằm trong allowlist release; việc cập nhật allowlist release manifest, chạy `migrate deploy`, `runtime-role-grants.sql` và khởi động DB integration tests với Postgres (`127.0.0.1:5433`) thực hiện khi chuẩn bị phát hành production.

---

## 5. Khắc phục Runtime Regression & Chuẩn hóa External Upstash Redis (`VERIFIED`)

Sau khi hoàn thành Pre-Deployment Cleanup (`5b41e9d2`), kiểm tra thực tế trên stack đang chạy, Prometheus, Jaeger, Upstash Redis và trình duyệt đã xác định và khắc phục toàn bộ các nguyên nhân gốc sau (không phải do Cold Start hay Redux):

### 5.1 Nguyên nhân gốc đã xác minh

1. **Kong Gateway OOM-Thrashing (`docker-compose.yml`):** Commit `5b41e9d2` đặt `mem_limit: 256m` trong khi giữ `KONG_NGINX_WORKER_PROCESSES` mặc định (`auto`) và `KONG_MEM_CACHE_SIZE` mặc định (`128m` cùng các shared dict nội bộ). Khi có tải đồng thời, container `nexedu-kong-1` chạm trần `255.8MiB / 256MiB (99.90%)`, `OOMKilled: true`, CPU `371–402%`, gây rớt socket (`UND_ERR_SOCKET: other side closed`), HTTP `502` và khựng `2–21s` trên trang chủ `/`, Google OAuth capability, `/roadmaps` và `/creators`.
2. **Homepage `/` tải toàn bộ catalog 2.5 MB và nuốt lỗi (`apps/web-client/src/app/(public)/page.tsx`):** `FeaturedRoadmapsSection()` gọi `getRoadmapCatalog()` (`2,514,017` bytes) dù thẻ giao diện chỉ cần dữ liệu tóm tắt (`~33 KB`), đồng thời trả về `null` khi lỗi khiến mục lộ trình tiêu biểu biến mất thầm lặng.
3. **Ngắt socket TLS nhàn rỗi trên Upstash, lỗi dừng retry vĩnh viễn ở Auth Redis & ghi key vượt giới hạn (`services/auth-service/src/lib/redis.ts`, `packages/cache/src/index.ts`):** Đo trực tiếp trên External Upstash TLS (`64.000MB`, `optimistic-volatile`, TLS connect `3115ms`, `PING 92–591ms`) cho thấy socket TLS nhàn rỗi bị đóng sau khoảng `270s`. Auth Redis có `if (retries > 3) return false` làm Auth Redis ngừng kết nối vĩnh viễn (`503`), còn `@lms/cache` cố `SETEX` payload `2.5 MB` của roadmap snapshot (vượt trần `1 MB` của Upstash Free Tier) dù `RoadmapService` đã giữ L1 RAM cache.
4. **Dấu `/` cuối ENV URL & gọi tuần tự liên dịch vụ (`auth-client.ts`, `instructor.controller.ts`, `session.service.ts`):**
   - Express 5 trong `auth-service` trả `404` nếu path có `//internal/...`; các caller chưa chuẩn hóa `.trim().replace(/\/+$/u, '')` có nguy cơ nối sai URL.
   - `InstructorController` gọi tuần tự `fetchPublicCreators` rồi mới gọi `fetchInternalInstructors` / `fetchInternalUsersBatch`; `AuthSessionService.login()` ghi tuần tự trong `$transaction` tới Neon PostgreSQL `ap-southeast-1` (`80–708ms` RTT, `bcrypt` cost=10 `297ms`).

### 5.2 Kiến trúc External Upstash Redis & Khuyến nghị tách Instance

- **Đánh giá toàn bộ Redis consumers:**
  - `auth-service` (`REDIS_URL`): `session:*` (soft fallback), `auth:refresh-rotated:*` (fail-closed `503`), `auth:login-failures:*`, `auth:email-action:*`, `auth:challenge-resend:*` (fail-closed `503`), `auth:diagnostic:*`. Yêu cầu `noeviction` để key bảo mật không bị đẩy ra khi cache tăng dung lượng.
  - `catalog-service` (`CACHE_REDIS_URL`): `cache:courses:list:*`, `cache:categories:*`, `cache:courses:price-range*`, `cache:roadmaps:published:*` (payload `>512 KB` được bỏ qua khỏi Redis, giữ ở L1 RAM). Dữ liệu dùng lại được (`allkeys-lru` an toàn).
  - `ai-service` (`CACHE_REDIS_URL`): `nexedu:ai:background-worker-permits:v1/v2` (Lua lease `PEXPIRE`), `nexedu:ai:browser-live:*`, `reconcileDevelopmentSession`, `ai-runtime-metrics`, `cache:ai:resp:*`.
- **Kết luận tách instance:** Phù hợp đúng biên `REDIS_URL` / `CACHE_REDIS_URL` sẵn có mà không over-engineering: tách thành **2 Upstash Free Tier instance** (`REDIS_URL` giữ instance Auth/Coordination riêng và `CACHE_REDIS_URL` dùng instance Catalog/AI Cache riêng; không bật billing). Sau khi xác minh External Upstash hoạt động đầy đủ, đã gỡ bỏ toàn bộ container/fallback Redis local (`redis-coordination`, `redis-cache`, `redis-coordination-data`) khỏi [docker-compose.yml](file:///F:/khoaluan_final/nexedu/docker-compose.yml), [docker-compose.production.yml](file:///F:/khoaluan_final/nexedu/docker-compose.production.yml), [.env.production.example](file:///F:/khoaluan_final/nexedu/.env.production.example) và [README.md](file:///F:/khoaluan_final/nexedu/README.md).

### 5.3 Các thay đổi đã thực hiện

- **Kong Gateway & Compose (`docker-compose.yml`, `docker-compose.production.yml`, `.env.production.example`, `README.md`, `tests/tooling/deployment-runtime-contract.test.ts`):** Đặt `KONG_NGINX_WORKER_PROCESSES: ${KONG_NGINX_WORKER_PROCESSES:-2}`, `KONG_MEM_CACHE_SIZE: 64m`, `mem_limit: 512m` cho `kong`; gỡ `redis-coordination`, `redis-cache`, `redis-coordination-data` và fallback `redis://redis-*`; chuẩn hóa `.env.production.example` dùng `rediss://`; cập nhật contract test để chặn Redis local tái xuất hiện.
- **External Redis Keepalive, Reconnect & Guard (`packages/cache/src/index.ts`, `services/auth-service/src/lib/redis.ts` + tests):** Thêm `pingInterval: 180_000` (nhỏ hơn ngưỡng ngắt socket `270s`), `connectTimeout: 5_000`, bỏ giới hạn dừng vĩnh viễn `retries > 3` ở Auth Redis (`Math.min(retries * 500, 5_000)`), và thêm `MAX_CACHE_VALUE_BYTES = 512 * 1024` trong `@lms/cache`.
- **Homepage & Error Boundary (`apps/web-client/src/app/(public)/page.tsx`, `apps/web-client/src/components/home/roadmap-discovery-tabs.tsx` + `.test.tsx`):** Chuyển `FeaturedRoadmapsSection` sang `getRoadmapSummaries({ limit: 100 })` (`~33 KB`) và hiển thị `ErrorState` kèm `HomeRetryButton` thay vì nuốt lỗi trả `null`.
- **Auth Login & Creator/URL Normalization (`services/auth-service/src/auth/session.service.ts`, `services/catalog-service/src/modules/instructor/instructor.controller.ts`, `services/catalog-service/src/infrastructure/clients/auth-client.ts`, `services/catalog-service/src/lib/audit.ts`, `services/payment-service/src/lib/audit.ts`, `apps/web-client/src/lib/env.ts`, `apps/web-client/src/app/actions/auth.ts`, `apps/web-client/src/lib/auth/server-session.ts`, `apps/web-client/src/app/(auth)/auth/google/callback/route.ts`):** Song song hóa ghi DB trong transaction của `AuthSessionService.login` qua `Promise.all`; song song hóa `fetchPublicCreators`, `fetchInternalInstructors`, `fetchInternalUsersBatch` qua `Promise.allSettled` trong `InstructorController`; chuẩn hóa loại bỏ dấu `/` cuối cho các base URL ENV.

### 5.4 Số liệu Trước / Sau & Kết quả kiểm chứng sau khi gỡ Redis local

| Hạng mục đo | Trước khi sửa | Sau khi sửa (không còn Redis local) |
|---|---|---|
| Kong Container (`nexedu-kong-1`) | `OOMKilled: true`, `255.8MiB / 256MiB (99.90%)`, `371–402% CPU` | `OOMKilled: false`, `247.7MiB / 512MiB (48.38%)`, `0.34% CPU`, 0 container Redis local |
| `Kong /auth/google/capabilities` | `37–5,256ms` + rớt kết nối | `6/6 OK`, `47, 9, 7, 6, 7, 8ms` (`avg 14ms`) |
| `Kong /course/api/public/roadmaps/summaries?limit=100` | `502 / 4.6s` khi Kong OOM | `6/6 OK`, `81, 66, 79, 53, 54, 54ms` (`avg 65ms`, `~33 KB` vs `2.5 MB`) |
| `Kong /course/api/instructors` | `488–2,434ms` + ~30% `UND_ERR_SOCKET` | `5/5 OK`, `551, 879, 825, 549, 569ms` (`avg 675ms`) |
| `Kong /course/api/instructors/ngo-minh-tam` | Lỗi chập chờn qua Kong | `5/5 OK`, `566, 1127, 792, 1543, 836ms` (`avg 973ms`) |
| `Web /` (Homepage SSR) | `4.6–12.5s`, mất mục lộ trình tiêu biểu khi lỗi | `5/5 OK`, `691, 507, 482, 458, 554ms` (`avg 538ms`), đủ `66` lộ trình |
| `Web /login` (SSR) | Bị nghẽn check Google OAuth & compile/Kong | `5/5 OK`, `137, 95, 99, 90, 88ms` (`avg 102ms`) |
| `Web /roadmaps` (SSR) | Bị drop/502 chập chờn qua Kong | `5/5 OK`, `773, 745, 931, 732, 702ms` (`avg 777ms`) |
| `Web /creators` (SSR) | Thiếu dữ liệu một phần khi `auth-client`/Kong lỗi | `5/5 OK`, `1327, 2810, 1162, 1736, 1699ms` (`avg 1747ms`) |

- **Playwright Browser & Creator Studio:** Kiểm thử thực tế bằng Playwright MCP (`1280x800` & `375x812`) trên `/`, `/login` (form + nút `Tiếp tục với Google` sẵn sàng), `/roadmaps` (`66` lộ trình, đủ bộ lọc), `/creators` (`24` Creator, đủ facet), `/creators/ngo-minh-tam` (`2` lộ trình công khai) đều đạt **0 console error**; đăng nhập Creator chạy qua `/creator/studio`, `/creator/studio/contents`, `/creator/studio/learning-paths`, `/creator/studio/analytics`, `/creator/studio/qa` đều render đầy đủ tiêu đề chính với `errWords=[]`.
- **Telemetry & Runtime Logs:** Prometheus ghi nhận `1101` HTTP requests, `http_server_request_errors_total = []`, `nexedu_http_dependency_failures_total = []`; Jaeger `/api/v3/services` hiển thị đủ 6 owner services (`auth-service`, `catalog-service`, `payment-service`, `platform-service`, `learning-service`, `ai-service`); log runtime (`task-701.log`) có **0 lỗi** `CACHE_REDIS_ERROR`, `REDIS_CONNECTION_ERROR`, `ECONNREFUSED`, hay `OOM`.
- **Unit Tests & TypeScript (`tsc --noEmit`):** `@lms/cache` build PASS; `packages/cache/test/index.test.ts` + `packages/env-validator/test/auth-env.test.ts` **2/2 files (20/20 PASS)**; `tests/tooling/deployment-runtime-contract.test.ts` + `tests/tooling/runtime-environment.test.ts` **2/2 files (24/24 PASS)**; `@lms/auth-service` **29/29 files (305/305 PASS)**; `@lms/catalog-service` **78/78 files (595/595 PASS)**; `@lms/payment-service` (`--maxWorkers=2`) **32 passed, 1 skipped** (`payout-uncertainty.database.test.ts`, **307 passed, 1 skipped**); `web-client` **176/176 files (948/948 PASS)**; `tsc --noEmit` trên `@lms/auth-service`, `@lms/catalog-service`, `@lms/payment-service`, `web-client` exit 0.

### 5.5 Hoàn thiện cấu hình 2 External Upstash Redis tách biệt (`READY — VERIFIED`)

- **Phân tách ENV runtime (Git-ignored, không ghi credential trong Git/tài liệu):**
  - `services/auth-service/.env` giữ nguyên Upstash TLS cho `REDIS_URL` (Auth session, rotation & coordination).
  - `services/catalog-service/.env` và `services/ai-service/.env` đã chuyển `CACHE_REDIS_URL` sang Upstash Free Tier TLS instance thứ 2 do owner cung cấp (Catalog cache + AI quota/permits).
  - Đồng bộ mẫu cấu hình [services/ai-service/.env.example](file:///F:/khoaluan_final/nexedu/services/ai-service/.env.example) và [.env.production.example](file:///F:/khoaluan_final/nexedu/.env.production.example) dùng `rediss://` placeholder nhất quán giữa Development và Production.
- **Kiểm chứng kết nối & vận hành live trên 2 Upstash instance:**
  - Probe TLS trực tiếp: `AUTH REDIS_URL` đạt `PONG` (`connectMs=589ms`, `pingMs=74ms`, `dbsize=39`); `CACHE CACHE_REDIS_URL` đạt `PONG` (`connectMs=248–853ms`, `pingMs=79–81ms`, `noeviction`).
  - Khởi chạy full stack `pnpm dev` (0 container Redis local): `pnpm health` đạt **10/10 `200 OK`** (`nexedu-kong-1` `265.8MiB / 512MiB`, `2.07% CPU`), log runtime ghi nhận **0 lỗi** `CACHE_REDIS_ERROR`, `REDIS_CONNECTION_ERROR`, `ECONNREFUSED`, hay `OOM`.
  - Kiểm chứng cô lập dữ liệu thực tế sau traffic HTTP/Browser: instance `REDIS_URL` giữ nguyên `dbsize=39` (`session:*`, `auth:refresh-rotated:*`, dữ liệu lịch sử được bảo toàn), instance `CACHE_REDIS_URL` mới ghi/đọc tách biệt (`dbsize=4`: `cache:categories:*`, `cache:courses:*`, `nexedu:ai:*`), warmup `Kong /course/api/courses` giảm từ `442–618ms` xuống `180–186ms` khi hit cache Upstash mới.
  - Kiểm chứng lại endpoints & UI (`Kong /auth/google/capabilities` 5/5 `avg 26ms`, `Kong /course/api/public/roadmaps/summaries?limit=100` 5/5 `avg 84ms`, `Kong /course/api/instructors` 5/5 `avg 1022ms`, `Web /` 3/3 `avg 668ms`, `Web /roadmaps` 3/3 `avg 1628ms`, `Web /creators` 3/3 `avg 1614ms`), Playwright MCP trên `/`, `/login` (Google OAuth sẵn sàng), `/roadmaps`, `/creators` (**0 console error**) và Creator Studio (`/creator/studio`, `/contents`, `/learning-paths`, `/analytics`, `/qa`) đều `errWords=[]`; Prometheus `0` HTTP errors, Jaeger active 6/6 backend services; [deployment-runtime-contract.test.ts](file:///F:/khoaluan_final/nexedu/tests/tooling/deployment-runtime-contract.test.ts) + [runtime-environment.test.ts](file:///F:/khoaluan_final/nexedu/tests/tooling/runtime-environment.test.ts) **24/24 PASS**.
