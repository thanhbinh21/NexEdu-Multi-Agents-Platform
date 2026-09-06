# Phase 8 — Detailed implementation plan

**Status:** `IMPLEMENTATION PLAN — DOCUMENTATION ONLY`
**Date:** 2026-09-06
**Owner:** Product / Architecture / Research documentation
**Dependency:** Post-Phase-7 direction and existing canonical structure

## Problem

The repository has a useful product strategy, learning model and Phase 8–19 roadmap, but the first Phase 8 closeout was too broad. Current capability records do not consistently separate implementation, runtime acceptance, product validation and research evidence. Legacy findings, source references and historical authority claims are also not fully connected to the new F1–F9 registry.

## Goal and outcome

Create a decision-complete canonical baseline from which each later phase can be planned independently. A reviewer must be able to follow:

`roadmap → finding → capability → source/evidence → owning phase`

without interpreting conflicting roadmap, thesis or status claims.

## Scope

- Add this detailed plan and update the Phase 8 closeout record.
- Make the capability register provenance-aware and cover reused technical foundations as well as learning capabilities.
- Add a dated disposition map for all 38 legacy finding IDs while preserving their original records.
- Align learning semantics, thesis boundaries, roadmap gates, F1–F9 ownership and Agent entry rules.
- Add or correct supersession pointers and current README entry points.
- Verify Markdown links, authority claims, coverage and working-tree scope.

## Out of scope

- Learning engine, schema, API, UI, seed, infrastructure or Agent implementation.
- Reclassifying historical runtime evidence as fresh acceptance.
- Closing F1–F9, claiming learning effectiveness or freezing a research protocol.
- Deleting historical plans, findings, ADRs or audit records.

## Authority model

| Question | Authority |
|---|---|
| What behavior is implemented? | Source, schema, routes/config and tests |
| What behavior was actually verified? | Dated runtime evidence with revision, environment and scope |
| What product direction is intended? | Product strategy and accepted ADRs |
| What do terms mean? | Learning model, with target semantics marked separately from current behavior |
| What phase owns the work? | `docs/roadmap/ROADMAP.md` |
| What remains open? | Capability and finding registers |
| What is research direction/design? | Charter; protocol becomes active only after Phase 18 freeze |

An implementation gap is recorded when source behavior differs from target semantics. Documentation must not silently change either side to remove the gap.

## Work packages

### P8-01 — Status correction and inventory

- Retain the earlier Phase 8 closeout as a dated historical claim.
- Mark the current closeout as reopened while this plan is executed, then close it again only after all documentation gates pass.
- Inventory product, architecture, research, roadmap, status, decisions, phase, README, evidence, runbook, `ideas/`, `plan/` and task pointers.
- For each competing document record current status, disposition, replacement authority and residual owner.

**Acceptance:** no document outside the canonical structure silently claims current roadmap or thesis authority.

### P8-02 — Provenance-aware capability baseline

Extend `docs/status/CAPABILITIES.md` so each record has:

- capability and owner boundary;
- implementation status;
- runtime acceptance plus evidence date/revision/scope;
- product validation status;
- research evidence status;
- source/evidence reference, limitation and next owner phase.

Cover identity/access, content/versioning, enrollment, assessment, completion/certificate, media, payment, notifications, authoring, Q&A, human review, support and the learning foundation. Use distinct vocabulary for `PARTIAL`, `NOT_VERIFIED`, `NOT_AVAILABLE` and `NOT_APPLICABLE`.

**Acceptance:** no implementation claim lacks a source reference; no runtime/product/research status is inferred from code existence alone.

### P8-03 — Semantic and thesis alignment

- Clarify goal, skill, concept, knowledge claim, learning unit, evidence, achievement, evidence confidence and freshness.
- State that self-report supports placement only, published target requirements define achievement, and learner cannot lower a target to pass.
- Separate objective deterministic server grading from AI grading and automated practical grading.
- Keep course completion, review acceptance, delayed verification, evidence validity and goal achievement distinct.
- State ownership of content/definitions, access/enrollment and learner evidence separately.
- Keep path-selection as the thesis intervention; do not freeze sample, analysis or primary outcome before Phase 18.

**Acceptance:** strategy, learning model, architecture, charter and protocol agree about target semantics, current limits and research claims.

### P8-04 — Roadmap and finding synchronization

- Keep one primary owner for every F1–F9 finding and explicit handoff phases.
- Ensure roadmap retains evidence-chain, mastery, study-freeze, no-course-completion and no-`verifiedAt` shortcut guardrails.
- Preserve the 38 legacy IDs and add one dated disposition for each: historically closed, residual with owner, deferred outside critical path or superseded with rationale.
- Do not map a legacy finding to F1–F9 without an explicit relation.

**Acceptance:** no residual is lost in archive and no phase claims an entire finding before its owner evidence exists.

### P8-05 — Authority and entry-point cleanup

- Correct README and index claims that describe old phases as current.
- Preserve historical files with visible supersession pointers.
- Keep ADR rationale and record applicability where the goal-oriented direction changes scope.
- Keep Agent proposals as hypotheses; every future proposal must state problem/outcome, user, why Agent, context/access, safety/fallback, baseline/metrics/kill criteria and prerequisites.

**Acceptance:** a reader entering through root README, `docs/README.md`, historical discovery, `ideas/`, `plan/` or a Phase 7 record can reach the same current roadmap and thesis authority.

### P8-06 — Documentation verification and closeout

- Check relative links and anchors, including links with line suffixes and historical broken-link dispositions.
- Check all 12 phases, nine F1–F9 findings and all legacy finding IDs are represented.
- Check UTF-8, Markdown structure, whitespace and diff scope, including untracked canonical files.
- Confirm no source, schema, config, runtime process, migration or participant data changed.

**Acceptance:** the Phase 8 closeout can be audited without running the application and does not claim runtime, product or thesis PASS.

## Verification commands for implementation

Run only after the documentation edits are complete:

- `git diff --check` for tracked changes.
- A read-only local-link scan over canonical and changed Markdown, ignoring external URLs and resolving line suffixes separately.
- `rg` checks for stale authority claims, duplicate roadmap references, missing F1–F9 IDs and all 38 legacy IDs.
- `git status --short` plus an explicit guard that no source/schema/config/runtime file changed.

Do not run build, test, lint, E2E, Docker, Kafka, database, migration, seed or participant commands for this documentation-only phase.

## Closeout evidence

The closeout must link this plan, the capability register, the F1–F9 register, the legacy disposition section, the canonical roadmap and the exact verification results. A later phase may consume this baseline only after the closeout records the remaining residuals and assigns them to an owner.
