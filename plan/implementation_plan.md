# Kế hoạch FULL AUDIT + CLEANUP Repository LMS Microservices

> **Execution status:** hoàn tất Phase 0–7 ngày 2026-08-13. Kết quả cuối và các handoff ngoài repository nằm tại [`audit/07-final-state.md`](audit/07-final-state.md).

> Loại tài liệu: Master implementation plan cho phase ổn định nền tảng
>
> Phạm vi: Toàn bộ repository LMS hiện tại
>
> Mục tiêu duy nhất: audit, loại bỏ rác, giảm technical debt và chuẩn hóa nền tảng
>
> Không thuộc phase này: feature mới, AI Agent, thay đổi đề tài khóa luận

## 1. Mục tiêu phase

Đưa repository về trạng thái:

- sạch và không còn artifact, code, test, tài liệu hoặc dependency không có giá trị;
- nhất quán về cấu trúc, cấu hình, naming, scripts và API convention;
- dễ hiểu, dễ chạy, dễ kiểm thử và dễ maintain;
- giảm duplication, coupling, over-engineering và các abstraction không cần thiết;
- bảo toàn các luồng LMS đang hoạt động và các contract liên service;
- tạo baseline ổn định để thiết kế lại roadmap khóa luận ở phase sau.

Phase này không được đánh giá thành công bằng số lượng file đã xóa. Thành công được đánh giá bằng bằng chứng rằng repository nhỏ gọn hơn nhưng vẫn build, test và giữ nguyên hành vi đã cam kết.

## 2. Hiện trạng đã xác minh

Các nhận định dưới đây được đối chiếu trực tiếp với source code và cấu hình repository tại thời điểm cập nhật plan:

- Repository là monorepo dùng `pnpm workspace` và Turborepo.
- Có một frontend app: `apps/web-client`.
- Có tám backend services:
  - `auth-service`;
  - `course-service`;
  - `learning-service`;
  - `payment-service`;
  - `media-service`;
  - `notification-service`;
  - `community-service`;
  - `ai-service`.
- Có bảy shared packages:
  - `@lms/cache`;
  - `@lms/db-prisma`;
  - `@lms/env-validator`;
  - `@lms/kafka-client`;
  - `@lms/logger`;
  - `@lms/nestjs-common`;
  - `@lms/types`.
- Root đã có các quality commands chính: `build`, `lint`, `test`, `test:smoke`, `prisma:generate:all`.
- Test scripts hiện không đồng đều giữa các workspace; vì vậy không được hiểu `pnpm test` thành bằng chứng toàn bộ workspace đã được test.
- `.gitignore` đã loại phần lớn dependency, build output, coverage, generated Prisma client, local upload và secret files khỏi Git.
- Không phát hiện build/cache output phổ biến đang được Git track; `services/media-service/uploads/.gitkeep` là placeholder có chủ đích.
- README còn placeholder screenshot và mô tả AI; chúng phải được kiểm tra lại theo phạm vi sản phẩm thực tế.
- Thư mục `plan/` và `ideas/` có nhiều plan/đề xuất lịch sử, bao gồm đề xuất consolidation. Chúng là tài liệu tham khảo, không phải bằng chứng rằng thay đổi đã được phê duyệt hoặc triển khai.
- Plan cũ trong file này mô tả migration riêng cho `community-service`, trong khi source hiện đã có `main.ts`, `nest-cli.json`, các module `community`, `qa`, `PrismaService` và `InternalApiService`. Plan cũ vì vậy đã stale và được thay thế bởi master plan này.
- Working tree sạch tại thời điểm lập lại plan.

## 3. Phạm vi

### 3.1. Trong phạm vi

- Source code của frontend, services và shared packages.
- Workspace manifests, lockfile, TypeScript, ESLint, NestJS, Next.js và Turborepo config.
- Docker Compose, Kong, service Dockerfile và scripts vận hành/development.
- Prisma schema và migration history ở chế độ audit chỉ đọc.
- REST/internal API, Gateway header boundary, Kafka/outbox/DLQ/cache flows.
- Unit, integration, smoke và k6 test assets.
- README, plan, ideas, runbook, env example và comment trong code.
- Static assets, sample data, seed scripts và one-off maintenance scripts.
- Dependency trực tiếp, dev dependency và shared package usage.
- Naming, error handling, logging, trace ID và `ApiResponse<T>` consistency.

