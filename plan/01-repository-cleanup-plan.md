# NexEdu Repository Cleanup Plan

> **SUPERSEDED 2026-08-19:** giữ làm provenance. Current findings và execution order nằm tại [`docs/discovery`](../docs/discovery/README.md).

> Mục tiêu: tạo baseline sạch, kiểm chứng được trước architecture simplification và thesis implementation.  
> Phạm vi: cleanup repository, contract drift, dead/stale artifacts, test/CI baseline và migration safety.  
> Không thuộc phạm vi: gộp service, đổi business behavior, xây assessment mới, agent hoặc MCP.

## 1. Evidence baseline

Inventory ngày 2026-08-14 từ source code:

- 1 Next.js client, Kong, 8 backend service, 7 shared package; 39 Prisma model và khoảng 180 controller route.
- Service footprint: AI `2 controllers/6 routes/1 model`; Auth `6/35/7`; Community `3/21/5`; Course `9/64/12`; Learning `4/18/5`; Media `2/10/1`; Notification `2/6/1`; Payment `6/20/7`.
- AI và Course không có test script; Learning chưa có test cho core completion/certificate.
- Không có tracked CI workflow.
- Working tree đã có thay đổi tài liệu của user; mọi cleanup phải tránh ghi đè/revert chúng.
- Không đọc `.env`; chỉ dùng `.env.example`, schema/config và source.

## 2. Execution rules

1. Thực hiện theo thứ tự phase/task; mỗi task là một PR/commit logic nhỏ, không commit tự động.
2. Trước mỗi deletion phải có evidence: `git ls-files`, import/reference search, route/client search, runtime/config ownership và data check nếu liên quan schema.
3. Không đổi public route hoặc `ApiResponse<T>` nếu chưa có compatibility test và deprecation decision.
4. Không chạy migration/package install khi chưa được user phê duyệt.
5. Mỗi task kết thúc bằng fresh validation; failure phải được ghi vào checklist, không bỏ qua.
6. Architecture decisions được chuyển sang Plan 02, không “cleanup lén” bằng cách gộp service.

## 3. Global verification matrix

| Change type | Required verification |
|---|---|
| Docs/config | link/path check, config-key reference search, `git diff --check` |
| TypeScript/dependency | targeted test, `pnpm lint`, `pnpm build` |
| Shared package | build + tests của mọi direct consumer |
| API/response | route inventory + contract tests + Kong/web caller checks |
| Prisma/schema | `pnpm prisma:generate:all`, migration SQL review, pre/post row-count query, rollback rehearsal |
| Docker/runtime | rendered config validation, compose config parse, health/smoke tests |
| Kafka/event | producer-consumer inventory, contract test, duplicate/retry/DLQ test |

## Phase 0 — Freeze and reproduce the baseline

### CLN-001 — Record a machine-readable repository inventory

- **WHY:** các audit cũ là snapshot lịch sử; cleanup cần baseline tái tạo được từ HEAD.
- **WHAT:** thêm read-only inventory script hoặc documented commands để liệt kê workspaces, routes, Prisma models/migrations, topics, env keys, scripts và test files. Output generated không chứa secret.
- **AFFECTED AREA:** `scripts/`, `plan/audit/`, root package scripts nếu cần.
- **RISK:** regex đếm sai hoặc generated artifact gây noise.
- **DEPENDENCY:** none.
- **VERIFICATION:** chạy từ clean checkout; so sánh sample thủ công; output ổn định hai lần liên tiếp.

### CLN-002 — Establish current quality baseline

- **WHY:** không thể chứng minh cleanup không làm regress nếu trạng thái trước thay đổi không được ghi nhận.
- **WHAT:** chạy build, lint, unit tests, smoke tests và Prisma generation hiện có; ghi pass/fail, thời gian, workspace bị skip và lý do.
- **AFFECTED AREA:** toàn monorepo, `plan/audit/`.
- **RISK:** test phụ thuộc external service hoặc environment tạo false failure.
- **DEPENDENCY:** CLN-001.
- **VERIFICATION:** `pnpm build`; `pnpm lint`; `pnpm test`; `pnpm test:smoke`; `pnpm prisma:generate:all`; phân loại deterministic failure trước khi tiếp tục.

