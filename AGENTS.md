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

## Skill Selection Policy

Before starting a task, check whether a matching skill exists under `.agents/skills`.

Repository-local skills can be invoked explicitly with either:

- `$skill-name`
- `[$skill-name](.agents/skills/<skill-name>/SKILL.md)`
- `[$skill-name](absolute/path/to/.agents/skills/<skill-name>/SKILL.md)`

When a task explicitly invokes a repository-local skill, read that `SKILL.md` before planning or modifying files, then state which skill is being applied. If the requested skill path does not exist, inspect `.agents/skills` for the closest matching skill and report the mismatch.

Use the most specific skill when the task clearly matches one of these areas:

- Frontend or Next.js work -> `frontend-nextjs-workflow`
- Backend service work -> `backend-service-workflow`
- Prisma or database work -> `database-prisma-workflow`
- Kong, internal API, Kafka, outbox, DLQ, cache, or cross-service flow -> `service-integration-workflow`
- Security audit, authorization, IDOR, payment trust boundary, or secret handling -> `security-hardening-audit`
- Tests, validation, CI quality gate, smoke test, or load test -> `testing-quality-gate`
- Documentation, report, README, runbook, ADR, RCA, or explanation output -> `documentation-output-workflow`
- Express/Fastify to NestJS migration -> `express-to-nestjs-migration`
- Mixed or unclear task -> `general-task-workflow`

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
