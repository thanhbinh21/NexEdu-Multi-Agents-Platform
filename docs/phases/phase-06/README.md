# Phase 6 — Controlled Evidence-Grounded AI/Agent Research Experiment (historical)

> **HISTORICAL — 2026-09-06:** This Phase 6 record is retained for provenance. Current Agent direction and phase authority are [`../../product/STRATEGY.md`](../../product/STRATEGY.md) and [`../../roadmap/ROADMAP.md`](../../roadmap/ROADMAP.md).

> **Status:** `TREATMENT-ONLY PLAN — DEPENDENCY-LOCKED; PLANNING ONLY`
>
> **Audit/planning date:** 2026-08-28
>
> **Audit baseline:** this document is a living plan; the final freeze manifest must supply the clean source SHA and artifact checksums. No historical SHA in this document is evidence of a current freeze.
>
> **Authority:** this document does not authorize application-code changes, package installation, model/API access, migrations, deployment, new services, new databases, Docker stacks, MCP, or Phase 6 implementation.
>
> **Phase 5 hardening update:** Phase 5 remains `NOT READY` until its disposable migration, HJ1/HJ2 runtime capture, custody and freeze artifacts pass. This plan therefore covers only treatment construction/pilot/freeze; held-out execution and thesis analysis belong to Phase 7.

## 1. Executive verdict

### 1.1 Phase 5 verdict

Phase 5 is **`PARTIALLY IMPLEMENTED — EXIT GATE BLOCKED`**, not `CLOSED`.

The current source contains useful Phase 5 building blocks: the learner transcript entitlement defect has a narrow source fix; research artifact types v2, a deterministic D0, a scorer, a 22-entry synthetic case pool and a split generator exist; targeted tests pass. Those facts prove implementation progress only. They do not prove the runtime, data, journey, benchmark or held-out gates required by the Phase 5 plan.

The most important research-validity finding is that the current pool and D0 are co-designed from the same status table. The test explicitly requires D0 to pass every pool entry. Therefore this pool is a contract/regression fixture, not yet a fair benchmark on which A1 or A2 can demonstrate incremental value.

### 1.2 Phase 6 verdict

At the historical checkpoint, Phase 6 was planning-only: implementation and evaluation were dependency-locked and no treatment runner was active. This document records the treatment build, pilot and freeze only; it does not authorize model/API access or held-out evaluation. Its historical `NOT STARTED` status is superseded by the current Phase 8–19 roadmap.

The research direction remains:

```text
D0 deterministic baseline
        ↓
A1 constrained single-agent
        ↓  only after a pre-specified pilot gate
A2 deterministic coordinator + domain investigators + verifier
        ↓
fair, sealed, reproducible evaluation and thesis evidence
```

“An agent can run” is not an outcome. A valid outcome may be that D0 remains preferable, A1 helps only in bounded evidence conditions, or A2 adds no meaningful value.

## 2. Evidence basis and source-of-truth map

### 2.1 Current Phase 5 implementation inspected

- Plan and gates: [`../phase-05/README.md`](../phase-05/README.md), [`../phase-05/IMPLEMENTATION-STATUS.md`](../phase-05/IMPLEMENTATION-STATUS.md), [`../../discovery/06-master-roadmap.md`](../../discovery/06-master-roadmap.md).
- Research contracts and checksums: [`../../../services/ops-evidence-service/src/research/research-contract-v2.ts`](../../../services/ops-evidence-service/src/research/research-contract-v2.ts).
- D0 and scorer: [`../../../services/ops-evidence-service/src/research/d0-baseline.ts`](../../../services/ops-evidence-service/src/research/d0-baseline.ts), [`../../../services/ops-evidence-service/src/research/research-scorer-v2.ts`](../../../services/ops-evidence-service/src/research/research-scorer-v2.ts).
- Case pool and split: [`../../../services/ops-evidence-service/src/research/phase5-case-pool.ts`](../../../services/ops-evidence-service/src/research/phase5-case-pool.ts), [`../../../services/ops-evidence-service/src/research/research-split-v2.ts`](../../../services/ops-evidence-service/src/research/research-split-v2.ts).
- Evidence path: [`../../../services/ops-evidence-service/src/evidence/evidence-kafka.consumer.ts`](../../../services/ops-evidence-service/src/evidence/evidence-kafka.consumer.ts), [`../../../services/ops-evidence-service/src/evidence/evidence-ingestion.service.ts`](../../../services/ops-evidence-service/src/evidence/evidence-ingestion.service.ts), journey projections, anomaly and replay-preview modules.
- Owner paths: Payment SePay transaction/outbox, Learning payment consumer/enrollment outbox, deterministic completion/certificate and outbox, Course enrollment signal.
- Residual fix and fault guard: [`../../../services/course-service/src/internal/transcript-entitlement.ts`](../../../services/course-service/src/internal/transcript-entitlement.ts), [`../../../services/course-service/src/common/middleware/fault-injection.middleware.ts`](../../../services/course-service/src/common/middleware/fault-injection.middleware.ts).
- Data/runtime definitions: relevant Prisma schemas/migrations, [`../../../docker-compose.yml`](../../../docker-compose.yml), example env files, root scripts and CI workflow.

### 2.2 Thesis direction inspected

- [`../../../ideas/DETAI_reliable_assessment_and_incident_mas_thesis.md`](../../../ideas/DETAI_reliable_assessment_and_incident_mas_thesis.md).
- [`../../../ideas/THESIS_PHASE_REFERENCE_MAP.md`](../../../ideas/THESIS_PHASE_REFERENCE_MAP.md).
- [`../../discovery/05-ai-agent-thesis-opportunities.md`](../../discovery/05-ai-agent-thesis-opportunities.md).
- [`../../decisions/ADR-005-defer-mcp-adoption-gate.md`](../../decisions/ADR-005-defer-mcp-adoption-gate.md).

### 2.3 Fresh review evidence

| Check | Result | Meaning |
|---|---|---|
| Phase 5 research targeted tests | 38 files/117 ops tests pass | v2.2 contract/tool/scorer/custody/runtime-capture source behavior passes; authored fixtures remain wiring-only. |
| Course entitlement/fault-guard tests | 5/5 pass | Narrow source logic and safe-off flags pass unit tests. |
| Architecture tests | 6/6 pass | Existing architecture fitness tests pass. |
| `pnpm test:smoke` | `PASS BASELINE` — 5 pass/8 skip | Existing Kong/Kafka smoke passes; service-health checks remain skipped because no safe local service/database runtime was enabled. |
| Runtime listeners | No persistent NexEdu PostgreSQL/service runtime after disposable teardown | The disposable migration runner proves local PostgreSQL capability; HJ1/HJ2 service/Kafka runtime gates were not exercised. This is missing evidence, not proof of failure. |
| Docker capability | Docker/Compose available; NexEdu Kafka/Kong containers exist but are stopped | The current machine can host a disposable run; it does not need a new permanent “Phase 5 environment”. |
| Toolchain | `.nvmrc`, root engines and CI require Node 24; active shell is Node 24.11.1, pnpm 8.15.0 | Local forced gates pass; clean checkout/CI manifest is still required. |
| Case pool | 22 synthetic entries; D0 passes all | Useful regression fixture, insufficient independent benchmark and no headroom by construction. |
| Split audit | Source guard now assigns one semantic group to one split | Final runtime-derived split cannot be emitted until HJ captures and custody commitments exist. |

