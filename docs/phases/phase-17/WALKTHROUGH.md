# Phase 17 — Walkthrough

**Status:** `ENGINEERING GATE SATISFIED — fixture-only`

## Intended flow

1. Prepare a run manifest, population manifest and versioned outcome specifications.
2. Capture only the declared subjects and goal plans from the Learning Service database.
3. Verify the immutable bundle before reading records.
4. Generate one report per population class from the same bundle.
5. Inspect numerator, denominator and every missingness state before interpreting a metric.

## Evidence recorded in this implementation slice

- Outcome specification bounds are validated and carried through capture/report when present.
- Metrics keep explicit goal and requirement context for multi-goal subjects, and held-out results use the first valid version-matched observation.
- Observation effort dedupe is scoped by actor, goal and event type.
- Practical reviews are exported per published rubric criterion; aggregate score and review approval are not treated as claim evidence.
- Focused measurement and observation tests pass; service build passes.
- Neon development capture produced one declared fixture goal plan, seven evidence
  records, three effort intervals and three outcome observations. The report
  verified bundle hashes before calculating metrics and retained incomplete/missing
  states.

Detailed evidence: [Neon engineering capture](../../evidence/phase-17/phase-17-neon-engineering-2026-09-10.md) and [Phase 18 corrective implementation slice](../../evidence/phase-18/phase-18-corrective-slice-2026-09-09.md).

## Current limitation

The Neon path is proven for the declared fixture population. It does not prove
participant outcomes, learning effectiveness, superiority, or a completed Phase
16/18 browser matrix. Correction-before/after cutoff, tampered bundle rejection,
and server-owned rehearsal remain Phase 18 work.
