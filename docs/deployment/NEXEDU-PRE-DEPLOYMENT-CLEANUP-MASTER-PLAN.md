# NexEdu Pre-Deployment Cleanup & Configuration Consolidation Master Plan

**Cập nhật thực tế:** 2026-12-08  
**Trạng thái Cleanup:** **CLOSED — Development Baseline VERIFIED**  
**Nhánh / phạm vi:** Baseline Development sạch, thống nhất, đã khởi chạy và kiểm chứng thực tế đầy đủ (`pnpm dev`), sẵn sàng bàn giao sang giai đoạn Deployment.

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
