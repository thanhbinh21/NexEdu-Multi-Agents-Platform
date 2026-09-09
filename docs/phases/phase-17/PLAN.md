# Phase 17 — Measurement corrective implementation plan

Phase 17 supplies trustworthy learning-outcome measurement for the stable product loop. This corrective plan preserves the existing NestJS, Prisma/Neon, TypeScript policy and CLI stack. It does not add analytics infrastructure, AI, a queue or a statistical framework.

## Technical boundaries

- Capture and report use an explicit `subjectId × goalPlanId × requirementVersion` analysis context.
- Expected delayed/held-out outcomes are supplied as a versioned ledger; attempts alone cannot create a denominator.
- Producer decisions remain server-owned and cutoff-aware. Legacy rows without provenance are excluded with a reason.
- Observation endpoints reuse the existing AuthGuard, owner checks and server-side dedupe. Client visibility is a signal, not proof of learning.
- Bundles are immutable artifacts with allowlisted public data and deterministic hashes.

## Execution order

1. Create/update `TASKS.md` before implementation.
2. Add focused regression tests for each corrective finding.
3. Implement one vertical slice at a time: context, outcome ledger, provenance, observation, bundle.
4. Run focused tests, then the learning-service build and type checks.
5. Execute the real CLI against the verified Neon development database.
6. Update `README.md` and `WALKTHROUGH.md` with implementation, runtime, product and research evidence separately.

## Exit gate

Capture and report must be reproducible from explicit manifests, keep missingness visible, reject cross-goal evidence, preserve cutoff lineage, avoid private data in output/logs, and produce evidence from the production extraction path. This phase does not claim learning effectiveness.
