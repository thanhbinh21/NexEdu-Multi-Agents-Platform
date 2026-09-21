# NexEdu roadmap — Phase 20–24

**Status:** `CANONICAL EXECUTION ROADMAP — Phase 20 implementation in progress; Phase 19 remains historical engineering evidence`
**Effective date:** 2026-09-11
**Predecessor:** Phase 19 engineering evaluation (`HOLD`); residuals are assigned to Phase 20–24 owners below.

## Product chain

```text
Goal → Knowledge Gap → Key Knowledge → Minimal Learning
     → Practice / Verification → Mastery → Next Action
```

Course remains a content/commercial container. Product foundation comes before evaluation, personalization, career expansion and AI/Agent.

## Current execution order

The roadmap below supersedes the former Phase 20–24 master plan while preserving all Phase 19 records. It does not rewrite historical PASS/HOLD claims.

| Phase | Primary problem | Depends on | Exit outcome |
|---|---|---|---|
| 20 | Learning truth, evidence lineage and journey context can disagree | Phase 19 residuals and existing producers | One flagship goal journey with correct state, recovery and version handling |
| 21 | Correct capability is fragmented across technical dashboard surfaces | 20 | Goal-first learner workspace and role shells with usable recovery/accessibility |
| 22 | Creator/content/Discovery workflows still depend on technical setup or weak references | 20, 21 | Four source-backed packs, Creator self-publish and useful Discovery |
| 23 | Creator content production has repetitive work after the manual baseline is stable | 22 | Measured AI draft feasibility with human apply/publish control |
| 24 | The product lacks one reproducible final acceptance and pilot handoff | 20–22, 23 disposition | Development baseline accepted, held or revised with auditable evidence |

Phase 23 is conditional for implementation and never blocks the non-AI core path from 22 to 24. No Agent, Multi-Agent, MCP or autonomous tool execution is in scope.

### Research và detailed plans cho Phase 21–23

**Planning update: 2026-09-19.** Các tài liệu dưới đây là baseline đề xuất dựa trên source revision `36e0ea1` và tài liệu chính thức; implementation/runtime disposition hiện tại được ghi bổ sung trong phase walkthrough/protocol. Phase 20 vẫn giữ gate hiện tại.

| Tài liệu | Quyết định và outcome chính |
|---|---|
| [Research chung](RESEARCH-PHASE-21-23.md) | Source baseline, hướng hiện đại phù hợp, alternatives/trade-offs và dependency gates |
| [Phase 21 — Workspace và role shells](../phases/phase-21/PLAN.md) | Canonical goal/next action, recovery, accessibility; không tính mastery ở frontend |
| [Phase 22 — Content, Creator và Discovery](../phases/phase-22/PLAN.md) | Hoàn thiện bốn pack hiện có; draft→preflight→self-publish; producer readiness và learner mới qua production path |
| [Phase 23 — AI draft feasibility](../phases/phase-23/PLAN.md) | Thử một unit draft có nguồn, human review/apply/publish; baseline, cost/quality gates và PROMOTE_LIMITED/HOLD/DEFER |

Thứ tự implementation vẫn là 20 → 21 → 22, rồi quyết định có mở 23 hay đi thẳng 24. Historical Course-local content `READY` không thay producer/runtime/editorial acceptance; Phase 23 không phải điều kiện bắt buộc để hoàn thiện sản phẩm non-AI.

### Phase 24 — Final acceptance và pilot handoff

**Planning update: 2026-09-20.** [Plan Phase 24](../phases/phase-24/PLAN.md) định nghĩa candidate freeze, mandatory scenario matrix, artifact/coverage checks, rehearsal và quyết định `PROMOTE_DEV_BASELINE` / `HOLD` / `REVISE`. Plan đối chiếu implementation slices mới của Phase 21–22 nhưng giữ final acceptance bị chặn bởi các upstream gate còn mở.

Theo [ADR-017](../decisions/ADR-017-defer-phase-23-ai-draft.md), Phase 23 hiện `DEFER`; baseline nghiệm thu đi theo nhánh non-AI. Development acceptance, pilot readiness và human learning effectiveness được ghi riêng; lập plan không mở production deployment hoặc pilot thực tế.

## Current dependency graph

```text
Phase 19 residuals → 20 → 21 → 22 ─────→ 24
                              └→ 23 ────→ 24 (promoted actions only)
```

The remainder of this file retains the Phase 8–19 contracts as historical reference. Their status and evidence are not changed by the Phase 20–24 execution roadmap.

## Phase order

