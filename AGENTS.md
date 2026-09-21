# AGENTS.md

## Repository Instructions

This repository is an LMS Microservices Platform.

Before modifying files:
- Inspect the current source code first.
- Treat source code as the source of truth.
- If `.agents` guidance conflicts with source code, follow source code and report the mismatch.
- Make a short plan before changing files.
- Keep changes minimal and scoped.
- Preserve API contracts unless explicitly asked to change them.
- Never print or commit real secrets. Do not invent, guess, or replace missing credentials.
- Prefer `.env.example`, config schemas, and documentation when inspecting configuration. Local `.env` / `.env.local` may be edited only when needed for development or testing, without exposing secret values.

## Local Development and Testing Authority

### Development & Testing Rule

NexEdu hiện đang trong giai đoạn development, chưa phải production/pilot và chưa có user/learner/reviewer thật. Trong mọi phase, audit, acceptance và freeze kỹ thuật, hãy tự kiểm chứng bằng automated tests, runtime/E2E, seeded canonical data, disposable test accounts và development database.

Khi cần dữ liệu để test, agent được phép seed/create/update/reset/delete development/test data phù hợp sau khi đã xác minh đúng target development/disposable/test; không chờ hoặc yêu cầu người dùng thật. Không được dùng việc thiếu participant, reviewer hoặc human study làm blocker cho việc hoàn tất development hoặc technical baseline.

Human study, recruitment, independent human evaluation và thesis experiment là giai đoạn riêng, chỉ thực hiện khi người dùng chủ động yêu cầu sau khi hệ thống development đã hoàn tất. Nếu một tiêu chí vốn bắt buộc cần con người, ghi rõ `HUMAN VALIDATION PENDING` và tiếp tục hoàn thành toàn bộ phần kỹ thuật có thể test được.

Chỉ hỏi trước khi thao tác có nguy cơ ảnh hưởng production/shared data hoặc thay đổi phá hủy lớn, khó đảo ngược.

### Authorized Local Scope

By default, the agent is authorized to perform ordinary, local, reversible development and testing operations needed to reproduce, debug, implement, and verify work in this repository. Do not ask for confirmation for each command when the operation stays within this scope.

Allowed local operations include:

- Start, stop, and restart existing repository servers, services, containers, and processes.
- Run existing tests, builds, lint, typecheck, validation, smoke, integration, E2E, browser, and API test commands.
- For browser inspection and UI runtime verification, prioritize Playwright MCP configured for the project (`.codex/config.toml`). Do not create ad-hoc temporary browser runner scripts (e.g. `tmp-*.mjs` or custom `node` scripts with direct `chromium.launch()`) when Playwright MCP is available. Keep `@playwright/test` strictly for standard, deterministic E2E/regression test suites (e.g., `tests/e2e/`).
- Run migration status or apply migrations, seed data, and reset test fixtures when the exact target is verified as local development, disposable, or test-only.
- Edit `.env` / `.env.local` for local testing while preserving existing credentials and never printing or committing secret values.
- Create, update, and delete test data or disposable local test resources used by the current task when the existing environment cannot provide the required isolation, clean-state, or reproducibility.
- Restart local processes, clear local caches, and perform other routine reversible actions required to reproduce or debug an issue.

Ask the user before any destructive, high-impact, shared, or difficult-to-reverse operation, including:

- Deleting a service or module.
- Deleting a database, using destructive operations against a shared or non-disposable database, or deleting migration history.
- Deleting or rewriting large amounts of source code or data outside the current task.
- Changing machine-level environment settings or toolchains.
- Installing new infrastructure or creating large stacks, containers, or resources outside the repository.
- Modifying production or shared resources.
- Making major architectural or dependency changes outside the requested scope.

Before any potentially destructive database or filesystem operation, resolve and verify the exact target. If the target cannot be confirmed as local and disposable, stop and ask. If an API key, secret, or credential is missing, report the exact item required; never fabricate or infer it.

## Plan and Documentation Language

- Write plans, technical explanations, audits, and learning-oriented documentation primarily in clear, natural Vietnamese.
- Preserve the requested plan type, scope, and abstraction level; do not add explanatory sections that make a roadmap, reference map, or concise plan become an implementation guide.
- Keep standard technical terms in English when translating would reduce precision or make code/searching harder.
- Never translate code identifiers, API routes, CLI commands, configuration keys, schema/model names, or established protocol names solely for style.

