# CLAUDE.md

> Claude Code reads this file at every session start for project context, rules, and conventions.

## Project

**LMS Microservices Platform** — `lms-platform` (pnpm monorepo, Node v20)

```
apps/
  web-client/          # Next.js App Router frontend
services/
  auth-service/
  course-service/
  learning-service/    # Includes Assessment module (absorbed ai-service)
  media-service/
  notification-service/
  payment-service/
packages/
  types/               # @lms/types — shared TypeScript types
  logger/              # @lms/logger
  kafka-client/        # @lms/kafka-client
  nestjs-common/       # @lms/nestjs-common
  db-prisma/           # @lms/db-prisma
  cache/               # @lms/cache
  env-validator/       # @lms/env-validator
```

## Before Modifying Files

- Inspect the current source code first; treat it as the source of truth.
- If `.claude` guidance conflicts with source code, follow source code and report the mismatch.
- Make a short plan before changing files.
- Keep changes minimal and scoped.
- Preserve API contracts unless explicitly asked to change them.
- Never read, print, modify, or commit real secrets. Use `.env.example`, config schemas, and documentation instead.

## Plan and Documentation Language

- Write plans, technical explanations, audits, and learning-oriented documentation primarily in clear, natural Vietnamese.
- Preserve the requested plan type, scope, and abstraction level; do not add explanatory sections that make a roadmap, reference map, or concise plan become an implementation guide.
- Keep standard technical terms in English when translating would reduce precision or make code/searching harder.
- Never translate code identifiers, API routes, CLI commands, configuration keys, schema/model names, or established protocol names solely for style.

## Phase Boundaries

- Treat `PLANNING/RESEARCH` and `IMPLEMENTATION/VERIFICATION` as separate phases. A plan, research request, roadmap, or option assessment does not authorize code changes or execution.
- During planning, inspect source and repository configuration first, understand the problem and constraints, research current authoritative techniques when freshness matters, compare trade-offs, recommend one direction, and define assumptions, acceptance criteria, dependencies, risks, and later verification.
- Do not run tests, builds, lint, smoke, E2E, browser automation, servers, Docker, Kafka, databases, migrations, seeds, or other runtime evidence by default in planning. Use only a lightweight read-only check when it is necessary to resolve a decision-critical assumption.
- Describe deep verification in the plan for the implementation/verification phase; execute it only when the user asks to implement, run, fix, or verify, or explicitly approves proceeding.

## Validation

During implementation/verification, run these after relevant code changes:

```bash
pnpm build          # Full monorepo build (via Turborepo)
pnpm lint           # Lint all packages
pnpm test           # Unit + integration tests
pnpm prisma generate  # If Prisma schema changed
```

If validation cannot be run, explain why and provide manual steps.

## Unified Test and Runtime Workflow

- Keep application code in `src/` and tests in a separate `test/` tree mirroring the domain. Do not scatter test/spec files beside production or generated code unless that package already has a deliberate exception.
- Exercise features through the repository's normal package scripts, current servers, Kong routes, service boundaries, Prisma migrations, seeds, Kafka, PostgreSQL and Docker Compose infrastructure.
- Do not create phase-specific test projects, environments, Docker stacks, servers, databases, migrations, toolchains, `node_modules`, or command runners. Test doubles stay under `test/` and only replace unavailable external boundaries.
- For runtime proof, start the existing service as a developer would. Run the normal migration flow only against a verified development/disposable database; never rewrite migration history or delete `_prisma_migrations` records as a workaround.
- Run the smallest relevant check first and broaden only when risk warrants it. Avoid repeated full-workspace commands or parallel processes that add no evidence.
- For browser inspection and UI runtime verification, prioritize Playwright MCP configured for the project (`.codex/config.toml`). Do not create ad-hoc temporary browser runner scripts (e.g. `tmp-*.mjs` or custom `node` scripts with direct `chromium.launch()`). Keep `@playwright/test` strictly for standard, deterministic E2E/regression test suites (e.g., `tests/e2e/`).
- A passing simulation or source-text assertion is not proof that production code, a migration chain, or a cross-service flow works.
- Do not change machine-level environment or commit generated/dependency artifacts to bypass local workflow problems. Report the exact missing API key or secret instead of inventing one.

## Global Working Rule: Resource-Constrained Execution

This is the default operating rule for every task and phase:

- Load and follow `.claude/skills/resource-constrained-execution/SKILL.md` before any domain workflow.

- Work sequentially, one focused task/process at a time.
- Start only the service, container, test runner, or tool required by the current step.
- Run the narrowest relevant test first, then broaden verification after it passes.
- Run tests, builds, lint, smoke checks, and migrations sequentially unless parallelism is required for correctness.
- Stop and clean up processes, containers, and temporary resources immediately after they are no longer needed.
- Do not run parallel heavy workloads or multiple agents when sequential execution provides sufficient evidence.
- Monitor RAM/CPU and prioritize stability and resource efficiency to avoid OOM.
- A started process is not evidence of success; require a relevant passing check for each step.
- Do not move past a blocked phase without resolving or explicitly reporting its blocker.

