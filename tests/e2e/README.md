# Core browser acceptance

The browser suites run through the real Web app and Kong-backed service boundaries. They do not mock owner APIs or write application rows directly.

Domain suites live in `creator/`, `admin/`, and `roadmap/`. Cross-domain journeys and historical suites remain at this level; shared helpers, Playwright configuration, and global setup also stay here. Both Playwright configurations discover the nested suites; `pnpm test:creator:ui` retains its explicit selection.

Start the normal runtime first:

```bash
pnpm dev:services
pnpm dev:web
```

`pnpm test:e2e` verifies that configured owner databases are development targets; it does not seed canonical data or reset runtime state. Prepare only the fixture required by a journey before running it. Set `E2E_SKIP_SEED=true` when supplying fixture IDs owned by a test or rehearsal. Development accounts may be synchronized separately with `pnpm dev:seed:accounts`; full development seeding and reset remain explicit operator commands and are never invoked by test startup.

Useful commands:

```bash
pnpm test:e2e
pnpm test:e2e -- tests/e2e/core-learning-journey.spec.ts
pnpm test:e2e -- tests/e2e/core-product-journeys.spec.ts
pnpm test:e2e -- tests/e2e/access-recovery.spec.ts
pnpm test:a11y
```

The suites cover the goal-to-next-action journey, role boundaries, course publishing, commerce/access recovery, support, certificate completion, responsive behavior and accessibility smoke checks.
