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
for (const width of [360, 390]) {
  test(`guest discovery is usable at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/search?q=Java');
    await expect(page).toHaveURL(/\/roadmaps\?q=Java$/);
    const query = page.locator('#roadmap-search');
    await expect(query).toHaveValue('Java');
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    await expect(page.getByRole('contentinfo')).toBeAttached();
    await page.getByRole('link', { name: 'X\u00f3a t\u1eeb kh\u00f3a t\u00ecm ki\u1ebfm' }).click();
    await expect(query).toHaveValue('');
    await page.goBack();
    await expect(query).toHaveValue('Java');
    await page.goForward();
    await expect(query).toHaveValue('');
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
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await page.goto('/support');
  await expect(page.getByRole('heading', { name: 'Trung tâm trợ giúp NexEdu' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Gửi yêu cầu' })).toBeDisabled();
  await expect(page.getByRole('link', { name: 'đăng nhập', exact: true })).toHaveAttribute('href', /returnTo=/);
});
test('public learning and discovery surfaces support keyboard focus and accessibility', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 768, height: 1024 });
  for (const route of ['/roadmaps', '/creator-paths', '/community', '/support']) {
    await page.goto(route);
    await expect(page.getByRole('contentinfo')).toBeAttached();
    const scan = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(scan.violations.filter(item => item.impact === 'critical' || item.impact === 'serious').map(item => ({ id: item.id, nodes: item.nodes.map(node => node.target) })), route).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), route).toBe(false);
  }
  await page.goto('/roadmaps');
  const search = page.locator('#roadmap-search');
  await search.focus();
  await expect(search).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('search').getByRole('button')).toBeFocused();
});