## Phase Boundaries

- Treat `PLANNING/RESEARCH` and `IMPLEMENTATION/VERIFICATION` as separate phases. A request to plan, research, assess options, or write a roadmap does not authorize code changes or implementation.
- In planning, inspect source code and repository configuration first, identify the real problem and constraints, research current techniques or official documentation when freshness matters, compare viable options and trade-offs, then recommend one direction with assumptions, acceptance criteria, dependencies, risks, and a verification strategy for the later implementation phase.
- Planning may use lightweight read-only checks only when needed to validate a decision-critical assumption. Do not run tests, builds, lint, smoke, E2E, browser automation, servers, Docker, Kafka, databases, migrations, seeds, or other runtime evidence by default during planning.
- In a plan, describe the checks that implementation/verification should run; do not execute them merely because they appear in acceptance criteria or checkpoints.
- Enter implementation or deep verification only when the user explicitly requests a change, fix, build, execution, or verification, or clearly approves proceeding from the plan.

## Skill Selection Policy

Before starting a task, check whether a matching skill exists under `.agents/skills`.

For **every task**, load `resource-constrained-execution` first, then `using-agent-skills`. Keep the resource skill active alongside the selected domain workflow. The base skill controls process count, command scope, resource usage, artifact location, cleanup, and when user approval is required; the meta-skill selects the smallest applicable skill stack.

Repository-local skills can be invoked explicitly with either:

- `$skill-name`
- `[$skill-name](.agents/skills/<skill-name>/SKILL.md)`
- `[$skill-name](absolute/path/to/.agents/skills/<skill-name>/SKILL.md)`

When a task explicitly invokes a repository-local skill, read that `SKILL.md` before planning or modifying files, then state which skill is being applied. If the requested skill path does not exist, inspect `.agents/skills` for the closest matching skill and report the mismatch.

### Auto-Triggered Skills (read automatically based on context)

These skills activate **without explicit invocation** when the task matches:

| Context / Trigger | Skill to Auto-Apply |
|---|---|
| Every task, before any other skill | `resource-constrained-execution` |
| Every task, after the resource guard | `using-agent-skills` |
| Frontend or Next.js work | `frontend-ui-engineering` → `frontend-nextjs-workflow` |
| Backend service work | `backend-service-workflow` |
| Prisma or database work | `database-prisma-workflow` |
| Kong, internal API, Kafka, outbox, DLQ, cache, cross-service | `service-integration-workflow` |
| Security audit, authorization, IDOR, payment, secret handling | `security-and-hardening` → `security-hardening-audit` |
| Tests, validation, CI quality gate, smoke test, load test | `test-driven-development` → `testing-quality-gate` |
| Documentation, README, ADR, runbook, RCA, report | `documentation-and-adrs` → `documentation-output-workflow` |
| Designing an API, module boundary, or public interface | `api-and-interface-design` |
| New feature or project (requirements unclear or new) | `spec-driven-development` |
| Any multi-file implementation task | `incremental-implementation` |
| Planning phase, breaking down tasks | `planning-and-task-breakdown` |
| Tests fail, build breaks, unexpected errors | `debugging-and-error-recovery` |
| Code review before merging | `code-review-and-quality` |
| Performance complaints or Core Web Vitals issues | `performance-optimization` |
| Git workflow, committing, branching, releases | `git-workflow-and-versioning` |
| Deploying to production, launch checklist | `shipping-and-launch` |
| Express/Fastify to NestJS migration | `express-to-nestjs-migration` |
| Mixed or unclear task | `general-task-workflow` |

### Default Skill Stack for Any Non-Trivial Implementation Task

For an authorized implementation expected to touch more than 1-2 files, apply in this order. For a planning-only request, stop after the planning/domain research skills and do not load implementation, TDD, or code-review workflows as an excuse to change or execute code.

1. **`resource-constrained-execution`** — Bound processes, resource use, artifact location, and cleanup for the entire task
2. **`using-agent-skills`** — Select the smallest applicable repository-local skill stack
3. **`spec-driven-development`** — Clarify requirements before coding (if spec unclear)
4. **`planning-and-task-breakdown`** — Break into verifiable tasks; persist under `tasks/` only when a durable handoff is needed
5. **Domain skill** — Apply the most specific domain skill from the table above
6. **`incremental-implementation`** — Build in thin slices, test each slice
7. **`test-driven-development`** — Write failing tests first, then implement
8. **`code-review-and-quality`** — Review before considering done

