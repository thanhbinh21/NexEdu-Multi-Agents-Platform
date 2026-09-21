# Phase 24 readiness evidence — 2026-09-20

**Candidate:** `phase24-candidate-2026-09-20-r0`  
**Scope:** P24-01/P24-02 checkpoint; later runtime verification is linked separately
**Decision:** `HOLD`  
**Sensitive data:** connection strings, credentials, cookies and raw network payloads are intentionally excluded.

## Read-only checks

| Command | Observed result | Evidence class |
|---|---|---|
| `pnpm --filter @lms/course-service prisma:migrate:status` | `22 migrations found`; database schema `up to date` | Technical migration status only |
| `pnpm --filter @lms/learning-service prisma:migrate:status` | `24 migrations found`; database schema `up to date` | Technical migration status only |
| `pnpm verify:phase22:canonical` | Process exited non-zero with `fetch failed` | Missing runtime evidence; not a content failure verdict |
| Node/pnpm probe | Node `v22.12.0`; pnpm `8.15.0` | Reproducibility input; Node engine mismatch remains open |
| Lockfile hash | SHA-256 `6DDC48A640294BFC24C24B2E9687F6346865FAC8BEBA388237F87A04A3AAEE72` | Candidate identity input |
| Scenario manifest validation | 13 unique IDs; allowed result vocabulary validated | Manifest integrity |
| `git diff --check` | PASS; only existing line-ending warnings were emitted | Text/diff hygiene |

## Runtime slice after service startup

| Check | Observed result | Evidence |
|---|---|---|
| Course/Learning health | HTTP `200` on `localhost:3002/health` and `localhost:3006/health` | Local process check |
| Fresh canonical verifier | `READY`; 4/4 packs `PUBLISHED`, 4/4 producer `READY`, 4/4 opportunities `PUBLISHED` | `pnpm verify:phase22:canonical` output |
| Discovery | Authenticated disposable learner rendered all four canonical pack links | [discovery screenshot](./phase-24-discovery-four-packs-2026-09-20.png) |
| Learner objective slice | Backend/Auth/SQL/Frontend first unit knowledge check each returned `100% · Đạt` | [objective screenshot](./phase-24-learner-objective-pass-2026-09-20.png) plus Playwright snapshots |
| Browser console | 0 errors in browser session | Playwright console messages |
| Service runtime limitation | Redis local unavailable (`ECONNREFUSED ::1:6379`); services fell back and served HTTP | Service logs; A24-08/A24-12 not closed |

## Additional runtime observations

The later authorized slice exercised more of the normal product path without changing the initial read-only checkpoint:

- One canonical learner retrieval was intentionally failed, then corrected through the dashboard; the earlier result remained visible and the learner advanced to a new prompt.
- A disposable practical submission was reviewed by a disposable Creator through the real instructor queue. This exposed and fixed a Web compatibility issue for rubric definitions without `weight`; the review then saved as `100/100` and the queue cleared.
- The learner dashboard had no horizontal overflow at 320, 768 or 1280 CSS pixels; the Playwright session reported 0 browser errors and 0 warnings.

These observations are partial runtime evidence. They do not close the four-pack practical/retrieval matrix, independent editorial review, negative/race/recovery cases or pilot handoff. Full details are in [phase-24-runtime-2026-09-20.md](./phase-24-runtime-2026-09-20.md).

## Interpretation

Migration status is a read-only technical check against the configured development Neon databases. It does not authorize treating the target as disposable, does not close the historical Course migration reconciliation, and does not prove end-to-end runtime behavior.

The first verifier attempt defaulted to Course `localhost:3002` and Learning `localhost:3006` while those services were stopped and returned `fetch failed`. After starting the existing services, the fresh verifier returned `READY`; both results are retained in sequence. The first failure is not rewritten, and the later technical result does not close editorial, practical, recovery or pilot gates.

## Related artifacts

The later authorized implementation/verification slice created a disposable fixture, exercised the normal learner/Creator paths and captured additional evidence. It does not rewrite this initial read-only checkpoint. See [phase-24-runtime-2026-09-20.md](./phase-24-runtime-2026-09-20.md).

- [Phase 24 README](../../phases/phase-24/README.md)
- [Readiness registry](../../phases/phase-24/READINESS-REGISTRY.md)
- [Candidate manifest](../../phases/phase-24/CANDIDATE-MANIFEST.md)
- [Scenario manifest](../../phases/phase-24/scenario-manifest.json)
- [Phase 24 walkthrough](../../phases/phase-24/WALKTHROUGH.md)
