import { test, expect, type Page } from '@playwright/test';

const creatorEmail = process.env.P2_ACCEPTANCE_CREATOR_EMAIL || 'p2-creator@nexedu.test';
const password = process.env.NEXEDU_P2_TEST_PASSWORD || '12345678';
const packKey = 'P2_CREATOR_PUBLIC_HTTP_RETRY';
const packTitle = 'Xử lý an toàn khi request bị timeout';

async function login(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(creatorEmail);
  await page.getByLabel('Mật khẩu').fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForURL((url: URL) => url.pathname.startsWith('/instructor'), { timeout: 60_000 });
}

test('Course-free Creator sees published public work in Studio after reload', async ({ page }) => {
  test.setTimeout(120_000);
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await login(page);
  await page.goto('/instructor');
  await expect(page.getByRole('heading', { name: 'Tổng quan Creator' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Chưa có Course' })).toBeVisible();
  await expect(page.getByText('Bạn có thể chia sẻ kiến thức public miễn phí; tạo Course khi cần một lộ trình học có cấu trúc.')).toBeVisible();
  await expect(page.getByText('Kiến thức bạn đã chia sẻ', { exact: true })).toBeVisible();
  await expect(page.getByText('1 pack đang public')).toBeVisible();
  const publicPackLink = page.getByRole('link', { name: new RegExp(packTitle) });
  await expect(publicPackLink).toHaveAttribute('href', `/learning-packs/${packKey}`);
  await expect(publicPackLink).toContainText('Public · 1 Unit');

  await page.reload();
  await expect(page.getByText('1 pack đang public')).toBeVisible();
  await expect(page.getByRole('link', { name: new RegExp(packTitle) })).toHaveAttribute('href', `/learning-packs/${packKey}`);
  await page.setViewportSize({ width: 390, height: 844 });
  const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
