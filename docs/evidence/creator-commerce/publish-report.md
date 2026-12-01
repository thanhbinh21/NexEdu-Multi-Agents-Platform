# C05 publication safety report

## Change

`CourseVersionService.publish` now compares the draft revision read for snapshot construction with the revision read under the Course row lock. If an authoring command committed between those reads, publish returns a conflict before retiring an existing version or writing a new version or Course projection. Existing authoring writers use the same Course lock and increment `draftRevision` transactionally. The separate approved-submission command publishes its already-approved immutable version under its own Course lock and remains unchanged.

The fix is source-only. It adds no schema, migration, dependency, API, or eligibility change. The existing fingerprint check and same-fingerprint idempotent publication remain in place.

## RED / GREEN

- RED: `node ../../scripts/with-development-database.mjs --service course -- pnpm exec vitest run test/course/course-publish.test.ts --maxWorkers=1` — 42 passed, 1 failed as expected: the injected post-snapshot lesson edit published stale content instead of rejecting.
- GREEN: same command after the revision comparison — 43 passed.
- Guarded DB interleaving: `node ../../scripts/with-development-database.mjs --service course -- pnpm exec vitest run test/course/course-publish-concurrency.database.test.ts --maxWorkers=1 --reporter=verbose` — 1 passed against the existing Catalog Development database. Owned fixture IDs: Course `b9de1284-b12b-41af-9d6d-b6657a299f47`, Chapter `fc7913c2-a6ea-4ace-bdce-72f6433293fe`, Lesson `4fe7eb9f-ef2d-4b26-ba12-be811eab7a48`; actor is a generated Creator UUID. The test commits an edit through `LessonService.update` after capturing the stale Course read; confirms conflict/no version; retries the fresh draft; confirms idempotency; deletes only its Course fixture graph; and asserts the Course row is gone. No order, enrollment, review submission, receipt, learner evidence, service restart, migration, or shared-data mutation was part of this test.
- Focused publish/version/preflight/database set: same wrapper with `test/course/course-publish.test.ts test/course/course-version.service.test.ts test/course/course-publish-preflight.test.ts test/course/course-publish-concurrency.database.test.ts --maxWorkers=1` — 4 files, 70 passed.
- Full Catalog suite: `node ../../scripts/with-development-database.mjs --service course -- pnpm exec vitest run --exclude "dist/**" --maxWorkers=1` — 69 files, 521 passed, 0 failed; one existing `TRANSCRIPTION_DISABLED` warning from an unrelated transcription test.
- Build: `pnpm exec nest build` from `services/catalog-service` — exit 0.
- `git diff --check` — no whitespace errors.

## Scope and remaining limits

Changed files: `course-version.service.ts`, `course-publish.test.ts`, and `course-publish-concurrency.database.test.ts`. The DB test validates the Catalog service boundary against its normal Development DB; it does not claim full HTTP/Kong/Creator eligibility or learner readback E2E evidence. Review the diff before integration; no commit or push was made.
