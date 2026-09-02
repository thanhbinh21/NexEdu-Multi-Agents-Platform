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

### Step 1: Inspect and Frame the Problem (Read-Only)

- Read the spec, relevant source, configuration, tests, and history needed to understand current behavior.
- Identify the concrete problem, constraints, existing patterns, contracts, assumptions, and unknowns.
- Do not write application code, modify runtime configuration, or silently continue into implementation.

### Step 2: Research and Compare Options

- Research current official documentation, standards, or primary technical sources when freshness could change the decision.
- Compare credible options on compatibility, complexity, migration cost, operations, security, performance, and reversibility as applicable.
- Separate repository facts, external facts, assumptions, and inferences.
- Recommend one direction and explain why it fits this repository.

### Step 3: Define Outcomes and Risks

- State scope and non-goals.
- Define observable acceptance criteria.
- Record dependencies, decision-critical assumptions, open questions, risks, mitigations, and rollback or compatibility concerns.

### Step 4: Order Small Vertical Tasks

- Map dependencies and prefer coherent vertical slices.
- Give each task a purpose, likely files or boundaries, dependencies, acceptance criteria, and planned verification.
- Verification entries are for the later implementation/verification phase, not commands to execute during planning.

Default output is an in-session plan. Persist `tasks/plan.md` and `tasks/todo.md` only when requested or genuinely needed for cross-session handoff.

### Runtime and Validation Budget

Do not run build, test, lint, smoke, E2E, browser automation, servers, Docker, Kafka, databases, migrations, seeds, or load tests during planning by default. A lightweight read-only check is allowed only when source inspection cannot resolve a decision-critical assumption; state why it is proportionate.

### Step 2: Identify the Dependency Graph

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

### Step 3: Slice Vertically (Preferred)

Build one complete feature path at a time, not horizontal layers:

**Good (vertical slicing):**
```
Task 1: User can create an account (schema + API + UI)
Task 2: User can log in (auth schema + API + UI)
Task 3: User can create a task (task schema + API + UI)
```

### Step 4: Write Tasks

```markdown
## Task [N]: [Short descriptive title]

**Description:** One paragraph explaining what this task accomplishes.

**Acceptance criteria:**
- [ ] [Specific, testable condition]

**Planned verification (implementation/verification phase):**
- [ ] Focused tests: [scope/command]
- [ ] Build or typecheck: [scope/command, if relevant]
- [ ] Runtime/manual check: [only when behavior requires it]

**Dependencies:** [Task numbers, or "None"]

**Files likely touched:**
- `src/path/to/file.ts`

**Estimated scope:** [Small: 1-2 files | Medium: 3-5 files | Large: 5+ files]
```

### Step 5: Order and Checkpoint

Describe checkpoints for the later implementation phase every 2-3 tasks; do not execute them while planning:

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

Do not create `tasks/` or planning artifacts for a one-off plan. Reuse the canonical files only for a requested or genuinely cross-session handoff.

## Planning Exit Criteria

- Source and constraints were inspected before selecting a solution.
- Current authoritative guidance was researched where freshness matters.
- Alternatives, trade-offs, and one recommended direction are explicit.
- Scope, assumptions, acceptance criteria, dependencies, risks, and open questions are clear.
- Deep verification is planned for later and was not run by default.
- No application code or implementation work was performed.
