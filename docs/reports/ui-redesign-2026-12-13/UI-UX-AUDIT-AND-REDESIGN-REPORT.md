# Báo cáo Audit & Redesign UI/UX NexEdu (`binhdevk4`)

**Ngày thực hiện:** 13/12/2026  
**Phạm vi:** Public Pages (Homepage `/`, Contribute `/contribute` & `/contribute/status`), Shared Shell & Design Primitives, và Learner Workspace (6 trang: Tổng quan, Lộ trình của tôi, Khóa học của tôi, Hỏi đáp bài học, Đơn hàng, Hỗ trợ nền tảng).  
**Giới hạn phạm vi:** Chỉ thay đổi presentation layer (`apps/web-client`). Không thay đổi business logic, API contracts, database schemas, auth/role permissions, hay công việc song song của Creator Studio / Certificates / Learning Path Completion.

---

## 1. Kết quả Audit UI/UX hiện trạng

Qua kiểm tra mã nguồn và ảnh chụp thực tế trước cải tiến (`before/`):

1. **Không gian Learner Workspace bị bó hẹp ở giữa màn hình:** Vùng `<main>` dùng `max-width` hẹp, khoảng trắng hai bên lớn trên màn hình `1440px+`, khiến danh sách roadmap, khóa học, đơn hàng và hỗ trợ bị dồn thành các khối dọc dày đặc.
2. **Card lồng card và hiệu ứng kính mờ/gradient dàn trải:** Nhiều bề mặt lạm dụng `.glass-panel` mờ, đổ bóng lớn và tiêu đề chữ in hoa toàn bộ (`uppercase tracking-wider`), làm giảm tương phản đọc và tạo cảm giác giống dashboard template đại trà.
3. **Bố cục chưa phân tách theo mục đích trang:**
   - `/dashboard` có lối tắt trùng lặp (CV/JD ở nhiều nơi), các khối thiếu phân tầng chính – phụ.
   - `/my-roadmaps` đặt 2 thẻ thống kê khổng lồ chiếm trọn phần đầu trang trước khi thấy lộ trình.
   - `/dashboard/courses` hiển thị dạng hàng dọc hẹp, chưa tận dụng lưới ngang và chế độ xem chi tiết 2 cột.
   - `/dashboard/qa` và `/dashboard/orders` dùng nhiều card lồng nhau thay vì danh sách phẳng / bảng dữ liệu chuẩn.
   - `/dashboard/support` dàn trải dọc giữa danh sách ticket, hội thoại và form tạo mới.
4. **Homepage và Contribute thiếu bản sắc kiến trúc tri thức NexEdu:**
   - Homepage dùng nhiều khối trang trí đồng dạng thay vì thể hiện cấu trúc **Role → Topic → Resources + NexEdu AI** có dẫn chứng nguồn.
   - Contribute gom form dài vào một cột hẹp thiếu thanh hướng dẫn điều kiện và tiến trình đồng hành.
5. **Lỗi hiển thị thực tế khi kiểm thử responsive:** Trên mobile `375x812`, quy tắc `padding` không nằm trong `@layer` của `.learner-workspace-main` ghi đè `pt-14`, làm nút `Menu học tập` cố định che lên breadcrumb đầu trang.

---

## 2. Các cải tiến đã triển khai

### 2.1. Design System & Shared Shell
- **`apps/web-client/src/app/globals.css`**: Bổ sung hệ bề mặt sạch `.workspace-surface`, `.surface-card`, `.surface-card-interactive`, mở rộng `.learner-workspace-main` lên `max-width: 1720px`, và sửa `padding-top: 3.75rem` cho `<768px` (trở về `1.5rem` từ `md`) để nút `Menu học tập` không chồng lên breadcrumb trên mobile. Giữ nguyên các class `.glass-*` và `.workspace-page*` cũ cho những route Admin/Auth/Creator ngoài phạm vi.
- **`apps/web-client/src/components/layout/AppShell.tsx`**, **`shared-navbar.tsx`**, **`shared-footer.tsx`**: Chuyển header/footer sang nền trắng rõ nét với đường viền mảnh `border-slate-200/85`, hỗ trợ `fullWidth` cho Workspace và căn `1400px` cho discovery pages; giữ nguyên toàn bộ nhãn điều hướng và test contract (`Trợ lý AI`, `NexEdu AI`).
- **`apps/web-client/src/components/dashboard/dashboard-nav.tsx`**, **`learner-workspace-shell.tsx`**, **`dashboard-breadcrumb.tsx`**: Nhóm điều hướng sidebar thành `Học tập` và `Quản lý`, bổ sung thanh nhấn Cobalt bên trái cho mục active, hiển thị vai trò dạng sentence case ở footer sidebar, giữ nguyên hoàn toàn mục `Chứng chỉ của tôi` của luồng song song, và đổi nhãn gốc breadcrumb sang `Không gian học tập`.
- **UI Primitives (`page-header.tsx`, `metric-card.tsx`, `empty-state.tsx`, `status-badge.tsx`, `button.tsx`, `table.tsx`)**: Chuẩn hóa bề mặt trắng phẳng sắc nét, font số `tabular-nums`, tiêu đề sentence case, và khoảng thở thống nhất.

