---
name: express-to-nestjs-migration
description: Use this for one-service-at-a-time migration from Express or Fastify to NestJS while preserving API paths, ApiResponse<T>, Prisma schema, Kong routes, internal API behavior, Kafka behavior, and validation.
---
# Skill: Express to NestJS Migration

## 1. Purpose

Use this temporary or one-time skill to migrate a backend service from Express or Fastify to NestJS incrementally while preserving behavior and contracts.

## 2. When to Use

Use this skill only for a specific target backend service that is being migrated to NestJS. Do not use it to migrate every service at once.

## 3. Required Inputs

- Target service name and path.
- Current framework and package scripts.
- Migration scope: full service, route group, or foundation only.
- Whether obsolete Express/Fastify files may be deleted after replacement is verified. If cleanup is approved or explicitly requested, delete them after the migration is complete, validated, and safe.
- Validation commands allowed.

## 4. Enterprise Rules

- Repository source code is the source of truth. Before modifying anything, inspect the target files, package.json, framework setup, route registration, Prisma schema, env examples, and relevant tests. If any `.agents` guidance conflicts with source code, follow the source code and report the mismatch.
- Inspect current routes, controllers, services, middleware, validation, response/error helpers, Prisma usage, Kafka lifecycle, env validation, tests, and Kong routes before editing.
- Produce a short plan before modifying files.
- Keep changes minimal and scoped.
- Preserve API paths.
- Preserve `ApiResponse<T>` and `trace_id`.
- Preserve Prisma schema and migrations.
- Preserve Kong routes.
- Preserve Kafka topics and event behavior.
- Preserve internal API contracts and `x-internal-secret` behavior.
- Do not change business logic unless necessary for equivalent behavior.
- Do not change API contracts unless requested.
- Do not delete old files before equivalent NestJS behavior is verified.
- After equivalent NestJS behavior is verified and validation passes, remove obsolete Express/Fastify files that have been fully replaced. Before deleting, confirm package scripts, entrypoints, imports, tests, Docker/Kong references, and `tsconfig` includes/excludes no longer depend on them.
- If safe deletion cannot be proven, keep the old files and report the blocker instead of deleting them.
- Do not run database migrations unless explicitly allowed.
- Never print or modify real secrets. Use `.env.example`, docs, or config schemas instead of real `.env`.
- Report changed files.
- Report changed and deleted files.
- Report validation commands run and their results.
- If unable to run validation, explain why and provide manual validation steps.

## 5. Procedure

1. Audit the target service.
2. List routes, controllers, services, middleware, utilities, Prisma usage, Kafka producers/consumers, and tests.
3. Create a file action table: keep, migrate, replace, delete after verification, or delete now.
4. Add NestJS foundation:
   - `AppModule`.
   - bootstrap entry.
   - configuration loading matching current env validation.
   - global validation, filters, interceptors, and logging only when aligned with current patterns.
5. Migrate route by route while preserving paths, methods, status codes, response shape, and `trace_id`.
6. Migrate validation to DTOs, pipes, class-validator, Zod, or the current approved pattern.
7. Migrate auth, admin, ownership, and internal middleware into guards, interceptors, filters, or pipes where appropriate.
8. Migrate response and error handling.
9. Wrap Prisma with `PrismaModule` and `PrismaService` without changing schema or migrations.
10. Migrate Kafka lifecycle if the service has producers or consumers. Use Nest lifecycle hooks when appropriate.
11. Run route-level parity checks before removing obsolete Express/Fastify files.
12. Confirm cleanup safety before deleting old files:
   - NestJS routes/controllers/services cover the old Express/Fastify behavior.
   - HTTP methods, paths, status codes, headers, response shape, and `trace_id` match the old contract.
   - Middleware behavior has equivalent guards, interceptors, filters, pipes, or bootstrap middleware.
   - Package scripts and runtime entrypoints point to NestJS.
   - No live imports reference the old Express/Fastify files.
   - Docker, Kong, tests, jobs, and `tsconfig` configuration do not require the old files.
13. Delete obsolete Express/Fastify files only after step 12 is satisfied. Typical cleanup candidates include old `index.ts`/server entrypoints, Express/Fastify route files, old controllers, old middleware, replaced job wrappers, and obsolete framework-specific helpers.
14. Clean related configuration after deletion, such as stale `tsconfig` excludes, package scripts, or docs that point to deleted Express/Fastify files.
15. Re-run build, lint, tests, Prisma generate, and route smoke checks as available after deletion.
16. Report changed/deleted files, validation, parity risks, cleanup decisions, and follow-up work.

## 6. Output Format

```md
## NestJS Migration Result

Target service:

File action table:

Changed files:

Deleted files:

Preserved contracts:

Validation:

Risks and follow-up:
```

## 7. Validation Checklist

- Target service audited.
- Routes/controllers/services/middleware/utils listed.
- File action table created.
- API paths preserved.
- `ApiResponse<T>` and `trace_id` preserved.
- Prisma schema and migrations unchanged unless explicitly requested.
- Kong routes preserved.
- Kafka topics and event behavior preserved.
- Internal API contract preserved.
- Old Express/Fastify files deleted only after replacement behavior was verified, validation passed, and no live references remained.
- If old files were kept, the reason and remaining blocker are reported.
- Database migrations were not run unless explicitly allowed.
- Build/lint/test results reported.

## 8. Example Invocation

```txt
Use `.agents/skills/express-to-nestjs-migration/SKILL.md`.

Target:
- service: auth-service
- path: services/auth-service

Goal:
Migrate this service from Express to NestJS incrementally. Preserve API contract, Prisma schema, Kong route, internal API behavior, and response format. Clean obsolete Express files only after validation.
```

