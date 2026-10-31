# Plan 09 — Analytics học tập và FAQ Creator

**Trạng thái:** IMPLEMENTED · TECHNICAL ACCEPTANCE PASS · **Dependency:** 04, 07; doanh thu bundle sau 08

## Checklist implementation

- [x] Learning tổng hợp start/completion activity theo Content version (không dùng card views).
- [x] Dashboard mặc định 30 ngày, hỗ trợ 7/30/90; số learner start và complete có mẫu số rõ.
- [x] Top Content được học và Content có câu hỏi nhiều/chưa trả lời.
- [x] Group Q&A theo Content và tag/topic hiện có; chỉ query Q&A của Creator.
- [x] Creator chọn câu hỏi để soạn FAQ; FAQ công khai khác private note.
- [x] Payment doanh thu cung cấp qua API owner, không đọc chéo DB; bundle revenue chỉ sau Plan 08.
- [x] Không AI clustering, không dùng AI companion private conversations.

## Acceptance

- Số liệu khớp bounded development scenario và không rò dữ liệu giữa Creator.
- FAQ gắn đúng Content/version và không công khai khi chưa Creator xác nhận.

## Verification

- Learning analytics aggregation/permission tests, Course FAQ tests và Web dashboard checks.
- Ghi rõ chỉ technical development evidence; usefulness vẫn HUMAN VALIDATION PENDING.

## Bằng chứng runtime bổ sung — 2026-10-28

- Dashboard đã mở bằng role Creator, mặc định chọn 30 ngày và render empty state đúng. Content fixture đã archive trước lúc kiểm tra dashboard nên lượt này không xác nhận số liệu với activity thật.
- Chưa kiểm chứng aggregation có learner activity, các bộ lọc 7/30/90, phân quyền chéo Creator hoặc thao tác chọn câu hỏi và xuất bản FAQ qua browser.
- Browser đã chuyển filter 30 → 7 → 90 ngày; `aria-pressed` xác nhận 90 ngày được chọn, empty state vẫn ổn định. Đây chỉ xác nhận điều khiển/filter UI với dataset rỗng, không xác nhận aggregation có learner activity.
- Browser development 2026-10-28: dashboard Creator liệt kê đúng Content trả phí và version đang hoạt động; start/completion/Q&A đều 0 vì learner chưa sở hữu Content. Filter 7 và 90 ngày cập nhật `aria-pressed` và nội dung empty state. Chưa xác nhận aggregation bằng hoạt động học, cross-Creator isolation hoặc thao tác FAQ.
- Sau khi phát hiện `completeLesson` chưa phát event STARTED cho bài đọc hoàn thành không qua heartbeat, thêm regression test trước khi sửa. Test đỏ khi thiếu event, sau sửa `learning.controller.test.ts` PASS 67/67 và `learning-service` build PASS. Suite còn xác nhận role Student bị từ chối trước khi đọc dữ liệu và truy vấn analytics/Q&A lọc theo Content catalog của Creator.
- Browser development với learner Student: đăng ký Content ARTICLE miễn phí mới, mở lần đầu và nhấn Xong. Creator analytics hiển thị đúng version `3a5f3098…` với Bắt đầu = 1, Hoàn thành = 1; dashboard tổng ghi nhận 1 lượt bắt đầu. Đây là bounded technical evidence, không phải human/product validation.
- Fixture Content đã được ẩn khỏi marketplace qua Admin moderation sau khi xác minh; Student mở lại `/learn/{contentId}` vẫn thấy 1/1 bài, 100%, nên enrollment, tiến độ và event history được giữ. Fixture cũ hoàn thành trước bản sửa vẫn có hàng lịch sử Bắt đầu = 0, Hoàn thành = 1; không backfill hay thay đổi event lịch sử trong task này.
- Tại checkpoint trước E2E, unit/API boundary đã xác nhận truy vấn và ghi chú theo owner, còn browser acceptance cross-Creator và FAQ đang chờ. E2E follow-up bên dưới đã đóng các gap kỹ thuật này. HUMAN VALIDATION PENDING.
- Maintained Playwright E2E trên development PASS (1/1, 59.1 giây): learner tạo Q&A trên Content ARTICLE; dashboard owner hiển thị đúng câu hỏi/version và private note được giữ sau reload; Creator khác không thấy dữ liệu, API đọc note/FAQ chéo owner trả 403. Creator soạn FAQ từ câu hỏi, lưu draft qua UI, reload, ghim/publish; learner không thấy FAQ trước publish và đọc đúng FAQ gắn CourseVersion sau publish. FAQ chỉ hiện khi mở disclosure Hỏi đáp. Plan 09 đạt technical acceptance; usefulness và learning effectiveness vẫn HUMAN VALIDATION PENDING.
