# Phase 18 — Authenticated access recovery evidence (2026-09-10)

## Phạm vi

Đây là browser evidence cho một nhánh của R5: Admin thu hồi entitlement bằng bounded support command có idempotency và learner nhận được trạng thái không còn quyền truy cập qua UI. Không sử dụng SQL trực tiếp và không thay đổi dữ liệu production.

## Thực thi

- Test: `tests/e2e/phase18-acceptance.spec.ts`
- Command:

```text
pnpm exec playwright test tests/e2e/phase18-acceptance.spec.ts --config=tests/e2e/playwright.config.ts --workers=1 --reporter=line
```

- Result: **5 passed (24.4s)**
- Route: Web → Kong (`localhost:8000`) → Auth/Course/Learning → Neon development.
- Fixture identity: `phase7-pilot-student-free`; Admin: `phase7-admin@example.test`.

## Scenario đã chứng minh

1. Learner đăng nhập và truy cập course development có title Backend Retry.
2. Nếu chưa có entitlement, test ghi danh free qua learning API để chuẩn bị fixture.
3. Admin gọi `POST /learning/api/admin/support/revoke-enrollment` với reason và idempotency key; command trả `REVOKED` hoặc replay hợp lệ `ALREADY_REVOKED`.
4. Learner đăng nhập lại, mở `/learn/:courseId`; UI hiển thị thông báo không thể tải/không còn quyền học thay vì render nội dung hoặc bypass access.
5. Các scenario heartbeat, reviewer authorization, forged goal context và responsive surface vẫn pass trong cùng suite.

## Giới hạn

Evidence này đóng nhánh **revoked-access recovery**. Nó chưa đóng toàn bộ R5 authenticated matrix: offline mutation/double-submit, correction/conflict, stale goal response, published-version change và full WCAG/manual keyboard review vẫn cần artifact riêng. Vì vậy Phase 19 evaluator chỉ được nâng scenario tương ứng khi các nhánh còn lại có bằng chứng độc lập.

## Code boundary

- `LearningController` dùng AdminGuard, trusted actor từ gateway, reason bắt buộc và `SupportActionAudit` append-only.
- Replay cùng idempotency key trả kết quả cũ, không tạo audit/đột biến thứ hai.
- Learner route tiếp tục kiểm tra enrollment tại Learning Service; không dùng UI state để quyết định access.
