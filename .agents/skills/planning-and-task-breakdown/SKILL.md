---
name: planning-and-task-breakdown
description: Researches and turns a problem or spec into an evidence-based implementation plan without implementing it. Use when asked for plans, roadmaps, option analysis, estimates, acceptance criteria, risks, or task breakdowns.
---

# Planning and Task Breakdown

## Overview

Produce an evidence-based implementation plan. Planning is a read-only decision phase: understand the current system, research viable modern approaches, select a direction, and describe later implementation and verification without executing them.

## When to Use

- You have a spec and need to break it into implementable units
- A task feels too large or vague to start
- Work needs to be parallelized
- You need to communicate scope to a human

## The Planning Process

### Step 1: Establish the Planning Boundary

- Confirm that the requested deliverable is a plan, not implementation.
- Read the spec, relevant source, configuration, tests, and history needed to understand current behavior.
- Identify the concrete problem, constraints, existing patterns, contracts, and unknowns.
- Do not write application code, modify runtime configuration, or silently continue into implementation.

### Step 2: Research and Compare Options

- Research current official documentation, standards, or primary technical sources when versions, APIs, security guidance, or recommended techniques may have changed.
- Reuse repository evidence before broad web research; search only what can materially change the decision.
- Compare at least the credible options on compatibility, complexity, migration cost, operational impact, security, performance, and reversibility as applicable.
- Distinguish facts observed in source, externally sourced facts, and assumptions or inferences.
- Recommend one direction and explain why it fits this repository better than the alternatives.

### Step 3: Define Outcomes and Risks

- State in-scope and out-of-scope work.
- Define observable acceptance criteria.
- Record decision-critical assumptions, open questions, dependencies, risks, mitigations, and rollback or compatibility concerns where relevant.
- Identify which unknowns block implementation and which can safely be resolved during implementation.

### Step 4: Build the Dependency Graph and Tasks

- Map dependencies between components and order implementation bottom-up.
- Prefer small vertical slices that leave the system coherent.
- Give each task a purpose, likely files or boundaries, dependencies, acceptance criteria, and planned verification.
- Treat verification items as instructions for the later implementation/verification phase, not commands to execute during planning.

Default output: an in-session plan. Persist `tasks/plan.md` and `tasks/todo.md` only when the user asks for a durable handoff or the work genuinely spans sessions. Do not create phase-specific planning files for a one-off implementation or review.

### Runtime and Validation Budget

Planning uses static evidence by default. Do not run build, test, lint, smoke, E2E, browser automation, servers, Docker, Kafka, databases, migrations, seeds, or load tests. A lightweight read-only check is allowed only when it resolves a decision-critical assumption that source inspection cannot answer; explain the assumption and why the check is proportionate.

### Dependency Graph Example

```
Database schema
    │
    ├── API models/types
    │       │
    │       ├── API endpoints
    │       │       │
    │       │       └── Frontend API client
    │       └── Validation logic
    └── Seed data / migrations
```

Implementation order follows the dependency graph bottom-up.

### Vertical Slicing (Preferred)

Build one complete feature path at a time, not horizontal layers:

**Good (vertical slicing):**
```
Task 1: User can create an account (schema + API + UI)
Task 2: User can log in (auth schema + API + UI)
Task 3: User can create a task (task schema + API + UI)
```

### Task Template

```markdown
## Task [N]: [Short descriptive title]

**Description:** One paragraph explaining what this task accomplishes.

**Acceptance criteria:**
- [ ] [Specific, testable condition]

**Planned verification (implementation/verification phase):**
- [ ] Focused tests: [scope/command]
- [ ] Build or typecheck: [scope/command, only if relevant]
- [ ] Runtime/manual check: [only when behavior requires it]

**Dependencies:** [Task numbers, or "None"]

**Files likely touched:**
- `src/path/to/file.ts`

**Estimated scope:** [Small: 1-2 files | Medium: 3-5 files | Large: 5+ files]
```

### Implementation Checkpoints

Describe proportionate checkpoints for the later implementation phase every 2-3 tasks; do not run them while producing the plan:

```markdown
## Checkpoint: After Tasks 1-3
- [ ] All tests pass
- [ ] Application builds without errors
- [ ] Core user flow works end-to-end
- [ ] Review with human before proceeding
```

## Task Sizing Guidelines

| Size | Files | When to Break Down |
|------|-------|-------------------|
| **XS** | 1 | Never |
| **S** | 1-2 | Never |
| **M** | 3-5 | Rarely |
| **L** | 5-8 | Usually |
| **XL** | 8+ | Always |

**Break a task down when:**
- It would take more than one focused session
- Acceptance criteria need more than 3 bullet points
- It touches two independent subsystems
- The task title contains "and"

## Optional Persistent Output

- **Plan document:** `tasks/plan.md`
- **Task list:** `tasks/todo.md`

Reuse the existing canonical files. Do not create a new task directory or phase-specific plan when an in-session plan is sufficient.

## Planning Exit Criteria

- The current source and constraints were inspected before choosing a solution.
- Current authoritative guidance was researched where freshness could change the decision.
- Credible alternatives and trade-offs are explicit, with one recommended direction.
- Scope, assumptions, acceptance criteria, dependencies, risks, and open questions are clear.
- Verification is designed for later execution and no deep runtime validation was performed by default.
- No application code or implementation work was performed.
