# RF-P0-02 — D0-7 Rename Inventory

> HOUSEKEEPING-03 (2026-11-12) supersedes the historical TOOL retention below for retired pre-M6/Phase 7/22/23 runners. Current deletions and moved operational entrypoints are recorded in [EXECUTION-STATE.md](EXECUTION-STATE.md). The rows below retain the original rename-phase decisions, not current runnable commands. Frozen M5 obligations are unchanged.

Status: **FROZEN / ACCEPTED — 2026-11-09**, after independent review and manager verification. This WP changes documentation only; it does not execute the rename. The containing local commit is resolved with `git log -1 --format=%H -- docs/refactoring/RF-P0-02-RENAME-INVENTORY.md`.

Baseline: branch `refactor/nexedu-backend-modularization-20261108`, HEAD `d43c952af04216523552fec85654f5d887fd63eb`. Authority: the user's RF-P0-02 instruction, [refactor plan A1](../refactor/NEXEDU-BACKEND-REFACTORING-MASTER-PLAN.md), and the accepted boundaries in [execution state](EXECUTION-STATE.md). RF-P0-01 and RF-P1-01A remain accepted and are not repeated.

## Frozen rename decisions

| Surface | Future rename action | Must remain unchanged |
|---|---|---|
| Source owner tree | Move `services/course-service/` → `services/catalog-service/` once; 313 tracked files at baseline | File contents except the explicit edits below; schema/migration bytes, IDs, history, relative imports within the moved tree |
| Workspace | `@lms/course-service` → `@lms/catalog-service`; lock importer directory changes | Other workspace names/dependencies; no reinstall/rebuild campaign |
| Compose and Kong technical names | Compose key/DNS `catalog-service`, Kong service record `catalog-service`, upstream hostname `catalog-service:3002` | Port 3002; Kong route names, `/course` prefix, `/api/courses` and all public/internal paths, JWT/auth/timeouts/retries |
| Logical DB/ENV owner | Keep owner key `course`; explicitly map it to directory `catalog-service` and package `@lms/catalog-service` | `--service course`, `DEVELOPMENT_SERVICE_TARGETS.course`, `COURSE_LOCAL_TARGET`, approved DB identity, database/schema/roles/URLs and migration provenance |
| ENV contract | Change directory defaults and Compose DNS URL values where specified | Keys `COURSE_SERVICE_URL`, `COURSE_ENV_FILE`, `DATABASE_URL_COURSE`, `DIRECT_URL_COURSE`, `COURSE_*`, `NEXEDU_COURSE_SERVICE_URL`, `NEXT_PUBLIC_COURSE_PREFIX` |
| Security and durable identity | Retain compatibility identity `course-service` in caller/audience/issuer/allowlists and source metadata | `SERVICE_AUTH_AUDIENCE`, internal headers/tokens/scopes/keys, notification `sourceService`, Payment reconciliation `ownerService`, health response `data.service` |
| Messaging | Retain `course-service.enrollment-count` everywhere, including Admin display and replay dispatch | Consumer group/inbox/DLQ keys, topics, payloads, outbox rows, receipts, idempotency and replay behavior; no offset reset or new consumer group |
| Course domain | No entity/model/symbol rename | Course/CourseVersion/LessonVersion, CourseModule/PrismaService, Course-facing APIs, Redis keys, publish/enrollment/evidence/authorization/transaction behavior |

The logical identity aliases above are deliberate compatibility, not a second service. Only one owner tree/process set may be active. No DB migration, credential rotation, event migration, feature deletion, provider call, or production operation is authorized by this inventory.

## Scan scope and reproduction

