# Task Plan — Phase execution pointers

> Canonical roadmap: [docs/discovery/06-master-roadmap.md](../docs/discovery/06-master-roadmap.md)
> Detailed plans are the execution source; this file is only a status/pointer index.

## Current state — 2026-08-19

| Phase | Status | Plan | Execution gate |
|---|---|---|---|
| Phase 1 | `CLOSED` | [phase-01/README.md](../docs/phases/phase-01/README.md) | Closeout evidence recorded at `HEAD 0f40953` |
| Phase 2 | `PROPOSED — awaiting review` | [phase-02/README.md](../docs/phases/phase-02/README.md) | Approve P2-D1…D10; migration target/command separately approved before any DB operation |
| Phase 3 | `PROPOSED — DEPENDENCY-LOCKED` | [phase-03/README.md](../docs/phases/phase-03/README.md) | Phase 2 must close; then run P3-00 live-source rebase and approve P3-D1…D12 |

## Current planning task

1. Extract and reconcile Phase 2/3 against live source/schema/routes/config/tests/Git.
2. Correct post-Phase-1 documentation drift without rewriting historical evidence.
3. Create detailed plans with scope, findings, decisions, dependencies, slices, migration/rollback, verification, DoD and Exit Gate.
4. Stop before implementation, migration, package installation, deployment or commit.

No Phase 3 work may run in parallel with Phase 2 implementation. No roadmap is maintained here beyond links to canonical documents.