### 3.2. Ngoài phạm vi

- Phát triển feature mới dưới mọi hình thức.
- Xây mới hoặc triển khai AI Agent, single-agent, multi-agent, orchestrator hay agent dashboard.
- Mở rộng chức năng của `ai-service`.
- Thiết kế lại đề tài khóa luận hoặc triển khai roadmap khóa luận hiện có.
- Tự động merge/split service chỉ để giảm số lượng service.
- Thay đổi API contract, database ownership hoặc event contract nếu không phải sửa lỗi đã được chứng minh.
- Nâng major version framework/dependency chỉ vì có phiên bản mới hơn.
- Chạy Prisma migration, reset/seed database hoặc thay đổi dữ liệu thật.
- Đọc, in, sửa hoặc commit `.env` và secret thật.
- Cài package mới nếu chưa có phê duyệt riêng.

### 3.3. Cách xử lý `ai-service` trong phase này

`ai-service` là code hiện hữu nên vẫn nằm trong phạm vi audit về build, dependency, security, dead code, test và documentation. Tuy nhiên:

- không thêm capability AI mới;
- không triển khai Agent;
- không dùng roadmap khóa luận làm lý do để giữ code không còn được runtime hoặc UI sử dụng;
- không xóa/merge/di chuyển service chỉ dựa trên tên hoặc đề xuất cũ;
- mọi quyết định archive, disable hoặc remove phải dựa trên dependency graph, runtime usage, data ownership và contract impact, sau đó được duyệt như thay đổi rủi ro cao.

## 4. Nguyên tắc thực hiện

1. Source code và runtime config là nguồn sự thật; tài liệu chỉ là nguồn tham khảo.
2. Audit trước, phân loại sau, cleanup cuối cùng.
3. Mọi file hoặc dependency bị xóa phải có bằng chứng không còn consumer.
4. Không trộn cleanup với feature, redesign hoặc migration kiến trúc lớn.
5. Mỗi batch phải nhỏ, review được, có validation và rollback bằng Git.
6. Giữ nguyên public API, internal API, event schema và database ownership mặc định.
7. Không “chuẩn hóa” bằng cách tạo thêm abstraction nếu abstraction không loại được duplication thực tế.
8. Không ép mọi service giống nhau khi khác biệt xuất phát từ trách nhiệm runtime hợp lệ.
9. Không sửa migration history đã được áp dụng; migration chỉ được audit về tính nhất quán và rủi ro.
10. Không dùng số dòng code giảm được làm tiêu chí duy nhất.

## 5. Hệ thống phân loại quyết định

Mỗi phát hiện phải được ghi nhận với một action duy nhất:

| Action | Ý nghĩa | Điều kiện |
|---|---|---|
| `KEEP` | Giữ nguyên | Có consumer, có trách nhiệm rõ hoặc cần cho vận hành |
| `FIX` | Sửa tối thiểu | Có lỗi, inconsistency hoặc technical debt đã chứng minh |
| `SIMPLIFY` | Đơn giản hóa | Có abstraction/flow dư thừa và có cách thay thế ít phức tạp hơn |
| `DELETE` | Xóa | Không có consumer, không thuộc contract và không cần cho vận hành |
| `DOCUMENT` | Chỉ cần làm rõ | Code đúng nhưng khó hiểu hoặc tài liệu thiếu/stale |
| `DEFER` | Hoãn có lý do | Rủi ro cao, thiếu bằng chứng hoặc thuộc phase khác |

Mỗi finding phải có tối thiểu:

- ID và mức độ `P0/P1/P2/P3`;
- workspace/file liên quan;
- bằng chứng: import, route, script, config, test, runtime flow hoặc Git history;
- tác động nếu giữ nguyên;
- action đề xuất;
- validation tương ứng;
- trạng thái và quyết định cuối cùng.

