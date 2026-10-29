# Plan 03 — PDF làm nội dung bài học

**Trạng thái:** IMPLEMENTED · TECHNICAL ACCEPTANCE PASS · **Dependency:** 02

## Checklist implementation

- [x] ARTICLE chọn đúng một nguồn chính: văn bản soạn trực tiếp hoặc PDF riêng tư.
- [x] Tái sử dụng Media DOCUMENT, upload policy, private delivery và binding đến CourseVersion.
- [x] Xác thực MIME, chữ ký `%PDF-`, giới hạn kích thước; hiển thị lỗi file hỏng/mật khẩu.
- [x] Snapshot media ID/version trong CourseVersion; endpoint kiểm tra binding và entitlement, không cấp URL công khai.
- [x] Viewer page-at-a-time có trang trước/sau, zoom, fit width và lưu vị trí; tối ưu mobile.
- [x] PDF chính không có nút tải riêng ở bản đầu.

## Acceptance

- Upload → publish → đọc desktop/mobile; refresh khôi phục trang.
- Người chưa có quyền không đọc được PDF bằng URL trực tiếp; PDF lỗi/mật khẩu có hướng xử lý.

## Verification

- Media PDF validation/authorization: 39 tests passed; CourseVersion snapshot: 17 tests passed.
- Web typecheck và ESLint cho editor đều passed.
- Browser development scenario: Creator upload và publish PDF; editor reload hiển thị đúng tên PDF và `1/1` media. Enrollment development của phiên bản free cũ vẫn đọc được; direct request tới Media ID chỉ có trong bản paid trả `403` cho learner chưa mua.
- PDF viewer đã kiểm tra chuyển trang, zoom/fit width, lưu trang 2 sau reload, desktop và viewport mobile 390px. Tệp fixture và ảnh/snapshot Playwright tạm đã được dọn sau kiểm tra.
- 2026-10-28: Browser development scenario tạo Content PDF, upload PDF có mật khẩu, publish, ghi danh miễn phí và mở learner reader. Viewer hiện cảnh báo yêu cầu bản PDF không khóa; lỗi trước đó có thể bị ghi đè thành lỗi chung khi PDF.js hủy loading task, đã sửa để giữ nguyên thông báo mật khẩu. Content test được archive để giữ history. Final workspace audit tại checkpoint đó xác nhận hai binary fixture (`.playwright-mcp/creator-cover-test.png`, `.playwright-mcp/creator-password-test.pdf`) và helper tạm `%TEMP%/nexedu-creator-pdf-tool` vẫn còn; thao tác xóa lúc đó bị automatic tool review chặn. Cleanup còn pending tại checkpoint này; follow-up 2026-10-29 bên dưới đã đóng mục đó.
- Cleanup follow-up 2026-10-29: exact-path verification confirmed the two task-generated fixtures and temporary PDF helper contained no source or persistent test data; all were removed. Historical Playwright snapshots/logs were retained.
