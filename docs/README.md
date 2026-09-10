# NexEdu documentation

Đây là entry point của documentation hiện hành. Source code, schema, runtime evidence và ADR vẫn là bằng chứng kỹ thuật; các tài liệu dưới đây quy định cách đọc và thứ tự roadmap.

## Canonical documents

| Document | Authority |
|---|---|
| [Product strategy](product/STRATEGY.md) | Product problem, audience, tracks, non-goals và nguyên tắc AI/Agent |
| [Learning model](product/LEARNING-MODEL.md) | Goal, knowledge, evidence, gap, mastery và next action semantics |
| [System architecture](architecture/SYSTEM.md) | Service ownership, boundaries và compatibility rules |
| [Roadmap](roadmap/ROADMAP.md) | Phase 20–24 order, dependency, scope và exit gates; Phase 8–19 là historical reference |
| [Capability status](status/CAPABILITIES.md) | Current implementation/runtime/product/research status |
| [Finding registry](status/FINDINGS.md) | F1–F9 ownership và close evidence |
| [Research charter](research/CHARTER.md) | Thesis problem, contribution và claim boundaries |
| [Research protocol](research/PROTOCOL.md) | Evaluation protocol draft và Phase 18 gate |
| [ADRs](decisions/README.md) | Architectural/product decisions và historical rationale |
| [Phase records](phases/README.md) | Historical Phase 1–7 evidence and current phase closeout pointers |
| [Phase 8 closeout](phases/phase-08/README.md) | Evidence that the canonical baseline slice is closed |

## Documentation inventory and disposition

| Area | Disposition | Current authority / owner |
|---|---|---|
| `docs/product/` | Canonical | Product strategy and learning semantics |
| `docs/architecture/` | Canonical | Current topology, ownership and compatibility rules |
| `docs/roadmap/` | Canonical | Phase order, dependency and exit gates |
| `docs/status/` | Canonical | Capability provenance and F1–F9 status |
| `docs/research/` | Canonical direction; protocol inactive until Phase 18 | Thesis charter and future study design |
| `docs/decisions/` | Accepted decisions plus historical rationale | ADR applicability and supersession |
| `docs/phases/phase-08/` | Current phase plan and closeout | Phase 8 documentation gate |
| `docs/discovery/` | Historical audit and source snapshots | Provenance; no new implementation authority |
| `docs/phases/phase-01`–`phase-19/` | Historical implementation/evaluation records | Residuals are re-owned by Phase 20–24 roadmap |
| `ideas/` and `plan/` | Historical thesis/planning material | Current thesis/roadmap pointers only |
| `docs/evidence/` and `docs/runbooks/` | Evidence and operations containers | Add artifacts only when a phase owns the outcome |
| Root and service READMEs | Onboarding/runtime references | Must point to the canonical docs and source behavior |

## Authority rules

Authority is determined by the question being answered:

1. Implemented behavior comes from source, schema, route/config and tests.
2. Runtime acceptance comes only from dated evidence with revision, environment and scope.
3. Product direction comes from [`product/STRATEGY.md`](product/STRATEGY.md) and accepted ADRs.
4. Target learning semantics come from [`product/LEARNING-MODEL.md`](product/LEARNING-MODEL.md); target semantics are not runtime acceptance.
5. Phase order, dependency and exit gates come only from [`roadmap/ROADMAP.md`](roadmap/ROADMAP.md).
6. Current status and residuals come from [`status/CAPABILITIES.md`](status/CAPABILITIES.md) and [`status/FINDINGS.md`](status/FINDINGS.md).
7. Research direction comes from [`research/CHARTER.md`](research/CHARTER.md); [`research/PROTOCOL.md`](research/PROTOCOL.md) becomes active only after the Phase 18 feasibility/freeze gate.
8. A phase is not closed because code exists. Closeout reports implementation, runtime acceptance, product validation and research evidence separately.
9. Historical files remain for provenance and must not be used as current status without a dated re-audit.

## Phase lifecycle

Each phase follows `Research → Detailed plan → Implement → Verify → Close`. A phase opens only after its predecessor dependency is evidenced and its own detailed plan is approved.
