# ADR-006: Course Versioning Aggregate and Sole Publish Command

## Status
Accepted

## Date
2026-08-19

## Context
In the original implementation, `Course`, `Chapter`, and `Lesson` entities were directly mutable at any time. When an instructor updated or deleted lessons in a published course, the total lesson count changed dynamically, causing calculation anomalies and altering the denominator for enrolled learners mid-flight. Furthermore, publishing was possible either through a dedicated publish endpoint or by updating the course status directly via `PUT /api/courses/:id`.

## Decision
1. **Stable Course Aggregate with Immutable Versions:**
   - `Course` represents the stable catalog identity (slug, category, instructor, commercial metadata).
   - Each course contains multiple `CourseVersion` records with statuses: `DRAFT`, `PUBLISHED`, `RETIRED`.
   - Publishing creates or transitions a `CourseVersion` into an immutable `PUBLISHED` state containing `SectionVersion` and `LessonVersion` snapshots, a structured Course Promise (outcomes, requirements, target audience, workload), and a `CompletionPolicySnapshot`.
   - Once `PUBLISHED`, a `CourseVersion` and its child versions can never be updated or deleted. Subsequent changes require editing a `DRAFT` version.

2. **Sole Publish Command:**
   - Publishing is exclusively executed through the canonical command `POST /api/courses/:id/publish` (or internal publish orchestrator).
   - Direct status manipulation via generic update (`PUT /api/courses/:id`) with `status=PUBLISHED` is prohibited and rejected with `409/422`.
   - Publish command is idempotent (keyed by course & version) and validates all invariants (thumbnail, structured promise, at least 1 lesson, valid price, readiness of media/transcripts and assessment dependencies).

3. **Curriculum Typing and Source Separation:**
   - Lessons are typed strictly as `lessonType = VIDEO | ARTICLE`.
   - `videoSource = UPLOAD | YOUTUBE` is an attribute strictly of `VIDEO` lessons, not a standalone content type.

## Consequences
- Guarantees curriculum immutability for enrolled students.
- Preserves historical accuracy for completed courses.
- Enables safe draft editing while a course is actively published.
