# Agent Skills Workspace

`.agents` contains repository-local Codex skills and guidance for this LMS Microservices Platform.

Codex skills are directories with a required `SKILL.md` file. Each `SKILL.md` must start with YAML frontmatter containing `name` and `description`. The description should be concise and specific because it is used for implicit skill selection.

Root `AGENTS.md` contains always-on repository instructions. Files under `.agents/skills/*/SKILL.md` contain task-specific workflows for frontend, backend, database, integration, security, testing, documentation, and migration work.

Source code is the source of truth. Before using any skill, inspect the current repository files relevant to the task, including source code, package setup, route registration, Prisma schema, environment examples, and tests. If `.agents` guidance conflicts with source code, follow source code and report the mismatch.

Do not store secrets in `.agents`. Do not copy values from real `.env` files into these documents. Use `.env.example`, documentation, or config schemas when environment context is needed.

Do not store unstable context in `.agents`, including route inventories, ports, detailed schemas, roadmap snapshots, generated file lists, temporary TODOs, or current bug status. Skills should force agents to inspect the repository instead of relying on stale context.

Do not create outputs inside `.agents`. Reports, audits, or runbooks can be written outside `.agents` only when the user explicitly requests them.

## How to Use a Skill

Use a skill explicitly when the Codex interface supports `/skills` or `$skill-name`. Repository-local skills can also be called with Markdown-link syntax:

```txt
[$backend-service-workflow](.agents/skills/backend-service-workflow/SKILL.md)
```

Absolute paths are also valid when needed:

```txt
[$backend-service-workflow](F:/PROJECT_HK8/olms-microservices/.agents/skills/backend-service-workflow/SKILL.md)
```

When a repository-local skill is called this way, the agent should open the linked `SKILL.md`, state which skill is being applied, then follow its workflow. Skills can also be selected implicitly through their `description`.

Provide the target area and objective. The agent should inspect first, produce a short plan, make scoped changes, validate, and report changed files.

## Examples

```txt
Use [$backend-service-workflow](.agents/skills/backend-service-workflow/SKILL.md) for services/course-service.
Task: fix course publishing bug. Inspect source first, plan, patch, validate.
```

```txt
Use [$express-to-nestjs-migration](.agents/skills/express-to-nestjs-migration/SKILL.md) for services/auth-service.
Task: migrate this service incrementally to NestJS. Preserve API contract and Prisma schema.
```
