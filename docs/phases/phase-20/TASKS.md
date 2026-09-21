# Phase 20 — Task registry

Mỗi task ghi riêng implementation, runtime acceptance, product validation và research evidence. `DONE` ở đây chỉ nói task code/document đã thực hiện; không thay thế exit gate của Phase 20.

| ID | Task | Owner | Status | Verification/artifact |
|---|---|---|---|---|
| P20-01 | Evidence lineage xuyên knowledge-check attempt và immutable projection identity | Learning Service / `@lms/types` | `IMPLEMENTED — FOCUSED TEST PASS` | `deterministic-grading.test.ts`, `knowledge-state.test.ts`, service tests |
| P20-02 | Criterion coverage, min-score precedence và binary retrieval score | Learning Service / Course | `IMPLEMENTED — FOCUSED TEST PASS` | incomplete item/rubric, contradictory pass/score, demonstrated-before-delayed và delayed min-score tests |
| P20-03 | Pinned `RETIRED` snapshot vẫn usable; withdrawal fail-closed | Goal Journey / Course client | `IMPLEMENTED — BUILD PASS, RUNTIME PENDING` | internal snapshot + learning-unit compatibility; cần runtime replacement/withdrawal record |
| P20-04 | Exact action target, knowledge-check target, draft identity và Creator publish boundary | Goal Journey / Web / Course | `IMPLEMENTED — BUILD/LINT PASS, UI RUNTIME PENDING` | production build, typecheck, lint và canonical-role guard tests pass; localhost/Kong journey chưa chạy |
| P20-05 | Flagship pack readiness và producer reference manifest | Course/Creator | `IMPLEMENTED — CONTENT READY, PRODUCER/UI PENDING` | [readiness evidence](../../evidence/phase-20/phase-20-content-readiness-2026-09-11.md); v5 publish qua Admin UI và verifier bốn pack `READY` |
| P20-06 | Full learner Web → Kong → Neon journey và phase closeout | Phase 20 owner | `TODO` | browser evidence, recovery matrix, README/WALKTHROUGH closeout |

## Current residuals

- Retrieval compatibility hiện fail-closed khi attempt snapshot khác item version hiện tại; cần explicit compatibility/withdrawal evidence ở P20-03.
- Objective evidence được supersede theo cùng learner + assessment version; practical/retrieval lineage vẫn cần runtime fixtures.
- Web runtime mới được chứng minh cho login → dashboard → goal pack → unit → knowledge check; practical/retrieval/recovery matrix vẫn chưa chạy đủ.
- Không có participant outcome; research evidence vẫn `NOT_EVALUATED`.
