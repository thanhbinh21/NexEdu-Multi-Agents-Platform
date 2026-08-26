# Phase 5 — Reproducibility Gate

P5-01 uses the repository-declared baseline: Node `v20` from `.nvmrc` and pnpm
`8.15.0` from `package.json`. The gate is read-only and does not install packages,
run Prisma, connect to a database, or load `.env`.

## Local check

Use the repository's normal commands from a shell running the Node version in
`.nvmrc`:

```bash
node --version
pnpm --version
```

Node 20.x is the repository baseline in `.nvmrc`; `package.json` currently accepts Node `>=18`.
Record any mismatch rather than changing the machine toolchain as a workaround. Keep the existing
repository `node_modules`; run install only when the normal dependency checks
require it.

## Clean runner matrix

```bash
pnpm install --frozen-lockfile
pnpm prisma:generate:all
pnpm test:architecture
pnpm build
pnpm test
pnpm lint
```

Migration status is a read-only check. Migration deploy is allowed only after
the exact target is verified as local development or disposable under P5-02/P5-03.

Migration, backfill, rollback, and Kafka verification require an already
verified local/disposable PostgreSQL and the existing Kafka runtime. This repository does not create a separate one
for Phase 5. Do not deploy to an unverified shared/production database; if no disposable target is available, record the affected
gates as `BLOCKED` and report the exact dependency.