- Tracked worktree text: `git -c safe.directory=F:/khoaluan_final/nexedu grep -Il -e course-service` found **140 files** at baseline. These are classified individually in the appendix. `git ls-files services/course-service` found **313 move-only/target files**; individual content edits remain restricted to the tables below.
- Supplementary search: `rg -l --hidden --no-ignore -F course-service .` with explicit exclusions for `.git`, dependencies, generated clients, build/cache outputs, logs, uploads, credentials/secrets and tool metadata. Use explicit `.`: omitting it returned no recursive results in this tool environment. File-name output only for private ENV/local files; no values are recorded.
- Search also covered constructed paths: `${service}-service`, `${owner}-service`, `${database}-service`, package-name stripping and directory basenames. These introduce dependencies absent from the literal hit list.
- This is a working-tree reference inventory, not a search through Git object history, installed dependencies, generated/minified artifacts or external deployment accounts. Ignored operational state is listed separately. No DB/service/provider connection, test journey or runtime mutation was needed.
- Before executing the future rename, compare the current tracked hit set and move tree against this baseline and classify only new/changed references. Do not repeat an architecture audit or require zero occurrences of the compatibility identity.

## Active runtime/config files requiring selective content edits

Paths below are pre-move paths; edits inside the owner tree apply at their new location.

| Exact file | Required future edit |
|---|---|
| `services/course-service/package.json` | Change only package `name` to `@lms/catalog-service`; preserve scripts' `--service course` and domain commands. |
| `package.json` | Update Course workspace filters in `prisma:generate:core`, `prisma:migrate:deploy:core`, `backfill:domain-data`; update tsconfig paths in `seed:canonical`/`seed:foundation`. Editing command text does not authorize running it. |
| `pnpm-lock.yaml` | Rename importer key `services/course-service` to `services/catalog-service`; preserve dependency resolution. |
| `scripts/dev-services.mjs` | Change workspace filter; map the new filter back to logical owner `course` before `ownerCommandEnvironment`. Otherwise provider/DB ENV filtering uses the wrong owner. |
| `scripts/lib/development-targets.mjs` | Map owner `course` to directory `catalog-service` for `.env` lookup; retain target identity, local/Neon guards, ENV keys, owner return value and all connection validation. Diagnostic text may retain the old logical identity. |
| `scripts/prisma-migrate-retry.js` | Map derived package owner `catalog` back to `course` before target resolution; do not execute migrations. |
| `scripts/warmup-neon-db.js` | Recognize the new directory basename for the existing local-Course skip. Do not turn local warmup into a Neon connection or change TLS/target policy. |
| `services/course-service/src/main.ts` | Update logged enrollment worker command's package filter only. |
| `docker-compose.production.yml` | Rename the HTTP service key and worker `depends_on` key; update both SERVICE_FILTER values, both env-file directory defaults, worker command filter and four `COURSE_SERVICE_URL` DNS values (Payment, Media, Learning, AI). Keep `course-enrollment-worker` name, `COURSE_ENV_FILE`, worker flags, network separation and existing logical identity. Config edit only; no deployment/start. |
| `scripts/render-kong-config.mjs` | Change production port-3002 upstream replacement destination to `http://catalog-service:3002`; preserve local `host.docker.internal` endpoint and renderer checks. |
| `kong.yml` | Change the service record name only; preserve all route names/prefixes/paths, upstream port, auth plugins and transport settings. |
| `.env.production.example` | Update only `COURSE_ENV_FILE` default directory. |

No other active HTTP caller needs a source edit for this rename: the services use `COURSE_SERVICE_URL`, unchanged ports and logical credentials. In particular, AI's Course audience, AI transcription request caller, Learning DLQ dispatch, Notification durable-source allowlist, Payment reconciliation owner, shared internal guards and service-token tests must keep `course-service`.

## Executable tooling and regression dependencies

