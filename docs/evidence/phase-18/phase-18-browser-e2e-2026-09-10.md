# Phase 18 — Browser acceptance smoke

**Date:** 2026-09-10  
**Status:** `PARTIAL — base runtime/accessibility scenarios passed`  
**Environment:** Web development server through Kong, Auth/Learning owner services and Neon development

## Command

```text
pnpm exec playwright test tests/e2e/phase18-acceptance.spec.ts --config=tests/e2e/playwright.config.ts --workers=1 --reporter=line
```

Result: **4 passed**.

## Scenarios covered

1. Learner dashboard and authenticated observation heartbeat.
2. Approved Creator reviewer queue authorization and reviewer-effort heartbeat.
3. Cross-user forged `goalPlanId` rejected with HTTP 403.
4. Responsive technology surface at a 375px viewport.

The suite now defaults to the canonical approved development Creator fixture
`phase16a-creator-20260907@example.test`; an `E2E_INSTRUCTOR_EMAIL` override is
still supported for other environments. The retired Instructor email was removed
from the default so the test does not silently depend on the old role model.

> Current correction: this artifact records the original 4-scenario smoke run. The same suite later passed 5/5 after the revoked-access scenario was added; see [`phase-18-authenticated-access-recovery-2026-09-10.md`](./phase-18-authenticated-access-recovery-2026-09-10.md).

## Boundary

This is a real Web → Kong → service smoke and accessibility/responsive check. It
does not yet cover the complete R5 matrix: revoked access, published-version
change, offline mutation recovery, double-submit replay, and correction/conflict
journeys still need dedicated UI artifacts before Phase 16/18 can be called
fully accepted.
