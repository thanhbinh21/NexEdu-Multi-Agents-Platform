# Task Plan — Phase execution pointers

> Canonical roadmap: [docs/discovery/06-master-roadmap.md](../docs/discovery/06-master-roadmap.md)
> Detailed plans are the execution source; this file is only a status/pointer index.

## Current state — 2026-08-20

| Phase | Status | Plan | Execution gate |
|---|---|---|---|
| Phase 1 | `CLOSED` | [phase-01/README.md](../docs/phases/phase-01/README.md) | Closeout evidence recorded at `HEAD 0f40953` |
| Phase 2 | `IMPLEMENTED — EXIT GATE PENDING` | [phase-02/README.md](../docs/phases/phase-02/README.md) | Migration/backfill, migrated-stack smoke, checksum và rollback evidence còn thiếu |
| Phase 3 | `IMPLEMENTED — EXIT GATE PENDING` | [phase-03/README.md](../docs/phases/phase-03/README.md) | Migrated browser/a11y/SLO evidence còn thiếu; phụ thuộc Phase 2 closeout |
| Phase 4 | `PROPOSED — DEPENDENCY-LOCKED` | [phase-04/README.md](../docs/phases/phase-04/README.md) | Không implementation trước khi Phase 3 `CLOSED` |

## Current execution state

1. Phase 2 canonical runtime và additive migration/backfill artifacts đã được implement.
2. Phase 3 actor workflows đã được implement; runtime/browser/a11y/SLO Exit Gates được ghi tại walkthrough.
3. Full test/build/architecture/lint/Prisma/diff gate đã pass; không chạy migration/backfill, không cài browser package, không deploy hoặc commit khi chưa có approval riêng.
4. Phase 4 chỉ có dependency-locked plan; chưa authorize implementation.

## Corrective track ưu tiên — Payment/Auth và Lesson Context

Track này được user authorize sau Phase 2/3 implementation và phải hoàn tất trước các task Phase 4 khác. Nó không thay đổi trạng thái Exit Gate của Phase 2–4.

1. Audit Web → Kong → Payment/Auth và viết RED tests cho SePay/OAuth.
2. [x] Thay VNPay bằng SePay theo lát dọc: order + QR/payment info → authenticated webhook/provider verification → transaction/idempotency/outbox/enrollment/audit → Web UI/caller cleanup.
3. [x] Hoàn thiện Google OAuth: canonical callback tại Kong, state/nonce, callback exchange, account-link/conflict và account-status policy.
4. [x] Research và chuẩn hóa boundary `Transcript`/`Caption`/`ASR Transcript`/`Instructor Content`/`Context Fallback`/`Lesson AI Context`; không thêm ASR/STT provider trước decision record.
5. [x] Chạy targeted + full verification, stale-reference audit, security/idempotency/code review; cập nhật docs/findings/ADR.

## Recovery execution order — 2026-08-20

1. Hoàn thiện sole publish command tạo immutable `CourseVersion` snapshot và expose version reads.
2. Pin enrollment vào published version thật; không fallback/fabricate `v1`.
3. Cut over lesson evidence, assessment attempts/grading, `CompletionDecision` và certificate lifecycle.
4. Bổ sung additive migration/backfill/cutover artifacts; không chạy migration trên DB khi chưa có approval.
5. Chạy full verification và close Phase 2 bằng linked evidence.
6. Rebase P3-00, hoàn thiện golden journeys còn thiếu, rồi close Phase 3.
7. Lập Phase 4 plan từ live source và residual risks sau closeout.

Không close hoặc production-rollout Phase 3 khi Phase 2 migration/runtime Exit Gate chưa hoàn tất.

## Phase 4 safe-off execution — 2026-08-20

Product Owner đã authorize implementation sớm theo [ADR-012](../docs/decisions/ADR-012-phase-04-safe-off-early-activation.md). Đây là implementation plan additive, không thay đổi Exit Gate của Phase 2–4.

1. Scaffold `ops/evidence` service/database, shared contracts và safe-off config.
2. Additive event correlation envelope và evidence ingestion idempotent, giữ v1 compatibility.
3. Implement read-only projections, anomaly detector, queue/case timeline và tests deterministic.
4. Thêm preview/audit/replay/refund contracts; mọi write command mặc định disabled.
5. Hoàn thiện ops UI, metrics/runbooks, fault manifest và research-safe export.
6. Rerun deferred Phase 2/3 evidence trước canary write và Phase 4 closeout.
