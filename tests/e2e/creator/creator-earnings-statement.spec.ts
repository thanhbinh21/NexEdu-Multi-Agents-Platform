import { test, expect, type Page } from '@playwright/test';

const creatorEmail = process.env.P2_ACCEPTANCE_CREATOR_EMAIL || 'p2-creator@nexedu.test';
const password = process.env.NEXEDU_P2_TEST_PASSWORD!;

async function login(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(creatorEmail);
  await page.getByLabel('Mật khẩu').fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForURL((url: URL) => url.pathname.startsWith('/creator/studio'), { timeout: 60_000 });
}

test('Creator analytics preserves financial history and no longer presents revenue holds', async ({ page }) => {
  test.setTimeout(120_000);
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await login(page);
  await page.goto('/creator/studio/analytics');
  await expect(page.getByRole('heading', { name: 'Phân tích kênh' })).toBeVisible();
  await expect(page.getByText('12.000 đ', { exact: true })).toBeVisible();
  await expect(page.getByText('3.800 đ', { exact: true })).toBeVisible();
  const netEarningCard = page.getByText('Net earning', { exact: true }).locator('xpath=../..');
  await expect(netEarningCard.getByText('8.200 đ', { exact: true })).toBeVisible();
  const availableCard = page.getByText('Khả dụng', { exact: true }).locator('xpath=../..');
  await expect(availableCard.getByText('800 đ', { exact: true })).toBeVisible();
  await expect(page.getByText('Payout chưa được bật. Thu nhập vẫn được ghi nhận, nhưng hiện chưa thể rút.')).toBeVisible();
  await expect(page.getByText('Đang giữ', { exact: true })).toHaveCount(0);
  await expect(page.getByText(/khả dụng sau 7 ngày|tạm giữ đến/i)).toHaveCount(0);
  await expect(page.getByText(/gross hoàn 9\.000 đ và net earning được đảo 6\.500 đ/)).toBeVisible();
  await expect(page.getByText(/Refund sau payout: 1 đơn, gross 5\.000 đ, net 3\.500 đ/)).toBeVisible();

  const statements = page.locator('article');
  await expect(statements).toHaveCount(6);
  await expect(statements.getByText('HTTP Errors and Retries', { exact: true })).toBeVisible();
  await expect(statements.getByText('Course Payments', { exact: true })).toBeVisible();
  await expect(statements.getByText('Creator Refund Basics', { exact: true })).toBeVisible();
  await expect(statements.getByText('Phí nền tảng · 20%', { exact: true })).toBeVisible();
  await expect(statements.getByText('Phí nền tảng · 30%', { exact: true }).first()).toBeVisible();
  await expect(statements.getByText('Phí nền tảng · 40%', { exact: true })).toBeVisible();
  await expect(page.getByText('Payout đang xử lý')).toBeVisible();
  await expect(page.getByText('Đơn đã hoàn sau payout')).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
  await page.goto('/creator/studio/settings');
  await expect(page.getByText('Payout chưa khả dụng trong pilot')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Gửi yêu cầu rút tiền' })).toHaveCount(0);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
