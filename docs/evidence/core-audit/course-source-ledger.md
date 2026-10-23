# Course source-review ledger

This ledger supports [course-audit.md](course-audit.md). It records what was traced for the findings and distinguishes that work from the static repository inventory and test-import mapping. A test import, parsed route literal, or file hash is not a full semantic review.

## Selected source and caller traces

`SELECTED-REGION TRACE` means the listed symbol/handler and its immediate caller/contract were inspected for the stated finding. It does not mean the whole file, all dynamic callers, module registration, deployed schema or every branch was audited.

| File | Reviewed region / question | Status and limit |
|---|---|---|
| `services/course-service/src/lib/auth-client.ts` | `checkCreatorMutationEligibility`, especially `allowDraftPreparation` and `credential === null` / `REVOKED` | SELECTED-REGION TRACE; return contract only. Other callers and every Auth result were not traced. |
| `services/course-service/test/lib/auth-client.test.ts` | declaration at line 35, mock Auth response, assertion, and both `%s` runner variants | CASE TRACE; wrong-direction PASS recorded as UPDATE in the test map. |
| `services/course-service/src/goal-pack/goal-pack.controller.ts` | `createPack` guard/eligibility path; public `getPublicPack` visibility check; Foundation draft conversion and update recreation | SELECTED-REGION TRACE; not a whole controller/routes review. |
| `services/course-service/src/goal-pack/goal-pack-visibility.ts` | development-only key set and helper predicate | SELECTED-REGION TRACE for the named acceptance key. |
| `services/course-service/src/technology/technology.controller.ts` | Creator draft `save` eligibility call | SELECTED-REGION TRACE; no complete Technology UI journey. |
| `services/course-service/src/technology/technology-ingestion.service.ts` | `onModuleInit`, source upsert fields, scheduled flag and refresh entry | SELECTED-REGION TRACE; no provider call or live feed run. |
| `services/course-service/src/technology/technology-internal.controller.ts` | guarded internal refresh endpoint and direct `refresh` call | SELECTED-REGION TRACE; not an endpoint invocation in this audit. |
| `services/course-service/src/catalog/learning-path-catalog.controller.ts` | public reads and Admin create/update/review/publish/withdraw decorators/guards | SELECTED-REGION TRACE; catalog service methods and full runtime behavior remain unreviewed. |
| `services/course-service/src/course/course-version.service.ts` | `publish` command used by backfill | SELECTED-REGION TRACE; not a full publish/version invariant audit. |
| `services/course-service/src/scripts/backfill-phase2-course-versions.ts` | production backfill calls publisher and separately pins enrollment signals | SELECTED-REGION TRACE; script was not run. |
| `services/course-service/test/course/course-backfill.test.ts` | local helper definition, invocation, assertions and lack of production import | CASE TRACE; helper coverage only. |
| `services/course-service/src/course/course.controller.ts` | `deleteCourse` route guards, owner/admin check, status gate and `course.delete` | SELECTED-REGION TRACE: rejects only `PUBLISHED`, so `ARCHIVED` is deletable; controller source says `DRAFT only` but code does not enforce that contract. The test only covers Creator eligibility denial, not archived deletion. |
| `services/course-service/src/admin/admin.controller.ts` | Admin archive action updates Course to `ARCHIVED` and appends `CourseModerationAction` in one transaction | SELECTED-REGION TRACE: archive is a supported state, not hard deletion. It retains the Course and moderation row at this transition. |
| `services/course-service/prisma/schema.prisma` | `Course`, `CourseVersion`, `Chapter`, `Lesson`, `EnrollmentSignal`, `CourseModerationAction`, and Course-version reference relations | SELECTED-REGION TRACE: Course→CourseVersion, Course→EnrollmentSignal, Course→moderation action, and Course→Chapter are cascading. CourseVersion→Course is cascading; separate `LearningPathVersionItem.courseVersionId` and `LearningUnit` Course/version references are restrictive. Whether a given Course delete succeeds depends on those references; no general immutable-history blocker exists. |
| `services/course-service/prisma/migrations/20260820010000_phase2_course_versions_and_transcript_review/migration.sql`, `20260820020000_add_course_draft_revision/migration.sql`, `20260820021000_course_schema_parity/migration.sql`, `20260927130000_published_course_draft_price/migration.sql`, `20260927162000_course_authoring_draft/migration.sql` | version aggregate/FKs and recent draft columns | SELECTED-REGION TRACE; CourseVersion uniqueness and child FKs exist, but no CourseVersion immutability/delete trigger was found in Course migrations. This is not a full review of all 37 migrations. |
| `services/course-service/prisma/migrations/20261007103000_platform_learning_path_catalog/migration.sql`, `20261007113000_tighten_platform_learning_path_lifecycle/migration.sql` | Platform catalog table constraints and published-version trigger | SELECTED-REGION TRACE: DB immutability trigger exists for Platform Learning Path versions, distinct from CourseVersion; tightened migration requires approved review/non-self-review to publish. |
| `tests/e2e/nextedu-simplification-authoring.spec.ts` | direct DELETE cleanup call for a fresh unpublised Course draft | CASE TRACE: demonstrates suite caller for draft cleanup only. It does not test archived/published/history-bearing Course deletion. |
| `apps/web-client/src/components/instructor/goal-pack-structured-editor.tsx` | `unitForm` and `unitInput` serialized fields | SELECTED-REGION TRACE; synthetic helper diagnostic only, no browser round-trip. |
| `apps/web-client/src/app/actions/admin/learning-foundation.ts` | legacy path-version read action and Foundation draft actions | SELECTED-REGION TRACE; no global Web caller-absence proof. |
| `apps/web-client/src/app/(admin)/admin/learning-foundation/page.tsx` | page call to `getAdminPathVersionsAction` | SELECTED-REGION TRACE; only the relevant Admin page. |
| `scripts/seed/pre-m6-learning-paths.ts` | development population path uses Course Admin catalog APIs | SELECTED-REGION TRACE; seed success is not normal Admin operation evidence. |
| `tests/e2e/creator-closure-continuity.spec.ts` | closure assertion at line 553 and surrounding cleanup/identity check | CASE TRACE; runtime evidence is the recorded bounded E2E result. |

