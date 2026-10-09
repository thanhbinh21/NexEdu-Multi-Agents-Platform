# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: core-product-journeys.spec.ts >> Core product journeys >> I1 instructor sees canonical publish workflow
- Location: tests\e2e\core-product-journeys.spec.ts:164:7

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByText(/điều kiện xuất bản|publish/i).first()
Expected: visible
Timeout: 5000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 5000ms
  - waiting for getByText(/điều kiện xuất bản|publish/i).first()

```

```yaml
- alert
- status "Thông báo"
- complementary "Điều hướng Creator Studio":
  - link "NEXT Edu Logo NEXT Edu Creator Studio":
    - /url: /
    - img "NEXT Edu Logo"
    - text: NEXT Edu Creator Studio
  - paragraph: Tổng quan
  - link "Bảng điều khiển Việc cần làm hôm nay":
    - /url: /instructor
  - paragraph: Nội dung Creator
  - link "Khóa học Tạo, sửa và xuất bản":
    - /url: /instructor/courses
  - link "Chia sẻ kiến thức Tạo nội dung public miễn phí, không cần Course":
    - /url: /instructor/learning-packs
  - link "Bài thực hành Xem bài cần phản hồi":
    - /url: /instructor/reviews
  - link "Hỏi & Đáp (Q&A) Giải đáp thắc mắc học viên":
    - /url: /instructor/qa
  - link "Cập nhật công nghệ Nối thay đổi với cơ hội học":
    - /url: /instructor/technology
  - paragraph: Doanh thu & thanh toán
  - link "Phân tích Doanh thu và đơn hàng":
    - /url: /instructor/analytics
  - link "Kênh thanh toán Số dư, ngân hàng, rút tiền":
    - /url: /instructor/settings
  - paragraph: Hồ sơ Creator
  - link "Hồ sơ công khai Tên, bio, avatar, liên kết":
    - /url: /instructor/profile
  - button "Thoát Studio"
  - text: "N"
  - paragraph: NexEdu Creator
  - paragraph: Creator
- main: Không tìm thấy khóa học.
```

# Test source

```ts
  67  |     const initialOrderCount = await page.getByText(/^Đơn #/).count();
  68  |     expect(await page.getByRole('button', { name: /Tiếp tục thanh toán|Thanh toán lại/ }).count()
  69  |       + await page.getByRole('link', { name: 'Vào học' }).count()).toBeGreaterThan(0);
  70  | 
  71  |     const expiredPayment = page.getByRole('button', { name: 'Thanh toán lại', exact: true }).first();
  72  |     if (await expiredPayment.count() > 0) {
  73  |       await expiredPayment.click();
  74  |       await expect(page.getByAltText('Mã QR thanh toán SePay')).toBeVisible();
  75  |       await expect(page.getByText('Quyền học chưa hoạt động.', { exact: true })).toBeVisible();
  76  |       await page.getByRole('button', { name: 'Kiểm tra lại trạng thái', exact: true }).click();
  77  |       await expect(page.getByAltText('Mã QR thanh toán SePay')).toBeVisible();
  78  | 
  79  |       const paymentCode = await page.locator('p').filter({ hasText: 'Nội dung:' }).locator('span').textContent();
  80  |       expect(paymentCode).toBeTruthy();
  81  |       await page.reload();
  82  |       await expect(page.getByText(`Đơn #${paymentCode}`, { exact: true })).toBeVisible();
  83  |       expect(await page.getByText(/^Đơn #/).count()).toBe(initialOrderCount + 1);
  84  |     }
  85  |   });
  86  | 
  87  |   test('S3 instructor answer is visible from the learner Q&A thread', async ({ page, context }) => {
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
> 167 |     await expect(page.getByText(/điều kiện xuất bản|publish/i).first()).toBeVisible();
      |                                                                         ^ Error: expect(locator).toBeVisible() failed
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
  188 |     await expect(page.getByRole('heading', { name: /Vận hành nội dung|khóa học|course/i })).toBeVisible();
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