| Exact file(s) | Classification and future edit |
|---|---|
| `tests/e2e/creator/creator-learning-path-workflow.spec.ts` | Active regression: rewrite only the two cross-tree Course imports. Do not run its DB/fixture journey in this documentation WP. |
| `tests/tooling/deployment-runtime-contract.test.ts` | Active config regression: update Compose block selector and expected Course DNS; preserve safety assertions. |
| `tests/tooling/development-startup-safety.test.ts` | Active tooling regression: update the source assertion for the warmup directory check. |
| `tests/tooling/development-targets.test.ts` | Active tooling regression: fixture directory becomes `catalog-service`; logical test owner remains `course`. |
| `scripts/seed/canonical-development.ts`, `scripts/seed/canonical.ts`, `scripts/seed/community.ts`, `scripts/seed/nextedu-simplification-knowledge.ts`, `scripts/seed/pre-m6-learning-paths.ts`, `scripts/verify-development-seed.ts` | Development tools: rewrite imports into the moved tree; keep domain names/DB owners/data. These paths are used by current development tooling, not automatic permission to seed or mutate. |
| `scripts/verify-canonical.ts` | Active root `verify:canonical` command: map owner `course` to the new ENV directory in `localEnv`; keep `internalHeaders('course-service')`, APIs and owner contract unchanged. |
| `scripts/seed-all.ts`, `scripts/seed-phase22-canonical.ts`, `scripts/seed-phase22-disposable.ts`, `scripts/seed-phase7-pilot.ts`, `scripts/seed/development.ts`, `scripts/cleanup-phase22-disposable.ts`, `scripts/verify-phase22-canonical.ts`, `scripts/verify-phase72-target.ts` | Retained compatibility tools (several explicitly deprecated): update literal imports/ENV source paths where present. In every applicable `${service}-service` ENV/migration-directory helper map owner `course` to directory `catalog-service`. No reset/cleanup/seed execution, guard weakening or data deletion. Old phase naming or absence of a normal caller alone is not a deletion gate. |
| `scripts/pre-m6-source-check.mjs` | Retained source-check tool: update source-tree paths; no current product/stage claim is implied by its name. |
| `scripts/research/phase5-empty-migration.mjs` | Retained research source: update Course package filter and map `${database}-service` directory for logical database owner `course`; keep recorded evidence separate. Its disposable-DB/migration workflow is not authorized to run. |
| `scripts/phase23-benchmark-core.ts`, `scripts/phase23-benchmark.ts` | Retained historical benchmark source: adjust imports and ENV directory only; do not rerun provider benchmarks or change historical results. The moved `services/course-service/test/draft-assistance/phase23-benchmark-core.test.ts` imports the root core helper, so its module graph still requires this path repair; its relative import depth stays unchanged. |
| `scripts/pre-m6-secret-scan.mjs` | Constructed-path dependency with no literal hit: map the Course ENV directory; preserve scan policy and existing evidence. No secret scan with historical evidence writes is authorized here. |
| Planned new root `vitest.config.ts` | A narrow test-only resolver must accept the exact old `../services/course-service/src/draft-assistance/draft-assistance.schema.ts` specifier **only when its importer is `scripts/m5-benchmark.mjs` or `scripts/m5-recovery.mjs`**, returning the corresponding catalog schema path. Do not use a global prefix alias that could hide stale active imports. No new dependency, copied old tree, production alias or frozen-source rewrite. Verify both tests below before accepting rename. |
| `tests/tooling/m5-benchmark.test.ts`, `tests/tooling/m5-recovery.test.ts` | Active tests import frozen M5 runners, which import the old schema path. Keep these test files and frozen runners unchanged; exercise them through the scoped resolver above. Their passing assertions are tooling evidence, not new M5/provider qualification. |

The M5 resolver is needed even though these two tests have no literal `course-service` hit. A directory-only rename without it would break their imports. Reject other importers using that old path; do not mask missing imports in normal active production code. See `scripts/M5-HISTORY.md`: hash-pinned runner/fixture bytes and paths remain immutable. Its currently permitted `history`/`config` inspection modes do not authorize generation/replay, ENV mutation or repairing history manifests.

## Maintained documentation versus historical references