### CLN-003 — Protect user changes and define cleanup ownership

- **WHY:** worktree hiện dirty và có deleted/modified thesis artifacts không thuộc cleanup.
- **WHAT:** lưu danh sách file trước task; đánh dấu `owned`, `user-owned`, `generated`, `candidate`; mọi PR chỉ chứa owned files.
- **AFFECTED AREA:** working agreement/checklist của plan.
- **RISK:** vô tình revert hoặc bundle thay đổi của user.
- **DEPENDENCY:** none.
- **VERIFICATION:** trước/sau mỗi slice so sánh `git status --short` và `git diff --name-only` với allowlist.

## Phase 1 — Documentation and contract truth

### CLN-010 — Consolidate repository entry-point documentation

- **WHY:** README/plan/audit hiện có nhiều snapshot và implementation plan cũ, dễ bị hiểu là kiến trúc hiện hành.
- **WHAT:** xác định một root index trỏ tới current architecture, runbook, two active plans và thesis direction; gắn nhãn historical/superseded cho tài liệu cũ thay vì xóa ngay.
- **AFFECTED AREA:** root `README.md`, `plan/README.md`, `docs/`, `ideas/README.md`.
- **RISK:** mất context nghiên cứu hoặc link ngoài bị vỡ.
- **DEPENDENCY:** CLN-001.
- **VERIFICATION:** link check; `rg` toàn repo cho path cũ; reviewer xác nhận current vs target được phân biệt.

### CLN-011 — Reconcile architecture documentation with code

- **WHY:** architecture claims như CQRS/Event Sourcing hoặc worker topology có thể vượt quá implementation thật.
- **WHAT:** cập nhật system context/container map từ source; ghi rõ 8 service hiện tại và target ở Plan 02; không mô tả đề xuất như đã triển khai.
- **AFFECTED AREA:** `docs/`, `plan/audit/`, README architecture sections.
- **RISK:** tài liệu tiếp tục drift sau refactor.
- **DEPENDENCY:** CLN-001, CLN-010.
- **VERIFICATION:** trace mỗi component/edge tới source/config cụ thể; architecture review sign-off.

### CLN-012 — Normalize `ApiResponse<T>` contracts

- **WHY:** một số internal Learning responses thiếu `code/message/data/trace_id`, trái repository contract.
- **WHAT:** inventory mọi controller response; thêm contract tests trước; chuẩn hóa helper/type và sửa route lệch mà không đổi status/body semantics ngoài fields bắt buộc.
- **AFFECTED AREA:** controllers, `@lms/types`/`@lms/nestjs-common`, web/internal callers.
- **RISK:** client phụ thuộc response lệch hiện tại hoặc duplicated serialization.
- **DEPENDENCY:** CLN-002.
- **VERIFICATION:** contract tests cho success/error; web build; route smoke tests qua Kong; snapshot numeric `code` behavior.

### CLN-013 — Inventory and classify internal API routes

- **WHY:** Course có 14 internal routes; một số route trùng public behavior hoặc không thấy caller tĩnh.
- **WHAT:** lập producer/caller/auth/purpose table cho `/internal/*`; phân loại `keep`, `deprecate`, `unknown`; route chưa chứng minh unused không được xóa.
- **AFFECTED AREA:** Course/Learning/Payment internal controllers, Kong, scripts, tests.
- **RISK:** external/manual jobs không xuất hiện trong repo.
- **DEPENDENCY:** CLN-001.
- **VERIFICATION:** repo-wide URL search, deployment/env search, access-log query nếu có; owner approval trước deprecation.

## Phase 2 — Dead code, stale configuration and dependency hygiene

### CLN-020 — Remove unused AI cache bootstrap after characterization

- **WHY:** `ai-service` khởi tạo Redis nhưng `cacheGet/cacheSet/cacheInvalidate*` không có caller ngoài chính module; startup dependency tạo failure mode không có giá trị.
- **WHAT:** thêm startup/health characterization test, bỏ Redis bootstrap và unused cache module/export/config nếu search + runtime evidence xác nhận.
- **AFFECTED AREA:** `services/ai-service/src/main.ts`, `src/lib/cache.ts`, env schema/example, package dependencies.
- **RISK:** hidden operational use hoặc future branch expectation.
- **DEPENDENCY:** CLN-002; không phụ thuộc Plan 02 merge.
- **VERIFICATION:** AI start/health without Redis; import search; build; no connection attempt in logs.

