# Skills Catalog

Invoke repository-local skills with `$skill-name` or Markdown-link syntax:

```txt
[$backend-service-workflow](.agents/skills/backend-service-workflow/SKILL.md)
```

| Skill | Path | Purpose |
|---|---|---|
| resource-constrained-execution | `.agents/skills/resource-constrained-execution/SKILL.md` | Mandatory base flow for sequential, scoped, resource-safe execution and cleanup on every task. |
| using-agent-skills | `.agents/skills/using-agent-skills/SKILL.md` | Mandatory Codex router that selects the smallest applicable repository-local skill stack. |
| general-task-workflow | `.agents/skills/general-task-workflow/SKILL.md` | General inspect-plan-implement-validate workflow. |
| frontend-nextjs-workflow | `.agents/skills/frontend-nextjs-workflow/SKILL.md` | Next.js App Router, Server Actions, UI states, forms, accessibility, and role-aware UI workflow. |
| backend-service-workflow | `.agents/skills/backend-service-workflow/SKILL.md` | Backend API, controller, service, validation, response contract, cleanup, and bug fix workflow. |
| database-prisma-workflow | `.agents/skills/database-prisma-workflow/SKILL.md` | Prisma schema review, migration planning, indexes, constraints, transactions, and idempotency workflow. |
| service-integration-workflow | `.agents/skills/service-integration-workflow/SKILL.md` | Kong, internal API, Kafka, outbox, retry, DLQ, Redis cache, and BFF composition workflow. |
| security-hardening-audit | `.agents/skills/security-hardening-audit/SKILL.md` | Security audit and hardening workflow for auth, authorization, IDOR, payment trust boundary, logs, and secrets. |
| testing-quality-gate | `.agents/skills/testing-quality-gate/SKILL.md` | Test creation, validation, CI quality gate, smoke test, and load-test guidance workflow. |
| documentation-output-workflow | `.agents/skills/documentation-output-workflow/SKILL.md` | Documentation, README, runbook, ADR, migration plan, bug RCA, report, and summary workflow. |
| express-to-nestjs-migration | `.agents/skills/express-to-nestjs-migration/SKILL.md` | One-service-at-a-time Express/Fastify to NestJS migration workflow. |
