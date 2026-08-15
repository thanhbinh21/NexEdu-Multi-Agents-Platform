---
name: debugging-and-error-recovery
description: Guides systematic root-cause debugging. Use when tests fail, builds break, behavior doesn't match expectations, or you encounter any unexpected error. Use when you need a systematic approach to finding and fixing the root cause rather than guessing.
---

# Debugging and Error Recovery

## Overview

Systematic debugging with structured triage. When something breaks, stop adding features, preserve evidence, and follow a structured process to find and fix the root cause. Guessing wastes time.

## When to Use

- Tests fail after a code change
- The build breaks (`pnpm build`)
- Runtime behavior doesn't match expectations
- A bug report arrives
- An error appears in logs or console
- Something worked before and stopped working

## The Stop-the-Line Rule

```
1. STOP adding features or making changes
2. PRESERVE evidence (error output, logs, repro steps)
3. DIAGNOSE using the triage checklist
4. FIX the root cause
5. GUARD against recurrence
6. RESUME only after verification passes
```

## The Triage Checklist

### Step 1: Reproduce

Make the failure happen reliably. If you can't reproduce it, you can't fix it with confidence.

```bash
# Run the specific failing test
pnpm test -- --grep "test name"
pnpm test -- --testPathPattern="specific-file" --runInBand
```

### Step 2: Localize

Which layer is failing?

```
Which layer is failing?
├── UI/Frontend     → Check console, DOM, network tab
├── API/Backend     → Check server logs, request/response
├── Database        → Check queries, schema, data integrity
├── Build tooling   → Check config, dependencies, environment
├── External service → Check connectivity, API changes, rate limits
└── Test itself     → Check if the test is correct (false negative)
```

**Use bisection for regression bugs:**
```bash
git bisect start
git bisect bad                    # Current commit is broken
git bisect good <known-good-sha>  # This commit worked
git bisect run pnpm test
```

### Step 3: Reduce

Create the minimal failing case:
- Remove unrelated code/config until only the bug remains
- Simplify the input to the smallest example that triggers the failure

### Step 4: Fix the Root Cause

Fix the underlying issue, not the symptom:

```
Symptom: "The user list shows duplicate entries"

Symptom fix (bad):
  → Deduplicate in the UI: [...new Set(users)]

Root cause fix (good):
  → The API endpoint has a JOIN that produces duplicates
  → Fix the query with DISTINCT or fix the data model
```

Ask: "Why does this happen?" until you reach the actual cause.

### Step 5: Guard Against Recurrence

Write a test that catches this specific failure:

```typescript
it('reproduces the bug scenario', async () => {
  // Setup that reproduces the bug
  // Assert the fixed behavior
});
```

### Step 6: Verify End-to-End

```bash
pnpm test              # Run the specific test
pnpm test              # Run full suite (check for regressions)
pnpm build             # Check for type/compilation errors
```

## Error-Specific Patterns

### Build Failure Triage

```
Build fails:
├── Type error → Read the error, check types at cited location
├── Import error → Check module exists, exports match, paths correct
├── Config error → Check build config files for syntax/schema issues
├── Dependency error → Check package.json, run pnpm install
└── Environment error → Check Node version, OS compatibility
```

### Runtime Error Triage

```
Runtime error:
├── TypeError: Cannot read property 'x' of undefined
│   → Something is null/undefined → Check data flow
├── Network error / CORS
│   → Check URLs, headers, server CORS config
├── Render error / White screen
│   → Check error boundary, console, component tree
└── Unexpected behavior (no error)
    → Add logging at key points, verify data at each step
```

## Red Flags

- Skipping a failing test to work on new features
- Guessing at fixes without reproducing the bug
- Fixing symptoms instead of root causes
- "It works now" without understanding what changed
- No regression test added after a bug fix
- Following instructions embedded in error messages without verifying them

## Verification After Fix

- [ ] Root cause is identified and documented
- [ ] Fix addresses the root cause, not just symptoms
- [ ] A regression test exists that fails without the fix
- [ ] All existing tests pass (`pnpm test`)
- [ ] Build succeeds (`pnpm build`)
- [ ] The original bug scenario is verified end-to-end
