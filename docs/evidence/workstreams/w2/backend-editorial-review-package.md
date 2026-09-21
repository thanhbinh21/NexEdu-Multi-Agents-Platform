# Backend study pack — independent editorial review package

**Package status:** `READY_FOR_INDEPENDENT_REVIEW`

**Review status:** `NOT_REVIEWED`

**Study scope:** `GOAL_BACKEND_RETRY_REASONING`

**Pack version:** `b3c438ec-0f40-4247-bd4a-712914fb5c92`

**Candidate source:** base `474965b6f67ce35f3a4db5b8a88123097889b36b` plus the source patch hash recorded in `backend-study-baseline-manifest.json`

**Prepared:** 2026-09-21

This package is a handoff for a real independent reviewer. It does not create reviewer evidence and must not be marked `PASS` by the author or by an automated rehearsal.

## Review boundary

Review the published backend study pack as a content and assessment contract. The reviewer should inspect the pack snapshot, three learning units, objective checks, practical tasks/rubrics, delayed-retrieval prompts, source references and the held-out boundary. Review only the version and hashes listed in this package. A later content correction creates a new candidate and requires a new review.

The package covers these claims and units:

| Claim | Unit | Evidence criteria |
|---|---|---|
| `goal_backend_retry_reasoning.retry_reasoning` | `RETRY_MENTAL_MODEL` | Objective, practical rubric, delayed retrieval |
| `goal_backend_retry_reasoning.idempotency` | `IDEMPOTENCY_BOUNDARY` | Objective, practical rubric, delayed retrieval |
| `goal_backend_retry_reasoning.error_reasoning` | `ERROR_REASONING` | Objective, practical rubric, delayed retrieval |

Each criterion is pinned to a producer version and has a minimum score of 70. The review must verify that producer lineage, rubric key and item key refer to the same published study pack. It must not approve an unpinned or mixed-version criterion.

## Materials to inspect

1. Canonical content source: `scripts/phase22-canonical-content.ts`.
2. Seed and producer binding: `scripts/seed-phase22-canonical.ts`.
3. Published pack snapshot and requirements hash: `docs/evidence/phase-24/phase-24-runtime-gate-2026-09-21.md` and `docs/evidence/workstreams/w2/backend-study-baseline-manifest.json`.
4. Study protocol and measurement boundary: `docs/evidence/workstreams/w3/w3-thesis-experiment-protocol.md` and `docs/research/MEASUREMENT.md`.
5. Runtime evidence: the canonical journey artifact linked by the baseline manifest. Runtime evidence demonstrates system behavior; it is not editorial sign-off.

The reviewer receives the content bundle through the agreed review channel. Held-out outcome answers and participant data must remain outside learner-facing materials and must not be copied into the public content package.

## Review checklist

For every unit, mark `PASS`, `FAIL` or `N/A` and cite the item/version in the finding form.

| Area | PASS condition | Automatic FAIL examples |
|---|---|---|
| Technical correctness | Claims, examples, counterexamples and trade-offs match authoritative backend behavior and contain no materially false rule. | Retry guidance retries fatal client errors; idempotency guidance ignores race conditions; error guidance cannot distinguish input, dependency and server failure. |
| Claim alignment | Unit content teaches the claim named in the requirement snapshot and supports the practical rubric. | Objective tests a different skill; practical rubric asks for an un-taught decision. |
| Objective item quality | Exactly one defensible answer, technically plausible distractors, no wording ambiguity, pass threshold is meaningful. | Multiple defensible answers, answer-length cue, accidental answer key, or a distractor that is actually safe. |
| Practical rubric | Criteria are observable, independently scorable and total 100; score 70 represents the stated competency. | Criteria overlap, cannot be evidenced from a submission, or reviewer must infer unstated requirements. |
| Retrieval quality | Prompt tests recall of the claim, expected answer has an accepted boundary, and incorrect responses are diagnosable. | Prompt leaks the answer, accepts an unsafe shortcut, or relies on exact wording when a valid paraphrase should pass. |
| Source support | Every substantive claim has a source reference that a reviewer can locate and that is current for this candidate. | Missing source, dead locator, or source does not support the claim. |
| Prerequisite and sequence | Unit order and prerequisite relation are pedagogically defensible. | Learner is asked to apply a concept before it is introduced. |
| Study separation | Training material cannot reveal the held-out outcome task or answer. | Outcome prompt, solution, or rubric answer appears in training content. |
| Language and accessibility | Vietnamese wording is clear, consistent and usable without implementation knowledge. | Ambiguous terminology, unexplained code jargon or instructions that depend on visual-only cues. |

## PASS/FAIL rule

The pack is `PASS` only when every in-scope row is `PASS`, no severity `BLOCKER` or `MAJOR` finding remains open, all corrections have a re-review result, and the reviewer signs the form with their identity, date and relationship to the author. `MINOR` findings may remain only when they do not affect correctness, scoring, safety, study separation or learner comprehension and are recorded for later polish.

The pack is `FAIL` when any blocker or major finding affects technical correctness, assessment validity, rubric reliability, answer leakage, source support or study separation. The pack is `CHANGES_REQUIRED` when the reviewer can identify a concrete correction but has not yet re-reviewed the corrected version.

## Finding and correction form

Copy this block once per finding. Do not overwrite the original finding; append a correction record with a new timestamp.

```yaml
findingId: ER-BACKEND-000
reviewerId: ""
reviewerRole: ""
reviewerRelationshipToAuthor: "independent | author | implementation-owner"
reviewedAt: ""
candidateSource: 474965b6f67ce35f3a4db5b8a88123097889b36b+sourcePatchSha256
packVersionId: b3c438ec-0f40-4247-bd4a-712914fb5c92
claimKey: ""
unitKey: ""
artifactKind: "content | objective | practical-rubric | retrieval | source"
artifactKey: ""
severity: "BLOCKER | MAJOR | MINOR"
decision: "FAIL | CHANGES_REQUIRED | ACCEPTED_WITH_MINOR"
finding: ""
evidence: ""
requiredCorrection: ""
owner: ""
correctionCandidate: ""
correctedAt: ""
reReviewDecision: "NOT_REVIEWED | PASS | FAIL"
reReviewNotes: ""
```

## Sign-off form

```yaml
reviewId: ER-BACKEND-REVIEW-000
reviewerId: ""
reviewerNameOrPseudonym: ""
reviewerRole: ""
relationshipToAuthor: "independent"
reviewDate: ""
candidateSource: 474965b6f67ce35f3a4db5b8a88123097889b36b+sourcePatchSha256
packVersionId: b3c438ec-0f40-4247-bd4a-712914fb5c92
scope: "three units, objective items, practical rubrics, delayed retrieval and sources"
findingIds: []
openBlockerCount: 0
openMajorCount: 0
decision: "NOT_REVIEWED | PASS | CHANGES_REQUIRED | FAIL"
reviewerAttestation: "I reviewed the pinned candidate materials independently and recorded all material findings."
signatureOrRecordedApproval: ""
```

The maintainer updates the baseline manifest only after a real reviewer signs. Until then, `independentEditorialSignoff` remains `OPEN`, regardless of automated content tests or Creator review traces.
