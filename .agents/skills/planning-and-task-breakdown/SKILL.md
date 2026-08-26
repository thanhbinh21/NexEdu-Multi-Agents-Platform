---
name: planning-and-task-breakdown
description: Breaks work into ordered tasks. Use when you have a spec or clear requirements and need to break work into implementable tasks. Use when a task feels too large to start, when you need to estimate scope, or when parallel work is possible.
---

# Planning and Task Breakdown

## Overview

Decompose work into small, verifiable tasks with explicit acceptance criteria. Every task should be small enough to implement, test, and verify in a single focused session.

## When to Use

- You have a spec and need to break it into implementable units
- A task feels too large or vague to start
- Work needs to be parallelized
- You need to communicate scope to a human

## The Planning Process

### Step 1: Enter Plan Mode (Read-Only)

- Read the spec and relevant codebase sections
- Identify existing patterns and conventions
- Map dependencies between components
- **Do NOT write code during planning**

Default output: an in-session plan. Persist `tasks/plan.md` and `tasks/todo.md` only when the user asks for a durable handoff or the work genuinely spans sessions. Do not create phase-specific planning files for a one-off implementation or review.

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

**Verification:**
- [ ] Tests pass: pnpm test
- [ ] Build succeeds: pnpm build
- [ ] Manual check: [description]

**Dependencies:** [Task numbers, or "None"]

**Files likely touched:**
- `src/path/to/file.ts`

**Estimated scope:** [Small: 1-2 files | Medium: 3-5 files | Large: 5+ files]
```

### Step 5: Order and Checkpoint

Add explicit checkpoints every 2-3 tasks:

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
