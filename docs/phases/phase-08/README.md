# Phase 8 — Canonical baseline and product scope

**Status:** `IMPLEMENTED — DOCUMENTATION BASELINE CLOSED`
**Date:** 2026-09-06
**Dependency:** Product and thesis direction from the post-Phase-7 review.
**Implementation boundary:** Documentation and decision records only. No learning-engine, schema, API, UI or runtime behavior was changed.

**Detailed plan:** [`PLAN.md`](./PLAN.md)  
**Implementation walkthrough:** [`WALKTHROUGH.md`](./WALKTHROUGH.md)

The earlier Phase 8 closeout was reopened during P8-01 because its capability and legacy-finding evidence was incomplete. This record is the corrected closeout after P8-01 through P8-06; the earlier status remains historical provenance and is not rewritten.

### Status correction record

On 2026-09-06 the phase was temporarily recorded as `IMPLEMENTED — EXIT GATE REOPENED` while P8-01 through P8-05 repaired the missing provenance, legacy disposition and authority pointers. After P8-06 verification passed, the phase returned to `IMPLEMENTED — DOCUMENTATION BASELINE CLOSED`.

## Problem

Before this slice, discovery documents, Phase 7 plans, thesis files and root planning files used different product chains, phase numbering and authority rules. That made it possible to plan new work from a historical snapshot or treat technical implementation as product or research validation.

## Outcome

The repository now has one current documentation entry point and one Phase 8–19 execution roadmap:

- Product direction and non-goals: [`../../product/STRATEGY.md`](../../product/STRATEGY.md)
- Learning semantics: [`../../product/LEARNING-MODEL.md`](../../product/LEARNING-MODEL.md)
- Architecture ownership and compatibility rules: [`../../architecture/SYSTEM.md`](../../architecture/SYSTEM.md)
- Execution order and dependencies: [`../../roadmap/ROADMAP.md`](../../roadmap/ROADMAP.md)
- Capability and finding status: [`../../status/CAPABILITIES.md`](../../status/CAPABILITIES.md), [`../../status/FINDINGS.md`](../../status/FINDINGS.md)
- Thesis scope and protocol gate: [`../../research/CHARTER.md`](../../research/CHARTER.md), [`../../research/PROTOCOL.md`](../../research/PROTOCOL.md)
- Decision rationale: [`../../decisions/ADR-013-goal-oriented-learning-and-staged-agent-direction.md`](../../decisions/ADR-013-goal-oriented-learning-and-staged-agent-direction.md)

Historical discovery, idea, plan and Phase 7 files remain in place with supersession pointers. They preserve dated evidence and are not current roadmap or thesis authority.

## Exit evidence

| Requirement | Evidence |
|---|---|
| One current execution roadmap | `docs/roadmap/ROADMAP.md` and `docs/README.md` |
| Product/thesis vocabulary is shared | `docs/product/STRATEGY.md`, `docs/product/LEARNING-MODEL.md`, `docs/research/CHARTER.md` |
| F1–F9 have one primary owner and explicit handoff | `docs/status/FINDINGS.md` and `docs/roadmap/ROADMAP.md` |
| Legacy findings remain traceable with disposition | `docs/status/FINDINGS.md` legacy disposition section; original records remain in `docs/discovery/04-finding-registry.md` |
| Implementation/runtime/product/research status is separated with provenance | `docs/status/CAPABILITIES.md` |
| Historical records are preserved without competing authority | supersession notices in `docs/discovery`, `ideas`, `plan`, `PLAN.md` and Phase 7 records |
| AI/Agent direction has an entry gate but is not a mandatory phase | `docs/product/STRATEGY.md`, `docs/roadmap/ROADMAP.md`, ADR-013 |

Documentation checks for this closeout are read-only and passed on 2026-09-06: canonical files exist; local Markdown links resolve after normalizing line suffixes; all 12 roadmap phases, F1–F9 and all 38 legacy finding IDs are represented; stale authority claims were scanned; no trailing whitespace remains in scanned Markdown; and `git diff --check` reports no whitespace errors. Runtime tests are intentionally not run because no runtime code changed.

## Residuals and handoff

- Phase 9 owns the first published goal pack and learning-unit content for backend retry/idempotency/error reasoning.
- Phase 10 owns the first evidence-producing knowledge check.
- Phase 17–19 own measurement and thesis validity; this closeout does not claim learning effectiveness.
- Any contradiction discovered while planning a later phase must update the owning canonical document before implementation begins.
- Runtime, product-validation and research statuses remain open where no fresh evidence exists; this closeout is a documentation gate only.