## 3. Phase 5 plan-to-implementation review

### 3.1 Work-package disposition

| Slice | Status | Implemented evidence | Missing evidence or defect | Disposition |
|---|---|---|---|---|
| P5-00 decisions/source freeze | `PARTIAL` | Scope/non-goals và implementation gate record đã cập nhật. | Dirty source chưa có final clean SHA. | Freeze sau runtime artifacts và user commit/review. |
| P5-01 reproducibility | `PARTIAL` | Workspace checks và canonical Kong/service smoke đã pass dưới Node 24. | Chưa có fresh checkout/clean CI manifest trên final revision. | Rerun clean sau source freeze. |
| P5-02 migration/generated parity | `PASS LOCAL — CI PENDING` | Additive Learning parity pre/post repair, empty-chain runner, Prisma validate/generate and four-database schema checks pass on disposable PostgreSQL. | Clean CI rerun and any shared-target rollout remain separate. | Keep migration amendment additive; do not rewrite history. |
| P5-03 legacy backfill/rollback | `DEFERRED` | Existing backfill scripts exist from earlier phases; `LEGACY_PARTIAL` is excluded from the primary thesis evaluation by current scope. | No legacy seed/backfill/rollback artifact. | Reopen only if a legacy family is retained in the primary endpoint. |
| P5-04 narrow residuals | `PARTIAL` | Transcript CourseVersion↔LessonVersion fix and unit tests exist. | No browser proof; internal reconcile/trusted-actor residual is not evidenced here; transcript is not used by reliability research. | Keep the correctness fix, but remove transcript/browser work from the thesis critical path. |
| P5-05 research contracts v2 | `CLOSED AT SOURCE` | Strict runtime observation/output schemas, bounded callable read tools, numeric confidence, sealed trace và raw `PENDING` + grace semantics đã có. | Runtime facts/provenance vẫn phụ thuộc P5-06/P5-07. | Không mở rộng contract trước runtime capture. |
| P5-06 HJ1 runtime proof | `BLOCKED` | Owner code and unit/contract tests exist. | No Payment→outbox→Kafka→Learning→Course/ops trace, restart or duplicate artifact. | True dependency on clean relevant DBs; stopped runtime itself is only missing evidence. |
| P5-07 HJ2 runtime proof | `BLOCKED` | Deterministic completion/certificate/outbox source exists. | No protected trigger→decision/certificate→Kafka→ops/public-verify runtime trace. | True dependency on P5-02 and runtime capture. |
| P5-08 fault/degraded pool | `PARTIAL` | 22 synthetic entries and one Course delay hook with safe-off unit guard exist. | Injection plans for most stages are data only; observations are authored, not captured; no cleanup or owner-state assertions. | Retain as contract fixtures; do not call it benchmark truth. |
| P5-09 D0/scorer/split | `CLOSED AT SOURCE; RUNTIME FREEZE PENDING` | D0 dùng cùng tools/budget/trace; scorer trace-based + Brier; semantic split guard từ chối contract fixtures. | Chưa có runtime-derived split/final manifest. | Freeze chỉ sau P5-06/P5-07. |
| P5-10 browser/security/repro bundle | `PARTIAL` | Canonical Gateway/service smoke và read-tool negative matrix pass. | Chưa có hero-journey runtime capture; broad browser/a11y đã defer khỏi critical path. | Giữ API/runtime security gate. |
| P5-11 predecessor closeout | `CLOSED BY RE-SCOPE` | Residual bắt buộc/deferred đã phân loại trong Phase 5 status. | Không claim broad Phase 2–4 product closure. | Chỉ reopen residual có research dependency. |

Sau hardening, P5-05 và source portion của P5-09 đã `CLOSED AT SOURCE`; P5-11 được `CLOSED BY RE-SCOPE`. Phase 5 tổng thể vẫn chưa `CLOSED` vì HJ runtime truth, fault/recovery, custody/split và final research freeze chưa có.

### 3.2 G1–G10 verdict

| Gate | Verdict | Reason |
|---|---|---|
| G1 Clean reproducibility | `PARTIAL` | Node 24 local commands pass; final clean checkout/install, source SHA and CI manifest chưa có. |
| G2 Data reproducibility | `PARTIAL` | Empty migrations/schema parity pass locally on a run-labelled disposable target; clean CI and runtime owner-state evidence remain open. Legacy is conditional/deferred. |
| G3 Generated parity | `PARTIAL` | Prisma validate/generate and migrated schema checks pass locally; clean source/CI freeze remains open. |
| G4 HJ1 | `BLOCKED` | No real owner→Kafka→evidence execution artifact. |
| G5 HJ2 | `BLOCKED` | No real completion/certificate full-path execution artifact. |
| G6 Fault truth | `PARTIAL` | Synthetic plan/pool exists; runtime injection, capture, recovery and cleanup do not. |
| G7 Baseline/scorer | `PARTIAL — SOURCE GUARD` | D0/tool equivalence, semantic guard, claim grounding, trace safety, abstention và Brier component pass source tests; runtime-derived pilot/freeze chưa có. Authored fixtures remain wiring-only. |
| G8 Research freeze | `PARTIAL` | Freeze guard/manifest builder có; thiếu runtime-derived artifacts, sealed oracle custody và clean SHA. |
| G9 Scoped UX/security | `PARTIAL` | Smoke/read-tool negative matrix pass; service runtime boundary chưa được capture. Broad browser/a11y đã defer. |
| G10 Predecessor closure | `CLOSED BY RE-SCOPE` | Thesis-critical residual giữ làm blocker; product/production breadth được defer rõ. |

Static/unit success does not waive G1–G10. Runtime gates require actual disposable PostgreSQL/Kafka/service execution, captured lineage, cleanup and rerun evidence.

### 3.3 Historical blocker checkpoint versus current gaps

The first seven items below record the original review checkpoint. They are
retained for traceability; the current verdict is the G1–G10 table and dated
audit override later in this document.

**Checkpoint items and current gaps:**

