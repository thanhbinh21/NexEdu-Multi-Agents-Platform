# ADR-014: Retrieval purpose, deterministic grading and fixed-v2 policy

## Status

Accepted — 2026-09-07

## Context

Retrieval already had `SpacedReviewItem`, `SpacedReviewAttempt`, server-side text matching and a scheduler, but item purpose was inferred from `outcomeItem`/cohort fields. Attempt records did not snapshot all policy versions, idempotency was optional, and the scheduler behavior was not explicit enough for a reproducible learning baseline.

## Decision

1. Keep retrieval inside Learning Service with Prisma/PostgreSQL and the existing `ApiResponse`, AuthGuard, Zod, Next.js and Vitest patterns.
2. Add explicit item purpose: `PERSONAL`, `TRAINING`, `DELAYED_RECALL`, `OUTCOME`.
3. Keep retrieval grading deterministic and server-side with `deterministic-v1`; do not use semantic similarity, LLM or Agent grading.
4. Use `fixed-v2` scheduling with 1/3/7/14-day intervals and preserve legacy `fixed-v1` behavior for historical rows.
5. Require a validated idempotency key for new review submissions and store policy/item snapshots on immutable attempts.
6. Treat `SpacedReviewAttempt` as the retrieval evidence producer. Phase 13 interprets it into knowledge state; Phase 12 does not create mastery claims directly.
7. Do not add FSRS or `ts-fsrs` until a measured baseline, review history and held-out evaluation justify scheduler optimization.

## Alternatives considered

### Add FSRS immediately

- Pros: established TypeScript implementation and richer adaptive scheduling.
- Cons: adds a dependency and policy complexity before NexEdu has enough review history or a retention baseline.
- Deferred to post-foundation optimization.

### Use LLM/semantic grading for free-text retrieval

- Pros: accepts paraphrases.
- Cons: weak auditability and uncertain correctness without a validated rubric; can turn formative retrieval into an unbounded AI authority.
- Rejected for Phase 12; deterministic grading remains the baseline.

### Create a dedicated retrieval service or queue

- Pros: independent scaling boundary.
- Cons: duplicates ownership and infrastructure for a small capability already owned by Learning Service.
- Rejected until measured workload requires it.

## Consequences

- Retrieval feedback and schedule decisions are reproducible and auditable.
- Exact normalized matching cannot accept every valid paraphrase; semantic grading remains an explicit future experiment.
- `fixed-v2` is a technical baseline, not a claim that 1/3/7/14 days is optimal for every learner.
- Phase 13 must consume purpose-aware attempts and preserve the distinction between training feedback and verified knowledge.
