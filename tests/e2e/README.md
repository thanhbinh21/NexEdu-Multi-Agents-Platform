# Core browser acceptance

The browser suites run through the real Web app and Kong-backed service boundaries. They do not mock owner APIs or write application rows directly.

Start the normal runtime first:

```bash
pnpm dev:services
pnpm dev:web
```

`pnpm test:e2e` prepares canonical and development data automatically through the E2E global setup. It uses only the development target and resets the deterministic runtime state needed by the suite. You can skip that setup only when a test explicitly owns another fixture (`E2E_SKIP_SEED=true`).

Useful commands:

```bash
pnpm test:e2e
pnpm test:e2e -- tests/e2e/core-learning-journey.spec.ts
pnpm test:e2e -- tests/e2e/core-product-journeys.spec.ts
pnpm test:e2e -- tests/e2e/access-recovery.spec.ts
pnpm test:a11y
```

The suites cover the goal-to-next-action journey, role boundaries, course publishing, commerce/access recovery, support, certificate completion, responsive behavior and accessibility smoke checks.