### CLN-021 — Remove stale AI provider/context configuration

- **WHY:** provider keys, model/app name và context URLs được khai báo nhưng source hiện không gọi provider hay external context API.
- **WHAT:** map từng env key tới read site; xóa keys/dependencies chỉ khi zero runtime reference; giữ future design trong thesis docs, không trong production env.
- **AFFECTED AREA:** AI env schema/example, root env examples, deployment config, dependency manifest.
- **RISK:** secret/deploy configuration tồn tại ngoài repo; không được đọc hoặc in real secret.
- **DEPENDENCY:** CLN-020.
- **VERIFICATION:** config-reference script; AI startup with minimal documented env; deployment manifest parse.

### CLN-022 — Audit stale service env keys

- **WHY:** Community khai báo Kafka dù không có Kafka source; Media còn cache key sau cache removal; stale config gây hiểu sai dependencies.
- **WHAT:** tạo env-key-to-source map cho từng service; remove key khỏi schema/examples/compose only after code and runtime ownership check.
- **AFFECTED AREA:** `.env.example`, service `.env.example`, env validators, compose/Kong docs.
- **RISK:** key được script/deployment bên ngoài dùng.
- **DEPENDENCY:** CLN-001.
- **VERIFICATION:** boot each affected service with documented minimal env; `docker compose config`; source/reference search.

### CLN-023 — Dependency and export audit per workspace

- **WHY:** manifests có thể chứa package không import, còn shared exports có thể không có consumer; mỗi dependency tăng update/security/build burden.
- **WHAT:** chạy static import audit, kiểm tra dynamic import/Nest metadata/scripts, lập evidence table; remove theo workspace trong small slices.
- **AFFECTED AREA:** workspace `package.json`, lockfile, shared package barrels.
- **RISK:** false positive với CLI-only/type-only/dynamic dependencies.
- **DEPENDENCY:** CLN-002.
- **VERIFICATION:** clean install không thuộc task nếu chưa được phép; dùng current lockfile chạy affected builds/tests và root build/lint.

### CLN-024 — Audit duplicate helpers and local abstractions

- **WHY:** HTTP fetch/error mapping, trace handling, Prisma error responses và outbox worker logic có dấu hiệu lặp; nhưng premature shared framework cũng tạo coupling.
- **WHAT:** measure duplication; chỉ hợp nhất stable, domain-neutral primitives có >=3 consumers; giữ domain policy tại service. Tạo ADR nếu chọn shared abstraction.
- **AFFECTED AREA:** service `lib/`, common packages, controllers/workers.
- **RISK:** shared package trở thành “god utilities” hoặc đổi behavior hàng loạt.
- **DEPENDENCY:** CLN-012, CLN-023.
- **VERIFICATION:** characterization tests trước extraction; consumer builds/tests; no circular workspace dependency.

### CLN-025 — Consolidate Prisma client lifecycle per process

- **WHY:** Course/Learning/Payment vừa có injected `PrismaService` vừa có singleton `lib/prisma`, làm connection lifecycle và test substitution khó kiểm soát.
- **WHAT:** inventory process entry points; HTTP process dùng một injected client; standalone worker nhận client qua explicit factory/lifecycle. Không tạo cross-service DB access.
- **AFFECTED AREA:** three services' Prisma modules, libs, workers, shutdown hooks.
- **RISK:** connection leaks, worker boot regression, transaction type mismatch.
- **DEPENDENCY:** CLN-002.
- **VERIFICATION:** connection-count observation in integration env; start/stop each process; tests for graceful shutdown and transaction paths.

### CLN-026 — Classify demo/fault-injection code

- **WHY:** Course fault-injection middleware và Notification demo email failures hữu ích cho tests/thesis nhưng không nên là ungoverned production behavior.
- **WHAT:** move deterministic injectors to test/benchmark harness or guard bằng explicit non-production profile; document ownership và remove obsolete flags.
- **AFFECTED AREA:** Course middleware/env, Notification env/consumer, test fixtures.
- **RISK:** mất khả năng demo/reproduce incident hoặc vô tình bật ở production.
- **DEPENDENCY:** benchmark requirements từ thesis direction.
- **VERIFICATION:** production config rejects/enforces off; test profile can still reproduce named fault deterministically.

