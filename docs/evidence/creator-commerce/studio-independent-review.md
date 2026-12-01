# Studio independent review

Date: 2026-11-28 (checkout source review; no browser/runtime observation)

## Findings

1. **Fixed — Web compile errors in Studio changes.** The overview page still referenced `BookOpen` and `Users` after removing their imports; the sales status select produced an unrestricted `string`; and the new overview test supplied incomplete `CourseDto` objects. Restored the icons, constrained the selected status to the existing order-status union (with an allowlist check), and completed the existing metric fixtures. The focused metric test passed afterward. No Studio type errors remain in the final Web typecheck output.
2. **No source-level blocker found in the reviewed C04/C07/C11 paths.** Sidebar routes include reviews and orders; overview metrics distinguish available/partial/unavailable facts and avoid rendering unavailable values as zero; learner rows/KPIs/export are tied to the currently loaded course/filter/page scope; the export uses the existing Creator CSV helper and disables download without current-page data; the sales page calls the actor-scoped Creator sales action and renders only sale fields; unexpected avatar deletion failures use a safe Vietnamese fallback.
3. **Acceptance remains incomplete.** No real browser, service, or owner readback/reload was run in this lane. C04 responsive/mobile navigation and unsaved-navigation behavior, C07 stale-response/export behavior and queue retry behavior, and C11 Creator sales ownership/privacy still need the integrated browser/API verification specified by the plan. The change report’s focused test result (8 files/11 tests) is historical to that implementation run; this review independently reran only the overview metric test (1 file/1 test).

## Checks

- `pnpm exec tsc --noEmit` from `apps/web-client`: **exit 0** on final run. The initial run also reported Public/root-owned DTO and `DiscoveryLayout` errors; those disappeared during concurrent shared-worktree updates. This lane did not edit those Public files, so the final typecheck is checkout-wide evidence rather than attribution to this review.
- `pnpm exec vitest run src/components/creator-content/creator-overview-metrics.test.tsx --config vitest.config.ts --maxWorkers=1` from `apps/web-client`: **1 test passed**.
- `git diff --check`: clean at review time.

## Scope and limitations

Reviewed against C04, C07, and C11 acceptance in `docs/roadmap/NEXEDU-CREATOR-EXPERIENCE-AND-COMMERCE-MASTER-PLAN.md`. Existing changes in `creator-resource-editor.tsx` that add `expectedDraftRevision` were preserved. This is source/type/unit-test evidence only, not integrated technical acceptance or human validation.
