# ADR-007: Enrollment Pinning and Version-Bound Learner Evidence

## Status
Accepted

## Date
2026-08-19

## Context
Previously, `Enrollment` only referenced `(userId, courseId)`. As courses evolved and curriculum was edited or expanded, students' progress percentages and completion requirements fluctuated because completion was evaluated against live mutable course totals rather than the specific curriculum version the student originally enrolled in.

## Decision
1. **Enrollment Pinning:**
   - Every `Enrollment` record must explicitly store and pin a `courseVersionId`.
   - When a user purchases a course (via VNPay) or enrolls in a free course, the enrollment pins the active `PUBLISHED` `CourseVersion` at that moment.
   - Payment order snapshots and Kafka event `learning.enrollment.created.v2` carry `course_version_id`.
   - Subsequent course republishes create new `CourseVersion` numbers but never alter existing students' pinned version or completion requirements.

2. **Separation of Resume State and Completion Evidence:**
   - `LessonResumeState` tracks ephemeral watch position/timestamp and playback state.
   - `LessonCompletionEvidence` is an append-only, verified record storing the exact rule and evidence snapshot for a given `(enrollmentId, lessonVersionId)`.
   - Client-reported booleans are never accepted directly as educational completion evidence.

## Consequences
- Guarantees predictable progress denominators and stable completion criteria.
- Prevents syllabus updates from breaking in-progress enrollments.
- Migration to a newer course version requires an explicit, audited migration command.
