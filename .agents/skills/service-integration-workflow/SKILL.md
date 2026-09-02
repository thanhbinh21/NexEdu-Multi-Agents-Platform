---
name: service-integration-workflow
description: Use this for cross-service integration work including Kong routes, internal APIs, x-internal-secret, Kafka producers/consumers, outbox, retry, DLQ, Redis cache, and BFF composition.
---
# Skill: Service Integration Workflow

## 1. Purpose

Use this skill for cross-service communication, internal APIs, Kafka, transactional outbox, retry topics, DLQ, Redis/Upstash cache, Gateway routing, and BFF composition from Next.js Server Actions.

## 2. When to Use

Use this skill when work spans more than one service or touches Kong routes, internal endpoints, event publishing, event consuming, retry behavior, DLQ handling, cache invalidation, service timeouts, fallbacks, or frontend Server Action composition.

## 3. Required Inputs

- Source service/app and target service(s).
- Integration type: Gateway route, internal API, Kafka event, outbox, cache, or BFF composition.
- Current and expected behavior.
- Event schema or API contract if known.
- Validation environment constraints.

## 4. Enterprise Rules

- Repository source code is the source of truth. Before modifying anything, inspect the target files, package.json, framework setup, route registration, Prisma schema, env examples, and relevant tests. If any `.agents` guidance conflicts with source code, follow the source code and report the mismatch.
- Inspect producers, consumers, internal API clients, route registration, Kong config, env examples, retry/DLQ utilities, outbox code, cache utilities, and tests before editing.
- Produce a short plan before modifying files.
- Keep changes minimal and scoped.
- Preserve existing contracts unless the user explicitly asks to change them.
- Use synchronous internal APIs only when immediate validation or read-after-write behavior is required.
- Use Kafka for asynchronous side effects.
- Critical payment and enrollment events must use transactional outbox when the current architecture expects outbox.
- Consumers must be idempotent and safe under duplicate delivery.
- Internal APIs under `/internal/*` must require `x-internal-secret`.
- Do not change event schemas without compatibility assessment.
- Do not change Kong route behavior without reporting frontend impact.
- Cache changes must include invalidation or freshness behavior.
- Prefer the repository's existing services, Kafka, databases, Kong, Docker Compose, package scripts, and test/runtime environment for validation.
- Create disposable integration resources only when isolation, clean-state, or reproducibility is required and the existing environment cannot provide sufficient evidence; state the limitation and keep cleanup explicit.
- Do not create new infrastructure merely to run ordinary integration tests.
- Never print or modify real secrets. Use `.env.example`, docs, or config schemas instead of real `.env`.
- Report changed files.
- Report validation commands run and their results.
- If unable to run validation, explain why and provide manual validation steps.

## 5. Procedure

1. Inspect the full integration path from caller to callee, including frontend Server Actions if relevant.
2. Identify whether the flow should be synchronous, asynchronous, cached, or outbox-backed.
3. Confirm auth boundary:
   - Browser calls backend through Kong.
   - Normal protected routes trust Gateway-injected user headers.
   - Internal APIs require the internal secret.
4. Confirm event contract, idempotency key, retry topics, DLQ behavior, and outbox usage if Kafka is involved.
5. Confirm timeout, fallback, and cache invalidation behavior.
6. Produce a short implementation plan.
7. Implement scoped changes while preserving compatibility.
8. Validate producer path, consumer path, Gateway route, retry/DLQ behavior, idempotency, and cache invalidation when relevant.
9. Report changed files, validation, contract impact, and remaining risk.

## 6. Output Format

```md
## Integration Result

Flow:

Changed files:

Contract impact:

Validation:

Risks:
```

## 7. Validation Checklist

- Producer path checked.
- Consumer path checked.
- Retry and DLQ behavior checked.
- Idempotency checked.
- Gateway route checked if relevant.
- Internal secret behavior checked if relevant.
- Cache invalidation checked if relevant.
- Timeout and fallback behavior checked if relevant.
- Frontend/BFF impact reported if Kong or API behavior changed.

## 8. Example Invocation

```txt
Use `.agents/skills/service-integration-workflow/SKILL.md`.
Task: fix the payment completed flow so paid orders create enrollments exactly once, publish downstream notifications through the existing retry chain, and expose failures in the DLQ admin UI.
```


