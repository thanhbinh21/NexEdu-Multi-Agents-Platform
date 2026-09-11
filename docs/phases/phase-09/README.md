# Phase 9 — Key Knowledge và Learning Units

**Status:** `IMPLEMENTED — VERTICAL SLICE; EXIT GATE OPEN`  
**Date opened:** 2026-09-06  
**Dependency:** Phase 8 canonical baseline.  
**Detailed plan:** [`PLAN.md`](./PLAN.md)  
**Walkthrough:** [`WALKTHROUGH.md`](./WALKTHROUGH.md)

## Problem

The current learning surface is still course/lesson-first. There was no versioned content contract for a goal pack whose individual units could be opened directly with mental models, misconceptions, trade-offs and verification cues.

## Implemented slice

- Course Service exposes versioned `GoalLearningPack`, `GoalLearningPackVersion` and `LearningUnit` content definitions already present in the course schema/migration baseline.
- Curator lifecycle supports draft creation, owner-scoped listing and guarded publishing. Publish validates target-claim coverage, prerequisite DAG, source versions and published course/version references.
- Learner read APIs expose only published pack summaries and unit detail. Paid unit detail checks enrollment through the Learning Service internal contract; no cross-service database access was added.
- Web Client has a learner pack page, direct unit page and admin governance surface for reviewing/publishing draft versions.
- A fail-closed seed script documents the first retry/idempotency/error-reasoning pack without assuming a course or database fixture exists.

## Current gate state

The code and documentation slice is implemented and type/build checked. Phase 9 remains open because no disposable database migration, published pack fixture or full Web → Kong → service UI acceptance was run in this session. The open gate is evidence, not a claim that the capability is broken.

Phase 10 owns the assessment/evidence producer for the unit blueprints. Phase 14 owns unit-based path selection. Phase 9 does not claim mastery, gap, recommendation or research effectiveness.
