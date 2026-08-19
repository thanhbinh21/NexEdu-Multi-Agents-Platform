# ADR-008: Assessment Lifecycle and Deterministic Grading Engine

## Status
Accepted

## Date
2026-08-19

## Context
Following ADR-001 (which consolidated assessment into Learning Service), the interim implementation used a single `AssessmentSession` with unversioned JSON question and answer snapshots. It lacked support for versioned quiz items, multi-attempt policies, idempotent answer autosaving, deterministic audit trails, or regrading without data destruction.

## Decision
1. **Assessment Definition and Versions:**
   - Models: `Assessment`, `AssessmentVersion`, and `AssessmentItemVersion`.
   - Instructor authoring operates on a `DRAFT` version and transitions to `PUBLISHED` (immutable).
   - Each `AssessmentItemVersion` contains a deterministic multiple-choice question (MCQ) structure, correct answer keys, and explanations.

2. **Attempt Lifecycle & Grading:**
   - Models: `AssessmentAttempt`, `AttemptAnswer`, and `GradingDecision`.
   - Lifecycle: `CREATED` -> `IN_PROGRESS` -> `SUBMITTED` -> `GRADED` | `EXPIRED`.
   - Answers are autosaved with optimistic revisions. Submit is a one-time conditional transition.
   - Grading decisions are append-only. If an assessment item is regraded or fixed post-facto, a new `GradingDecision` is issued that explicitly references `supersedesDecisionId`, retaining full historical grading audit trails.

3. **Deterministic Evaluation:**
   - Server-side grading evaluates against the immutable `AssessmentItemVersion` snapshot.
   - Answer keys are never leaked to the client before the assessment policy permits feedback release.

## Consequences
- Eliminates non-deterministic grading and lost attempt answers.
- Enables safe regrading while maintaining strict audit trails.
- Supports flexible practice vs. graded final assessments bound to course completion policies.
