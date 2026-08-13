# Phase 1 — Repository inventory

> Snapshot kế thừa [00-baseline.md](./00-baseline.md) tại commit `afef5b19b4a47607b37f994d3df5cb333f7fec3c`.
>
> Tài liệu này là static inventory. Các mục “chưa thấy consumer” chưa phải quyết định `DELETE`.

## 1. Repository map

Repository có 17 pnpm project gồm root và 16 workspace: 1 Next.js app, 8 NestJS services và 7 shared packages.

| Khu vực | Tracked files | Vai trò |
|---|---:|---|
| `apps/web-client` | 203 | Next.js App Router frontend |
| `services/*` | 261 | 8 backend services, Prisma schema/migration và worker |
| `packages/*` | 33 | Shared cache, Prisma helper, env validation, Kafka, logger, NestJS guards và types |
| `scripts/` | 14 | Development, deploy, seed, backfill và manual verification |
| `tests/` | 3 | 1 Vitest integration smoke, 2 k6 scripts |
| `plan/` + `ideas/` | 12 tracked files trước audit | Active plan, historical implementation plans và thesis ideas |
| Root infra/config/docs | 20+ | pnpm/Turbo, Docker, Kong, env examples, README và TypeScript config |

Trên disk có `apps/admin-dashboard` rỗng và `apps/api-gateway/node_modules`, nhưng không có tracked source hoặc workspace manifest. Chúng được giữ nguyên trong Phase 1.

## 2. Runtime workspace inventory

| Workspace | Entrypoint và phạm vi runtime | HTTP inventory | Data owner |
|---|---|---:|---|
| `web-client` | Next.js App Router; 64 pages, 5 layouts, 30 action modules | Gọi backend qua Kong | Không sở hữu DB |
| `auth-service` | `main.ts`; auth, admin, internal user lookup, instructor request, support, cleanup | 6 controllers, 35 route decorators | User/session/audit/support/instructor-request |
| `course-service` | `main.ts`; catalog, curriculum, instructor, transcript, read-model, DLQ admin | 9 controllers, 64 route decorators | Course/catalog/curriculum/transcript/review/profile |
| `learning-service` | `main.ts`; enrollment, progress, certificate, outbox, DLQ | 4 controllers, 18 route decorators | Enrollment/progress/certificate/learning outbox |
| `payment-service` | `main.ts`; order aggregate, VNPay, earnings, payout, outbox | 6 controllers, 20 route decorators | Order/payment audit/earning/payout/payment outbox |
| `media-service` | `main.ts`; local/S3 upload and media asset lifecycle | 2 controllers, 10 route decorators | MediaAsset |
| `notification-service` | `main.ts`; notification API and Kafka delivery consumers | 2 controllers, 6 route decorators | Notification/delivery state |
| `community-service` | `main.ts`; community posts and course Q&A | 3 controllers, 21 route decorators | Post/question/answer/upvote |
| `ai-service` | `main.ts`; existing quiz generation/check only | 3 controller classes, 6 route decorators | AiQuizSession |

Default service ports are `3101` for auth, `3002`–`3008` for the remaining services, `3000` for web and `8000`/`8001` for Kong proxy/admin.

### 2.1 Module areas

- Auth: `auth`, `admin`, `internal`, `instructor-request`, `support`, `cleanup`, `prisma`.
- Course: `course`, `category`, `chapter`, `lesson`, `instructor`, `admin`, `internal`, `dlq`, `workers`, `scripts`, `prisma`.
- Learning: `enrollment`, `learning`, `dlq`, `prisma`.
- Payment: `order`, `vnpay`, `earnings`, `payout`, `event-history`, `prisma`.
- Media: `media`, `upload`, `storage`, `prisma`.
- Notification: `notification`, `prisma`.
- Community: `community`, `qa`, `internal-api`, `prisma`.
- AI: `quiz`, `health`, `prisma`, local provider/cache helpers.

## 3. Frontend inventory

`apps/web-client/src/app` có 64 `page.tsx` và 5 layouts. Route groups chính:

- public/auth: home, login, register, forgot-password, course/instructor discovery, policy/help pages;
- student: dashboard, learning player, certificates, orders, support, community và Q&A;
- instructor: course management/curriculum, analytics, earnings/payout, profile, media, transcript, community và Q&A;
- admin: users, courses/categories/reviews, orders/revenue/payout, DLQ, audit, notification, support, system config và community.

Có 30 action modules dưới `src/app/actions`, chia theo `admin`, `instructor`, auth, discovery, learning, payment, notification, community, Q&A, support và student dashboard.

Network boundary đã xác minh:

- `src/lib/api-client.ts` dùng `GATEWAY_URL`, mặc định `http://localhost:8000`.
- Auth refresh/login/register, discovery và trang VNPay return có raw `fetch`, nhưng vẫn dùng cùng Gateway URL.
- Không tìm thấy frontend source gọi trực tiếp port `3002`–`3101` của backend.
- Prefix được dùng gồm `/auth`, `/course`, `/learning`, `/payment`, `/media`, `/notification`, `/community`, `/qa`; chưa tìm thấy frontend source gọi trực tiếp prefix `/ai`.

