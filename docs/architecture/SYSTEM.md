# NexEdu system architecture

**Status:** `CANONICAL CURRENT-STATE REFERENCE`

## Runtime topology

The repository currently contains `apps/web-client`, six product services (`auth`, `course`, `payment`, `media`, `notification`, `learning`) and the separate `ops-evidence-service` research/operations boundary. Browser traffic goes through Kong. Internal HTTP requires `x-internal-secret`; service databases remain private to their owner.

## Ownership

| Boundary | Owns |
|---|---|
| Auth | Identity, roles, session and support identity context. |
| Course | Catalog, course/lesson versions, goal-pack definitions, published unit mappings, content lifecycle and Creator-owned discovery content. |
| Learning | Enrollment-facing learner state, assessments, goal plans, learner evidence, practical review, gap/mastery projections, retrieval and next actions. |
| Payment | Orders, payment facts, earnings and payout safe-off boundary. |
| Media | Upload intent and protected media delivery. |
| Notification | In-app notification delivery and event dedupe. |
| Ops Evidence | Read-only evidence/anomaly/replay-preview research boundary; optional to learner journeys. |

## Compatibility rules

- Preserve `ApiResponse<T>` with `success`, `code`, `message`, `data`, `trace_id`.
- Preserve Kong identity injection and internal-secret checks.
- Preserve course-version pinning, enrollment entitlement, completion/certificate ownership and transactional outbox semantics.
- Additive/expand-contract migrations only; never rewrite migration history.
- New learning definitions must be versioned and publishable; old course/completion contracts remain readable.
- No new service, database, topic, graph database or Agent platform is justified by the roadmap alone.

## Foundation direction

Phase 9 introduced learning-unit references while retaining course references for access checks. Phases 10–13 align assessment, practical review, retrieval and knowledge projections around one evidence contract. Phases 14–15 consume those projections; Phase 16–19 provide runtime and engineering evidence. Phase 20 now hardens effective evidence, pinned-version lifecycle and canonical journey context before Phase 21–24 product improvement. AI proposals may consume approved read contracts later, but cannot become an owner of business truth.

## Current versus target boundary

The current source implements course/lesson versions, goal packs, skill frameworks, goal/path versions and Learning-owned goal/evidence projections. Phase 20 implementation now adds explicit effective-decision lineage and compatibility for pinned content. Full journey, content readiness and browser acceptance remain open in current status registers. A target statement in this document is not runtime acceptance.