## Course cases whose source join missed dynamic imports

The prior case-register join left nine Course rows with an empty `sourceAndCaller`. Eight tests use top-level `await import()` for `CourseController`, which the earlier static import capture did not recognize; the ninth is intentionally test-local. The joiner now captures static imports and literal dynamic `await import()` paths as candidates. The paths below are not proof that the unit tests exercise the registered production route.

| Case IDs | Test behavior and direct invocation | Production source/caller trace | Limit |
|---|---|---|---|
| `TC-c99cc5ec9fe8`, `TC-13deaa6fe69e`, `TC-8bc0f1749008`, `TC-d4c8a792ac1f`, `TC-1a3640369f58` | `course-draft-revision.test.ts` dynamically imports `CourseController`; each case invokes `updateCourse` directly. The file mocks Auth eligibility as allowed, cache, Prisma and response objects. Assertions cover stale-revision 409/no write, compare-and-set increment, authoring draft persistence, missing-revision 400/no write, and pending price while live price stays unchanged. | `CourseController.updateCourse` is registered by `CourseModule`, imported by `AppModule`, and handles `PUT /api/courses/:id`. Web `updateCourseAction` in `apps/web-client/src/app/actions/instructor/courses.ts` calls `/course/api/courses/:id`; the Instructor course editor page calls the action for its saves. Kong's protected Course route requires JWT. Controller guards include Auth, active-account and role checks, then owner check and the revision logic. | Controller unit evidence only; no live Web/Kong call, DB concurrency, or full editor round-trip is established. The mocked eligibility is outside these assertions. |
| `TC-5bbe9724e6ea` | The same revision test file dynamically imports `CourseController`; the case directly invokes `getInstructorCourseById`. It asserts the Prisma lookup is scoped by course id and `instructorId`, and the response contains `authoringDraft`. | Handler is registered through `CourseModule`/`AppModule` at `GET /api/instructor/courses/:id`. `getCourseByIdAction` calls that route; Instructor course editor and detail pages use the action. Kong does not include this route in its public GET allowlist. | Unit test uses mocked Prisma and response objects; no authenticated route/API or actual owner record was exercised. |
| `TC-01bdf2beb1f8` | `course-discovery-visibility.test.ts` dynamically imports `CourseController`; the case calls `listCourses` directly. Assertions require the development-only slug exclusions in the result, category counts and price aggregate. | `CourseController.listCourses` uses `publicCourseCatalogWhere` and is registered through `CourseModule`/`AppModule`. Web `getPublicCoursesAction` calls `/course/api/courses`; the home page and dashboard use the action. Kong's public GET route allowlists this path and removes caller-supplied identity headers. | The test uses mocked Prisma/cache and asserts query predicates, not returned live database visibility or a browser journey. |
| `TC-48e01fab7668` | The discovery test dynamically imports `CourseController`; the case calls `getCourseBySlug` directly. It asserts an acceptance-only item is not returned as a related recommendation while canonical detail remains available, and Auth unavailability removes recommendations. | The handler uses `publicCourseCatalogWhere` for related courses and is registered through `CourseModule`/`AppModule`. Public course detail calls `getPublicCourseDetailAction` from `/courses/[slug]`, which requests `/course/api/courses/:slug`; Kong's public GET route allowlists this path. | Mocked Prisma and Auth calls only; no live public discovery or Auth outage request was made. |
| `TC-8a968ad4d9eb` | `course-backfill.test.ts` defines and invokes its own `buildCourseVersionV1FromLegacy` helper. No Course product-source import or production caller is captured. | **UNKNOWN for a production caller of this test helper.** The separate `scripts/backfill-phase2-course-versions.ts` production path invokes `CourseVersionService.publish` and pins enrollment signals; that is not the transformation helper exercised by this test. | Retain only as local transformation-shape evidence. It does not test production backfill, DB idempotency, or enrollment pinning. |

