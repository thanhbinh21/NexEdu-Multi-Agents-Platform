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
- Never read, print, modify, or commit real secrets.
- Use `.env.example`, config schemas, and documentation instead of real `.env`.

## Plan and Documentation Language

- Write plans, technical explanations, audits, and learning-oriented documentation primarily in clear, natural Vietnamese.
- Preserve the requested plan type, scope, and abstraction level; do not add explanatory sections that make a roadmap, reference map, or concise plan become an implementation guide.
- Keep standard technical terms in English when translating would reduce precision or make code/searching harder.
- Never translate code identifiers, API routes, CLI commands, configuration keys, schema/model names, or established protocol names solely for style.

## Skill Selection Policy

Before starting a task, check whether a matching skill exists under `.agents/skills`.

Repository-local skills can be invoked explicitly with either:

- `$skill-name`
- `[$skill-name](.agents/skills/<skill-name>/SKILL.md)`
- `[$skill-name](absolute/path/to/.agents/skills/<skill-name>/SKILL.md)`

When a task explicitly invokes a repository-local skill, read that `SKILL.md` before planning or modifying files, then state which skill is being applied. If the requested skill path does not exist, inspect `.agents/skills` for the closest matching skill and report the mismatch.

### Auto-Triggered Skills (read automatically based on context)

These skills activate **without explicit invocation** when the task matches:

| Context / Trigger | Skill to Auto-Apply |
|---|---|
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

### Default Skill Stack for Any Non-Trivial Task

For any task touching more than 1-2 files, **always apply in this order**:

1. **`spec-driven-development`** — Clarify requirements before coding (if spec unclear)
2. **`planning-and-task-breakdown`** — Break into verifiable tasks (save to `tasks/`)
3. **Domain skill** — Apply the most specific domain skill from the table above
4. **`incremental-implementation`** — Build in thin slices, test each slice
5. **`test-driven-development`** — Write failing tests first, then implement
6. **`code-review-and-quality`** — Review before considering done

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

When code is changed, run relevant validation if available:

- `pnpm build`
- `pnpm lint`
- `pnpm test`
- `pnpm prisma generate`

If validation cannot be run, explain why and provide manual validation steps.

## Git Rules

- Do not commit automatically.
- Do not install packages unless explicitly asked.
- Do not run database migrations unless explicitly asked.
