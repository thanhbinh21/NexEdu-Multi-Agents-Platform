# ADR-013: Goal-oriented learning foundation and staged Agent direction

## Status

Accepted — 2026-09-06

## Context

Phase 7 introduced goal plans, skill definitions, path projections, practical tasks, mastery projections, retrieval and recommendations. Source review shows that these capabilities are not yet one trustworthy learning loop: paths remain course-oriented, evidence semantics are inconsistent, retrieval is not fully aligned with assessment, and the browser suite does not prove the complete learner journey.

The previous research direction made incident investigation and multi-agent systems too prominent relative to the learner problem. NexEdu also needs a long-term path for useful AI/Agent capabilities without adding Agents for demonstration value.

## Decision

1. NexEdu product and thesis direction is the chain `Goal → Knowledge Gap → Key Knowledge → Minimal Learning → Practice/Verification → Mastery → Next Action`.
2. Course remains a content/commercial container; concept and learning unit determine the learning journey while course version and entitlement remain authoritative for access.
3. Phase 8–19 is the canonical staged roadmap. Product foundation and runtime acceptance precede thesis evaluation, personalization and AI/Agent work.
4. AI/Agent is a deliberate long-term direction, not a mandatory phase. Each proposal must show a real problem, target user, reason deterministic logic is insufficient, context, safety boundary, metrics, baseline and entry conditions.
5. Agent cannot own payment, entitlement, grading, mastery, certificate or published content decisions. Sensitive actions remain owner-service commands with authorization, preconditions, approval and audit.
6. Career/interview expansion is conditional on demand and content evidence; it is not on the critical path by default.

## Alternatives considered

### Keep the incident multi-agent thesis as the critical path

- Pros: reuses the existing ops/research substrate.
- Cons: optimizes an operational side problem before the learner loop is validated and adds research complexity.
- Rejected for the current critical path; retained as historical/experimental material.

### Make AI tutoring or adaptive learning the next phase

- Pros: visible AI differentiation.
- Cons: assessment validity, content quality and baseline evidence are not ready; risks hiding deterministic product gaps.
- Rejected until the foundation and a use-case-specific baseline are stable.

### Continue course-first roadmap

- Pros: minimal data/model changes.
- Cons: conflicts with the goal-oriented product problem and encourages unnecessary content completion.
- Rejected as the primary learning model.

## Consequences

- Documentation authority moves to `docs/product`, `docs/architecture`, `docs/research`, `docs/roadmap` and `docs/status`.
- Phase 9–15 may change learning definitions, evidence and path contracts additively while preserving course/completion compatibility.
- Phase 16 is runtime acceptance, not a general “fix everything” phase.
- Thesis claims are gated by real participant data and protocol evidence; fixtures cannot substitute for outcomes.
- Future Agent work starts with the simplest adequate workflow and may stop at deterministic logic.