| Exact file(s) / set | Treatment at the future rename |
|---|---|
| `README.md` | Update current service topology name. |
| `.agents/skills/nexedu-baseline-audit/SKILL.md` | Update current owner/service examples from technical Course service name to Catalog; do not alter workflow or product authority. |
| `docs/architecture/SERVICE-OWNERSHIP.md` | Update the current composition-root row to the new directory. Keep clearly labeled pre-refactor/AS-IS module mapping references as history with this rename map. |
| `docs/refactoring/EXECUTION-STATE.md` | Record actual future rename commit/evidence; do not rewrite accepted WP history. |
| `docs/architecture/FEATURE-DISPOSITION-REGISTER.md`, `docs/architecture/NEXEDU-SYSTEM-ARCHITECTURE.md`, `docs/roadmap/MASTER-PRODUCT-PLAN.md` | Keep baseline/source-at-date descriptions and business direction. This inventory supplies the old→new path mapping; no mass replacement of historical source references. |
| Other `docs/**` and `tasks/**` literal hits in the appendix | Historical ADRs, audits, plans, test ledgers and evidence: preserve text, hashes, original path references and status. Do not promote old PASS/PARTIAL claims. |
| `scripts/M5-HISTORY.md`, all eight `scripts/m5-*.mjs` literal-hit runners, all 19 literal-hit `scripts/fixtures/m5-*` records | Frozen history/provenance; do not edit, move, delete, update hashes or replay. Keep these paths despite old imports in retired execution modes. Resolve only the active test dependency as described above. |

## Active references intentionally retained

All remaining `services/**`, `packages/**` and `apps/**` literal hits are KEEP (or MOVE+KEEP for files inside the owner tree), except package/main edits expressly listed above. This includes:

- Owner `.env.example`: move bytes unchanged, retaining `SERVICE_AUTH_AUDIENCE=course-service` and the ownership comment. Payment's `.env.example` only mentions a circuit breaker; no rename-dependent change.
- Course health `data.service` and its test; internal headers/token callers and tests; AI audience/transcription tests; `AiProviderClient` caller union; shared default caller scopes; Notification source and its test; Payment audit/reconciliation owner; Kafka group/DLQ dispatch and Admin consumer labels.
- Course logging/process-mode comments, shared env-validator cache comment, Learning/Payment client comments and the Admin course page's explanatory copy. These strings do not resolve a source path. No UI copy or error-policy remediation is included in a technical rename.
- Relative paths in Course's `tsconfig.json`, `nest-cli.json`, Prisma generator output (`../src/generated/prisma`), `.js` ESM imports, module DI registrations and schema datasource ENV names move unchanged. Root `pnpm-workspace.yaml`, `turbo.json`, `tsconfig.json`, `Dockerfile.service`, `.dockerignore` and base `docker-compose.yml` have no Course source-directory edit to make. Base `course-db`, volume and database identity stay unchanged.
- `scripts/lib/runtime-environment.mjs`, `tests/tooling/runtime-environment.test.ts`, DB wrappers and owner-command callers continue using owner `course`; fix only the package/directory boundary mappings, not their credential isolation rules.

## Ignored/untracked surfaces (inventory only; no edits)

- User-owned untracked inputs: `docs/architecture/AS-IS-STRUCTURAL-ARCHITECTURE-AUDIT.md`, `docs/refactor/NEXEDU-BACKEND-REFACTORING-MASTER-PLAN.md`; preserve both. The pre-existing AI-service deletion and `.claude/settings.local.json` remain untouched and unstaged.
- Ignored `services/course-service/.env` and `services/ai-service/.env` contain literal references. Only filenames were reported. Course's local ENV must travel unchanged with its directory during a later authorized move; logical caller/audience fields stay unchanged. Existing private URL/path overrides need a private compatibility check at that time, never a credential rewrite or publication of values.
- Ignored `kong.local.yml` is a generated renderer output; `kong.production.yml` was absent in this scan. Regenerate from the approved template through the existing renderer only when authorized; never hand-edit/commit secrets. No rendering was executed here.
- `.tmp/dev-runtime.mjs` and `.tmp/runtime-pids.json` reference the old directory/filter; do not edit or stop their processes here. Before a later cutover, reconcile the existing launcher with the new directory/filter while preserving owner `course`; never run both old and new owners. PID/state files are observations, not source to mass-replace.
- Additional ignored matches under `tmp/r1-development/`, `tmp/m6-implementation/` and `tasks/audits/` are local historical notes/manifests. Keep them, do not stage or clean them. Build outputs, generated clients, package links and caches are derived artifacts, not manual source edits.