### 5.1. Mức ưu tiên

| Mức | Ý nghĩa |
|---|---|
| `P0` | Secret exposure, mất dữ liệu, auth bypass, payment trust violation hoặc build toàn repo bị chặn |
| `P1` | Contract sai, runtime bug, dependency/config nguy hiểm, test tạo cảm giác an toàn giả |
| `P2` | Dead code, duplication, stale docs, inconsistency hoặc maintainability debt đáng kể |
| `P3` | Cosmetic cleanup, naming hoặc formatting không ảnh hưởng hành vi |

### 5.2. Bằng chứng bắt buộc trước khi xóa

Không xóa chỉ vì “trông có vẻ không dùng”. Tối thiểu phải kiểm tra:

- import/export và dynamic import;
- route/module registration;
- package scripts, Docker, Kong, CI và deployment references;
- Kafka topic/event producer/consumer;
- Prisma model, migration, seed và maintenance script;
- frontend server action/API call;
- test, fixture, documentation và operational workflow;
- string-based lookup hoặc file loading ở runtime.

Nếu chưa đủ bằng chứng, action phải là `DEFER`, không phải `DELETE`.

## 6. Deliverables bắt buộc

Khi thực thi phase này, tạo bộ artifact audit dưới `plan/audit/`:

| File | Nội dung |
|---|---|
| `00-baseline.md` | Toolchain, workspace, Git baseline và kết quả quality gate ban đầu |
| `01-repository-inventory.md` | Inventory source, routes, DB ownership, events, scripts, tests và docs |
| `02-findings-register.md` | Danh sách finding, bằng chứng, ưu tiên, action và trạng thái |
| `03-dependency-audit.md` | Dependency usage, version drift, duplicate package và quyết định |
| `04-contract-matrix.md` | Gateway, REST/internal API, events và `ApiResponse<T>` matrix |
| `05-cleanup-log.md` | Từng batch thay đổi, file xóa/sửa, lý do và rollback note |
| `06-validation-report.md` | Kết quả build/lint/test/smoke và các giới hạn validation |
| `07-final-state.md` | Kiến trúc sau cleanup, debt còn lại và handoff cho phase sau |

Không đưa report vào `.agents/`. Không sao chép secret hoặc giá trị `.env` thật vào artifact.

## 7. Work Breakdown Structure

### Phase 0 — Freeze scope và chụp baseline

#### Công việc

- Xác nhận working tree và ghi nhận thay đổi có sẵn của người dùng; không overwrite chúng.
- Ghi nhận phiên bản Node, pnpm, OS và workspace graph.
- Liệt kê tất cả app/service/package, scripts, ports, Docker services và Kong routes.
- Chạy quality gate hiện có để tạo baseline trước cleanup.
- Ghi rõ test nào không chạy được và nguyên nhân; không đánh dấu pass nếu script không tồn tại.
- Chốt nguyên tắc: không feature, không Agent, không service consolidation tự động.

#### Exit criteria

- Có `00-baseline.md` và kết quả từng command.
- Có danh sách lỗi baseline tách biệt với lỗi do cleanup gây ra.
- Không có source code bị thay đổi trong phase này.

### Phase 1 — Inventory và dependency graph

#### 1.1. Runtime inventory

- Map entrypoint và module registration của từng service.
- Map frontend route, server action, API client và backend endpoint được gọi.
- Map Kong route → service → controller → data owner.
- Map internal API và nơi áp dụng `x-internal-secret`.
- Map Kafka producer/consumer, topic, idempotency, outbox, retry và DLQ.
- Map cache key owner và invalidation flow.
- Map Prisma schema/migration owner; phát hiện mọi cross-service database access.

#### 1.2. Repository inventory

- Phân loại source, test, script, config, docs, generated file, asset và local-only artifact.
- Liệt kê barrel export, shared helper và duplicate implementation.
- Liệt kê one-off/backfill/seed scripts và xác định còn cần vận hành hay chỉ là lịch sử.
- Liệt kê plan/idea/document trùng lặp hoặc mâu thuẫn.