| Phase | Primary problem | Depends on | Exit outcome |
|---|---|---|---|
| 8 | Conflicting authority and scope | Approved direction | One current baseline and roadmap |
| 9 | Missing concept/unit learning pack | 8 | Learner opens a goal-relevant unit directly |
| 10 | Objective checks not usable as evidence | 9 | Versioned knowledge-check evidence |
| 11 | Practical review can overwrite/blur evidence | 9, 10 | Versioned human-reviewed practical evidence |
| 12 | Retrieval is separate from learning evidence | 10 | Purpose-aware retrieval with server grading |
| 13 | Knowledge state is inconsistent | 9–12 | Explainable gap/mastery projections |
| 14–15 | Goal journey still needs unit path, next action and closure | 13 (+ producer actions from 9–12) | Minimal unit path, executable next action and claim-level goal closure |
| 16-A | Learner, Creator and Admin identity/publish boundary is mixed | 14–15 | Separate Creator account, first-time application approval and deterministic self-publish eligibility |
| 16-B | Product language and information architecture are technical | 16-A | Shared shell and navigation for goal learning, trusted knowledge, Creator and technology discovery |
| 16-C | Creator credibility and trusted authoring are unclear | 16-A, 16-B | Approved profile proof, ownership and deterministic publish boundary |
| 16-D | Development content and demo data are misleading | 16-C | Repeatable canonical pack/opportunity seed without fake credibility or outcomes |
| 16-E | Learner flow exposes internal state and fragments actions | 13–15, 16-B | User-facing learner journey with correct target and recovery copy |
| 16-F | Technology updates do not become learning opportunities | 16-B, 16-C, 16-D | Source-backed, explicitly mapped discovery and learning action |
| 16-G | Creator/Admin operations are fragmented | 16-A, 16-C, 16-E | Correct approval, archive, review, revenue and curated discovery operations |
| 16 | Full loop lacks runtime/UI proof | 16-A…16-G + 9–15 | Stable Web → Kong → service learning loop across all product pillars |
| 17 | Metrics mix instrumentation and outcome claims | 16 | Reproducible learning-outcome data |
| 17-U | Formative usability & friction detection | 17 | Observed learner/reviewer friction and owner defect reports |
| 18 | Study protocol/recruitment not ready | 17, 17-U | Frozen feasible research protocol |
| 19 | Thesis effectiveness not evaluated | 18 | Auditable study readout and bounded conclusion |

## Dependency graph

```text
8 → 9 → 10
          ├→ 11
          └→ 12
9 + 10 + 11 + 12 → 13
13 → 14–15
14–15 → 16-A → 16-B → 16-C → 16-D → 16-E → 16-F → 16-G → 16 → 17 → 17-U → 18 → 19

```

The roadmap is executed one phase at a time. The graph expresses required evidence, not permission to run parallel implementation.

## Execution grouping after Phase 12

Phase 14–15 technical exit has passed with deterministic policy/service/UI slices and explicit account-boundary handoff. Phase 16-A through 16-G have scoped capability records; full Phase 16 remains the final Web → Kong → owner-service runtime/accessibility gate. Phase 17/18 corrective work now has explicit task records, but it cannot close the runtime gates without the real Neon and Web processes.
Phase 13 remains a separate contract gate because knowledge interpretation must be stable before content pruning or recommendation. Phases 14 and 15 share one implementation/verification cycle: checkpoint 14 closes unit path selection, then checkpoint 15 closes next action and goal closure using the same active-goal context, path revision and invalidation rules. Phases 16–19 stay separate because runtime acceptance, measurement, protocol feasibility and thesis evaluation have independent evidence gates.

## Phase contracts

### Phase 8 — Canonical baseline and product scope

**Problem:** Documentation, numbering and completion claims disagree.

**Goal/outcome:** One baseline can be used to open any later phase independently. It defines product vocabulary, thesis boundary, pilot audience/domain, capability status and F1–F9 ownership while preserving historical records.

**Dependency:** Approved goal-oriented direction from the post-Phase-7 review.

**Exit gate:** Every capability separates implementation, runtime acceptance, product validation and research evidence; every finding has an owner and close evidence; no historical document competes for current roadmap/thesis authority. No learning-engine, schema or UI feature work belongs here.

### Phase 9 — Key knowledge and learning units

**Problem:** The path is still course-first and lacks a complete concept/unit learning pack.

**Goal/outcome:** A learner opens one goal-relevant learning unit directly. Publish one backend retry/idempotency/error-reasoning pack with observable claims, concepts, prerequisites, mental models, examples/counterexamples, misconceptions, trade-offs, verification cues, owner, source and freshness metadata.

**Dependency:** Phase 8.

**Exit gate:** Curator publishes the pack and learner opens each unit through the UI; every target claim has content and an assessment/rubric blueprint; published references are versioned and prerequisites are valid. Reuse existing authoring/player and entitlement. No personalized path, Agent or new authoring platform.