The supplementary filename-only scan found 19 existing non-tracked matches, plus this newly created inventory (160 total matches including the 140 tracked baseline files). Their exact disposition is:

| Existing non-tracked file | Classification / action |
|---|---|
| `.tmp/dev-runtime.mjs` | Local launcher: preserve; reconcile filter/path privately only at a later authorized runtime cutover. |
| `.tmp/runtime-pids.json` | Local runtime state: preserve; do not replace observed PID/path records as source code. |
| `services/course-service/.env` | Private owner configuration: preserve bytes and logical identity; only its directory travels at the future move. |
| `services/ai-service/.env` | Private caller configuration: preserve; check URL overrides privately at future cutover, never rewrite token identity merely for naming. |
| `kong.local.yml` | Generated local gateway configuration: preserve now; use the existing renderer at authorized cutover. |
| `docs/refactor/NEXEDU-BACKEND-REFACTORING-MASTER-PLAN.md` | User-owned plan input: preserve. |
| `docs/architecture/AS-IS-STRUCTURAL-ARCHITECTURE-AUDIT.md` | User-owned historical audit input: preserve. |
| `tmp/r1-development/repro-listpublic.mjs` | Local diagnostic artifact: preserve; not a normal application entrypoint or authorization to execute it. |
| `tmp/r1-development/r12-fix-rereview.md` | Local historical note: preserve. |
| `tmp/r1-development/r12-editor-task.md` | Local historical note: preserve. |
| `tmp/r1-development/r12-backend-review.md` | Local historical note: preserve. |
| `tmp/r1-development/r12-backend-fix.md` | Local historical note: preserve. |
| `tmp/r1-development/progress.md` | Local historical note: preserve. |
| `tmp/m6-implementation/runtime-manifest.json` | Local historical observation: preserve. |
| `tmp/m6-implementation/m6-6-early.md` | Local historical note: preserve. |
| `tmp/m6-implementation/m6-4-bounded-reconciliation-scan-result.json` | Local historical observation: preserve. |
| `tasks/audits/NEXEDU-ROADMAP-ECOSYSTEM-FINAL-REVIEW.md` | Ignored historical audit: preserve. |
| `tasks/audits/NEXEDU-ADMIN-MY-ROADMAP-IMPROVEMENT-PLAN.md` | Ignored historical audit: preserve. |
| `tasks/audits/2026-10-18-my-roadmap-deep-audit-round-2.md` | Ignored historical audit: preserve. |

## Rename acceptance and rollback checklist (future RF-NAME-01 only)

1. Remaining P1 foundations must be accepted first. Confirm the branch/status and preserve pre-existing dirty/ignored state. Move the one owner tree; do not clone it or create another stack.
2. Apply only the listed package/path/config changes and the narrow frozen-test resolver. Keep all compatibility identities and database/event/domain contracts above. Check workspace importer consistency without running install hooks/migrations as a shortcut.
3. Check active old source paths using the classified appendix, not a blanket zero-hit assertion. Frozen history, logical identity aliases and the explicit test resolver are approved residuals; active non-frozen imports/config must resolve to the new tree.
4. Run focused static/import/type checks and relevant existing tooling tests at the rename gate, especially development targets/startup/runtime ENV isolation/deployment config and the two M5 helper tests. Reuse the accepted architecture guard; no new framework. Do not report skipped/mocked/build checks as DB/runtime acceptance.
5. Verify logical owner/ENV isolation and unchanged DB target using the existing guarded development path before any later authorized runtime mutation. Check worker ownership and no duplicate process/consumer on a separately authorized runtime cutover. No provider/production/money operation.
6. Review and commit the source-only WP. Rollback through a scoped revert/move-back with unchanged DB/offsets; no reset/stash/clean/schema rollback or history-manifest rewrite. Re-render derived gateway configs only as needed under existing operational authorization.

## Complete tracked literal-hit classification

