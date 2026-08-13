# Phase 2–7 — Findings register (final)

> Audit date: 2026-08-13. Source code, manifests, lockfile, runtime configuration and tests are the source of truth. No real secret value is reproduced here.

## Status model

| Status | Meaning |
|---|---|
| `FIXED` | Repository change is complete and its targeted validation passed. |
| `RESOLVED` | Audit showed no repository change is required, or the original cause no longer exists. |
| `OPS_REQUIRED` | Repository-side remediation is complete; an external operations action remains. |
| `DECISION_REQUIRED` | Product/architecture behavior must be decided before implementation. |
| `DEFERRED` | Intentionally retained because deletion or migration is not proven safe in this phase. |

## Final summary

| Priority | Total | Final state |
|---|---:|---|
| P0 | 4 | 3 fixed/resolved; 1 repository fix complete with operations follow-up |
| P1 | 7 | 6 fixed; 1 product decision required |
| P2 | 11 | 9 fixed/resolved; 2 intentionally deferred |
| P3 | 2 | 1 resolved; 1 local workstation cleanup deferred |

There are no open repository implementation items from this plan. Remaining items have an explicit owner and completion condition below.

## P0 findings

| ID | Final status | Resolution / evidence | Remaining owner and action |
|---|---|---|---|
| `SEC-001` tracked Kong JWT signing material | `OPS_REQUIRED` | Tracked config is now a template; local/production renderers require environment input and pass `--check` without writing a file. Generated Kong configs are ignored. | **Operations/Security:** rotate the auth/Kong signing secret in every environment that may have used the old value, verify old tokens fail, then decide whether remote Git history must be rewritten. |
| `SEC-002` unauthenticated local filesystem traversal/read/write | `FIXED` | Canonical containment validation, database-backed asset state/expiry checks and local-provider gating added. Media suite passes 47 tests and build passes. | None. |
| `BLD-001` root gate blocked by incomplete install | `RESOLVED` | Workspace installation was repaired without migration; root build and test now pass. | None. |
| `BLD-002` Next server-action barrel build failure | `FIXED` | Removed invalid barrel directives/unused compatibility export while preserving action contracts. Web and root production builds pass. | None. |

## P1 findings

| ID | Final status | Resolution / evidence | Remaining owner and action |
|---|---|---|---|
| `AI-001` certificate gate depends on quiz sessions that no producer creates | `DECISION_REQUIRED` | Documented accurately; no AI feature was invented during cleanup. | **Product/Thesis owner:** choose one contract: make quiz optional/configurable, remove the gate, or approve a later quiz-session generation feature. Then add completion/certificate integration tests for the chosen behavior. |
| `TST-001` missing smoke config | `FIXED` | Added `vitest.smoke.config.ts`; discovery finds 9 integration tests. Runtime execution remains environment-dependent. | None for repository; runtime steps are in `06-validation-report.md`. |
| `DEP-001` notification tests relied on hoisting | `FIXED` | Notification declares Vitest directly; lock importer updated offline; 5 tests and build pass. | None. |
| `TST-002` misleading root test/lint coverage | `FIXED` | Community test task added; reports now state actual task counts and do not claim unconfigured suites. Root test runs 14 tasks. | None. |
| `TST-003` payment trust boundary lacked regression tests | `FIXED` | Added server-authoritative pricing, VNPay verification, idempotency, transaction/outbox and dedupe tests; 20 payment tests pass. | None. |
| `API-001` inconsistent health envelope | `FIXED` | Learning, community and Kong health responses use the documented `ApiResponse<T>` fields; service tests/builds pass. | Runtime smoke is documented as `NOT RUN` because Docker is unavailable. |
| `MED-001` raw local upload buffered an unbounded body | `FIXED` | Streaming write with 100 MB cumulative limit and partial-file cleanup; media regression suite passes. | None. |

## P2 findings

| ID | Final status | Resolution / evidence | Remaining owner and action |
|---|---|---|---|
| `WEB-001` 115 lint errors and 238 warnings | `FIXED` | Removed all blocking errors without disabling rules; root lint passes with 0 errors. The 238 warnings are recorded as non-blocking maintenance debt. | **Frontend maintainers:** reduce warnings incrementally when touching affected areas; do not turn the current warning count into a claimed zero-debt state. |
| `DEP-002` unused service dependencies | `FIXED` | Removed unused AI shared cache/logger and community/learning env-validator plus learning Zod; affected builds/tests pass. | None. |
| `DEP-003` duplicated/no-op cache wiring | `FIXED` | Removed unused media cache initialization and requirement. AI local cache/logger are runtime implementations and are intentionally retained. | None. |
| `DEP-004` unused shared exports | `FIXED` | Removed unused db-prisma client/config exports and legacy Express middleware factories from types; static search and consumer builds pass. | None. |
| `DEP-005` dependency version-spec drift | `RESOLVED` | Lockfile resolves compatible versions; no behavior or duplicate-major benefit justified churn. | None. |
| `KAF-001` course-local `FailedEvent` residue has no tracked writer | `DEFERRED` | Global DLQ writer/admin flow is owned by learning-service. Deleting the course schema/API would require an explicit database migration and operations compatibility decision. | **Platform/Database owner:** confirm no external course DLQ consumer or historical data, then create a separate migration/removal change if approved. |
| `DOC-001` README overstated AI integrations | `FIXED` | README now describes the partial session API and absent producer/provider/frontend integration. | None. |
| `DOC-002` placeholder screenshots | `FIXED` | Empty/TODO screenshot content removed. | None. |
| `DOC-003` plan showed the wrong response type | `FIXED` | Documentation matches shared `ApiResponse` (`code: number`, nullable data). | None. |
| `AST-001` unused public assets | `FIXED` | Six unreferenced starter/logo assets removed; web build renders all 55 static pages. | None. |
| `OPS-001` unclassified manual/operational scripts | `FIXED` | Added `scripts/README.md` with callers, prerequisites, side effects and manual-only/destructive classifications. | None. |

## P3 findings

| ID | Final status | Resolution / evidence | Remaining owner and action |
|---|---|---|---|
| `HYG-001` disk-only empty app and nested `node_modules` | `DEFERRED` | Neither path is tracked or part of the workspace. The execution environment rejected recursive deletion; this has no Git/build impact. | **Repository workstation owner:** manually remove `apps/admin-dashboard` if still empty and `apps/api-gateway/node_modules` after verifying the exact paths. Both are local-only artifacts. |
| `HYG-002` cosmetic caret/minor spec differences | `RESOLVED` | Locked major families are aligned; cosmetic manifest normalization would add churn without runtime benefit. | None. |

## Verified keeps

- Eight service-owned Prisma schemas/migration histories; no cross-service database access was found.
- Kong JWT boundary and injected identity headers for protected client traffic.
- `x-internal-secret` guards and caller headers for tracked `/internal/*` calls.
- Payment/enrollment transactional outbox, idempotency, retry chain and DLQ.
- Course cache read-model behavior and graceful fallback.
- `services/media-service/uploads/.gitkeep`.
- Operational Kong production renderer and deployment caller.

