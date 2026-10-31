# Plan 01 — Contract và tương thích lịch sử

**Trạng thái:** IMPLEMENTED · TECHNICAL ACCEPTANCE PASS · **Dependency:** không

## Checklist implementation

- [x] Ghi product amendment Content–Lộ trình vào `docs/roadmap/MASTER-PRODUCT-PLAN.md`.
- [x] Định nghĩa shared Content schema: đúng một lesson VIDEO hoặc ARTICLE (TEXT/PDF), giá, practice có thứ tự và bundle manifest/line.
- [x] Cho Creator resource kind nhận diện `CONTENT` mà không đổi `SKILL`, `COURSE` hoặc resource lịch sử.
- [x] Đối chiếu stable lesson keys thực tế với parser/schema version; chốt snapshot/content format mà không làm rơi draft metadata.
- [x] Ghi baseline legacy route, CourseVersion, Enrollment/order, progress, certificate và Path document bằng regression hiện có.
- [x] Chốt invariant: một bài học chính; section/chapter nội bộ chỉ là storage compatibility, không phải khái niệm authoring.

## Acceptance

- Contract cấm cấu trúc ngoài phạm vi, phân biệt Content mới và dữ liệu cũ, giữ revision/version bất biến.
- Existing Course/Skill/Path/order/access/progress/certificate API và test không đổi nghĩa.

## Verification

- Chạy focused shared-types contract tests và `@lms/types` build.
- Chạy tests Course versioning và Creator Path legacy; lưu kết quả trong handoff cuối, không tạo artifact tạm.

### Bổ sung kiểm chứng 2026-10-28

- CourseVersion snapshot test xác nhận parser chấp nhận draft key khác nguồn, nhưng snapshot publish chuẩn hóa về `lesson:<Course lesson id>`; PDF, filename, practice prompt/criteria/hint/solution/order được giữ trong version. Course title/description/price vẫn lấy từ metadata Course hiệu lực tại thời điểm publish.
- Shared contract: `creator-content.test.ts` PASS (5/5); Course versioning PASS (17/17); Course publish controller PASS (30/30); Creator Path service/controller PASS (13/13).
- Regression lịch sử: Learning enrollment/progress PASS (21/21), completion/certificate PASS (11/11), legacy Payment order/routes PASS (32/32), Creator Path order contract PASS (4/4), roadmap catalog validation/availability PASS (17/17).
- Đây là focused owner-test evidence; Plan 10 tiếp tục kiểm tra các journey tích hợp legacy còn lại riêng.

### Regression rerun — 2026-10-28

- Course versioning và Creator Path service/controller: 34/34 PASS.
- Learning enrollment/progress/completion/refund: 84/84 PASS; purchased library theo pinned CourseVersion: `my-enrollments.test.ts` 4/4 PASS.
- Payment legacy routes/webhook/refund: 46/46 PASS.
- Đây vẫn là owner-level test evidence. Plan 10 bổ sung browser/runtime legacy journey; các pending-order/refund/deep-link cases còn mở tại Plan 10 không đổi nghĩa của contract và được theo dõi ở plan tích hợp.
