---
name: spec-driven-development
description: Creates specs before coding. Use when starting a new project, feature, or significant change and no specification exists yet. Use when requirements are unclear, ambiguous, or only exist as a vague idea.
---

# Spec-Driven Development

## Overview

Write a structured specification before writing any code. The spec is the shared source of truth between you and the human engineer — it defines what we're building, why, and how we'll know it's done. Code without a spec is guessing.

## When to Use

- Starting a new project or feature
- Requirements are ambiguous or incomplete
- The change touches multiple files or modules
- You're about to make an architectural decision
- The task would take more than 30 minutes to implement

**When NOT to use:** Single-line fixes, typo corrections, or changes where requirements are unambiguous and self-contained.

## The Gated Workflow

```
SPECIFY ──→ PLAN ──→ TASKS ──→ IMPLEMENT
   │          │        │          │
   ▼          ▼        ▼          ▼
 Human      Human    Human      Human
 reviews    reviews  reviews    reviews
```

### Phase 1: Specify

Surface assumptions immediately. Before writing any spec content, list what you're assuming:

```
ASSUMPTIONS I'M MAKING:
1. [assumption]
2. [assumption]
→ Correct me now or I'll proceed with these.
```

**Spec template:**

```markdown
# Spec: [Project/Feature Name]

## Objective
[What we're building and why. User stories or acceptance criteria.]

## Tech Stack
[Framework, language, key dependencies with versions]

## Commands
[Build, test, lint, dev — full commands]

## Project Structure
[Directory layout with descriptions]

## Code Style
[Example snippet + key conventions]

## Testing Strategy
[Framework, test locations, coverage requirements, test levels]

## Boundaries
- Always: [...]
- Ask first: [...]
- Never: [...]

## Success Criteria
[How we'll know this is done — specific, testable conditions]

## Open Questions
[Anything unresolved that needs human input]
```

### Phase 2: Plan

Apply `planning-and-task-breakdown` in read-only mode. Inspect the current source, research relevant modern approaches, compare trade-offs, and define acceptance criteria and risks. Use an in-session plan by default; save `tasks/plan.md` and `tasks/todo.md` only for a requested or genuinely cross-session handoff.

### Phase 3: Tasks

Each task has explicit acceptance criteria and verification step. No task should touch more than ~5 files.

### Phase 4: Implement

This phase begins only when the user asks to implement or approves proceeding. Execute tasks one at a time following `incremental-implementation` and `test-driven-development`.

Planning/specification does not run deep verification. Record the intended tests, builds, runtime checks, and rollout evidence for the later implementation/verification phase; use only lightweight read-only checks when a decision-critical assumption cannot otherwise be resolved.

## Keeping the Spec Alive

- **Update when decisions change**
- **Update when scope changes**
- **Commit the spec**
- **Reference the spec in PRs**

## Verification

Before proceeding to implementation, confirm:

- [ ] The spec covers all six core areas
- [ ] The human has reviewed and approved the spec
- [ ] Success criteria are specific and testable
- [ ] Boundaries (Always/Ask First/Never) are defined
- [ ] The spec is saved to a file in the repository
