---
name: test-driven-development
description: Drives development with tests. Use when implementing any logic, fixing any bug, or changing any behavior. Use when you need to prove that code works, when a bug report arrives, or when you're about to modify existing functionality.
---

# Test-Driven Development

## Overview

Write a failing test before writing the code that makes it pass. For bug fixes, reproduce the bug with a test before attempting a fix. Tests are proof — "seems right" is not done.

## When to Use

- Implementing any new logic or behavior
- Fixing any bug (the Prove-It Pattern)
- Modifying existing functionality
- Adding edge case handling

## Discover the Stack First

Before writing the first test, discover how *this* repository tests:

- **Language and build system** — `package.json`, `pom.xml`, `pyproject.toml`
- **Test framework and configuration**
- **Existing conventions** — where tests live, how files are named

Keep new tests in the package's separate `test/` tree and mirror the domain. Use the repository's real production path and existing development/test runtime first. Create a disposable resource only when isolation, clean-state, or reproducibility is required and the existing environment cannot prove the behavior; state that gap before creating it. Do not create a feature/phase-specific harness, server, database, toolchain, or dependency tree for ordinary tests. Mock only unavailable external boundaries, and keep those doubles in `test/`.

This repo uses: `pnpm test`, `pnpm build`, `pnpm lint`

## The TDD Cycle

```
    RED                GREEN              REFACTOR
 Write a test    Write minimal code    Clean up the
 that fails  ──→  to make it pass  ──→  implementation  ──→  (repeat)
```

### Step 1: RED — Write a Failing Test

Write the test first. It MUST fail. A test that passes immediately proves nothing.

### Step 2: GREEN — Make It Pass

Write the MINIMUM code to make the test pass. Don't over-engineer.

### Step 3: REFACTOR — Clean Up

With tests green, improve the code without changing behavior.

## The Prove-It Pattern (Bug Fixes)

```
Bug report arrives
       │
       ▼
  Write a test that demonstrates the bug
       │
       ▼
  Test FAILS (confirming the bug exists)
       │
       ▼
  Implement the fix
       │
       ▼
  Test PASSES (proving the fix works)
       │
       ▼
  Run the narrowest regression suite, then broaden only when risk warrants it
```

## The Test Pyramid

```
          ╱╲
         ╱  ╲         E2E Tests (~5%)
        ╱────╲
       ╱      ╲       Integration Tests (~15%)
      ╱────────╲
     ╱          ╲     Unit Tests (~80%)
    ╱────────────╲
```

## Writing Good Tests

### Test State, Not Interactions
Assert on the *outcome* of an operation, not on which methods were called internally.

### DAMP Over DRY in Tests
Tests should read like a specification — each test tells a complete story.

### Use the Arrange-Act-Assert Pattern

```typescript
it('description', () => {
  // Arrange: Set up the test scenario
  // Act: Perform the action being tested
  // Assert: Verify the outcome
});
```

### One Assertion Per Concept

### Name Tests Descriptively

```typescript
describe('TaskService.completeTask', () => {
  it('sets status to completed and records timestamp', ...);
  it('throws NotFoundError for non-existent task', ...);
});
```

## Test Anti-Patterns to Avoid

| Anti-Pattern | Problem | Fix |
|---|---|---|
| Testing implementation details | Tests break when refactoring | Test inputs and outputs |
| Flaky tests | Erode trust | Use deterministic assertions |
| No test isolation | Tests fail together | Each test sets up its own state |
| Mocking everything | Tests pass but production breaks | Prefer real implementations |
