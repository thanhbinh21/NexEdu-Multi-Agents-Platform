# Scripts runbook

Review the target environment and use placeholder/example configuration only in documentation. Scripts that mutate data, deploy or delete local artifacts are manual-only. Runtime work is sequential: start only the required scope, verify it, then clean it up before the next process.

## Development helpers

| Script | Called by | Side effects / prerequisites |
|---|---|---|
| `prepare-dev.mjs` | `pnpm prepare:dev`, root dev commands | Frees configured development ports and clears a stale Next lock. Use `--scope web|services|ops-evidence|all` to terminate only matching local processes. |
| `kill-dev-ports.mjs` | `pnpm dev:kill-ports` | Terminates application processes on fixed development ports; leaves Docker-owned Kong ports 8000/8001 running. |
| `kill-dev-ports.ps1` | Manual Windows fallback | Same class of local process termination; verify ports first. |
| `render-kong-config.mjs` | `pnpm docker:up`, production wrapper | Renders ignored Kong config from environment. `--check` validates without writing. Never commit rendered output. |
| `docker compose` | `pnpm docker:up`, `pnpm docker:down`, `pnpm docker:health` | Default local infrastructure is Kafka KRaft + Kong only; stop the Compose project when the scenario ends. |
| `warmup-neon-db.js` | `pnpm warmup:db`, `pnpm setup:db` | Opens database connections; requires configured service database URLs. |
| `prisma-postinstall.cjs` | Service build/install scripts | Copies an existing generated Prisma client to service output; does not migrate data. |

## Operations/deployment

| Script | Called by | Safety notes |
|---|---|---|
| `render-kong-production.sh` | production compose/deploy | Requires production environment values; writes ignored rendered config. Run in deployment environment. |
| `deploy-lightsail.sh` | `pnpm deploy:lightsail` | External deployment mutation; review host/config and rollback procedure before use. |
| `prisma-migrate-retry.js` | service migration workflows | Applies pending migrations with retry. Database-mutating; requires explicit migration authorization. |

## Data-mutating/manual scripts

| Script | Invocation | Safety notes |
|---|---|---|
| `seed-all.ts` | `pnpm seed` | Creates/replaces demo-domain data and is not safe for production. Requires explicit seed authorization. |
| `seed-phase7-pilot.ts` | `pnpm seed:phase7:pilot` | Idempotently upserts the small Phase 7.1 browser/metrics fixture set. Use only with approved development/pilot databases; never prints credentials. |
| `seed-dlq-demo.ts` | `pnpm seed:dlq-demo` | Writes learning DLQ demo records. Use only in an approved demo/test database. |
| `collect-phase7-metrics.ts` | `pnpm --filter @lms/learning-service metrics:phase7 [-- --from=<ISO> --to=<ISO>]` | Emits server-owned activation, first-practice, completion and retention snapshots for a bounded, reproducible cohort window. |
| `test-cache.mjs` | Manual | Connects to configured cache and may write test keys; requires a local/test stack. |
| `test-course-publish-flow.ts` | Manual | Exercises a course workflow and can mutate data; requires approved demo accounts/services. |
| `test-learning-flow.ts` | Manual | Exercises enrollment/progress data; requires approved demo accounts/services. |
| `clean-node-modules.ps1` | Manual only | Recursively deletes dependency folders under its intended workspace. Verify the resolved repository path and close running processes first; reinstall is the recovery path. |

The audit did not execute deploy, migration, seed, data-flow or recursive-cleanup scripts.

