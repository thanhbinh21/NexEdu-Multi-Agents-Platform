# Public Creator C01+C02 implementation report

## Implemented in this worktree

- `services/catalog-service/src/modules/course/application/course-query.service.ts`: public catalog query accepts an allowlisted `creatorResourceKind` and a validated `instructorId`; both participate in the cache key so Content results/counts are filtered before paging.
- `services/catalog-service/src/modules/instructor/instructor.controller.ts`: the existing instructor Content endpoint accepts an optional resource discriminator and returns it in summary rows; omitted discriminator preserves the old mixed array behavior. Creator Directory now searches eligible profile fields and approved expertise matches in SQL, aggregates public course/content/path/review metrics in SQL, and counts/sorts/pages before rows leave Catalog.
- `services/catalog-service/src/modules/creator-path/application/creator-learning-path.service.ts`: public Path search/count/page predicates run in SQL. The card route filters and facets by current listed price, sorts, and pages before hydrating only page IDs; course prices and authors are batch hydrated. Author-name search uses a correlated profile `EXISTS` rather than loading every matching profile ID.
- `services/catalog-service/src/modules/creator-path/api/creator-learning-path.controller.ts`: q is bounded to 160 characters for both paginated and legacy public Path endpoints; existing non-card DTO behavior remains available.
- `apps/web-client/src/app/actions/instructor/{courses.ts,profile.ts,types.ts}`: typed callers pass the optional filters while existing positional callers remain valid.
- `apps/web-client/src/app/(public)/creator-content/page.tsx`: new standalone Content page, owner paging/search, creator scope, public cards, recovery/empty states, and navigation to Paths.
- `apps/web-client/src/app/(public)/creators/[slug]/page.tsx`: adds published Content summaries alongside profile, Paths and independent Community activity, with a separate unavailable state.
- `apps/web-client/src/app/(public)/creators/page.tsx`: exposes separate Content/Path entry points and URL-preserving page navigation.
- `apps/web-client/src/components/shared/shared-navbar.tsx`: public Creator navigation opens the Content view.
- `apps/web-client/src/components/discovery/DiscoveryLayout.tsx`: removes the inaccurate promise that every Path allows opening lessons in any order.
- Focused tests: `services/catalog-service/src/modules/course/application/course-query.service.spec.ts`, `apps/web-client/src/app/actions/instructor/courses.test.ts`.

## Contracts

- `/course/api/courses` now accepts optional `creatorResourceKind=COURSE|CONTENT|SKILL` and `instructorId`; existing parameters and response shape remain unchanged. Unknown discriminator values are ignored by the query helper; creator IDs are bounded to the existing public ID character set.
- `/course/api/instructors/:slug/courses` accepts optional `creatorResourceKind`; with no parameter its prior behavior remains. Rows now include the resource discriminator and safe Content presentation metadata when selected.
- `/course/api/creator-learning-paths/paginated?view=cards` returns `CreatorLearningPathPublicCardPageDto` with page summaries, accurate totals, and all/free/paid facets. Calls without `view=cards` preserve the previous full Path DTO. Public Directory retains its existing response envelope and fields, with `contentCount`, `pathCount`, and `reviewCount` added.
- `/creator-content?q=&page=&creatorId=` is the standalone Content view; Content and Path detail/reader URLs are unchanged.

## Verification

- Catalog focused tests: `pnpm --filter @lms/catalog-service exec vitest run src/modules/instructor/instructor.controller.spec.ts src/modules/creator-path/application/creator-learning-path.public-query.spec.ts src/modules/course/application/course-query.service.spec.ts --maxWorkers=1` passed (3 files, 5 tests). This includes the directory SQL filter predicate and paged Path author-search SQL assertions.
- Additional Catalog regressions: `pnpm exec vitest run test/course/creator-learning-path.test.ts test/course/course-discovery-visibility.test.ts --maxWorkers=1` passed (2 files, 19 tests); the Path tests assert SQL visibility/ownership filters and paging, and the Course test fixture includes the selected public summary fields.
- Follow-up focused Catalog tests: `pnpm exec vitest run src/modules/creator-path/application/creator-learning-path.public-query.spec.ts src/modules/instructor/instructor.controller.spec.ts src/modules/course/application/course-query.service.spec.ts --maxWorkers=1` passed (3 files, 5 tests).
- Web focused action tests: `pnpm --filter web-client exec vitest run src/app/actions/instructor/courses.test.ts src/app/actions/creator-learning-path.test.ts --maxWorkers=1` passed (2 files, 14 tests).
- Catalog `pnpm exec tsc --noEmit`: passed after the follow-up fixture/query adjustments.
- Web `pnpm --filter web-client exec tsc --noEmit`: passed.
- `git diff --check`: passed.
- No Development runtime, service restart, database fixture, browser, or migration was run in this lane; no public endpoint was executed against a live database after the raw SQL changes.
- No development runtime, service restart, database fixture, browser, or migration was run in this lane.

## Evidence limits

- Catalog's Auth projection remains the prerequisite for deciding which Creator accounts are publicly eligible and for matching approved expertise/specialization. Profile filtering, public metrics, sorting, total count, and paging now happen in Catalog SQL; the eligible-ID projection itself is still materialized from Auth.
- Raw SQL uses the existing Catalog schema and current public visibility predicates. It has TypeScript and focused mocked-unit evidence, but was not executed against the shared Development database in this lane.
- No rendered-browser checks were run; the owning task prohibited browser/runtime work in the shared Development window. Human usability validation remains pending.
