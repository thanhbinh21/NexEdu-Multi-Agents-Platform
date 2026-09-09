# Phase 16 R1 — Practical submission qua Web

**Ngày:** 2026-09-10  
**Environment:** Web → Kong → Learning Service → Neon development  
**Source:** `e3f91c0905a0efd3cb825c7606042eb71d45361d` + working tree  
**Database change:** `20260910090000_phase16_submission_idempotency` đã được apply và `prisma migrate status` báo up to date.

## Scenario

Learner fixture `phase7-student-free@example.test` mở dashboard với backend retry pack v4 đã pin, chọn task **Lập kế hoạch kiểm chứng retry behavior**, nhập câu trả lời và gửi qua UI.

| Check | Expected | Actual | Artifact |
|---|---|---|---|
| Task target | Journey mở đúng practical task | Đúng task, rubric `Verification plan` hiển thị | `.playwright-mcp/page-2026-09-09T19-21-58-162Z.yml` |
| Submit mutation | Web action gọi Learning qua Kong và tạo submission mới | Lần nộp tăng lên `3`, UI báo đã gửi | `.playwright-mcp/page-2026-09-09T19-22-32-880Z.yml` |
| Server idempotency | Request mới bắt buộc header hợp lệ; retry cùng key trả record cũ | Controller test `17/17` pass, gồm replay không gọi `create` lần hai | `services/learning-service/test/foundation/foundation.controller.test.ts` |
| Input/error state | Nội dung không mất và busy reset sau lỗi | `try/catch/finally` hiện hữu; UI giữ input khi request thất bại | `apps/web-client/src/components/learning/learning-foundation-panel.tsx` |

## Runtime correction

Lần thử đầu sau migration bị process Learning giữ Prisma client cũ và trả `Unknown argument submissionIdempotencyKey`. Process đã được restart, compile không lỗi và cùng scenario chạy lại thành công. Không đổi schema để che lỗi và không xóa submission cũ.

## Giới hạn

- Chưa có browser artifact mô phỏng network timeout sau khi server đã commit để chứng minh replay cùng key qua Web; proof hiện tại là controller test + implementation contract.
- Practical review/correction, cross-role isolation, revoked access và full accessibility matrix vẫn thuộc R1/R3/R5 mở.
- Submission development này là fixture activity, không phải learning-effectiveness evidence.

