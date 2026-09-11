# Phase 12 — Retrieval capability

**Status:** `IMPLEMENTED — RUNTIME ACCEPTED (CLEANUP PENDING)`  
**Date opened:** 2026-09-07  
**Detailed plan:** [`PLAN.md`](./PLAN.md)  
**Walkthrough:** [`WALKTHROUGH.md`](./WALKTHROUGH.md)

## Implemented slice

- `SpacedReviewItem` có purpose rõ ràng và scheduler mặc định `fixed-v2`; legacy `fixed-v1` vẫn được giữ.
- `SpacedReviewAttempt` lưu purpose, item version, scheduler version, grader version và attempt type.
- Server grading dùng deterministic normalized matching; browser không gửi correctness.
- Scheduler `fixed-v2` dùng interval 1/3/7/14 ngày; delayed recall/outcome không reschedule như training.
- Review request bắt buộc idempotency key; replay không tạo attempt trùng.
- API trả grading feedback và next due mà không expose `expectedAnswer`.
- Learner UI hiển thị purpose, policy, correctness, attempt type và lịch tiếp theo.

## Verification hiện có

- Retrieval policy tests: **9/9 passed**.
- Foundation controller + retrieval policy tests: **25/25 passed**.
- Learning Service build: đạt.
- Prisma validate/generate: đạt.
- Web Client typecheck và ESLint các file thay đổi: đạt.

## Runtime evidence trên Neon

- Prisma status trước migration: bốn migration Learning pending theo đúng thứ tự Phase 7.2 → 10 → 11 → 12.
- `prisma migrate deploy`: cả bốn migration đã apply thành công trên Learning Neon database.
- Prisma status sau migration: `Database schema is up to date!`.
- Kong → Learning `/learning/health`: `200`.
- Kong → protected retrieval queue: `200` với JWT gateway headers.
- Runtime fixture `TRAINING`: queue trả item, server grading trả `isCorrect=true`, `serverGraded=true`, `graderVersion=deterministic-v1`, `schedulerVersion=fixed-v2`, và không trả `expectedAnswer`.
- Replay cùng idempotency key trả `replayed=true`; query Neon xác nhận một attempt duy nhất với purpose/item/scheduler/grader provenance.
- Sau submit item không còn trong due queue.

## Gate và residual

Phase 12 đã đạt runtime exit gate qua Neon. Docker compose chỉ cung cấp Kafka/Kong; Learning database tiếp tục dùng Neon theo cấu hình hiện hành. Một runtime fixture đã được tạo để kiểm tra flow và cần được dọn bằng thao tác database có scope chính xác trước khi đánh dấu closeout hoàn toàn.

F6 đã có technical/runtime evidence; Phase 13 nhận retrieval attempts để diễn giải knowledge state. Fixture cleanup là residual vận hành, không thay đổi kết quả capability.

Phase 12 không claim retention lift, FSRS superiority, optimal schedule, mastery validity, learning effectiveness hoặc AI value.
