---
name: database-prisma-workflow
description: Use this for Prisma and database work including schema review, migration planning, indexes, constraints, transactions, idempotency, JSONB audit data, and database-per-service rules.
---
# Skill: Database Prisma Workflow

## 1. Purpose

Use this skill for database and Prisma work, including schema review, migration planning, query design, constraints, indexes, generated client consistency, and production-safe data changes.

## 2. When to Use

Use this skill when a task touches Prisma schema, migrations, seed data, generated clients, database constraints, indexes, transactions, JSONB audit fields, or database-backed idempotency.

## 3. Required Inputs

- Target service and Prisma schema path.
- Desired data model or query behavior.
- Whether migrations are allowed.
- Expected API, Kafka, or consumer impact.
- Production safety constraints and rollback expectations.

## 4. Enterprise Rules

- Repository source code is the source of truth. Before modifying anything, inspect the target files, package.json, framework setup, route registration, Prisma schema, env examples, and relevant tests. If any `.agents` guidance conflicts with source code, follow the source code and report the mismatch.
- Inspect current Prisma schema, migrations, generated client path, service queries, env examples, and tests before editing.
- Produce a short plan before modifying files.
- Keep changes minimal and scoped.
- Preserve existing API and event contracts unless the user explicitly asks to change them.
- Respect database-per-service ownership.
- Do not perform cross-service joins.
- Do not make one service access another service database.
- Prefer the existing local development/test database, service, migration flow, and repository toolchain for validation.
- Use a disposable database or resource only when isolation, clean-state, or reproducibility is required and the existing target cannot provide sufficient evidence; state the limitation and verify the exact target and cleanup scope first.
- Do not create new database infrastructure or migration setup merely to run ordinary tests.
- Migration status, generate, and the repository's normal migration flow may run without extra confirmation only when the exact target is verified as local development or disposable. Ask before shared, production, destructive, or migration-history operations.
- Never delete or rewrite `_prisma_migrations` records to repair an environment-specific mismatch. Diagnose the schema/history and use a reviewed reconciliation path.
- Do not alter existing data destructively without a rollback or data migration plan.
- Prefer additive migrations for production safety.
- Use unique constraints for idempotency where appropriate.
- Add indexes for frequent filters, lookups, ordering, foreign keys, and idempotency keys when justified.
- Use transactions for multi-write consistency.
- Use JSONB audit fields for flexible external payloads when that matches existing service practice.
- Consider Neon/serverless behavior: connection pooling, cold starts, transaction duration, and generated client consistency.
- Never print or modify real secrets. Use `.env.example`, docs, or config schemas instead of real `.env`.
- Report changed files.
- Report validation commands run and their results.
- If unable to run validation, explain why and provide manual validation steps.

## 5. Procedure

1. Inspect the target Prisma schema, migrations, service queries, package scripts, env examples, and relevant tests.
2. Identify the service that owns the data and confirm no cross-service database access is introduced.
3. Propose the schema or query change with reason, risk, and compatibility impact.
4. Check whether the change affects API contracts, Kafka/event consumers, seeds, or admin tools.
5. Produce a short plan before editing.
6. Implement only the approved scope:
   - Update schema if allowed.
   - Update queries and types.
   - Update generated-client imports only if required by the current repository setup.
7. Run the normal repository migration command only after verifying a development/disposable target; otherwise report the exact command and blocker.
8. Do not treat source-text tests over migration SQL as execution proof. Validate the actual chain on the existing verified development/test database when it can provide the required evidence; otherwise use a verified disposable database only when clean-state or reproducibility is required.
9. Validate with Prisma format/generate, service build, and targeted tests when allowed.
10. Report changed files, migration recommendation, rollback consideration, and remaining risk.

## 6. Output Format

```md
## Prisma Change Summary

Proposed schema change:

Reason:

Risk:

Migration command recommendation:

Rollback consideration:

Affected service/API/tests:

Validation:
```

## 7. Validation Checklist

- Prisma schema reviewed.
- Existing migrations reviewed when relevant.
- Database ownership confirmed.
- No cross-service joins or database access.
- Idempotency constraints considered.
- Indexes considered for frequent queries.
- Transactions considered for multi-write behavior.
- API and Kafka compatibility impact reported.
- Migration target was verified as development/disposable, or no migration was run.
- Prisma generate/build/test status reported.

## 8. Example Invocation

```txt
Use `.agents/skills/database-prisma-workflow/SKILL.md`.
Task: review Prisma schema changes needed for payout requests in the payment service. Do not run migrations unless explicitly allowed.
```


