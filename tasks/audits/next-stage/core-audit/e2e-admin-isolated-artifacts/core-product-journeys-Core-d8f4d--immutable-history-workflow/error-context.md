# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: core-product-journeys.spec.ts >> Core product journeys >> A2 admin moderation view exposes reason and immutable history workflow
- Location: tests\e2e\core-product-journeys.spec.ts:185:7

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('heading', { name: /Vận hành nội dung|khóa học|course/i })
Expected: visible
Error: strict mode violation: getByRole('heading', { name: /Vận hành nội dung|khóa học|course/i }) resolved to 2 elements:
    1) <h1 class="font-extrabold tracking-tight text-foreground text-2xl md:text-3xl">Vận hành nội dung</h1> aka getByRole('heading', { name: 'Vận hành nội dung' })
    2) <h3 class="font-bold text-foreground text-lg">Đang tải danh sách khóa học...</h3> aka getByRole('heading', { name: 'Đang tải danh sách khóa học...' })

Call log:
  - Expect "toBeVisible" with timeout 5000ms
  - waiting for getByRole('heading', { name: /Vận hành nội dung|khóa học|course/i })

```

# Page snapshot

```yaml
- generic [active] [ref=f1e1]:
  - button "Open Next.js Dev Tools" [ref=f1e7] [cursor=pointer]
  - alert [ref=f1e11]
  - status "Thông báo"
  - generic [ref=f1e12]:
    - complementary "Điều hướng quản trị" [ref=f1e13]:
      - generic [ref=f1e14]:
        - link [ref=f1e15] [cursor=pointer]:
          - /url: /
          - img "NEXT Edu Logo" [ref=f1e16]
          - generic [ref=f1e17]:
            - paragraph [ref=f1e18]: NEXT Edu Admin
            - paragraph [ref=f1e19]: Bảng vận hành LMS
        - navigation "Điều hướng quản trị" [ref=f1e20]:
          - generic [ref=f1e21]:
            - paragraph [ref=f1e22]: Tổng quan
            - link [ref=f1e23] [cursor=pointer]:
              - /url: /admin
              - generic [ref=f1e30]:
                - paragraph [ref=f1e31]: Bảng điều khiển
                - paragraph [ref=f1e32]: Chỉ số vận hành và việc cần xử lý
          - generic [ref=f1e33]:
            - paragraph [ref=f1e34]: Người dùng & Creator
            - link [ref=f1e35] [cursor=pointer]:
              - /url: /admin/users
              - generic [ref=f1e42]:
                - paragraph [ref=f1e43]: Người dùng
                - paragraph [ref=f1e44]: Vai trò, trạng thái, tài khoản
            - link [ref=f1e45] [cursor=pointer]:
              - /url: /admin/instructor-requests
              - generic [ref=f1e50]:
                - paragraph [ref=f1e51]: Đơn Creator
                - paragraph [ref=f1e52]: Duyệt hồ sơ trở thành Creator
            - link [ref=f1e53] [cursor=pointer]:
              - /url: /admin/support
              - generic [ref=f1e57]:
                - paragraph [ref=f1e58]: Hỗ trợ
                - paragraph [ref=f1e59]: Ticket từ học viên và Creator
          - generic [ref=f1e60]:
            - paragraph [ref=f1e61]: Nội dung học tập
            - link [ref=f1e62] [cursor=pointer]:
              - /url: /admin/courses
              - generic [ref=f1e66]:
                - paragraph [ref=f1e67]: Nội dung
                - paragraph [ref=f1e68]: Theo dõi và ẩn nội dung khi cần
            - link [ref=f1e69] [cursor=pointer]:
              - /url: /admin/technology
              - generic [ref=f1e74]:
                - paragraph [ref=f1e75]: Cập nhật công nghệ
                - paragraph [ref=f1e76]: Biên tập learning opportunities
            - link [ref=f1e77] [cursor=pointer]:
              - /url: /admin/categories
              - generic [ref=f1e83]:
                - paragraph [ref=f1e84]: Danh mục
                - paragraph [ref=f1e85]: Nhóm chủ đề và thứ tự hiển thị
            - link [ref=f1e86] [cursor=pointer]:
              - /url: /admin/reviews
              - generic [ref=f1e90]:
                - paragraph [ref=f1e91]: Đánh giá
                - paragraph [ref=f1e92]: Gắn cờ và xử lý review vi phạm
            - link [ref=f1e93] [cursor=pointer]:
              - /url: /admin/learning-foundation
              - generic [ref=f1e99]:
                - paragraph [ref=f1e100]: Learning foundation
                - paragraph [ref=f1e101]: Taxonomy, path version và freshness
          - generic [ref=f1e102]:
            - paragraph [ref=f1e103]: Thanh toán & doanh thu
            - link [ref=f1e104] [cursor=pointer]:
              - /url: /admin/revenue
              - generic [ref=f1e108]:
                - paragraph [ref=f1e109]: Doanh thu
                - paragraph [ref=f1e110]: GMV, phí nền tảng, top khóa học
            - link [ref=f1e111] [cursor=pointer]:
              - /url: /admin/orders
              - generic [ref=f1e116]:
                - paragraph [ref=f1e117]: Đơn hàng
                - paragraph [ref=f1e118]: Vận hành order và lịch sử lifecycle bất biến
          - generic [ref=f1e119]:
            - paragraph [ref=f1e120]: Vận hành hệ thống
            - link [ref=f1e121] [cursor=pointer]:
              - /url: /admin/settings
              - generic [ref=f1e126]:
                - paragraph [ref=f1e127]: Cấu hình
                - paragraph [ref=f1e128]: Phí, payout, thanh toán, bảo mật
            - link [ref=f1e129] [cursor=pointer]:
              - /url: /admin/notifications
              - generic [ref=f1e134]:
                - paragraph [ref=f1e135]: Thông báo
                - paragraph [ref=f1e136]: Lịch sử thông báo hệ thống
          - generic [ref=f1e137]:
            - paragraph [ref=f1e138]: Nhật ký & lỗi
            - link [ref=f1e139] [cursor=pointer]:
              - /url: /admin/audit-log
              - generic [ref=f1e144]:
                - paragraph [ref=f1e145]: Audit log
                - paragraph [ref=f1e146]: Dấu vết thao tác nhạy cảm
            - link [ref=f1e147] [cursor=pointer]:
              - /url: /admin/dlq
              - generic [ref=f1e151]:
                - paragraph [ref=f1e152]: DLQ
                - paragraph [ref=f1e153]: Retry hoặc resolve sự kiện lỗi
        - generic [ref=f1e154]:
          - button "Thoát Admin" [ref=f1e155]
          - generic [ref=f1e156]:
            - generic [ref=f1e157]: "N"
            - generic [ref=f1e158]:
              - paragraph [ref=f1e159]: NexEdu Admin
              - paragraph [ref=f1e160]: ADMIN
    - main [ref=f1e162]:
      - generic [ref=f1e164]:
        - generic [ref=f1e167]:
          - generic [ref=f1e168]: Nội dung
          - heading "Vận hành nội dung" [level=1] [ref=f1e170]
          - paragraph [ref=f1e171]: Theo dõi nội dung do Creator publish; Admin chỉ can thiệp khi cần ẩn hoặc archive theo policy.
        - generic [ref=f1e172]:
          - generic [ref=f1e173]:
            - generic [ref=f1e174]: Danh sách khóa học
            - generic [ref=f1e176]:
              - textbox "Tìm theo tên khóa học..." [ref=f1e181]
              - combobox "Lọc theo trạng thái" [ref=f1e184]:
                - option "Tất cả trạng thái" [selected]
                - option "Bản nháp"
                - option "Đã xuất bản"
                - option "Đã lưu trữ"
          - generic [ref=f1e185]:
            - table [ref=f1e188]:
              - rowgroup [ref=f1e189]:
                - row [ref=f1e190]:
                  - columnheader [ref=f1e191]:
                    - checkbox "Chọn tất cả khóa học" [ref=f1e192]
                  - columnheader "Tiêu đề" [ref=f1e193]
                  - columnheader "Danh mục" [ref=f1e194]
                  - columnheader "Trạng thái" [ref=f1e195]
                  - columnheader "Giá" [ref=f1e196]
                  - columnheader "Ghi danh" [ref=f1e197]
                  - columnheader "Ngày tạo" [ref=f1e198]
                  - columnheader "Hành động" [ref=f1e199]
              - rowgroup [ref=f1e200]:
                - row [ref=f1e201]:
                  - cell [ref=f1e202]:
                    - 'checkbox "Chọn khóa học Timeout HTTP: Bản thực hành nâng cao (Demo phát triển)" [ref=f1e203]'
                  - 'cell "Timeout HTTP: Bản thực hành nâng cao (Demo phát triển)" [ref=f1e204]'
                  - cell "-" [ref=f1e205]
                  - cell "Đã xuất bản" [ref=f1e206]
                  - cell "99000 đ" [ref=f1e209]
                  - cell "0" [ref=f1e210]
                  - cell "7/10/2026" [ref=f1e211]
                  - cell [ref=f1e212]:
                    - generic [ref=f1e213]:
                      - button "Ẩn" [ref=f1e214]
                      - button "Lịch sử" [ref=f1e215]
                - row [ref=f1e216]:
                  - cell [ref=f1e217]:
                    - 'checkbox "Chọn khóa học Timeout HTTP: Xác minh trước khi thử lại (Demo phát triển)" [ref=f1e218]'
                  - 'cell "Timeout HTTP: Xác minh trước khi thử lại (Demo phát triển)" [ref=f1e219]'
                  - cell "-" [ref=f1e220]
                  - cell "Đã xuất bản" [ref=f1e221]
                  - cell "0 đ" [ref=f1e224]
                  - cell "9" [ref=f1e225]
                  - cell "7/10/2026" [ref=f1e226]
                  - cell [ref=f1e227]:
                    - generic [ref=f1e228]:
                      - button "Ẩn" [ref=f1e229]
                      - button "Lịch sử" [ref=f1e230]
                - row [ref=f1e231]:
                  - cell [ref=f1e232]:
                    - checkbox "Chọn khóa học Triển khai ứng dụng với Docker Compose" [ref=f1e233]
                  - cell "Triển khai ứng dụng với Docker Compose" [ref=f1e234]
                  - cell "-" [ref=f1e235]
                  - cell "Đã xuất bản" [ref=f1e236]
                  - cell "29000 đ" [ref=f1e239]
                  - cell "0" [ref=f1e240]
                  - cell "7/10/2026" [ref=f1e241]
                  - cell [ref=f1e242]:
                    - generic [ref=f1e243]:
                      - button "Ẩn" [ref=f1e244]
                      - button "Lịch sử" [ref=f1e245]
                - row [ref=f1e246]:
                  - cell [ref=f1e247]:
                    - checkbox "Chọn khóa học Spring Boot API có validation và kiểm thử" [ref=f1e248]
                  - cell "Spring Boot API có validation và kiểm thử" [ref=f1e249]
                  - cell "-" [ref=f1e250]
                  - cell "Đã xuất bản" [ref=f1e251]
                  - cell "19000 đ" [ref=f1e254]
                  - cell "0" [ref=f1e255]
                  - cell "7/10/2026" [ref=f1e256]
                  - cell [ref=f1e257]:
                    - generic [ref=f1e258]:
                      - button "Ẩn" [ref=f1e259]
                      - button "Lịch sử" [ref=f1e260]
                - row [ref=f1e261]:
                  - cell [ref=f1e262]:
                    - checkbox "Chọn khóa học Java Collections qua quản lý sách" [ref=f1e263]
                  - cell "Java Collections qua quản lý sách" [ref=f1e264]
                  - cell "-" [ref=f1e265]
                  - cell "Đã xuất bản" [ref=f1e266]
                  - cell "0 đ" [ref=f1e269]
                  - cell "4" [ref=f1e270]
                  - cell "7/10/2026" [ref=f1e271]
                  - cell [ref=f1e272]:
                    - generic [ref=f1e273]:
                      - button "Ẩn" [ref=f1e274]
                      - button "Lịch sử" [ref=f1e275]
                - row [ref=f1e276]:
                  - cell [ref=f1e277]:
                    - checkbox "Chọn khóa học SQL cho báo cáo đơn giản" [ref=f1e278]
                  - cell "SQL cho báo cáo đơn giản" [ref=f1e279]
                  - cell "-" [ref=f1e280]
                  - cell "Đã xuất bản" [ref=f1e281]
                  - cell "0 đ" [ref=f1e284]
                  - cell "0" [ref=f1e285]
                  - cell "7/10/2026" [ref=f1e286]
                  - cell [ref=f1e287]:
                    - generic [ref=f1e288]:
                      - button "Ẩn" [ref=f1e289]
                      - button "Lịch sử" [ref=f1e290]
                - row [ref=f1e291]:
                  - cell [ref=f1e292]:
                    - checkbox "Chọn khóa học Git trong dự án nhóm" [ref=f1e293]
                  - cell "Git trong dự án nhóm" [ref=f1e294]
                  - cell "-" [ref=f1e295]
                  - cell "Đã xuất bản" [ref=f1e296]
                  - cell "0 đ" [ref=f1e299]
                  - cell "0" [ref=f1e300]
                  - cell "7/10/2026" [ref=f1e301]
                  - cell [ref=f1e302]:
                    - generic [ref=f1e303]:
                      - button "Ẩn" [ref=f1e304]
                      - button "Lịch sử" [ref=f1e305]
                - row [ref=f1e306]:
                  - cell [ref=f1e307]:
                    - checkbox "Chọn khóa học Đọc API và xử lý trạng thái giao diện" [ref=f1e308]
                  - cell "Đọc API và xử lý trạng thái giao diện" [ref=f1e309]
                  - cell "-" [ref=f1e310]
                  - cell "Đã xuất bản" [ref=f1e311]
                  - cell "0 đ" [ref=f1e314]
                  - cell "1" [ref=f1e315]
                  - cell "7/10/2026" [ref=f1e316]
                  - cell [ref=f1e317]:
                    - generic [ref=f1e318]:
                      - button "Ẩn" [ref=f1e319]
                      - button "Lịch sử" [ref=f1e320]
                - row [ref=f1e321]:
                  - cell [ref=f1e322]:
                    - checkbox "Chọn khóa học M3 Media delivery acceptance 1790947311453" [ref=f1e323]
                  - cell "M3 Media delivery acceptance 1790947311453" [ref=f1e324]
                  - cell "-" [ref=f1e325]
                  - cell "Đã xuất bản" [ref=f1e326]
                  - cell "0 đ" [ref=f1e329]
                  - cell "1" [ref=f1e330]
                  - cell "2/10/2026" [ref=f1e331]
                  - cell [ref=f1e332]:
                    - generic [ref=f1e333]:
                      - button "Ẩn" [ref=f1e334]
                      - button "Lịch sử" [ref=f1e335]
                - row [ref=f1e336]:
                  - cell [ref=f1e337]:
                    - checkbox "Chọn khóa học P2 published price acceptance 1790531368621" [ref=f1e338]
                  - cell "P2 published price acceptance 1790531368621" [ref=f1e339]
                  - cell "JavaScript" [ref=f1e340]
                  - cell "Đã xuất bản" [ref=f1e341]
                  - cell "4800 đ" [ref=f1e344]
                  - cell "0" [ref=f1e345]
                  - cell "28/9/2026" [ref=f1e346]
                  - cell [ref=f1e347]:
                    - generic [ref=f1e348]:
                      - button "Ẩn" [ref=f1e349]
                      - button "Lịch sử" [ref=f1e350]
            - generic [ref=f1e351]:
              - paragraph [ref=f1e352]: Trang 1 / 3 (23 kết quả)
              - generic [ref=f1e353]:
                - button "Trước" [disabled]
                - button "Sau" [ref=f1e354]
