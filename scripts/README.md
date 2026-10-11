# Developer scripts

Daily startup/seed/reset/test commands: [root README](../README.md#local-development). `dev:services` starts the dedicated local Course PostgreSQL plus existing Kong/Kafka and six owner services; it validates target configuration before Compose and verifies connectivity after containers start. `:bootstrap` performs database/migration/Prisma/shared build preparation. `dev:reset` is restricted to targets declaring `NODE_ENV=development`, keeps migration history and reseeds runtime fixtures.

`setup`, daily startup, bootstrap and E2E setup never seed or reset existing data. Seed/reset commands are explicit manual tools only. Canonical roadmap changes use incremental edits and the Course draft → review → publish workflow; the canonical importer is an explicit recovery tool, never a startup hook.

`scripts/seed/canonical-content.ts` defines canonical content; `canonical.ts` provisions definitions into owner services; `canonical-producer-contract.ts` validates exact producer/version bindings. Foundation ownership/history: [recovery contract](seed/foundation-recovery/README.md). E2E setup owns its fixtures: [browser guide](../tests/e2e/README.md).

Historical `seed-phase*`/`verify-phase*` and benchmark scripts are explicit manual tools, not stage-opening authority. They remain unchanged; benchmark invocation needs its own approved scope. Product/evidence authority: [Master Roadmap](../docs/roadmap/MASTER-PRODUCT-ROADMAP.md#authority-map).

After M5 §20, the only current M5 script entry point is `m5-final-verification.mjs`, restricted to `history` / `config` inspection (optional `live-config` through the running development gateway). Capability regression uses the Course owner tests. Generation, preparation, freeze, diagnosis, ENV mutation, cleanup and evidence-writing modes are historical; do not replay them or overwrite the recorded secret scan.

All other `scripts/m5-*` runners and `fixtures/m5-*` experiment artifacts are historical provenance, retained only for frozen hashes, evidence, replay guards or source/test/document references. They are not startup commands or a maintained benchmark suite. Exact families, pinning and current commands: [M5 tooling history](M5-HISTORY.md). This cleanup does not change M5 disposition or authorize another provider run.
