# Backend study handoff — prepared, recruitment closed

**Status:** `PREPARED_NOT_AUTHORIZED_TO_START`

**Scope:** `GOAL_BACKEND_RETRY_REASONING`

**Candidate source:** the immutable base commit and source patch hash listed in `docs/evidence/workstreams/w2/backend-study-baseline-manifest.json`

**Participant status:** no recruitment, consent, learner sessions or human outcomes have been collected

This handoff package makes the study executable later. It does not open recruitment and does not treat the development account, scripted journey or formative rehearsal as participant data.

## Study boundary

The study compares the fixed curated path and the adaptive gap-pruned path using identical backend content, practical tasks, rubrics and held-out outcome tasks. Practice Coach is disabled in both arms. The analysis unit remains:

`pseudonymous subjectId × goalPlanId × pinned requirement version`

The development learner `phase7-pilot-student-free`, all seeded users, automated attempts, Creator rehearsal reviews and manually advanced retrieval rows are classified `FIXTURE` and excluded from every participant denominator.

## Materials to hand to a coordinator

| Material | Required content | State |
|---|---|---|
| Participant information and consent | Purpose, procedures, time commitment, risks, voluntary withdrawal, data handling and contact | Template required before recruitment |
| Eligibility screen | Software engineering student/early-career backend developer, backend basics, availability, no prior exposure to held-out tasks | Draft in protocol; coordinator approval required |
| Assignment script | Server-owned assignment to `CONTROL` or `TREATMENT`; client cannot choose or switch arm | Implemented contract; assignment audit export required |
| Learner task script | Goal selection, unit exposure, knowledge check, practical task, revision, delayed retrieval and held-out outcome | Prepared from W3 protocol; facilitator rehearsal required |
| Reviewer packet | Blind practical rubric, scoring anchors, conflict handling and reviewer-effort capture | Depends on independent editorial sign-off |
| Data dictionary | Event/table, producer/version, timestamp, purpose, denominator and missingness state for each metric | Prepared below; verify export queries before study |
| Incident and support runbook | Access issue, entitlement issue, content defect, provider-off state, withdrawal and contamination handling | Draft required before participant contact |

## Data collection contract

| Measure | Source | Validity rule |
|---|---|---|
| Held-out transfer score | `spaced_review_attempts` with `purpose=OUTCOME`, `outcomeItem=true` | First valid attempt in the pre-registered window; training/retrieval evidence cannot substitute |
| Goal completion | Goal journey event and server journey projection | Record `GOAL_ACHIEVED` plus claim/revision; do not infer completion from course progress |
| Active effort | Journey/visibility events where instrumentation is available | Missing heartbeat is `NOT_INSTRUMENTED`; do not convert elapsed tab time into active effort |
| Delayed retention | `spaced_review_items` and attempts with `purpose=DELAYED_RECALL` | Due snapshot and eligibility window are required; incorrect/late response is retained as observed data |
| False-ready rate | Training knowledge state joined to held-out outcome | Count only pinned, valid evidence; no outcome answer may have appeared in training |
| Reviewer workload | Review records plus captured review duration/round count | Report missing timing separately; do not fabricate duration from request timestamps |
| Missingness/attrition | Protocol stage and cutoff | Classify `WINDOW_NOT_OPEN`, `WINDOW_INCOMPLETE`, `MISSING_AFTER_WINDOW`, `INVALID_PROVENANCE`, `CONTAMINATED` or `NOT_INSTRUMENTED` |

## Collection procedure

1. Assign a pseudonymous participant ID and record consent before any goal activation.
2. Create the goal plan with server-owned arm assignment and the frozen pack/requirement hash.
3. Capture baseline eligibility and prior-experience fields before exposing study content.
4. Run the learner script using identical content and support boundaries across arms. Keep held-out tasks unavailable during training.
5. Record practical submissions and blind reviewer scores. A revision request remains part of the participant history; it is not replaced by the later attempt.
6. Open the delayed-recall window from the server due snapshot. Do not manually advance participant due times.
7. Deliver the held-out outcome task without Practice Coach or other answer-generating support.
8. Export raw evidence with participant pseudonym, goal plan, requirement hash, producer IDs, purpose, timestamps and missingness state. Store an immutable export hash and an access log.
9. Freeze the analysis dataset before calculating arm comparisons. Keep excluded fixtures and contaminated observations in a separate audit table.

## Readiness and stopping rules

Recruitment remains closed until all of these are approved:

- Candidate source/content/policy/toolchain manifest is immutable.
- Independent editorial review has a signed `PASS` for the backend pack and rubric.
- Coordinator, reviewer and data-custodian roles are assigned.
- Consent, support, withdrawal and incident procedures are approved.
- Export queries produce the data dictionary fields and preserve purpose/producer lineage.
- Practice Coach is disabled and the manual baseline is smoke-checked in the study environment.

The current W3 sample-size target of 44 valid completers per arm plus 15% attrition is a preregistration proposal, not a recruitment instruction. The study owner must approve any formative pilot separately and report it as `FORMATIVE`, never as `MAIN_STUDY`.

## Handoff sign-off

```yaml
handoffId: W3-BACKEND-HANDOFF-000
candidateManifest: docs/evidence/workstreams/w2/backend-study-baseline-manifest.json
editorialReviewId: ER-BACKEND-REVIEW-000
coordinator: ""
reviewer: ""
dataCustodian: ""
consentApprovedAt: ""
exportQueryVerifiedAt: ""
recruitmentDecision: "CLOSED"
humanStudyDecision: "NOT_READY"
practiceCoachEnabled: false
```
