---
name: documentation-and-adrs
description: Records decisions and documentation. Use when making architectural decisions, changing public APIs, shipping features, or when you need to record context that future engineers and agents will need to understand the codebase.
---

# Documentation and ADRs

## Overview

Document decisions, not just code. The most valuable documentation captures the *why* — the context, constraints, and trade-offs that led to a decision.

## When to Use

- Making a significant architectural decision
- Choosing between competing approaches
- Adding or changing a public API
- Shipping a feature that changes user-facing behavior
- When you find yourself explaining the same thing repeatedly

## Architecture Decision Records (ADRs)

Store ADRs in `docs/decisions/` with sequential numbering.

### ADR Template

```markdown
# ADR-001: [Title]

## Status
Accepted | Superseded by ADR-XXX | Deprecated

## Date
YYYY-MM-DD

## Context
[Why this decision was needed. Key requirements and constraints.]

## Decision
[What was decided.]

## Alternatives Considered

### [Alternative A]
- Pros: [...]
- Cons: [...]
- Rejected: [Why]

### [Alternative B]
- Pros: [...]
- Cons: [...]
- Rejected: [Why]

## Consequences
[What happens as a result of this decision.]
```

### ADR Lifecycle

```
PROPOSED → ACCEPTED → (SUPERSEDED or DEPRECATED)
```

- **Don't delete old ADRs** — they capture historical context
- When a decision changes, write a NEW ADR that references and supersedes the old one

### When to Write an ADR

- Choosing a framework, library, or major dependency
- Designing a data model or database schema
- Selecting an authentication strategy
- Any decision that would be expensive to reverse

## Inline Documentation

### Comment the WHY, not the WHAT

```typescript
// BAD: Restates the code
// Increment counter by 1
counter += 1;

// GOOD: Explains non-obvious intent
// Rate limit uses a sliding window — reset counter at window boundary,
// not on a fixed schedule, to prevent burst attacks at window edges
if (now - windowStart > WINDOW_SIZE_MS) {
  counter = 0;
  windowStart = now;
}
```

### Document Known Gotchas

```typescript
/**
 * IMPORTANT: This function must be called before the first render.
 * See ADR-003 for the full design rationale.
 */
export function initializeTheme(theme: Theme): void {
  // ...
}
```

### What NOT to Comment

```typescript
// Don't comment self-explanatory code
// Don't leave TODO comments for things you should just do now
// Don't leave commented-out code (git has history)
```

## API Documentation

```typescript
/**
 * Creates a new task.
 *
 * @param input - Task creation data (title required, description optional)
 * @returns The created task with server-generated ID and timestamps
 * @throws {ValidationError} If title is empty or exceeds 200 characters
 */
export async function createTask(input: CreateTaskInput): Promise<Task> {
  // ...
}
```

## Red Flags

- Architectural decisions with no written rationale
- README that doesn't explain how to run the project
- Commented-out code instead of deletion
- TODO comments that have been there for weeks
- Documentation that restates the code instead of explaining intent