## Phase 3 — Obsolete schema/model candidates

### CLN-030 — Prove ownership of `course-service.FailedEvent`

- **WHY:** Course có admin reader/retry/update và schema `FailedEvent` nhưng không thấy writer; Learning đang persist global Kafka DLQ.
- **WHAT:** kiểm tra producers, access logs, row counts/ages và UI callers; quyết định một DLQ owner. Nếu Course table empty/obsolete, deprecate endpoints trước khi drop.
- **AFFECTED AREA:** Course DLQ controller/schema/migrations, Learning DLQ, admin UI/Kong.
- **RISK:** xóa operational incident history hoặc breaking admin integration.
- **DEPENDENCY:** CLN-013; cần quyền truy vấn sanitized metadata ở environment thích hợp.
- **VERIFICATION:** zero-writer proof; data export/retention decision; endpoint compatibility test; rollback SQL reviewed.

### CLN-031 — Execute safe obsolete-schema migration

- **WHY:** schema dead vẫn tăng cognitive/migration burden, nhưng destructive drop cần staged evidence.
- **WHAT:** remove obsolete schema from the configured Neon development database after checking live callers and required data. Edit, squash, or recreate development migration history when needed to establish its baseline; use forward migrations for production/shared targets.
- **AFFECTED AREA:** candidate models/enums/indexes only, generated client, dependent controllers.
- **RISK:** irreversible data loss.
- **DEPENDENCY:** CLN-030; use the existing development database. Production/shared changes remain out of scope.
- **VERIFICATION:** pre/post counts, `prisma generate`, migration deploy on Neon development, and focused service/admin smoke tests. Use a separate copy only if the existing database cannot provide the required clean state.

### CLN-032 — Audit migration history and schema drift without mutation

- **WHY:** eight service-owned databases and 32 migrations require confidence before consolidation work.
- **WHAT:** inventory migration checksums/order, schema ownership, deprecated columns and seed assumptions; produce migration-risk register. Do not run deploy in this task.
- **AFFECTED AREA:** all `prisma/schema.prisma`, migrations, seed scripts.
- **RISK:** connecting to wrong database or exposing connection data.
- **DEPENDENCY:** CLN-001.
- **VERIFICATION:** local/static Prisma validation/generation; only sanitized status metadata; no secret output.

## Phase 4 — Testing and CI quality gates

### CLN-040 — Add core characterization tests before cleanup proceeds

- **WHY:** Course/AI lack tests and Learning core invariants are not protected.
- **WHAT:** add focused tests for current behavior: free-enrollment eligibility/idempotency, paid-event idempotency, lesson completion calculation, certificate gate, AI quiz submit/check and Course cache/event side effects.
- **AFFECTED AREA:** Course, Learning, AI test suites and test fixtures.
- **RISK:** tests accidentally codify known bugs as desired behavior.
- **DEPENDENCY:** CLN-002; tag known-gap tests explicitly.
- **VERIFICATION:** tests fail under deliberately reverted/mutated behavior and pass current baseline; no network dependency in unit tests.

### CLN-041 — Ensure every production workspace participates in tests

- **WHY:** Turbo silently cannot enforce test quality where a workspace has no test script.
- **WHAT:** add test scripts/configs to AI and Course; set minimum suite ownership for every service. Empty `--passWithNoTests` is not acceptable as a gate.
- **AFFECTED AREA:** package scripts, Vitest configs, Turbo pipeline.
- **RISK:** slow/flaky root test.
- **DEPENDENCY:** CLN-040.
- **VERIFICATION:** `pnpm test` output lists every production service; deliberately failing test fails root command.

### CLN-042 — Add repository CI

