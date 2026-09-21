# Evidence index

This directory stores dated verification bundles and closeout artifacts. Evidence must state revision, environment, scope, command or runtime path, result and residuals. Fixture/instrumentation evidence is never a substitute for participant outcome evidence.

## Purpose and boundary

`docs/evidence/` is the audit trail for what was actually observed: a runtime check, a reproducible fixture bundle, an evaluator result, or a frozen experiment decision. It is not the product roadmap, current capability registry, architecture specification or implementation backlog. Those authorities remain under `docs/roadmap/`, `docs/status/`, `docs/architecture/` and `PLAN.md`.

The root is intentionally kept to this index. New artifacts belong under the phase that owns the outcome (`phase-13/` … `phase-24/`) or under a named research workstream (`workstreams/w2/`, `workstreams/w3/`, `workstreams/w4/`). Do not add loose files at the root.

## Current decision artifacts

Current status: backend study baseline runtime gate **CLOSED**; full four-pack Phase 24 acceptance remains **PARTIAL/HOLD**. W2 editorial sign-off, W3 human study and W4 AI/Agent evaluation remain closed.

- [`Phase 24 final acceptance`](./phase-24/phase-24-final-acceptance-2026-09-20.md)
- [`Phase 24 runtime gate — 2026-09-21`](./phase-24/phase-24-runtime-gate-2026-09-21.md)
- [`W2 acceptance report`](./workstreams/w2/w2-acceptance-report.md) and [`candidate freeze manifest`](./workstreams/w2/w2-candidate-freeze-manifest.json)
- [`Backend editorial review package`](./workstreams/w2/backend-editorial-review-package.md) for the independent reviewer
- [`W3 thesis experiment protocol`](./workstreams/w3/w3-thesis-experiment-protocol.md) and [`freeze manifest`](./workstreams/w3/w3-experiment-freeze-manifest.json)
- [`Backend study handoff`](./workstreams/w3/backend-study-handoff.md); recruitment remains closed
- [`W4 AI experiment protocol`](./workstreams/w4/w4-ai-experiment-protocol.md) and [`freeze manifest`](./workstreams/w4/w4-experiment-freeze-manifest.json)
- [`W4 detailed evaluation plan`](./workstreams/w4/w4-ai-experiment-plan.md); evaluation entry gate remains closed

## Retained runtime and phase evidence

Phase closeouts should link here when the evidence is too large or operational to keep in the phase document. Raw bundles remain only when source, tests or a reproducibility script consumes them.

- [`Phase 13 published-pack runtime`](./phase-13/phase-13-runtime-2026-09-07.md)
- [`Phase 16-A account and Creator boundary`](./phase-16/phase-16-a-runtime-2026-09-07.md)
- [`Phase 16-B…G runtime`](./phase-16/phase-16-b-g-runtime-2026-09-07.md)
- [`Phase 20 runtime slice`](./phase-20/phase-20-runtime-2026-09-11.md)
- [`P23-03 report`](./phase-23/p23-03-2026-09-20/P23-03-REPORT.md)
