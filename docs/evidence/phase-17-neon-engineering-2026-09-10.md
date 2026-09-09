# Phase 17 — Neon engineering capture and report

**Date:** 2026-09-10  
**Status:** `ENGINEERING EVIDENCE — FIXTURE ONLY`  
**Environment:** Neon development, Learning Service capture/report CLI  
**Source revision:** `e3f91c0905a0efd3cb825c7606042eb71d45361d+working-tree`

## Boundary

This artifact proves that the Phase 17 capture and report path can read a declared
development population from Neon, preserve cutoff and provenance rules, verify the
bundle hashes, and produce a reproducible report. The population is synthetic
fixture data. It is not participant evidence, usability evidence, retention
evidence, or learning-effectiveness evidence.

## Commands

```text
pnpm --filter @lms/learning-service metrics:learning capture --out=../../docs/evidence/phase-17-engineering-bundle-2026-09-10 --manifest=../../docs/phases/phase-17/fixtures/engineering-run-2026-09-10-manifest.json --population=../../docs/phases/phase-17/fixtures/engineering-run-2026-09-10-population.json --outcomes=../../docs/phases/phase-17/fixtures/engineering-run-2026-09-10-outcomes.json
pnpm --filter @lms/learning-service metrics:learning report --bundle=../../docs/evidence/phase-17-engineering-bundle-2026-09-10 --out=../../docs/evidence/phase-17-engineering-report-2026-09-10
```

The report command verified the bundle before calculating metrics. Connection
strings and tokens are intentionally absent from this record.

## Capture result

| Record | Count |
|---|---:|
| Goal plans | 1 |
| Evidence records | 7 |
| Effort intervals | 3 |
| Outcome observations | 3 |

Bundle manifest:

- Run ID: `phase17-engineering-fixture-2026-09-10`
- Population class: `FIXTURE`
- Cutoff: `2026-09-10T19:55:00.000Z`
- Content version: `pack:243be4c1-cfcb-407f-96f8-c18e11ac809a:v4`
- Policy: `knowledge-state:criterion-v3|measurement:v1`
- Bundle format: `1.1.0`
- Overall bundle hash: `2abda3af633d9af30860b3e217343275e5179ffe365dcf4b998bceffd7e81423`

Important file hashes:

- `manifest.json`: `6b9b437a3271960d8b6f4922c32c3b28fe890c48cce51b7c662e9a6afb696db4`
- `population.json`: `0c2584b9ad7e6b932f4e066a30cc5d64fa9287bde0aa2da6114241ff5bb78e41`
- `evidence-records.jsonl`: `f35d389ccd90e71af71979db278cbae1db7800b2e891cea35f605c56fa2323ea`
- `expected-outcome-observations.jsonl`: `64957b61093135330464a5087ffb9703c1fed76ca6afbb2f5f150fdc153e14f2`

## Report result

| Metric | Result | Boundary |
|---|---|---|
| Journey coverage | `AVAILABLE`, 0%, denominator 1 | Window incomplete; this is not a mastery result. |
| Active learner workload | `AVAILABLE`, 1.5 minutes | Verified active heartbeats only; not tab-open duration. |
| Delayed verification | `NOT_AVAILABLE` | No due observation in the declared window. |
| Held-out transfer | `NOT_AVAILABLE` | Two observations missing after the window. |
| Reviewer effort | `NOT_INSTRUMENTED` | No active reviewer interval was captured. |

The report is retained at
[`phase-17-engineering-report-2026-09-10`](./phase-17-engineering-report-2026-09-10/).
The expected-outcome records are present, but the fixture deliberately does not
turn missing or incomplete observations into positive outcome claims.

## Residual and Phase 18 handoff

- Add a fresh capture after any Phase 16 content/policy freeze; do not reuse this
  fixture as a controlled-study baseline.
- Phase 18 must rehearse cutoff-before/after correction, repeat capture, tampered
  bundle rejection, and the server-owned scenario assignment.
- Human learning effectiveness remains `NOT_EVALUATED`; no participant or reviewer
  capacity is implied by this artifact.
