# Phase 13 runtime evidence — published backend reliability pack

**Captured:** 2026-09-07 (dev environment)  
**Environment:** Web dev server → Kong 3.5 → Auth/Course/Learning services → Neon databases  
**Scope:** published-pack selection, active-goal pinning and empty-state knowledge projection  
**Revision:** working tree based on `75599a2c8a8d7daea4440f5ed4af1bf101d094e1`

## Flow exercised

1. An `ADMIN` account logged in through `POST /auth/login` at Kong.
2. The admin curator flow called `POST /course/api/goal-packs` and created version 2 of `GOAL_BACKEND_RETRY_REASONING`. The three units reference the published `NodeJS Microservices` course version and carry structured requirements for retry classification, idempotency boundaries and error verification.
3. The admin published the draft through `POST /course/api/goal-pack-versions/1ad4ae68-1b01-4abd-ab73-edf93b5d0af3/publish`.
4. The learner public route returned the pack as `PUBLISHED`, with three units and three structured requirements.
5. The learner signed in through Web, opened the goal onboarding form, selected the published pack and saved the goal. Web completed the normal server action boundary; no direct database operation was used.
6. Learning pinned the published snapshot and created an active goal plan with `packVersionId`, requirement version `pack:<versionId>:v2`, requirement hash and policy `claim-evidence-v1`.
7. Web rendered the canonical knowledge-state panel with all three claim projections.

## Observed result

The Kong request to `GET /learning/api/knowledge-state/current` returned `200` and `status: READY`. All three claims were deterministic empty-state projections:

| Claim | State | Achievement | Evidence | Confidence |
|---|---|---|---|---|
| `retry-classification` | `UNKNOWN` | `UNOBSERVED` | `MISSING` | `LOW` |
| `idempotency-boundary` | `UNKNOWN` | `UNOBSERVED` | `MISSING` | `LOW` |
| `error-verification-plan` | `UNKNOWN` | `UNOBSERVED` | `MISSING` | `LOW` |

Each projection reported the three missing criteria and `DELAYED_VERIFICATION_REQUIRED`. The Web browser run had no console or page errors and displayed the claim keys and explanations.

## Boundary and limitation

This evidence proves the published-pack → active-goal → canonical empty-state journey through Web and Kong. It does not claim that objective, practical or delayed-recall evidence has been produced for this new pack, and it does not close learning-effectiveness, mastery-validity or product-value findings. Producer evidence must be added through the owning Phase 10–12 journeys before F4/F5 can be closed.
