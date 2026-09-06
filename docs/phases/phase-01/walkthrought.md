# Phase 1 Walkthrough — Containment và Product Truth

## 1. Mục tiêu đã hoàn thành

Phase 1 đưa platform về trạng thái an toàn và trung thực trước khi mở rộng Product Core ở Phase 2. Trọng tâm là đóng các đường leo thang quyền, bảo vệ nội dung trả phí/media, giữ payout ở chế độ an toàn, gỡ các UI/claim không có backend thật, và tạo gate CI có thể tái lập.

Tài liệu kế hoạch và acceptance chính thức: [README.md](./README.md).

## 2. Auth và phân quyền Instructor

### Vấn đề trước Phase 1

Student có thể tự nâng cấp thành Instructor qua UI hoặc endpoint cũ. Trạng thái `SUSPENDED` và `BANNED` chưa được kiểm tra đầy đủ khi login/refresh token.

### Thay đổi

- Retire đường self-upgrade ở Auth và Web; endpoint cũ trả lỗi forbidden thay vì thay đổi role.
- Chỉ còn hai grant path hợp lệ: phê duyệt `InstructorRequest` và admin override có `reason` cùng audit evidence.
- Login và refresh chỉ cho phép user có trạng thái `ACTIVE`.
- Khi tài khoản bị `SUSPENDED`/`BANNED`, refresh token/session bị revoke.

### Evidence

- `services/auth-service/src/auth/auth.service.test.ts`
- `services/auth-service/src/admin/admin.service.test.ts`
- Auth suite: 10 tests pass, build pass.

## 3. Entitlement cho curriculum và media

### Curriculum trả phí

Learning service kiểm tra enrollment/owner/admin trước khi lấy curriculum. Paid un-enrolled user bị chặn trước content fetch, vì vậy response deny không chứa curriculum hay URL media.

### Upload media

Media service thêm `CourseAttachmentAuthorizationService` để gọi internal API của Course/Learning bằng `x-internal-secret`, timeout hữu hạn và fail-closed. Upload intent chỉ thành công khi:

- Actor là course owner hoặc admin.
- `lessonId` thực sự thuộc `courseId` được gửi lên.
- Upload không gắn course/lesson được xếp `PRIVATE_DRAFT`.

### Đọc media

- Media có access class: `PUBLIC_CATALOG`, `COURSE_CONTENT`, `PRIVATE_DRAFT`.
- Course content không còn public GET qua Kong.
- Asset ID, lesson ID và local file delivery đều đi qua entitlement check.
- Provider URL không được trả như durable authorization cho course content.

### Evidence

- Learning suite: 28 tests pass.
- Media/upload suite: 50 tests pass, build pass.
- Migration Media được áp dụng thành công trên PostgreSQL Docker tạm và xác nhận enum/index.

## 4. Payout safe-off và allocation ownership

### Quyết định an toàn

`PAYOUT_CREATION_ENABLED` mặc định là `false`. Không payout nào được tạo cho đến khi môi trường vận hành có data-readiness approval riêng.

### Khi được enable

- `PayoutAllocation` giữ exact earning rows của payout.
- `earningId` là unique, ngăn cùng một earning thuộc hai payout.
- Reservation dùng conditional update/count verification để tránh cạnh tranh giữa request đồng thời.
- Approve/reject/paid chỉ thao tác trên allocation rows mà payout sở hữu.

### Evidence

- Payment suite: 24 tests pass, gồm concurrency/ownership cases.
- Migration Payment được áp dụng thành công trên PostgreSQL Docker tạm và xác nhận unique/index.

## 5. Product truth trên Web

Các bề mặt không có capability backend đã được retire khỏi navigation/action hiện hành:

- Community và Q&A action/component bị gỡ; legacy routes redirect về support hoặc route an toàn.
- AI chat/quiz/personalization copy và admin AI control bị gỡ.
- Certificate issuance/assessment promise bị gỡ. Certificate đã tồn tại vẫn được đọc read-only.
- Assessment module bị gỡ khỏi Learning runtime/build của Phase 1.
- Forgot-password UI không còn giả vờ gửi email; thay bằng đường dẫn hỗ trợ trung thực.
- Login/Register/Enroll giữ `returnTo` chỉ cho allowlisted internal destination; chống open redirect và encoded traversal.

## 6. Kong, topology và delivery

- `kong.yml` chỉ còn sáu backend service đang duy trì: Auth, Course, Learning, Payment, Media, Notification.
- Kong denial envelope có đủ `success`, `code`, `message`, `data`, `trace_id`.
- Có catch-all 404 envelope và các 401 denial route-local.
- Root README, env examples, production Compose và deployment script đã đồng bộ topology sáu service.
- The historical CI workflow reference is not present in the current tree; this walkthrough records the intended checks only. Use current package scripts and CI configuration when re-auditing.

## 7. Gateway smoke và migration verification

Lệnh sau không cần real secret hay port đã chạy sẵn:

```powershell
pnpm test:smoke
```

Script tạo Kong container với port động, dùng test secret, kiểm tra Gateway health, protected 401, fallback 401 và unknown-route 404, sau đó tự xoá container/config tạm.

Migration chỉ chạy trên PostgreSQL Docker tạm `nexedu-phase1-postgres`, với hai database `phase1_media` và `phase1_payment`. Không dùng production/shared database và container tạm đã được xoá sau khi xác nhận schema.

## 8. Command matrix đã pass

```powershell
pnpm test
pnpm build
pnpm prisma:generate:all
pnpm test:architecture
pnpm test:smoke
pnpm exec vitest run tests/architecture/return-intent.test.ts
```

Ngoài ra, Kong local/production render check và `git diff --check` đều pass. Web lint không có error; warning baseline còn tồn tại nhưng không tăng trong thay đổi Phase 1.

## 9. Giới hạn được giữ cho Phase 2+

- Không bật payout trên môi trường thật nếu chưa có approval/data reconciliation riêng.
- Không triển khai `CompletionDecision`, assessment lifecycle, certificate issuance/revoke hoặc Product Core schema mới.
- Existing provider URL từng lộ ra ngoài cần được rotate bằng operational runbook nếu có bằng chứng đã bị phát tán.
- Full six-service readiness smoke là bài kiểm tra release environment; Phase 1 chỉ cung cấp gateway smoke tự tái lập và CI gate.

## 10. Kết quả

Toàn bộ acceptance criteria trong Phase 1 README đã được đánh dấu hoàn thành. `docs/discovery` được giữ nguyên vì đây là historical baseline; walkthrough này và Phase README là record của execution/closeout.