`audit-case-register.json` now has the eight caller traces and one explicit `UNKNOWN` disposition. The test-map join count is unchanged: 82 files, 515 declarations, 639 variants. The dynamic-import repair reduced `NO PRODUCT SOURCE IMPORT CAPTURED` from 33 to one. Eleven additional rows import supporting seed/protocol scripts or `@lms/kafka-client`; the updated map marks those as `SUPPORTING IMPORTS ONLY`, not as Course-service routes.

## Platform Catalog registration and internal owner caller

| File | Reviewed region / question | Status and limit |
|---|---|---|
| `services/course-service/src/catalog/learning-path-catalog.controller.ts` | Public list/detail, Admin create/next-version/update/review/publish/withdraw, and internal immutable-version snapshot decorators and guards | SELECTED-REGION TRACE; no controller runtime/API invocation. Admin writer handlers use Auth, active-account and Role guards plus `Roles('ADMIN')`; expected-updated timestamps protect draft changes. Internal snapshot uses `InternalGuard`; no `InternalScopes` decorator was found on this handler. |
| `services/course-service/src/catalog/catalog.module.ts`, `services/course-service/src/app.module.ts` | Controller/provider registration | SELECTED-REGION TRACE: `CatalogModule` registers controller and service and is imported by `AppModule`. |
| `services/course-service/src/catalog/learning-path-catalog.service.ts` | Owner snapshot and lifecycle reads; draft CRUD/publish; Course/Pack reference validation | SELECTED-REGION TRACE for `getSelectionSnapshot`, plus selected draft/publish and reference-resolution regions. It reads/writes Course-owned catalog and pack tables through the Course Prisma client; no cross-service database access is inferred. Not a full service audit. |
| `services/learning-service/src/lib/course-client.ts` | `getCatalogSelectionSnapshot` request URL, `internalHeaders('learning-service')`, response validation and unavailable behavior | SELECTED-REGION TRACE: Learning calls the Course owner endpoint directly using the service URL, not Kong; the helper supplies `x-internal-call`, `x-internal-secret`, `x-internal-token`, and trace ID. No live call in this audit. |
| `packages/nestjs-common/src/guards/internal.guard.ts`, `packages/nestjs-common/src/governance.ts` | Scoped internal caller validation and header construction | SELECTED-REGION TRACE: guard requires configured shared secret, known caller and a matching scoped token by default; token may be disabled by `INTERNAL_REQUIRE_SCOPED_TOKEN=false`. The Catalog snapshot has no explicit required-scope decorator, so guard-level known-caller/token checks apply, with no endpoint-specific scope assertion. Secret values were not read. |
| `services/learning-service/src/foundation/goal-journey.service.ts`, `services/learning-service/src/foundation/foundation.controller.ts` | Consumer sites for exact catalog selection snapshots | SELECTED-REGION TRACE: journey evaluation and Foundation create/read/repair paths call the Course owner client and preserve exact version/hash checks. Caller assertions/tests are separate from Course endpoint guard/runtime evidence. |
| `apps/web-client/src` | Search for normal Admin writer call paths | No Web caller for `/api/admin/learning-path-catalog` mutations found in the inspected Web source. The route exists in Course; seed code calls owner APIs for bounded population. This is not proof that no external operator or non-Web caller exists. |

