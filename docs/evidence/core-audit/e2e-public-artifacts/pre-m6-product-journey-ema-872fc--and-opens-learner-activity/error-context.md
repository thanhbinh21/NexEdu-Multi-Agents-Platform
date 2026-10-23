# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: pre-m6-product-journey.spec.ts >> email authentication retains discovery intent and opens learner activity
- Location: tests\e2e\pre-m6-product-journey.spec.ts:22:5

# Error details

```
Error: expect(locator).toBeVisible() failed

Locator: getByRole('heading', { name: 'Lịch sử mục tiêu', exact: true })
Expected: visible
Timeout: 30000ms
Error: element(s) not found

Call log:
  - Expect "toBeVisible" with timeout 30000ms
  - waiting for getByRole('heading', { name: 'Lịch sử mục tiêu', exact: true })

```

```yaml
- alert
- status "Thông báo"
- complementary "Điều hướng dashboard học viên":
  - heading "Dashboard học viên" [level=2]
  - paragraph: Theo dõi học tập, đơn hàng và hỗ trợ trong một nơi.
  - navigation "Điều hướng dashboard":
    - paragraph: Tổng quan
    - link "Tổng quan học tập Bước tiếp theo và việc học gần đây":
      - /url: /dashboard
    - paragraph: Học tập
    - link "Lộ trình học Chọn hoặc tiếp tục mục tiêu đã lưu":
      - /url: /learning-packs
    - link "Khóa học của tôi Tiếp tục học và xem tiến độ":
      - /url: /dashboard/courses
    - link "Tiến trình & hoạt động Tự luyện, đánh giá và lịch sử học":
      - /url: /dashboard/activity
    - link "Chứng chỉ Chứng chỉ đã nhận":
      - /url: /dashboard/certificates
    - link "Hỏi đáp Theo dõi câu hỏi và trả lời":
      - /url: /dashboard/qa
    - paragraph: Tài khoản
    - link "Lịch sử đơn hàng SePay và vào học sau thanh toán":
      - /url: /dashboard/orders
    - link "Hỗ trợ Ticket với admin":
      - /url: /dashboard/support
  - button "Về trang chủ"
  - text: "N"
  - paragraph: NexEdu Learner
  - paragraph: Học viên
- main:
  - text: Học tập
  - heading "Tiến trình & hoạt động" [level=1]
  - paragraph: Lịch sử lộ trình và các lượt tự luyện gần đây.
  - paragraph: Đọc nội dung, tự luyện, đánh giá chính thức và chứng chỉ có ý nghĩa riêng. Tự luyện không tự xác nhận mastery.
  - heading "Lịch sử lộ trình" [level=2]
  - list:
    - listitem:
      - paragraph: Xây nền tảng · Đang học
      - paragraph: "Nền tảng Web/API: đọc request, phản hồi và recovery · bản 5"
    - listitem:
      - paragraph: Xây nền tảng · Đã lưu trữ
      - paragraph: "Nền tảng Web/API: đọc request, phản hồi và recovery · bản 6"
    - listitem:
      - paragraph: Xây nền tảng · Đã lưu trữ
      - paragraph: "Nền tảng Web/API: đọc request, phản hồi và recovery · bản 6"
  - link "Xem và chọn lộ trình học":
    - /url: /learning-packs?mode=KNOWLEDGE
  - heading "Lượt tự luyện gần đây" [level=2]
  - list:
    - listitem:
      - paragraph: WEB_REQUEST_RECOVERY · Tự báo đã đúng
      - paragraph: 19:56:33 1/10/2026 · Phản hồi tự luyện, không phải điểm đánh giá chính thức
    - listitem:
      - paragraph: WEB_REQUEST_RECOVERY · Tự báo đã đúng
      - paragraph: 19:29:35 1/10/2026 · Phản hồi tự luyện, không phải điểm đánh giá chính thức
    - listitem:
      - paragraph: WEB_API_REQUEST_RACE · Tự báo đã đúng
      - paragraph: 19:28:22 1/10/2026 · Phản hồi tự luyện, không phải điểm đánh giá chính thức
    - listitem:
      - paragraph: WEB_API_UI_STATES · Tự báo đã đúng
      - paragraph: 19:27:58 1/10/2026 · Phản hồi tự luyện, không phải điểm đánh giá chính thức
  - link "Tiến độ trong nội dung Creator":
    - /url: /dashboard/courses
  - link "Chứng chỉ theo chính sách khóa học":
    - /url: /dashboard/certificates
```

# Test source