### 2.2. Public Pages
- **Homepage (`src/app/(public)/page.tsx`, `home-page.css`, `roadmap-discovery-tabs.tsx`)**:
  - Giữ nguyên khối Hero hệ sinh thái NexEdu ban đầu (dải tech icons + sơ đồ quỹ đạo `LearningEcosystem` 4 node `Lộ trình / Kiến thức / Creator / NexEdu AI`) theo phản hồi nghiệm thu của PO.
  - Thiết kế lại các băng tầng phía dưới theo cấu trúc xen kẽ sáng/xanh nhạt (`bg-white` / `bg-[#F5F8FD]`), làm nổi bật luồng **3 tầng tri thức**, spotlight **NexEdu AI** gắn ngữ cảnh (`@Transactional`), băng **Creator Paths + /contribute**, thanh **4 bước** nằm ngang và **dải minh bạch**.
- **Contribute (`src/app/(creator)/contribute/page.tsx`, `BecomeInstructorForm.tsx`, `CreatorApplicationStatusPage.tsx`)**:
  - Mở rộng lên `max-w-[1360px]` với bố cục 2 cột có rail hướng dẫn/điều kiện bám dính bên trái (`sticky`) và biểu mẫu đánh số `01`–`04` bên phải.
  - Làm rõ vùng tải minh chứng nét đứt và mở rộng trang `/contribute/status` lên `max-w-4xl`.

### 2.3. Learner Workspace (6 trang)
1. **Tổng quan (`/dashboard`)**: Chuyển sang bố cục bất đối xứng 2 cột (`xl:grid-cols-[minmax(0,1fr)_360px]`), gom `Lộ trình của tôi` và `Công cụ & lối tắt` vào rail bên phải, loại bỏ lối tắt CV/JD trùng lặp, và hiển thị card `Đọc tiếp từ vị trí gần nhất` theo dạng ngang khi chỉ có 1 lộ trình.
2. **Lộ trình của tôi (`/my-roadmaps`)**: Đưa số liệu thống kê `đã lưu / đang đọc` vào cùng thanh công cụ lọc/tìm kiếm, mở rộng lưới card 3 cột (`GROUP_PAGE_SIZE = 6`), rút gọn chân card một hàng gọn (`Học tiếp ->`, `Sơ đồ`, icon đổi tên và lưu trữ).
3. **Khóa học của tôi (`/dashboard/courses`)**: Mở rộng danh sách lộ trình theo lưới 3–4 cột rõ ràng; khi chọn xem chi tiết lộ trình sẽ chuyển sang bố cục 2 cột chia đôi (thông tin tổng quan bên trái, danh sách bài học tuần tự bên phải). Giữ nguyên phần vỏ tab từ luồng song song.
4. **Hỏi đáp bài học (`/dashboard/qa`)**: Gom bộ lọc trạng thái thành một thanh công cụ sạch cùng 3 thẻ tóm tắt và danh sách thread phẳng phân tách bằng hairline, tránh card lồng card.
5. **Đơn hàng (`/dashboard/orders`)**: Hiển thị hàng 5 chỉ số thanh toán gọn bên trên bảng `<Table>` toàn chiều rộng trên `lg+` (vẫn chuyển sang danh sách dọc trên màn hình nhỏ `<lg`).
6. **Hỗ trợ nền tảng (`/dashboard/support`)**: Bố cục helpdesk 2 vùng: khu vực master-detail danh sách ticket + hội thoại bên trái và biểu mẫu `Tạo yêu cầu mới` một cột cố định bên phải.

---

## 3. Đối chiếu ảnh Before / After

Tất cả ảnh chụp lưu tại `docs/reports/ui-redesign-2026-12-13/`:

