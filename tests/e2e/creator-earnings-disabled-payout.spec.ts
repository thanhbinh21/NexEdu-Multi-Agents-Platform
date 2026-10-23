import { test, expect, type Page } from '@playwright/test';

const creatorEmail = process.env.P2_ZERO_EARNINGS_CREATOR_EMAIL || 'p2-course-author@nexedu.test';
const password = process.env.NEXEDU_P2_TEST_PASSWORD!;

async function login(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(creatorEmail);
  await page.getByLabel('Mật khẩu').fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForURL((url: URL) => url.pathname.startsWith('/creator/studio'), { timeout: 60_000 });
}

test('Creator sees verified zero earnings and cannot request a disabled payout', async ({ page }) => {
  test.setTimeout(120_000);
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await login(page);
  await page.goto('/creator/studio/analytics');
  await expect(page.getByRole('heading', { name: 'Phân tích kênh' })).toBeVisible();
  await expect(page.getByText('Payout chưa được bật. Thu nhập vẫn được ghi nhận, nhưng hiện chưa thể rút.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Bảng kê theo đơn hàng' })).toBeVisible();
  await expect(page.getByText('Chưa có earning theo đơn hàng')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Làm mới số liệu' })).toBeVisible();

  const analyticsAction = '**/creator/studio/analytics**';
  await page.route(analyticsAction, async (route) => {
    if (route.request().method() === 'POST') await route.abort();
    else await route.continue();
  });
  await page.getByRole('button', { name: 'Làm mới số liệu' }).click();
  await expect(page.getByText('Không tải được dữ liệu doanh thu. Hãy tải lại trang để thử lại.', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tải lại dữ liệu' })).toBeVisible();

  await page.unroute(analyticsAction);
  consoleErrors.length = 0;
  pageErrors.length = 0;
  await page.getByRole('button', { name: 'Tải lại dữ liệu' }).click();
  await expect(page.getByText('Payout chưa được bật. Thu nhập vẫn được ghi nhận, nhưng hiện chưa thể rút.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Bảng kê theo đơn hàng' })).toBeVisible();
  await expect(page.getByText('Chưa có earning theo đơn hàng')).toBeVisible();

  await page.goto('/creator/studio/settings');
  await expect(page.getByText('Payout chưa khả dụng trong pilot')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Gửi yêu cầu rút tiền' })).toHaveCount(0);
  await expect(page.getByText('Tính năng tạo payout chỉ khả dụng sau khi capability được bật.')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
