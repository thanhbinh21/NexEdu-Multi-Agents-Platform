# NexEdu thesis research charter

**Status:** `CANONICAL DIRECTION — EVALUATION NOT STARTED`
**Effective date:** 2026-09-06

## Problem

Learners who already know how to code can complete a task or follow a course without understanding the underlying mental model, trade-offs or failure modes. Course completion and aggregate quiz scores do not reliably reveal which knowledge is missing or whether the learner can transfer understanding to a new debugging situation.

## Research question

For code-literate learners, does a goal- and evidence-oriented learning path improve held-out explanation, transfer and debugging performance compared with a fixed curated path serving the same goal and content domain?

Secondary questions cover time to sufficient understanding, unnecessary study, delayed retention, false-ready decisions and reviewer workload.

## Contribution

1. A design model connecting goal, knowledge claim, evidence, gap, learning unit and verification.
2. A versioned prototype that makes those decisions traceable and explainable.
3. A content/rubric/evaluation artifact for one narrow backend reasoning domain.
4. Evidence about feasibility and effectiveness only to the extent supported by the actual study design and sample.

The contribution is the integrated design and its evaluation. It does not claim novelty for microservices, prerequisite DAGs, retrieval practice, Evidence-Centered Design or deterministic recommendations in isolation.

## Scope and exclusions

- Initial participants: final-year students or junior developers with basic coding experience.
- Initial domain: backend retry, idempotency, error reasoning and verification.
- AI/Multi-Agent is optional and outside the thesis core.
- Deterministic server grading for objective knowledge checks is allowed as a technical evidence producer. Automated grading of practical explanation/debugging work, hiring decisions, job guarantees, autonomous remediation and Agent authority over mastery remain out of scope.
- If recruitment or study time is insufficient, the thesis may close at engineering/feasibility with explicit limitations.

## Validity boundaries

Control and treatment must use the same content pool, rubric, support level and held-out assessment standard; only the path-selection intervention should differ. Once a study is frozen, personalization and Agent changes cannot alter that treatment. Seed fixtures prove instrumentation, never learning effectiveness. Missing outcomes remain missing; small samples do not become positive evidence by convention. A single score, `verifiedAt` timestamp or course completion cannot stand in for the full mastery construct.

## Relationship to AI/Agent

AI/Agent can become a later experimental extension after the learning loop and measurements are stable. Any Agent study must define its own baseline, expected outcome, context boundary and safety gates. It is not required to validate this charter.
