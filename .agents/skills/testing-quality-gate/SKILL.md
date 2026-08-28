---
name: testing-quality-gate
description: Use this for test creation, test review, validation, CI quality gates, unit tests, integration tests, API contract tests, Kafka tests, payment flow tests, smoke tests, and k6/load-test guidance.
---
# Skill: Testing Quality Gate

## 1. Purpose

Use this skill to create, review, or improve tests and validation gates for application code, service contracts, integrations, and CI quality checks.

## 2. When to Use

Use this skill for unit tests, integration tests, API contract tests, Kafka consumer tests, payment flow tests, frontend component tests when supported, smoke tests through Gateway, k6/load testing guidance, and CI validation.

## 3. Required Inputs

- Target code path or feature.
- Risk level and critical behaviors to protect.
- Existing test framework and scripts if known.
- Whether to add tests, run tests, or design a test plan only.

## 4. Enterprise Rules

- Repository source code is the source of truth. Before modifying anything, inspect the target files, package.json, framework setup, route registration, Prisma schema, env examples, and relevant tests. If any `.agents` guidance conflicts with source code, follow the source code and report the mismatch.
- Inspect current test framework, package scripts, existing test patterns, mocks, fixtures, env examples, and CI config before adding tests.
- Produce a short plan before modifying files.
- Keep changes minimal and scoped.
- Preserve existing contracts unless the user explicitly asks to change them.
- Do not introduce a new test framework unless explicitly asked.
- Keep tests in the package's separate `test/` tree, mirroring the production domain where useful. Do not place tests beside `src` controllers, services, models, generated code, or migration artifacts unless the package has an established exception.
- Exercise the normal production path and repository runtime. Do not create a phase-specific server, database, Docker stack, toolchain, workspace, dependency installation, or command runner merely to make an ordinary test pass.
- Prefer the current package scripts, running services, Kong, Kafka, PostgreSQL, Docker Compose, migrations, seeds, and API/E2E flow. Create a disposable resource only when the test requires isolation, clean-state, or reproducibility and the existing environment cannot provide sufficient evidence; record that reason and make cleanup explicit. Do not create new infrastructure for ordinary tests. Test doubles may replace unavailable external providers, but they belong in `test/` and must not become production exports.
- A source-text assertion against SQL or implementation files is not migration or runtime proof. Use schema validation for static checks and the normal migration/runtime flow on a verified existing development/test target for behavioral proof; use a verified disposable target only when clean-state, isolation, or reproducibility is required and the existing target is insufficient.
- Run the narrowest useful command first. Broaden only when risk or observed failures justify it; do not repeat full gates without new evidence.
- Prefer tests around business-critical logic: auth, payment, enrollment, Kafka consumers, certificate issuance, role/ownership checks, and API response contracts.
- Never print or modify real secrets. Use `.env.example`, docs, or config schemas instead of real `.env`.
- Report changed files.
- Report validation commands run and their results.
- If unable to run validation, explain why and provide exact manual validation steps.

## 5. Procedure

1. Inspect package scripts, test framework, existing tests, fixtures, mocks, and target code.
2. Identify behavior that should be protected:
   - Happy path.
   - Validation failure.
   - Auth failure.
   - Forbidden/ownership failure.
   - Not found.
   - Duplicate/idempotent behavior.
   - Retry/DLQ behavior for async flows.
   - Payment verification behavior.
3. Produce a short test plan before editing.
4. Add or update tests using the existing framework and style.
5. Run the narrowest relevant command first.
6. Start the repository's existing service or infrastructure when the claim requires runtime evidence.
7. Run broader commands when the risk justifies it.
8. Common commands to consider:
   - `pnpm build`
   - `pnpm lint`
   - `pnpm test`
   - `pnpm prisma generate`
   - service-specific build/test commands when available.
9. Fix failures caused by the change.
10. Report tests added/changed, commands run, failures and fixes, and remaining gaps.

## 6. Output Format

```md
## Testing Result

Tests added or changed:

Coverage target:

Commands run:

Failures and fixes:

Remaining test gaps:
```

## 7. Validation Checklist

- Current test framework inspected.
- No new test framework added unless requested.
- Tests cover critical business behavior when relevant.
- API response contract tested when relevant.
- Auth/role/ownership paths tested when relevant.
- Kafka idempotency and retry behavior tested when relevant.
- Payment verification paths tested when relevant.
- Frontend loading/error/empty behavior tested when supported.
- Validation commands and results reported.
- Manual validation steps provided when commands could not run.

## 8. Example Invocation

```txt
Use `.agents/skills/testing-quality-gate/SKILL.md`.
Task: add tests for payment order completion so duplicate VNPay return callbacks do not create duplicate enrollments or earnings.
```


