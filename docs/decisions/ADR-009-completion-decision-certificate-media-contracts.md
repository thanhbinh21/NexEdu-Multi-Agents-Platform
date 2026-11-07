# ADR-009: CompletionDecision Reconciler, Certificate Lifecycle, and Media/Transcript Contracts

## Status
Accepted

## Date
2026-08-19

## Context
1. Course completion was previously computed as a side-effect of calling `completeLesson` by comparing completed lesson counts against total lessons, making it vulnerable to event arrival ordering (e.g., passing a quiz before or after the last lesson). Certificate generation was temporarily safe-off in Phase 1 pending a formal decision contract.
2. In media management, signed delivery URLs were sometimes treated as durable course truth, and AI-generated context strings (`AUTO_CONTEXT`) risked being delivered to learners as verbatim captions.

## Decision
1. **CompletionDecision Aggregate & Reconciler:**
   - Introduced `CompletionDecision` recording the complete policy snapshot, evidence references/hash, outcome (`COMPLETED` | `INELIGIBLE`), and typed missing requirements.
   - Idempotent evaluator invoked from all relevant triggers (lesson completion evidence, assessment grade/regrade, manual reconciliation).
   - Same inputs deterministically generate the exact same decision fingerprint regardless of event arrival sequence.

2. **Certificate Lifecycle & Public Verification:**
   - Certificate states: `ISSUED`, `REVOKED`, `SUPERSEDED`.
   - Certificate issuance is an idempotent consequence of an eligible `CompletionDecision`.
   - Public verification endpoint (`GET /api/certificates/verify/:certificateNumber`) returns minimal PII (holder display name, course title, version, issue date, validity status), omitting email and internal identifiers.

3. **Media Canonical References & Transcript Contracts:**
   - Course and Lesson records store canonical `storageKey` or external provider references; durable entities never store expiring signed URLs.
   - Dynamic short-lived delivery URLs are minted on-demand upon verifying user entitlement against the pinned `courseVersionId`.
   - Transcripts must carry explicit `contentKind`, `provenance`, and `reviewStatus`.
   - Only `VERBATIM_TRANSCRIPT` with `status = READY` and `reviewStatus = APPROVED` is deliverable as learner captions. `AUTO_CONTEXT` is strictly quarantined from learner caption delivery.
   - Amendment 2026-10-23 (explicit user authorization recorded in Master Plan §0): transcripts are optional for video publication. Missing or unapproved transcripts do not block readiness/review/publish; other publication requirements still apply. Only approved verbatim transcripts are snapshotted/delivered. A video without captions remains playable under its existing entitlement, and no transcript or accessibility support is fabricated.
   - Caption compatibility clarification 2026-10-30 (recorded in Master Plan): for a learner pinned to an older CourseVersion, an approved verbatim transcript from a sibling version may serve as a caption overlay only when the same stable lesson references the exact same non-null Media Asset ID. Exact-version transcript takes precedence. This does not alter the learner's version pin, lesson snapshot, or progress, and does not create translated text; language metadata remains authoritative. Learning must confirm active access.

## Amendment — Creator Path Certificates (2026-11-03)

Learning may issue a Path-level certificate when every Content and CourseVersion in one learner's immutable Creator Path enrollment manifest has a matching `COMPLETED` `CompletionDecision`. The certificate records the learner, Path ID/revision/fingerprint, ordered per-Content decision fingerprints, evidence hash, completion time, and display snapshot. Issuance is idempotent per learner and Path revision, and uses the existing certificate list, public verification, and revocation lifecycle. A Path certificate does not replace or synthesize a Course certificate; percentage progress and Creator practice self-checks are not completion evidence.

## Consequences
- Guaranteed convergence of course completion regardless of client execution sequence.
- Safe, tamper-evident certificate issuance with privacy-preserving public verification.
- Enforced clean boundaries between canonical media storage, playback authorization, and accessibility assets.
