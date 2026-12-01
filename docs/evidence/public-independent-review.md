# Creator Public Discovery Independent Review

Date: 2026-11-28
Scope: C01/C02, public discovery source review in the `d719/nexedu` checkout. No product source edits, database changes, runtime changes, or provider calls were made.

## Findings and disposition

### Closed in current Catalog source: directory database paging and path search fanout

The current `InstructorController.listInstructors` applies profile filtering, scoped aggregates, deterministic ordering and `LIMIT/OFFSET` in SQL before returning the page. Ratings use the review-count weighted mean and expose the count. Public path card search now uses an escaped correlated `EXISTS` on the path creator profile instead of fetching every matching profile ID into an `IN` list; path cards and Content summaries remain paged/batched.

These source changes were independently inspected after integration. The browser run below used the shared F: Development Web/Catalog runtime reported ready by the root agent. Database query-plan/cold-warm measurements and a >100-record fixture boundary were not executed, so scale/performance acceptance remains open.

### Open capacity contract: Auth Creator projection truncates at 500

`services/auth-service/src/internal/internal.service.ts` returns the first 500 eligible Creator IDs, ordered by user ID, with `candidateCount` and `truncated`. Catalog `auth-client.ts` validates these fields. A Catalog-side fail-closed guard is now implemented: truncated projections map to the existing unavailable result rather than being treated as complete. This avoids incomplete directory totals and false profile 404s. The focused regression test passed; Catalog build and runtime restart are still pending, so this safeguard is not yet active in the shared Catalog process. A coordinated cursor-paged Auth contract and complete-fetch strategy remains the longer-term path beyond 500 creators.

## Verified from source

- Public Content listing applies published/visible/available/open visibility, `CONTENT` kind, and optional creator ID in the Catalog query before `findMany` and `count`; profile Content calls the slug-scoped public route.
- Public Creator Path cards filter to published, unarchived, visible schema v2 rows; page size is capped at 50, price filtering/sorting and page selection happen in SQL, and Content metadata is batch-loaded for the returned page.
- Public path and profile GET paths contain no writes or lazy profile creation.
- Creator directory limits its returned page and uses a review-count weighted mean (`sum(course average × ratingCount) / sum(ratingCount)`), with explicit review count and no-review copy.
- Public states use actionable, generic Vietnamese errors; no raw backend error is rendered in the reviewed routes.

## Browser and unit verification

`tests/e2e/creator/creator-public-discovery-acceptance.spec.ts` was run against the shared F: Development Web/Catalog routes using standard Playwright config and `E2E_DISABLE_ARTIFACTS=true`. Final run: **2 passed, 0 skipped**, exit 0, 17.5s. It covered directory/content/path read-only search, sort URL state, reload/back, Creator profile click and direct reload, separate Content/Path sections, Axe with zero serious/critical violations on Content/Path/Profile, and horizontal-overflow checks at 390/720/820/1440 CSS-pixel widths. Search submission used Enter. No screenshots, video or trace were retained. The directory profile selector was broadened after an earlier run skipped due to querying only under `main`; the final no-skip run found a profile and passed.

One final-run sample per route (HTML bytes; DOM element count; navigation duration; transfer bytes as reported by PerformanceResourceTiming): Directory 158,259; 411; 970 ms; 2,388,021. Content 191,487; 623; 827 ms; 10,173. Paths 65,012; 245; 403 ms; 138,449. Profile 93,759; 458; 746 ms; 41,784. These are single Development browser observations with warm/cache-sensitive resources, not p95, cold-start, or production SLA evidence.

The headless Chromium session did not respond to browser zoom keyboard shortcuts (`devicePixelRatio` remained 1). A 720 CSS-pixel reflow check passed, but true 200% browser zoom remains unverified. Error/partial API runtime states and measured >100-row owner query behavior also remain unverified.

The Catalog Auth projection regression test was added test-first. RED: 42 passed, 1 failed for the intended truncated projection assertion. GREEN: `pnpm --filter @lms/catalog-service exec vitest run test/lib/auth-client.test.ts` passed 43/43. The Catalog source guard still needs build/runtime activation. Playwright test discovery also passed via the standard config; the dedicated Creator config omits this new spec from its explicit `testMatch`.

Disposition: real public routes and the exercised UI journey passed in Development. C01/C02 are **not fully accepted** until the fail-closed Catalog change is built/restarted and the remaining zoom, query-scale and failure-state evidence is addressed or explicitly deferred by the product owner.
