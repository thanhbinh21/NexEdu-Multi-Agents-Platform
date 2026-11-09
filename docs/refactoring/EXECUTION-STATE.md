# Backend Refactoring Execution State

**Scope:** RF-P0-01 architecture/ownership and feature-disposition lock; RF-P1-01A static guard
**Branch:** `refactor/nexedu-backend-modularization-20261108`
**Baseline HEAD:** `e8014dfd0e3e92cb548e92797923c706e33f9767`
**Current base HEAD for RF-P1-01A:** `a4f076ac7b2fb05500a5d122b894e4be7f1edfde`
**Checkpoint commit:** resolve with `git log -1 --format=%H -- docs/refactoring/EXECUTION-STATE.md`; the containing commit records this checkpoint without a circular self-hash. Use `git rev-parse HEAD` for current HEAD.
**Status:** RF-P0-01 and RF-P1-01A complete after independent review and manager acceptance. Phase 0 remains **PARTIAL** because RF-P0-02 must freeze D0-7 rename inventory. P1 remains **PARTIAL** with lifecycle foundations unstarted. P2/P3 are unstarted; this session stops at the completed WP boundary.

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
- No test was run for the P0 documentation WP. RF-P1-01A verification is recorded below; it adds no database/runtime dependencies.

## Ordered authorized work

1. **RF-P0-02 — Freeze D0-7 rename inventory: next.** Classify the complete repository path/config/caller scan as active or historical and approve the exact source-only move set. This is required immediately before rename; no rename until it is complete.
2. **P1 — Remaining lifecycle foundations: unstarted.** Complete the authorized CI and scoped Nest/Prisma/worker lifecycle foundations before beginning P2.
3. **P2 — Rename, then Catalog (`RF-NAME-01`, `RF-C-*`):** move `services/course-service/` to `services/catalog-service/`, resolve the approved active path set and verify one active owner tree; then make small Catalog slices for Course/curriculum, publishing, Creator Course/Skill/Path, canonical catalog/discovery, and worker/Prisma boundaries. Preserve Course identifiers/contracts/data. Removal requires caller/history gates; no table drops.
4. **P3 — Learning (`RF-L-*`):** modularize enrollment, progress/evidence, assessment/grading, completion/certificates, roadmap/knowledge, and AgentOwner in small WPs. Preserve pinned versions, append-only evidence, deterministic decisions, owner fences/receipts, and replay/recovery semantics. Data/schema removal is separate and gated.

P1 includes the completed protective guard and remaining scoped Nest/Prisma/worker lifecycle foundations. The source plan places the rename at P1.0, Catalog at Phase 2, and Learning at Phase 3; this authorization sequences RF-P0-02, remaining P1 foundations, rename then Catalog as P2, and Learning as P3. This changes execution order only. P4–P8 are outside the authorized scope.

## Risk and rollback register

| Risk | Control / gate | Rollback |
|---|---|---|
| Unrelated dirty/untracked user data staged with a WP | Inspect status; stage only explicitly reviewed task paths; preserve current deletion/settings/audit inputs | Unstage only task paths if needed; no cleanup/reset of unrelated paths |
| Rename misses a runtime reference or starts a duplicate Course owner | RF-P0-02 complete scan; P2 verifies a single active tree/process and all active workspace/runtime callers | Scoped source/config commit revert; do not dual-run owners |
| API, event, schema or data behavior drifts during extraction | Contract matrix; compare owner boundaries; focused checks; no implicit migration or schema rewrite | Revert the scoped code/config WP; data recovery is a separate approved plan |
| Worker and HTTP paths use mismatched Prisma lifecycles/shutdown | Owner DI default, explicit transaction flow, drain-before-close; additional connections require technical proof and owner lifecycle | Revert scoped lifecycle change; do not close a client while owned work is active |
| Legacy culling loses history or replay/restore ability | Disposition register; caller, historical-read, replay, recovery and owner gates; retain data | Keep/restore active compatibility code via scoped revert; no broad data cleanup |
| Career product scope is unclear | KEEP current behavior; structural Learning work only; retirement needs explicit product-scope decision | Revert any behavior-changing change; no Career retirement in this scope |

## RF-P0-01 scope and working-tree safety (historical)

- RF-P0-01 changed documentation only. No production source, tests, fixtures, configuration, database, service runtime, migration, or deployment was changed or invoked in that WP.
- Existing user-owned dirty/untracked items were preserved: the pre-existing AI-service deletion, `.claude/settings.local.json`, `docs/architecture/AS-IS-STRUCTURAL-ARCHITECTURE-AUDIT.md`, and files under `docs/refactor/`. They are not part of this WP and must not be staged with it.
- The execution agent did not create a commit for this WP; the manager committed the reviewed P0 files as `a4f076ac7b2fb05500a5d122b894e4be7f1edfde`, leaving the listed user-owned paths unstaged.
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

## RF-P1-01A static guard record

- Changed files: `tests/architecture/service-database-isolation.test.ts` and this checkpoint. The guard uses the installed TypeScript parser for imports, re-exports, literal `require`, literal dynamic imports (including an options argument), and import type queries. It resolves relative paths and recognizes explicit `services/<owner>/.../prisma` paths, including `/generated/prisma/index.js` and `/src/lib/prisma.js`. It excludes `generated`, `node_modules`, and `dist`; comments and strings do not count as imports. Same-owner and shared `@lms/db-prisma` imports remain allowed.
- Scope limit: computed module expressions and `@lms/<service>` barrel aliases are unresolved; current service source has no such service alias imports. This import-path guard does not detect Prisma client construction.
- RED: `pnpm.cmd exec vitest run tests/architecture/service-database-isolation.test.ts` exited 1 with 7 failed / 4 passed against the old matcher: relative Prisma, `src/lib/prisma.js`, re-export, `require`, and dynamic import were missed; comment and string references were false positives. After adding dynamic-import-options coverage, the same command exited 1 with 1 failed / 12 passed because the first implementation accepted only one argument.
- GREEN: the focused command exited 0 with 1 file / 13 tests passed / 0 skipped. `pnpm.cmd exec vitest run tests/architecture` exited 0 with 3 files / 17 tests passed / 0 skipped. Runtime was Node v24.11.1 and Vitest v4.1.5. These were source-only checks; no database, service, fixture, migration, or runtime acceptance was exercised.
- No files were added, moved, or deleted by this WP; no scripts or dependencies were added. Only the test imports the already installed `typescript` parser. DI, runtime/configuration, schema, migrations, and service behavior are unchanged. Existing user-owned dirty/untracked paths were preserved. The execution agent did not stage or commit; the manager commits only these two reviewed paths.
- Review: independent reviewer approved the scoped implementation and separately reran the focused command, exit 0, 13/13 passed, 0 skipped. Manager verified the 17-test architecture suite and accepted this WP. `git diff --check` passed. Checkpoint/rule document links were checked (4 documents, 7 local links) in RF-P0-01.
- Phase status: P0 remains PARTIAL pending RF-P0-02. P1 remains PARTIAL; CI and lifecycle foundations are unstarted. P2 rename/Catalog and P3 Learning are authorized but unstarted. P4–P8 remain outside scope.
- Next agent must not redo RF-P0-01 or RF-P1-01A, add another matcher/framework, or infer runtime/DB isolation or full CI acceptance from these static tests. Continue with RF-P0-02 using this checkpoint and preserve the user-owned dirty paths. Rollback of this guard is a scoped revert of its containing commit; do not reset or clean the checkout.
