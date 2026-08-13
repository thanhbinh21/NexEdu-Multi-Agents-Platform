# Phase 0 — Repository baseline

> Thời điểm chụp: 2026-08-13 12:29:44 +07:00
>
> Phạm vi: baseline trước cleanup; chưa sửa source, API, event, Prisma schema/migration hoặc dependency manifest.

## 1. Scope freeze

- Chỉ audit và cleanup hành vi hiện hữu; không phát triển feature hoặc AI Agent.
- Không tự động merge/xóa service hay shared package.
- Không thay đổi public/internal API, Kafka event, database ownership hoặc `ApiResponse<T>` nếu chưa có bằng chứng và quyết định riêng.
- Không đọc hoặc ghi `.env` thật; không chạy migrate, reset, seed hoặc package install.
- Lỗi ghi trong tài liệu này là lỗi có sẵn tại baseline, chưa phải regression từ cleanup.

## 2. Git và toolchain

| Hạng mục | Giá trị |
|---|---|
| Branch | `minhzu` |
| Commit | `afef5b19b4a47607b37f994d3df5cb333f7fec3c` |
| Working tree trước audit | Sạch (`git status --short` không có output) |
| Node.js | `v22.12.0` |
| pnpm | `8.15.0` |
| Turbo thực thi | `2.9.9` |
| Vitest thực thi | `4.1.5` |
| OS | Windows NT `10.0.26200.0` |

Root khai báo `packageManager: pnpm@8.15.0`, Node `>=18.0.0` và pnpm `>=8.0.0`; toolchain hiện tại đáp ứng các constraint này.

## 3. Workspace graph

pnpm nhận diện 17 project gồm root và 16 workspace:

| Nhóm | Workspace |
|---|---|
| App | `web-client` |
| Service | `@lms/auth-service`, `@lms/course-service`, `@lms/learning-service`, `@lms/payment-service`, `@lms/media-service`, `@lms/notification-service`, `@lms/community-service`, `@lms/ai-service` |
| Shared package | `@lms/cache`, `@lms/db-prisma`, `@lms/env-validator`, `@lms/kafka-client`, `@lms/logger`, `@lms/nestjs-common`, `@lms/types` |

`pnpm-workspace.yaml` và root `package.json` cùng khai báo `apps/*`, `services/*`, `packages/*`. Trên disk còn hai directory không thuộc workspace:

- `apps/admin-dashboard`: rỗng, không có file được Git track.
- `apps/api-gateway`: chỉ thấy `node_modules`, không có file được Git track.

Hai directory này mới là ứng viên local artifact. Action tạm thời là `DEFER` đến Phase 1 để kiểm tra toàn bộ consumer/reference; chưa xóa.

## 4. Script coverage

| Workspace | Scripts liên quan quality/runtime |
|---|---|
| root | `build`, `lint`, `test`, `test:smoke`, `prisma:generate:all`, các script dev/Docker/setup/seed |
| `web-client` | `build`, `dev`, `lint`, `start` |
| `@lms/nestjs-common` | `build`, `dev`, `test` |
| `@lms/auth-service` | `build`, `dev`, `start`, `start:prod`, `test`, Prisma scripts |
| `@lms/learning-service` | `build`, `dev`, `start`, `test`, Prisma scripts |
| `@lms/media-service` | `build`, `dev`, `start`, `test`, Prisma scripts |
| `@lms/notification-service` | `build`, `dev`, `start`, `test`, Prisma scripts |
| `@lms/payment-service` | `build`, `dev`, `start`, `test`, Prisma scripts, `backfill:order-events` |
| `@lms/community-service` | `build`, `dev`, `start`, Prisma scripts; không có `test` |
| `@lms/course-service` | `build`, HTTP/worker dev và start scripts, Prisma scripts, backfill/warmup; không có `test` |
| `@lms/ai-service` | `build`, `dev`, `start`, `start:prod`, Prisma scripts; không có `test` |
| 6 shared package còn lại | `build`; một số có `dev`; không có `test` |

Turbo có task `build`, `lint`, `test`, `dev` và `prisma:generate`. Root `pnpm lint` hiện chỉ discover được một task thực thi là `web-client#lint`. Root `pnpm test` chỉ có thể discover 6 workspace khai báo `test`, vì vậy không phải bằng chứng rằng toàn bộ 16 workspace đã được test.

## 5. Test inventory

Static discovery, loại `node_modules`, `.next` và `dist`, tìm thấy 14 test asset:

| Workspace/khu vực | Số file |
|---|---:|
| `packages/nestjs-common` | 2 |
| `services/auth-service` | 1 |
| `services/learning-service` | 1 |
| `services/media-service` | 3 |
| `services/notification-service` | 1 |
| `services/payment-service` | 3 |
| `tests/integration` | 1 |
| `tests/k6` | 2 |

Không tìm thấy unit test trong `web-client`, `course-service`, `community-service`, `ai-service` và phần lớn shared package. Đây là inventory, chưa kết luận test nào cần bổ sung hoặc xóa.

## 6. Runtime ports và infrastructure

Default port từ `services/*/src/main.ts`:

| Runtime | Port |
|---|---:|
| `web-client` | `3000` theo Next.js default/script hiện tại |
| `auth-service` | `3101` |
| `course-service` | `3002` |
| `payment-service` | `3003` |
| `media-service` | `3004` |
| `notification-service` | `3005` |
| `learning-service` | `3006` |
| `community-service` | `3007` |
| `ai-service` | `3008` |
| Kong proxy/admin | `8000` / `8001` |
| Kafka/Zookeeper local compose | `9092` / `2181` |

