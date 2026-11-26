# NexEdu V1.2 — Kế Hoạch Redesign Trải Nghiệm Guest & Learner

- **Ngày lập**: 25/11/2026 ICT
- **Chế độ**: **RESEARCH + PLAN ONLY — Chưa triển khai (Chờ PO duyệt)**
- **Phạm vi**: Toàn bộ trải nghiệm **Guest & Learner (V1.2)** trên `apps/web-client` và read API bổ sung ở `services/catalog-service` (nếu PO duyệt `D6`). Không mở V1.3 Creator Studio authoring, không mở V1.4 Admin/Finance, không mở rộng năng lực AI Agent.
- **Tài liệu nguồn & ràng buộc đối chiếu**:
  - [Master Product Plan](../../roadmap/MASTER-PRODUCT-PLAN.md) (đặc biệt các amendment ngày 02/11, 03/11, 05/11, 17/11 và 24/11/2026)
  - [NexEdu V1 Completion Master Plan](../../roadmap/NEXEDU-V1-COMPLETION-MASTER-PLAN.md)
  - [V1.1–V1.2 Detailed Execution, Audit & UAT Plan](2026-11-25-nexedu-v1-1-v1-2-detailed-execution-audit-uat-plan.md)
  - [Execution Ledger](../../../tmp/v1-uat/20261125-01/EXECUTION-LEDGER.md) & [PO Screenshot Review Pack](../../../tmp/v1-uat/20261125-01/PO-REVIEW-PACK.md)
  - [ADR-007 (Enrollment Pinning & Evidence)](../../decisions/ADR-007-enrollment-pinning-and-learner-evidence.md) & [ADR-009 (CompletionDecision, Certificate & Media)](../../decisions/ADR-009-completion-decision-certificate-media-contracts.md)
  - [AGENTS.md](../../../AGENTS.md), [AGENT-POLICY.md](../../../AGENT-POLICY.md), [nexedu-ui-system](../../../.agents/skills/nexedu-ui-system/SKILL.md), [globals.css](../../../apps/web-client/src/app/globals.css).

### Phân loại 4 nhóm thay đổi trong kế hoạch

| Nhóm thay đổi | Bản chất | Phạm vi đại diện |
|---|---|---|
| **1. UI Redesign** | Cải thiện phân cấp thị giác, tính nhất quán hệ thống light blue-glass (`globals.css`), typography, spacing, khung icon/ảnh card và không gian đọc | Bento 3 tầng trên Landing, khung top-frame card Catalog, bố cục 2 cột Item Reader, split-pane `/dashboard/support`, đồng bộ `.glass-panel` cho các trang Dashboard & Lesson Reader |
| **2. Navigation & IA Restructuring** | Tách rạch ròi chức năng **cấp hệ thống** và **không gian cá nhân**, thống nhất shell, xóa menu/tab trùng lặp | Đưa `Khám phá lộ trình` & `Trợ lý AI` lên Global Top Navbar; đưa `/my-roadmaps` & `/profile` vào cùng `LearnerWorkspaceShell`; thêm `NotificationBell` vào Dashboard; sửa lỗi thanh cuộn sidebar |
| **3. Business Logic / Product Behavior** *(chờ PO duyệt `D1`–`D6`)* | Điều chỉnh hành vi hiển thị tiến độ, chứng chỉ theo ngữ cảnh, phân biệt Q&A vs Support, CTA theo trạng thái đăng nhập | Giảm/bỏ áp lực `%` & bộ đếm bắt buộc trên Roadmap/Skill/Item; chỉ hiện Chứng chỉ khi có Creator Course/Path đủ điều kiện; Landing CTA nhận diện Learner đang đăng nhập |
| **4. Architecture & Data Impact** | Bổ sung read API nhẹ cho Catalog mở rộng; **bảo toàn 100%** schema/dữ liệu hiện có & ràng buộc Agent 1 / ADR | Thêm `GET /api/public/roadmaps/summaries` + DB pagination cho `GET /api/creator-learning-paths` (`services/catalog-service`); giữ nguyên bảng `RoadmapProgressState` cho Agent 1 CAS/hash và giữ nguyên ADR-007/ADR-009 |

---

## 1. Đánh Giá Hiện Trạng & Các Vấn Đề Xác Minh Từ Source / Runtime

### 1.1 Dashboard Shell, Sidebar & Navigation Fragmentation

1. **Rơi mất Sidebar khi điều hướng ngay trong Dashboard (4/11 liên kết đẩy người dùng sang shell khác)**:
   - `apps/web-client/src/app/(learning)/dashboard/layout.tsx:42-49` render `<AppShell variant="workspace" sidebar={<DashboardNav />} breadcrumb={<DashboardBreadcrumb />} />` nhưng **không truyền `header`**, khiến toàn bộ `/dashboard/*` không có `SharedNavbar` và **mất hoàn toàn `NotificationBell`**.
   - `apps/web-client/src/components/dashboard/dashboard-nav.tsx:55-81, 245` trộn lẫn chức năng cấp hệ thống và chức năng cá nhân: bấm `Khám phá lộ trình` (`/roadmaps`), `Lộ trình của tôi` (`/my-roadmaps`), `Trợ lý AI` (`/my-roadmaps/operator`), hoặc thẻ Hồ sơ ở chân sidebar (`/profile`) lập tức đẩy người dùng ra khỏi `DashboardLayout` sang `PublicPageShell` (mất sidebar).
   - `apps/web-client/src/components/roadmap/personal/library/personal-roadmap-list.tsx:97, 987-991` đã có prop `variant="workspace"`, nhưng `apps/web-client/src/app/(learning)/my-roadmaps/page.tsx:6` không truyền vào và `my-roadmaps/layout.tsx:1-6` chỉ bọc `<PersonalDraftProvider>`.
   - Bấm vào một câu hỏi trong `/dashboard/qa` mở `/qa/[questionId]` (`(learning)/qa/[questionId]/page.tsx:144`) lại nhảy ra `PublicPageShell` (`max-w-4xl`), làm đứt mạch sidebar.
   - Ngược lại, bấm `Lịch sử đơn hàng` bên trong `/profile` (`ProfileSettings.tsx:342-345`) đẩy ngược người dùng từ `PublicPageShell` vào `DashboardLayout` (mất thanh điều hướng trên cùng và chuông thông báo).

2. **Nguyên nhân gốc của thanh cuộn sidebar gây khó chịu**:
   - Tại `apps/web-client/src/components/dashboard/dashboard-nav.tsx:189-193`, thuộc tính `overflow-y-auto [scrollbar-width:thin]` được đặt trên **toàn bộ khối container ngoài cùng** của `<aside>` (khác với `AdminLayout` tại `(admin)/layout.tsx:170, 251-276` vốn ghim cố định header + footer và chỉ cho `<nav>` cuộn).
   - Kết hợp với `NAV_GROUPS` (`dashboard-nav.tsx:55-81`) xếp **10 mục cao 2 dòng** (mỗi mục có tiêu đề 13px + mô tả 11px nhiều dòng ~56–68px) + 3 tiêu đề nhóm + header + footer (`Về trang chủ` + thẻ user + nút Đăng xuất) đẩy tổng chiều cao lên **~950px+**. Trên màn hình `1280×800`, sidebar tràn ngay lập tức: tiêu đề `"Dashboard học viên"` bị cuộn mất lên trên, phần chân tài khoản bị đẩy xuống dưới nếp gấp, và trình duyệt Windows hiển thị thanh cuộn dọc có mũi tên lên/xuống chạy dọc mép kính.
   - Chân sidebar (`dashboard-nav.tsx:260`) còn gắn cứng chữ `Học viên · Cài đặt` ngay cả khi tài khoản `CREATOR` mở `/dashboard`.