## 4. Shared package consumer map

Map dưới đây dựa trên import thực tế, không chỉ manifest:

| Package | Consumer trực tiếp đã xác minh | Ghi chú |
|---|---|---|
| `@lms/types` | web-client, tất cả backend services, `nestjs-common` | `ApiResponse`, DTO payment/enrollment và legacy middleware factories |
| `@lms/logger` | `cache`, `nestjs-common`, auth, community, course, learning, media, notification, payment | AI khai báo dependency nhưng dùng local logger trong source hiện tại |
| `@lms/env-validator` | auth, course, media, notification, payment | AI dùng validator local; community/learning validate required keys trong `main.ts` |
| `@lms/db-prisma` | auth, course, notification | Consumer hiện chỉ import `withRetry` |
| `@lms/cache` | course, media | Course dùng cache/read model; media mới chỉ init/close cache ở bootstrap |
| `@lms/kafka-client` | course, learning, notification, payment | Typed topics, envelope, producer/consumer, retry/DLQ |
| `@lms/nestjs-common` | cả 8 backend services | Auth/Internal/Role guards, decorators và exception filter |

Public exports chưa thấy consumer trong source hiện tại:

- `@lms/db-prisma`: `createPrismaClient`, `dbConfig` và default export; `withRetry` có consumer.
- `@lms/types`: `createRequireAdmin`, `createRequireAuth`, `createRequireInternal` là Express-style factories không có consumer; NestJS guards đang được dùng.

Các export này chuyển sang dependency/dead-code audit; chưa xóa.

## 5. Prisma ownership

Mỗi service có `prisma/schema.prisma` riêng. Có tổng cộng 32 migration directories; không đọc hoặc sửa migration SQL trong Phase 1.

| Service | Models | Migrations |
|---|---|---:|
| AI | `AiQuizSession` | 2 |
| Auth | `User`, `RefreshToken`, `AuditLog`, `SystemConfig`, `SupportTicket`, `SupportTicketReply`, `InstructorRequest` | 8 |
| Community | `CommunityPost`, `Question`, `Answer`, `QuestionUpvote`, `AnswerUpvote` | 1 |
| Course | `Category`, `Course`, `Chapter`, `Lesson`, `LessonTranscript`, `TranscriptJob`, `EnrollmentSignal`, `CertificateTemplate`, `CourseCertificateTemplate`, `Review`, `FailedEvent`, `InstructorProfile` | 12 |
| Learning | `Enrollment`, `LessonProgress`, `Certificate`, `FailedEvent`, `OutboxEvent` | 1 |
| Media | `MediaAsset` | 1 |
| Notification | `Notification` | 1 |
| Payment | `Order`, `OrderEvent`, `VNPayAudit`, `InstructorEarning`, `InstructorPayoutProfile`, `Payout`, `OutboxEvent` | 6 |

Không tìm thấy import source path hoặc generated Prisma client xuyên service. `@lms/db-prisma` là helper dùng chung, không phải client truy cập database service khác.

## 6. Internal HTTP graph

Mọi caller được tìm thấy đều gửi `x-internal-secret`; endpoint đích dùng `InternalGuard` ở class hoặc method.

| Caller | Target | Contract dùng |
|---|---|---|
| auth | notification | `POST /internal/notifications` |
| course | auth | instructors, user batch, audit log |
| course | learning | enrollment check, course completion |
| community | learning | enrollment check |
| community | course | course, lesson, instructor course IDs |
| community | auth | user batch |
| learning | course | course, lesson, curriculum |
| learning | AI | quiz eligibility/check |
| notification | auth | user lookup |
| payment | course | authoritative course/price/instructor lookup |
| payment | auth | user batch, admin users, audit log |
| payment | notification | create internal notification |

Các internal course endpoints cho AI-context/transcript mutation và learning endpoint lesson completion chưa có caller trong tracked service source. Chúng có protected public counterparts hoặc có thể thuộc operational flow, nên action vẫn là `DEFER` đến khi kiểm tra scripts/docs/runtime references hoàn tất.

## 7. Kafka, outbox và DLQ graph

| Event family | Producer | Consumers | Reliability evidence |
|---|---|---|---|
| `payment.order.completed` | Payment transactional outbox sau khi checksum, status và amount được xác minh | Learning enrollment creator, payment earnings handler, notification | 5s/30s/1m retry chain, `system.dead-letter`; order/outbox uniqueness và enrollment idempotency |
| `learning.enrollment.created` | Learning transactional outbox trong cùng transaction tạo enrollment | Course enrollment count, notification | 5s/1m retry chain, `system.dead-letter`; `orderId`/user-course uniqueness |
| course catalog published/updated/archived/deleted/review-changed | Course producer | Course Redis read-model consumer | 5s/1m retry chain, `system.dead-letter` |
| `system.dead-letter` | Shared retry wrapper | Learning DLQ processor | Persist vào learning `FailedEvent` với unique `(topic, eventId)` khi có event ID |

