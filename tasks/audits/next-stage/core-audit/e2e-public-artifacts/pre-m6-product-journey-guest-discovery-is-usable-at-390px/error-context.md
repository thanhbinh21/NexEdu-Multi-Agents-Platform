# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: pre-m6-product-journey.spec.ts >> guest discovery is usable at 390px
- Location: tests\e2e\pre-m6-product-journey.spec.ts:62:7

# Error details

```
Error: expect(locator).toHaveValue(expected) failed

Locator:  getByLabel('Giá khóa học')
Expected: ""
Received: "FREE"
Timeout:  5000ms

Call log:
  - Expect "toHaveValue" with timeout 5000ms
  - waiting for getByLabel('Giá khóa học')
    13 × locator resolved to <select name="price" id="search-price" class="h-11 max-w-full rounded-xl border border-input bg-background px-3 text-sm">…</select>
       - unexpected value "FREE"

```

```yaml
- combobox "Giá khóa học":
  - option "Tất cả"
  - option "Miễn phí" [selected]
  - option "Có phí"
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
  44  |   await expect(page.getByRole('heading', { name: 'Lịch sử mục tiêu', exact: true })).toBeVisible({ timeout: 30_000 });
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
> 72  |     await expect(page.getByLabel('Giá khóa học')).toHaveValue('');
      |                                                   ^ Error: expect(locator).toHaveValue(expected) failed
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
  145 |   await second.getByRole('radio').nth(1).check();
  146 |   await expect(page.getByRole('radio').first()).toBeChecked();
  147 |   await expect(second.getByRole('radio').nth(1)).toBeChecked();
  148 |   await page.getByRole('button', { name: 'Kiểm tra đáp án', exact: true }).click();
  149 |   await second.getByRole('button', { name: 'Kiểm tra đáp án', exact: true }).click();
  150 |   await expect(page.getByText('Đúng: đây là response thành công với hình dạng body đã công bố.', { exact: true })).toBeVisible();
  151 |   await expect(second.getByText('Chưa đúng. Hãy so câu trả lời với lời giải bên dưới.', { exact: true })).toBeVisible();
  152 |   await second.goto('/learn/unit/pre-m6-missing-unit?returnTo=%2Flearning-packs');
  153 |   await expect(second.getByRole('button', { name: 'Thử lại phần này', exact: true })).toBeVisible();
  154 |   await expect(second.getByRole('contentinfo')).toBeAttached();
  155 |   await expect(second.getByRole('link', { name: 'Quay lại nội dung trước', exact: true })).toHaveAttribute('href', '/learning-packs');
  156 |   await second.close();
  157 | });
  158 | 
  159 | test('gateway enforces public version validation and prevents guest catalog authoring', async ({ request }) => {
  160 |   const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  161 |   const invalidVersion = await request.get(`${gateway}/course/api/public/learning-paths/java-foundations?version=0`);
  162 |   expect(invalidVersion.status()).toBe(400);
  163 |   expect(await invalidVersion.json()).toMatchObject({ success: false, data: null });
  164 |   const guestWrite = await request.post(`${gateway}/course/api/admin/learning-path-catalog`, { data: { key: 'pre-m6-guest-denied' } });
  165 |   expect([401, 403]).toContain(guestWrite.status());
  166 |   const invalidFilters = await request.get(`${gateway}/course/api/public/discovery/v2?price=INVALID`);
  167 |   expect(invalidFilters.status()).toBe(400);
  168 |   const browse = await request.get(`${gateway}/course/api/public/discovery/v2?limit=20`);
  169 |   expect(browse.status()).toBe(200);
  170 |   const body = await browse.json();
  171 |   expect(body).toMatchObject({ success: true, data: { sourceVersion: 'course-public-discovery.catalog.v2' } });
  172 |   expect(body.data.items.some((item: { id: string }) => item.id === 'CREATOR_MUTATION_OUTCOME_COMPANION')).toBe(false);
```