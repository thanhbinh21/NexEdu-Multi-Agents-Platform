---
name: using-agent-skills
description: Use at the start of every Codex repository task to load the mandatory resource guard and select the smallest applicable repository-local skill stack.
---

# Using Agent Skills

## Required Order

1. Read `../resource-constrained-execution/SKILL.md` and keep it active for the whole task.
2. Read the user request and repository rules before selecting a workflow.
3. Choose the smallest skill stack that fully covers the task. An explicitly requested skill takes precedence when it exists.
4. Announce the selected skills and why they apply before taking task actions.
5. Inspect source-of-truth files, make a short plan when changes are needed, then execute sequentially.
6. Classify the request as `PLANNING/RESEARCH` or `IMPLEMENTATION/VERIFICATION` before choosing execution-oriented skills.
7. Before completing an implementation, apply `code-review-and-quality` to changes and use fresh, proportionate verification evidence. For planning-only work, review the plan's evidence and internal consistency without running its future verification steps.

## Phase Routing

- `PLANNING/RESEARCH`: read source, clarify the problem, research current authoritative approaches when relevant, compare trade-offs, select a direction, and define acceptance criteria, risks, dependencies, and later verification. Do not modify application code or automatically continue into implementation.
- `IMPLEMENTATION/VERIFICATION`: modify or execute only when the user asked for it or approved proceeding. Use implementation, testing, runtime, browser, and review skills in proportion to the change.
- Domain skills may support planning in read-only mode. Their implementation or validation sections do not override the planning boundary.

## Routing

| Task context | Repository skill |
|---|---|
| Mixed or unclear work | `general-task-workflow` |
| Frontend or Next.js | `frontend-ui-engineering`, then `frontend-nextjs-workflow` |
| Backend service | `backend-service-workflow` |
| Prisma or database | `database-prisma-workflow` |
| Kong, internal API, Kafka, outbox, DLQ, cache, cross-service | `service-integration-workflow` |
| Security, authorization, IDOR, payment, secrets | `security-and-hardening`, then `security-hardening-audit` |
| Tests or quality gates | `test-driven-development`, then `testing-quality-gate` |
| Documentation or technical reports | `documentation-and-adrs`, then `documentation-output-workflow` |
| API or module boundary design | `api-and-interface-design` |
| Failing tests or unexpected behavior | `debugging-and-error-recovery` |
| Performance | `performance-optimization` |
| Git or releases | `git-workflow-and-versioning` |
| Production launch | `shipping-and-launch` |

## Multi-File Changes

For authorized implementation work touching more than one or two files, add only the lifecycle skills that are genuinely needed:

1. `spec-driven-development` when requirements are unclear.
2. `planning-and-task-breakdown` for a verifiable in-session plan; persist task files only for a requested or genuinely cross-session handoff.
3. The applicable domain skill from the routing table.
4. `incremental-implementation` for thin, sequential slices.
5. `test-driven-development` for logic or behavior changes.
6. `code-review-and-quality` before handoff.

Do not load unrelated skills merely because they are available. If skill guidance conflicts with current source code, follow the source code and report the mismatch.