#### Exit criteria

- Có consumer map cho mọi workspace và shared package.
- Có contract matrix ban đầu.
- Chưa xóa file hoặc dependency.

### Phase 2 — Audit theo từng trục

#### 2.1. Source code và kiến trúc

- Dead file, dead export, unreachable branch và duplicate helper.
- Controller/service quá lớn, nhưng chỉ tách khi giảm được coupling hoặc test complexity rõ ràng.
- Abstraction chỉ có một implementation, wrapper không thêm policy và factory không có biến thể.
- Code path cũ tồn tại song song với path mới sau migration.
- Direct `process.env` rải rác, config parsing lặp lại hoặc default không nhất quán.
- Error handling, status code, response shape, trace ID và logging không đồng nhất.
- Circular dependency và shared package phụ thuộc ngược vào service/app.

#### 2.2. Dependency và toolchain

- Dependency khai báo nhưng không import/use.
- Dependency được dùng nhưng chỉ tồn tại do hoisting hoặc dependency bắc cầu.
- Runtime dependency đặt nhầm ở `devDependencies` và ngược lại.
- Nhiều package giải quyết cùng một nhiệm vụ không cần thiết.
- Version drift giữa các NestJS/Prisma/TypeScript/testing packages.
- Root dependency chỉ phục vụ một workspace nhưng không có lý do để ở root.
- Script gọi tool không được khai báo hoặc không còn file đích.
- Lockfile orphan/stale sau khi manifest thay đổi.

Không cài thêm dependency scanner. Kết luận phải dựa trên manifest, static search, TypeScript/build resolution và runtime/config references.

#### 2.3. Test và chất lượng

- Test thực sự được root/Turbo chạy hay chỉ tồn tại trên disk.
- Test trùng lặp, skipped, placeholder, flaky hoặc assert quá yếu.
- Mock tạo hành vi khác production contract.
- Thiếu test ở trust boundary quan trọng: auth, internal secret, payment amount/status, outbox/idempotency.
- Integration/smoke test còn gọi route cũ hoặc yêu cầu setup không được mô tả.
- k6 script có còn khớp endpoint/rate limit hiện tại.
- Coverage artifact và fixture không còn consumer.

Mục tiêu là chất lượng và khả năng phát hiện regression, không chạy theo coverage percentage hình thức.

#### 2.4. Documentation

- README so với package scripts, ports, service list, route và workflow thực tế.
- Mô tả AI/Agent so với code đang tồn tại và scope đã đóng băng.
- Screenshot placeholder, link hỏng, command stale và setup thiếu bước.
- Plan lịch sử đã hoàn tất, bị supersede hoặc chỉ là ý tưởng chưa duyệt.
- Comment giải thích implementation cũ nhưng không còn đúng.
- `.env.example` có đủ key name cần thiết mà không chứa secret hay không.

#### 2.5. Security và data boundary

- Kong xác minh JWT và injection của `x-user-id`, `x-user-role`.
- Protected route có vô tình nhận header giả khi bypass Gateway hay không.
- `/internal/*` có luôn yêu cầu `x-internal-secret` hay không.
- Service có truy cập database của service khác hay không.
- Payment-critical input có tin giá/owner/status từ client hay không.
- Log/error có lộ token, secret, PII hoặc stack trace không cần thiết hay không.
- Upload validation, path traversal và local/S3 storage boundary.
- CORS, Helmet, rate limit và production default.

Security finding được sửa trong phase này nếu là hardening/bug fix tối thiểu; security redesign lớn phải tách proposal riêng.

#### 2.6. Infrastructure và operations

- Docker service, healthcheck, dependency, port và volume còn khớp runtime.
- Kong upstream/route/plugin có service/route mồ côi hay không.
- Root dev scripts có start thừa/thiếu workspace hay không.
- Production compose có cấu hình khác local ngoài chủ đích hay không.
- Deploy/render/warmup/kill-port scripts có portable, còn được gọi và fail-safe hay không.
- Graceful shutdown cho HTTP, Prisma, Kafka consumer và background worker.