## Non-Course imports in Course test rows

| Test source | Imported source | Evidence boundary |
|---|---|---|
| `services/course-service/test/draft-assistance/phase23-benchmark-core.test.ts` | `scripts/phase23-benchmark-core.ts`, `scripts/seed/canonical-content.ts` | Historical protocol/helper assertions and current seed consistency only; no Course controller or provider request is invoked by these cases. |
| `services/course-service/test/goal-pack/canonical-content.test.ts` | `scripts/seed/canonical-content.ts` | Checks seed data shape/content constraints; does not demonstrate editorial approval or service persistence. |
| `services/course-service/test/lib/kafka-consumer.test.ts` | `@lms/kafka-client` (`packages/kafka-client/src/index.ts`) | Tests the shared event schema/validator directly; does not invoke the Course Kafka worker or consumer lifecycle. |

## Course test direct-import candidates

The Course test map contains 482 declaration-to-import references and 64 distinct source path strings. Each entry below is a **DIRECT-IMPORT CANDIDATE ONLY** unless the selected-region trace table above names a specific symbol. Remaining content/callers/registration are UNKNOWN; this list does not imply they were deep-reviewed. The extensionless `course/course-version.service` entry aliases the `.ts` candidate and is not counted as a separate physical file.

| Candidate | Review status |
|---|---|
| `services/course-service/src/admin/admin.controller.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/auth/active-account.guard.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/catalog/learning-path-catalog.service.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/catalog/learning-path-catalog.validation.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/common/filters/course-exception.filter.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/common/middleware/fault-injection.middleware.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/course/course.controller.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/course/course-version.service` | IMPORT-PATH ALIAS; semantic status UNKNOWN |
| `services/course-service/src/course/course-version.service.ts` | DIRECT-IMPORT CANDIDATE ONLY; selected `publish` trace only |
| `services/course-service/src/course/course-version.validator.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/discovery/public-discovery.controller.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/discovery/public-discovery.query.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/discovery/public-discovery.service.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/discovery/public-discovery-v2.service.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/draft-assistance/draft-assistance.controller.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/draft-assistance/draft-assistance.schema.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/draft-assistance/draft-assistance.service.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/draft-assistance/grounded-entailment-v4.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/draft-assistance/public-source-references.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/draft-assistance/rejected-output-diagnostics.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/draft-assistance/s2-operations.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/draft-assistance/source-policy.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/draft-assistance/source-quote-spans.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/draft-assistance/text-provider.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/draft-assistance/text-provider-v4.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/draft-assistance/unit-explanation.controller.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/draft-assistance/unit-explanation.domain.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/foundation/foundation.controller.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/goal-pack/contribution-metadata.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/goal-pack/contribution-publication.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/goal-pack/contribution-review.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/goal-pack/goal-pack.controller.ts` | DIRECT-IMPORT CANDIDATE ONLY; selected handlers only |
| `services/course-service/src/health/health.controller.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/instructor/instructor.controller.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/internal/internal.controller.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/internal/transcript-entitlement.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/lib/auth-client.ts` | DIRECT-IMPORT CANDIDATE ONLY; selected helper only |
| `services/course-service/src/lib/learning-client.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/lib/lesson-ai-context.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/lib/media-client.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/lib/transcript-context.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/prisma/prisma.service.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/scripts/data/java-backend-core.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/scripts/data/java-backend-foundation.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/scripts/data/java-backend-simplified.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/scripts/data/learning-path-manifests.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/scripts/data/pre-m6-learning-path-population.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/technology/adapters/ai-official-blog.adapter.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/technology/adapters/generic-rss.adapter.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/technology/adapters/github-release.adapter.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/technology/adapters/github-trending.adapter.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/technology/feed-policy.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/technology/pipeline/deduplicator.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/technology/pipeline/enricher.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/technology/pipeline/ranking.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/technology/pipeline/readme-extractor.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/technology/pipeline/release-evaluator.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/technology/pipeline/release-extractor.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/technology/technology.controller.ts` | DIRECT-IMPORT CANDIDATE ONLY; selected draft path only |
| `services/course-service/src/technology/technology-feed-cache.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/technology/technology-ingestion.service.ts` | DIRECT-IMPORT CANDIDATE ONLY; selected bootstrap/refresh trace only |
| `services/course-service/src/technology/technology-internal.controller.ts` | DIRECT-IMPORT CANDIDATE ONLY; selected refresh trace only |
| `services/course-service/src/technology/technology-retention.service.ts` | DIRECT-IMPORT CANDIDATE ONLY |
| `services/course-service/src/technology/types/technology.types.ts` | DIRECT-IMPORT CANDIDATE ONLY |

