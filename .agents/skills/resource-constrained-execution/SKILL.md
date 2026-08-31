---
name: resource-constrained-execution
description: Apply to every repository task to keep commands, tests, servers, containers, terminals, and artifacts strictly scoped, sequential, resource-efficient, and cleaned up after use.
---

# Resource-Constrained Execution

## Scope

Apply this skill before every other repository skill and keep it active for the entire task. It governs how work is executed; domain skills still govern what to inspect, change, and verify.

## Required Flow

1. Work only inside the repository workspace. Do not open or run CMD, PowerShell, terminals, or tooling with a working directory outside the project.
2. Before each command, choose the smallest operation that can provide the evidence needed for the current step.
3. Work sequentially: one focused command, process, server, container, test runner, or service at a time unless concurrency is required for correctness.
4. Reuse an already-running suitable repository process when its state is known and safe. Do not open extra terminals or duplicate services for convenience.
5. Run targeted checks first. Do not run full workspace build, test, lint, E2E, watch mode, or broad Docker stacks unless task risk or prior failure evidence requires them.
6. Keep all temporary files, caches, logs, screenshots, reports, and generated artifacts inside the repository and only create those the task requires.
7. Stop every process started for the task and remove disposable task artifacts as soon as they are no longer needed. Do not leave background or watch processes running at handoff.
8. A process starting successfully is not verification. Require the narrowest relevant passing check or runtime observation.

## Planning/Research Mode

When the user asks for a plan, research, options, an estimate, or an architecture proposal:

- Prefer source inspection, static search, config/schema reading, and targeted documentation research.
- Do not start servers, containers, browsers, Kafka, databases, test runners, watchers, or other runtime processes by default.
- Do not run build, test, lint, smoke, E2E, migrations, seeds, or load checks merely to make the plan look verified.
- Run at most a lightweight, read-only check when it is necessary to resolve a decision-critical assumption; state why it is needed.
- Put deep validation commands in the plan for the later implementation/verification phase instead of executing them now.

## Stop and Ask First

Pause and request user approval before an action that may:

- consume substantial CPU or RAM;
- fill or materially grow disk usage;
- spawn many processes, terminals, services, or containers;
- require running outside the repository;
- install a toolchain, dependency set, or infrastructure stack;
- broaden from a targeted check to an expensive full-repository workflow without clear evidence that it is necessary.

Explain the expected resource impact, why the operation is needed, and the smallest viable alternative.

## Verification and Handoff

- Record only commands that materially contributed evidence.
- Report any check intentionally skipped because its cost was disproportionate to the change.
- Confirm that task-started processes were stopped and disposable artifacts were cleaned up.
- Never trade machine stability for implementation speed.