### Phase 10 — Knowledge check and objective evidence

**Problem:** Diagnostic/objective assessment is not yet a trustworthy evidence producer.

**Goal/outcome:** A learner completes a knowledge check and receives a result with provenance that later knowledge-state phases can consume.

**Dependency:** Phase 9.

**Scope and exit gate:** Reuse the assessment engine with explicit purpose and concept/skill mapping; persist versioned attempts/results and evidence references; define correction/supersession contracts. Attempt → grading decision → evidence must trace to item/definition versions, retries are idempotent, corrections retain old decisions, answer keys stay server-side, self-report is not assessed evidence, and the check does not complete a course or grant mastery.

### Phase 11 — Practical verification and human review

**Problem:** Practical evidence can be overwritten or lose rubric/reviewer provenance.

**Goal/outcome:** A learner submits an explanation, code-reading, debugging, trade-off or verification task and receives review that can be explained, revised and traced to claims.

**Dependency:** Phase 9 and the evidence contract from Phase 10.

**Exit gate:** Submit → review → revision/correction works through learner/reviewer UI; task/rubric versions are pinned; earlier evidence is immutable; each claim maps to a criterion; disagreement is visible and handled by policy. Review acceptance is not automatically `VERIFIED` mastery. No automated grading, coding sandbox or large calibration study.

### Phase 12 — Retrieval capability

**Problem:** Retrieval uses a separate grading/scheduler model.

**Goal/outcome:** The learner reviews the right knowledge and the system records a valid result and next due time.

**Dependency:** Phase 10; practical review is not a technical prerequisite.

**Exit gate:** Due item → response → server grading → feedback → next schedule works through the UI; the browser cannot assert correctness; scheduler behavior is pinned to a policy version; personal flashcards, training retrieval and delayed verification remain distinct. No retention experiment, FSRS promotion or 28-day outcome claim.

### Phase 13 — Unified knowledge state

**Problem:** Multiple evidence producers do not yet produce one consistent knowledge state.

**Goal/outcome:** The learner can see what is demonstrated, what is missing and what lacks sufficient evidence for the active goal.

**Dependency:** Phases 9–12.

**Exit gate:** One active goal and published requirements drive both gap and mastery; `UNKNOWN`, demonstrated, verified, insufficient and stale evidence have distinct semantics; self-report, disagreement and correction are handled by policy; all three evidence producers update projections consistently; history is retained and explanations are visible. No probabilistic knowledge tracing or path optimization.

The projection must not use one total score, a lone `verifiedAt` timestamp or course completion as proof of all required mastery.

### Phase 14 — Minimal learning path

**Problem:** Learners still follow course sequences instead of only the units required to close a gap.

**Goal/outcome:** A learner receives a short, executable unit path with a reason for every kept, skipped or blocked item.

**Dependency:** Phases 9 and 13.

**Exit gate:** Learning units are canonical path items; prerequisite closure, deterministic ordering, evidence-aware pruning, entitlement, lifecycle and freshness checks are explicit; no unproven prerequisite is removed; two learners with different evidence can receive different paths; legacy course paths cannot compete as a decision source. Capacity/budget limits workload but cannot hide required knowledge.

### Phase 15 — Next action and goal closure

**Problem:** Learners must manually assemble the next step and recommendations can use stale context.

**Goal/outcome:** The learner always has one executable next action for the active goal and can tell when the goal is achieved.

**Dependency:** Phases 12–14; practice/review is consumed through Phase 13.

**Exit gate:** Actions for learn, practice, revision, retrieval and verification resolve to a valid target; new evidence updates knowledge state, path and action; goal achievement has an explanation and is independent of course completion; switching goals clears stale context; one learner flow has no competing UI/path state. No AI coach, adaptive ranking or application-wide redesign.

### Phase 16 — Learning-loop runtime acceptance

**Problem:** API integration and render checks do not prove that a learner or reviewer can complete the loop.

**Goal/outcome:** The target journey is usable through Web → Kong → owner services and is ready to become a research baseline.

**Dependency:** Phases 9–15.

**Exit gate:** Learner and reviewer complete the loop through UI without API/DB intervention; success and failure paths cover retry, resume, version/stale context and revoked access; accessibility and support handoff evidence exist; no critical integrity, authorization or task-blocking accessibility defect remains. Only integration/acceptance defects belong here; missing capability reopens its owner phase.

### Phase 17 — Learning-outcome measurement

**Problem:** Current metrics mix exposure, training, verification and outcome claims.

**Goal/outcome:** The system exports traceable learning data with honest denominators and missingness for later evaluation.

**Dependency:** Phase 16.

