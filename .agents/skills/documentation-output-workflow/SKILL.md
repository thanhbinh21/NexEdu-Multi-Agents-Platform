---
name: documentation-output-workflow
description: Use this for documentation and technical output including README updates, runbooks, ADRs, migration plans, bug RCA reports, code review reports, architecture explanations, and implementation summaries.
---
# Skill: Documentation Output Workflow

## 1. Purpose

Use this skill to write or update documentation, reports, explanations, READMEs, runbooks, migration plans, technical summaries, code review reports, bug investigation reports, or ADR-style decision records.

## 2. When to Use

Use this skill for architecture documentation, operational runbooks, migration plans, README updates, feature implementation summaries, bug RCA, audit reports, release notes, and decision records.

## 3. Required Inputs

- Desired document type and audience.
- Target output path if a file should be written.
- Scope of repository area to inspect.
- Whether the document should describe current state, recommendations, or both.
- Any public/private documentation restrictions.

## 4. Enterprise Rules

- Repository source code is the source of truth. Before modifying anything, inspect the target files, package.json, framework setup, route registration, Prisma schema, env examples, and relevant tests. If any `.agents` guidance conflicts with source code, follow the source code and report the mismatch.
- Inspect current repository files before documenting implementation details.
- Produce a short plan before modifying files.
- Keep changes minimal and scoped.
- Preserve existing contracts unless the user explicitly asks to change them.
- Do not invent implemented features.
- Mark assumptions clearly.
- Separate current state from recommendations.
- Keep output concise but complete.
- Prefer tables for audits, comparisons, and plans when they improve scanability.
- Do not place generated reports inside `.agents` unless the user explicitly requests it.
- Respect public/private documentation boundaries.
- Never print or modify real secrets. Use `.env.example`, docs, or config schemas instead of real `.env`.
- Report changed files.
- Report validation commands run and their results.
- If unable to run validation, explain why and provide manual validation steps.

## 5. Procedure

1. Clarify the document objective, audience, and output path.
2. Inspect the source files that define the current behavior.
3. Identify public/private restrictions and avoid copying private internal content into public docs.
4. Choose the output format:
   - Markdown report.
   - Checklist.
   - Implementation plan.
   - ADR.
   - README section.
   - Bug RCA.
   - Migration summary.
5. Produce a short plan before editing.
6. Write concise documentation with:
   - Current state.
   - Change or recommendation.
   - Scope.
   - Risks.
   - Validation or operational steps when relevant.
7. Review for stale context, invented details, secret leakage, and public/private violations.
8. Report changed files and any assumptions.

## 6. Output Format

```md
## Documentation Result

Document type:

Changed files:

Sources inspected:

Assumptions:

Validation:
```

## 7. Validation Checklist

- Current repository was inspected.
- Current state is separated from recommendations.
- Assumptions are marked.
- No secrets are included.
- No unstable context is stored unless explicitly requested.
- Public/private documentation boundary is respected.
- Output path is outside `.agents` unless explicitly requested.
- Changed files are listed.

## 8. Example Invocation

```txt
Use `.agents/skills/documentation-output-workflow/SKILL.md`.
Task: write a short runbook for retrying payment DLQ events. Inspect the current service code and scripts first. Put the report in `output/`.
```

