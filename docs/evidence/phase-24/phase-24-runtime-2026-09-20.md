# Phase 24 runtime evidence — 2026-09-20

**Candidate:** `phase24-candidate-2026-09-20-r0` (working tree dirty, not frozen)  
**Decision:** `HOLD`  
**Scope:** implementation/verification slice after P24-01/P24-02 preparation  
**Sensitive data:** credentials, cookies, connection strings and raw network payloads are excluded.

## Runtime readiness

| Check | Observed result | Interpretation |
|---|---|---|
| Course `/health` | HTTP `200` on `localhost:3002` | Service reachable for the slice |
| Learning `/health` | HTTP `200` on `localhost:3006` | Service reachable for the slice |
| `pnpm verify:phase22:canonical` | `READY`; 4/4 pack `PUBLISHED`, 4/4 producer `READY`, 4/4 opportunity `PUBLISHED` | Canonical content projection is technically available |
| Migration status | Course `22/up to date`; Learning `24/up to date` | Read-only status only; does not reconcile historical migration discrepancy |
| Browser | Chrome `153.0.0.0`, Playwright MCP | Runtime evidence source |

## Learner slice

Using the normal Web path with an explicitly disposable development learner fixture:

1. Login succeeded and the learner enrolled through the free-course UI.
2. Discovery rendered all four canonical Phase 22 packs.
3. The first objective knowledge check for Backend, Auth, SQL and Frontend each returned `100% · Đạt`.
4. The Backend retrieval prompt was first answered incorrectly; the UI recorded `Chưa đúng · đã ghi nhận kết quả`.
5. A corrected answer was submitted through the same UI. The learner moved to the next retrieval prompt, proving the retry/correction path without replacing the previous attempt.

Artifacts:

- [four-pack Discovery](./phase-24-discovery-four-packs-2026-09-20.png)
- [objective result](./phase-24-learner-objective-pass-2026-09-20.png)
- [320px learner viewport](./phase-24-learner-responsive-320-2026-09-20.png)

SHA-256 artifact index:

| Artifact | SHA-256 |
|---|---|
| `phase-24-discovery-four-packs-2026-09-20.png` | `69CA5E80818534D74D93419630652D91C4946076330021E22100D41DE54F036A` |
| `phase-24-learner-objective-pass-2026-09-20.png` | `7769F74DB7E79B2F218EE8598F7F9316211EF172110F4F09D45FD31DC927ADC4` |
| `phase-24-learner-responsive-320-2026-09-20.png` | `2A27D1705E02774A2DD834DB79AE99620F5A6A220B468D0669C7A3F51910BCBB` |

## Creator practical-review slice

The disposable learner submitted a real practical response through the learner dashboard. The disposable Creator then opened `/instructor/reviews`, saw the `SUBMITTED` queue item, entered a rubric score and saved the review. The queue became empty and the UI confirmed that the review and evidence trace were saved.

During this run a compatibility defect was found and fixed:

- Older producer rubric definitions may omit `weight`.
- The Learning service treats an omitted weight as equally weighted.
- The Web review queue previously multiplied by `undefined`, displaying `Aggregate: 0/100`.
- `apps/web-client/src/app/actions/learning.ts` now models `weight` as optional and `apps/web-client/src/components/learning/instructor-practical-review-queue.tsx` defaults it to `1`, matching the service contract.

This is a disposable practical/review regression proof, not editorial sign-off for the four canonical packs.

## Responsive and console checks

The authenticated learner dashboard was checked sequentially at 320, 768 and 1280 CSS pixels. The measured document had no horizontal overflow at any width:

| Width | `scrollWidth` | `horizontalOverflow` |
|---:|---:|---|
| 320 | 305 | `false` |
| 768 | 753 | `false` |
| 1280 | 1265 | `false` |

Playwright MCP reported `0` browser errors and `0` warnings for the session. This is responsive smoke evidence only; it does not close the role-complete keyboard, screen-reader, zoom-200% or axe matrix.

## Validation

- `pnpm --filter web-client exec tsc --noEmit` — PASS; Node engine warning remains (`v22.12.0` vs repository `^24.0.0`).
- `pnpm --filter web-client lint` — PASS; same engine warning.
- Focused Course and Learning suites — PASS: 29 + 29 tests.
- `git diff --check` — PASS, with existing line-ending warnings only.
- `pnpm cleanup:phase22:disposable` — PASS; the exact fixture prefix returned zero remaining users, requests, opportunities, packs, versions, units, course, enrollment, assessment, practical and retrieval rows.
- Canonical verifier after cleanup — `READY`; all four canonical packs remained available, confirming cleanup did not remove canonical content.

## Limitations and decision

- Redis was unavailable on local `::1:6379`; Auth and Course used their documented fallback behavior. Session-cache/operations recovery is therefore not closed.
- The four-pack slice did not complete practical, human review, retrieval, negative/race/recovery and provenance cases for every canonical pack.
- Independent editorial sign-off, full Learner/Creator/Admin accessibility, candidate freeze, toolchain resolution, migration-history reconciliation and pilot handoff remain open.
- The disposable development fixture is explicitly classified as test evidence and must not be counted as participant outcome or editorial approval.

Therefore Phase 24 remains `FINAL_ACCEPTANCE=HOLD`, not `PROMOTE_DEV_BASELINE`.
