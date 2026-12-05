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
   - When a user purchases a course (via SePay) or enrolls in a free course, the enrollment pins the active `PUBLISHED` `CourseVersion` at that moment.
   - Payment order snapshots and Kafka event `learning.enrollment.created.v2` carry `course_version_id`.
   - Subsequent course republishes create new `CourseVersion` numbers but never alter existing students' pinned version or completion requirements.

2. **Separation of Resume State and Completion Evidence:**
   - `LessonResumeState` tracks ephemeral watch position/timestamp and playback state.
   - `LessonCompletionEvidence` is an append-only, verified record storing the exact rule and evidence snapshot for a given `(enrollmentId, lessonVersionId)`.
   - Client-reported booleans are never accepted directly as educational completion evidence.

### PDF attachment update amendment — 2026-12-05

The Product Owner authorized existing learners to receive updated supplementary PDFs for the same Creator Content. After the Creator republishes the Path, the learner reader may use the attachment list from the latest available published Content version when the Content identity and stable lesson key match. Draft attachments remain private. This read-time overlay does not rewrite immutable versions, repin enrollments, replace primary lessons or practices, or change progress, completion evidence or certificate requirements. Media delivery must authorize only those supplementary attachments through the learner's existing entitlement, without granting access to newer primary lesson media or unrelated Content.

### Creator practice submission amendment — 2026-12-05

Creator Content practices support learner text/link submissions and owner-Creator feedback with `PASSED` or `NEEDS_REVISION`, as approved by the Product Owner. Each submission retains the exact enrollment, CourseVersion, LessonVersion and practice key, together with its answer and attempt number. Republishing Content does not replace the learner's practice definition or alter previous answers/reviews. Resubmission after a request for revision creates a new attempt and preserves the earlier feedback. Submission retries are idempotent; review writes reject stale state. Existing self-check history remains intact. These review results do not produce numeric scores, mastery, certificates or additional completion requirements.

### Published practice updates for existing learners — 2026-12-05

The Product Owner approved a read-time overlay of the latest published practices for an already-enrolled learner of the same Creator Content, matched by stable lesson key. This supersedes the earlier practice-display pinning rule above. Do not repin the enrollment or replace primary lesson content, progress, completion requirements or certificates. Drafts and unrelated Content/lessons remain inaccessible. Learning practice views carry source CourseVersion/LessonVersion references, and submission, self-check and solution access must validate those references against the learner's entitlement. Retain historical practice states, answers and feedback with their original source versions.

## Consequences
- Guarantees predictable progress denominators and stable completion criteria.
- Prevents syllabus updates from breaking in-progress enrollments.
- Migration to a newer course version requires an explicit, audited migration command.
