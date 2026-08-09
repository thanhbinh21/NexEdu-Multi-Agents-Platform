---
name: backend-service-workflow
description: Use this for backend service work including Express, Fastify, NestJS, API routes, controllers, guards, validation, ApiResponse<T>, service cleanup, and backend bug fixes or features.
---
# Skill: Backend Service Workflow

## 1. Purpose

Use this skill for backend service features, bug fixes, refactors, cleanup, and API behavior changes across Express, Fastify, or NestJS services.

## 2. When to Use

Use this skill for controllers, routes, services, use cases, validation, middleware, guards, response helpers, internal APIs, service-level tests, and cleanup inside a backend service.

## 3. Required Inputs

- Target service and path.
- Endpoint, consumer, internal API, or business flow.
- Expected behavior and acceptance criteria.
- Auth, admin, ownership, or internal-call requirements.
- Validation and build commands allowed for the service.

## 4. Enterprise Rules

- Repository source code is the source of truth. Before modifying anything, inspect the target files, package.json, framework setup, route registration, Prisma schema, env examples, and relevant tests. If any `.agents` guidance conflicts with source code, follow the source code and report the mismatch.
- Inspect existing route registration, controller patterns, service layer, validation approach, Prisma usage, response helpers, env schema, and tests before editing.
- Produce a short plan before modifying files.
- Keep changes minimal and scoped.
- Preserve `ApiResponse<T>` and `trace_id`.
- Preserve API paths, response shape, status semantics, and event behavior unless the user explicitly asks to change them.
- Keep controllers and route handlers thin. Put business logic in service or use-case layers.
- Validate input through the current stack convention: Zod, DTOs, class-validator, or existing middleware.
- Respect Gateway auth boundary: normal protected routes trust Gateway-injected `x-user-id` and `x-user-role`.
- Internal APIs under `/internal/*` must require `x-internal-secret` or the current equivalent secret guard.
- Do not trust client-provided `userId`, `role`, `price`, or `paymentStatus`.
- Do not access another service database directly.
- Do not hardcode environment values.
- Never print or modify real secrets. Use `.env.example`, docs, or config schemas instead of real `.env`.
- Report changed files.
- Report validation commands run and their results.
- If unable to run validation, explain why and provide manual validation steps.

## 5. Procedure

1. Inspect target service package scripts, route registration, controllers, services, middleware, validation, Prisma schema/client usage, env validation, and tests.
2. Map the request to existing service boundaries and contracts.
3. Identify auth, role, ownership, internal-call, and cross-service constraints.
4. Produce a short implementation plan.
5. Implement:
   - Keep route/controller code thin.
   - Preserve `ApiResponse<T>` and `trace_id`.
   - Use typed errors or existing error helpers.
   - Use transactions for multi-write consistency.
   - Use `select` fields where possible to avoid overfetching.
6. Cleanup only when directly related:
   - Remove unused imports.
   - Remove dead helpers.
   - Remove duplicate routes.
   - Remove obsolete middleware only after replacement behavior is working.
   - Do not delete Prisma migrations or schema.
7. Validate with service build, targeted tests, and route smoke tests if possible.
8. Report changed files, validation results, API impact, and residual risks.

## 6. Output Format

```md
## Backend Result

Changed files:

API or behavior impact:

Validation:

Risks:
```

## 7. Validation Checklist

- Service build passes.
- Route smoke test was run when practical.
- `ApiResponse<T>` shape is preserved.
- `trace_id` is preserved.
- Auth, admin, ownership, and internal guard behavior are preserved.
- No accidental API path changes.
- No cross-service database access.
- No hardcoded secret or environment value.

## 8. Example Invocation

```txt
Use `.agents/skills/backend-service-workflow/SKILL.md` for `services/course-service`.
Task: fix course publishing validation so instructors cannot publish a course without at least one published lesson. Preserve response format and run the service build.
```


