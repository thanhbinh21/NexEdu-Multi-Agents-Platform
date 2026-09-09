# Phase 19 — Engineering evaluation trên development fixtures

## Mục tiêu

Đánh giá tái lập các contract kỹ thuật của NexEdu trên dataset và scenario manifest đã freeze sau Phase 18. Phase này không tuyển người, không ước lượng retention và không gọi fixture metric là learning effectiveness.

## Phạm vi

- Domain correctness: evidence theo criterion, delayed verification, path prerequisite và next action.
- Role isolation: Learner, Creator và Admin không vượt boundary.
- Recovery: retry/idempotency, stale context, correction, revoked access và version change.
- Measurement: capture lặp lại, hash, cutoff, missingness và outcome purpose.
- Performance: latency/request count trong cùng environment và content fingerprint.

## Technical approach

Scenario matrix là JSON versioned, được server/runner đọc; expected result phải được viết trước khi chạy. `evaluateEngineeringScenarios()` trong `@lms/types` chỉ kiểm tra expected/actual và artifact reference. Prisma/Neon, Kong, NestJS, Next.js, Vitest và Playwright là stack hiện hữu. Không thêm AI, graph database, workflow engine hoặc analytics platform.

## Trình tự

1. Freeze source revision, content fingerprint, policy version và scenario manifest.
2. Chạy focused policy/service tests.
3. Chạy Web → Kong → owner service trên bốn pack và ba role.
4. Capture sanitized measurement bundle rồi verify hash/replay.
5. Chạy evaluator; mọi mismatch quay về owner, không sửa expected để làm pass.
6. Viết walkthrough, evidence index, limitation và product decision.

## Exit gate

Chỉ `PROMOTE_DEV_BASELINE` khi mọi scenario bắt buộc có artifact và actual khớp expected. Nếu thiếu artifact là `HOLD`; nếu hành vi sai là `REVISE`. `humanLearningEffectiveness` luôn là `NOT_EVALUATED`.
