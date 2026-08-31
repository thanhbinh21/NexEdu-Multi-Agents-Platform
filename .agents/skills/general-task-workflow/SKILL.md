---
name: general-task-workflow
description: Use this for general coding tasks including bug fixes, small features, investigations, explanations, cleanup, or mixed frontend/backend work when no more specific skill applies.
---
# Skill: General Task Workflow

## 1. Purpose

Use this skill for a general AI coding task when the work may include investigation, bug fixing, small feature development, cleanup, code review, explanation, or a mixed frontend/backend change.

## 2. When to Use

Use this skill when the task does not clearly belong to a single specialized workflow, or when the first step is to classify the affected area: frontend, backend, database, service integration, security, testing, or documentation.

## 3. Required Inputs

- User objective and success criteria.
- Target path, service, app, package, or feature if known.
- Any constraints such as "do not modify source", "do not run migrations", or "review only".
- Permission to run validation commands when the task needs them.

## 4. Enterprise Rules

- Repository source code is the source of truth. Before modifying anything, inspect the target files, package.json, framework setup, route registration, Prisma schema, env examples, and relevant tests. If any `.agents` guidance conflicts with source code, follow the source code and report the mismatch.
- Inspect first and avoid guessing current implementation details.
- Produce a short plan before modifying files.
- Keep changes minimal and scoped to the user objective.
- Preserve existing API, event, database, UI, and response contracts unless the user explicitly asks to change them.
- Prefer the repository's existing development/test environment, services, databases, package scripts, and toolchain for validation.
- Create disposable resources only when isolation, clean-state, or reproducibility is required and the existing environment cannot provide sufficient evidence; state that reason and keep cleanup explicit.
- Do not create new infrastructure merely to run ordinary tests.
- Never print or modify real secrets. Use `.env.example`, docs, or config schemas instead of real `.env`.
- Report changed files.
- Report validation commands run and their results.
- If unable to run validation, explain why and provide exact manual validation steps.

## 5. Procedure

1. Understand the task and restate the concrete objective in one or two sentences.
2. Inspect relevant repository files before acting.
3. Identify the affected area: frontend, backend, database, integration, security, testing, documentation, or mixed.
4. Identify risk level:
   - Low: isolated docs, small UI, or simple local fix.
   - Medium: endpoint behavior, shared component, service logic, or validation change.
   - High: auth, payment, Kafka, Prisma schema, migrations, cross-service contracts, or production config.
5. Produce a short implementation plan.
6. If the user requested planning/research only, stop after source analysis, option/trade-off comparison, recommendation, acceptance criteria, and risks. Do not modify code or run deep validation/runtime workflows.
7. If implementation is authorized, implement minimal changes.
8. During implementation/verification, validate with the narrowest useful commands first, then broader commands when risk justifies it.
9. Summarize changed files, validation, residual risks, and useful follow-up recommendations only when they add value.

## 6. Output Format

```md
## Result

Objective:

Changed files:

Validation:

Notes and risks:
```

For review-only work, lead with findings ordered by severity and include file references.

## 7. Validation Checklist

- Relevant files were inspected first.
- A short plan was produced before modification.
- Changes are scoped to the objective.
- Existing contracts were preserved or contract changes were explicitly reported.
- Changed files are listed.
- Validation commands and results are listed.
- Manual validation steps are provided if automated validation could not run.

## 8. Example Invocation

```txt
Use `.agents/skills/general-task-workflow/SKILL.md`.
Task: investigate why students cannot continue a paid course after payment succeeds. Inspect current code first, identify the affected service boundaries, patch only the root cause, and run targeted validation.
```


