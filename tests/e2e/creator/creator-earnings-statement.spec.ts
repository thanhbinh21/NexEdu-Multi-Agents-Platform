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
  await expect(page.getByText('Tổng quan thu nhập', { exact: true }).first()).toBeVisible();
  for (const label of ['Tổng doanh số', 'Phí nền tảng', 'Thu nhập ròng', 'Số dư khả dụng']) {
    await expect(page.getByText(label, { exact: true }).first()).toBeVisible();
  }
  await expect(page.getByText('Đang giữ', { exact: true })).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
  await page.goto('/creator/studio/settings');
  await expect(page.getByText('Luồng thu nhập', { exact: true })).toBeVisible();
  await expect(page.getByText('Thu nhập của bạn được cộng vào số dư khả dụng ngay khi thanh toán được xác nhận.')).toBeVisible();
  await expect(page.getByText(/giữ 7 ngày|khả dụng sau 7 ngày|tạm giữ đến/i)).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Gửi yêu cầu rút tiền' })
    .or(page.getByText('Rút tiền hiện chưa khả dụng', { exact: true }))).toBeVisible();
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
