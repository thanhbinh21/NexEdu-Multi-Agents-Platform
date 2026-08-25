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

The current checkout requires Node 20.x and pnpm 8.15.0. Keep the existing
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

The database migration commands are intentionally not part of this gate. They
require a separately approved disposable PostgreSQL target under P5-02/P5-03.

Migration, backfill, rollback, and Kafka verification require an already
approved local PostgreSQL/Kafka runtime. This repository does not create one
for Phase 5. Do not point commands at the repository `.env` or a shared/
production database; if no approved runtime is available, record the affected
gates as `BLOCKED` and report the exact dependency.
