# NexEdu finding registry — F1–F9

**Status:** `CANONICAL ACTIVE REGISTER — Phase 20 implementation in progress`

| ID | Finding | Primary phase | Close evidence |
|---|---|---|---|
| F1 | Path chưa tối thiểu, còn course-oriented | 14 | Unit-based path, prerequisite closure, pruning reasons và UI evidence |
| F2 | UI chưa thể hiện learning journey mới | 15 | One canonical learner flow from goal to next action |
| F3 | Evidence/mastery record có thể bị ghi đè | 11 | Append-only correction/supersession và review history |
| F4 | Confidence/mastery semantics không nhất quán | 13 | Shared policy, active-goal target và projection tests |
| F5 | Assessment/practice/retrieval chưa tạo evidence chain kín | 10–13 | Each producer writes versioned evidence; one consistent projection |
| F6 | Retrieval grading/scheduler lệch learning contract | 12 | Purpose-aware assessment/retrieval, fixed policy and lineage |
| F7 | Outcome collector và research claim chưa đủ tin cậy | 17 | Purpose separation ở 17; validity disposition ở 18; study readout ở 19 |
| F8 | Recommendation có thể dùng context sai | 15 | Active-goal/path-bound action and end-to-end UI proof |
| F9 | Browser E2E chưa chứng minh toàn bộ UI journey | 16 | Real Web → Kong → services journey, accessibility and failure evidence |

Finding status is `OPEN` until its owner phase produces the close evidence. A phase may close its own scope while handing a residual portion to another phase; it may not mark the entire finding fixed prematurely.

Phase 13 has produced the deterministic claim-level policy, published-requirement pinning, producer adapters and append-only projection implementation. The published backend reliability pack and empty-state goal journey are now verified through Web → Kong → Learning → Neon. F4/F5 remain `OPEN`: objective, practical and delayed-recall producer evidence for the new pack has not yet been exercised, so this runtime evidence must not be promoted to a full evidence-chain or mastery-validity claim. See [`Phase 13 runtime evidence`](../evidence/phase-13/phase-13-runtime-2026-09-07.md).

Phase 11 has produced implementation and controller-test evidence for the F3 append-only review/evidence slice. F3 remains `OPEN` until the submission → review → correction path is exercised through the normal Web → Kong → Learning boundary with the migration applied; Phase 13 still owns the projection handoff.

Phase 12 has produced implementation, policy/controller-test and Neon runtime evidence for the F6 retrieval slice. F6 is `CLOSED` for its technical scope: purpose filtering, server grading, idempotency, fixed scheduler behavior and attempt provenance were exercised through Kong → Learning → Neon. Phase 13 still owns interpretation of retrieval attempts into knowledge state; the temporary runtime fixture has a separate cleanup residual.

Phase 17/18 corrective work now captures outcome specifications through the CLI, locks analysis by subject × goal plan × requirement version, preserves practical evidence per pinned rubric criterion, and records the relevant focused/full test evidence. F7 remains `OPEN` because real Neon capture/report and research-validity gates have not been reproduced; fixture results are not learning-outcome evidence. F9 remains `OPEN` because the current authenticated Web → Kong and accessibility matrix is still missing. The earlier `TECHNICAL READY` artifact is historical and superseded.

Phase 14–15 has produced and technically closed the deterministic goal-unit path and goal-bound next-action baseline. Policy tests cover prerequisite closure, unmapped units, action priority and claim-level goal closure; the Neon dev journey returns a pinned-pack `READY` state with a deterministic path revision. F1/F2/F8 technical scope is implemented, while full entitlement/correction/accessibility and learner/reviewer acceptance remains F9/Phase 16 work. This close does not claim optimal path, mastery validity or learning effectiveness.

The registry keeps F1/F2/F8 open only where that integration residual still exists; Phase 14–15 owns no remaining deterministic path/action implementation defect. Phase 16 may reopen the owning capability when browser evidence identifies a producer or contract defect.

## Legacy finding disposition

The 38 IDs below remain preserved in [`docs/discovery/04-finding-registry.md`](../discovery/04-finding-registry.md). This table is a dated disposition, not a rewrite of their historical state. A legacy finding is not equivalent to F1–F9 unless the relation is explicit.

