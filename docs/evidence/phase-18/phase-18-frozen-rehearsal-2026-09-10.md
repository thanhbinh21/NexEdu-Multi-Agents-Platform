# Phase 18-C — Frozen engineering rehearsal

**Date:** 2026-09-10  
**Status:** `PASS_FIXTURE_REHEARSAL`  
**Boundary:** deterministic engineering mechanics only; human effectiveness is `NOT_EVALUATED`

## Command

```text
pnpm --filter @lms/learning-service rehearse:phase18
```

The runner is [`rehearse-phase18.ts`](../../../services/learning-service/src/scripts/rehearse-phase18.ts) and writes the retained JSON artifact at [`phase-18-frozen-rehearsal-2026-09-10.json`](./phase-18-frozen-rehearsal-2026-09-10.json).

## Frozen inputs

- Run: `phase18-frozen-engineering-rehearsal-2026-09-10`
- Content: `phase16-multi-domain:BACKEND-v4`
- Policies: `fixed-curated-v1|adaptive-gap-v1|measurement:v1`
- Measurement definition: `phase17-v1`
- Population: four `FIXTURE` subjects, two per arm
- Content and published requirements are identical across arms.
- Arm assignment is server-owned by the rehearsal runner; no browser input can select `CONTROL` or `TREATMENT`.

## Checks

| Check | Result |
|---|---|
| Server-owned assignment | PASS |
| Balanced arms | PASS |
| Same content/requirements | PASS |
| Fixed path keeps demonstrated unit | PASS |
| Gap path prunes demonstrated unit | PASS |
| Held-out outcome separated from training | PASS |
| Human learning effectiveness | NOT_EVALUATED |

The control arm retains both units. The treatment arm skips the already demonstrated retry claim and keeps the dependent idempotency unit, proving the prerequisite-aware policy distinction. The held-out fixture score is 72.5 across four records; it is a pipeline value, not a learner outcome or superiority claim.

## Metric boundary

The rehearsal intentionally reports journey coverage as incomplete, workload as not instrumented, delayed verification as unavailable, held-out transfer as available for the fixture, and reviewer effort as not instrumented. Missingness is part of the artifact and is not converted into a positive result.

## Handoff

- This closes the current Phase 18-C fixture mechanics checkpoint.
- Phase 18-B remains partial until revoked-access, published-version, offline mutation, correction/conflict and full accessibility artifacts are retained.
- Phase 19 may evaluate this engineering matrix only after those product gates are closed; human effectiveness remains a separate future study.
