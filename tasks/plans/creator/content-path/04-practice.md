# Plan 04 — Thực hành và trạng thái tự kiểm tra

**Trạng thái:** IMPLEMENTED · TECHNICAL ACCEPTANCE PASS · **Dependency:** 02

## Checklist implementation

- [x] Creator thêm/sắp xếp practice gồm đề bài, tiêu chí, starter files, gợi ý và lời giải.
- [x] Validate giới hạn kích thước/nội dung; lời giải không nằm trong response mặc định.
- [x] Đưa practice vào CourseVersion snapshot; không sửa snapshot cũ.
- [x] Learning lưu learner self-check theo enrollment, lesson version và practice ID.
- [x] Tách trạng thái học bài khỏi tự kiểm tra; self-check không tạo điểm, mastery hay certificate.
- [x] Cho learner mở lời giải theo chủ động và lưu trạng thái hoàn thành/reset hợp lệ.

## Acceptance

- Draft CRUD và reload bảo toàn thứ tự; learner cũ tiếp tục practice snapshot cũ.
- Phiên bản Content mới không sửa dữ liệu practice hoặc tự chuyển trạng thái phiên bản cũ.
- Không có submission, grading hay mastery side effect.

## Verification

- Focused shared contract, Course version và Learning state tests; migration Learning additive.
- Browser Creator editor và learner self-check qua development account.

## Bằng chứng runtime bổ sung — 2026-10-28

- Qua Creator UI đã lưu/reload practice cùng Content ARTICLE. Student development mở đề bài và tiêu chí, lời giải được ẩn đến khi chủ động yêu cầu; tự kiểm tra và hoàn thành được lưu qua refresh.
- Bổ sung regression Learning với `activeVersionId` là phiên bản 2 trong khi enrollment learner vẫn ghim phiên bản 1; response tiếp tục trả practice/state của phiên bản 1 và gọi Course owner bằng version ID đã ghim. `learning.controller.test.ts`: 65/65 passed.
