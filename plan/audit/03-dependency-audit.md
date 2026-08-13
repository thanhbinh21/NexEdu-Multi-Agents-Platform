# Phase 2–4 — Dependency audit (final)

> Method: manifests, `pnpm-lock.yaml`, static imports/references, workspace builds and tests. No dependency-scanner package was added.

## Final decisions

| Area | Decision | Evidence |
|---|---|---|
| Notification Vitest | Direct `devDependency` added | Lock importer contains Vitest; notification has 5 passing tests. |
| Community test runner | Direct Vitest and real test task added | Health contract test executes from root Turbo test. |
| AI shared cache/logger | Removed | No source/runtime consumer; AI's own local implementations remain active. |
| Community/learning env-validator | Removed | No imports or bootstrap use; both services build and test. |
| Learning Zod | Removed | No source import; build and 5 tests pass. |
| Media shared cache | Removed | Bootstrap only initialized/closed it; no cache operations existed. Media validator no longer requires cache Redis. |
| db-prisma exports | Reduced to `withRetry` | Removed private unused client/config factory; package and consumers build. |
| types exports | Removed legacy Express middleware factories | No static consumers; retained response, user, order, payment and enrollment contracts. |
| Version-spec differences | Keep | Nest/Prisma major families and locked resolutions are aligned; normalization has no proven benefit. |
| Lockfile | Updated from manifests offline | `pnpm install --lockfile-only --offline --ignore-scripts` and offline link refresh completed without downloads/lifecycle scripts. |

## Final internal package graph

| Consumer | Direct internal packages retained |
|---|---|
| web-client | types |
| cache | logger |
| db-prisma | none |
| env-validator | none |
| kafka-client | none |
| logger | none |
| nestjs-common | logger, types |
| types | none |
| AI | nestjs-common, types |
| Auth | nestjs-common, db-prisma, env-validator, logger, types |
| Community | nestjs-common, logger, types |
| Course | nestjs-common, cache, db-prisma, env-validator, kafka-client, logger, types |
| Learning | nestjs-common, kafka-client, logger, types |
| Media | nestjs-common, env-validator, logger, types |
| Notification | nestjs-common, db-prisma, env-validator, kafka-client, logger, types |
| Payment | nestjs-common, env-validator, kafka-client, logger, types |

No shared package imports an app/service, and static search found no service importing another service's source or Prisma client.

## Validation

- Root build: 16/16 tasks pass.
- Root test: 14/14 tasks pass.
- Root lint: pass, 0 errors and 238 non-blocking warnings.
- Targeted AI, community, learning, media, notification and shared-package builds pass.
- No Prisma schema/migration was changed by dependency cleanup.

