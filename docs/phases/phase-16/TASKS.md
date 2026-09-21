# Phase 16-R0 → R5 task registry

**Status:** `R1 IN PROGRESS — R0 documentation baseline captured`
**Current boundary:** development Neon + Web → Kong → owner services. Human learning effectiveness remains `NOT_EVALUATED`.

## Registry

| Task | Owner | Dependency | Expected outcome | Verification artifact | Status |
|---|---|---|---|---|---|
| R0-01 Scenario and finding register | Phase 16 docs | None | Every A1–A9 and F1–F9 maps to one owner, scenario and close evidence. | `docs/evidence/phase-16/phase-16-r0-baseline.md` | DONE |
| R0-02 Engineering-evaluation decision | Thesis/research | None | Phase 19 uses reproducible development fixtures; human effectiveness is explicitly deferred. | ADR-016 | DONE |
| R1-01 Practical task/submission target | Learning Web | R0 | `PRACTICAL_TASK` and `PRACTICAL_SUBMISSION` open the correct resource. | Browser trace + UI regression | DONE FOR PRACTICAL TASK TARGET — current submit artifact recorded; review target matrix remains open |
| R1-02 Mutation recovery | Learning Web | R1-01 | Error preserves input, retry keeps logical identity, busy state always resets. | Browser failure/retry artifact | PARTIAL — additive submission idempotency + replay test pass; browser timeout/replay artifact open |
| R1-03 Knowledge-policy hardening | Learning Service/types | R0 | Published criterion score cannot be bypassed by aggregate flags; retrieval lineage is pinned. | Policy regression suite | PARTIAL |
| R1-04 Readiness boundary | Learning Service | R0 | `livez` stays process-only; `readyz` checks Neon and returns 503 when unavailable. | Health controller tests + runtime check | DONE |
| R1-05 Role and stale-context isolation | Auth/Course/Learning/Web | R0 | Goal, account and content-owner context cannot cross a mutation boundary. | Negative API/browser matrix | TODO |
| R2-01 Learner information architecture | Web | R1 | Goal-first dashboard and learning workspace replace course-first primary action. | Playwright visual/task matrix | PARTIAL — implementation exists; authenticated browser evidence open |
| R2-02 Interactive retry lab | Course/Learning/Web | R1 | Deterministic lab teaches retry/idempotency without granting evidence. | Unit + browser scenario | PARTIAL — policy tests pass; browser artifact open |
| R3-01 Creator Studio workflow | Course/Auth/Payment/Web | R1 | Draft → preview → validation → publish works for approved Creator. | [`phase-16-r3-creator-publish-2026-09-10.md`](../../evidence/phase-16/phase-16-r3-creator-publish-2026-09-10.md) | DONE FOR APPROVED CREATOR FULL-CONTENT FLOW |
| R3-02 Admin operations | Auth/Course/Web | R3-01 | Admin reviews Creator application and moderation actions with audit reason. | Admin runtime artifact | TODO |
| R4-01 Multi-pack manifest | Course/Learning | R1 | Four domain packs are stable, versioned and idempotent. | Seed manifest + pack smoke report | PARTIAL — three additional packs seeded idempotently and published through Admin UI; learner pack/unit smoke recorded; full four-pack content/contract matrix open |
| R4-02 Discovery learning opportunities | Course/Web | R4-01 | Relevance and freshness lead to valid learning actions; no fabricated trending. | Discovery report + browser artifact | PARTIAL — public opportunity read path and valid unit mapping recorded; creator workflow/moderation matrix open |
| R5-01 Full product acceptance | All | R2–R4 | Learner/Creator/Admin journeys pass recovery, access, version and accessibility gates. | [`phase-18-browser-e2e-2026-09-10.md`](../../evidence/phase-18/phase-18-browser-e2e-2026-09-10.md), [`phase-18-authenticated-access-recovery-2026-09-10.md`](../../evidence/phase-18/phase-18-authenticated-access-recovery-2026-09-10.md) plus final matrix | PARTIAL — 5/5 base browser scenarios pass and revoked-access branch is verified; published-version, offline mutation, correction/conflict and full accessibility remain open |

## Current implementation artifacts

- R2 lab policy: `packages/types/src/retry-lab.ts` and `packages/types/test/retry-lab.test.ts`.
- R4 canonical seed: `services/course-service/src/scripts/seed-phase16-multi-domain.ts`.
- R4 seed is intentionally draft-only; publication must use Creator/Admin HTTP validation and must not seed learner projections.
- The current development Neon run created `GOAL_AUTH_SESSION_BOUNDARIES`, `GOAL_SQL_QUERY_REASONING` and `GOAL_FRONTEND_ASYNC_RECOVERY` with three units each. A second run returned `EXISTS` for all three packs.

## Status rules

- `DONE` means the scoped artifact exists and has been reviewed; it does not close Phase 16.
- `PARTIAL` means implementation exists but at least one runtime or boundary scenario is open.
- A historical PASS cannot satisfy a current task without a new artifact with source revision, environment and scope.
- Tasks R2–R5 stay blocked until R1 mutation and context integrity gates pass.