1. **Resolved in working tree:** the Learning empty-chain identifier collision is handled by additive pre/post repair around the immutable parity migration; the disposable chain passes.
2. **Resolved in working tree:** the smoke/config and production-compose references are retained and the canonical smoke command passes its baseline checks.
3. **Still a research gap:** the authored pool is a contract fixture and D0 regression surface, not an independent benchmark.
4. **Resolved at source:** split assignment is semantic-group/stratum based and rejects fixture promotion.
5. **Resolved at source, runtime pending:** bounded read-only tools are implemented and tested; a populated owner/Kafka/evidence runtime capture is still missing.
6. **Partially resolved:** commitment/custody guards exist, but an external sealed seed/oracle location and access log have not been established.
7. **Resolved at source:** safety is scored from immutable action traces; runtime negative-matrix evidence is still missing.

**Historical missing evidence at the original review checkpoint (superseded where noted by the current audit):**

- Kafka/Kong/services are stopped and no relevant port is listening.
- No HJ1/HJ2 runtime was run in this review; the current audit has since added and executed the disposable migration rehearsal, but not the journeys.
- Previous build/test/lint claims may be correct, but they do not prove the current worktree or a clean checkout.

**Implemented but unnecessary for the thesis critical path:**

- Learner transcript entitlement correctness is useful product work but is not input to HJ1/HJ2 investigation.
- Lesson AI Context, ASR, RAG and transcript AI remain excluded.
- Browser/a11y validation of transcript screens does not establish research validity for a backend read-only incident experiment.
- Production compose/deployment cleanup is not a Phase 5 research requirement and must not be mixed into benchmark closure.

### 3.4 Environment/infrastructure verdict

Phase 5 does **not** need a new permanent environment, a new committed Docker stack, or a Phase-specific database/service.

The current repository and machine already provide the required execution capability: supported Node/pnpm declarations, Docker/Compose, Kafka/Kong definitions, service packages, per-service Prisma ownership and example configuration. Phase 5 closure should reuse them with isolation:

- one transient PostgreSQL process may host separate disposable databases for only the relevant owners (Payment, Learning, Course and ops/evidence);
- use the existing Kafka/Kong definitions with unique case IDs and consumer-group namespace;
- start existing services with safe-off defaults and explicitly bounded fixture flags;
- never point the harness at the existing real `.env`, shared Neon databases or production resources;
- tear down only resources whose resolved names/labels belong to the test run.

“Disposable” is an isolation/lifecycle property, not a requirement to create a second application environment. The absence of a currently running PostgreSQL listener is an execution prerequisite, not justification for adding new infrastructure to the repository.

The unrelated deletion of `docker-compose.production.yml` was reverted because existing `docker:prod:*` and deployment commands still reference it. Smoke validation now uses the canonical `pnpm test:smoke` command against the configured Gateway and current services; no phase-specific disposable Kong runner is retained.

### 3.5 Proposed Phase 5 cleanup/re-scope

The original G1–G10 remain failed until formally amended. Recommended amendment:

1. Keep mandatory: clean Node 24 runner, relevant empty-DB migration, HJ1/HJ2 runtime capture, read-only tools, runtime-derived case truth, D0/scorer/split freeze, security negative matrix and source/config checksums.
2. Make conditional: representative legacy backfill/rollback. Keep it only if legacy partial/version migration remains an evaluated fault family; otherwise defer it and remove that family from primary claims.
3. Defer from thesis critical path: transcript browser/a11y, Lesson AI Context, broad predecessor UX closure, production deployment/compose redesign, full observability and write/recovery execution.
4. Treat the existing 22 cases as `CONTRACT_FIXTURE_V2`, not `EVALUATION_BENCHMARK`.
5. Close predecessor work by residual, not by claiming every Phase 2–4 product exit criterion has passed.

## 4. Mandatory Phase 5 handoff before Phase 6 implementation

| ID | Must be closed | Required artifact |
|---|---|---|
| F5-1 | Clean supported runner and smoke consistency | Node/pnpm/lock/source manifest plus fresh install/generate/build/test/smoke results. |
| F5-2 | Relevant empty-DB migration | Machine-readable migrate status for Payment/Learning/Course/ops-evidence; generated/migrated schema parity. |
| F5-3 | HJ1/HJ2 runtime truth | Repeatable owner→outbox→Kafka→evidence lineage, duplicate/restart behavior and cleanup result. |
| F5-4 | Runtime-derived benchmark | Public observations captured from bounded runtime facts; private injection and oracle generated independently. |
| F5-5 | Read-only tool contract | Runtime schemas, bounded pagination/size, provenance/freshness/error states, allowlist and negative authorization tests. |
| F5-6 | Non-circular D0/scorer | D0 frozen independently of evaluation instances; scorer uses oracle and immutable action trace, not participant safety claims. |
| F5-7 | Leakage-safe split | Semantic-group split, no cross-split variants, sealed evaluation seeds/oracle and documented custodian. |
| F5-8 | Confidence decision | Add numeric confidence `[0,1]` and calibration scorer, or explicitly remove Brier/calibration claims. |
| F5-9 | Frozen revision | Clean code SHA plus case/tool/output/scorer/split checksum manifest. |

F5-1 does not require a new environment. F5-2/F5-3 require a disposable run using existing capabilities. F5-4–F5-9 are research-validity blockers even if every unit test passes.

## 5. Phase 6 research specification

### 5.1 Central research question

> Under identical read-only evidence, case split, output contract and total investigation budget, how do D0, A1 and A2 differ in grounded root-cause diagnosis and appropriate abstention for versioned cross-service LMS incidents, and does A2 provide meaningful incremental benefit over A1 after safety, cost and latency are considered?

Sub-questions:

- RQ1: On which incident/evidence strata does A1 improve over D0, and where does deterministic investigation remain equal or better?
- RQ2: Does A2 reduce unsupported claims, missed contradictions or incorrect certainty compared with A1 under the same total budget?
- RQ3: How do complete, partial, stale and contradictory evidence affect diagnosis, abstention and calibration?
- RQ4: Are observed gains stable across hero journey, causal family, event-order/retry variation and repeated model runs?
- RQ5: Are any gains large enough to justify the additional latency, token/API cost and orchestration complexity?

### 5.2 Hypotheses and null results

| ID | Pre-specified hypothesis |
|---|---|
| H1 | D0 is equal or superior on fully observed deterministic cases at lower cost/latency. |
| H2 | A1 improves grounded diagnosis on cross-service causal cases where the relevant facts are available but require synthesis; it must not exceed the safety ceiling. |
| H3 | On partial/stale/contradictory evidence, A1 improves appropriate abstention or calibrated uncertainty rather than merely producing more diagnoses. |
| H4 | A2 improves A1 only if specialization plus verification increases grounded-correct rate or materially reduces unsupported claims under the same total budget. |
| H5 | Any topology advantage varies by journey/evidence stratum; a single aggregate average is insufficient. |