| Legacy IDs | Disposition after Phase 8 | Current owner / handoff |
|---|---|---|
| SEC-001, SEC-002, SEC-003, FIN-001, AUTH-001, PROD-002, MEDIA-001, OPS-001, OPS-002, API-001, DOC-001, UX-001, UX-003, AI-002 | Historical closed/contained or safe-off state retained; keep regression or rollout conditions. No automatic F1–F9 mapping. | Original owner; re-open only with fresh regression or rollout evidence |
| EDU-001, EDU-002, EDU-003, EDU-004, COURSE-001, COURSE-002, LEARN-001, MEDIA-002, MEDIA-003, CERT-001, PROD-001, PROD-003, AUTHOR-001, AUTH-002, API-002 | Historical implementation residual or restored surface; current product/runtime claim requires re-audit. | Phase 9, 10, 11, 13 or 16 according to the affected capability |
| PAY-001, NOTIF-001, OBS-001, ADMIN-001 | Operational/evidence residual outside the core learning-loop critical path unless a later phase demonstrates a direct dependency. | Existing owner boundary; Phase 16 only for required handoff/acceptance |
| TEST-001 | Historical protective-test coverage residual; use targeted capability verification in the owning phase. | Owning service and Phase 16 integration acceptance |
| PERF-001, PERF-002, UX-002 | Historical performance/UX breadth residual; defer until a measured product need exists. | Performance/UX owner; not a Phase 8 blocker |
| AI-001 | Historical Agent/MCP risk finding retained as a long-term constraint. It does not authorize Agent implementation. | Post-16 Agent entry gate |

## F1–F9 handoff rule

F1–F9 are the current learning-foundation findings. Their owner phase must produce the close evidence in the roadmap. Legacy findings may provide context or regression constraints, but they cannot be used to claim an F1–F9 close without the current close evidence.

## Phase 20 residual disposition (2026-09-11)

- **F4/F5:** policy and producer-coverage hardening đã có focused tests; content readiness bốn pack đã `READY`, nhưng runtime criterion fixtures và correction/conflict evidence còn thiếu.
- **F8:** knowledge-check target và pinned-pack context đã được nối ở Goal Journey; full stale-response và goal-switch browser evidence còn thiếu.
- **F9:** chưa đóng. Web/Kong runtime, revoked/withdrawn recovery, responsive/accessibility và UI mutation evidence vẫn cần chạy qua browser thật.
- **Phase 19 residuals:** giữ nguyên `HOLD`; không chuyển thành PASS nhờ các policy changes này.
## Phase 16 correction (2026-09-08)

Phase 16-A–G implementation is present, but the implementation label is not a final acceptance claim. R1–R5 add the missing content, producer-interpretation, Creator/Discovery and learner-journey checks; R6 remains open until the full Web → Kong → owner services → Neon scenario matrix produces fresh artifacts. F4/F5 remain open until criterion-level objective, practical and delayed-recall fixtures are exercised. F9 remains open until browser, recovery, authorization and accessibility evidence is recorded. No measurement or effectiveness claim is made here.

## Phase 16-A boundary

The account-boundary implementation is recorded separately from F1-F9. Canonical registration accepts `LEARNER` or `CREATOR`; Creator application approval only grants publishing eligibility, and deterministic course/goal-pack validation remains the content gate. Runtime/browser evidence, migration application and Creator credibility/product validation are still open. See [`Phase 16-A record`](../phases/phase-16-a/README.md).

## Phase 16 R1–R6 correction (2026-09-08)

R2 đã có canonical backend pack v4 và seed idempotent trên Neon development; R3 đã sửa interpretation theo criterion và delayed due/provenance; R4 đã exercise Creator approval → self-publish opportunity; R5 đã exercise learner goal → unit → check/practice → delayed retrieval → next canonical action. Các kết quả này không đóng F4/F5/F9 toàn phần. R6 vẫn mở cho final browser/recovery/authorization/accessibility matrix; Phase 17 measurement và mọi Agent/AI experiment vẫn bị khóa.
