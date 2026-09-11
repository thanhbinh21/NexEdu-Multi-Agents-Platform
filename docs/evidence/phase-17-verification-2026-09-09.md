# Phase 17 — Technical verification, measurement closeout & 18-A corrections

**Date:** 2026-09-09  
**Source commit/branch:** `HEAD` on `binhdevk4`  
**Scope:** P17-01 through P17-06 + 18-A Corrective Gate (M17-01 through M17-08)  
**Status:** `HISTORICAL — GATE 18-A REOPENED; CURRENT RUNTIME PROOF PENDING`

> **Current correction (2026-09-09):** This record preserves the original fixture/unit-test closeout. It does not close the current Phase 17/18 gate. Real Neon capture/report, authenticated Web → Kong verification and server-assigned rehearsal are still required; see [`phase-18-corrective-slice-2026-09-09.md`](./phase-18-corrective-slice-2026-09-09.md).

---

## 1. Summary of Delivered Capabilities & 18-A Corrections

1. **Mandatory Manifest & Strict Population Isolation (18-A1; M17-01, M17-02):**
   - CLI enforces `--manifest` and `--population`; automatic discovery and arbitrary classification into `MAIN_STUDY` are eliminated.
   - Rigorous Zod validation (`schemas.ts`): verifies run ID consistency, unique subject identities, valid ISO dates, and explicit population classes (`FIXTURE`, `FORMATIVE`, `MAIN_STUDY`, `UNCLASSIFIED`).
   - Every analytical report isolates exactly ONE population class. Fixture reports carry the mandatory notice: `SYNTHETIC — INSTRUMENTATION ONLY`.
   - Unit of analysis: `subjectId × goalPlanId × requirementVersion`. Context is isolated per goal plan so multi-goal actions are not conflated into false completions.

2. **Observation Authorization & UI Instrumentation (18-A2; M17-03, M17-08):**
   - Client is prevented from manipulating server buckets; `bucketIndex` parameter removed. Server deterministically computes 30s bucket windows.
   - Strict authorization:
     - Learner heartbeats require ownership of `goalPlanId` and target items (forged targets rejected with 403).
     - Reviewer effort (`PRACTICAL_REVIEW`) requires `CREATOR`/`INSTRUCTOR`/`ADMIN` role and verifies third-party submission ownership.
     - Creator preview acknowledged without polluting learner active effort metrics (`CREATOR_PREVIEW`).
   - Intervals record preceding elapsed duration (`startTime = occurredAt - activeSeconds`); future duration projection eliminated.
   - Overlapping intervals per actor are coalesced (`coalesceActiveSeconds`) so concurrent tabs or rapid target switches cannot exceed physical clock time.
   - Content exposure deduplication incorporates `goalPlanId` to prevent cross-goal swallowing.
   - Client surfaces (`LearningUnitPage`, `InstructorPracticalReviewQueue`, `LearningFoundationPanel`) instrumented with `useObservationHeartbeat`.

3. **Cutoff Lineage & Provenance Integrity (18-A3; M17-04):**
   - Consistent database read transactions (`prisma.$transaction`) prevent skew during bundle extraction.
   - Practical reviews strictly resolve standing review at cutoff (`resolveEffectiveReviewsAtCutoff`); unreviewed submissions at cutoff report null score without leaking post-cutoff mutations or fallback scores.
   - Spaced retrieval due dates taken strictly from attempt snapshot (`att.dueAt`); live `item.dueAt` fallback removed.
   - Source purposes mapped explicitly into typed measurement purposes without unsafe type casts.

4. **Expected Outcomes, Windows & Metric Formulas (18-A4; M17-06):**
   - Uses `MeasurementOutcomeSpecification` to drive expected outcome observations per analysis unit.
   - Preserves expected learners in the outcome ledger: unattempted learners who expired outside the window are counted in `MISSING_AFTER_WINDOW` rather than vanishing from denominators.
   - First valid attempt in window is taken chronologically; retries do not substitute higher scores into the evaluation denominator.
   - Full 7-state missingness breakdown: `OBSERVED_VALID`, `WINDOW_NOT_OPEN`, `WINDOW_INCOMPLETE`, `MISSING_AFTER_WINDOW`, `INVALID_PROVENANCE`, `CONTAMINATED`, `NOT_INSTRUMENTED`.
   - Reviewer effort metric reports real denominator based on in-scope submissions (eliminating placeholder denominator of 1).