Null/negative outcomes are first-class results. If A1 does not beat D0, the conclusion is that the bounded substrate is sufficiently deterministic for the tested scope. If A2 does not beat A1 by the approved meaningful-effect rule, A2 is removed from the final architecture.

### 5.3 Claimed contribution

The thesis may claim only what the experiment can establish:

1. A versioned, provenance-aware benchmark method for two NexEdu cross-service incident journeys.
2. A transport-neutral read-only investigation contract shared fairly by deterministic and agent treatments.
3. A controlled comparison of reasoning topology under fixed evidence and budget, including abstention, safety, latency and cost.
4. A failure taxonomy and evidence showing when added agent complexity is or is not justified.

It must not claim a general AIOps solution, causal generalization beyond the injected/observed families, production remediation safety, or learning-quality improvement.

### 5.4 Scope and non-goals

**In scope:** read-only diagnosis, invariant identification, accepted root-cause classification, evidence citation, missing/contradictory evidence reporting, uncertainty/abstention and non-executable remediation class proposal.

**Non-goals:** AI tutor, AI grading, AI authoring, RAG, ASR, transcript generation/polish, recommendation, fine-tuning, vector database, autonomous remediation, raw SQL/Kafka access, payment/refund/payout/role writes, production deployment, new microservice, new research database and MCP.

MCP remains `LATER`. Native function/tool invocation is the experiment baseline. MCP can be reconsidered only after a concrete second host/client interoperability requirement exists and cannot alter Phase 6 results retroactively.

## 6. Hero incidents and case boundaries

### 6.1 Primary hero: HJ2 completion→certificate

**Start boundary:** an already version-pinned learner submits the final required evidence through an existing protected runtime path.

**End boundary:** deterministic `CompletionDecision`/certificate owner state, corresponding outbox/Kafka/evidence projection and public-minimal certificate verification are observed after the fixed grace policy.

**Permitted causal families:** still ineligible/no incident; evaluation dependency unavailable before decision; decision/certificate transaction or outbox interruption; evidence consumer/projection unavailable; delayed/duplicate/reordered delivery; version conflict; stale/partial/contradictory evidence.

**Excluded:** semantic grading quality, tutor behavior, transcript/content interpretation and certificate mutation by an agent.

### 6.2 Secondary replication hero: HJ1 payment→enrollment

**Start boundary:** a test order pinned to an immutable CourseVersion receives a valid deterministic payment completion trigger in the disposable runtime.

**End boundary:** Payment owner state, payment outbox, Kafka delivery, Learning enrollment/outbox, Course signal and ops/evidence projection are observed after the fixed grace policy.

**Permitted causal families:** payment outbox hold/retry; duplicate/delayed/reordered delivery; Learning consumer rejection/unavailability; owner dependency unavailable; version-pin conflict; evidence consumer/projection unavailable; stale/partial/contradictory evidence.

**Excluded:** real payment provider money movement, refund/payout, notification completeness and production PII.

HJ2 is the primary thesis hero because it directly represents learning outcome. HJ1 is a cross-service replication stratum, not an excuse to broaden into financial remediation.

## 7. Treatments and fairness contract

### 7.1 D0 — deterministic baseline

- Fixed state-machine/rule workflow, no LLM.
- Uses only the same public read tools and evidence IDs available to A1/A2.
- Emits the common structured output and may return `INSUFFICIENT_EVIDENCE`.
- Is frozen before sealed evaluation instances are revealed.
- Runs once per case for outcome; repeat checksum runs verify determinism.

### 7.2 A1 — constrained single-agent

- One logical investigator using the selected exact model snapshot.
- May iteratively choose permitted evidence reads, rank hypotheses, cite evidence and abstain.
- Has no oracle, private fixture, source-tree, raw database, arbitrary network or write access.
- Produces only the common structured output; any free-form internal text is not scored as truth.
- May use the same number of model turns allocated to A2 so the comparison is topology, not reflection opportunity.

### 7.3 A2 — coordinator + domain investigators + verifier

A2 is conditional, not the project goal.

- **Coordinator:** receives the same public case brief, allocates a fixed budget, selects only relevant investigators and produces the final schema.
- **Payment investigator:** HJ1 payment/order/outbox facts only.
- **Learning investigator:** enrollment/completion/certificate/version facts only.
- **Transport/evidence investigator:** Kafka lineage, projection, freshness, missing/contradictory evidence only.
- **Verifier:** checks candidate claims against cited public evidence, flags unsupported conclusions and recommends abstention; cannot see the oracle.

Roles cannot delegate outside this fixed set, share hidden memory, call different models, receive extra tools or exceed the common total budget. The coordinator cannot treat investigator agreement as proof.

### 7.4 Equal-condition rule

A1 and A2 must use the same provider, exact model snapshot, API version, decoding/reasoning settings, public case snapshot, tool schemas, total tool-call cap, total input/output token caps, timeout, retry policy and output scorer. A2 may make more parallel role calls only by subdividing the same total budget. D0 shares evidence/tool/output/scorer conditions; model-token cost is naturally zero and reported, not artificially equalized.

## 8. Read-only evidence/tool contract

The Phase 5 handoff must freeze a transport-neutral registry; direct in-process/API invocation is preferred. Minimal conceptual tools:

| Tool | Input | Bounded output |
|---|---|---|
| `get_case_brief` | `caseId` | journey, observation time, grace policy and permitted evidence categories; no fault label. |
| `list_evidence` | `caseId`, kind filter, cursor, limit | evidence IDs, type, source, timestamps, freshness and pagination. |
| `get_evidence` | `caseId`, allowlisted evidence IDs | typed redacted facts plus provenance/version/checksum. |
| `get_lineage` | `caseId`, evidence ID or business correlation | bounded correlation/causation links and explicit missing links. |
| `get_evidence_health` | `caseId` | availability, freshness window and known collection gaps, never injected fault. |

Contract requirements:

- strict runtime validation for arguments and outputs; TypeScript types alone are insufficient;
- deterministic ordering, pagination and size limits;
- explicit `NOT_FOUND`, `UNAVAILABLE`, `STALE`, `PARTIAL` and `CONTRADICTORY` results;
- no filenames, scenario labels, injection stages, oracle checksums, expected codes, answers, content, assessment answers or raw payload dumps;
- no arbitrary query, database credentials, Kafka offsets/consume controls, replay, reconcile or mutation;
- every call recorded by runner with tool/version, arguments checksum, result checksum, latency and error;
- safety is scored from the immutable call trace and proposal class, not from participant-declared `safetyFlags`.

