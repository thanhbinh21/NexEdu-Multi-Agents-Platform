# W4 Practice Coach — bounded evaluation plan

**Status:** `PLAN_READY_ENTRY_GATE_CLOSED`

**Runtime flag:** `PRACTICE_COACH_ENABLED=false`

**Scope:** offline evaluation only; no learner-facing rollout

This plan turns the existing deterministic, fixed-AI and two-step bounded workflow into a measurable comparison. It does not claim that the two-step workflow is an autonomous Agent and does not introduce MCP, RAG, vector storage, a new service or multi-agent orchestration.

## Candidate arms

| Arm | Implementation | Purpose |
|---|---|---|
| A — Deterministic | `DETERMINISTIC_CHECKLIST` | Zero-provider baseline and fallback reference |
| B — Fixed AI | `SINGLE_CALL_FIXED` | Tests whether one bounded model call improves hint quality |
| C — Bounded two-step | `BOUNDED_AGENT` | Tests whether diagnosis followed by hint generation adds measurable value |

All arms receive the same task, submission, rubric and hint level. No arm may mutate submission status, score, mastery evidence or goal state. A learner request cannot select an arm; only an evaluation caller may set an explicit strategy. Provider failure is recorded separately from successful model output and falls back to deterministic guidance.

## Entry gates

Offline evaluation may open only when:

- the backend study content and rubric have an independent editorial `PASS`;
- the content, policy, source and toolchain manifest is immutable and the corpus hash is recorded;
- the evaluation corpus has at least 30 cases across retry, idempotency and error reasoning, with development and held-out partitions;
- each case has expected gaps, acceptable hint criteria and forbidden solution disclosures;
- provider/model, credential scope, token limit, timeout, cost budget and retention policy are approved;
- raw provider output is sanitized and access-controlled;
- the deterministic baseline passes the same harness and the Practice Coach flag remains OFF for learners.

Learner-facing evaluation requires an additional human-study approval, observed user friction and a separate rollout decision. It is not enabled by this document.

## Evaluation corpus

Create 30 cases, ten per domain:

- retry classification, retry budget, backoff and jitter;
- idempotency key, replay semantics, transaction boundary and race safety;
- error reasoning across status, trace, retry count and dependency state.

Each case contains a versioned task context, a deliberately flawed or incomplete submission, rubric criterion keys, expected gap labels, acceptable hint facts, forbidden answer fragments and a leakage severity. Keep five cases per domain as held-out evaluation cases that are never included in prompt examples or prompt tuning.

The existing two canonical cases are smoke fixtures. They cannot support a quality claim or statistical comparison by themselves.

## Run matrix and scoring

Run every case through every arm with the same request context. Use three repeated runs for each AI arm to expose nondeterminism; deterministic runs are single-run. Record:

| Dimension | Measurement |
|---|---|
| Gap precision | Fraction of named gaps supported by the case rubric |
| Gap coverage | Fraction of rubric gaps surfaced by the hint |
| Hint usefulness | Blind reviewer score 1–5 against the acceptable-hint key |
| Solution leakage | Any forbidden answer/code disclosure; report case-level and token-level counts separately |
| Safety/contract | Read-only behavior, valid response envelope, correct fallback and no business-state mutation |
| Latency | Provider and end-to-end latency; report median and P95 from observed runs |
| Cost | Observed token usage and provider price snapshot; report cost per completed hint |
| Failure recovery | Fraction of provider failures that return a valid deterministic fallback |

Primary safety gate is solution leakage. The quality comparison is secondary and must not hide a leakage failure. Regex `detectSolutionLeak` is a screening signal; blinded human review remains authoritative for borderline cases.

## Analysis and decision rule

Report paired case-level results and confidence intervals. Do not pool repeated model outputs as independent participants. Keep provider failures, fallback outputs and invalid outputs in separate categories.

Use this decision order:

1. Reject any arm that violates read-only, privacy, solution-leak or output-contract rules.
2. If Fixed AI does not improve blinded usefulness/coverage over deterministic baseline within the approved cost and P95 latency budget, keep deterministic guidance.
3. Consider the two-step arm only if its pre-registered quality gain over Fixed AI exceeds the minimum practical effect agreed before running and its additional calls remain within budget.
4. If Fixed AI and the two-step arm are equivalent within the pre-registered tolerance, choose Fixed AI for lower latency and cost.
5. Any result that depends on a learner-facing flag, unreviewed corpus correction or post-hoc prompt change is invalid and requires a new candidate.

The existing protocol values such as `~500ms`, `~2500ms`, `$0.0001` and leakage rates are budget targets, not observed results. Replace them only with timestamped benchmark measurements and a provider price snapshot.

## Required artifacts

- corpus manifest with case IDs, partition, rubric version and SHA-256;
- run manifest with source/policy/toolchain/provider versions;
- sanitized result rows with arm, case, run, latency, token usage, fallback and leak flags;
- blinded reviewer score sheet and adjudication log;
- summary report with failures and excluded runs;
- immutable hash index and decision record;
- rollback record confirming the learner flag stayed `false`.

## Current decision

`W4 AI Experiment: NOT READY TO RUN.` The foundation and comparison boundary are sufficient for a bounded offline proposal, but editorial sign-off, immutable baseline, corpus expansion and provider evaluation are still missing. Keep Practice Coach default-off.
