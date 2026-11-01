# Plan 02 — Creator tạo và xuất bản Content video/bài đọc

**Trạng thái:** IMPLEMENTED · TECHNICAL ACCEPTANCE PASS · **Dependency:** 01

## Checklist implementation

- [x] Thêm danh sách, tạo và editor Content tách khỏi navigation Course/Skill.
- [x] Hỗ trợ chọn VIDEO hoặc ARTICLE, metadata cơ bản và giá miễn phí/trả phí.
- [x] Tái sử dụng Course/CourseVersion, upload video, lesson editor, draft revision và publish command hiện có.
- [x] Chặn chỉnh sửa nội dung published tại chỗ; sửa đổi tạo phiên bản mới qua flow chuẩn.
- [x] Chỉ cho Creator đủ điều kiện tạo và tự publish sau readiness; request idempotent.
- [x] Xử lý transcript/metadata tùy chọn theo quota và lời gọi chủ động hiện có.
- [x] Browser kiểm tra stale revision conflict: không ghi đè server; local text được giữ và có lựa chọn khôi phục.
- [x] Kiểm tra lỗi upload server-side/retry sau validation file và xác nhận draft không mất.
- [x] Rà soát không lộ authoring-only fields ra Course legacy API.

## Acceptance

- VIDEO và ARTICLE đi qua create → save → reload → preview → publish.
- Reload không mất format/draft; duplicate command replay; stale revision báo conflict có thể phục hồi.
- Course/Skill lịch sử tiếp tục mở và publish theo flow cũ; Plan 10 chuyển hướng luồng tạo mới sang Content.

## Verification

- Focused Course controller/version tests, action tests, Course build, Web typecheck/build.
- Browser: create hai format bằng development Creator, verify preview/publish; giữ rõ nhãn technical evidence.

## Bằng chứng runtime bổ sung — 2026-10-28

- Creator development đã tạo Content ARTICLE miễn phí, lưu và reload nội dung, mở preview (route preview riêng cho Content đã được bổ sung sau khi phát hiện 404), đạt readiness 6/6 và publish thành công.
- Creator development tạo Content VIDEO miễn phí, chọn JavaScript/Beginner/vi, nhập mô tả và cover, tải video MP4 development, reload step Nội dung để xác nhận media còn gắn, mở Preview (6/6 điều kiện), readiness Publisher (1 lesson, 0 assessment), rồi publish thành công. Lượt này không gọi AI provider và không tạo transcript; UI xác nhận transcript là tùy chọn, publish vẫn qua khi thiếu transcript.
- Preview ban đầu báo 5/6 và thiếu nguồn video dù Publisher readiness đã PASS. Nguyên nhân: draft VIDEO chưa có `creatorContentDocument` trước publish, trong khi checklist chỉ đọc document snapshot. Đã sửa preview dùng đúng media của primary lesson khi document chưa được tạo; có regression cho upload video, YouTube URL, Article TEXT/PDF. Sau sửa, browser preview hiện 6/6 và chỉ thông báo phát video đầy đủ trong reader sau publish.
- Xác minh API: public `GET /api/courses/:slug` chỉ trả projection public, không có `authoringDraft`, `creatorContentDocument` hoặc body lesson; kiểm tra đã thêm vào regression hiện có. Creator Course/Skill legacy create/publish vẫn được bảo vệ trong `course-publish-controller.test.ts`.
- Checks: `course-publish-controller.test.ts` PASS (30/30); Course draft-revision/authoring workflow PASS (12/12); transcription database quota/replay/stale/authorization PASS (9/9); transcription contract PASS (5/5); Web preview regression PASS (4/4); Web TypeScript và ESLint scoped PASS.
- Browser development nhập một PDF sai loại (`README.md`): UI từ chối với thông báo PDF hợp lệ/tối đa 100 MiB; mô tả và cover đã lưu vẫn hiện khi quay lại bước chi tiết. Mở cùng draft ở hai tab, lưu revision A trước rồi lưu revision B từ revision cũ: server báo `DRAFT_REVISION_CONFLICT`, không ghi đè, nội dung B còn trong editor và có lựa chọn khôi phục bản local hoặc tải revision mới nhất.
- Browser development chọn file PDF hợp lệ, mô phỏng PUT upload trả 503 tại Media endpoint: editor báo “Tải PDF thất bại. Bản nháp hiện tại vẫn được giữ.” Sau đó bỏ mô phỏng, retry cùng file và upload/confirm/gắn PDF thành công. Tên, mô tả và ảnh bìa vẫn còn sau lỗi; draft scenario được xóa qua Course owner API sau kiểm tra.
- Plan 02 **TECHNICAL ACCEPTANCE PASS**; không gọi AI provider hoặc thanh toán thật trong scenario này.
