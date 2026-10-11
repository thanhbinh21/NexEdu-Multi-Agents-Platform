# Phase 24 runtime gate — 2026-09-21

## Kết quả

Canonical **backend study baseline** runtime gate đã **CLOSED** trên Neon development sau khi chạy production path thật cho learner `phase7-pilot-student-free`. Journey đã đi hết goal selection → learning unit → objective check → practical submission → Creator review → delayed retrieval → knowledge-state update → next action → goal closure.

Đây là bằng chứng runtime cho core candidate, không phải human acceptance. Candidate freeze đầy đủ vẫn **PARTIAL** vì worktree còn thay đổi chưa commit và independent editorial sign-off chưa có.

## Candidate và môi trường

| Item | Giá trị |
|---|---|
| Git HEAD | `474965b6f67ce35f3a4db5b8a88123097889b36b` |
| Worktree | `DIRTY — source/test/evidence changes are part of this close-out; not frozen` |
| Node | `v24.11.1` |
| pnpm | `8.15.0` |
| Vitest | `4.1.5` |
| Turborepo | `2.9.9` |
| Database scope | Service-owned Neon development targets; migration, canonical seed/publish and controlled `dueAt` updates only for this test user |
| User scope | `phase7-pilot-student-free` |
| Active plan | `e89beadb-36c9-4d7d-85e5-fdf70e737d5a` |
| Pack version | `b3c438ec-0f40-4247-bd4a-712914fb5c92` |
| AI disposition | `PRACTICE_COACH_ENABLED` remains unset/false; no learner-facing AI study |

No production or shared data was mutated. The only time simulation was the user-approved update of the three canonical retrieval rows for this development user, followed by one additional advance of the error-reasoning row so its corrected answer became eligible.

## Gate matrix

| Gate | Status | Evidence |
|---|---|---|
| Runtime boot and service health | **CLOSED** | Auth, Course, Payment, Media, Notification, Learning, Kong and Kafka booted outside sandbox; health checks returned 200. |
| Canonical migration/seed/publish | **CLOSED** | `20260920120000_phase22_retrieval_definitions`; `pnpm seed:phase22:canonical`; `pnpm verify:phase22:canonical` returned `READY`, all four packs and opportunities `PUBLISHED`, producer statuses `READY`. |
| Full learner production journey | **CLOSED** | IDs and outcomes are recorded below; no fixture fallback or mixed success/failure state was used. |
| Objective score correctness | **CLOSED** | Knowledge-state normalization now accepts deterministic `pointsEarned`; regression test added and passed. |
| Recommendation correctness | **CLOSED** | Stale practical attempts, unrelated retrieval rows and post-achievement resume actions are filtered; three regression tests passed. |
| Independent editorial review | **PARTIAL** | Creator review path ran, including `NEEDS_REVISION` then `APPROVED`; only one Creator review per approved practical, so independent second-reviewer agreement remains open. |
| W2 backend baseline | **PARTIAL** | Runtime evidence is closed; independent editorial sign-off and immutable baseline remain open. |
| Full Phase 24 four-pack acceptance | **BLOCKED/SCOPE OPEN** | This artifact covers the backend study pack only; three other pack journeys and role-complete acceptance are not claimed here. |
| W3 human study | **BLOCKED** | Protocol is ready, but candidate freeze and recruitment/human sessions are not complete. |
| Candidate freeze | **PARTIAL** | Runtime is reproducible, but this worktree is dirty and editorial sign-off is absent. |
| W4 AI/Agent experiment | **BLOCKED BY ENTRY CRITERIA** | Practice Coach remains experimental/default-off; no AI treatment opens before candidate freeze and human-study readiness. |

## Canonical journey evidence

| Step | Runtime result |
|---|---|
| Goal selection | Created active `FOUNDATION` plan `e89beadb-36c9-4d7d-85e5-fdf70e737d5a` from published backend-reliability pack. |
| Learning units | Three canonical units loaded: `RETRY_MENTAL_MODEL`, `IDEMPOTENCY_BOUNDARY`, `ERROR_REASONING`. |
| Objective checks | Three attempts graded 100; each produced deterministic item results with `pointsEarned`. |
| Practical submission | Retry first attempt scored 55 and returned `NEEDS_REVISION`; second attempt scored 90 and was `APPROVED`. Idempotency scored 92 `APPROVED`; error reasoning scored 94 `APPROVED`. |
| Creator review | Real Creator review endpoint used for all practical attempts; revision and approval transitions were observed. `agreementReady=false` remains because only one reviewer was used. |
| Retrieval | Exactly three canonical `GOAL_PACK_RETRIEVAL`/`DELAYED_RECALL` rows were made due by controlled `dueAt` updates: error `6ad72ab7-11a2-4b52-b14d-ac0a3c2c6a46`, idempotency `4db58094-39e1-4a59-a330-14579a382e1c`, retry `262934fa-8ce6-4edd-8afc-873a033598ee`. Error reasoning included a wrong answer, an initially ineligible correction, then a due-time advance and eligible exact correction. Idempotency and retry were answered correctly while eligible. |
| Knowledge state | `/api/knowledge-state/current` returned all three claims `VERIFIED`, `ATTAINED`, `SUFFICIENT`, `HIGH`. Queue count was zero. |
| Next action | `/api/learning-journey/current` returned `GOAL_ACHIEVED`, `ALL_REQUIREMENTS_VERIFIED`, zero blocking claims. |
| Goal closure recommendation | `/api/recommendations/next` returned `NO_ACTION`, `NO_ELIGIBLE_ACTION`, target `NONE`. |

The final claim evidence references the approved practicals and eligible retrieval records. Excluded evidence is visible in the API response with explicit reasons (`MISSING_ITEM_RESULT` for an earlier objective row and `DELAYED_RECALL_NOT_ELIGIBLE` for the first error correction); these exclusions are not hidden or counted as proof.

## Correctness fixes closed by this gate

1. Deterministic grading writes `pointsEarned`, while knowledge-state evaluation previously read only `score`. The service now normalizes both fields and has a regression test proving `minScore` evaluation from `pointsEarned`.
2. Recommendation selection previously surfaced a stale `NEEDS_REVISION` attempt, unrelated retrieval rows, and a resume action after goal achievement. The controller now scopes to the active goal producers, ignores superseded revisions, and returns `NO_ACTION` after `GOAL_ACHIEVED`.

## Verification

- `pnpm verify:phase22:canonical` — passed (`READY`).
- Full workspace `pnpm test` — passed: 16 Turbo tasks; Learning 47 files/254 tests; all workspace tasks successful.
- `pnpm build` — passed: 15/15 tasks.
- `pnpm lint` — passed with 0 errors and 226 existing web-client warnings; warnings are deferred polish/technical debt.
- Sandbox Vitest `spawn EPERM` was reproduced as an environment limitation; the same full test command passed in the approved external runtime environment. No assertion failure was hidden by that limitation.

## Freeze decision and next gate

The backend study baseline is **runtime-ready for freeze preparation**, but not formally frozen. Full Phase 24 remains on HOLD outside this study scope. The remaining work is bounded:

1. Capture a clean source revision or an approved immutable patch snapshot and recompute the candidate manifest/hash index.
2. Complete independent editorial review with a second reviewer and record agreement/sign-off for the study content and rubric.
3. Keep W3 recruitment/human sessions closed until those two items are complete.
4. Only then evaluate opening a W4 AI/Agent experiment proposal; keep Practice Coach disabled by default.

Product polish, marketplace/career/social scope, multi-agent orchestration, MCP, RAG and vector storage remain deferred.