5. **Private Population Separation & Immutable Bundle Verification (18-A5; M17-05, M17-07):**
   - Private population manifests are isolated: exported `population.json` in bundle contains only `subjectId`, `populationClass`, and `goalPlanIds` (all `userId` and `notes` are stripped).
   - Reviewer IDs are pseudonymized (`reviewer-1`, `reviewer-2`).
   - Journey metadata is filtered through an allowlist, preventing arbitrary PII/token exposure.
   - Directory overwrite protection prevents tampering with existing captures.
   - Full cryptographic verification (`verifyBundleIntegrity`): computes and checks SHA-256 hashes of every file in the bundle (`manifest.json`, `population.json`, `data-dictionary.json`, `evidence-records.jsonl`, `effort-intervals.jsonl`, `journey-events.jsonl`). Any tampered byte is immediately rejected.

---

## 2. 18-A Finding Resolution Matrix

| Finding | Severity | Resolution Summary | Verification Test |
|---|---|---|---|
| **M17-01** | Cao | CLI requires `--manifest` and `--population`. Zod validation checks all dates, keys, and run IDs. | `manifest-validation.test.ts` |
| **M17-02** | Cao | Denominators separate `MAIN_STUDY` and `FORMATIVE`. Analysis unit uses `subjectId × goalPlanId`. | `population-isolation.test.ts` |
| **M17-03** | Cao | Server-derived 30s bucket; actor ownership check; interval coalescing. | `observation.controller.test.ts`, `effort-coalescing.test.ts` |
| **M17-04** | Cao | Cutoff lineage resolution; no fallback to mutated DB scores; explicit purpose mapping. | `cutoff-provenance.test.ts` |
| **M17-05** | Cao | Exported `population.json` strips `userId` and `notes`; reviewer pseudonymization; metadata allowlist. | `bundle-integrity.test.ts` |
| **M17-06** | Cao | `MeasurementOutcomeSpecification` ledger; missing learners in denominator; first attempt in window. | `expected-outcomes.test.ts` |
| **M17-07** | Cao | No bundle overwrite; SHA-256 on all files; `verifyBundleIntegrity` before report computation. | `bundle-integrity.test.ts` |
| **M17-08** | Gate | UI instrumentation wired into web-client (`useObservationHeartbeat`, unit, practice, review surfaces). | `use-observation-heartbeat.ts`, typecheck & build |
| **R18-02** | Cao | CLI report đọc `outcomeSpecifications` từ bundle; chưa cấu hình thì báo `NOT_AVAILABLE` thay vì fallback attempt. | `analysis-context-lock.test.ts`, `metrics-learning.ts` |
| **R18-03** | Cao | Khóa analysis unit `subjectId × goalPlanId × requirementVersion`; bỏ fallback goal và version v1. | `analysis-context-lock.test.ts`, `capture.ts` |
| **R18-04** | Cao | Objective resolve correction chain tại cutoff (không lọc ACTIVE); practical ghi nhận conflict. | `objective-correction-lineage.test.ts`, `capture.ts` |
| **R18-05** | Cao | Exposure validate goalPlanId ownership; heartbeat phục hồi khi online; unit page dùng `packVersionId`. | `observation.controller.test.ts`, `use-observation-heartbeat.ts` |
| **R18-06** | Cao | Effort tính missingness theo từng learner; journey coverage bắt buộc DELAYED_RECALL/OUTCOME; reviewer effort lọc theo population. | `metric-formulas-r18.test.ts`, `metrics.ts` |
| **R18-07** | Cao | Prisma isolation `RepeatableRead`; danh sách `MANDATORY_BUNDLE_FILES` cố định; staging atomic; không log private population. | `staging-publication.test.ts`, `capture.ts`, `metrics-learning.ts` |

---

## 3. Claim Boundaries

- Báo cáo và dữ liệu từ Phase 17 và 18-A là công cụ đo lường kỹ thuật và ghi nhận nỗ lực (technical measurement capability & reproducible bundle).
- **Không suy đoán hoặc đưa ra kết luận về "hiệu quả học tập", "tính ưu việt", hay "retention lift"** từ các dữ liệu fixture thử nghiệm này.
- Gate 18-A was recorded as complete in this historical artifact, but that claim is superseded. Current 18-B/18-C entry remains gated on the missing runtime artifacts.
