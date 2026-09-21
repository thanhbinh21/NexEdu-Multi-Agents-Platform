# Phase 18 — Walkthrough

**Status:** `PARTIAL — 18-C fixture rehearsal passed; 18-B full matrix remains open`

## Intended order

1. Run the Phase 17 capture/report path.
2. Run the missing learner/reviewer/creator UI scenarios through the real gateway.
3. Assign a test user to a control or treatment path on the server.
4. Complete the same content, checks and held-out task through the UI.
5. Capture, verify and report the resulting bundle.
6. Record `TECHNICAL READY` only after all three checkpoints pass.

## Current evidence

- Measurement policy and bundle tests pass with a single worker.
- Practical measurement now preserves criterion-level rubric provenance; an aggregate review score cannot create a pass claim.
- Learning Service and shared types build successfully.
- Playwright MCP rendered the home and login pages successfully. Auth/Kong was unavailable, so authenticated UI acceptance was not recorded.
- The base authenticated Playwright suite now passes 4/4 scenarios; the retained result is [`phase-18-browser-e2e-2026-09-10.md`](../../evidence/phase-18/phase-18-browser-e2e-2026-09-10.md).
- The suite now passes 5/5, including an Admin bounded revoke command and learner access recovery through the real UI; see [`phase-18-authenticated-access-recovery-2026-09-10.md`](../../evidence/phase-18/phase-18-authenticated-access-recovery-2026-09-10.md).
- The frozen control/treatment rehearsal passes server-owned assignment, balanced arms, prerequisite-aware path behavior and held-out separation; see [`phase-18-frozen-rehearsal-2026-09-10.md`](../../evidence/phase-18/phase-18-frozen-rehearsal-2026-09-10.md).

## Boundary

The rehearsal can prove instrumentation and integration. It cannot be used as a claim about learner effectiveness. Revoked access is now covered; version change, offline mutation, correction/conflict and full accessibility remain Phase 18-B residuals. Phase 19 remains blocked until the technical matrix is complete; human effectiveness is a separate future gate.