```

# Test source

```ts
  88  |     await login(page, freeStudent, '/dashboard');
  89  |     await page.goto('/dashboard/qa');
  90  |     await expect(page.getByRole('heading', { name: /hỏi đáp của tôi/i })).toBeVisible();
  91  |     await page.getByRole('link', { name: /How should I resume this lesson/i }).click();
  92  |     await expect(page).toHaveURL(/\/qa\//);
  93  |     await expect(page.getByRole('heading', { name: /How should I resume this lesson/i })).toBeVisible();
  94  | 
  95  |     const answer = `Core browser answer ${Date.now()}`;
  96  |     await context.clearCookies();
  97  |     await page.evaluate(() => window.localStorage.clear());
  98  |     await login(page, instructor, '/instructor');
  99  |     await page.goto('/instructor/qa');
  100 |     await expect(page.getByRole('heading', { name: /Hộp thư Hỏi & Đáp/i })).toBeVisible();
  101 |     await page.getByLabel('Chọn khóa học để xem Q&A').selectOption(freeCourseId);
  102 |     await expect(page.getByText('How should I resume this lesson?')).toBeVisible();
  103 |     await page.getByPlaceholder(/Nhập câu trả lời giải đáp cho học viên/i).fill(answer);
  104 |     await page.getByRole('button', { name: 'Trả lời', exact: true }).click();
  105 | 
  106 |     await context.clearCookies();
  107 |     await page.evaluate(() => window.localStorage.clear());
  108 |     await login(page, freeStudent, '/dashboard');
  109 |     await page.goto('/dashboard/qa');
  110 |     await page.getByRole('link', { name: /How should I resume this lesson/i }).click();
  111 |     await expect(page).toHaveURL(/\/qa\//);
  112 |     await expect(page.getByText(answer)).toBeVisible();
  113 |   });
  114 | 
  115 |   test('S4 paid learner completes the required assessment and verifies certificate', async ({ page }) => {
  116 |     await login(page, paidStudent, '/dashboard');
  117 |     await page.goto(`/learn/${paidCourseId}`);
  118 |     await page.waitForURL(new RegExp(`/learn/${paidCourseId}/lesson/`));
  119 |     await expect(page.getByRole('main')).toBeVisible();
  120 |     await expect(page.getByRole('heading', { name: 'Bài đánh giá bắt buộc' })).toBeVisible();
  121 |     await page.getByRole('button', { name: 'Bắt đầu bài đánh giá' }).click();
  122 |     await page.getByText('A longer timeout').click();
  123 |     await expect(page.getByRole('button', { name: 'Nộp bài' })).toBeEnabled();
  124 |     await page.getByRole('button', { name: 'Nộp bài' }).click();
  125 |     await expect(page.getByText(/Kết quả:\s*0%.*Chưa đạt/)).toBeVisible();
  126 |     await page.getByRole('button', { name: 'Thử lại' }).click();
  127 |     await page.getByText('An idempotency key').click();
  128 |     await page.getByRole('button', { name: 'Nộp bài' }).click();
  129 |     await expect(page.getByText(/Kết quả:\s*100%.*Đạt/)).toBeVisible();
  130 |     await page.goto('/dashboard/certificates');
  131 |     await expect(page.getByText('NEXEDU-RELIABILITY-0001')).toBeVisible();
  132 |     await page.getByRole('link', { name: 'Xem chứng chỉ' }).click();
  133 |     await expect(page).toHaveURL(/\/certificates\/NEXEDU-RELIABILITY-0001/);
  134 |     await expect(page.getByText('Valid certificate')).toBeVisible();
  135 |   });
  136 | 
  137 |   test('S5 support context reaches admin evidence/reply and returns resolution to student', async ({ page, context }) => {
  138 |     await login(page, freeStudent, '/dashboard');
  139 |     await page.goto(`/dashboard/support?courseId=${paidCourseId}&orderId=${pendingOrderId}`);
  140 |     await expect(page.getByRole('heading', { name: /hỗ trợ/i })).toBeVisible();
  141 |     await expect(page.getByText(/context|khóa học|đơn hàng/i).first()).toBeVisible();
  142 | 
  143 |     const reply = `Core support resolution ${Date.now()}`;
  144 |     await expect(page.getByText('Payment needs context').first()).toBeVisible();
  145 |     await context.clearCookies();
  146 |     await page.evaluate(() => window.localStorage.clear());
  147 |     await login(page, admin, '/admin');
  148 |     await page.goto('/admin/support');
  149 |     await expect(page.getByRole('heading', { name: /quản lý hỗ trợ/i })).toBeVisible();
  150 |     await page.getByRole('button', { name: /Payment needs context/i }).first().click();
  151 |     await expect(page.getByText(/Support case context|Người dùng|Order \/ version/i).first()).toBeVisible();
  152 |     await page.getByLabel('Phản hồi').fill(reply);
  153 |     await page.getByRole('button', { name: 'Gửi phản hồi' }).click();
  154 |     await page.getByRole('button', { name: 'Đã giải quyết' }).click();
  155 | 
  156 |     await context.clearCookies();
  157 |     await page.evaluate(() => window.localStorage.clear());
  158 |     await login(page, freeStudent, '/dashboard');
  159 |     await page.goto('/dashboard/support');
  160 |     await expect(page.getByText(reply)).toBeVisible();
  161 |     await expect(page.getByText('Đã giải quyết')).toBeVisible();
  162 |   });
  163 | 
  164 |   test('I1 instructor sees canonical publish workflow', async ({ page }) => {
  165 |     await login(page, instructor, '/instructor');
  166 |     await page.goto(`/instructor/courses/${freeCourseSlug}`);
  167 |     await expect(page.getByText(/điều kiện xuất bản|publish/i).first()).toBeVisible();
  168 |   });
  169 | 
  170 |   test('I2 instructor learner report exposes server-side filters and export', async ({ page }) => {
  171 |     await login(page, instructor, '/instructor');
  172 |     await page.goto(`/instructor/courses/${freeCourseSlug}/learners`);
  173 |     await expect(page.getByLabel(/lọc trạng thái học viên/i)).toBeVisible();
  174 |     await expect(page.getByLabel(/tìm theo tên/i)).toBeVisible();
  175 |     await expect(page.getByRole('button', { name: /csv|xuất/i })).toBeVisible();
  176 |   });
  177 | 
  178 |   test('A1 admin can inspect order/refund work queue and status evidence', async ({ page }) => {
  179 |     await login(page, admin, '/admin');
  180 |     await page.goto('/admin/orders');
  181 |     await expect(page.getByRole('heading', { name: /đơn (thanh toán|hàng)|order/i })).toBeVisible();
  182 |     await expect(page.getByText(/Hoàn tiền|REFUNDED|Đã hoàn tiền|ORDER_REFUNDED/i).first()).toBeVisible();
  183 |   });
  184 | 
  185 |   test('A2 admin moderation view exposes reason and immutable history workflow', async ({ page }) => {
  186 |     await login(page, admin, '/admin');
  187 |     await page.goto('/admin/courses');
> 188 |     await expect(page.getByRole('heading', { name: /Vận hành nội dung|khóa học|course/i })).toBeVisible();
      |                                                                                             ^ Error: expect(locator).toBeVisible() failed
  189 |     await page.getByRole('button', { name: /Ẩn nội dung|Lưu trữ/ }).first().click();
  190 |     await expect(page.getByLabel(/Lý do ẩn nội dung/i)).toBeVisible();
  191 |     await page.getByRole('button', { name: 'Hủy' }).click();
  192 |     await page.getByRole('button', { name: 'Lịch sử' }).first().click();
  193 |     await expect(page.getByText(/lịch sử vận hành|lịch sử kiểm duyệt|moderation history/i).first()).toBeVisible();
  194 |   });
  195 | 
  196 |   test('N1 anonymous protected navigation redirects to login', async ({ page }) => {
  197 |     await page.goto('/dashboard/qa');
  198 |     await expect(page).toHaveURL(/\/login/);
  199 |   });
  200 | 
  201 |   test('critical login surface has no serious or critical axe violations @a11y', async ({ page }) => {
  202 |     await page.goto('/login');
  203 |     const results = await new AxeBuilder({ page }).analyze();
  204 |     expect(results.violations.filter((violation) => ['critical', 'serious'].includes(violation.impact || ''))).toEqual([]);
  205 |   });
  206 | 
  207 |   test('student Q&A surface has no serious or critical axe violations @a11y', async ({ page }) => {
  208 |     await login(page, freeStudent, '/dashboard');
  209 |     await page.goto('/dashboard/qa');
  210 |     const results = await new AxeBuilder({ page }).analyze();
  211 |     expect(results.violations.filter((violation) => ['critical', 'serious'].includes(violation.impact || ''))).toEqual([]);
  212 |   });
  213 | 
  214 |   test('login surface remains usable across supported viewports', async ({ page }) => {
  215 |     for (const viewport of [{ width: 360, height: 800 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
  216 |       await page.setViewportSize(viewport);
  217 |       await page.goto('/login');
  218 |       await expect(page.getByLabel('Email')).toBeVisible();
  219 |       await expect(page.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
  220 |     }
  221 |   });
  222 | });
  223 | 
```