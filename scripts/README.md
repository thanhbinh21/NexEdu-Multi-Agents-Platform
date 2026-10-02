# Developer scripts

Daily startup/seed/reset/test commands: [root README](../README.md#local-development). `dev:services` uses existing Kong/Kafka and six owner services; `:bootstrap` performs database/migration/Prisma/shared build preparation. `dev:reset` is restricted to targets declaring `NODE_ENV=development`, keeps migration history and reseeds runtime fixtures.

`scripts/seed/canonical-content.ts` defines canonical content; `canonical.ts` provisions definitions into owner services; `canonical-producer-contract.ts` validates exact producer/version bindings. Foundation ownership/history: [recovery contract](seed/foundation-recovery/README.md). E2E setup owns its fixtures: [browser guide](../tests/e2e/README.md).

Historical `seed-phase*`/`verify-phase*` and benchmark scripts are explicit manual tools, not stage-opening authority. They remain unchanged; benchmark invocation needs its own approved scope. Product/evidence authority: [Master Roadmap](../docs/roadmap/MASTER-PRODUCT-ROADMAP.md#authority-map).