Payment và learning start outbox workers trong runtime bootstrap. Course có embedded workers hoặc sibling worker containers trong production compose. Notification starts event consumers from its module service.

Course schema/controller có `FailedEvent` admin UI nhưng chưa tìm thấy writer vào model này trong tracked source. Đây là candidate cần Phase 2 xác minh, không phải kết luận dead code.

## 8. Payment trust boundary

Static flow hiện tại:

1. Client chỉ gửi `courseId` và optional `bankCode` khi tạo order.
2. Payment gọi `course-service /internal/courses/:id` để lấy status, price và instructor.
3. Payment tạo VNPay URL và Order từ dữ liệu course-service, không dùng amount từ client.
4. Callback VNPay được kiểm checksum và so amount với Order đang lưu.
5. Cập nhật Order, append order events và enqueue `payment.order.completed` nằm trong một Prisma transaction.
6. Learning consume event idempotently, tạo Enrollment và enqueue `learning.enrollment.created` trong một transaction khác.

Đây là boundary cần regression protection trong Phase 2–4; Phase 1 không thay đổi flow.

## 9. Cache ownership

| Owner | Storage/key family | Invalidation/usage |
|---|---|---|
| Auth | Redis session, prefix `session:` | Set/get/delete session; tách khỏi shared cache |
| Course | Shared Redis cache và read model, prefix `course:*` | Cache-aside cho discovery/category; invalidation sau writes; Kafka read-model update |
| AI | Redis helper local | Quiz/context cache và invalidation local |
| Community | In-memory user cache | TTL 5 phút cho internal auth lookups |
| Media | Shared cache connection | Bootstrap init/close đã có; chưa thấy cache read/write consumer |

Shared cache dùng graceful degradation và SCAN cho pattern invalidation.

## 10. Tests

Static inventory có 14 test assets:

- 11 unit files trong 6 workspaces;
- 1 integration smoke file;
- 2 k6 scripts.

Workspace có test script: `nestjs-common`, auth, learning, media, notification, payment. Web, course, community, AI và 6 shared packages khác không có test script. Baseline execution và các blocker nằm trong `00-baseline.md`.

## 11. Scripts và operational assets

### 11.1 Manifest/runtime callers

- Root runtime/dev: `prepare-dev.mjs`, `kill-dev-ports.mjs`, `warmup-neon-db.js`, `deploy-lightsail.sh`.
- Root seed/demo: `seed-all.ts`, `seed-dlq-demo.ts`.
- Mọi Prisma-owning service: `prisma-migrate-retry.js`, `prisma-postinstall.cjs`.

### 11.2 Không có manifest caller trực tiếp

- `clean-node-modules.ps1`, `kill-dev-ports.ps1`;
- `render-kong-production.sh`;
- `test-cache.mjs`, `test-course-publish-flow.ts`, `test-learning-flow.ts`.

Một số có thể là manual ops script hoặc được gọi từ shell script khác. Cần đọc và kiểm tra Git/docs history trước khi phân loại `KEEP`/`DELETE`.

### 11.3 Infrastructure

- Local compose: Zookeeper, Kafka, Kong.
- Production compose: 8 services, web-client, course HTTP container và 3 course worker containers.
- Production healthcheck gọi `/readyz` của cả 8 services.
- Kong có 8 upstream, global `cors` và `correlation-id`, route public/protected với JWT và header transformation.

## 12. Assets, generated code và documents

- Không có `dist`, `.next`, `coverage`, `node_modules`, `.turbo` hoặc generated Prisma client được Git track.
- Generated client tồn tại local ở cả 8 services nhưng đều ignored.
- Media upload chỉ track `uploads/.gitkeep`.
- Frontend track 7 public assets; nhóm `file.svg`, `globe.svg`, `next.svg`, `vercel.svg`, `window.svg` cần consumer check vì giống Next starter assets.
- `plan/` chứa master plan và 5 plan/roadmap lịch sử; `ideas/` chứa 6 proposal/thesis artifacts. Trạng thái active/historical sẽ được phân loại ở documentation audit.

## 13. Phase 1 observations chuyển tiếp

Các observation sau cần vào findings register sau khi bổ sung severity và validation:

- actual `ApiResponse.code` là `number`, khác ví dụ `string` trong master plan;
- gateway/community/learning health response chưa đồng nhất full `ApiResponse` shape;
- root smoke config bị thiếu;
- một số shared export, dependency, internal route, script và asset chưa thấy consumer;
- course `FailedEvent` có API/schema nhưng chưa thấy writer;
- manifest test/lint coverage không phủ toàn bộ workspace.

Không observation nào ở trên được dùng làm căn cứ xóa trong Phase 1.