| Màn hình | Before | After | Ghi chú kiểm tra thực tế (Playwright) |
| :--- | :--- | :--- | :--- |
| Homepage (Desktop 1440px) | [before/home.png](before/home.png) | [after/home.png](after/home.png) | Khôi phục Hero hệ sinh thái NexEdu gốc kết hợp các băng tầng mới bên dưới, 0 lỗi console/hydration. |
| Homepage (Mobile 375px) | — | [after/home-mobile.png](after/home-mobile.png) | Chụp toàn trang từ đầu đến footer ở `375×812`, `scrollWidth === 375`, không tràn ngang. |
| Contribute | [before/contribute.png](before/contribute.png) | [after/contribute.png](after/contribute.png) | Bố cục 2 cột guided form hiển thị đầy đủ, 0 lỗi hydration. |
| Tổng quan (`/dashboard`) | [before/dashboard.png](before/dashboard.png) | [after/dashboard.png](after/dashboard.png) | Đã đăng nhập tài khoản học viên (`Nguyễn Minh Anh`), card đơn nằm ngang gọn gàng, rail phải cân đối. |
| Tổng quan (Mobile 375px) | — | [after/dashboard-mobile.png](after/dashboard-mobile.png) | `scrollWidth === 375`, `Menu học tập` mở drawer thành công, không che breadcrumb. |
| Lộ trình của tôi | [before/my-roadmaps.png](before/my-roadmaps.png) | [after/my-roadmaps.png](after/my-roadmaps.png) | Lưới 3 cột + thanh lọc có thống kê nội tuyến; chân card hiển thị trọn vẹn `Học tiếp ->`, `Sơ đồ`, icon hành động. |
| Khóa học (Lưới & Chi tiết) | [before/courses.png](before/courses.png) | [after/courses.png](after/courses.png) · [after/courses-detail.png](after/courses-detail.png) | Lưới card 3–4 cột và chế độ split 2 cột chi tiết 12 nội dung hiển thị rõ ràng. |
| Hỏi đáp bài học | [before/qa.png](before/qa.png) | [after/qa.png](after/qa.png) | *Ghi chú trung thực:* `before/qa.png` chụp ở trạng thái spinner tải phiên đăng nhập ban đầu; `after/qa.png` đã ổn định phiên và kiểm chứng thanh lọc, 3 metric cards cùng trạng thái fallback lỗi thân thiện (endpoint Q&A trả về thông báo thay đổi trạng thái). |
| Đơn hàng | [before/orders.png](before/orders.png) | [after/orders.png](after/orders.png) | 5 metric cards và bảng 5 đơn hàng thực tế (`79.000 ₫`, `399.000 ₫`) hiển thị thẳng hàng, không cắt chữ. |
| Hỗ trợ nền tảng | [before/support.png](before/support.png) | [after/support.png](after/support.png) | *Ghi chú trung thực:* `before/support.png` chụp lúc backend chưa bật ở lượt đầu; `after/support.png` chụp đầy đủ 3 metrics, master-detail ticket Git với phản hồi Admin và form tạo mới bên phải. |

---

## 4. Kết quả kiểm thử & Build (sau chỉnh sửa cuối cùng)

1. **Vitest (Targeted 7 suites liên quan UI/UX):**
   - `home-learning-cta.test.tsx`: **1/1 passed**
   - `roadmap-discovery-tabs.test.tsx`: **3/3 passed**
   - `personal-roadmap-continue.test.tsx`: **4/4 passed**
   - `roadmap-continue-learning.test.tsx`: **4/4 passed**
   - `personal-roadmap-list.test.ts`: **9/9 passed**
   - `shared-navbar.test.ts`: **3/3 passed**
   - `courses/page.test.tsx`: **6/6 passed**
   - **Tổng cộng: 7/7 files, 30/30 tests passed.**
2. **ESLint (`eslint` trên 30 file TS/TSX đã sửa/tạo mới):** **0 errors**, 20 warnings (cảnh báo unused import/hook có sẵn).
3. **Production Build + TypeScript (`pnpm --filter web-client build`):**
   - Compiled successfully (`4.5s`)
   - `Finished TypeScript` (`5.4s`, 0 lỗi kiểu)
   - `Generating static pages` (`90/90`, exit code `0`).
4. **Kiểm tra trình duyệt thực tế (Playwright MCP):**
   - Đã kiểm tra desktop `1440x900` và mobile `375x812`, xác nhận không lỗi hydration và `scrollWidth === innerWidth` (`375`).
   - Lưu ý môi trường dev cục bộ: `ai-service` (port `3007`) không khởi chạy trong phiên kiểm thử nên log console có 1–2 lỗi `503` kỳ vọng từ `/api/learning-research/tasks` và `/api/learning-operator/capabilities`.
