# NexEdu system architecture

**Status:** `CANONICAL CURRENT-STATE REFERENCE`

## Runtime topology

The repository currently contains `apps/web-client`, six product services (`auth`, `course`, `payment`, `media`, `notification`, `learning`) and the separate `ops-evidence-service` research/operations boundary. Browser traffic goes through Kong. Internal HTTP requires `x-internal-secret`; service databases remain private to their owner.

## Ownership

| Boundary | Owns |
|---|---|
| Auth | Identity, roles, session and support identity context. |
| Course | Catalog, course/lesson versions, current skill frameworks/path definitions; Phase 9 target for published concept/unit mappings and freshness metadata. |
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

Phase 9 introduces learning-unit references while retaining course references for access checks. Phases 10–13 align assessment, practical review, retrieval and knowledge projections around one evidence contract. Phases 14–15 consume those projections; Phase 16 verifies the cross-service UI journey. Agent proposals may consume approved read contracts later, but cannot become an owner of business truth.

## Current versus target boundary

The current source implements course/lesson versions, skill frameworks, course-based path versions and Learning-owned goal/evidence projections. Concept definitions, independent learning-unit references, append-only evidence correction and a unified mastery policy are target contracts owned by the phases in the roadmap. A target statement in this document is not runtime acceptance.
