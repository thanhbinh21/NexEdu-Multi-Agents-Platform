# Phase 18 corrective implementation slice — 2026-09-09

**Status:** `PARTIAL — implementation and focused verification complete; runtime gates remain open`  
**Working tree:** `e3f91c0` plus uncommitted development changes  
**Scope:** Phase 17 measurement contracts and direct Phase 18-A residuals.

## Implemented

- Outcome specifications are validated and can be supplied to the real measurement CLI capture path with `--outcomes=...`.
- Bundle report loading validates outcome specifications instead of silently treating malformed specifications as absent.
- Public population preserves only non-sensitive requirement context; private `userId` and notes remain excluded.
- Multi-goal metric matching requires an explicit goal when a subject has more than one goal; single-goal legacy records remain readable.
- Journey coverage requires delayed recall rather than any retrieval producer.
- Held-out transfer selects the first version-matched valid observation per expected unit/specification and reports missing expected observations.
- Heartbeat dedupe is scoped by actor, goal and event type so a goal switch cannot discard the new context in the same server time bucket.
- Bundle verification rejects unknown or path-like hash entries.
- Practical capture emits one record per pinned rubric criterion; aggregate reviewer score is never used as claim evidence. Missing rubric definition/result and review conflicts are explicitly excluded.

## Verification

| Check | Result |
|---|---|
| Learning measurement and observation focused suite, single thread | `58 passed` |
| Shared types suite, single thread | `31 passed` |
| NestJS common suite | `2 files, 9 tests passed` |
| Course Service suite | `14 files, 45 tests passed` |
| Auth Service suite | `6 files, 29 tests passed` |
| Learning Service build | `PASS` |
| Web Client typecheck | `PASS` |
| Full Learning Service suite with child-process permission | `45 files, 188 tests passed` |
| Browser MCP at `http://localhost:3000` | `PASS — home and login pages rendered; backend-dependent flow unavailable` |
| Docker status | `BLOCKED — Docker socket access denied by environment` |

The browser smoke showed the Web app renders, but its session-restore request received `ECONNREFUSED` because Auth/Kong was not running. This is not counted as authenticated runtime acceptance.

## Residuals

- Run capture/report against the verified Neon development database with real manifest and outcome files.
- Reproduce practical criterion provenance from the real published rubric and review records; the fixture regression is now covered, but Neon evidence is still absent.
- Complete the Phase 16 Web → Kong → owner-service matrix and accessibility evidence.
- Rehearse server-assigned control/treatment paths through real product actions.
- Write the final Phase 17 and Phase 18 walkthrough after those runtime artifacts exist.

No participant outcome, effectiveness, superiority or retention claim is made by this artifact.
