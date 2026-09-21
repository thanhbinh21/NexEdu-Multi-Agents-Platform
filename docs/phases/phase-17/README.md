# Phase 17 — Measurement

**Status:** `ENGINEERING GATE SATISFIED — fixture-only; research/human gate not evaluated`

The original measurement implementation and Phase 18-A corrections remain historical evidence. This record tracks the residual work required to make the CLI and Neon extraction path enforce the same contracts tested by unit fixtures.

## Evidence layers

| Layer | Current status |
|---|---|
| Implementation | Partial-to-implemented for manifest, context, outcome schema, cutoff, metrics and bundle integrity. |
| Runtime acceptance | Partial: Neon capture/report and authenticated gateway/browser smoke are recorded; UI mutation and outcome gates remain open. |
| Product validation | Not claimed. |
| Research evidence | Not claimed; human gate remains separate. |

Latest verification: measurement/observation suite 58 tests passed, full Learning Service 45 files / 188 tests passed, `@lms/types` 31 tests passed, Learning Service build and Web Client typecheck passed. The current Neon fixture capture/report is recorded in [`phase-17-neon-engineering-2026-09-10.md`](../../evidence/phase-17/phase-17-neon-engineering-2026-09-10.md); the earlier browser/runtime record remains historical context in [`phase-17-neon-runtime-2026-09-10.md`](../../evidence/phase-17/phase-17-neon-runtime-2026-09-10.md).

The technical measurement gate is satisfied for the declared fixture population:
capture uses a cutoff and population manifest, report verifies bundle hashes, and
missingness is retained instead of being converted to an outcome claim. This does
not close Phase 16 UI acceptance, Phase 18 readiness, or any human learning-
effectiveness gate.

See [PLAN](./PLAN.md) and [TASKS](./TASKS.md). The walkthrough is updated after each implementation slice.