`docker-compose.yml` khai báo `zookeeper`, `kafka`, `kong`. `docker-compose.production.yml` bổ sung 8 backend services, 3 course workers và `web-client`.

Kong map 8 upstream tương ứng với service ports trên và có các path chính:

| Upstream | Route path |
|---|---|
| auth | `/health`, `/auth`, `/instructor` |
| course | `/course` |
| learning | `/learning` |
| community | `/community`, `/qa` |
| payment | `/payment` |
| media | `/media` |
| notification | `/notification` |
| ai | `/ai` |

Các path có route public/protected riêng tùy service; contract/plugin chi tiết sẽ được kiểm tra ở Phase 1–2. Global plugin được thấy ở baseline: `cors`, `correlation-id`.

Artifact phổ biến được Git track chỉ có `services/media-service/uploads/.gitkeep`, là placeholder có chủ đích theo plan; chưa có bằng chứng để xóa.

## 7. Quality gate baseline

| Command | Kết quả | Bằng chứng chính |
|---|---|---|
| `git diff --check` | PASS | Không có output trước khi tạo artifact baseline. |
| `pnpm lint` | FAIL | `web-client#lint`: 353 vấn đề, gồm 115 errors và 238 warnings. Nhóm lỗi nổi bật: `react-hooks/set-state-in-effect`, `react-hooks/refs`, `@typescript-eslint/no-explicit-any`. Turbo chỉ chạy 1 lint task. |
| `pnpm build` | FAIL | Dừng tại `@lms/nestjs-common#build`: không resolve được `@nestjs/common`, `@nestjs/core`, `express`, `@lms/logger`, `@lms/types`; 5/8 task đã thành công hoặc lấy từ cache trước khi dừng. |
| `pnpm test` | FAIL | Dừng ở prerequisite `@lms/nestjs-common#build` với cùng lỗi dependency resolution; 5/8 task thành công trước khi dừng. |
| `pnpm -r --workspace-concurrency=6 --no-bail --if-present run test` | FAIL | 2 workspace pass, 4 workspace fail khi load suite; chi tiết bên dưới. |
| `pnpm test:smoke` | FAIL / NOT RUN về runtime | Script trỏ tới `vitest.smoke.config.ts` không tồn tại nên Vitest dừng ở startup. Docker engine cũng không hoạt động, vì vậy không có stack để chạy HTTP smoke. |
| `pnpm prisma:generate:all` | NOT RUN | Phase 0 không sửa Prisma schema/client setup; plan chỉ yêu cầu gate này khi có thay đổi liên quan. |

Kết quả chạy test trực tiếp, bỏ qua Turbo prerequisite build:

| Workspace | Kết quả |
|---|---|
| `auth-service` | PASS — 1 file, 3 tests |
| `learning-service` | PASS — 1 file, 4 tests |
| `nestjs-common` | FAIL — 1 file pass/1 file fail; 4 tests pass; suite guard không load vì thiếu `@nestjs/common` |
| `media-service` | FAIL — 1 file pass/2 file fail; 6 tests pass; 2 controller suite không load vì thiếu `@lms/nestjs-common` |
| `notification-service` | FAIL — suite không load vì thiếu `@lms/nestjs-common` |
| `payment-service` | FAIL — 2 file pass/1 file fail; 4 tests pass; payout controller suite không load vì thiếu `@lms/nestjs-common` |

Tổng cộng có 18 assertions pass trong các suite load được, nhưng toàn gate vẫn là FAIL.

## 8. Baseline findings cần đưa sang register

| ID tạm | Ưu tiên sơ bộ | Finding | Action hiện tại |
|---|---|---|---|
| `BASE-001` | P1 | Root build bị chặn tại `@lms/nestjs-common`; install state cục bộ của package chỉ có `node_modules/.vite`, dù manifest và lockfile có khai báo dependency cần thiết. | `DEFER` kết luận nguyên nhân đến dependency audit; không tự chạy install. |
| `BASE-002` | P1 | `test:smoke` gọi config không tồn tại, nên quality command được tài liệu/root manifest công bố không thể khởi động. | `FIX` sau khi inventory lịch sử/config consumer. |
| `BASE-003` | P1 | Root test có coverage giả: chỉ 6/16 workspace có test script và Turbo còn bị build prerequisite chặn trước khi thu thập toàn bộ test. | `FIX`/`DOCUMENT` sau test audit. |
| `BASE-004` | P2 | Web lint có 115 errors và 238 warnings tại baseline. | Phân nhóm thành các batch nhỏ sau frontend audit; không bulk-fix trong Phase 0. |
| `BASE-005` | P3 | Hai directory app ngoài workspace tồn tại trên disk nhưng không có tracked source; `api-gateway` chỉ còn local `node_modules`. | `DEFER` đến khi hoàn thành reference search. |

Mức ưu tiên trên là sơ bộ. Phase 2 phải bổ sung file/line evidence, impact, validation owner và quyết định cuối trước khi chuyển vào `02-findings-register.md`.

## 9. Giới hạn và bước tiếp theo

- Không cài lại dependency nên chưa phân biệt dứt điểm lỗi manifest/link với install state cục bộ bị thiếu.
- Không chạy HTTP smoke do thiếu config và Docker engine không hoạt động.
- Chưa audit route/controller, internal secret, JWT injection, Kafka/outbox/DLQ, cache ownership hoặc Prisma ownership; đây là Phase 1–2.
- Bước tiếp theo đúng plan là tạo inventory và consumer graph, chưa cleanup/xóa file.