## Local Development & Testing Permissions

### Development & Testing Rule

NexEdu hiện đang trong giai đoạn development, chưa phải production/pilot và chưa có user/learner/reviewer thật. Trong mọi phase, audit, acceptance và freeze kỹ thuật, hãy tự kiểm chứng bằng automated tests, runtime/E2E, seeded canonical data, disposable test accounts và development database.

Khi cần dữ liệu để test, agent được phép seed/create/update/reset/delete development/test data phù hợp sau khi đã xác minh đúng target development/disposable/test; không chờ hoặc yêu cầu người dùng thật. Không được dùng việc thiếu participant, reviewer hoặc human study làm blocker cho việc hoàn tất development hoặc technical baseline.

Human study, recruitment, independent human evaluation và thesis experiment là giai đoạn riêng, chỉ thực hiện khi người dùng chủ động yêu cầu sau khi hệ thống development đã hoàn tất. Nếu một tiêu chí vốn bắt buộc cần con người, ghi rõ `HUMAN VALIDATION PENDING` và tiếp tục hoàn thành toàn bộ phần kỹ thuật có thể test được.

Chỉ hỏi trước khi thao tác có nguy cơ ảnh hưởng production/shared data hoặc thay đổi phá hủy lớn, khó đảo ngược.

### 1. Autonomous Actions (Chủ động thực hiện, không cần hỏi lại)
- Start / stop / restart server và các microservices hiện có trong repo.
- Run tests (unit, integration, E2E, smoke test), build (`pnpm build`), lint (`pnpm lint`), typecheck và các script có sẵn.
- Run migration status / migration deploy / seed / reset test fixture trên **disposable/test database**.
- Edit `.env` / `.env.local` / `.env.test` phục vụ testing & reproduction local.
- Execute API requests, browser test, DevTools check, integration tests để verify chức năng.
- Tạo / sửa / dọn dẹp test data hoặc disposable test resources.
- Restart process, kill hung ports, clear cache để debug / reproduce lỗi.

### 2. High-Impact / Destructive Actions (Bắt buộc hỏi xác nhận trước)
- Xóa service, package, hoặc module.
- Xóa database / shared database hoặc thao tác destructive database ngoài disposable test scope.
- Xóa migration history (`prisma/migrations`).
- Xóa hoặc thay đổi lượng lớn code/data ngoài phạm vi task hiện tại.
- Thay đổi system environment/toolchain ở cấp máy.
- Cài đặt infrastructure mới hoặc tạo stack/container/resource lớn ngoài repo.
- Thao tác trên production hoặc shared resource bên ngoài.
- Thay đổi kiến trúc cốt lõi hoặc thêm dependency lớn ngoài scope task.
- Khi thiếu API key / secret / credential: Báo chính xác loại secret cần cung cấp, **không tự tạo hoặc đoán credential**.

---

## Git Rules

- **Do not commit automatically.**
- Do not install packages unless explicitly asked.
- Do not run database migrations on production/shared databases unless explicitly asked.

---

## Architecture Rules

- Client calls backend through **Kong Gateway**.
- Kong verifies JWT and injects `x-user-id` and `x-user-role` into every request.
- Services trust Gateway-injected headers for normal protected routes.
- Internal APIs under `/internal/*` must require `x-internal-secret`.
- Services must **not** access another service's database directly.
- Prisma schema and migrations are owned by each service.
- Kafka consumers must be **idempotent**.
- Payment-critical events must use **transactional outbox**, retry, and DLQ.

### ApiResponse\<T\> — mandatory for ALL API responses

```typescript
interface ApiResponse<T> {
  success: boolean;
  code: number;      // HTTP status code: 200, 400, 404, 500, …
  message: string;   // Human-readable
  data: T | null;
  trace_id: string;
}
```

---

## Skill Policy

Engineering skills are provided globally via the native `agent-skills` plugin (`addyosmani/agent-skills`) and project-specific skills live in `.claude/skills/`. Claude Code discovers and registers them automatically.

For **every task**, load `resource-constrained-execution` first and keep it active alongside any domain skill. It controls process count, command scope, resource usage, artifact location, cleanup, and approval boundaries.

### Slash Commands (quick access)

| Command | What it does |
|---------|--------------|
| `/spec` | Create a specification before coding (uses `spec-driven-development`) |
| `/plan` | Break task into ordered vertical slices → `tasks/plan.md` + `tasks/todo.md` |
| `/build` | Implement next task incrementally via TDD (`/build auto` for full plan) |
| `/test` | Run TDD cycle or reproduce a bug with a failing test before fixing |
| `/review` | Five-axis code review (Correctness, Readability, Architecture, Security, Perf) |
| `/constraints` | Establish project quality bar and ratchets in `CONSTRAINTS.md` |
| `/code-simplify` | Simplify code for clarity without changing behavior |
| `/ship` | Pre-launch production readiness checklist and verification |
| `/webperf` | Audit web performance, Core Web Vitals, and bundle sizes |