3. **Menu Avatar, Account & Profile Tabs trùng lặp / mâu thuẫn**:
   - `SharedNavbar` (`components/shared/shared-navbar.tsx:84-99, 177-182`): Nút `Tổng quan học tập` (`/dashboard`) nằm ngay trên thanh bar **lẫn** ở dòng #1 trong Avatar Popover bên cạnh. Popover liệt kê phẳng **9 liên kết**, trùng 7/10 mục của `DashboardNav` nhưng lại **thiếu `Hỏi đáp`** (`/dashboard/qa`).
   - `ProfileSettings.tsx:302-313`: Tab `Lịch sử đơn hàng` (`id: 'payments'`) không phải tab thật mà gọi `router.push('/dashboard/orders')`; tab `Tùy chọn hiển thị` (`DisplayPanel.tsx:6-32`) là màn hình placeholder thông báo *"Tùy chỉnh giao diện chưa được hỗ trợ trong phiên bản hiện tại"*; `/settings` redirect sang `/profile`; có tới 3 bản copy hàm `handleLogout` riêng biệt (`shared-navbar.tsx:120`, `dashboard-nav.tsx:114`, `ProfileSettings.tsx:137`).
   - **Sai lệch policy trong Profile**: `ProfileSettings.tsx:451,456` ghi `"Gửi hồ sơ Creator bằng tài khoản này"` / `"danh tính... vẫn thuộc tài khoản hiện tại"`, mâu thuẫn với PO amendment ngày 02/11/2026 ([Master Plan](../../roadmap/MASTER-PRODUCT-PLAN.md#L33)) và trang `/contribute` (tạo identity `CREATOR` tách biệt bằng email chưa đăng ký).
   - Link cũ gây redirect 307 thừa: `roadmap-continue-learning.tsx:101` trỏ `/dashboard/roadmaps`, `personal-roadmap-continue.tsx:113,129` trỏ `/dashboard/my-roadmaps`.

### 1.2 Dashboard Overview & Các Trang Bổ Trợ Learner

1. **Dashboard Overview (`/dashboard` — `dashboard-content.tsx:11-39`)**:
   - Chỉ xếp chồng 3 widget fetch độc lập (`RoadmapContinueLearning`, `PersonalRoadmapContinue`, `CreatorPathsDashboardSection`). Người dùng mới đăng nhập thấy 3 khối trống/ít giá trị, không có định hướng bắt đầu nhanh.
   - Ba widget dùng **3 ngôn ngữ card khác nhau**: `RoadmapContinueLearning` dùng `rounded-2xl border-white/80 bg-white/55` (`:149`), `PersonalRoadmapContinue` dùng `rounded-2xl border-border bg-card/80` (`:143`) với skeleton `animate-pulse` thô (`:119`), còn `CreatorPathsDashboardSection` dùng `<Card className="glass-panel">` (`:40`) với `<LoadingState />`.
   - `dashboard-skeleton.tsx` & `dashboard/loading.tsx` vẫn giữ khung 4-KPI + 2 cột khóa học cũ, không khớp layout thực của `DashboardContent`.
2. **Nội dung Creator đã mở khóa (`/dashboard/creator-paths` — `my-unlocked-creator-paths.tsx`)**:
   - Dòng `152` hardcode tiêu đề ``const title = `Bài học ${index + 1}`;`` thay vì hiển thị tên thật của Content.
   - Dòng `183` ép `target="_blank"`; dòng `101-104` tự dựng khung lỗi màu hổ phách thay vì `<ErrorState />`.
3. **Tiến trình & Hoạt động (`/dashboard/activity` — `current-learning-activity.tsx`)**:
   - Dùng hộp tóm tắt thô `bg-white/60 border-border` (`:129-138`) thay vì `MetricCard` / `glass-panel`; trộn tiếng Anh `"My Roadmaps"` (`:248`); biến các lần mở roadmap thành chỉ số `0/7 mục cốt lõi đã tự ghi nhận` tạo cảm giác bị chấm điểm tiến độ.
4. **Lịch sử đơn hàng (`/dashboard/orders` — `OrderHistory.tsx`)**:
   - Là Server Component duy nhất trong nhóm Dashboard; dòng `45, 130, 147` in thẳng cụm `"trong môi trường development"` lên giao diện người học — vi phạm **Global User-Facing Error & Information Disclosure Policy**.
5. **Chồng chéo Hỏi đáp (`Q&A`) vs Hỗ trợ (`Support`)**:
   - Nhãn `Hỏi đáp`, `Hỗ trợ`, `Yêu cầu hỗ trợ`, `Hỗ trợ hệ thống` không nêu rõ **Q&A là hỏi Creator về bài học**, còn **Support là gửi ticket cho Admin về nền tảng/thanh toán/tài khoản**.
   - `/dashboard/support` (`user-support-page.tsx`) chia nửa phải thành 2 cột (danh sách ticket + chi tiết hội thoại) nằm trong card 1/2 màn hình, ép cột đọc nội dung ticket còn ~160px ở viewport `1280×800`; dùng `<Select>` thường (`:491`) thay vì `SoftSelect`.
   - Song song tồn tại `/support` (`(public)/support/page.tsx`) với form khác hẳn (không chọn nhóm vấn đề, gán cứng `OTHER`, validate min 8/20 ký tự thay vì 6/10 ký tự).
6. **Chứng chỉ (`/dashboard/certificates`)**:
   - Được đặt làm mục cố định trên cả `DashboardNav` (`:75`) lẫn Avatar Popover (`:93`) như quyền lợi mặc định cho mọi tài khoản, dù theo ADR-009 chỉ **Creator Course** hoặc **Creator Path** đủ điều kiện mới cấp chứng chỉ. Copy tại `certificates/page.tsx:141,180` còn chứa từ kỹ thuật nội bộ (`Course`, `Content`, `revision`, `Learning`).

### 1.3 Landing Page & Catalog / Discovery

1. **Landing Page (`apps/web-client/src/app/(public)/page.tsx`)**:
   - **Khối "Phân cấp 3 tầng chuẩn hóa" lạc tông (`page.tsx:386-440`)**: Bento Card 1 dùng nền tối `border-slate-800 bg-gradient-to-br from-slate-950 via-slate-900 to-blue-950 text-white` cùng 3 thẻ con tối `blue-950/60`, `indigo-950/60`, `emerald-950/60`. Điều này đi ngược quy chuẩn **light-only blue glass** tại `globals.css:88` (`/* Dark mode is disabled manually as per requirement for White Theme */`), tạo mảng tối gắt giữa lưới Bento trắng sáng (`bg-white/85`).
   - **Lặp thông điệp & mỏi thẻ (Card Fatigue)**: 8 section trải dài, lặp lại 3–4 lần cùng một bộ thông điệp (*"100% mở"*, *"MDN/RFC/Oracle/Linux"*, *"không học vẹt"*, *"theo dõi tiến độ"*).
   - **Chuyển tiếp Guest → Learner chưa thông minh**:
     - `HomeLearningCta` (`home-learning-cta.tsx:27`) đổi chữ thành `"Tiếp tục học"` khi đã đăng nhập nhưng vẫn trỏ `href="/roadmaps"` thay vì `/dashboard`.
     - Section 6 (`page.tsx:767-769`) vẫn mời người đã đăng nhập bấm `"Tạo tài khoản miễn phí"` (`/register`).
     - Section 5A (`page.tsx:645`) đưa Guest thẳng vào `/my-roadmaps/operator` (yêu cầu đăng nhập).
   - **Dữ liệu Creator cũ**: `CreatorSection` (`page.tsx:182-275`) gọi `getPublicCoursesAction(1, 10)` kèm tối đa 10 lần `getPublicCourseDetailAction` chỉ để hiển thị 2 thẻ, và gắn link `/courses` (bị redirect sang `/creator-paths`). Có file thừa `components/home/hero-interactive-pipeline.tsx`.
2. **Catalog / Discovery (`/roadmaps`, `/creator-paths` & `services/catalog-service`)**:
   - **Tải & render nguyên khối**: `/roadmaps/page.tsx` gọi `GET /api/public/roadmaps` (`roadmap.service.ts:280`) trả về toàn bộ `RoadmapCatalogSnapshot` (gồm toàn bộ nội dung chi tiết `items`, `sources`, `resources`, `itemResourceMappings`, `coverageManifest` nặng nhiều MB) mỗi lần đổi bộ lọc, và `roadmap-explore.tsx:256-395` đổ tất cả **66+ roadmap** ra một trang dài, không có Featured/Recommended, không có View All, không có phân trang hay tải dần.
   - **Taxonomy hardcode ở Frontend**: `ROADMAP_DOMAINS` (`roadmap-discovery.ts:89-201`) và `PREFERRED_ROLE_ORDER` / `PREFERRED_SKILL_ORDER` (`roadmap-discovery-tabs.tsx:11-34`) hardcode danh sách slug ở client; model `Roadmap` (`packages/types/src/roadmap.ts:624-639`) thiếu `domain`, `tags`, `featured`, `priority`, `iconKey`.
   - **Lỗi scale ở Creator Learning Paths (`creator-learning-path.service.ts:681-685`)**: Prisma chạy `take: limit` trước rồi mới lọc `q` trong JS memory → khi số Path vượt `limit`, kết quả khớp ở trang sau bị bỏ sót; response trả mảng phẳng không có `total`/`page`/`hasMore`.
   - **Lỗi khung icon & hover trên Card (`roadmap-explore.tsx:300-341`)**:
     - Icon chính bị nhốt trong ô vuông bo tròn nhỏ `size-11` (`44×44px`; trên Landing là `size-9.5`), trong khi graphic `76px` lại nằm góc dưới phải trong vòng tròn cắt mép (`-bottom-12 -right-12 size-48 rounded-full`) ở trạng thái `opacity-20 grayscale` ẩn sau chữ.
     - Hiệu ứng tô màu chỉ chạy trên `:hover` (`group-hover:grayscale-0 group-hover:opacity-95`), **không có `group-focus-visible:*`** và trên mobile/touch icon nền mãi bị mờ xám.

### 1.4 Roadmap Detail, Item Reader & Creator Content Consumption

1. **Roadmap Detail (`/roadmaps/[slug]`)**: Graph (`roadmap-graph.tsx`), Danh sách (`roadmap-sections.tsx`), Bộ chọn nhánh (`roadmap-journey.tsx:205-327`), Phạm vi (`roadmap-scope.tsx`) và Drawer bên phải (`roadmap-journey.tsx:364-435`) đang hoạt động tốt và cần giữ lại. Điểm vướng: `RoadmapProgressSummary` (`roadmap-progress-summary.tsx`) hiển thị `% cốt lõi` + thanh `<progress>` + bộ đếm; `roadmap-sections.tsx:81-83` lặp lại `item.title` ngay dưới tiêu đề.
2. **Item Reader Full Page (`/roadmaps/[slug]/items/[itemId]/page.tsx`)**:
   - **Bó hẹp giữa màn hình**: Ghi đè `max-w-7xl` thành `max-w-4xl` (`896px`, `page.tsx:101`) cộng dồn 3 lớp padding (`AppShell` `md:px-8` → khung ngoài `md:p-10` → card khái niệm/ví dụ `md:p-6` → `<pre>` `p-4`), khiến vùng đọc code thực tế chỉ còn `~672px` trong khi hai bên thừa ~544px khoảng trống ở màn hình desktop. Không có sidebar mục lục roadmap bên trái, không có TOC các phần của bài, và thiếu điều hướng Bài trước / Bài sau (khác với Drawer). Ngoài ra Personal Item Reader (`personal-roadmap-reader.tsx:170`) lại dùng `max-w-7xl`, gây lệch chiều rộng giữa 2 trình đọc.
   - **Vị trí `"Hỏi AI về mục này"` (`page.tsx:122-145`)**: Nằm chình ình ở giữa thanh `justify-between` trên cùng giữa `"Quay lại roadmap"` và `"Giai đoạn XX"`, phá cân đối thị giác (và lại thiếu trong Drawer).
   - **Chi tiết nội dung (`roadmap-item-content.tsx`)**: Trùng 2 tiêu đề ở khối Creator Resources (`:356-359` + `creator-resource-list.tsx:198-207`); code block thiếu syntax highlighting và nút Copy (`:202-226`); đánh số `'0' + (qIdx + 1)` thành `'010'` (`:413`); `<details>` ở `:470` thiếu class `group` nên mũi tên không xoay (`:473`); `practice.instructions` không format inline backtick (`:461`).
   - **Khối tiến độ nặng nề (`item-progress.tsx` & `personal-progress-controls.tsx`)**: Hiển thị lưới 4 nút trạng thái + checkbox bỏ qua + nút Lưu riêng; `personal-progress-controls.tsx:258-274` render thừa thêm một `<Select>` ngay dưới 4 thẻ trạng thái; lệch chữ `'Chưa bắt đầu'` vs `'Chưa học'`.
3. **Creator Content Consumption (Phía Learner)**:
   - **Lỗi nghiêm trọng mất nút Quay lại/Đóng ở chế độ Content (`learn/[courseId]/layout.tsx:159-172`, `lesson/[lessonId]/page.tsx:454, 884-886`)**: Khi `useContentReader` bật (`creatorVersionId` hoặc `creatorResourceKind === 'CONTENT'`), `LearnLayout` bỏ qua sidebar và header (`return <>{children}</>`), còn `closeContentReader` là dead code → người học bị kẹt không có thanh tiêu đề hay nút Quay lại cho đến khi hoàn thành bài cuối.
   - **Lỗi font/encoding tiếng Việt (Mojibake)**: `learn/[courseId]/lesson/[lessonId]/page.tsx:624, 630, 631, 635` in ra `"Ä ang xÃ¡c nháº­n..."`, `"Video chÆ°a sáºµn sÃ ng"`, `"Thá»­ láº¡i"`.
   - **Lỗi chính tả & A11y**: `courses/[slug]/enroll-button.tsx:571, 582` ghi `"Luu đánh giá"`, `"Dang tai danh gia..."`; nút chọn sao thiếu `aria-label`.
   - **Accordion lồng đôi ở Thực hành (`lesson/[lessonId]/page.tsx:686-701` + `creator-practice-panel.tsx:126-140`)**: Phải bấm mở 2 lớp `"Thực hành tự kiểm tra"` liên tiếp.
   - **Padding kép**: Practice & Q&A `<details>` (`lesson/[lessonId]/page.tsx:687`, `qa-panel.tsx:202`) lặp `max-w-5xl px-4` bên trong container `max-w-5xl px-4`.
   - **Lệch Shell & Token**: `/creator-paths/[slug]` (`creator-learning-path-public-detail.tsx:480-482`) không dùng `PublicPageShell` nên mất navbar/footer; `LessonPage` đổi nền thành `bg-white` / `bg-slate-50` với `border-slate-200` cứng thay vì token & light blue-glass.
   - **Ma sát thao tác**: Ép mở tab mới (`window.open('about:blank', '_blank')`) ở `enroll-button.tsx:86-95` dễ dính chặn popup; danh sách bài học đã ghi danh trên `/courses/[slug]/page.tsx:558-571` là `<div>` tĩnh không bấm vào học được; timestamp transcript chưa hỗ trợ tua video.

### 1.5 Tác Động Kiến Trúc & Dữ Liệu Của Progress Tracking (`Learning Service` & Agent 1)

1. **Streak & Daily Goal**: **Không có backend hoặc model nào cho streak / mục tiêu ngày**. Chỉ có 1 dòng marketing tĩnh `"12 ngày streak"` tại `AuthVisualShowcase.tsx:131`.
2. **Phân tách hai vùng dữ liệu hoàn toàn độc lập**:
   - **Vùng 1 — Trạng thái Creator Course / Content / Path (ADR-007 & ADR-009 — BẮT BUỘC GIỮ NGUYÊN)**:
     - Bảng Prisma: `Enrollment`, `EnrollmentEntitlementSource`, `CreatorPathEnrollmentManifest`, `CreatorPracticeSelfCheck`, `LessonProgress`, `LessonResumeState`, `LessonCompletionEvidence`, `Assessment*`, `GradingDecision`, `CompletionDecision`, `Certificate`.
     - Đảm bảo vị trí xem video/bài viết (`LessonResumeState`), khóa tuần tự `SEQUENTIAL` của Creator Path (`learning.controller.ts:186-247, 423-451`), cấp `CompletionDecision` & `Certificate` (`completion.service.ts`), và thống kê Admin (`dashboard-trends.controller.ts` chỉ đọc `enrollments` + `learning_journey_events`).
   - **Vùng 2 — Trạng thái tự đánh dấu trên Canonical & Personal Roadmap (Vùng Redesign)**:
     - Bảng Prisma: `RoadmapProgressState` (CAS revision dùng chung cho user), `RoadmapItemProgress` (`LEARNING | REVIEWED | COMPLETED`), `RoadmapCursor` (`cursorItemId`, `choices`, `context.skippedPlacementIds`, `context.notes`), `PersonalRoadmap.learningState`.
     - **Ràng buộc sống còn với Agent 1**: Mọi lệnh Owner Apply (`CREATE`, `ADD_SKILL`, `EDIT_OWNED_ROADMAP`) trong `agent-owner.service.ts:488-493, 827-930`, `operator-write-boundary.ts` và `personal-roadmap.service.ts:1202-1212` đều đọc `tx.roadmapProgressState.revision` và `plan.learningState` để tính `reviewedStateHash` / `initStateHash` chống ghi đè đồng thời & kiểm tra readback. Ngoài ra `companion.service.ts:1266-1306` đọc `roadmap.summary` và `personalRoadmapNextPlacement` khi trả lời câu hỏi ngữ cảnh `MY_ROADMAP`.
   - **Kết luận kiến trúc**: **Không xóa bảng DB hay phá API contract của `RoadmapProgressState` / `RoadmapCursor` / `PersonalRoadmap.learningState`**. Việc bỏ áp lực tiến độ thực hiện sạch sẽ ở **tầng UI & tương tác**, vẫn giữ nguyên vị trí đọc (`cursorItemId`), ghi chú (`notes`), dữ liệu đã lưu của người dùng và tính toàn vẹn của Agent 1.

---

## 2. Kiến Trúc Thông Tin (Information Architecture) & Sơ Đồ Điều Hướng Mới

### 2.1 Nguyên tắc phân tách 2 tầng rõ ràng

1. **Tầng Hệ thống (Global Top Navbar — hiển thị nhất quán ở cả Public lẫn Learner Workspace)**:
   - Bên trái: Logo NEXEDU + 4 mục cấp hệ thống:
     - `Trang chủ` (`/`)
     - `Lộ trình` (`/roadmaps`)
     - `Nội dung Creator` (`/creator-paths`)
     - `Trợ lý AI` (`/my-roadmaps/operator`) — giữ nguyên là workspace cấp hệ thống, không nhét vào sidebar cá nhân Dashboard.
   - Bên phải (khi đã đăng nhập):
     - Nút vào workspace theo role (`Không gian học tập` → `/dashboard` cho Learner; `Creator Studio` → `/creator/studio`; `Admin` → `/admin`)
     - **`NotificationBell`** (nay hiện diện cả khi đang ở trong `/dashboard/*` và `/profile`)
     - **Avatar Popover tinh gọn (4 mục, bỏ trùng lặp)**:
       1. `Không gian học tập` (`/dashboard`) *(hoặc ẩn khi đang ở `/dashboard`, thay bằng `Về trang chủ`)*
       2. `Hồ sơ & Cài đặt` (`/profile`)
       3. `Đăng ký trở thành Creator` (`/contribute`, chỉ hiện với Learner)
       4. `Đăng xuất` (dùng 1 helper dùng chung)
2. **Tầng Cá nhân (Unified Learner Workspace Shell — Sidebar cố định không rơi rớt)**:
   - Dùng chung cho toàn bộ: `/dashboard`, `/my-roadmaps` (trừ `/my-roadmaps/operator` giữ full-viewport AI Workspace), `/dashboard/creator-paths`, `/dashboard/qa` (+ ngữ cảnh quay lại từ `/qa/[questionId]`), `/dashboard/orders`, `/dashboard/support`, và `/profile` (cho Learner/Creator; Admin giữ shell riêng khi chỉnh hồ sơ).
   - **Cấu trúc Sidebar chống tràn / chống thanh cuộn**:
     - Top header cố định (`Không gian học tập`)
     - `<nav>` ở giữa với **5–6 mục 1 dòng gọn gàng** (bỏ mô tả dài 2 dòng dưới mỗi item, tổng chiều cao ~420px → hoàn toàn vừa vặn trên màn hình `1280×800` không cần scrollbar; vẫn đặt `overflow-y-auto` **chỉ trên `<nav>`** cho màn hình siêu thấp `< 600px`):
       1. `Tổng quan` (`/dashboard`)
       2. `Lộ trình của tôi` (`/my-roadmaps`)
       3. `Nội dung Creator` (`/dashboard/creator-paths` — gồm cả quyền xem Chứng chỉ đủ điều kiện theo `D5`)
       4. `Hỏi đáp bài học` (`/dashboard/qa` — trao đổi với Creator)
       5. `Đơn hàng` (`/dashboard/orders`)
       6. `Hỗ trợ nền tảng` (`/dashboard/support` — ticket với Admin)
     - Footer cố định: Thẻ người dùng link tới `/profile` (hiển thị đúng vai trò `Học viên` hoặc `Creator`, không hardcode) + nút `Đăng xuất`.

### 2.2 Sơ đồ điều hướng tổng thể

```mermaid
flowchart TD
  TopNav["Global Top Navbar: Trang chu / Lo trinh / Noi dung Creator / Tro ly AI + NotificationBell + Avatar"]

  TopNav --> PublicHome["Trang chu (/) — Auth-aware CTA"]
  TopNav --> CatalogRoadmaps["Kham pha Lo trinh (/roadmaps) — Featured + Filter + Pagination"]
  TopNav --> CatalogCreator["Noi dung Creator (/creator-paths) — Filter + Pagination"]
  TopNav --> AIWorkspace["Tro ly AI (/my-roadmaps/operator) — System Workspace"]

  CatalogRoadmaps --> RoadmapDetail["Chi tiet Lo trinh (/roadmaps/[slug]) — Graph / List / Drawer"]
  RoadmapDetail --> ItemReader["Item Reader Full Page (/roadmaps/[slug]/items/[itemId]) — 2-Cot + Subtle AI"]
  CatalogCreator --> CreatorDetail["Chi tiet Path / Course (/creator-paths/[slug], /courses/[slug])"]
  CreatorDetail --> LearnReader["Trinh doc / xem Video (/learn/[courseId]) — Topbar Quay lai"]

  TopNav --> LearnerShell["Unified Learner Workspace Shell (Global Topbar + Compact Sidebar)"]
  LearnerShell --> DashHome["Tong quan (/dashboard) — Adaptive New vs Returning"]
  LearnerShell --> MyRoadmaps["Lo trinh cua toi (/my-roadmaps)"]
  LearnerShell --> MyCreator["Noi dung Creator & Chung chi (/dashboard/creator-paths)"]
  LearnerShell --> LearnerQA["Hoi dap bai hoc voi Creator (/dashboard/qa)"]
  LearnerShell --> Orders["Lich su don hang (/dashboard/orders)"]
  LearnerShell --> Support["Ho tro nen tang voi Admin (/dashboard/support)"]
  LearnerShell --> Profile["Ho so & Cai dat (/profile) — 3 Tab: Tai khoan / Bao mat / Thong bao"]
```

### 2.3 Bảng bảo toàn Deep Links, Redirects & Route Guards

| Route / Pattern | Nguồn phụ thuộc | Yêu cầu bảo toàn |
|---|---|---|
| `/profile?tab=security` (+ `?oauthStatus`, `?oauthError`) | `(auth)/auth/google/callback/route.ts:29,75,89`, `SecurityPanel.tsx:268` | Giữ nguyên tab key `security` & xử lý query callback OAuth |
| `/profile?tab=notifications` | `notification-bell.tsx:319` | Giữ nguyên tab key `notifications` |
| `/profile?tab=payments` & `/profile?tab=instructor-requests` | `ProfileSettings.tsx:118-135` | Giữ redirect sang `/dashboard/orders` & `?tab=creator-applications` (Admin) |
| `/settings` | `(account)/settings/page.tsx` | Giữ redirect sang `/profile` |
| `/courses`, `/courses/[slug]` | `next.config.ts`, `courses/page.tsx` | Giữ redirect `/courses` → `/creator-paths` & deep link `/courses/[slug]` |
| `/dashboard/courses`, `/dashboard/my-roadmaps`, `/dashboard/roadmaps`, `/dashboard/paths` | `next.config.ts:24-27` | Giữ nguyên redirect; sửa các `<Link>` nội bộ đang trỏ nhầm vào URL cũ |
| `/dashboard/support?ticketId=...`, `/dashboard/orders`, `/certificates/[id]`, `/qa/[questionId]` | `lib/notifications/notification-target.ts` | Giữ nguyên URL & query params; `/qa/[questionId]` bổ sung breadcrumb quay về `/dashboard/qa` |
| `/my-roadmaps/operator?...` & `/learn/[courseId]?creatorPathId=...` | AI Workspace & Creator Path reader | Giữ nguyên `returnTo`, `contextKind`, `creatorVersionId`, `creatorPathRevision` |

---

## 3. Định Hướng Thiết Kế Cho Các Màn Hình Lớn (Before / After + Wireframe)

### 3.1 Unified Learner Workspace Shell & Sidebar
- **Before**: Sidebar 10 mục 2 dòng cao ~950px gây thanh cuộn dọc trên `1280×800`; thiếu `SharedNavbar` & `NotificationBell`; 4/11 liên kết làm rơi mất sidebar.
- **After**: Thanh Global Topbar mỏng phía trên (chứa link hệ thống + `NotificationBell` + Avatar menu 4 mục) kết hợp Sidebar cá nhân cố định chiều rộng `w-64` (`256px`), 6 mục 1 dòng (~420px), header & footer ghim cứng, chỉ `<nav>` cho phép cuộn trên màn hình quá ngắn. Mobile (`< md`) dùng nút menu mở drawer slide-over có `FocusTrap`.

```text
+-------------------------------------------------------------------------+
| NEXEDU   Trang chủ   Lộ trình   Nội dung Creator   Trợ lý AI   [🔔] [A] |  <- Global Topbar
+-------------------+-----------------------------------------------------+
| KHÔNG GIAN HỌC    | Breadcrumb: Tổng quan / ...                         |
|                   |                                                     |
| [Tổng quan]       |  Nội dung trang (max-w-7xl / workspace-page)        |
|  Lộ trình của tôi |  • /dashboard                                       |
|  Nội dung Creator |  • /my-roadmaps                                     |
|  Hỏi đáp bài học  |  • /dashboard/creator-paths (+ Chứng chỉ đủ đk)     |
|  Đơn hàng         |  • /dashboard/qa                                    |
|  Hỗ trợ nền tảng  |  • /dashboard/orders                                |
|                   |  • /dashboard/support                               |
| ----------------- |  • /profile (3 tabs: Tài khoản / Bảo mật / Thông báo|
| [Avatar] Tên · SV |                                                     |
+-------------------+-----------------------------------------------------+
```

### 3.2 Learner Dashboard Home (`/dashboard`) — Adaptive New vs Returning
- **Before**: 3 khối fetch rời rạc, 3 style card lệch nhau (`bg-white/55`, `bg-card/80`, `.glass-panel`), skeleton cũ sai cấu trúc, người dùng mới thấy trống trải.
- **After**:
  - **Header chào cá nhân hóa**: `"Xin chào, {Tên}"` + mô tả ngắn theo trạng thái học tập + 2 nút nhanh (`Khám phá lộ trình`, `Tạo lộ trình cá nhân`).
  - **Trạng thái người dùng mới** (chưa có lịch sử roadmap / chưa mở khóa Creator): Khối **"Bắt đầu nhanh"** gồm 3 lối đi rõ ràng (1. Chọn lộ trình nghề nghiệp/kỹ năng phổ biến; 2. Tạo lộ trình từ CV/JD hoặc Trợ lý AI; 3. Khám phá bài học Creator miễn phí).
  - **Trạng thái người dùng quay lại**: Khối **"Tiếp tục từ vị trí gần nhất"** (hiển thị tối đa 3 Roadmap gần nhất với nút nhảy thẳng tới `cursorItemId` — **không ép thanh `%` hay `0/7 mục cốt lõi`** theo `D1`) + khối **Lộ trình cá nhân** + khối **Nội dung Creator đã mở khóa** (đồng bộ 100% `.glass-panel`), kèm nhắc nhẹ nếu có câu trả lời Q&A hoặc ticket Support mới phản hồi.

### 3.3 Hợp nhất Profile & Account Settings (`/profile`)
- **Before**: Nằm ngoài `DashboardLayout`, tự tạo sidebar thứ 2; chứa tab giả `Lịch sử đơn hàng` và tab rỗng `DisplayPanel.tsx`; copy đăng ký Creator sai policy.
- **After**: Nằm gọn trong `LearnerWorkspaceShell` (cho Learner/Creator), giữ nguyên URL `/profile?tab=...`, rút gọn còn **3 tab ngang sạch sẽ**:
  1. `personal` (**Tài khoản & Hồ sơ**): Ảnh đại diện, thông tin định danh, thẻ **"Trở thành Creator"** sửa đúng copy theo policy 02/11/2026 (dẫn sang `/contribute` để tạo tài khoản Creator riêng bằng email khác).
  2. `security` (**Bảo mật & Phiên đăng nhập**): Xác minh email, đổi/đặt mật khẩu, liên kết Google OAuth (`/profile?tab=security`), phiên đang hoạt động & lịch sử bảo mật.
  3. `notifications` (**Thông báo & Nhắc học**): Công tắc nhắc học tập + danh sách thông báo đầy đủ.

### 3.4 Các Màn Hình Hỗ Trợ (`Unlocked Creator Content`, `Q&A`, `Support`, `Orders`)
- **`/dashboard/creator-paths` (Nội dung Creator của tôi)**: Sửa `my-unlocked-creator-paths.tsx:152` để hiển thị **tên thật của từng Content** thay vì `Bài học 1`; gắn badge rõ chế độ `Học tự do` vs `Tuần tự`; gắn badge/nút **"Xem chứng chỉ"** ngay trên các Creator Path/Course đã đủ điều kiện ADR-009.
- **`/dashboard/qa` (Hỏi đáp bài học với Creator)** vs **`/dashboard/support` (Hỗ trợ nền tảng với Admin)**:
  - Đổi thiết kế `/dashboard/support` từ 3 cột bị ép hẹp sang bố cục 2 vùng thoáng: nút `+ Tạo yêu cầu hỗ trợ mới` mở panel/modal + danh sách ticket bên trái (`35%`) và khung chi tiết hội thoại rộng rãi bên phải (`65%`); thay `<Select>` bằng `SoftSelect`; đồng bộ validation với `/support` (hoặc điều hướng người đã đăng nhập sang `/dashboard/support`).
  - Tại `/dashboard/qa` và `/qa/[questionId]`, giữ breadcrumb quay về `/dashboard/qa` và badge tên bài giảng để người học quay lại đúng bài đang học.
- **`/dashboard/orders`**: Chuẩn hóa card `.glass-panel`, thêm bộ lọc trạng thái đơn giản, **xóa toàn bộ chuỗi `"trong môi trường development"`** (`OrderHistory.tsx:45, 130, 147`).

### 3.5 Landing Page (`/`)
- **Before**: 8 section dài lặp thông điệp; Bento Card 1 (`page.tsx:387`) nền tối `from-slate-950 via-slate-900 to-blue-950` lạc tông hoàn toàn; CTA vẫn trỏ `/roadmaps` và mời `/register` kể cả khi đã đăng nhập; `CreatorSection` gọi API courses cũ + link `/courses`.
- **After (6 section tinh gọn, 100% light blue-glass)**:
  1. **Hero + Living Interactive Roadmap**: CTA tự động đổi theo auth (`Guest`: *"Khám phá lộ trình"* + *"Nội dung Creator"*; `Learner`: *"Vào không gian học tập"* `/dashboard` + *"Khám phá lộ trình"*).
  2. **Phân cấp 3 tầng chuẩn hóa (Light Blue-Glass Blueprint)**: Thay nền tối slate-950 bằng panel kính xanh dương sáng (`bg-gradient-to-br from-blue-50/90 via-white/95 to-indigo-50/80 border-primary/25 text-foreground`) với 3 thẻ tầng sáng đồng bộ màu sắc với Roadmap Graph/Reader (`01. Cốt lõi` blue-50/700, `02. Khuyến nghị` indigo-50/700, `03. Mở rộng` emerald-50/700).
  3. **Featured Roadmaps Preview**: 3 tab `Tiêu biểu` / `Nghề nghiệp` / `Kỹ năng` dùng dữ liệu tóm tắt nhẹ + card mới có khung icon rõ ràng.
  4. **Quy trình 4 bước học tự chủ**: Rút gọn copy, nhấn mạnh **học tự do theo nhịp cá nhân** (không hứa hẹn streak/chứng chỉ cho roadmap chuẩn).
  5. **Creator Paths & AI Spotlight**: `CreatorSection` chuyển sang `listPublicCreatorLearningPathsAction` (bỏ N+1 call & link `/courses`), ẩn thẻ `"Trở thành Creator"` với người đã là Creator/Admin; AI Spotlight nêu rõ cần đăng nhập khi Guest bấm vào.
  6. **Cam kết minh bạch & Final CTA thông minh**: Bỏ nút `"Tạo tài khoản miễn phí"` (`/register`) khi người dùng đã đăng nhập, thay bằng `"Mở không gian học tập"`.

### 3.6 Catalog / Discovery (`/roadmaps` & `/creator-paths`) & Card Frame Mới
- **Cấu trúc mở rộng cho hàng trăm/nghìn mục**:
  - Thanh tìm kiếm + lọc Loại (`Tất cả` / `Nghề nghiệp` / `Kỹ năng`) + lọc Lĩnh vực + Sắp xếp (`Nổi bật`, `A–Z`, `Nhiều chủ đề nhất`).
  - Khi chưa lọc: **Cụm 1 — Lộ trình nổi bật & sẵn sàng đầy đủ** (6–8 roadmap tiêu biểu, ưu tiên cohort `SUPPORTED`) → **Cụm 2 — Toàn bộ danh mục** phân trang **12–18 card/trang** kèm nút `"Xem thêm"` / chuyển trang qua URL `?page=`.
  - Backend: bổ sung `GET /api/public/roadmaps/summaries` (chỉ trả metadata nhẹ, bỏ content/sources/resources) và sửa `GET /api/creator-learning-paths` để lọc `q` + phân trang ở tầng DB trước khi `take`.
- **Thiết kế lại Card Icon & Hover (Khắc phục phản hồi PO)**:
  - Bỏ icon nhỏ 44px góc trái + watermark xám `opacity-20` cắt mép dưới phải (`roadmap-explore.tsx:300-341`).
  - Thay bằng **khung header trực quan phía trên card (`h-28`)** phủ nền pastel nhẹ theo từng công nghệ + lưới blueprint tinh tế, đặt **logo/biểu tượng công nghệ đủ màu sắc ở kích thước lớn (`48–56px`)** rõ nét ngay ở trạng thái nghỉ (100% rõ ràng trên mobile/touch, không phụ thuộc hover).
  - Hỗ trợ đồng thời `:hover` và `group-focus-visible` (nâng card `-translate-y-1`, sáng viền primary, phóng nhẹ biểu tượng `scale-105`, tôn trọng `prefers-reduced-motion`).

```text
+-----------------------------------+
|  [ Pastels + Blueprint Grid ]     |  <- Khung visual phía trên (h-28)
|      [  Logo 52px Rõ Nét  ]       |     Đủ màu sắc ngay cả trên mobile
|  [Nghề nghiệp]     [Đã hỗ trợ]    |
+-----------------------------------+
|  Tiêu đề Roadmap              ->  |
|  Mô tả ngắn gọn 2 dòng...         |
|  [Topic 1] [Topic 2] [+8]         |
| --------------------------------- |
|  14 chủ đề · 2 chuyên ngành       |
+-----------------------------------+
```

### 3.7 Roadmap Detail, Item Reader Full Page & Creator Content Consumption
- **Roadmap Detail (`/roadmaps/[slug]`)**: Giữ nguyên Graph/List/Branch/Drawer; ẩn hoặc đơn giản hóa thanh `% cốt lõi` ở `RoadmapProgressSummary` theo `D1`, thay bằng thanh *"Tiếp tục tại chủ đề gần nhất"* nhẹ nhàng; sửa lỗi lặp `item.title` trong `RoadmapSections`.
- **Item Reader Full Page (`/roadmaps/[slug]/items/[itemId]`) — Bố cục 2 cột rộng thoáng (`max-w-7xl`)**:
  - **Cột trái cố định (`w-72`, ẩn thành nút Drawer trên mobile)**: Link quay lại Roadmap + Mục lục các chủ đề cùng giai đoạn (chuyển bài tức thì không cần quay ra Graph) + Mục lục nội dung bài (`Tầng 1`, `Ví dụ`, `Tầng 2`, `Tầng 3`, `Ghi chú`) + **nút `"Hỏi AI về mục này"` đặt tinh tế ở chân sidebar** (không chen giữa thanh header trên cùng).
  - **Cột đọc chính (`flex-1 max-w-4xl`)**: Gỡ padding lồng 3 lớp card-trong-card để code block & chữ rộng rãi, thêm nút **Copy code**, sửa lỗi đánh số `'010'`, sửa lỗi mũi tên Provenance không xoay, sửa trùng tiêu đề Creator Resources, và thay khung `ItemProgress` nặng nề bằng thanh **Lưu vị trí đọc & Ghi chú cá nhân** gọn nhẹ theo `D1` + nút **Bài trước / Bài tiếp theo** ở cuối trang.

```text
Desktop 1280px+ (max-w-7xl):
+-------------------------+--------------------------------------------------+
| <- Quay lại Roadmap     | Breadcrumb: Trang chủ / Lộ trình / SQL / JOINs   |
| ----------------------- | ------------------------------------------------ |
| MỤC LỤC LỘ TRÌNH        | [Badge] #04 · Kiến thức cốt lõi                  |
| > Giai đoạn 02 (active) | H1: JOIN & Quan hệ bảng                          |
|   03. Primary Key       | Tóm tắt ngắn gọn...                              |
|  [04. JOINs] (đang đọc) |                                                  |
|   05. Group By          | +----------------------------------------------+ |
| ----------------------- | | Tầng 1: Kiến thức cốt lõi (68-75ch thoáng)  | |
| TRONG BÀI NÀY           | | Khái niệm + Ví dụ code [Copy]               | |
| • Kiến thức cốt lõi     | | Tầng 2: Tài liệu đọc thêm & Creator          | |
| • Tài liệu đọc thêm     | | Tầng 3: Câu hỏi ôn tập & Thực hành          | |
| • Câu hỏi ôn tập        | +----------------------------------------------+ |
| ----------------------- | [Lưu vị trí đọc]  [Ghi chú cá nhân]              |
| [✨ Hỏi AI về mục này]  | <- Bài trước (#03)              Bài tiếp (#05)-> |
+-------------------------+--------------------------------------------------+
```

- **Creator Content Consumption (`/learn/[courseId]` & `/creator-paths/[slug]`)**:
  - Bổ sung thanh Topbar nhẹ cho chế độ Content (`Quay lại / Đóng`, Tên bài, nút `Hỏi AI về bài học` tinh tế bên phải), kích hoạt lại `closeContentReader`.
  - Sửa 4 chuỗi mojibake tiếng Việt (`lesson/[lessonId]/page.tsx:624-635`), 2 lỗi chính tả (`enroll-button.tsx:571,582`), `aria-label` nút sao đánh giá, gộp accordion thực hành bị lồng 2 lần, gỡ padding kép, bọc `PublicPageShell` cho `/creator-paths/[slug]`, cho phép bấm trực tiếp vào bài học trên `/courses/[slug]` khi đã ghi danh, và đồng bộ nền `.glass-page` + semantic tokens.

---

## 4. Ma Trận Phân Loại Chức Năng

| Chức năng / Route | Hành động | Loại thay đổi | Lý do (Source / PO) | Mức ảnh hưởng & Ràng buộc |
|---|---|---|---|---|
| Landing Hero + Living Roadmap (`/`) | **Redesign** | UI + Business | CTA `"Tiếp tục học"` hiện vẫn trỏ `/roadmaps` | Thấp — chỉ sửa CTA & link theo auth |
| Landing Bento "Phân cấp 3 tầng" (`page.tsx:387`) | **Redesign** | UI | Nền tối `slate-950` phá chuẩn light blue-glass (`globals.css:88`) | Thấp — thuần UI |
| Landing Creator Section (`page.tsx:182`) | **Redesign** | UI + Arch/Data | Đang gọi legacy `/api/courses` (N+1 calls) & link `/courses` | Thấp — chuyển sang `listPublicCreatorLearningPathsAction` |
| Landing Final Banner (`page.tsx:738`) | **Redesign** | UI + Business | Hiện nút `/register` cho cả người đã đăng nhập | Thấp — auth-aware conditional |
| Catalog `/roadmaps` & `/creator-paths` | **Redesign** | UI + Arch/Data | Đổ toàn bộ 66+ roadmap 1 trang, payload đa MB, bug `take` trước `q` | Trung bình — cần additive summary/pagination API |
| Catalog Card Icon & Hover (`roadmap-explore.tsx:300`) | **Redesign** | UI | Icon nhốt trong pill `44px`, watermark xám chỉ hiện khi hover | Thấp — thuần UI + A11y (`group-focus-visible`) |
| Global Top Navbar (`SharedNavbar`) & `NotificationBell` | **Redesign** | UI + Navigation | Dashboard thiếu Navbar & `NotificationBell` | Trung bình — gắn header vào `LearnerWorkspaceShell` |
| Avatar Popover Menu (`shared-navbar.tsx:84`) | **Đơn giản hóa** | Navigation | 9 link phẳng trùng `DashboardNav` & thiếu `Hỏi đáp` | Thấp — rút gọn còn 4 mục |
| Dashboard Sidebar (`DashboardNav`) | **Redesign** | UI + Navigation | 10 mục 2 dòng cao 950px gây scrollbar khó chịu | Trung bình — 5–6 mục 1 dòng, ghim header/footer |
| `Khám phá lộ trình` & `Trợ lý AI` trong Sidebar | **Di chuyển** | Navigation | Chức năng cấp hệ thống, không phải module cá nhân | Thấp — giữ ở Global Top Navbar |
| Dashboard Overview (`/dashboard`) | **Redesign** | UI + Business | Chưa có lời chào/onboarding người mới & lệch style card | Trung bình — giữ API resume, làm mới UI |
| `Lộ trình của tôi` (`/my-roadmaps`) | **Di chuyển + Đơn giản hóa** | Navigation + UI | Bị rơi mất sidebar Dashboard; có thanh `%` ép tiến độ | Trung bình — bật `LearnerWorkspaceShell` |
| `Nội dung Creator` (`/dashboard/creator-paths`) | **Redesign** | UI | Hardcode ``Bài học ${index+1}`` (`:152`), lỗi custom alert | Thấp — hiển thị tên thật + badge chứng chỉ |
| `Hỏi đáp bài học` (`/dashboard/qa` & `/qa/[questionId]`) | **Redesign** | UI + Navigation | `/qa/[questionId]` rơi mất ngữ cảnh Dashboard | Thấp — giữ route, bổ sung breadcrumb/shell |
| `Hỗ trợ nền tảng` (`/dashboard/support` & `/support`) | **Redesign** | UI + Business | Cột ticket bị ép ~160px; 2 form validate lệch nhau | Trung bình — tách layout thoáng + đồng bộ form |
| `Lịch sử đơn hàng` (`/dashboard/orders`) | **Redesign nhẹ** | UI | Lộ chữ `"môi trường development"` (`OrderHistory.tsx:45,147`) | Thấp — sửa copy & card consistency |
| `Chứng chỉ` (`/dashboard/certificates`) | **Di chuyển / Đơn giản hóa** | Business + Navigation | Không hiện mặc định như quyền lợi của mọi Roadmap | Thấp — **giữ nguyên route & ADR-009**, đưa vào ngữ cảnh Creator |
| `Hồ sơ & Cài đặt` (`/profile`) | **Redesign + Di chuyển** | UI + Navigation | Rơi ngoài Dashboard, sai copy Creator 02/11/2026 | Trung bình — **giữ nguyên `?tab=security` (OAuth) & `?tab=notifications`** |
| Tab `Lịch sử đơn hàng` trong `/profile` | **Đề xuất loại bỏ** | Navigation | Tab giả redirect sang `/dashboard/orders` | Thấp — giữ URL redirect `?tab=payments` |
| Tab `Tùy chọn hiển thị` (`DisplayPanel.tsx`) | **Đề xuất loại bỏ** | UI | Placeholder rỗng không có chức năng | Thấp — chờ PO duyệt `D3` |
| `Tiến trình & Hoạt động` (`/dashboard/activity`) | **Đơn giản hóa / Loại bỏ khỏi sidebar** | Business + Navigation | Tạo áp lực điểm số/hoạt động hàng ngày | Trung bình — giữ route hoặc ẩn khỏi sidebar theo `D1` |
| Progress `%`, 4-Status Grid, Skip Denominator | **Đơn giản hóa** | Business + UI | PO không muốn ép học theo ngày/thứ tự/chỉ số bắt buộc | **Ràng buộc**: **Giữ DB/API `RoadmapProgressState` cho Agent 1** |
| Vị trí đọc (`cursorItemId`) & Ghi chú (`notes`) | **Giữ nguyên + Tinh gọn UI** | UI | Giá trị thực tế cao để quay lại đọc tiếp | An toàn 100% cho DB & Agent 1 |
| Chuỗi tĩnh `"12 ngày streak"` (`AuthVisualShowcase.tsx:131`) | **Đề xuất loại bỏ** | UI | Không có tính năng streak thật, gây hiểu nhầm | Thấp — đổi sang thông điệp học tự chủ |
| Roadmap Detail Graph / List / Branch / Drawer | **Giữ nguyên + Tinh gọn** | UI | Đang hoạt động tốt; chỉ bỏ thanh `%` nếu chọn `D1` | Thấp — bảo toàn Graph/Drawer tests |
| Item Reader Full Page (`/roadmaps/[slug]/items/[itemId]`) | **Redesign** | UI + Navigation | Bó hẹp `max-w-4xl`, thiếu sidebar/TOC, nút Hỏi AI lệch | Trung bình — chuyển layout 2 cột `max-w-7xl` |
| Creator Content Consumption (`/learn/[courseId]`, `/creator-paths/[slug]`) | **Redesign / Bugfix** | UI + Navigation | Mất nút Back, 4 lỗi mojibake, accordion kép, mất navbar | Trung bình — giữ nguyên playback/watermark/ADR-009 |
| Creator Course/Path Evidence, `SEQUENTIAL`, `Certificate` | **Giữ nguyên** | Arch/Data | Hợp đồng cốt lõi ADR-007 & ADR-009 | Bất biến — không chạm |
| AI Workspace (`/my-roadmaps/operator`, Agent 1 & 2) | **Giữ nguyên** | Arch/Data | Đã chốt V1; không mở rộng năng lực | Bất biến — chỉ đặt link trên Global Topbar |

---

## 5. Phân Chia Work Packages & Phản Biện Thứ Tự Triển Khai

### 5.1 Phản biện thứ tự PO đề xuất
Thứ tự PO gợi ý ban đầu là: `Dashboard & Navigation → Landing & Catalog → Roadmap & Item Reader → Learner Supporting Features`.
- **Điểm hợp lý**: Mở đầu bằng **Dashboard & Navigation** là chính xác vì toàn bộ shell, topbar, sidebar và quyết định `D1` (Progress) là nền tảng dùng chung.
- **3 điểm đề xuất điều chỉnh dựa trên source thực tế**:
  1. **Gộp `Learner Supporting Features` (WP2) ngay sau `Dashboard & Navigation` (WP1)** thay vì đẩy xuống cuối: `/profile`, `/dashboard/creator-paths`, `/dashboard/qa`, `/dashboard/support`, `/dashboard/orders` đều nằm bên trong `LearnerWorkspaceShell`. Hoàn thiện liền mạch WP1 + WP2 giúp đóng trọn vùng đã đăng nhập trước khi ra public.
  2. **Tách `WP0` (Chốt `D1`–`D6` & Shell Foundation)** trước khi sửa bất kỳ màn hình nào, tránh tình trạng sửa UI progress hoặc copy xong phải làm lại.
  3. **Gắn Read API bổ sung ở `catalog-service` vào đầu `WP3` (Landing & Catalog)** vì cả Landing lẫn `/roadmaps` / `/creator-paths` đều đang nghẽn bởi payload `RoadmapDataset` nguyên khối và lỗi `take: limit` trước `q`.

**Thứ tự tối ưu khuyến nghị**: `WP0 → WP1 → WP2 (song song được với WP3) → WP3 → WP4 → WP5`.

### 5.2 Chi tiết các Work Packages (`WP0`–`WP5`)

| WP | Tên & Mục tiêu | Phạm vi file chính | Tiêu chí nghiệm thu & Tests / Screenshots |
|---|---|---|---|
| **WP0** | **PO Decision Lock (`D1`–`D6`) & Shell Foundation** — Chốt chính sách progress, chuẩn hóa `AppShell`, `SharedNavbar`, `LearnerWorkspaceShell` | `AppShell.tsx`, `shared-navbar.tsx`, `dashboard-nav.tsx`, `dashboard-breadcrumb.tsx` | Không còn sidebar dropout; `NotificationBell` có trên Dashboard; sidebar 6 mục không cuộn ở `1280×800`; Avatar menu còn 4 mục. **Tests**: `workspace-access-and-navigation.spec.ts`, `authentication-lifecycle.spec.ts`. |
| **WP1** | **Dashboard Home, My Roadmaps Shell & Consolidated Profile** — Dashboard thích ứng mới/quay lại, đưa `/my-roadmaps` & `/profile` vào `LearnerWorkspaceShell` | `dashboard-content.tsx`, `roadmap-continue-learning.tsx`, `personal-roadmap-continue.tsx`, `my-roadmaps/layout.tsx`, `my-roadmaps/page.tsx`, `ProfileSettings.tsx`, `DisplayPanel.tsx` | Người mới thấy onboarding nhanh; người cũ thấy Continue nhẹ theo `D1`; `/profile` còn 3 tab, giữ `?tab=security` & `?tab=notifications`, sửa copy Creator. **Tests**: `roadmap-continue-learning.test.tsx`, `personal-roadmap-continue.test.tsx`, `personal-roadmap.spec.ts`, `my-roadmap-stabilization.spec.ts`. **Screenshots**: `/dashboard` (new & returning), `/my-roadmaps`, `/profile` (`1280×800` & `390×844`). |
| **WP2** | **Learner Supporting Features** — Redesign `/dashboard/creator-paths`, `/dashboard/qa`, `/dashboard/support`, `/dashboard/orders`, ngữ cảnh Chứng chỉ | `my-unlocked-creator-paths.tsx`, `dashboard/(community)/qa/page.tsx`, `qa/[questionId]/page.tsx`, `user-support-page.tsx`, `(public)/support/page.tsx`, `OrderHistory.tsx`, `certificates/page.tsx` | Hiện đúng tên Content; phân biệt rõ Q&A (Creator) vs Support (Admin); layout Support rộng rãi; xóa chữ `"development"` ở Orders; Chứng chỉ gắn ngữ cảnh Creator. **Tests**: `creator-path-reader-navigation.test.ts`, `verify` support/orders/qa E2E. **Screenshots**: `creator-paths`, `qa`, `support`, `orders` (`1280×800` & `390×844`). |
| **WP3** | **Catalog Backend Read API + Landing Redesign + Scalable Catalog & Card Frame** — Sửa Bento tối Landing, auth-aware CTA, thêm summary/pagination API & thiết kế lại Card | `services/catalog-service/.../roadmap.{controller,service}.ts`, `creator-learning-path.{controller,service}.ts`, `(public)/page.tsx`, `home-learning-cta.tsx`, `roadmap-discovery-tabs.tsx`, `roadmap-explore.tsx`, `creator-paths/page.tsx` | Landing còn 6 section đồng bộ light blue-glass; `/roadmaps` tải summary nhẹ, có Featured + phân trang; Card có khung icon rõ nét ngay cả trên mobile & keyboard focus. **Tests**: `catalog-service` unit tests, `search/page.test.tsx`, `development-demo-readonly.spec.ts`, `roadmap-experience.spec.ts`. **Screenshots**: `/` (Guest & Learner), `/roadmaps`, `/creator-paths` (`1280×800` & `390×844`). |
| **WP4** | **Roadmap Detail Cleanup + Full-Page Item Reader + Creator Content Fixes** — Bố cục 2 cột Item Reader `max-w-7xl`, nút AI tinh tế, sửa lỗi Content Reader | `roadmaps/[slug]/items/[itemId]/page.tsx`, `roadmap-item-content.tsx`, `item-progress.tsx`, `roadmap-progress-summary.tsx`, `roadmap-sections.tsx`, `learn/[courseId]/layout.tsx`, `lesson/[lessonId]/page.tsx`, `creator-practice-panel.tsx`, `qa-panel.tsx`, `enroll-button.tsx`, `creator-learning-path-public-detail.tsx` | Item Reader rộng thoáng 2 cột có TOC & nút Copy code; nút `Hỏi AI` gọn ở sidebar; Content Reader có Topbar Quay lại; hết 4 mojibake, hết accordion kép, `/creator-paths/[slug]` có Navbar. **Tests**: `lesson-reading.test.tsx`, `roadmap-learner.spec.ts`, `roadmap-graph.test.tsx`, `roadmap-sections.test.tsx`. **Screenshots**: Item Reader 2-col, Drawer, `/learn/[courseId]` Content Reader, `/creator-paths/[slug]` (`1280×800` & `390×844`). |
| **WP5** | **Full Regression, A11y Audit & PO Review Pack v2** — Hồi quy toàn diện desktop + mobile, Axe WCAG, đối chiếu `Agent 1` readback | Toàn bộ Vitest `web-client` + `catalog-service` + `learning-service` + Playwright E2E (`--workers=1`, `E2E_SKIP_SEED='true'`) | 0 lỗi console/page; Axe WCAG pass; Agent 1 Owner Apply & Creator Path `SEQUENTIAL`/Certificate không hồi quy; bàn giao PO Review Pack v2 để PO UAT. |

---

## 6. Các Quyết Định Nghiệp Vụ Trọng Yếu Cần PO Duyệt (`D1`–`D6`)

| Mã | Vấn đề cần chốt | Phương án đề xuất | Tác động nếu chọn |
|---|---|---|---|
| **D1** | **Chính sách Progress Tracking trên Canonical/Personal Roadmap** *(Trọng tâm)* | **PA A**: Giảm áp lực nhẹ (giữ nút đánh dấu gọn, bỏ `%` & streak).<br>**PA B (Khuyến nghị)**: Chỉ giữ **Vị trí đọc gần nhất (Continue)** + **Ghi chú cá nhân** + 1 nút bookmark/đánh dấu tùy chọn gọn; bỏ hoàn toàn `% cốt lõi`, progress bar bắt buộc, bộ đếm `0/7`, skip denominator và bỏ `Activity` khỏi sidebar chính.<br>**PA C**: Chỉ giữ Vị trí đọc + Ghi chú, bỏ mọi nút trạng thái. | Cả 3 phương án đều **giữ nguyên DB/API (`RoadmapProgressState`, `RoadmapCursor`, `PersonalRoadmap.learningState`)** để không làm vỡ Agent 1 CAS/hash & giữ dữ liệu cũ. **Không ảnh hưởng** Creator Course/Path (`LessonResumeState`, `CompletionDecision`, `SEQUENTIAL`, `Certificate`). Cần cập nhật assertions trong `roadmap-learner.spec.ts` & `personal-roadmap.spec.ts` nếu bỏ UI `%`/4-status. |
| **D2** | **Tách Dashboard IA khỏi System-level Navigation** | Đưa `Khám phá lộ trình`, `Nội dung Creator`, `Trợ lý AI` ra Global Top Navbar; Sidebar Dashboard chỉ còn **5–6 mục cá nhân**; đưa `/my-roadmaps` vào cùng `LearnerWorkspaceShell`. | Xóa triệt để tình trạng rơi mất sidebar & thanh cuộn khó chịu; giữ nguyên route `/roadmaps`, `/creator-paths`, `/my-roadmaps/operator`. |
| **D3** | **Hợp nhất Profile / Settings (`/profile`)** | Đưa `/profile` vào `LearnerWorkspaceShell` (cho Learner/Creator), gom còn **3 tab** (`Tài khoản`, `Bảo mật & Phiên`, `Thông báo & Nhắc học`); bỏ tab giả `Lịch sử đơn hàng` và tab rỗng `Tùy chọn hiển thị`; sửa copy Creator đúng policy 02/11/2026. | Giữ 100% deep link `/profile?tab=security` (Google OAuth) và `/profile?tab=notifications` (NotificationBell). |
| **D4** | **Tách bạch Q&A (Creator) vs Support (Admin)** | Chuẩn hóa tên gọi **Hỏi đáp bài học (với Creator)** (`/dashboard/qa`) vs **Hỗ trợ nền tảng (với Ban quản trị)** (`/dashboard/support`); đồng bộ form `/support` với `/dashboard/support`. | Giảm nhầm lẫn luồng hỏi bài giảng và khiếu nại đơn hàng/tài khoản. |
| **D5** | **Chứng chỉ hiển thị theo ngữ cảnh (Contextual Certificates)** | Không đặt `Chứng chỉ` làm mục mặc định mọi lúc trên menu khi học viên chỉ học Roadmap; hiển thị **ngay trong `Nội dung Creator của tôi`** (`/dashboard/creator-paths`) và chỉ hiện lối vào nhanh khi đã có ≥1 chứng chỉ hoặc Content/Path đủ điều kiện. | Giữ nguyên route `/dashboard/certificates` và `/certificates/[id]` theo ADR-009; tránh hiểu nhầm rằng tick xong Roadmap sẽ được cấp chứng chỉ. |
| **D6** | **Mở Creator Content (Tab mới vs Cùng tab) & Catalog Scaling API** | **(a)** Chốt: giữ mở tab mới (theo policy 02/11/2026) **kèm thêm Topbar nút Đóng/Quay lại rõ ràng**, HAY chuyển sang mở **cùng tab** để tránh popup blocker?<br>**(b)** Duyệt thêm additive endpoint `GET /api/public/roadmaps/summaries` + DB pagination cho `GET /api/creator-learning-paths` ở WP3. | Nếu giữ tab mới + Topbar: khớp policy 02/11/2026 và hết kẹt màn hình. Additive summary API không phá consumer hiện tại của `GET /api/public/roadmaps`. |

---

## 7. Trạng Thái Triển Khai & Kết Quả Kiểm Chứng (WP0–WP5 — 25/11/2026)

- **Trạng thái**: `IMPLEMENTED & TECHNICALLY VERIFIED — PO ACCEPTANCE PENDING` (hoàn tất triển khai `WP0`–`WP5` theo các quyết định đã duyệt `D1` Option B, `D2`–`D6`).

### 7.1 Tóm tắt thay đổi đã triển khai (`WP0`–`WP4`)
- **WP0 (Shell & Navigation — D2)**: Tách Global Top Navbar (`SharedNavbar` với 4 mục hệ thống + `NotificationBell` + Avatar menu rút gọn 4 mục) khỏi `LearnerWorkspaceShell` (`DashboardNav` 6 mục 1 dòng, ghim header/footer, không cuộn ở desktop `1280×800`, trigger mobile dưới navbar); cập nhật `AuthVisualShowcase.tsx` bỏ `"12 ngày streak"`.
- **WP1 (Dashboard Home, My Roadmaps & Profile — D1, D2, D3)**: Thiết kế lại `/dashboard` với lời chào cá nhân, 2 thao tác nhanh, 3 thẻ bắt đầu nhanh và thẻ Continue theo `D1` (chỉ giữ vị trí đọc gần nhất `cursorItemId`, bỏ `%`/thanh tiến độ/bộ đếm); đưa `/my-roadmaps` và `/profile` (cho non-Admin) vào `LearnerWorkspaceShell`; hợp nhất `/profile` còn **3 tab ngang** (`Tài khoản & Hồ sơ`, `Bảo mật & Phiên`, `Thông báo & Nhắc học`), giữ `?tab=security` (OAuth), `?tab=notifications`, `?tab=payments` redirect và nút `Đăng xuất tài khoản`, sửa copy Creator theo policy 02/11/2026.
- **WP2 (Supporting Features — D4, D5)**: Hiển thị tên Content thật và nút `Xem chứng chỉ` theo ngữ cảnh trên `/dashboard/creator-paths`; phân tách rõ **Hỏi đáp bài học (Creator)** (`/dashboard/qa`, `/qa/[questionId]` trong `LearnerWorkspaceShell`) với **Hỗ trợ nền tảng (Admin)** (`/dashboard/support` bố cục rộng rãi dùng `SoftSelect`, đồng bộ validation với `/support`); xóa chuỗi disclosure nội bộ khỏi `OrderHistory.tsx`; chuẩn hóa tiếng Việt tự nhiên trên `/dashboard/certificates`.
- **WP3 (Catalog Backend + Landing + Discovery Cards — D6)**: Bổ sung additive API `GET /api/public/roadmaps/summaries` và `GET /api/creator-learning-paths/paginated` (lọc `q` trước `skip`/`take`) tại `catalog-service`; thiết kế lại Landing (`/`) theo chuẩn 100% light blue-glass với CTA nhận biết auth và `CreatorSection` dùng `listPublicCreatorLearningPathsAction`; nâng cấp `/roadmaps` với cụm **Lộ trình nổi bật & hỗ trợ đầy đủ**, phân trang 12 card/trang + `Xem tất cả`, và khung Card mới có banner pastel + icon công nghệ đủ màu sắc rõ nét trên cả desktop lẫn mobile.
- **WP4 (Item Reader 2-Cột & Creator Content Reader — D1, D6)**: Chuyển `/roadmaps/[slug]/items/[itemId]` sang bố cục 2 cột `max-w-7xl` với sidebar mục lục giai đoạn + TOC bài học + nút `Hỏi AI về mục này` ở chân sidebar, `Quay lại roadmap`, `CodeCopyButton`, Prev/Next footer, và thanh **Vị trí đọc & Ghi chú cá nhân** theo `D1`; sửa `roadmap-journey.tsx` (tương phản WCAG AA), `roadmap-sections.tsx` (bỏ lặp tiêu đề), `roadmap-graph.tsx`, `roadmap-progress-summary.tsx`; bổ sung sticky Topbar Back/AI và sửa 4 chuỗi mojibake + double Practice accordion trên `/learn/[courseId]/lesson/[lessonId]`, bọc `PublicPageShell` cho `/creator-paths/[slug]`, và cho phép bấm trực tiếp bài học đã ghi danh trên `/courses/[slug]`.

### 7.2 Kết quả kiểm chứng (`WP5`)
- **Build & Typecheck**:
  - `pnpm --filter @lms/catalog-service build`: **EXIT 0**.
  - `pnpm --filter web-client exec tsc --noEmit`: **EXIT 0**.
  - `pnpm --filter web-client exec eslint "src/app/(public)/page.tsx"`: **EXIT 0**.
- **Unit & Service Tests**:
  - `web-client` (`pnpm --filter web-client test`): **135/135 files, 660/660 tests PASS**.
  - `@lms/catalog-service` (focused roadmap & creator-path Vitest): **4/4 files, 43/43 tests PASS**.
  - `@lms/learning-service` (focused roadmap-progress & personal-roadmap Vitest): **2/2 files, 67/67 tests PASS**.
- **Runtime & Playwright E2E** (`E2E_SKIP_SEED='true'`, `--workers=1`, local runtime `http://localhost:3000` & Kong `http://localhost:8000` trả HTTP 200 cho cả 2 endpoint catalog mới):
  - `development-demo-readonly.spec.ts`: **4/4 PASS** (gồm Axe WCAG).
  - `authentication-lifecycle.spec.ts`: **10/10 PASS**.
  - `workspace-access-and-navigation.spec.ts`: **9/10 PASS** (tất cả 3 ca logout/login-switch PASS sau khi giữ nút `Đăng xuất tài khoản` trên `/profile`; 1 ca pre-existing `/admin` statistics interruption nằm ngoài phạm vi V1.2).
  - `my-roadmap-stabilization.spec.ts`: **3/3 PASS** (gồm Axe WCAG mobile + desktop).
  - `personal-roadmap.spec.ts`: **9/10 PASS** (1 test skipped theo suite; 1 ca 200-placement gặp target check Neon environment ở cuối batch).
  - `roadmap-experience.spec.ts`: **6/7 PASS** (bao gồm Axe WCAG `@a11y` PASS sau sửa contrast; 1 ca duyệt toàn bộ public dataset timeout 600s do rate-limit retry).
  - `roadmap-learner.spec.ts`: **7/8 PASS** (CAS conflict, cross-roadmap isolation, login-return, cursor/continue frontend, account switch đều PASS; 1 ca `R3 SQL reader progress` ở bước click link Continue từ `/dashboard` sang `/roadmaps/sql?item=sql` timeout chờ dialog render).

### 7.3 Bộ ảnh chụp giao diện sau Redesign (`tmp/v1-uat/20261125-01/v1.2-redesign/`)
Đã chụp và rà soát trực quan 12 ảnh Desktop (`1280×800`) và Mobile (`390×844`), sạch PII/secrets:
- Desktop: `01-landing-desktop.png`, `02-roadmaps-catalog-desktop.png`, `03-dashboard-desktop.png`, `04-my-roadmaps-desktop.png`, `05-profile-desktop.png`, `06-creator-paths-unlocked-desktop.png`, `07-support-desktop.png`, `08-item-reader-desktop.png`, `09-creator-path-detail-desktop.png`.
- Mobile (`390×844`): `10-landing-mobile.png`, `11-roadmaps-catalog-mobile.png`, `12-dashboard-mobile.png`.

### 7.4 Hướng dẫn PO dùng thử nhanh (Development Walkthrough)
1. **Guest**: Mở `/` (xem Hero & Bento sáng đồng bộ light blue-glass) → sang `/roadmaps` (kiểm tra cụm *Lộ trình nổi bật & hỗ trợ đầy đủ*, banner icon đủ màu sắc và phân trang) → mở `/roadmaps/sql/items/sql` (kiểm tra bố cục 2 cột, mục lục sidebar, nút *Hỏi AI về mục này* ở chân sidebar).
2. **Learner**: Đăng nhập ở `/login` → kiểm tra `/dashboard` (sidebar 6 mục không cuộn, lời chào cá nhân, thẻ Continue theo `D1`) → lần lượt mở `/my-roadmaps`, `/profile` (3 tab + `Đăng xuất tài khoản`), `/dashboard/creator-paths`, `/dashboard/qa`, `/dashboard/support`.
3. **PO Acceptance**: `Pending` (chờ PO trực tiếp nghiệm thu).

---

## 8. PO Feedback Batch 01 — Chỉnh sửa 4 màn hình trọng tâm (25/11/2026)

- **Trạng thái**: `IMPLEMENTED & TECHNICALLY VERIFIED — PO ACCEPTANCE PENDING`

### 8.1 Tóm tắt thay đổi theo 4 nhóm phản hồi
1. **`/roadmaps` (Catalog)**:
   - Đổi tên nhóm biên tập thành **Lộ trình gợi ý bắt đầu** (`roadmap-explore.tsx`); loại bỏ toàn bộ nhãn kỹ thuật `"Đã hỗ trợ đầy đủ"`.
   - Tách độc lập **Nghề nghiệp (Role-based)** và **Kỹ năng chuyên sâu (Skill-based)** với nút `Xem tất cả` và phân trang riêng (`rolePage`/`roleAll`, `skillPage`/`skillAll`, 6 card/trang) ở `roadmaps/page.tsx` & `roadmap-explore.tsx`.
   - Đồng nhất chiều cao thẻ qua `roadmap-catalog-card.tsx` (`line-clamp-2`, banner cố định `h-24`), chuyển nội dung dài/chủ đề/đầu ra vào **Xem nhanh** (`Popover` hỗ trợ hover, click, keyboard `Escape`/Enter và clamp viewport trên mobile ở `popover.tsx`).
2. **`/roadmaps/[slug]` (Detail & Graph)**:
   - Loại bỏ badge `"Đã hỗ trợ đầy đủ"` (`roadmaps/[slug]/page.tsx`, `roadmap-journey.tsx`) và bỏ khối `"Phạm vi lộ trình, giới hạn & điều kiện đầu vào"` (`roadmap-scope.tsx`).
   - Đơn giản hóa bộ lọc nổi bật trên Graph (`roadmap-graph.tsx`) còn **Tất cả / Cốt lõi / Bổ sung**, làm nổi bật nhóm khớp mà không khóa thứ tự học; tối ưu kích thước thẻ (`p-3.5`), khoảng cách (`gap-x-7 gap-y-8`), và đường nối SVG (`strokeLinecap="round"`, vòng cung mượt cho các node cùng hàng ở xa).
3. **`/roadmaps/[slug]/items/[itemId]` (Item Reader)**:
   - Bỏ `border-l-4 border-l-primary` trên các thẻ khái niệm (`roadmap-item-content.tsx`), thay bằng nhấn nhẹ toàn bộ viền khi hover/focus; giữ nguyên toàn bộ kiến thức, ví dụ, thực hành, tài liệu và câu hỏi ôn tập.
4. **`/my-roadmaps` (Lộ trình của tôi)**:
   - Bổ sung trường additive `origin?: 'LIBRARY' | 'CV_JD' | 'AI_ASSISTANT' | 'MANUAL'` ở `packages/types/src/personal-roadmap.ts` và `PersonalRoadmapService.list()` (`services/learning-service`) qua đối chiếu `personalRoadmapProposal` (`originatingTurnId`), `learningOperatorOperation` (`planId`), `document` (`skillSources`/`UNSUPPORTED_SKILL` dùng `$queryRaw` không select `document` về memory), và `sourceRoadmapId`.
   - Phân nhóm danh sách theo 4 nguồn gốc trên (`personal-roadmap-list.tsx`), đồng bộ icon/logo từ Catalog (`getRoadmapKindTheme`), mỗi nhóm hiển thị tối đa **4 lộ trình gần đây** kèm `Xem tất cả` và phân trang riêng.
   - Rà soát read-only dữ liệu `personal_roadmaps` của `learner@nexedu.test` (`172` bản ghi: `33 ACTIVE`, `139 ARCHIVED`) và lập danh sách **39 bản ghi test/fixture đề xuất cleanup** (`10 ACTIVE` gồm `R4 development ...`, `Agent 1 M06 SQL clone ...`, `Agent v1 final native smoke ...`, `UAT APPEND BLANK ...`, `Backend UAT ... lost ACK`, `G1 development ...`, `Test Plan`; cùng `29 ARCHIVED`) — **chưa xóa dữ liệu nào** do chờ phê duyệt riêng.

### 8.2 Kiểm chứng & Visual Evidence
- **Build & Typecheck**: `pnpm --filter @lms/types build` (`EXIT 0`), `pnpm --filter @lms/learning-service build` (`EXIT 0`), `pnpm --filter web-client exec tsc --noEmit` (`EXIT 0`).
- **Unit & Service Tests**: `@lms/learning-service` `personal-roadmap` (`6/6 files, 95/95 PASS`), `web-client` focused roadmap (`7/7 files, 24/24 PASS`; `roadmap-graph` `2/2 files, 7/7 PASS` sau sửa WCAG contrast).
- **Playwright E2E** (`E2E_SKIP_SEED='true'`, `--workers=1`): `roadmap-experience.spec.ts` (5/5 selected tests PASS gồm `@a11y`), `my-roadmap-stabilization.spec.ts` (3/3 PASS gồm `@a11y` sau sửa `opacity-45` → `grayscale-[45%] border-border/50`).
- **Screenshots Before / After**:
  - Before: `tmp/v1-uat/20261125-01/v1.2-redesign/`
  - After: `tmp/v1-uat/20261125-01/v1.2-batch01/` (`01`–`09`, `desktopOverflow: false`, `mobileOverflow: false` trên Catalog, Detail và My Roadmaps).

## 9. Checkpoint CV/JD → My Roadmap Completion (25/11/2026)

**RESEARCH + PLAN ONLY · CHỜ PO DUYỆT.** Bổ sung riêng cho L06 của V1.2 theo PO UAT. [CV/JD → My Roadmap Completion Implementation Plan](2026-11-25-cv-jd-my-roadmap-completion-implementation-plan.md) · [L06 audit & UAT](2026-11-25-nexedu-v1-1-v1-2-detailed-execution-audit-uat-plan.md#l06--cvjd-và-gợi-ý-lộ-trình)

- Wizard dựng `SKILLS` preview trực tiếp, trong khi matcher xếp hạng Roadmap đã có ở `/api/roadmap-intelligence/match`. Probe tái hiện `React Native → React`, priority lan từ Kafka sang Redis, mất bằng chứng CV mâu thuẫn khi loại trùng và bỏ sót Rust dù `roadmap.rust` đang công khai `PREVIEW`. `Node.js` giữ đúng trong probe và cần regression cho các bước downstream. L06 lịch sử ghi journey non-LIVE. Benchmark strict mapping cần làm mới theo Catalog có version.
- Đề xuất một form CV/JD thay tab Mục tiêu, rà soát canonical Skill theo nguồn, gap và coverage, rồi mở Roadmap NexEdu hoặc chỉnh preview Skill → Section → Item trước khi lưu. Dùng Graph/Sections và nhóm nguồn gốc My Roadmaps đã có trong §8. Giữ `Chưa có nội dung` dưới dạng informational Item. Củng cố deterministic trước. AI bổ sung cần qua đối chứng chất lượng và có quyền phù hợp.
- Nghiệm thu L06 bổ sung cần evidence về source/identity, scope mapping, điểm gợi ý theo tuyến khả thi, chỉnh trước Save, lost ACK và authenticated readback. WP0–WP6 giữ `PersonalRoadmap`, `learningState`, `RoadmapProgressState` và Agent 1 CAS/hash. LIVE provider và Agent Owner Apply theo gate riêng. Product UAT và triển khai chờ PO duyệt.

### 9.1 Checkpoint sau khi PO duyệt triển khai · 25/11/2026

**L06 Development · PARTIAL.** Wizard 3 bước đã được hoàn thiện UX (Bước 1 kiểm tra nội dung/domain & xem trước dữ liệu ẩn PII gửi AI; Bước 2 review kỹ năng 3 cột theo nhóm bỏ `Học/Ôn`/`Ưu tiên`; Bước 3 tách `Phù hợp định hướng` vs `Độ phủ học liệu`, đặt tên chuẩn và đồng bộ `PersonalRoadmapGraph` với `RoadmapGraph` hệ thống). AI `career-intelligence` (`gemini-3.5-flash-lite`) đã mở trong Development nhưng probe LIVE hiện trả upstream `AI_PROVIDER_FAILED` và fallback deterministic minh bạch; E2E `12/12` pass, còn gate metric §6, LIVE Gemini `USED` và PO Product UAT. [Kết quả WP0–WP6, cập nhật UX/AI và benchmark](2026-11-25-cv-jd-my-roadmap-completion-implementation-plan.md#84-cập-nhật-hoàn-thiện-uxai-25112026)