The following appendix accounts for all 140 baseline tracked matches. `EDIT` is a selective future content edit; `DOC` updates current documentation only; `TOOL` is retained executable tooling requiring path edits; `FROZEN`/`HISTORY` preserves original bytes/references; `KEEP` retains active compatibility/comment/test content. The entire 313-file Course tree moves regardless of whether a file has a literal hit. No listed action is performed in RF-P0-02.

Baseline sorted path-list SHA-256: `ab127e7cfc95035765122bf9fbc56c97403baa177f4cfb4ee7d6698c98583470`. Counts: DOC 4, EDIT 15, KEEP 45, HISTORY 29, FROZEN 28, TOOL 19.

| Baseline file | Action |
|---|---|
| `.agents/skills/nexedu-baseline-audit/SKILL.md` | DOC |
| `.env.production.example` | EDIT |
| `README.md` | DOC |
| `apps/web-client/src/app/(admin)/admin/(content)/courses/page.tsx` | KEEP |
| `apps/web-client/src/app/(admin)/admin/(operations)/system/page.tsx` | KEEP |
| `docker-compose.production.yml` | EDIT |
| `docs/ai-agent/archive/agent-1/SOURCES-AND-DOCUMENT-MAP.md` | HISTORY |
| `docs/ai-agent/archive/companion/IMPLEMENTATION-PLAN-COMPANION-1-CHATBOT-KNOWLEDGE.md` | HISTORY |
| `docs/ai-agent/archive/companion/IMPLEMENTATION-PLAN-COMPANION-3-CONTEXT-PRACTICE.md` | HISTORY |
| `docs/ai-agent/archive/reviews/COMPANION-PLAN-1-3-FINAL-REVIEW-REPORT.md` | HISTORY |
| `docs/ai-agent/implementation/A1-A2-HARNESS-AND-READ-IMPLEMENTATION-PLAN.md` | HISTORY |
| `docs/architecture/FEATURE-DISPOSITION-REGISTER.md` | HISTORY |
| `docs/architecture/NEXEDU-SYSTEM-ARCHITECTURE.md` | HISTORY |
| `docs/architecture/SERVICE-OWNERSHIP.md` | DOC |
| `docs/decisions/ADR-002-simplify-course-read-architecture.md` | HISTORY |
| `docs/decisions/ADR-003-narrow-kafka-scope-and-outbox-dlq.md` | HISTORY |
| `docs/development/ENV-DATABASE-AUDIT.md` | HISTORY |
| `docs/evidence/core-audit/auth-payment-media-source-addendum.md` | HISTORY |
| `docs/evidence/core-audit/course-audit.md` | HISTORY |
| `docs/evidence/core-audit/course-db-test-results.json` | HISTORY |
| `docs/evidence/core-audit/course-source-ledger.md` | HISTORY |
| `docs/evidence/core-audit/course-test-results.json` | HISTORY |
| `docs/evidence/roadmap-centric/R1-TECHNICAL-CHECKPOINT.md` | HISTORY |
| `docs/refactoring/EXECUTION-STATE.md` | DOC |
| `docs/roadmap/MASTER-PRODUCT-PLAN.md` | HISTORY |
| `docs/superpowers/plans/2026-10-16-cv-jd-intelligence-personalized-my-roadmap.md` | HISTORY |
| `docs/superpowers/plans/2026-10-30-nexedu-g1-agent-1-ai-service-master-plan.md` | HISTORY |
| `docs/testing/PRE-M6-IMPLEMENTATION-CHECKPOINT.md` | HISTORY |
| `kong.yml` | EDIT |
| `package.json` | EDIT |
| `packages/env-validator/src/index.ts` | KEEP |
| `packages/nestjs-common/src/guards/internal.guard.ts` | KEEP |
| `packages/nestjs-common/src/http/ai-provider-client.ts` | KEEP |
| `packages/nestjs-common/test/guards/guards.test.ts` | KEEP |
| `packages/nestjs-common/test/guards/service-token.guard.test.ts` | KEEP |
| `packages/nestjs-common/test/http/service-auth.test.ts` | KEEP |
| `pnpm-lock.yaml` | EDIT |
| `scripts/M5-HISTORY.md` | FROZEN |
| `scripts/cleanup-phase22-disposable.ts` | TOOL |
| `scripts/dev-services.mjs` | EDIT |
| `scripts/fixtures/m5-dev-qualification-protocol-v3.json` | FROZEN |
| `scripts/fixtures/m5-recovery-corpus-v2.json` | FROZEN |
| `scripts/fixtures/m5-recovery-protocol-v2.json` | FROZEN |
| `scripts/fixtures/m5-v4-development-protocol.json` | FROZEN |
| `scripts/fixtures/m5-v4-runtime-acceptance.jsonl` | FROZEN |
| `scripts/fixtures/m5-v4-s2-contract-correction-protocol.json` | FROZEN |
| `scripts/fixtures/m5-v4-s2-contract-correction.jsonl` | FROZEN |
| `scripts/fixtures/m5-v5-integrated-protocol.json` | FROZEN |
| `scripts/fixtures/m5-v5-s5-protocol.json` | FROZEN |
| `scripts/fixtures/m5-v5-s5-v3-protocol.json` | FROZEN |
| `scripts/fixtures/m5-v6-integrated-protocol.json` | FROZEN |
| `scripts/fixtures/m5-v6-runtime.jsonl` | FROZEN |
| `scripts/fixtures/m5-v6-s5-contract-correction.mjs` | FROZEN |
| `scripts/fixtures/m5-v6-s5-contract-protocol.json` | FROZEN |
| `scripts/fixtures/m5-v7-corrective-protocol.json` | FROZEN |
| `scripts/fixtures/m5-v7-integrated-protocol.json` | FROZEN |
| `scripts/fixtures/m5-v7-quota-corrective-protocol.json` | FROZEN |
| `scripts/fixtures/m5-v7-runtime.jsonl` | FROZEN |
| `scripts/fixtures/m5-v7-ui-locator-correction-protocol.json` | FROZEN |
| `scripts/lib/development-targets.mjs` | EDIT |
| `scripts/m5-benchmark.mjs` | FROZEN |
| `scripts/m5-current-verification.mjs` | FROZEN |
| `scripts/m5-dev-acceptance.mjs` | FROZEN |
| `scripts/m5-final-verification.mjs` | FROZEN |
| `scripts/m5-recovery.mjs` | FROZEN |
| `scripts/m5-v4-runtime-acceptance.mjs` | FROZEN |
| `scripts/m5-v7-completion.mjs` | FROZEN |
| `scripts/m5-v7-corrective.mjs` | FROZEN |
| `scripts/phase23-benchmark-core.ts` | TOOL |
| `scripts/phase23-benchmark.ts` | TOOL |
| `scripts/pre-m6-source-check.mjs` | TOOL |
| `scripts/render-kong-config.mjs` | EDIT |
| `scripts/research/phase5-empty-migration.mjs` | TOOL |
| `scripts/seed-all.ts` | TOOL |
| `scripts/seed-phase22-canonical.ts` | TOOL |
| `scripts/seed-phase22-disposable.ts` | TOOL |
| `scripts/seed-phase7-pilot.ts` | TOOL |
| `scripts/seed/canonical-development.ts` | TOOL |
| `scripts/seed/canonical.ts` | TOOL |
| `scripts/seed/community.ts` | TOOL |
| `scripts/seed/development.ts` | TOOL |
| `scripts/seed/nextedu-simplification-knowledge.ts` | TOOL |
| `scripts/seed/pre-m6-learning-paths.ts` | TOOL |
| `scripts/verify-canonical.ts` | TOOL |
| `scripts/verify-development-seed.ts` | TOOL |
| `scripts/verify-phase22-canonical.ts` | TOOL |
| `scripts/verify-phase72-target.ts` | TOOL |
| `scripts/warmup-neon-db.js` | EDIT |
| `services/ai-service/src/integrations/course/course-public.client.ts` | KEEP |
| `services/ai-service/src/transcription/ai-transcription.service.ts` | KEEP |
| `services/ai-service/test/capabilities/ai-capability.controller.test.ts` | KEEP |
| `services/ai-service/test/capabilities/ai-capability.service.test.ts` | KEEP |
| `services/ai-service/test/infrastructure/llm/gemini-quota.store.test.ts` | KEEP |
| `services/ai-service/test/integrations/course/course-public.client.test.ts` | KEEP |
| `services/course-service/.env.example` | KEEP |
| `services/course-service/package.json` | EDIT |
| `services/course-service/src/course/course.controller.ts` | KEEP |
| `services/course-service/src/goal-pack/goal-pack.controller.ts` | KEEP |
| `services/course-service/src/health/health.controller.ts` | KEEP |
| `services/course-service/src/internal/internal.controller.ts` | KEEP |
| `services/course-service/src/lesson/lesson.controller.ts` | KEEP |
| `services/course-service/src/lib/ai-client.ts` | KEEP |
| `services/course-service/src/lib/ai-transcription-client.ts` | KEEP |
| `services/course-service/src/lib/audit.ts` | KEEP |
| `services/course-service/src/lib/auth-client.ts` | KEEP |
| `services/course-service/src/lib/kafka-consumer.ts` | KEEP |
| `services/course-service/src/lib/kafka-producer.ts` | KEEP |
| `services/course-service/src/lib/learning-client.ts` | KEEP |
| `services/course-service/src/lib/media-client.ts` | KEEP |
| `services/course-service/src/lib/process-mode.ts` | KEEP |
| `services/course-service/src/main.ts` | EDIT |
| `services/course-service/src/notification-outbox/notification-outbox.ts` | KEEP |
| `services/course-service/src/transcription/transcription.worker.ts` | KEEP |
| `services/course-service/test/auth/active-account.guard.test.ts` | KEEP |
| `services/course-service/test/health/health.controller.test.ts` | KEEP |
| `services/course-service/test/lib/auth-client.test.ts` | KEEP |
| `services/course-service/test/roadmap/creator-item-mapping.test.ts` | KEEP |
| `services/learning-service/src/dlq/dlq.controller.ts` | KEEP |
| `services/learning-service/src/enrollment/enrollment.controller.ts` | KEEP |
| `services/learning-service/src/lib/course-client.ts` | KEEP |
| `services/learning-service/src/lib/kafka-consumer.ts` | KEEP |
| `services/notification-service/src/notification/notification.controller.ts` | KEEP |
| `services/notification-service/test/notification/notification.controller.test.ts` | KEEP |
| `services/payment-service/.env.example` | KEEP |
| `services/payment-service/src/lib/http.ts` | KEEP |
| `services/payment-service/src/order/order.controller.ts` | KEEP |
| `services/payment-service/src/reconciliation/reconciliation.service.ts` | KEEP |
| `tasks/audits/creator-plan-1-6-ui-regression-2026-10-23.md` | HISTORY |
| `tasks/audits/next-stage/M1-product-commitment-and-platform-responsibility.md` | HISTORY |
| `tasks/audits/next-stage/M2-knowledge-foundation.md` | HISTORY |
| `tasks/audits/next-stage/M3-continuous-learning-journey-and-grounded-personalization.md` | HISTORY |
| `tasks/audits/next-stage/M4-creator-ecosystem-with-additive-value.md` | HISTORY |
| `tasks/audits/next-stage/M5-ai-capability-platform.md` | HISTORY |
| `tasks/audits/next-stage/NEXTEDU-CORE-AUDIT-RESULT-REGISTER.md` | HISTORY |
| `tasks/audits/next-stage/identity-commerce-media-audit.md` | HISTORY |
| `tasks/plans/creator/content-path/README.md` | HISTORY |
| `tests/e2e/creator/creator-learning-path-workflow.spec.ts` | EDIT |
| `tests/tooling/deployment-runtime-contract.test.ts` | EDIT |
| `tests/tooling/development-startup-safety.test.ts` | EDIT |
| `tests/tooling/development-targets.test.ts` | EDIT |
