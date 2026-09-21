# Learning Outcome Measurement Report (Phase 17)

**Run ID:** `phase17-engineering-fixture-2026-09-10`  
**Population Class:** `FIXTURE`  
**Environment:** `neon-development`  
**Source Revision:** `e3f91c0905a0efd3cb825c7606042eb71d45361d+working-tree`  
**Cutoff Timestamp:** `2026-09-10T19:55:00.000Z`  
**Definition Version:** `phase17-v1`  

> **SYNTHETIC — INSTRUMENTATION ONLY:** Báo cáo này được tạo từ dữ liệu FIXTURE / SYNTHETIC phục vụ kiểm tra kỹ thuật công cụ đo lường. Tuyệt đối không sử dụng làm bằng chứng về hiệu quả học tập (learning effectiveness) hay nghiên cứu trên con người.

## Summary of Measured Metrics

| Metric | Status | Value | Denominator | Missing / Excluded | Boundary |
|---|---|---|---|---|---|
| **Goal Journey Full-Loop Coverage** (`METRIC_JOURNEY_COVERAGE`) | `AVAILABLE` | 0 % | 1 | 1 / 0 | Measures proportion of analysis units progressing through goal, practice, and verification stages. Does not imply mastery depth. |
| **Estimated Active Learner Effort (Mean Minutes)** (`METRIC_LEARNING_WORKLOAD`) | `AVAILABLE` | 1.5 minutes | 1 | 0 / 0 | Bounded by verified active heartbeats (max 30s intervals). Does not equal raw tab-open duration. |
| **Delayed Verification Pass Rate** (`METRIC_VERIFICATION_RATE`) | `NOT_AVAILABLE` | N/A | 0 | 1 / 0 | Reflects first server-graded delayed recall observations strictly within scheduled due window. Positive lift is NOT an effectiveness proof. |
| **Held-out Transfer Mean Score** (`METRIC_HELDOUT_TRANSFER`) | `NOT_AVAILABLE` | N/A | 0 | 2 / 0 | Assesses held-out task transfer. Training scores are strictly segregated and never substituted. |
| **Mean Reviewer Effort per Submission (Minutes)** (`METRIC_REVIEWER_EFFORT`) | `NOT_INSTRUMENTED` | 0 minutes | 2 | 0 / 0 | Mean active reviewer grading time per practical submission. Does not include queue idle latency. |

## Missingness & State Breakdown

### Goal Journey Full-Loop Coverage (`METRIC_JOURNEY_COVERAGE`)
- **Status:** `AVAILABLE`
- **Breakdown:**
  - `WINDOW_INCOMPLETE`: 1

### Estimated Active Learner Effort (Mean Minutes) (`METRIC_LEARNING_WORKLOAD`)
- **Status:** `AVAILABLE`
- **Breakdown:**
  - `OBSERVED_VALID`: 1

### Delayed Verification Pass Rate (`METRIC_VERIFICATION_RATE`)
- **Status:** `NOT_AVAILABLE`
- **Breakdown:**
  - `WINDOW_INCOMPLETE`: 1

### Held-out Transfer Mean Score (`METRIC_HELDOUT_TRANSFER`)
- **Status:** `NOT_AVAILABLE`
- **Breakdown:**
  - `MISSING_AFTER_WINDOW`: 2

### Mean Reviewer Effort per Submission (Minutes) (`METRIC_REVIEWER_EFFORT`)
- **Status:** `NOT_INSTRUMENTED`
- **Breakdown:**