#### Exit criteria

- Mọi finding nằm trong `02-findings-register.md`.
- Không có quyết định xóa chỉ dựa trên phỏng đoán.
- P0/P1 được tách khỏi cleanup thuần túy.

### Phase 3 — Review và chốt cleanup backlog

Chia finding thành bốn batch:

| Batch | Loại thay đổi | Cách duyệt |
|---|---|---|
| A — Không đổi hành vi | artifact, import/export chết, comment stale, docs sai rõ ràng | Có thể thực hiện sau khi có bằng chứng |
| B — Rủi ro thấp | dependency không dùng, duplicate helper nội bộ, script/config inconsistency | Review impact + workspace validation |
| C — Rủi ro vừa | refactor flow nội bộ, test rewrite, shared abstraction simplification | Review contract + targeted regression test |
| D — Rủi ro cao | xóa/merge service, đổi DB/event/API, sửa migration history | Không thực hiện trong phase nếu chưa có phê duyệt riêng |

#### Exit criteria

- Mỗi finding có action, batch và validation owner.
- Có danh sách `DEFER` kèm lý do rõ ràng.
- Batch D không bị lẫn vào cleanup thông thường.

### Phase 4 — Thực hiện cleanup theo batch

#### 4.1. Batch A — Repository hygiene

- Xóa generated/cache/log/temp artifact bị track nếu có.
- Xóa file rỗng, duplicate hoặc stale khi đã chứng minh không có consumer.
- Sửa comment, link, path và tài liệu sai rõ ràng.
- Archive hoặc xóa plan lịch sử theo quyết định đã duyệt; không để ý tưởng cũ trông như kế hoạch đang thực thi.
- Chuẩn hóa encoding UTF-8, line ending và filename gây nhầm lẫn nếu không phá tooling.

#### 4.2. Batch B — Dependency, config và script cleanup

- Gỡ dependency không dùng và cập nhật lockfile có kiểm soát.
- Bổ sung dependency bị dùng qua hoisting vào đúng workspace; việc cài package vẫn cần phê duyệt nếu phát sinh download.
- Loại script mồ côi; sửa script trỏ sai entrypoint.
- Chuẩn hóa script names khi không phá root/Turbo/Docker/README consumer.
- Đồng bộ tsconfig/Nest/Next/Turbo config ở phần có thể chia sẻ hợp lý.
- Không đổi major version trong cleanup mặc định.

#### 4.3. Batch C — Code và test simplification

- Gộp duplicate helper sau khi xác minh semantics giống nhau.
- Xóa wrapper/adapter không thêm policy hoặc boundary có giá trị.
- Loại code path cũ sau migration nếu path mới đã có contract test.
- Rút gọn controller/service chỉ khi giữ nguyên route, payload, status và response shape.
- Sửa test stale/weak; không xóa test chỉ vì test đang fail.
- Thêm regression test chỉ cho hành vi hiện hữu bị thiếu bảo vệ; đây không được xem là feature mới.

#### Quy tắc cho mỗi cleanup batch

1. Ghi before evidence.
2. Thực hiện một nhóm thay đổi liên quan.
3. Chạy targeted validation ngay.
4. Kiểm tra diff để tránh thay đổi ngoài scope.
5. Ghi kết quả và rollback note vào cleanup log.
6. Chỉ chuyển batch tiếp theo khi không có regression chưa giải thích.

### Phase 5 — Chuẩn hóa contract tối thiểu

Các chuẩn bắt buộc phải được xác minh, không tự ý thiết kế lại:

- Client gọi backend thông qua Kong Gateway.
- Gateway xác minh JWT và inject `x-user-id`, `x-user-role` cho protected routes.
- `/internal/*` yêu cầu `x-internal-secret`.
- Không service nào truy cập database của service khác.
- Prisma schema và migration thuộc service sở hữu dữ liệu.
- Kafka consumer idempotent.
- Payment-critical event dùng outbox/retry/DLQ khi flow hiện tại yêu cầu.
- API response giữ shape:

```ts
interface ApiResponse<T> {
  success: boolean;
  code: number;
  message: string;
  data: T | null;
  trace_id: string;
}
```

Nếu source hiện tại cố ý khác chuẩn, ghi mismatch và impact. Chỉ sửa khi không làm vỡ contract hoặc đã có quyết định riêng.

### Phase 6 — Validation toàn repository

#### 6.1. Static và build gates

```bash
git diff --check
pnpm lint
pnpm build
```

#### 6.2. Test gates

```bash
pnpm test
pnpm test:smoke
```

`pnpm test:smoke` chỉ được đánh dấu pass khi stack phụ thuộc đã chạy đúng theo hướng dẫn. Nếu không có môi trường, ghi `NOT RUN` kèm lý do và manual verification; không ghi `PASS`.

#### 6.3. Prisma gate

```bash
pnpm prisma:generate:all
```

Chỉ chạy generate khi cleanup chạm Prisma schema/client setup. Không chạy migrate, reset hoặc seed trong phase này nếu chưa được yêu cầu riêng.

#### 6.4. Contract và operations gates

- So sánh Kong route với controller registration.
- Kiểm tra health endpoint của từng service được deploy.
- Kiểm tra protected/internal route boundary.
- Smoke test các luồng LMS cốt lõi hiện hữu:
  - login và session;
  - course discovery/detail;
  - enrollment/learning progress;
  - payment → enrollment event flow;
  - media upload theo storage mode hiện hữu;
  - notification;
  - community/Q&A.
- AI flow hiện hữu chỉ được regression test nếu cần chứng minh cleanup không làm hỏng code đang giữ; không mở rộng hoặc triển khai Agent.

#### 6.5. Final diff gate

```bash
git status --short
git diff --stat
git diff --check
```

Kiểm tra thủ công:

- không có secret hoặc `.env` thật trong diff;
- không có migration mới ngoài scope;
- không có feature mới;
- không có API/event contract thay đổi không được ghi nhận;
- mọi file xóa đều có evidence và cleanup-log entry;
- lockfile chỉ đổi tương ứng với manifest đã duyệt.

### Phase 7 — Documentation truth và handoff

#### Công việc

- Cập nhật README theo current state sau cleanup.
- Tách rõ tài liệu active, historical và thesis idea.
- Xóa placeholder hoặc ghi rõ trạng thái thay vì để TODO gây hiểu nhầm.
- Ghi command thực sự tồn tại và điều kiện chạy.
- Cập nhật project structure, service responsibility và contract matrix.
- Tổng hợp debt còn lại, nhất là finding `DEFER` và lý do không xử lý.
- Chỉ sau khi phase này hoàn tất mới bắt đầu thiết kế lại plan khóa luận/AI.

#### Exit criteria

- Người mới có thể xác định cách setup, chạy, build, test và hiểu service boundary chỉ từ tài liệu active.
- Không còn plan stale được trình bày như work-in-progress.
- Có final-state report và danh sách debt có chủ đích.

## 8. Audit matrix theo workspace

| Workspace | Trọng tâm audit | Validation tối thiểu |
|---|---|---|
| `apps/web-client` | route/page trùng, server actions, API usage, client/server boundary, assets, deps, lint | lint + build + critical page smoke |
| `auth-service` | JWT/header trust, internal routes, Redis, audit/support/cleanup modules, Prisma ownership | build + unit tests + auth/internal smoke |
| `course-service` | controller/module size, read model, workers, Kafka/cache, transcript scripts, migrations | build + worker/route checks + targeted tests |
| `learning-service` | enrollment/progress, outbox, Kafka idempotency, DLQ, course client | build + unit tests + enrollment flow |
| `payment-service` | amount trust, VNPay, order aggregate, earnings/payout, outbox/audit | build + payment unit tests + payment flow |
| `media-service` | upload guards, storage abstraction, local/S3 branches, upload artifacts | build + storage/upload tests |
| `notification-service` | mailer, user lookup, event consumption, template/config usage | build + unit tests + event flow |
| `community-service` | post-Q&A duplication, internal clients, completed migration residue, Prisma ownership | build + route/contract tests |
| `ai-service` | existing usage only, dead prototype, deps/config/security, README claims; no Agent work | build + existing regression only |
| `packages/*` | actual consumers, public exports, version drift, duplication, build outputs | package build + consumer build/test |
| `scripts/` | caller, safety, portability, stale one-off/backfill/seed logic | dry/static review; no destructive run |
| `tests/` | discovery by root scripts, endpoint drift, fixtures, environment assumptions | targeted unit/integration/smoke |
| root infra/docs | Turbo/workspace, Docker/Kong, env examples, README/plan consistency | root quality gates + config cross-check |

