# Backend Refactoring Execution State

**Scope:** RF-P0-01 architecture/ownership and feature-disposition lock
**Branch:** `refactor/nexedu-backend-modularization-20261108`
**Baseline HEAD:** `e8014dfd0e3e92cb548e92797923c706e33f9767`
**Checkpoint commit:** resolve with `git log -1 --format=%H -- docs/refactoring/EXECUTION-STATE.md`; the containing commit records this checkpoint without a circular self-hash. Use `git rev-parse HEAD` for current HEAD.
**Status:** RF-P0-01 documentation WP complete; reviewer findings applied. Overall Phase 0 remains **PARTIAL** because RF-P0-02 must freeze D0-7 rename inventory before the rename WP.

## P0 checkpoint

| Deliverable | State | Location / boundary |
|---|---|---|
| D0-1 ownership matrix | Draft complete | [SERVICE-OWNERSHIP.md](../architecture/SERVICE-OWNERSHIP.md), grounded in seven current `src/app.module.ts` composition roots |
| D0-2 target module maps | Draft complete | [SERVICE-OWNERSHIP.md](../architecture/SERVICE-OWNERSHIP.md), planned Course→Catalog and Learning maps; not implemented |
| D0-3 feature disposition | Draft complete | [FEATURE-DISPOSITION-REGISTER.md](../architecture/FEATURE-DISPOSITION-REGISTER.md); structural refactor authorization does not approve blanket removal |
| D0-4 critical contracts | Draft complete | [FEATURE-DISPOSITION-REGISTER.md](../architecture/FEATURE-DISPOSITION-REGISTER.md); routes, responses, ownership, events, data and recovery invariants frozen |
| D0-5 standards v0.1 + root link | Draft complete | [BACKEND-ARCHITECTURE-STANDARDS.md](../architecture/BACKEND-ARCHITECTURE-STANDARDS.md), root `AGENTS.md` |
| D0-6 risk and rollback policy | Draft complete | Standards and disposition register: source-only scoped revert; data/schema changes are separate and not in this scope |
| D0-7 rename reference map | Partial | Preliminary paths below; RF-P0-02 must classify/freeze active caller/config hits before rename |

### Rename reference map (preliminary literal search)

Current tree: `services/course-service/`; target tree: `services/catalog-service/`. These search hits still require active/historical classification in RF-P0-02:

- Workspace, lock and gateway: `package.json`, `pnpm-lock.yaml`, `kong.yml`.
- Service/runtime config: `services/course-service/package.json`, `services/course-service/.env.example`, `services/payment-service/.env.example`, `scripts/dev-services.mjs`, `scripts/render-kong-config.mjs`, `scripts/lib/development-targets.mjs`.
- Active owner callers/configuration: `services/ai-service/src/integrations/course/course-public.client.ts`, `services/ai-service/src/transcription/ai-transcription.service.ts`, `services/learning-service/src/lib/course-client.ts`, `services/learning-service/src/lib/kafka-consumer.ts`, `services/payment-service/src/order/order.controller.ts`, `services/payment-service/src/reconciliation/reconciliation.service.ts`, `services/notification-service/src/notification/notification.controller.ts`.
- Tests and browser journey: `tests/tooling/development-targets.test.ts`, `tests/tooling/development-startup-safety.test.ts`, `tests/tooling/deployment-runtime-contract.test.ts`, `tests/e2e/creator/creator-learning-path-workflow.spec.ts`, plus current tests under `services/course-service/test/`.
- Course-owned runtime entry and clients: `services/course-service/src/app.module.ts`, `src/main.ts`, `src/lib/`, `src/internal/`, `src/health/`, and registered feature modules under `services/course-service/src/`.
- Historical phase scripts, fixtures and docs also contain the old identifier; classify by active runtime use before editing. Do not mass-replace historical references.

The rename is a source/config move only: preserve the seven-owner count, Course domain identifiers, `/api/courses`, response/status behavior, database/schema and migrations, IDs, events/payloads, Redis keys, and caller authorization. Before move, repeat a repository-wide path/environment/caller search and review its full results. Rename acceptance is one active source tree, all active workspace/runtime references resolved, focused source-path checks green, and rollback by scoped revert. No DB operation or generated-code rewrite is part of the rename.

## CI and available guard evidence

- No `.github/workflows` directory is present in this checkout; no repository architecture CI gate is recorded here.
- Root `package.json` exposes `test:architecture` as `vitest run tests/architecture tests/seed tests/tooling`. Existing relevant guard is `tests/architecture/service-database-isolation.test.ts`.
- Manager-reported fresh baseline at source HEAD `e8014df`: `pnpm.cmd exec vitest run tests/architecture` exited 0 (3 files, 5 tests passed, 0 skipped), Node v24.11.1, Vitest 4.1.5. This is a source-only static guard baseline, not DB/runtime evidence.
- No test was run for this documentation WP. The next P1 guard should extend the existing isolation test narrowly; do not add database/runtime dependencies.

