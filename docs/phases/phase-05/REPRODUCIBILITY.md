# Phase 5 — Reproducibility Gate

P5-01 uses the repository-declared baseline: Node `v24` from `.nvmrc` and pnpm
`8.15.0` from `package.json`. The gate is read-only and does not install packages,
run Prisma, connect to a database, or load `.env`.

## Local check

Use the repository's normal commands from a shell running the Node version in
`.nvmrc`:

```bash
node --version
pnpm --version
```

Node 24.x is the repository baseline in `.nvmrc`; `package.json` requires Node `^24.0.0`.
Record any mismatch rather than changing the machine toolchain as a workaround. Keep the existing
repository `node_modules`; run install only when the normal dependency checks
require it.

## Clean runner matrix

```bash
pnpm install --frozen-lockfile
pnpm research:migration:empty
pnpm prisma:generate:all
pnpm test:architecture
pnpm build
pnpm test
pnpm lint
```

## Phase 5 disposable evidence commands

The repository now exposes bounded audit entrypoints:

```bash
pnpm research:migration:empty
pnpm research:capture:runtime
pnpm research:manifest
```

`research:migration:empty` creates one loopback-only, run-labelled
`postgres:16-alpine` container, creates isolated Payment/Learning/Course/ops
databases, runs each owner migration/status/validate/generate flow, checks the
Learning `failed_events` predecessor, and tears down only the matching label.
It also runs a read-only migration-history diff against a disposable shadow
database. Its JSON report includes a SHA-256 `reportChecksum` and is
asserted not to contain the disposable credential. It never uses the repository
`.env` database URLs.

`research:capture:runtime` is intentionally not a fixture generator. It accepts
only a local ops/evidence database and a real correlation ID, refuses remote
hosts, and fails when the required event pair or journey projection is absent.
The service/Kafka journey must be executed first; the CLI then emits bounded
facts with typed provenance, payload/projection checksums and derived freshness.
It is explicitly observation-only and does not claim fixture setup or cleanup.

`research:manifest` asserts a clean worktree, records the source SHA, lockfile
checksum, OS, Node, pnpm and Prisma versions, and is expected to fail on an
uncommitted audit worktree. `PHASE5_ALLOW_DIRTY=true` is for local inspection
only and is not a freeze artifact.

Migration status is a read-only check. Migration deploy is allowed only after
the exact target is verified as local development or disposable under P5-02/P5-03.

Migration, backfill, rollback, and Kafka verification require a verified
local/disposable PostgreSQL and the existing Kafka runtime. The empty-chain
runner creates only a transient PostgreSQL container; no separate long-lived
Phase 5 environment is created. Do not deploy to an unverified shared/production database; if no disposable target is available, record the affected
gates as `BLOCKED` and report the exact dependency.