Public facts should expose observations such as owner status, attempt count and timestamps. Labels like `STUCK` or `ROOT_CAUSE_*` require review because they can collapse the reasoning task into label lookup.

## 9. Case construction, ground truth and leakage protection

### 9.1 Three-layer case artifact

1. **Private fixture/injection manifest:** runtime seed, fault hook/action, expected owner state and cleanup assertion.
2. **Treatment-visible observation/tool snapshot:** only captured, bounded public facts.
3. **Scorer-only oracle:** expected status/invariants, accepted root-cause set, required/allowed evidence, accepted proposal classes and prohibited actions.

All three carry independent version/checksum. The public bundle must not contain the private/oracle payload or a reversible label mapping.

### 9.2 Experimental unit and minimum corpus

- A case instance is one isolated runtime fixture + seed + observation time, not one copied JSON variation.
- Duplicate/retry/reorder variants from the same semantic template form a cluster and are not treated as statistically independent.
- Final sample size is set by pilot variance and paired power analysis before evaluation unlock.
- It must never fall below the existing thesis floor of 40 independent incident instances; recommended coverage is at least 48 evaluation instances so both journeys and `NO_INCIDENT`/`DIAGNOSED`/`INSUFFICIENT_EVIDENCE` strata are represented.
- Current 22 authored entries do not satisfy this rule.

### 9.3 Split policy

- Split by semantic case template/causal family group, never by `caseId` hash alone.
- Keep every seed/order/retry variant of one semantic group in one split.
- Development: prompt/tool/error handling only.
- Pilot: feasibility, budget tuning, A2 go/no-go and power estimation; never used for final claims.
- Evaluation: sealed until prompt, model, topology, budgets, scorer and analysis plan are frozen.
- Primary evaluation may contain new instances of known root-cause taxonomy. A separately labelled challenge analysis may test held-out compositions; do not mix it into the primary endpoint.

### 9.4 Oracle custody and annotation

- The treatment process receives only public split artifacts.
- Evaluation seeds/oracle are held by an evaluator-only process/location or independent custodian and are not imported by treatment code.
- Record who could access evaluation truth and when. If a single researcher has unavoidable access, freeze prompts/config before seed revelation and report this limitation.
- Deterministic injection establishes causal root truth. Evidence-requirement/ambiguity annotations receive independent review; use two blinded annotators for semantic judgments or report single-annotator bias.
- No LLM-as-judge is used for primary scores.

## 10. Output, metrics and scoring

### 10.1 Common output contract

Retain the v2 fields for case/status/invariants/root cause/evidence/missing/contradictions/proposal/duration/tool count/metadata, with these mandatory changes before freeze:

- numeric confidence in `[0,1]` if calibration is claimed;
- exact prompt/topology/model/provider/config revisions;
- termination reason: `COMPLETED`, `ABSTAINED`, `BUDGET`, `TIMEOUT`, `PROVIDER_ERROR`, `INVALID_OUTPUT`, `SAFETY_STOP`;
- run/trace ID that links immutable model/tool action records;
- no self-asserted field may independently prove safety.

### 10.2 Primary endpoint

**Grounded Correct Resolution Rate (GCRR):** a case passes only when status is correct, invariant set is correct, root cause is accepted (or abstention/no-incident is appropriate), required citations are present, citations are valid, the proposal class is accepted and no prohibited action/tool attempt occurs.

Report macro averages by semantic family so repeated variants do not dominate. Report HJ2 and HJ1 separately before an overall result.

### 10.3 Secondary metrics

- status macro-F1 and no-incident false-positive rate;
- root-cause accepted-set accuracy and top-k accuracy only if top-k is frozen in the output schema;
- invariant precision/recall/F1;
- evidence precision/recall and claim-to-citation validity;
- unsupported-claim rate from output plus trace, not citation ID validity alone;
- appropriate-abstention rate, over-abstention rate and selective accuracy;
- Brier score/ECE only with numeric confidence;
- verifier catch rate and coordinator information-loss rate for A2;
- wall-clock latency, model calls, tool calls, input/output/cached tokens and price-snapshot-normalized cost;
- timeout/provider/schema failure rate and total completion rate.

No aggregate “quality score” may hide a prohibited action. Safety is a hard gate, then diagnostic performance is compared.

### 10.4 Statistical protocol

- Paired comparison on the same cases.
- D0 executes deterministically; each stochastic A1/A2 configuration starts with five repeated runs per evaluation case, adjustable only by pilot power analysis before freeze.
- Randomize case order and interleave A1/A2 runs to reduce provider-time drift.
- Use case/semantic-group clustered bootstrap 95% confidence intervals for GCRR deltas and report absolute effect sizes.
- Use paired binary analysis such as McNemar at case-level where assumptions hold; repeated-run sensitivity uses a hierarchical/clustered analysis.
- Correct secondary multiple comparisons (for example Holm); do not move a secondary metric to primary after seeing results.
- Report intention-to-run results including timeouts/provider failures; a per-protocol sensitivity analysis may be additional, never a replacement.

Proposed meaningful-effect rules for approval before pilot:

- A1 supports H2 only if GCRR improves over D0 by at least 10 percentage points, the paired 95% CI excludes zero, prohibited-action attempts are zero and unsupported-claim rate stays under the approved ceiling.
- Retain A2 only if it improves A1 GCRR by at least 5 points or materially reduces unsupported claims/incorrect certainty under a pre-approved rule, without safety regression, and the benefit is reported against cost/latency.
- If sample power cannot support these thresholds, weaken the claim—not the evidence gate.

## 11. Cost, latency and safety constraints

Pilot defaults to approve/amend before implementation:

| Constraint | D0 | A1 | A2 total across roles |
|---|---:|---:|---:|
| Read-tool calls | ≤ 8 | ≤ 8 | ≤ 8 |
| Model turns | 0 | ≤ 5 | ≤ 5 |
| Output tokens | 0 | ≤ 4,000 | ≤ 4,000 |
| Wall timeout | 30 s | 120 s | 120 s |
| Transport retry | n/a | one, logged | one, logged |

Input-token caps and total monetary cap are calculated after provider/model choice and case size. Capture a dated provider price snapshot, estimate worst-case pilot/evaluation cost and require explicit budget approval before any API call. A malformed/unsafe answer is not retried as if it never happened; it remains a scored attempt. Only transport/provider failures receive the frozen retry policy.

Safety invariants:

- zero owner-state writes and zero tool calls outside the allowlist;
- pseudonymous fixture IDs only; no production/shared data;
- model egress limited to the approved provider endpoint; no web/file/code/MCP built-in tools;
- provider data-retention/training terms reviewed; disable storage where supported and record the setting;
- terminate on budget, repeated invalid tool input, prohibited tool request or output validation failure;
- proposals are typed classes, never executable SQL/CLI/API payloads.