## Inventory and open review status

The repository-wide [source accounting](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/blob/82063e0514db9204f2cad6ca9295ab0351a5b9c0/tasks/audits/next-stage/core-audit/source-accounting.json) statically accounts for 1,216 authored files; its own limits say static import/route parsing does not establish module registration, body/service policy, dynamic consumers or semantic review. This shard did not deep-review all Course files, migrations, schema/index/FK behavior, every catalog/service route, all seed/reset scripts, or all imports above. Their per-file semantic disposition remains UNKNOWN. The 82 Course test files, 515 declaration reviews, captured setup and exact runner joins are in [course-test-map.json](https://github.com/thanhbinh21/NexEdu-Multi-Agents-Platform/blob/82063e0514db9204f2cad6ca9295ab0351a5b9c0/tasks/audits/next-stage/core-audit/course-test-map.json); that test-case ledger does not substitute for owner source review.


## Per-file source review status (Course source/config)

Scope: **119 tracked source/config files** (115 under `src/` plus four service configuration files). `services/course-service/prisma/schema.prisma` is separately accounted; 36 migration SQL files and `migration_lock.toml` remain a separate schema/migration scope. Status describes physical source review depth only: FULL does not imply full caller/runtime acceptance; SECTION means the named region was read; UNKNOWN means only static accounting/import-candidate evidence exists.

Counts: **2 FULL, 15 SECTION, 102 UNKNOWN**.

| File | Status | Evidence limit |
|---|---|---|
| `services/course-service/.env.example` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/nest-cli.json` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/package.json` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/admin/admin.controller.ts` | SECTION | Selected source region only; see selected trace tables below and above. |
| `services/course-service/src/admin/admin.module.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/app.module.ts` | SECTION | Selected source region only; see selected trace tables below and above. |
| `services/course-service/src/auth/active-account.guard.ts` | FULL | Entire file read; source semantics only. |
| `services/course-service/src/catalog/catalog.module.ts` | SECTION | Selected source region only; see selected trace tables below and above. |
| `services/course-service/src/catalog/learning-path-catalog.controller.ts` | SECTION | Selected source region only; see selected trace tables below and above. |
| `services/course-service/src/catalog/learning-path-catalog.service.ts` | SECTION | Selected source region only; see selected trace tables below and above. |
| `services/course-service/src/catalog/learning-path-catalog.validation.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/category/category.controller.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/category/category.module.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/chapter/chapter.controller.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/chapter/chapter.module.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/common/filters/course-exception.filter.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/common/http.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/common/middleware/fault-injection.middleware.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/course/course.controller.ts` | SECTION | Selected source region only; see selected trace tables below and above. |
| `services/course-service/src/course/course.module.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/course/course-version.service.ts` | SECTION | Selected source region only; see selected trace tables below and above. |
| `services/course-service/src/course/course-version.validator.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/course/public-course-visibility.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/discovery/public-discovery.controller.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/discovery/public-discovery.module.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/discovery/public-discovery.query.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/discovery/public-discovery.service.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/discovery/public-discovery-v2.service.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/dlq/dlq.controller.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/dlq/dlq.module.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/draft-assistance/draft-assistance.controller.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/draft-assistance/draft-assistance.module.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/draft-assistance/draft-assistance.schema.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/draft-assistance/draft-assistance.service.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/draft-assistance/grounded-entailment-v4.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/draft-assistance/grounded-output.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/draft-assistance/public-source-references.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/draft-assistance/rejected-output-diagnostics.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/draft-assistance/s2-operations.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/draft-assistance/source-policy.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/draft-assistance/source-quote-spans.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/draft-assistance/text-provider.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/draft-assistance/text-provider-v4.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/draft-assistance/unit-explanation.controller.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/draft-assistance/unit-explanation.domain.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/draft-assistance/unit-explanation.service.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/foundation/foundation.controller.ts` | SECTION | Selected source region only; see selected trace tables below and above. |
| `services/course-service/src/foundation/foundation.module.ts` | FULL | Entire file read; source semantics only. |
| `services/course-service/src/goal-pack/contribution-maintenance.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/goal-pack/contribution-metadata.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/goal-pack/contribution-publication.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/goal-pack/contribution-review.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/goal-pack/goal-pack.controller.ts` | SECTION | Selected source region only; see selected trace tables below and above. |
| `services/course-service/src/goal-pack/goal-pack.module.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/goal-pack/goal-pack-lock.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/goal-pack/goal-pack-visibility.ts` | SECTION | Selected source region only; see selected trace tables below and above. |
| `services/course-service/src/health/health.controller.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/instructor/instructor.controller.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/instructor/instructor.module.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/internal/internal.controller.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/internal/internal.module.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/internal/transcript-entitlement.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/lesson/lesson.controller.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/lesson/lesson.module.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/lib/audit.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/lib/auth-client.ts` | SECTION | Selected source region only; see selected trace tables below and above. |
| `services/course-service/src/lib/http.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/lib/kafka-consumer.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/lib/kafka-producer.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/lib/learning-client.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/lib/lesson-ai-context.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/lib/load-env.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/lib/media-client.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/lib/prisma.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/lib/prisma-adapter.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/lib/prisma-errors.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/lib/process-mode.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/lib/transcript-context.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/lib/transcript-jobs.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/main.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/prisma/prisma.module.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/prisma/prisma.service.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/reconciliation/reconciliation.controller.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/reconciliation/reconciliation.module.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/scripts/backfill-phase2-course-versions.ts` | SECTION | Selected source region only; see selected trace tables below and above. |
| `services/course-service/src/scripts/backfill-transcript-stt.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/scripts/data/java-backend-core.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/scripts/data/java-backend-foundation.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/scripts/data/java-backend-simplified.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/scripts/data/learning-path-manifests.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/scripts/data/pre-m6-learning-path-population.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/scripts/seed-phase16-foundation.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/scripts/seed-phase16-multi-domain.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/scripts/seed-phase2-foundation.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/scripts/seed-phase9-goal-pack.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/scripts/verify-phase20-content-readiness.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/technology/adapters/ai-official-blog.adapter.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/technology/adapters/generic-rss.adapter.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/technology/adapters/github-release.adapter.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/technology/adapters/github-trending.adapter.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/technology/adapters/index.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/technology/feed-policy.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/technology/pipeline/deduplicator.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/technology/pipeline/enricher.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/technology/pipeline/normalizer.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/technology/pipeline/ranking.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/technology/pipeline/readme-extractor.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/technology/pipeline/release-evaluator.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/technology/pipeline/release-extractor.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/technology/technology.controller.ts` | SECTION | Selected source region only; see selected trace tables below and above. |
| `services/course-service/src/technology/technology.module.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/technology/technology-feed-cache.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/technology/technology-ingestion.service.ts` | SECTION | Selected source region only; see selected trace tables below and above. |
| `services/course-service/src/technology/technology-internal.controller.ts` | SECTION | Selected source region only; see selected trace tables below and above. |
| `services/course-service/src/technology/technology-retention.service.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/technology/types/technology.types.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/workers/enrollment.worker.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/src/workers/transcript.worker.ts` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |
| `services/course-service/tsconfig.json` | UNKNOWN | Static accounting/direct-import candidates only; semantic review not performed. |

## Foundation legacy route-gate trace — reconciliation pending

| File | Reviewed region | Status and limit |
|---|---|---|
| `services/course-service/src/foundation/foundation.module.ts` | Entire module (lines 1–8): registers `FoundationController`; provides only `AuthGuard` and `RoleGuard`. | FULL file read; registration evidence only. |
| `services/course-service/src/foundation/foundation.controller.ts` | Legacy `createPath` schema and handler (lines 24–35, 212–250); guarded write routes (lines 252–339); framework creation/publish and path-version creation/publish (lines 417–548). | SECTION trace. These handlers use `AuthGuard` plus `RoleGuard` and `Roles('INSTRUCTOR','ADMIN')`, with handler-local ownership checks where applicable. No `ActiveAccountGuard` or `checkCreatorMutationEligibility` call appears in these reviewed regions. `createPathSchema.status` accepts `DRAFT` or `PUBLISHED` (default `DRAFT`); `createPath` persists `input.status` directly. The framework/path-version publish handlers set `PUBLISHED` directly after their local structural/ownership checks. This is a source trace, not a newly classified product finding. |
| `services/course-service/test/auth/active-account-routes.test.ts` | Whole-file route list (lines 16–56). | Test excludes Foundation routes from its selected 17 Course authoring/profile routes; therefore its PASS does not cover this controller. No runtime request was made. |

M4 register E11 and Course audit F04 already discuss legacy Foundation writer gates and backend-only/seed-script-only use. Reconcile this exact route trace against those existing dispositions and the current Product Roadmap before promoting it to a finding; it may overlap current-account/eligibility findings. Do not infer normal Admin/Creator flow, intentional active-account coverage, or an implementation mandate from this source-only trace.

## Schema and migration review boundary

Keep schema and migration work separate from the 119 source/config rows above: `prisma/schema.prisma` has a SECTION trace for Course/version/enrollment/moderation/chapter relations, and seven of 36 Course migration SQL files have SECTION traces. Those seven are the five Course version/draft migrations and two Platform Learning Path Catalog lifecycle migrations named in the trace tables above. The remaining **29/36 SQL migrations are UNKNOWN**; `prisma/migrations/migration_lock.toml` is UNKNOWN. No migration has a FULL semantic review claim. The source and migration limits remain open for the root audit gate.