## 9. Tiêu chí giảm over-engineering

Chỉ đánh dấu `SIMPLIFY` khi ít nhất một điều đúng:

- abstraction có một implementation và không bảo vệ boundary/policy;
- cùng một dữ liệu bị map qua nhiều DTO/helper mà không có validation hoặc compatibility benefit;
- có event/queue/cache nhưng flow không cần async, retry hoặc decoupling và không có consumer độc lập;
- cùng một policy được copy ở nhiều service thay vì shared ở đúng boundary;
- service-to-service call chỉ tồn tại vì ownership sai, nhưng thay đổi ownership phải được tách thành ADR rủi ro cao;
- framework pattern làm tăng số file/indirection nhưng không cải thiện testability hoặc separation of concerns.

Không coi các thành phần sau là over-engineering nếu chúng bảo vệ reliability hoặc trust boundary thực tế:

- transactional outbox cho payment/enrollment-critical flow;
- idempotency, retry và DLQ cho event consumer;
- internal secret guard;
- Prisma ownership theo service;
- trace ID và structured logging;
- storage adapter khi local và S3 đều là mode được hỗ trợ thật.

## 10. Definition of Done

Phase FULL AUDIT + CLEANUP chỉ hoàn tất khi:

- 100% workspace đã có inventory và consumer map;
- 100% finding có evidence, action và trạng thái;
- không còn P0/P1 chưa xử lý mà không có owner/decision rõ ràng;
- mọi file/dependency bị xóa có bằng chứng và validation;
- root build/lint/test đạt baseline đã thống nhất hoặc mọi giới hạn đều được ghi rõ;
- smoke test các core LMS flow pass hoặc có `NOT RUN` trung thực kèm manual steps;
- API, event, Gateway và database ownership contract không bị thay đổi ngoài ý muốn;
- không có secret, generated junk hoặc local artifact bị commit;
- README và tài liệu active khớp source code;
- AI Agent không được phát triển hoặc triển khai trong phase;
- repository có final-state report và backlog debt có chủ đích;
- working diff chỉ chứa cleanup/hardening/test/doc thay đổi thuộc scope.

## 11. Điều kiện dừng và yêu cầu phê duyệt riêng

Dừng batch liên quan và xin quyết định trước khi:

- xóa hoặc merge một service/shared package;
- đổi public API, internal API hoặc Kafka event schema;
- thay đổi database ownership hoặc sửa migration history;
- cần cài package hoặc chạy lệnh có network/download;
- cần chạy migration, reset, seed hoặc tác động dữ liệu;
- phát hiện thay đổi có sẵn của người dùng chồng lấn với cleanup;
- không thể chứng minh file/dependency là dead;
- cleanup có nguy cơ thay đổi business behavior;
- phát hiện secret thật trong Git history hoặc source.

## 12. Thứ tự thực thi đề xuất

1. Phase 0: baseline, không sửa code.
2. Phase 1: inventory và graph, không sửa code.
3. Phase 2: audit toàn bộ, không xóa theo cảm tính.
4. Phase 3: review findings và chốt batch.
5. Phase 4.1: hygiene/doc/artifact cleanup.
6. Phase 4.2: dependency/config/script cleanup.
7. Phase 4.3: code/test simplification có regression protection.
8. Phase 5-6: contract review và full validation.
9. Phase 7: cập nhật documentation truth và final handoff.

Không bắt đầu thiết kế hoặc triển khai AI Agent trước khi Definition of Done của phase này được đáp ứng.