If multiple skills match, prefer the most specific skill and state which skill is being applied.

## Architecture Rules

- Client calls backend through Kong Gateway.
- Kong verifies JWT and injects `x-user-id` and `x-user-role`.
- Services trust Gateway-injected headers for normal protected routes.
- Internal APIs under `/internal/*` must require `x-internal-secret`.
- Services must not access another service database directly.
- Prisma schema and migrations are owned by each service.
- Kafka consumers must be idempotent.
- Payment-critical events must use transactional outbox, retry, and DLQ when applicable.
- API responses must preserve `ApiResponse<T>` shape:
  - `success`
  - `code`
  - `message`
  - `data`
  - `trace_id`

## Validation

During implementation/verification, when code is changed, run relevant validation if available:

- `pnpm build`
- `pnpm lint`
- `pnpm test`
- `pnpm prisma generate`

If validation cannot be run, explain why and provide manual validation steps.

## Test and Runtime Conventions

- Keep production code under `src/` and tests in a separate `test/` tree that may mirror the domain, for example `test/assessment`, `test/learning`, or `test/observability`. Do not place `*.test.*` or `*.spec.*` beside controllers, services, models, domain code, or generated code unless the target package already has an intentional, established exception.
- Test behavior through the same package scripts, servers, migrations, infrastructure, routes, and service boundaries used by normal development. A test harness must exercise the real production path; it must not replace that path with a phase-specific simulation.
- Prefer the repository's existing development/test environment: reuse the workspace, root toolchain, `node_modules`, package scripts, running services, Docker Compose services, Kafka, PostgreSQL targets, Kong, seeds, migrations, and normal service boundaries before creating anything new.
- Create a disposable environment or resource only when the test explicitly requires isolation, clean-state, or reproducibility and the existing environment cannot provide sufficient evidence. Before doing so, state why the existing environment is insufficient and keep the disposable scope and cleanup explicit.
- Do not create phase-specific test directories, Docker stacks, servers, databases, migrations, package installations, command runners, or toolchains for ordinary tests when the repository already provides the capability.
- Start the existing server when runtime evidence is required. Apply the existing migration flow only to a verified local development or disposable database. Never edit migration history or delete `_prisma_migrations` records to make a check pass.
- For UI/browser validation, inspection, and user journey checks, the agent must prioritize Playwright MCP rather than writing ad-hoc disposable scripts (`tmp-*.mjs`) that launch headless browsers via Node.js. Persistent E2E suites remain under `tests/e2e/` powered by `@playwright/test`.
- Run the narrowest relevant test or build first. Expand to service-level or workspace-level gates only when change risk or failure evidence justifies it. Avoid repeated generate/build/test commands and parallel processes that do not add new evidence.
- Prefer real integration or runtime evidence over tests that only inspect source text, migration SQL strings, mocks, or a harness's own behavior. Test doubles belong in `test/` and should be limited to external boundaries that cannot be exercised locally.
- Do not modify machine-level environment, install a separate runtime, or commit generated/dependency artifacts to work around a repository workflow that already runs.
- Missing API keys, secrets, or credentials are blockers to the affected external integration test; report the exact missing item without fabricating it.

## Global Working Rule: Resource-Constrained Execution

This rule applies to every task and phase in this repository:

- Load and follow `.agents/skills/resource-constrained-execution/SKILL.md` before any domain workflow.
- Load `.agents/skills/using-agent-skills/SKILL.md` immediately afterward to select the domain workflow.

- Work sequentially, one focused task/process at a time.
- Start only the service, container, test runner, or tool required by the current step.
- Run the narrowest relevant test first; broaden verification only after it passes.
- Run tests, builds, lint, smoke checks, and migrations sequentially unless parallelism is required for correctness.
- Stop and clean up processes, containers, and temporary resources as soon as they are no longer needed.
- Do not run parallel heavy workloads or multiple agents when a sequential path provides the required evidence.
- Monitor RAM/CPU and prefer stability and resource efficiency over throughput.
- A started service/process is not evidence of success; every step requires a relevant passing check.
- When a phase is blocked, resolve the blocker or report it explicitly before moving to another phase.

## Git Rules

- Do not commit automatically.
- Do not install packages unless explicitly asked.
- Do not run migrations against shared, production, or non-disposable databases unless explicitly asked. Local disposable/test database migrations are allowed under the rules above.
