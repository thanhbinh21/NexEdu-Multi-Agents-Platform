# ADR-016: Phase 19 engineering evaluation boundary

## Status

Accepted

## Date

2026-09-10

## Context

NexEdu is being developed and verified with seeded development data. The current system has technical measurement and fixture rehearsal capabilities, but no participant/reviewer cohort is committed for a human effectiveness study.

## Decision

Engineering evaluation uses frozen development fixtures; this design decision does not assert closure. Historical 2026-09-10 Phase 19 disposition remains HOLD (8/9) in the [evaluation artifact](../evidence/phase-19/phase-19-engineering-evaluation-2026-09-10.json). It will assess deterministic evidence interpretation, path/action behavior, role isolation, recovery, measurement reproducibility and performance. Human learning effectiveness, retention lift, usability validation with participants and general learner outcomes remain `NOT_EVALUATED`.

The human-study protocol remains a later optional track. Fixture records must be labeled and excluded from effectiveness denominators.

## Alternatives considered

### Keep controlled human study as a Phase 19 gate

Rejected because participant and reviewer availability is not confirmed and it would block engineering completion on an external dependency.

### Treat fixture success as learning effectiveness

Rejected because seeded history proves instrumentation and deterministic behavior, not learner change.

## Consequences

Phase 18 freezes an engineering scenario manifest and expected results. Phase 19 produces a bounded thesis conclusion and product decision. Documentation must never call fixture metrics a positive learning effect.
