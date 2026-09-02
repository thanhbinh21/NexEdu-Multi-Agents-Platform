---
name: incremental-implementation
description: Delivers changes incrementally. Use when implementing any feature or change that touches more than one file. Use when you're about to write a large amount of code at once, or when a task feels too big to land in one step.
---

# Incremental Implementation

## Overview

Build in thin vertical slices — implement one piece, test it, verify it, then expand. Each increment leaves the system in a working, testable state.

## When to Use

- Implementing any multi-file change
- Building a new feature from a task breakdown
- Refactoring existing code
- Any time you're tempted to write more than ~100 lines before testing

## The Increment Cycle

```
┌──────────────────────────────────────┐
│                                      │
│   Implement ──→ Test ──→ Verify ──┐  │
│       ▲                           │  │
│       └───── Commit ◄─────────────┘  │
│              │                       │
│              ▼                       │
│          Next slice                  │
│                                      │
└──────────────────────────────────────┘
```

For each slice:
1. **Implement** the smallest complete piece
2. **Test** — run the narrowest relevant test
3. **Verify** — run the smallest build/runtime check that proves the slice
4. **Checkpoint** — inspect the diff; commit only when the user explicitly requests it
5. **Move to the next slice**

## Implementation Rules

### Rule 0: Simplicity First

Before writing any code, ask: "What is the simplest thing that could work?"

```
SIMPLICITY CHECK:
✗ Generic EventBus with middleware pipeline for one notification
✓ Simple function call

✗ Config-driven form builder for three forms
✓ Three form components
```

### Rule 0.5: Scope Discipline

Touch only what the task requires. If you notice something worth improving outside your task scope, note it — don't fix it:

```
NOTICED BUT NOT TOUCHING:
- src/utils/format.ts has an unused import (unrelated)
→ Want me to create tasks for these?
```

### Rule 1: One Thing at a Time

Each increment changes one logical thing. Don't mix concerns.

### Rule 2: Keep It Compilable

After each increment, the affected package must remain testable. Run broader package/workspace gates only when change risk or observed failures justify them.

### Rule 2.5: Reuse Existing Runtime

Use the repository's existing development/test environment, services, databases, package scripts, and toolchain for each increment. Create a disposable resource only when isolation, clean-state, or reproducibility is required and the existing environment cannot provide sufficient evidence; state the reason and keep cleanup explicit. Do not create new infrastructure for ordinary tests.

### Rule 3: Feature Flags for Incomplete Features

```typescript
const ENABLE_FEATURE = process.env.FEATURE_X === 'true';
if (ENABLE_FEATURE) { /* new code */ }
```

### Rule 4: Safe Defaults

New code should default to safe, conservative behavior.

### Rule 5: Rollback-Friendly

Each increment should be independently revertable.

## Increment Checklist

After each increment:

- [ ] The change does one thing and does it completely
- [ ] The narrowest relevant tests pass
- [ ] A package/service build or broader gate ran only when risk justifies it
- [ ] The new functionality works as expected
- [ ] The diff is reviewable; no automatic commit was made

## Red Flags

- More than 100 lines of code written without running tests
- Multiple unrelated changes in a single increment
- "Let me just quickly add this too" scope expansion
- Skipping the test/verify step to move faster
- Build or tests broken between increments
- Large uncommitted changes accumulating