**Exit gate:** Event/cohort/outcome definitions and collection paths agree on purpose; fixture, participant, training and held-out evidence are separated; reports trace to source events/evidence; missing windows are explicit; collector cannot confuse `OUTCOME` with `DELAYED_RECALL`; no fixture or small sample is called effectiveness PASS. No participant recruitment or controlled study.

### Phase 18 — Research protocol and feasibility

**Problem:** The study protocol and recruitment/reviewer capacity are not yet feasible.

**Goal/outcome:** A study can be run with its claim limits known before exposure.

**Dependency:** Phases 16 and 17.

**Exit gate:** Research question, control/treatment, rubric, assignment, sample rationale, missing-data handling, analysis, consent, participant/reviewer capacity, held-out tasks and version freeze are complete; treatment differs only in the intervention under study; a pilot validates procedure and measurement; the decision is effectiveness study, protocol revision or feasibility-only thesis. No fixed participant count or superiority threshold is inherited from old plans.

### Phase 19 — Engineering evaluation and thesis handoff

**Problem:** The current development system needs an auditable, reproducible engineering readout before any future human study.

**Goal/outcome:** The project produces a bounded engineering evaluation over frozen development fixtures, including negative or inconclusive results.

**Dependency:** Phase 18 engineering rehearsal and freeze gate. Human recruitment is not a dependency for this phase.

**Exit gate:** Run the frozen scenario matrix; trace source/content/policy versions and artifacts; separate fixture data from any formative data; report missingness, deviations, limitations and performance; align claims to engineering evidence; make a product decision (`PROMOTE_DEV_BASELINE`, `HOLD` or `REVISE`). Human learning effectiveness remains `NOT_EVALUATED`; do not change path policy or open Agent/career work inside the frozen run.

## Interface and contract ownership

These are contract directions for phase planning, not schema or route prescriptions. Every detailed plan must preserve `ApiResponse<T>`, service database ownership and compatibility with existing course/completion contracts.

| Phase | Primary contract boundary |
|---|---|
| 9 | Goal pack, concept/unit references and published definitions |
| 10 | Assessment purpose/mapping and evidence/correction contract |
| 11 | Task, rubric, submission and review provenance |
| 12 | Retrieval scheduling and typed attempt purpose |
| 13 | Active-goal requirements and knowledge-state projections |
| 14 | Unit-based path, eligibility and reason codes |
| 15 | Actionable next step and goal-achievement lifecycle |
| 17 | Measurement and export definitions |

## F1–F9 ownership

| Finding | Owner | Supporting phases |
|---|---|---|
| F1 | 14 | 9, 13, 16 |
| F2 | 15 | 9–14, 16 |
| F3 | 11 | 10, 13 |
| F4 | 13 | 10–12 |
| F5 | 13 | 10–12 |
| F6 | 12 | 10 |
| F7 | 17 | 10, 12, 16, 18, 19 |
| F8 | 15 | 13, 14, 16 |
| F9 | 16 | 9–15 |

## Post-foundation entry points

After Phase 16, personalization candidates may be selected one at a time with a baseline and hypothesis:

| Candidate | Expected outcome | Gate |
|---|---|---|
| Goal/path optimization | Less unnecessary study or time-to-target without false prerequisite skips | Stable loop, baseline metrics and false-skip guardrail |
| Mastery-policy refinement | Fewer false-ready/false-gap decisions and better stale-evidence handling | Reliable evidence/rubrics and independent comparison data |
| Retrieval personalization | Lower workload or better delayed retention than the fixed scheduler | Review history, held-out evaluation and measured baseline |

AI/Agent has the same evidence gate but is not a mandatory phase. A proposal must define problem, user, why deterministic logic is insufficient, context, risk/safety, metrics, baseline, kill criteria and prerequisites. Start with the simplest adequate workflow; multi-agent, RAG, MCP and orchestration need separate evidence. Career/interview expansion requires independent demand and content evidence and is not on the critical path by default.

## Phase lifecycle

Each phase follows `Research → Detailed plan → Implement → Verify → Close`. A phase may close technical scope without closing product validation or thesis evidence. Residuals must be assigned to an owner phase; Phase 16 is not a general cleanup phase.

## Phase 16 R1–R6 correction (2026-09-08)

R1–R5 đã có implementation và vertical-slice evidence trên Neon development. R6 final runtime/UI acceptance vẫn mở; chưa được dùng kết quả seed, build hoặc một vài browser slice để mở Phase 17. Các scenario còn thiếu gồm recovery, revoked access/content version, correction conflict, cross-owner isolation và accessibility. Xem [Phase 16 record](../phases/phase-16/README.md) và [evidence matrix](../evidence/phase-16/phase-16-r1-r6-2026-09-08.md).