```ts
  1   | import { test, expect } from '@playwright/test';
  2   | import AxeBuilder from '@axe-core/playwright';
  3   | 
  4   | // Preserve historical data: these checks only read the reusable learner account.
  5   | // Authentication traces are disabled so credentials never enter artifacts.
  6   | test.use({ trace: 'off', video: 'off', screenshot: 'off' });
  7   | 
  8   | test('public Creator discovery hides technical actors and preserves accessible cards', async ({ page, request }) => {
  9   |   const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  10  |   const response = await request.get(`${gateway}/course/api/instructors`);
  11  |   expect(response.status()).toBe(200);
  12  |   const body = await response.json();
  13  |   expect(body.success).toBe(true);
  14  |   const names = body.data.items.map((item: { displayName: string }) => item.displayName);
  15  |   expect(names.some((name: string) => /M3 Matrix|P2 Course|M3 Journey Acceptance|Plan 2 Creator/.test(name))).toBe(false);
  16  |   await page.goto('/instructors');
  17  |   await expect(page.getByRole('contentinfo')).toBeAttached();
  18  |   const scan = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  19  |   expect(scan.violations.filter(item => item.impact === 'critical' || item.impact === 'serious').map(item => item.id)).toEqual([]);
  20  | });
  21  | 
  22  | test('email authentication retains discovery intent and opens learner activity', async ({ page }) => {
  23  |   test.setTimeout(90_000);
  24  |   const intent = '/search?q=Java&kind=PATH&price=FREE';
  25  |   await page.goto(`/login?returnTo=${encodeURIComponent(intent)}`);
  26  |   await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  27  |   await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  28  |   await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  29  |   await page.waitForURL(url => url.pathname === '/search', { timeout: 60_000 });
  30  |   expect(new URL(page.url()).searchParams.get('kind')).toBe('PATH');
  31  |   expect(new URL(page.url()).searchParams.get('price')).toBe('FREE');
  32  |   const accessCookie = (await page.context().cookies()).find(cookie => cookie.name === 'accessToken');
  33  |   expect(accessCookie).toBeDefined();
  34  |   const wrongRole = await page.request.post(`${process.env.GATEWAY_URL || 'http://localhost:8000'}/course/api/admin/learning-path-catalog`, {
  35  |     headers: { Authorization: `Bearer ${accessCookie!.value}` },
  36  |     data: { key: 'pre-m6-learner-cannot-publish' },
  37  |   });
  38  |   expect(wrongRole.status()).toBe(403);
  39  |   expect(await wrongRole.json()).toMatchObject({ success: false, data: null });
  40  |   await page.reload();
  41  |   await expect(page.getByRole('heading', { name: 'Khám phá', exact: true })).toBeVisible();
  42  |   await page.goto('/dashboard/activity');
  43  |   await expect(page.getByRole('heading', { name: 'Tiến trình & hoạt động', exact: true })).toBeVisible();
> 44  |   await expect(page.getByRole('heading', { name: 'Lịch sử mục tiêu', exact: true })).toBeVisible({ timeout: 30_000 });
      |                                                                                      ^ Error: expect(locator).toBeVisible() failed
  45  |   await expect(page.getByText('Hoạt động tự luyện không tự xác nhận thành thạo.', { exact: false })).toBeVisible();
  46  |   await page.goto('/dashboard/paths');
  47  |   await expect(page.getByRole('heading', { name: 'Lộ trình có nội dung trong mục tiêu đã lưu', exact: true })).toBeVisible();
  48  |   await expect(page.getByText('Phiên bản kiến thức đã lưu chưa nằm trong danh mục hiện tại; lịch sử được giữ nguyên.', { exact: true }).first()).toBeVisible({ timeout: 30_000 });
  49  |   // This retained learner is pinned to historical v5; today's catalog uses v6.
  50  |   // A matching topic or pack key must not silently substitute the newer version.
  51  |   await expect(page.locator('[data-goal-plan-id="5ee279f7-4981-4a95-852b-7f9586d9c086"] a')).toHaveCount(0);
  52  |   await page.goto('/search');
  53  |   await page.getByRole('button', { name: 'Mở menu tài khoản', exact: true }).click();
  54  |   await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  55  |   await page.waitForURL(url => url.pathname === '/login', { timeout: 30_000 });
  56  |   await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible();
  57  |   await page.goto('/dashboard/activity');
  58  |   await page.waitForURL(url => url.pathname === '/login', { timeout: 30_000 });
  59  | });
  60  | 
  61  | for (const width of [360, 390]) {
  62  |   test(`guest discovery is usable at ${width}px`, async ({ page }) => {
  63  |     await page.setViewportSize({ width, height: 844 });
  64  |     await page.goto('/search?q=Java&price=FREE');
  65  |     await expect(page.getByRole('heading', { name: 'Khám phá', exact: true })).toBeVisible();
  66  |     await expect(page.getByLabel('Giá khóa học')).toHaveValue('FREE');
  67  |     const dimensions = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth > innerWidth, inputWidth: document.querySelector('#search-query')!.getBoundingClientRect().width }));
  68  |     expect(dimensions.overflow).toBe(false);
  69  |     expect(dimensions.inputWidth).toBeGreaterThan(250);
  70  |     await expect(page.getByRole('contentinfo')).toBeAttached();
  71  |     await page.getByRole('link', { name: 'Xóa bộ lọc', exact: true }).click();
  72  |     await expect(page.getByLabel('Giá khóa học')).toHaveValue('');
  73  |     await page.goBack();
  74  |     await expect(page.getByLabel('Giá khóa học')).toHaveValue('FREE');
  75  |     await page.goForward();
  76  |     await expect(page.getByLabel('Giá khóa học')).toHaveValue('');
  77  |   });
  78  | }
  79  | 
  80  | test('guest public navigation preserves topics and identifies development discussions', async ({ page }) => {
  81  |   await page.setViewportSize({ width: 390, height: 844 });
  82  |   await page.goto('/');
  83  |   await page.getByRole('link', { name: 'Khám phá lộ trình học', exact: true }).click();
  84  |   await expect(page.getByRole('contentinfo')).toBeAttached();
  85  |   await page.goto('/community?topic=REQUEST_RACE');
  86  |   await expect(page.getByRole('link', { name: 'Xử lý yêu cầu bất đồng bộ', exact: true })).toBeVisible();
  87  |   await expect(page.getByText('Dữ liệu demo phát triển', { exact: true }).first()).toBeVisible();
  88  |   await Promise.all([
  89  |     page.waitForURL(url => url.pathname === '/community' && url.searchParams.has('search') && url.searchParams.get('topic') === 'REQUEST_RACE'),
  90  |     page.getByRole('button', { name: 'Lọc', exact: true }).click(),
  91  |   ]);
  92  |   await page.getByRole('heading', { level: 2 }).first().getByRole('link').click();
  93  |   await expect(page.getByText('Dữ liệu demo phát triển; không phải xác nhận từ người học thật.')).toBeVisible();
  94  |   await page.getByRole('link', { name: 'Quay lại nhu cầu trước', exact: true }).click();
  95  |   await page.waitForURL(url => url.pathname === '/community');
  96  |   expect(new URL(page.url()).searchParams.get('topic')).toBe('REQUEST_RACE');
  97  |   await page.goto('/technology');
  98  |   await expect(page.getByRole('contentinfo')).toBeAttached();
  99  |   expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  100 |   await page.goto('/support');
  101 |   await expect(page.getByRole('heading', { name: 'Trung tâm trợ giúp NexEdu' })).toBeVisible();
  102 |   await expect(page.getByRole('button', { name: 'Gửi yêu cầu' })).toBeDisabled();
  103 |   await expect(page.getByRole('link', { name: 'đăng nhập', exact: true })).toHaveAttribute('href', /returnTo=/);
  104 | });
  105 | 
  106 | test('guest Foundation practice remains free and email login returns to the exact Unit context', async ({ page }) => {
  107 |   const unitId = 'f8e8fa88-dcbf-4bc3-8501-0ae9aa9a4b0a';
  108 |   const intent = `/learn/unit/${unitId}?returnTo=%2Flearning-packs`;
  109 |   await page.setViewportSize({ width: 360, height: 844 });
  110 |   await page.goto(intent);
  111 |   await expect(page.getByRole('heading', { name: 'Đọc ranh giới request và response', exact: true })).toBeVisible();
  112 |   await expect(page.getByRole('banner')).toBeAttached();
  113 |   await expect(page.getByRole('contentinfo')).toBeAttached();
  114 |   expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  115 |   await page.getByRole('radio').first().check();
  116 |   await page.getByRole('button', { name: 'Kiểm tra đáp án', exact: true }).click();
  117 |   await expect(page.getByText('Đáp án: A', { exact: true })).toBeVisible();
  118 |   await expect(page.getByRole('link', { name: 'MDN — Overview of HTTP', exact: true })).toHaveAttribute('href', /^https:\/\/developer.mozilla.org\//);
  119 |   await page.getByRole('link', { name: 'Đăng nhập để lưu lượt tự kiểm tra', exact: true }).click();
  120 |   await page.waitForURL(url => url.pathname === '/login');
  121 |   expect(new URL(page.url()).searchParams.get('returnTo')).toBe(intent);
  122 |   await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  123 |   await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  124 |   await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  125 |   await page.waitForURL(url => url.pathname === `/learn/unit/${unitId}`, { timeout: 60_000 });
  126 |   expect(new URL(page.url()).searchParams.get('returnTo')).toBe('/learning-packs');
  127 |   await page.reload();
  128 |   await expect(page.getByRole('heading', { name: 'Đọc ranh giới request và response', exact: true })).toBeVisible();
  129 | });
  130 | 
  131 | test('invalid bookmarked discovery facets recover to supported browse filters', async ({ page }) => {
  132 |   await page.goto('/search?level=INVALID&price=INVALID&availability=INVALID');
  133 |   await expect(page.getByRole('heading', { name: 'Khám phá', exact: true })).toBeVisible();
  134 |   await expect(page.getByLabel('Giá khóa học')).toHaveValue('');
  135 |   await expect(page.getByText('Chưa thể tải kết quả khám phá', { exact: false })).toHaveCount(0);
  136 |   await expect(page.locator('main ul li').first()).toBeVisible();
  137 | });
  138 | 
  139 | test('two guest tabs keep independent Unit answers and unavailable Units offer recovery', async ({ context, page }) => {
  140 |   const unit = '/learn/unit/f8e8fa88-dcbf-4bc3-8501-0ae9aa9a4b0a?returnTo=%2Flearning-packs';
  141 |   const second = await context.newPage();
  142 |   await page.goto(unit);
  143 |   await second.goto(unit);
  144 |   await page.getByRole('radio').first().check();
```