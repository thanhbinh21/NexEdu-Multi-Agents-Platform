# Phase 24 candidate manifest — r1

```yaml
candidateId: phase24-candidate-2026-09-20-r1
supersedes: phase24-candidate-2026-09-20-r0
candidateStatus: NOT_FROZEN
acceptanceDecision: HOLD
createdAt: 2026-09-20
sourceCommit: 36e0ea1e4e23d5b9d3762677715444623e97b79d
workingTree: dirty
```

## Revision delta

Revision `r1` is created without rewriting `r0`. It includes the Web practical-review compatibility fix, the updated Phase 24 evidence/index documents and a fresh technical acceptance run. The fix makes the review UI treat an omitted legacy rubric `weight` as `1`, matching the Learning service behavior.

The candidate is intentionally **not frozen**. The working tree contains the broader Phase 21–24 implementation, the repository requires Node `^24.0.0` while this runner has Node `v22.12.0`, and editorial/upstream acceptance gates remain open.

## Reproducibility inputs

| Field | Value |
|---|---|
| Node / pnpm | `v22.12.0` / `8.15.0` |
| Lockfile SHA-256 | `6DDC48A640294BFC24C24B2E9687F6346865FAC8BEBA388237F87A04A3AAEE72` |
| Browser | Chrome `153.0.0.0` through Playwright MCP |
| Course/Learning DB | Neon development `neondb`, service-owned; no secret or host recorded |
| Runtime ports | Web `3000`, Auth `3001`, Course `3002`, Learning `3006`; Kong `8000` pre-existing |
| Redis | Local `::1:6379` unavailable; documented service fallback observed |
| Fixture | `phase22-disposable` only; created under explicit development authorization and cleaned after evidence |
| Base scenario manifest | [scenario-manifest.json](./scenario-manifest.json), SHA-256 `A7D1DBCD1DD56262E78B0B9E0E6D91D674454873359018ED5FF052B8D3CB6FA7` |

## Evidence carried forward and fresh evidence

- Carried forward, without rewriting: [r0 readiness evidence](../../evidence/phase-24/phase-24-readiness-2026-09-20.md), browser artifacts and [r0 runtime evidence](../../evidence/phase-24/phase-24-runtime-2026-09-20.md).
- Fresh r1 result: [final acceptance record](../../evidence/phase-24/phase-24-final-acceptance-2026-09-20.md).
- The disposable fixture cleanup returned zero remaining rows and the canonical verifier remained `READY` afterwards.

## Freeze rule

`r1` may only become `FROZEN` after editorial sign-off for all four canonical packs, the complete mandatory matrix, accepted toolchain/database boundary, artifact review and pilot handoff are all recorded. Until then the final decision remains `HOLD`.