- **WHY:** repository has no tracked CI; local claims are not durable quality gates.
- **WHAT:** create minimal pipeline for frozen install, Prisma generate, lint, build, unit tests and smoke/contract tests that do not require production secrets; cache only safe artifacts.
- **AFFECTED AREA:** CI workflow, root scripts, test env examples.
- **RISK:** CI differs from production or leaks secret values in logs.
- **DEPENDENCY:** CLN-041, CLN-022, explicit choice of CI provider.
- **VERIFICATION:** PR dry run; failed lint/test blocks; no `.env` upload/log; matrix matches supported Node/pnpm versions.

### CLN-043 — Add contract and architecture fitness checks

- **WHY:** key rules—service DB isolation, internal-secret routes, response envelope, event schemas—should not rely on reviewer memory.
- **WHAT:** implement lightweight static/contract checks for forbidden cross-service Prisma imports/URLs, `/internal/*` guard, `ApiResponse`, Kafka envelope and undocumented route drift.
- **AFFECTED AREA:** test/tooling package, CI.
- **RISK:** brittle regex or false confidence.
- **DEPENDENCY:** CLN-012, CLN-013, CLN-042.
- **VERIFICATION:** mutation examples intentionally violate each rule and must fail the check; document limitations.

## Phase 5 — Runtime and deployment cleanup

### CLN-050 — Reconcile scripts with deployed process topology

- **WHY:** Course exposes HTTP, enrollment consumer, read-model consumer and transcript worker modes plus embedded-worker flags; script aliases include duplicate backfill behavior.
- **WHAT:** map each script to production/local owner; mark deprecated aliases; remove only commands with no caller. Architecture removal of read-model worker belongs to Plan 02.
- **AFFECTED AREA:** root/service package scripts, compose files, runbooks.
- **RISK:** deployment automation outside repo calls an alias.
- **DEPENDENCY:** CLN-011.
- **VERIFICATION:** deployment reference search, operator confirmation, process startup smoke test.

### CLN-051 — Validate Kong and compose configuration generation

- **WHY:** routing/service cleanup can leave stale upstreams, health exemptions or environment substitutions.
- **WHAT:** create repeatable validation for rendered Kong configs and Docker Compose; compare registered routes/upstreams with service inventory.
- **AFFECTED AREA:** `kong*.yml`, render scripts, compose files.
- **RISK:** generated/local/prod configs diverge.
- **DEPENDENCY:** CLN-001, CLN-022.
- **VERIFICATION:** config parser/`docker compose config`; smoke public/protected/internal route policies without real secrets.

### CLN-052 — Remove ignored/generated workspace residue safely

- **WHY:** local build/cache/node_modules residue can obscure searches and inflate handoff; tracked deletion must never be inferred from ignored files.
- **WHAT:** document generated paths and cleanup command with resolved workspace-only targets; do not execute broad recursive deletion automatically.
- **AFFECTED AREA:** `.gitignore`, developer runbook.
- **RISK:** destructive deletion of user files.
- **DEPENDENCY:** CLN-003.
- **VERIFICATION:** dry-run list, resolved paths under repository, `git status` unchanged after generated cleanup.

## Phase 6 — Cleanup exit gate

### CLN-060 — Final cleanup review and evidence pack

- **WHY:** architecture work cần biết cleanup thật sự hoàn tất, không chỉ “code looks cleaner”.
- **WHAT:** review security, correctness, performance, maintainability và operations; publish remaining-debt register với owner/decision/date; update inventory.
- **AFFECTED AREA:** plan/audit docs only plus fixes discovered by review.
- **RISK:** scope creep vào Plan 02.
- **DEPENDENCY:** all accepted CLN tasks.
- **VERIFICATION:** fresh `pnpm build`, `pnpm lint`, `pnpm test`, `pnpm test:smoke`, `pnpm prisma:generate:all`, config validation và `git diff --check`.

## 4. Cleanup definition of done

- Current architecture/docs/contracts match source and have one clear entry point.
- Every removed item has zero-reference/runtime/data evidence and an explicit rollback path where relevant.
- Every production workspace participates in CI build/lint/test gates.
- No known internal route or response-envelope drift remains undocumented.
- Prisma/client/config ownership is explicit; obsolete schema candidates are either safely removed or recorded with blockers.
- No service consolidation, thesis feature, agent or MCP implementation has leaked into cleanup.
- Plan 02 can start from a reproducible green baseline or a fully documented exception list.
