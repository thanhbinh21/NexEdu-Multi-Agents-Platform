# Backend Refactoring Execution State

**Scope:** RF-P1-01B — Nest module cycle guard, architecture CI, and conventions; RF-NAME-01, RF-P0-01, RF-P1-01A, and RF-P0-02 are accepted
**Branch:** `refactor/nexedu-backend-modularization-20261108`
**Baseline HEAD:** `e8014dfd0e3e92cb548e92797923c706e33f9767`
**Current base HEAD for RF-P1-01A:** `a4f076ac7b2fb05500a5d122b894e4be7f1edfde`
**RF-P0-02 base HEAD:** `d43c952af04216523552fec85654f5d887fd63eb` (accepted RF-P1-01A commit)
**RF-NAME-01 base HEAD:** `66ea160e3ac2dbee7d1f8044315634ccf340473e` (accepted D0-7 inventory)
**Current base HEAD for RF-P1-01B:** `ae8fa2c15f87896705302ea338a376d051719c4a` (accepted RF-NAME-01 commit)
**Checkpoint commit:** resolve with `git log -1 --format=%H -- docs/refactoring/EXECUTION-STATE.md`; the containing commit records this checkpoint without a circular self-hash. Use `git rev-parse HEAD` for current HEAD.
**Status:** RF-NAME-01 is accepted at `ae8fa2c`. RF-P1-01B is COMPLETE / ACCEPTED after independent Luna spec/quality review and fresh manager verification recorded below. This WP does not complete P1: Prisma and worker lifecycle foundations and remaining CI baselines stay open. No DB mutation, migration, service start, provider operation, or runtime cutover was performed.

## P0 checkpoint

| Deliverable | State | Location / boundary |
|---|---|---|
| D0-1 ownership matrix | Accepted RF-P0-01 (reused) | [SERVICE-OWNERSHIP.md](../architecture/SERVICE-OWNERSHIP.md), grounded in seven current `src/app.module.ts` composition roots |
| D0-2 target module maps | Accepted RF-P0-01 (reused) | [SERVICE-OWNERSHIP.md](../architecture/SERVICE-OWNERSHIP.md), planned Course→Catalog and Learning maps; not implemented |
| D0-3 feature disposition | Accepted RF-P0-01 (reused) | [FEATURE-DISPOSITION-REGISTER.md](../architecture/FEATURE-DISPOSITION-REGISTER.md); structural refactor authorization does not approve blanket removal |
| D0-4 critical contracts | Accepted RF-P0-01 (reused) | [FEATURE-DISPOSITION-REGISTER.md](../architecture/FEATURE-DISPOSITION-REGISTER.md); routes, responses, ownership, events, data and recovery invariants frozen |
| D0-5 standards v0.1 + root link | Accepted RF-P0-01 (reused) | [BACKEND-ARCHITECTURE-STANDARDS.md](../architecture/BACKEND-ARCHITECTURE-STANDARDS.md), root `AGENTS.md` |
| D0-6 risk and rollback policy | Accepted RF-P0-01 (reused) | Standards and disposition register: source-only scoped revert; data/schema changes are separate and not in this scope |
| D0-7 rename reference map | Frozen / accepted RF-P0-02 | [RF-P0-02 rename inventory](RF-P0-02-RENAME-INVENTORY.md): complete baseline file classification, exact future edit set and preserved compatibility identities |

### Frozen rename reference map (pre-move baseline)

At the D0-7 freeze, the source tree was `services/course-service/` and the target was `services/catalog-service/`. RF-NAME-01 has since moved the sole active owner tree to `services/catalog-service/`. The [D0-7 inventory](RF-P0-02-RENAME-INVENTORY.md) remains the frozen pre-move reference: 140 tracked literal-hit files, 313 move-tree files, constructed paths, and ignored/untracked operational references. Its classifications distinguish technical package/directory/Compose/Kong names from retained logical DB owner `course`, security identity `course-service`, health/source metadata, and Kafka consumer/replay keys. Do not replace every occurrence or rewrite history.