### Auto-Triggered Skills

Whenever a task matches a trigger below, automatically invoke the corresponding skill via the `Skill` tool before writing code, running commands, or proceeding:

| Context / Trigger | Skill |
|---|---|
| Every task, before any other skill | `resource-constrained-execution` |
| Frontend or Next.js work | `frontend-ui-engineering` |
| Backend NestJS service work | `incremental-implementation` |
| Prisma or database work | `incremental-implementation` |
| Kong, Kafka, outbox, DLQ, cross-service | `api-and-interface-design` |
| Security audit, authorization, IDOR, secrets | `security-and-hardening` |
| Tests, CI quality gate, smoke/load test | `test-driven-development` |
| Quality bar, standards, thresholds, ratchets | `constraint-driven-development` |
| Refactoring, simplifying complex code | `code-simplification` |
| Documentation, README, ADR, runbook | `documentation-and-adrs` |
| Designing a new API or module boundary | `api-and-interface-design` |
| New feature or unclear requirements | `spec-driven-development` |
| Any multi-file implementation | `incremental-implementation` |
| Planning / breaking down tasks | `planning-and-task-breakdown` |
| Tests fail, build breaks, unexpected errors | `debugging-and-error-recovery` |
| Code review before merging | `code-review-and-quality` |
| Performance / Core Web Vitals issues | `performance-optimization` |
| Git workflow, branching, releases | `git-workflow-and-versioning` |
| Deploying to production, launch checklist | `shipping-and-launch` |

### Specialized Subagents (via Agent tool)

- `code-reviewer`: Reviews diffs across correctness, architecture, security, performance.
- `security-auditor`: Deep security analysis against OWASP Top 10, auth, injection, and secrets.
- `test-engineer`: Analyzes test coverage, designs test suites, implements unit/integration tests.
- `web-performance-auditor`: Profiles rendering, bundle size, Core Web Vitals, and network waterfall.

### Default Stack for Any Non-Trivial Implementation Task (> 1–2 files)

Apply in this order only after implementation is authorized. For planning-only work, stop after planning and read-only domain research; do not continue into implementation, TDD, runtime, browser, or code-review workflows.

1. **`resource-constrained-execution`** — bound processes, resource use, artifact location, and cleanup for the entire task
2. **`spec-driven-development`** — clarify requirements (if spec unclear)
3. **`planning-and-task-breakdown`** — break into verifiable slices; persist under `tasks/` only when a durable handoff is needed
4. **Domain skill** — most specific skill from the table above
5. **`incremental-implementation`** — build thin slices, test each
6. **`test-driven-development`** — failing test first, then implementation
7. **`code-review-and-quality`** — review before considering done

### All Available Skills

```
api-and-interface-design      browser-testing-with-devtools
ci-cd-and-automation          code-review-and-quality
code-simplification           constraint-driven-development
context-engineering           debugging-and-error-recovery
deprecation-and-migration     documentation-and-adrs
doubt-driven-development      frontend-ui-engineering
git-workflow-and-versioning   idea-refine
incremental-implementation    interview-me
observability-and-instrumentation
performance-optimization      planning-and-task-breakdown
resource-constrained-execution
security-and-hardening        shipping-and-launch
source-driven-development     spec-driven-development
test-driven-development       using-agent-skills
```

Reference checklists: `.claude/references/`

---

## Conventions

### TypeScript

- Strict mode enabled. No `any` unless explicitly justified with a comment.
- Prefer `zod` for runtime validation at service boundaries.
- Export types from `@lms/types` for cross-service contracts.

### NestJS Services

- One module per domain feature.
- Controllers only handle HTTP; logic lives in services.
- Use `@lms/nestjs-common` interceptors for consistent `ApiResponse<T>` wrapping.

### Next.js Frontend (`web-client`)

- App Router. Server Components by default — add `'use client'` only when needed.
- Use Next.js `Image` for all images.
- Every page needs a `loading.tsx` and `error.tsx`.

### Prisma

- Each service owns its own schema and migrations.
- Run `pnpm prisma generate` after schema changes.
- Never run `prisma migrate deploy` in dev without explicit instruction.

### ADRs

Store architectural decisions in `docs/decisions/ADR-NNN-title.md`.
Template: see `.claude/skills/documentation-and-adrs/SKILL.md`.

### Task Files

`/plan` uses an in-session plan by default. Save to `tasks/plan.md` and `tasks/todo.md` only for a requested persistent handoff or work that genuinely resumes across sessions; do not create phase-specific planning artifacts for a one-off task.
`/build` reads from `tasks/todo.md` and checks off items as they are implemented.
