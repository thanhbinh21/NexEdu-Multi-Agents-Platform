# Phase 9 — Implementation walkthrough

**Status:** `IMPLEMENTED — VERTICAL SLICE; EXIT GATE OPEN`  
**Date:** 2026-09-06

## 1. Source and boundary check

Phase 8 established Course Service as the owner of published content definitions and Learning Service as the owner of learner access/evidence. The existing schema already contained the additive goal-pack/unit tables and migration baseline. The implementation therefore reused that boundary instead of creating a new service or authoring framework.

Existing course/version and lesson references remain optional content links in the unit contract, while the publish guard requires a published course and course version for the first paid/content-container slice. Learner access is checked by an internal enrollment call; the Course Service never reads the Learning Service database.

## 2. Content contract and lifecycle

The new Course Service controller at `services/course-service/src/goal-pack/goal-pack.controller.ts` implements:

- curator draft creation at `POST /api/goal-packs`;
- owner/admin draft listing at `GET /api/admin/goal-packs`;
- guarded publish at `POST /api/goal-pack-versions/:versionId/publish`;
- published learner pack list/detail at `GET /api/goal-packs` and `GET /api/goal-packs/:key`;
- direct unit detail at `GET /api/learning-units/:unitId`.

Publish checks that every target claim is represented by an assessment/rubric blueprint, prerequisites reference existing unit keys without cycles, source references carry a version, and course/version references are published and consistent. A new published version retires the previous published version for the same pack. Published content is not edited in place.

The seed script [`seed-phase9-goal-pack.ts`](../../../services/course-service/src/scripts/seed-phase9-goal-pack.ts) is intentionally fail-closed when no matching published course exists. It does not run automatically and does not fabricate IDs or database state.

## 3. Learner and curator surfaces

The Web Client now exposes:

- the [`learning-packs` entry page](../../../apps/web-client/src/app/learning-packs/page.tsx) and its dynamic pack route, which show target claims, prerequisites and direct unit links;
- the dynamic `learn/unit/:unitId` route, which shows the mental model, examples/counterexamples, misconceptions, trade-offs, verification cues and versioned sources;
- the Goal learning packs section in the admin Learning Foundation page for draft/published governance and publish action.

The learner page explains that the assessment blueprint is not an attempt or mastery result. Opening a unit does not complete a course, create evidence or alter the learning path.

## 4. Verification performed

- Course Service Prisma schema was generated with the repository-local Prisma engine override because the default generator attempted a blocked network download.
- `prisma validate` passed.
- Course Service build passed after rebuilding the existing `@lms/types` package, which had stale generated declarations for the pre-existing foundation controller imports.
- Focused Goal Pack tests passed: prerequisite DAG acceptance/cycle rejection, target-claim publish guard and valid publish/retire transition.
- Web Client TypeScript check passed.
- Web Client lint passed with zero errors; existing repository warnings remain.
- No migration, seed, Docker, runtime browser journey or participant data was run. The repository `.env` target was not treated as a disposable database.

## 5. Open evidence and handoff

Phase 9 still needs a disposable/local schema apply, a real draft-to-published fixture, and UI acceptance through the normal gateway before its exit gate can close. Those checks must record revision, environment, fixture scope and access outcome.

Phase 10 consumes `targetClaims` and `assessmentBlueprint` as content input. It must not infer mastery from pack publication or unit opening. Phase 9 also leaves personalized path selection, gap/mastery, Agent and career expansion outside its boundary.