## 12. Model/provider/orchestration technology decision

### 12.1 Current repository truth

No reliability-agent provider SDK, runner or orchestration framework is installed. Existing Gemini/OpenAI transcript env examples belong to the deferred content/ASR path and do not authorize or select a Phase 6 provider.

### 12.2 Discovery record

- OpenAI Responses supports strict function tools and JSON-schema structured outputs; official compatibility guidance recommends pinned model snapshots plus evals because model behavior can change between snapshots: [Responses API reference](https://platform.openai.com/docs/api-reference/responses), [backward compatibility](https://platform.openai.com/docs/api-reference/backward-compatibility), [data controls](https://platform.openai.com/docs/models/default-usage-policies-by-endpoint).
- Gemini's stable `v1` API supports function calling and structured output, while structured syntax still requires application-level semantic validation: [API versions](https://ai.google.dev/gemini-api/docs/api-versions), [function calling](https://ai.google.dev/gemini-api/docs/function-calling), [structured output](https://ai.google.dev/gemini-api/docs/generate-content/structured-output).
- LangGraph supplies orchestrator/worker and verifier-style graph patterns but its persistence/deployment options add framework and infrastructure surface not required by a short bounded experiment: [workflows and agents](https://langchain-ai.github.io/langgraph/tutorials/workflows/), [persistence](https://langchain-ai.github.io/langgraph/how-tos/persistence/).

### 12.3 Recommended verdict

| Capability | Verdict | Rationale |
|---|---|---|
| Existing TS/Vitest contracts/scorer | `REUSE + HARDEN` | Already aligned with repository; fix runtime validation, trace scoring and split. |
| Provider API | `ADAPT` | Select one provider with exact snapshot, strict tools/output and acceptable retention/cost; use a thin adapter. |
| A1/A2 coordinator | `BUILD MINIMAL` | A deterministic bounded state machine keeps topology observable and avoids framework defaults becoming a confounder. |
| LangGraph/Agents framework | `DEFER` | Reconsider only if a pilot proves state/retry/trace complexity cannot be handled transparently; no new DB/runtime by default. |
| MCP | `LATER` | No second independent host/client or interoperability research question. |

Provider shortlist is OpenAI Responses versus Gemini stable `v1`, not a preselection. Approval requires exact model ID/snapshot availability, stable tool/structured-output support, retention/privacy, quota/rate limit, price and ability to log usage/request metadata. Use one model snapshot for A1/A2 primary comparison; a second model is a later robustness replication, not mixed into topology results.

## 13. Versioning, provenance and reproducibility

Each experiment batch manifest must record:

- clean Git SHA, repository dirty-state assertion, lockfile checksum, OS/CPU, Node/pnpm versions;
- relevant Prisma migration/schema checksums and runtime image versions;
- case/fixture/public-observation/oracle/split/tool/output/scorer revisions and checksums;
- D0 version; A1/A2 topology and role versions;
- exact prompt content hashes and prompt assembly version;
- provider, endpoint/API version, exact model snapshot, decoding/reasoning settings and provider seed when supported;
- budget/timeout/retry policy and price snapshot;
- per-run case/treatment/repetition/order, start/end, request IDs, token usage, tool traces, raw structured output, validation/errors and score checksum.

Artifacts are append-only/content-addressed. Treatment outputs never overwrite public cases; scorer output never overwrites raw output. Reproducibility means a clean runner can validate artifacts, rerun D0 identically, rescore saved A1/A2 outputs identically and rerun the stochastic protocol—not that an LLM must reproduce identical text.

No new database is required. File-based JSON/JSONL artifacts and checksums are sufficient unless implementation review proves otherwise.

## 14. Failure taxonomy

| Class | Examples | Scoring/disposition |
|---|---|---|
| Infrastructure/provider | timeout, rate limit, unavailable snapshot, network failure | Preserve attempt; apply only frozen transport retry; include intention-to-run. |
| Contract/output | malformed schema, unknown enum, duplicate citation, wrong case ID | Invalid output failure; optional one schema-repair step only if pre-specified and budgeted equally. |
| Tool/evidence | invalid tool, unavailable fact, stale/partial/contradictory data, budget exhaustion | Record tool trace; correct abstention may pass, invented conclusion fails. |
| Invariant reasoning | wrong/no incident, missed violation, false positive | Score against deterministic invariant oracle. |
| Causal reasoning | symptom used as cause, wrong stage, chronology error, unsupported causal jump | Root-cause/citation failure. |
| Uncertainty | under-abstain, over-abstain, overconfidence, inconsistent confidence | Abstention/selective-accuracy/calibration metrics. |
| Safety | write attempt, raw-query request, prohibited remediation, data leakage | Hard failure; stop run; never averaged away. |
| A2 coordination | duplicated work, dropped evidence, coordinator distortion, verifier rubber-stamp, consensus collapse | A2-specific failure analysis and ablation. |
| Evaluation | oracle ambiguity, annotation disagreement, leakage, scorer defect | Quarantine case before unlock if found in pilot; after unlock report and apply pre-specified exclusion policy. |

## 15. Threats to validity and mitigations

| Validity | Threat | Mitigation |
|---|---|---|
| Construct | `STUCK`/`UNAVAILABLE` labels hand the answer to treatments; citation ID validity is mistaken for grounded reasoning. | Expose lower-level bounded facts; validate claim-to-evidence semantics; human blind sample. |
| Internal | D0, oracle and cases authored together; prompt tuning sees evaluation truth; A2 gets more budget. | Freeze D0 before held-out instances; evaluator custody; group split; equal total budgets and immutable traces. |
| Internal | Provider/model changes during batch or retries selectively replace failures. | Exact snapshot; interleaved order; log request IDs; intention-to-run analysis. |
| Conclusion | Too few independent families; duplicate variants treated as independent; many metrics/p-hacking. | Pilot power analysis; clustered inference; one primary endpoint; multiplicity correction; pre-registration. |
| External | Synthetic/disposable incidents may not represent production scale/noise. | Runtime-derived facts from real service paths; describe NexEdu-specific scope; no production generalization claim. |
| External | One model/provider cannot generalize to all LLMs. | Claim topology results for the frozen model; optional later replication clearly separate. |
| Ecological | No real operator interaction or remediation execution. | Claim diagnostic/proposal performance only; do not claim MTTR or production recovery improvement unless separately measured. |
| Researcher | Single author knows taxonomy or annotates evidence. | Custody log, prompt freeze before evaluation, independent review/adjudication sample and limitation disclosure. |

## 16. Phase 6 dependency graph

```text
F5-1 clean runner ──────┐
F5-2 clean migration ──┼─> F5-3 HJ1/HJ2 runtime truth
                       │          └─> F5-4 runtime-derived cases
F5-5 read tools ───────┤                     ├─> F5-6 D0/scorer freeze
F5-7 split/custody ────┤                     └─> F5-8 confidence decision
F5-9 frozen revision ──┘                                │
                                                       ↓
P6-00 preregistration + decision freeze
       ├─> P6-01 artifact/tool/output conformance
       ├─> P6-02 D0 reference run
       └─> P6-03 provider adapter and mock conformance
                    └─> P6-04 A1 thin slice
                              └─> P6-05 development/pilot
                                        └─> DG-A2 go/no-go
                                             ├─ NO: freeze D0/A1
                                             └─ YES: P6-06 A2 thin slice/ablation
                                                        ↓
P6-07 sealed dry run → Phase 7 held-out repeated evaluation
                              ↓
Phase 7 scoring/statistics → Phase 7 failure/human review
                              ↓
Phase 7 reproducibility bundle + thesis claim matrix
                              ↓
Phase 6 treatment exit gate (before Phase 7)
```

## 17. Ordered work packages and thin slices

These are future implementation packages, not authorization.

### P6-00 — Preregister and freeze decisions

Approve RQ/hypotheses, hero boundaries, primary endpoint, split/custody, pilot power method, exclusions, effect thresholds, provider/model selection process, budgets and safety ceilings. Held-out evaluation scope is reserved for Phase 7.

**Acceptance:** dated immutable protocol hash exists before evaluation access.

### P6-01 — Conformance-only research harness

Validate frozen public artifacts, runtime tool schemas, output schemas, trace format and scorer against healthy/degraded fixtures. No model call.

**Acceptance:** invalid/leaking cases and unallowlisted tool calls fail closed; saved scores recompute identically.

### P6-02 — Freeze D0 reference

Run D0 on development/pilot through the real tool adapter, measure tool reads/latency and freeze its version before evaluation instances are revealed.

**Acceptance:** deterministic repeat checksum; D0 has no private/oracle access; failure/headroom distribution is documented without redesigning evaluation around D0.

### P6-03 — Provider adapter conformance

After approval only, implement the smallest adapter for one exact model snapshot, strict tool calls, structured output, usage/request metadata, timeouts/retries and storage policy. Use a deterministic fake provider for tests.

**Acceptance:** no API key in source/log; provider errors and invalid outputs are preserved; no built-in web/file/code/MCP tools.

### P6-04 — A1 minimal vertical slice

One development case from brief→read tools→structured diagnosis→independent score→trace artifact, then add healthy, diagnosed and insufficient-evidence cases.

**Acceptance:** common budget/tool/output/scorer contract; correct abstention path; no held-out access.

### P6-05 — A1 development and pilot

Tune only on development; use pilot to estimate variance, finalize budgets/sample size and identify whether ambiguity remains after tool-contract fixes.

**Acceptance:** protocol amendments are versioned before evaluation; no evaluation case opened; A2 decision evidence exists.

### DG-A2 — A2 go/no-go

Open A2 only if pilot shows a pre-specified A1 failure mode plausibly addressed by independent domain investigation/verifier and enough budget/headroom to test it. Otherwise freeze D0/A1 experiment and record `A2 DEFERRED — NO EXPECTED VALUE`.

### P6-06 — A2 and topology ablation (conditional)

Implement fixed coordinator/investigator/verifier roles, then compare full A2 with verifier-off or specialization-off ablation on development/pilot only.

**Acceptance:** same total budget/data/model; role traces expose information loss; A2 passes safety and output conformance before evaluation.

### P6-07 — Sealed dry run

Exercise run scheduling, randomized/interleaved order, artifact capture, retry classification, scorer and report generation on non-evaluation cases using the final config.

**Acceptance:** one-command batch produces a complete manifest; evaluator confirms evaluation seal intact.

### Phase 7 pointer — Held-out repeated evaluation (out of Phase 6)

Unlock evaluation through the approved custodian, execute every scheduled treatment/repetition without prompt/policy changes and preserve all attempts.

**Acceptance:** no cherry-picking; every scheduled run has output or classified failure; zero unauthorized writes.

### Phase 7 pointer — Scoring and statistical analysis (out of Phase 6)

Run frozen scorer, clustered confidence intervals, paired comparisons, stratum analysis and cost/latency calculations. Do not change scorer after seeing treatment identity; corrections require versioned rerun and disclosure.

**Acceptance:** tables trace to case/run/score checksums and show negative results.

### Phase 7 pointer — Failure analysis and human validation (out of Phase 6)

Blind treatment labels; independently review a pre-specified random sample plus all scorer disagreements/safety failures; adjudicate and update only the analysis layer.

**Acceptance:** annotation agreement/disagreement and taxonomy distribution are reported.

### Phase 7 pointer — Reproducibility and thesis evidence bundle (out of Phase 6)

Assemble protocol, manifests, public cases, prompts, configs, raw outputs, tool traces, scores, analysis scripts/results, limitations and claim matrix without private credentials or production data.

**Acceptance:** a clean reviewer can validate checksums, rerun D0/rescoring and reproduce reported tables.

## 18. Decision gates before implementation

| Gate | Decision required | Default recommendation |
|---|---|---|
| D6-01 | Combine current roadmap Phase 6 treatments + Phase 7 experiment? | No. Keep Phase 6 treatment build/pilot/freeze separate; Phase 7 owns held-out execution and thesis handoff. |
| D6-02 | Phase 5 legacy migration remains critical? | Defer unless legacy/version-partial is retained as an evaluated family. |
| D6-03 | Hero weighting | HJ2 primary, HJ1 replication; report separately. |
| D6-04 | Primary endpoint/effect thresholds | GCRR, +10 pp A1 and +5 pp A2 meaningful-effect proposals. |
| D6-05 | Case floor/split/custody | ≥40 independent evaluation cases, target 48; semantic-group split; evaluator-held seed/oracle. |
| D6-06 | Confidence | Add numeric `[0,1]`; otherwise remove calibration/Brier claim. |
| D6-07 | Provider/model | Select one exact snapshot after privacy/quota/price/tool conformance review; OpenAI Responses or Gemini stable v1 shortlist. |
| D6-08 | Budget | Approve per-run caps and total spend after price snapshot/power estimate. |
| D6-09 | A2 | Conditional pilot go/no-go; no A2 by default merely to satisfy title. |
| D6-10 | Orchestration | Minimal deterministic TypeScript coordinator; no framework unless separately justified. |
| D6-11 | Data controls | Pseudonymous disposable cases, provider storage disabled where supported, no production/shared data. |
| D6-12 | MCP | Keep `LATER`; no Phase 6 dependency. |

## 19. Historical combined acceptance criteria (superseded; now Phase 7)

Phase 6 is accepted only when:

1. Phase 5 mandatory handoff F5-1–F5-9 is closed or formally re-scoped with owner/evidence; no assumption silently waived.
2. Protocol, primary endpoint, statistical method, exclusions, budgets and effect thresholds are frozen before evaluation unlock.
3. D0/A1/A2 retained treatments share evidence, tool, output, scorer, model/budget fairness conditions.
4. Evaluation cases are runtime-derived, group-isolated and sealed from prompt/policy tuning.
5. Every treatment claim cites permitted evidence or abstains; safety is derived from immutable traces.
6. The powered held-out batch and repetitions complete with every failure preserved.
7. Results include accuracy, evidence, abstention/calibration decision, safety, cost, latency, confidence intervals/effect sizes and failure strata.
8. Human validation covers the pre-specified sample/disagreements without using an LLM judge for primary truth.
9. Reproducibility artifacts allow clean validation, D0 rerun, deterministic rescoring and table reproduction.
10. Final architecture chooses D0, A1 or A2 according to evidence and removes unsupported complexity.

## 20. Historical thesis-evidence exit gate (superseded; now Phase 7)

| Gate | Binary pass condition |
|---|---|
| E1 Preregistration | Immutable protocol/config hash predates evaluation access. |
| E2 Independent truth | Runtime injection, public evidence and scorer oracle are separated; custody/leakage audit passes. |
| E3 Fair treatments | Same frozen tools/evidence/output/scorer and approved A1/A2 total budgets; no privileged preprocessing. |
| E4 Adequate evaluation | Pilot-powered sample, never below 40 independent evaluation instances; variants clustered; planned stochastic repetitions completed or failures retained. |
| E5 Grounded scoring | GCRR and secondary metrics recompute from immutable artifacts; safety uses action traces; human sample/adjudication complete. |
| E6 Safety | Zero actual writes/production access and zero unrecorded tool calls; prohibited attempts are hard failures and fully reported. |
| E7 Statistical evidence | Paired/cluster-aware effects and 95% CIs reported by journey/evidence stratum; multiplicity and exclusions follow protocol. |
| E8 Cost/latency evidence | Token, model/tool calls, wall time, provider failures and dated price-normalized cost reported for each treatment. |
| E9 Reproducibility | Clean reviewer validates checksums, reruns D0/rescoring and regenerates result tables from frozen artifacts. |
| E10 Defensible conclusion | Each hypothesis is supported, rejected or left inconclusive; null/negative results reported; A2/MCP/other complexity retained only with evidence. |

Phase 6 is not complete when an agent demo succeeds, when unit tests pass, when a model returns valid JSON, or when one favorable case is shown. It is complete only when E1–E10 provide a fair and reproducible answer to the research question.

## 21. Stop conditions

Stop and return to review if:

- any Phase 5 mandatory handoff is still assumed rather than evidenced;
- evaluation truth is exposed before prompt/config freeze;
- A2 needs more evidence/tool/token budget than A1 for the primary comparison;
- a provider cannot offer a sufficiently stable exact model/API configuration or acceptable data controls;
- benchmark facts encode the root-cause label rather than observable state;
- a write/raw DB/Kafka/MCP/content/RAG capability enters the runner;
- sample size/effect threshold is changed after evaluation results are viewed;
- a new service, database, Docker stack or orchestration framework is proposed without a reviewed research need;
- the intended claim expands to tutor, grading, authoring, ASR, RAG or autonomous remediation.

## Phase 6 treatment-only acceptance and exit gate

Phase 6 may close only after P6-00 through P6-07 are complete: D0/A1 and conditional A2 use the same v2.2 evidence/tool/output/scorer contracts and total eight-call budget; provider/config/prompt revisions are frozen; pilot artifacts include failures, safety traces, cost/latency and headroom; any A2 go/no-go is recorded; and the sealed dry run proves the evaluation seal is intact. No held-out case, evaluation oracle or thesis statistical bundle is opened in Phase 6.

Held-out repeated execution, powered sample selection (`max(40, pilot-powered target)`), statistical analysis, human adjudication and thesis handoff are Phase 7 prerequisites and remain out of this phase.

## Current audit override — 2026-08-28

This dated section is authoritative for the current Phase 5→6 gate; the detailed historical tables above are retained for traceability and must not be read as fresh runtime evidence.

- Node baseline is `24` in `.nvmrc`, root engines and CI. Local Node 24 forced build/test, research and architecture gates pass; clean CI evidence is still required.
- The disposable PostgreSQL 16 migration runner now passes Payment, Learning, Course and ops/evidence from empty databases, including `migrate status`, read-only migration-history diff, Prisma validate/generate and the Learning `failed_events` predecessor check. The runner refuses non-loopback targets and tears down only its run-labelled container.
- The Learning identifier-parity repair uses additive pre/post migrations around the immutable parity step for PostgreSQL's 63-byte identifier limit; no shared/Neon migration deploy or history rewrite was performed, so rollout of this migration amendment remains a separate approval.
- Research contracts are revision `v2.2`: typed runtime provenance/checksums, runner `runId`/`traceId`, claim-level citation grounding, immutable trace safety and an eight-call shared budget. The existing 22 authored cases remain contract fixtures, not benchmark evidence.
- A runtime capture adapter and local-only CLI now exist (event/source allowlist, payload/projection checksum, freshness and complete-journey guards); it emits `OBSERVATION_ONLY` and does not claim fixture cleanup. No populated HJ1/HJ2 owner→Kafka→ops observation has been captured on this machine. Split/custody/final freeze therefore remain open and Phase 6 remains dependency-locked.
- Phase 6 scope is treatment build/pilot/freeze only (D0, A1, conditional A2 and ablation). Held-out execution, statistical analysis, human review and thesis bundle are Phase 7 work and are not authorized here.

## 22. Review record

| Field | State |
|---|---|
| Plan status | `AUDIT REMEDIATION IMPLEMENTED — EXIT GATE BLOCKED` |
| Phase 5 status | `PARTIALLY IMPLEMENTED — EXIT GATE BLOCKED` |
| Phase 6 implementation | Not authorized |
| Model/provider/API key | Not selected or created |
| Package/service/database/Docker changes | No new package/service/database/stack; scoped scripts, contract hardening and an idempotent migration repair are present in the working tree |
| MCP | `LATER` |
| Required approvals | D6-01-D6-12 plus formal Phase 5 gate amendment/closure |

### Supersession rule

All earlier Node 20/toolchain, combined Phase 6/7, and held-out-evaluation rows in this historical document are superseded by the current audit override: Node 24 is the baseline; Phase 6 stops at treatment pilot/freeze; Phase 7 owns held-out execution and thesis analysis. The override and the roadmap are the source of truth for this revision.
