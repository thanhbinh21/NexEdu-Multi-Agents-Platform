# Developer scripts

Unified developer, runtime, and deployment commands are documented in [root README](../README.md#local-development).

## Core Orchestration (`scripts/development/`)

- `dev-services.mjs`: Main launcher for NexEdu (`pnpm dev`: core Docker infra + 6 owner services + Web, without observability; `pnpm dev:all`: also starts OpenTelemetry, Prometheus, Jaeger, and Grafana). Supports `--bootstrap` (`pnpm dev:bootstrap`), `--only <target>` (`pnpm dev:only -- <target>`), `--built`, and `--ai-role=<role>`.
- `stop-dev.mjs`: Cross-platform shutdown (`pnpm stop`) that stops local service ports (`3000,3001,3002,3003,3004,3006,3007`) and Docker containers without removing data volumes.
- `health-check.mjs`: Unified runtime readiness check (`pnpm health`) inspecting Compose containers and HTTP `/readyz` across Web, Kong, all 6 owners, Prometheus, and Grafana.
- `prepare-dev.mjs` & `kill-dev-ports.mjs`: Fail-closed port conflict checks and Next.js `.next/dev` cache cleanup.
- `auth-process-runtime.mjs` & `auth-supervisor.mjs`: Auth `/livez` recovery supervisor and owned-process-tree cleanup.
- `warmup-neon-db.js`: Pre-warms Neon endpoints before migrations (excluding local `catalog-postgres`).

## Guards & Shared Environment (`scripts/`, `scripts/lib/`)

- `assert-development-env.mjs` & `with-development-database.mjs`: Verify approved owner database targets before migrations or DB commands; isolate `.env.migration.local` credentials from runtime processes.
- `lib/runtime-environment.mjs`: Enforces strict per-owner env isolation (`ownerCommandEnvironment`, `webRuntimeEnvironment`, `serviceOrchestrationEnvironment`).
- `prisma-postinstall.cjs` & `prisma-migrate-retry.js`: Windows Prisma generation lock recovery and migration retry wrappers.

## Operations & Schema Release (`scripts/operations/`)

- `render-kong-config.mjs`: Renders `kong.yml` into ignored `kong.local.yml` or `kong.production.yml` with `__KONG_JWT_SECRET__` and environment upstreams.
- `package-schema-release.mjs` & `release/runtime-role-grants.sql`: Builds and verifies deterministic six-owner schema release artifacts (`pnpm schema:release:package`, `pnpm schema:release:verify`).
- `deploy-lightsail.sh`: Intentionally fail-closed deployment gate until an authorized production migration entrypoint is executed.

## Seed & Verification (`scripts/seed/`, `scripts/verification/`)

- `db:seed`, `setup`, and `dev:bootstrap` never reset or wipe business data. Explicit manual tools (`seed:demo`, `seed:clean`, `seed:dlq-demo`) live under `scripts/seed/`.
- Historical M5 experiment artifacts (`m5-*`) and Phase 5 research helpers (`phase5-*`) are archived under `archive/` outside production Docker context.