The inventory identified the active M5 helper-test dependency on frozen runner imports. RF-NAME-01 added a test-loader resolver scoped to the exact old specifier and the two frozen runner importers; both helper tests passed and pinned runner/fixture hashes remain unchanged. The current user instruction authorized RF-NAME-01 before remaining P1 foundations, superseding the inventory's earlier sequencing prerequisite. Source-only verification and independent review are recorded below; no runtime cutover, DB operation, or generated-code rewrite was performed.

## CI and available guard evidence

- At the RF-P1-01B base (`ae8fa2c`), no `.github/workflows` directory or architecture CI gate was present. RF-P1-01B adds `.github/workflows/backend-architecture.yml` for the architecture suite only.
- Root `package.json` exposes `test:architecture` as `vitest run tests/architecture tests/seed tests/tooling`. Existing relevant guard is `tests/architecture/service-database-isolation.test.ts`.
- Manager-reported fresh baseline at source HEAD `e8014df`: `pnpm.cmd exec vitest run tests/architecture` exited 0 (3 files, 5 tests passed, 0 skipped), Node v24.11.1, Vitest 4.1.5. This is a source-only static guard baseline, not DB/runtime evidence.
- The new workflow uses Node 24, pnpm 8.15.0, frozen lockfile install with scripts disabled, and `pnpm exec vitest run tests/architecture`; it has no DB/service/provider credentials. Official action references: [checkout releases](https://github.com/actions/checkout/releases), [setup-node releases](https://github.com/actions/setup-node/releases), and [pnpm/action-setup releases](https://github.com/pnpm/action-setup/releases).
- No test was run for the P0 documentation WP. RF-P1-01A verification is recorded below; it adds no database/runtime dependencies.

## Ordered authorized work

1. **RF-NAME-01 — source-only rename:** authorized before remaining P1 foundations by the current user instruction. This supersedes the frozen inventory's earlier “remaining P1 first” order for this rename only. Runtime cutover remains a separate gate.
2. **Remaining P1 foundations:** RF-P1-01B is implemented pending independent review; Prisma and worker lifecycle foundations plus typecheck/Prisma validation/backend ESLint CI baselines remain open.
3. **P2 — Catalog (`RF-C-*`):** small Course-domain extraction WPs follow remaining P1; no schema migration or implicit culling.
4. **P3 — Learning (`RF-L-*`):** enrollment, progress/evidence, assessment/grading, completion/certificates, roadmap/knowledge and AgentOwner remain unstarted.

P1 includes the accepted protective guard plus remaining scoped Nest/Prisma/worker lifecycle foundations. The source plan labels the rename P1.0, Catalog Phase 2, and Learning Phase 3; the current user instruction sequences RF-NAME-01 before remaining P1, then P2 Catalog and P3 Learning. This changes ordering only. P4–P8 remain outside scope. No legacy culling is included in RF-NAME-01. In later bounded WPs, dead code with no callers or retained obligations may be removed autonomously; removal of an entire business feature requires concise user confirmation. Protect database state, history, security controls, and frozen artifacts.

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

- RF-NAME-01 is accepted at `ae8fa2c`; RF-P1-01B review is pending. Runtime cutover, worker/process reconciliation, DB target mutation, deployment, and migration remain separate gates and were not performed in this WP.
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

## RF-P0-02 inventory freeze record

- Scope: D0-7 only, based on `d43c952af04216523552fec85654f5d887fd63eb`. Created [RF-P0-02-RENAME-INVENTORY.md](RF-P0-02-RENAME-INVENTORY.md); updated this checkpoint. No source was moved/extracted/deleted and no imports, DI, scripts, tests, runtime config, ENV, schema, migrations, data or processes were changed.
- Literal scan: `git -c safe.directory=F:/khoaluan_final/nexedu grep -Il -e course-service d43c952af04216523552fec85654f5d887fd63eb` exited 0. All 140 files are classified: EDIT 15, DOC 4, TOOL 19, KEEP 45, HISTORY 29, FROZEN 28. The inventory states exact future edits and deliberate compatibility residuals, not a blanket replacement rule.
- Constructed-path/source review covered logical owner → directory, workspace → owner and directory basename mappings. Supplementary `rg -l --hidden --no-ignore -F course-service .` with the inventory exclusions exited 0; 19 existing ignored/untracked match paths are separately classified without printing private ENV values. Total observed matches after creating the inventory: 160 (140 baseline tracked + 19 existing non-tracked + inventory itself).
- Source/document verification: an inline Node assert check exited 0 for exact 140/140 appendix coverage, no extra case-insensitive matches, the sorted path-list digest `ab127e7cfc95035765122bf9fbc56c97403baa177f4cfb4ee7d6698c98583470`, 313 tracked tree files, target `services/catalog-service` absent, and local document links. `git diff --check` passed. No persistent verification script or temporary artifact was created.
- Review: bounded Luna source inventory review confirmed owner mappings, retained/deprecated tool classifications and frozen M5 dependency. A separate independent reviewer approved D0-7, independently confirmed 140/140 coverage and 313 tree files, and checked apparent extra dynamic callers; no blocking gap remained. Manager accepted RF-P0-02. No rename or runtime acceptance is implied.
- No application tests/build/DB/service/provider checks were run for this doc-only WP. Accepted RF-P0-01/RF-P1-01A work/tests were reused as history, not redone or relabeled fresh evidence.
- Existing user-owned AI deletion, `.claude/settings.local.json`, untracked audit/plan inputs and all ignored files remain untouched and must not be staged. Only the inventory and this checkpoint belong to this WP's local commit; the containing commit is resolved by the command at the top of this file.
- At inventory freeze, next was RF-P1-01B before RF-NAME-01. Later user authorization moved the rename first; RF-NAME-01 is accepted at `ae8fa2c`. The next scoped P1 item after RF-P1-01B is RF-P1-02A for Catalog owner Prisma/worker lifecycle. Do not redo RF-P0-01/RF-P1-01A or this global reference classification, rewrite frozen hashes, or enter P4–P8.
- Rollback of this documentation WP: scoped revert of its containing commit only; no reset/stash/clean, source/data rollback, migration, push/merge/deploy or operational action.

## RF-NAME-01 source-only rename record — 2026-11-09

- **Move and boundaries:** `git mv services/course-service services/catalog-service` moved all 313 tracked files. The old tree is absent. The ignored local `.env` traveled with the directory unchanged (pre/post SHA-256 matched); its contents were not displayed or edited. `draft-assistance.schema.ts` matches the frozen inventory SHA-256 and Git blob. All tracked M5 runner/fixture blobs match HEAD. No schema, migration, IDs, Course domain behavior, public route/API response, Kafka identity, security audience, DB owner (`course`), or ENV key was changed.
- **Rewiring:** applied the frozen inventory's package/workspace/import, command, owner-directory, Compose/Kong, tooling, test, and maintained-document edits. Added only `vitest.config.ts` for the exact old schema specifier imported by `scripts/m5-benchmark.mjs` and `scripts/m5-recovery.mjs`; assertions accepted those two importers and rejected another importer, another specifier, and a missing importer. Frozen M5 tests/runners/fixtures were not edited.
- **Verification:** `pnpm.cmd --filter @lms/catalog-service exec node -p "process.cwd()"` exited 0 and resolved to `services/catalog-service`. My focused Vitest command (architecture isolation guard plus the five rename tooling/M5 tests) exited 0: 6 files, 64 tests passed, 0 skipped. Manager's fresh broader command `pnpm.cmd exec vitest run tests/architecture tests/tooling/development-targets.test.ts tests/tooling/development-startup-safety.test.ts tests/tooling/deployment-runtime-contract.test.ts tests/tooling/runtime-environment.test.ts tests/tooling/m5-benchmark.test.ts tests/tooling/m5-recovery.test.ts` exited 0: 9 files, 79 tests passed, 0 skipped (Node 24.11.1, Vitest 4.1.5). `node --check` passed for the changed JavaScript/MJS tooling. Staged and unstaged `git diff --check` passed; Git emitted LF→CRLF working-copy normalization warnings only. The tracked tree move is 313 entries; only `services/catalog-service/package.json` and `src/main.ts` have content edits inside it. The active old source-path scan leaves only the deliberate scoped specifier in the test config.
- **Limits:** verification is source/tooling-only. No install, build, migration, DB connection, service/runtime start, provider call, Kong regeneration, or process cutover was run. Existing ignored launcher/PID/generated gateway state remains untouched. Before operational use, the separate runtime/worker cutover gate must check local URL overrides and single-owner process state.
- **Review/working tree:** independent Luna review approved spec compliance and code quality with no actionable issues; manager accepted the source-only WP after fresh 9-file/79-test verification and staged/unstaged diff checks. Existing AI-service deletion, `.claude/settings.local.json`, and untracked audit/refactor-plan inputs remain untouched and unstaged. Rollback is a scoped move-back/revert; do not reset, stash, clean, migrate, or alter database/event offsets.

- **Manager follow-up after acceptance:** `pnpm.cmd build:shared` exited 0 for all seven shared packages. Initial Catalog/Learning `tsc` checks exposed stale generated Prisma clients; the manager compared generated and authored schema models, then ran each service's Prisma 6.19.3 generate command sequentially (both exit 0, without DB access). Fresh Catalog and Learning `tsc -p ... --noEmit --pretty false` checks then exited 0. This covers their configured TypeScript scope only; Learning `tsconfig` excludes `src/assessment/**/*`. Whole-backend typecheck, Prisma validation, backend ESLint, and lifecycle gates remain open.

## RF-P1-01B — Nest module cycle guard and architecture CI — 2026-11-09

- **Base and changed scope:** base `ae8fa2c15f87896705302ea338a376d051719c4a`. Changed `tests/architecture/nest-module-cycles.test.ts`, `.github/workflows/backend-architecture.yml`, `docs/architecture/NESTJS-MODULE-CONVENTIONS.md`, the standards link in `docs/architecture/BACKEND-ARCHITECTURE-STANDARDS.md`, and this checkpoint. No service source, dependency, generated client, configuration outside CI, fixture, schema, migration, or business behavior changed.
- **Guard:** dynamically discovers authored `*.module.ts` under `services`, excluding `generated`, `dist`, and `node_modules`; uses the installed TypeScript parser and root `tsconfig.json` resolution for static value imports, import-equals, and re-exports. Type-only imports/exports are excluded. The budget is zero module-file cycles. In-memory checks cover a DAG, a cycle, a self-cycle, and type-only handling; the live scan asserts it found module files and edges before checking the cycle budget.
- **Limit:** this is only the static module-file dependency graph. It does not inspect other source-file edges, computed/dynamic imports, or runtime Nest metadata; it is not a full source graph proof. No hardcoded module-file count or new dependency was added.
- **TDD and verification:** RED `pnpm.cmd exec vitest run tests/architecture/nest-module-cycles.test.ts` exited 1 as expected: four helper tests failed at the unimplemented helpers. Final `pnpm.cmd exec vitest run tests/architecture` exited 0 with 4 files / 22 tests passed / 0 skipped (Node v24.11.1, Vitest v4.1.5); manager independently reran it with the same result. `git diff --check` exited 0; Git reported LF-to-CRLF working-copy normalization warnings for existing Markdown files only. The full local install and workflow execution were not run.
- **CI:** Node 24, pnpm 8.15.0, `pnpm install --frozen-lockfile --ignore-scripts`, then `pnpm exec vitest run tests/architecture`; read-only repository permission and no DB/service/provider secrets. Action major versions were checked against official [checkout](https://github.com/actions/checkout/releases), [setup-node](https://github.com/actions/setup-node/releases), and [pnpm/action-setup](https://github.com/pnpm/action-setup/releases) releases.
- **Open P1 gates:** Prisma/worker lifecycle, whole-backend typecheck coverage, Prisma validation, and backend ESLint baselines remain open. Next scoped item: RF-P1-02A, Catalog owner Prisma/worker lifecycle. P2 Catalog feature extraction and P3 Learning remain authorized but unstarted; this WP does not accept or complete P1.
- **Data safety and rollback:** no DB/runtime operation or business-feature removal occurred. Preserve current culling policy: definite dead code with no callers or retained obligations may be removed autonomously; removing a whole business feature requires user confirmation. Rollback is a scoped revert of the RF-P1-01B commit once created; no reset/stash/clean, migration, push, merge, or deploy. Independent Luna spec/quality review approved this bounded WP with no actionable findings; manager accepted after fresh 22-test verification and diff checks.
