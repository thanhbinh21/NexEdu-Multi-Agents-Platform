---
name: agents-implement
description: "Implement a supplied NexEdu Plan/spec through its Exit Gate and close it with fresh evidence. Use when asked to carry a NexEdu plan or stage to CLOSED, including /agents-implement prompts."
---

# NexEdu Plan Implementation

Implement the user's supplied Plan/spec to its defined Exit Gate. The Plan/spec is the primary authority for this invocation's product intent, scope, dependencies, and acceptance criteria. Apply the repository's `AGENTS.md` and any invocation-specific Local Rules alongside it.

## Invocation input

- Treat the text or file path after `agents-implement` as the Plan/spec. If the user supplies a stage label such as `M2`, locate its current plan in the repository's plan, task, and roadmap files before acting; use dependency links and current status to disambiguate.
- Parse `--rule "..."`, `Local rule: ...`, and equivalent trailing instructions as additive rules for this invocation. They refine decisions but never erase the global rules in this skill or the repository's `AGENTS.md`.
- Do not ask the user to repeat a decision already made in the Plan/spec. Ask only for a missing external secret, permission, or provider credential after checking the existing configuration, or for a product decision that is genuinely unresolved and blocks a consequential choice.

## Audit before edits

1. Read the Plan/spec and its dependency plans, current roadmap, relevant ADRs, and related source, configuration, and existing verification paths. Use source and the live development runtime to understand current behavior; preserve the Plan/spec's product intent when deciding how to implement it.
2. Inspect `git status` and `git diff` before editing. Treat existing modified and untracked work as owned work: preserve it, avoid overwriting or reverting it, and account for nearby changes when choosing edits. Never reset, revert, or replace valid work from the user or another agent.
3. Inspect the existing development configuration and runtime path before choosing tools, data operations, or architecture. Keep changes within the Plan/spec and its necessary direct gaps; do not mass-refactor.

## Implement to closure

- Follow the Plan/spec's dependencies and work in small, complete slices. Verify each slice while implementing; do not postpone all checks until the end.
- Continue through implementation, integration, acceptance, and plan evidence until the defined Exit Gate is satisfied. Do not stop at scaffolding, a partial slice, or a status report while in-scope work remains feasible.
- Follow product intent rather than mechanically copying steps that conflict with current source or runtime. If a direct bug, broken flow, disconnected capability, or small missing function prevents the Plan/spec from working coherently, record the rationale in the plan and fix it in this invocation.
- Small improvements are allowed when they make this feature coherent, preserve product direction, and do not add unnecessary complexity. Reuse current services, architecture, libraries, and boundaries; introduce no new subsystem or framework unless the need is demonstrated.
- If a useful idea belongs to a different plan or stage, record a concise handoff/deferred note in the appropriate existing plan or roadmap with its reason. Do not scope-creep or start the next plan/stage.

## NexEdu product and data rules

- Product correctness comes before feature count. Prefer the simplest solution that correctly serves the product. Do not over-engineer or add AI/Agent capabilities just because they are available.
- Do not make Course the product authority when the product spec makes knowledge or resources authoritative. Do not create large volumes of fake data to make the UI look populated.
- Preserve history, access rules, version/evidence, and compatibility when changing important behavior.
- Reuse the normal development path and existing configuration: current services, Docker/Compose, Kong, Kafka, and the Neon development database when applicable. Start, stop, or restart existing services when useful to implementation or verification.
- Development migrations and development data may be applied, seeded, edited, reset, or reseeded when needed. Verify the exact target is the intended development environment before mutation. Ask before changing production/shared data, destructive data outside the current development scope, or machine-wide settings. Follow `AGENTS.md` for credentials and secrets.
- Treat canonical/product data as NexEdu product data, not disposable fixtures. When suitable, keep canonical source-controlled files flowing through the existing seed/import path into the serving database and Admin editing workflow.
- Do not create a shadow database, fake service, separate stack, or test harness when the real development runtime can verify the behavior.

## Verification and evidence

- Prefer fresh acceptance through the available Playwright MCP against the real runtime, supported by API and database/state checks. Inspect service logs, event/outbox records, or Kafka when behavior crosses services and the evidence needs to establish that flow.
- Reuse the existing verification path. Keep test code and new test files to a minimum; add a regression test only when an important invariant genuinely needs lasting protection. Never add tests for coverage counts or reporting, and never change tests to conceal incorrect behavior.
- Historical PASS results, fixtures, seeds, and old test output do not replace fresh runtime evidence for this invocation.
- If the current Chrome/profile is occupied, use an isolated browser/profile. Clean up temporary files, debug output, test data, and artifacts created by this invocation.
- A local blocker does not stop independent work. Record exactly what is blocked, why, what was checked, and the remaining evidence needed; continue every other feasible slice.

## Plan evidence and Exit Gate

- Update the existing Plan/spec's slice status, direct-gap rationale, and fresh acceptance evidence using its current format. Do not create a duplicate recap or evidence document. If the supplied Plan is only prompt text and has no existing artifact, include the evidence in the final report instead of inventing a parallel plan file.
- Evaluate the Plan/spec's stated Exit Gate against fresh evidence for every required slice. Mark `CLOSED` only when that gate is met. Otherwise report the precise remaining blocker and evidence; do not claim closure from historical results, scaffolding, or partial completion.
- Do not automatically open or implement a later Plan/spec.

## Final report

Keep the report short and use these fields:

`Slice status → Changes → Data/seed → Extra issues fixed → Deferred/handoff → MCP/runtime/API/DB evidence → Exit Gate → CLOSED or exact blockers`
