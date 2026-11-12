# Developer scripts

Daily startup/seed/reset/test commands: [root README](../README.md#local-development). `dev:services` starts the dedicated local Course PostgreSQL plus existing Kong/Kafka and six owner services; it validates target configuration before Compose and verifies connectivity after containers start. `:bootstrap` performs database/migration/Prisma/shared build preparation. `dev:reset` is restricted to targets declaring `NODE_ENV=development`, keeps migration history and reseeds runtime fixtures.

`setup`, daily startup, bootstrap and E2E setup never seed or reset existing data. Seed/reset commands are explicit manual tools only. Canonical roadmap changes use incremental edits and the Course draft → review → publish workflow; the canonical importer is an explicit recovery tool, never a startup hook.

`scripts/seed/canonical-content.ts` defines canonical content; `canonical.ts` provisions definitions into owner services; `canonical-producer-contract.ts` validates exact producer/version bindings. Foundation ownership/history: [recovery contract](seed/foundation-recovery/README.md). E2E setup owns its fixtures: [browser guide](../tests/e2e/README.md).

Current operational and recovery scripts remain explicit manual tools; benchmark invocation needs its own approved scope. Product/evidence authority: [Master Plan](../docs/roadmap/MASTER-PRODUCT-PLAN.md#11-technical-invariants-evidence-và-authority-map).

After M5 §20, the only current M5 script entry point is `m5-final-verification.mjs`, restricted to `history` / `config` inspection (optional `live-config` through the running development gateway). Capability regression uses the Course owner tests. Generation, preparation, freeze, diagnosis, ENV mutation, cleanup and evidence-writing modes are historical; do not replay them or overwrite the recorded secret scan.

All other `scripts/m5-*` runners and `fixtures/m5-*` experiment artifacts are historical provenance, retained only for frozen hashes, evidence, replay guards or source/test/document references. They are not startup commands or a maintained benchmark suite. Exact families, pinning and current commands: [M5 tooling history](M5-HISTORY.md). This cleanup does not change M5 disposition or authorize another provider run.

Repository cleanup removed the retired bulk/Phase 7/Phase 22 seed workflows, Plan 2 fixture writers, database debug probes, four unpinned M5 v7 runners and obsolete Phase 2/7 metrics collectors. The active DLQ demo seed lives under `seed/`; Kong renderers and deployment tools live under `operations/`. Existing fixture data and frozen outcomes remain untouched. Use `metrics:learning` for the maintained Learning metrics CLI; canonical Roadmap data imports use `data/canonical/` directly.


Retired pre-M6 source/secret scanners, the Phase 23 provider runner and Phase 7.2 target checker were removed; their historical evidence remains. The baseline comparison helper is now `verification/pre-m6-history.mjs` (manual, never automatic). Phase 23 regression tests still use phase23-benchmark-core.ts and phase22-canonical-content.ts.
