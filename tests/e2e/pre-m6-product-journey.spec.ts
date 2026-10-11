import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

// Preserve historical data: these checks only read the reusable learner account.
// Authentication traces are disabled so credentials never enter artifacts.
test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('public Creator discovery hides technical actors and preserves accessible cards', async ({ page, request }) => {
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  const response = await request.get(`${gateway}/course/api/instructors`);
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.success).toBe(true);
  const names = body.data.items.map((item: { displayName: string }) => item.displayName);
  expect(names.some((name: string) => /M3 Matrix|P2 Course|M3 Journey Acceptance|Plan 2 Creator/.test(name))).toBe(false);
  await page.goto('/instructors');
  await expect(page.getByRole('contentinfo')).toBeAttached();
  const scan = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  expect(scan.violations.filter(item => item.impact === 'critical' || item.impact === 'serious').map(item => item.id)).toEqual([]);
});

test('email authentication retains discovery intent and opens learner activity', async ({ page }) => {
  test.setTimeout(90_000);
  const intent = '/search?q=Java&kind=PATH&price=FREE';
  await page.goto(`/login?returnTo=${encodeURIComponent(intent)}`);
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/search', { timeout: 60_000 });
  expect(new URL(page.url()).searchParams.get('kind')).toBe('PATH');
  expect(new URL(page.url()).searchParams.get('price')).toBe('FREE');
  const accessCookie = (await page.context().cookies()).find(cookie => cookie.name === 'accessToken');
  expect(accessCookie).toBeDefined();
  const wrongRole = await page.request.post(`${process.env.GATEWAY_URL || 'http://localhost:8000'}/course/api/admin/learning-path-catalog`, {
    headers: { Authorization: `Bearer ${accessCookie!.value}` },
    data: { key: 'pre-m6-learner-cannot-publish' },
  });
  expect(wrongRole.status()).toBe(403);
  expect(await wrongRole.json()).toMatchObject({ success: false, data: null });
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Khám phá', exact: true })).toBeVisible();
  await page.goto('/dashboard/activity');
  await expect(page.getByRole('heading', { name: 'Tiến trình & hoạt động', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Lịch sử mục tiêu', exact: true })).toBeVisible({ timeout: 30_000 });
  await expect(page.getByText('Hoạt động tự luyện không tự xác nhận thành thạo.', { exact: false })).toBeVisible();
  await page.goto('/dashboard/paths');
  await expect(page.getByRole('heading', { name: 'Lộ trình có nội dung trong mục tiêu đã lưu', exact: true })).toBeVisible();
  await expect(page.getByText('Phiên bản kiến thức đã lưu chưa nằm trong danh mục hiện tại; lịch sử được giữ nguyên.', { exact: true }).first()).toBeVisible({ timeout: 30_000 });
  // This retained learner is pinned to historical v5; today's catalog uses v6.
  // A matching topic or pack key must not silently substitute the newer version.
  await expect(page.locator('[data-goal-plan-id="5ee279f7-4981-4a95-852b-7f9586d9c086"] a')).toHaveCount(0);
  await page.goto('/search');
  await page.getByRole('button', { name: 'Mở menu tài khoản', exact: true }).click();
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/login', { timeout: 30_000 });
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible();
  await page.goto('/dashboard/activity');
  await page.waitForURL(url => url.pathname === '/login', { timeout: 30_000 });
});

for (const width of [360, 390]) {
  test(`guest discovery is usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/search?q=Java&price=FREE');
    await expect(page.getByRole('heading', { name: 'Khám phá', exact: true })).toBeVisible();
    await expect(page.getByLabel('Giá khóa học')).toHaveValue('FREE');
    const dimensions = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth > innerWidth, inputWidth: document.querySelector('#search-query')!.getBoundingClientRect().width }));
    expect(dimensions.overflow).toBe(false);
    expect(dimensions.inputWidth).toBeGreaterThan(250);
    await expect(page.getByRole('contentinfo')).toBeAttached();
    await page.getByRole('link', { name: 'Xóa bộ lọc', exact: true }).click();
    await expect(page.getByLabel('Giá khóa học')).toHaveValue('');
    await page.goBack();
    await expect(page.getByLabel('Giá khóa học')).toHaveValue('FREE');
    await page.goForward();
    await expect(page.getByLabel('Giá khóa học')).toHaveValue('');
  });
}

test('guest public navigation preserves topics and identifies development discussions', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await page.getByRole('link', { name: 'Khám phá lộ trình học', exact: true }).click();
  await expect(page.getByRole('contentinfo')).toBeAttached();
  await page.goto('/community?topic=REQUEST_RACE');
  await expect(page.getByRole('link', { name: 'Xử lý yêu cầu bất đồng bộ', exact: true })).toBeVisible();
  await expect(page.getByText('Dữ liệu demo phát triển', { exact: true }).first()).toBeVisible();
  await Promise.all([
    page.waitForURL(url => url.pathname === '/community' && url.searchParams.has('search') && url.searchParams.get('topic') === 'REQUEST_RACE'),
    page.getByRole('button', { name: 'Lọc', exact: true }).click(),
  ]);
  await page.getByRole('heading', { level: 2 }).first().getByRole('link').click();
  await expect(page.getByText('Dữ liệu demo phát triển; không phải xác nhận từ người học thật.')).toBeVisible();
  await page.getByRole('link', { name: 'Quay lại nhu cầu trước', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/community');
  expect(new URL(page.url()).searchParams.get('topic')).toBe('REQUEST_RACE');
  await page.goto('/technology');
  await expect(page.getByRole('contentinfo')).toBeAttached();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await page.goto('/support');
  await expect(page.getByRole('heading', { name: 'Trung tâm trợ giúp NexEdu' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Gửi yêu cầu' })).toBeDisabled();
  await expect(page.getByRole('link', { name: 'đăng nhập', exact: true })).toHaveAttribute('href', /returnTo=/);
});

test('guest Foundation practice remains free and email login returns to the exact Unit context', async ({ page }) => {
  const unitId = 'f8e8fa88-dcbf-4bc3-8501-0ae9aa9a4b0a';
  const intent = `/learn/unit/${unitId}?returnTo=%2Flearning-packs`;
  await page.setViewportSize({ width: 360, height: 844 });
  await page.goto(intent);
  await expect(page.getByRole('heading', { name: 'Đọc ranh giới request và response', exact: true })).toBeVisible();
  await expect(page.getByRole('banner')).toBeAttached();
  await expect(page.getByRole('contentinfo')).toBeAttached();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await page.getByRole('radio').first().check();
  await page.getByRole('button', { name: 'Kiểm tra đáp án', exact: true }).click();
  await expect(page.getByText('Đáp án: A', { exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'MDN — Overview of HTTP', exact: true })).toHaveAttribute('href', /^https:\/\/developer.mozilla.org\//);
  await page.getByRole('link', { name: 'Đăng nhập để lưu lượt tự kiểm tra', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/login');
  expect(new URL(page.url()).searchParams.get('returnTo')).toBe(intent);
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(url => url.pathname === `/learn/unit/${unitId}`, { timeout: 60_000 });
  expect(new URL(page.url()).searchParams.get('returnTo')).toBe('/learning-packs');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Đọc ranh giới request và response', exact: true })).toBeVisible();
});

test('invalid bookmarked discovery facets recover to supported browse filters', async ({ page }) => {
  await page.goto('/search?level=INVALID&price=INVALID&availability=INVALID');
  await expect(page.getByRole('heading', { name: 'Khám phá', exact: true })).toBeVisible();
  await expect(page.getByLabel('Giá khóa học')).toHaveValue('');
  await expect(page.getByText('Chưa thể tải kết quả khám phá', { exact: false })).toHaveCount(0);
  await expect(page.locator('main ul li').first()).toBeVisible();
});

test('two guest tabs keep independent Unit answers and unavailable Units offer recovery', async ({ context, page }) => {
  const unit = '/learn/unit/f8e8fa88-dcbf-4bc3-8501-0ae9aa9a4b0a?returnTo=%2Flearning-packs';
  const second = await context.newPage();
  await page.goto(unit);
  await second.goto(unit);
  await page.getByRole('radio').first().check();
  await second.getByRole('radio').nth(1).check();
  await expect(page.getByRole('radio').first()).toBeChecked();
  await expect(second.getByRole('radio').nth(1)).toBeChecked();
  await page.getByRole('button', { name: 'Kiểm tra đáp án', exact: true }).click();
  await second.getByRole('button', { name: 'Kiểm tra đáp án', exact: true }).click();
  await expect(page.getByText('Đúng: đây là response thành công với hình dạng body đã công bố.', { exact: true })).toBeVisible();
  await expect(second.getByText('Chưa đúng. Hãy so câu trả lời với lời giải bên dưới.', { exact: true })).toBeVisible();
  await second.goto('/learn/unit/pre-m6-missing-unit?returnTo=%2Flearning-packs');
  await expect(second.getByRole('button', { name: 'Thử lại phần này', exact: true })).toBeVisible();
  await expect(second.getByRole('contentinfo')).toBeAttached();
  await expect(second.getByRole('link', { name: 'Quay lại nội dung trước', exact: true })).toHaveAttribute('href', '/learning-packs');
  await second.close();
});

test('gateway enforces public version validation and prevents guest catalog authoring', async ({ request }) => {
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  const invalidVersion = await request.get(`${gateway}/course/api/public/learning-paths/java-foundations?version=0`);
  expect(invalidVersion.status()).toBe(400);
  expect(await invalidVersion.json()).toMatchObject({ success: false, data: null });
  const guestWrite = await request.post(`${gateway}/course/api/admin/learning-path-catalog`, { data: { key: 'pre-m6-guest-denied' } });
  expect([401, 403]).toContain(guestWrite.status());
  const invalidFilters = await request.get(`${gateway}/course/api/public/discovery/v2?price=INVALID`);
  expect(invalidFilters.status()).toBe(400);
  const browse = await request.get(`${gateway}/course/api/public/discovery/v2?limit=20`);
  expect(browse.status()).toBe(200);
  const body = await browse.json();
  expect(body).toMatchObject({ success: true, data: { sourceVersion: 'course-public-discovery.catalog.v2' } });
  expect(body.data.items.some((item: { id: string }) => item.id === 'CREATOR_MUTATION_OUTCOME_COMPANION')).toBe(false);
});

test('public learning and discovery surfaces support keyboard focus and accessibility', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 768, height: 1024 });
  for (const route of ['/search', '/learn/unit/f8e8fa88-dcbf-4bc3-8501-0ae9aa9a4b0a', '/community', '/technology', '/support']) {
    await page.goto(route);
    await expect(page.getByRole('contentinfo')).toBeAttached();
    const scan = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(scan.violations.filter(item => item.impact === 'critical' || item.impact === 'serious').map(item => ({ id: item.id, nodes: item.nodes.map(node => node.target) })), route).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), route).toBe(false);
  }
  await page.goto('/search');
  await page.getByLabel('Bạn muốn học gì?', { exact: true }).focus();
  await expect(page.getByLabel('Bạn muốn học gì?', { exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('combobox', { name: 'Loại nội dung', exact: true })).toBeFocused();
});
