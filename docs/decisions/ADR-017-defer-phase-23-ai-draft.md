# ADR-017: Defer Phase 23 AI draft feasibility until entry gate is met

## Status

Accepted for the current Phase 23 entry decision

## Date

2026-09-20

## Context

Phase 23 evaluates whether one bounded AI call can reduce Creator unit-drafting time without weakening source support, correctness or human control. Its plan requires a stable Phase 22 manual baseline, reviewed source bundles, domain reviewers, a verified provider/model, development credential, quota and cost cap before any provider call.

The current Phase 22 walkthrough records that structured authoring, four-pack editorial review and Creator-to-Learner runtime acceptance are still open. The repository contains transcript/STT provider configuration, but no Phase 23 adapter, draft output contract, benchmark corpus, reviewer assignment or AI drafting budget.

## Decision

Keep Phase 23 default-off and record disposition `DEFER`. Do not implement or call a provider until the P23-01 reopen checklist is satisfied. The non-AI path from Phase 22 to Phase 24 remains the active product path.

When reopened, use one bounded unit-draft call with source excerpts supplied by the Creator. Validate output schema and source locators server-side. Store the proposal separately from the draft, require explicit human Apply with draft revision/owner checks, and keep Publish as a separate Phase 22 command.

## Alternatives Considered

### Build the adapter immediately

- Pros: produces an early UI/API demo.
- Cons: would measure mocked or unreviewable conditions, blur STT and text-drafting credentials, and create a false feasibility signal.
- Rejected: entry gate and evidence are not ready.

### Reuse the existing transcript/STT provider settings

- Pros: avoids adding configuration fields.
- Cons: STT model/provider choice is not a text-authoring decision and does not establish data policy, quota or cost cap for draft generation.
- Rejected: violates the Phase 23 boundary.

### Continue the non-AI Phase 22 → Phase 24 path

- Pros: preserves manual fallback and does not block product acceptance.
- Cons: does not answer the AI feasibility question yet.
- Accepted as the current delivery path.

## Consequences

- No provider dependency, secret or external spend is introduced by Phase 23 now.
- P23-02 remains blocked until the checklist in `docs/phases/phase-23/PROTOCOL.md` is satisfied.
- Future implementation must preserve Course ownership, `ApiResponse<T>`, draft revision checks, source allowlists, human Apply and separate Publish.
- This decision can be superseded by a new ADR after a completed P23-01 review; historical `DEFER` evidence must remain.
