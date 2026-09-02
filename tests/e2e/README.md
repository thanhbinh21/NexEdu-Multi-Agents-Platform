# Phase 7.1 browser gate

The suite runs through the real Web app and Kong-backed service boundary. It
does not mock owner APIs or write database rows directly.

Required setup:

1. Apply the existing service migrations to an approved development/pilot target.
2. Run `pnpm seed:phase7:pilot` against that target.
3. Start the existing services, Kong and Web app. Use `E2E_START_WEB=true` only
   when the service stack is already running and only the Web process should be
   started by Playwright.
4. Set `E2E_BASE_URL`, `E2E_PASSWORD`, and the role email/course ID overrides if
   the deterministic fixture identifiers are not used.

Commands:

```text
pnpm test:e2e
pnpm test:a11y
```

The accessibility gate fails on `serious` or `critical` axe violations. Manual
keyboard, focus order, 200% zoom and screen-reader checks remain required for
the critical journey matrix.