## Ordered authorized work

1. **RF-P1-01A — Static protective guard:** extend `tests/architecture/service-database-isolation.test.ts` to reject literal cross-owner Prisma imports. This check covers import paths only; it does not claim to detect client construction. Acceptance: focused architecture checks pass; no DB/runtime/fixture mutation. Do not broaden the check in this WP.
2. **RF-P0-02 — Freeze D0-7 rename inventory:** classify the complete repository path/config/caller scan as active or historical and approve the exact source-only move set. This is required immediately before rename; no rename until it is complete.
3. **P2 — Rename, then Catalog (`RF-NAME-01`, `RF-C-*`):** move `services/course-service/` to `services/catalog-service/`, resolve the approved active path set and verify one active owner tree; then make small Catalog slices for Course/curriculum, publishing, Creator Course/Skill/Path, canonical catalog/discovery, and worker/Prisma boundaries. Preserve Course identifiers/contracts/data. Removal requires caller/history gates; no table drops.
4. **P3 — Learning (`RF-L-*`):** modularize enrollment, progress/evidence, assessment/grading, completion/certificates, roadmap/knowledge, and AgentOwner in small WPs. Preserve pinned versions, append-only evidence, deterministic decisions, owner fences/receipts, and replay/recovery semantics. Data/schema removal is separate and gated.

P1 includes the protective guard and scoped Nest/Prisma/worker lifecycle foundations. The source plan places the rename at P1.0, Catalog at Phase 2, and Learning at Phase 3; this authorization sequences foundations first, rename then Catalog as P2, and Learning as P3. This changes execution order only. P4–P8 are outside the authorized scope.

## Risk and rollback register

| Risk | Control / gate | Rollback |
|---|---|---|
| Unrelated dirty/untracked user data staged with a WP | Inspect status; stage only explicitly reviewed task paths; preserve current deletion/settings/audit inputs | Unstage only task paths if needed; no cleanup/reset of unrelated paths |
| Rename misses a runtime reference or starts a duplicate Course owner | RF-P0-02 complete scan; P2 verifies a single active tree/process and all active workspace/runtime callers | Scoped source/config commit revert; do not dual-run owners |
| API, event, schema or data behavior drifts during extraction | Contract matrix; compare owner boundaries; focused checks; no implicit migration or schema rewrite | Revert the scoped code/config WP; data recovery is a separate approved plan |
| Worker and HTTP paths use mismatched Prisma lifecycles/shutdown | Owner DI default, explicit transaction flow, drain-before-close; additional connections require technical proof and owner lifecycle | Revert scoped lifecycle change; do not close a client while owned work is active |
| Legacy culling loses history or replay/restore ability | Disposition register; caller, historical-read, replay, recovery and owner gates; retain data | Keep/restore active compatibility code via scoped revert; no broad data cleanup |
| Career product scope is unclear | KEEP current behavior; structural Learning work only; retirement needs explicit product-scope decision | Revert any behavior-changing change; no Career retirement in this scope |

## Scope and working-tree safety

- This WP changes documentation only. No production source, tests, fixtures, configuration, database, service runtime, migration, or deployment was changed or invoked.
- Existing user-owned dirty/untracked items were preserved: the pre-existing AI-service deletion, `.claude/settings.local.json`, `docs/architecture/AS-IS-STRUCTURAL-ARCHITECTURE-AUDIT.md`, and files under `docs/refactor/`. They are not part of this WP and must not be staged with it.
- No commit was created by this WP. The manager may commit only the reviewed P0 files in a scoped local commit, leaving the listed user-owned paths unstaged.
- Rollback is a scoped revert of the P0 documentation commit. No migration/reset/stash/clean, worktree, push, merge, or deploy is authorized.

## Open gates

- RF-P0-02 must complete the active/historical rename path inventory before P2; the preliminary hit list above is not an exhaustive approval to edit all matches.
- Any actual code/data retirement requires the relevant caller, history, recovery and product-scope gates in the disposition register. Career behavior remains KEEP; structural refactoring does not require new product approval.

## RF-P0-01 file and handoff record

- Created: `docs/architecture/BACKEND-ARCHITECTURE-STANDARDS.md`, `docs/architecture/SERVICE-OWNERSHIP.md`, `docs/architecture/FEATURE-DISPOSITION-REGISTER.md`, and this checkpoint.
- Modified: root `AGENTS.md` adds links to these rules. Moved/extracted/deleted: none. Imports, DI, runtime configs, schemas, fixtures: unchanged.
- Review: independent reviewer identified scope/approval/risk/guard-claim gaps; manager checked the corrections. Phase 0 is not fully accepted until RF-P0-02.
- Next agent must not repeat a global architecture audit, recreate this branch, stage the preserved user-owned paths, treat P4–P8 as authorized, or describe planned module maps as implemented.
- Do not redo RF-P0-01 or the 5-test initial architecture baseline. Reuse this checkpoint; run fresh targeted verification for each actual subsequent change.
