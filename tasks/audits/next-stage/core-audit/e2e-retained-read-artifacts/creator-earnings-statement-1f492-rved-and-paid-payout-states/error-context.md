# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: creator-earnings-statement.spec.ts >> Creator analytics explains per-order fees, refunds, reserved and paid payout states
- Location: tests\e2e\creator-earnings-statement.spec.ts:14:5

# Error details

```
TimeoutError: page.waitForURL: Timeout 60000ms exceeded.
=========================== logs ===========================
waiting for navigation until "load"
============================================================
```

# Test source

```ts
  1  | import { test, expect, type Page } from '@playwright/test';
  2  | 
  3  | const creatorEmail = process.env.P2_ACCEPTANCE_CREATOR_EMAIL || 'p2-creator@nexedu.test';
  4  | const password = process.env.NEXEDU_P2_TEST_PASSWORD!;
  5  | 
  6  | async function login(page: Page) {
  7  |   await page.goto('/login');
  8  |   await page.getByLabel('Email').fill(creatorEmail);
  9  |   await page.getByLabel('Mật khẩu').fill(password);
  10 |   await page.getByRole('button', { name: 'Đăng nhập' }).click();
> 11 |   await page.waitForURL((url: URL) => url.pathname.startsWith('/instructor'), { timeout: 60_000 });
     |              ^ TimeoutError: page.waitForURL: Timeout 60000ms exceeded.
  12 | }
  13 | 
  14 | test('Creator analytics explains per-order fees, refunds, reserved and paid payout states', async ({ page }) => {
  15 |   test.setTimeout(120_000);
  16 |   const consoleErrors: string[] = [];
  17 |   const pageErrors: string[] = [];
  18 |   page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  19 |   page.on('pageerror', (error) => pageErrors.push(error.message));
  20 | 
  21 |   await login(page);
  22 |   await page.goto('/instructor/analytics');
  23 |   await expect(page.getByRole('heading', { name: 'Phân tích kênh' })).toBeVisible();
  24 |   await expect(page.getByText('12.000 đ', { exact: true })).toBeVisible();
  25 |   await expect(page.getByText('3.800 đ', { exact: true })).toBeVisible();
  26 |   const netEarningCard = page.getByText('Net earning', { exact: true }).locator('xpath=../..');
  27 |   await expect(netEarningCard.getByText('8.200 đ', { exact: true })).toBeVisible();
  28 |   const availableCard = page.getByText('Khả dụng', { exact: true }).locator('xpath=../..');
  29 |   await expect(availableCard.getByText('800 đ', { exact: true })).toBeVisible();
  30 |   await expect(page.getByText('Payout chưa được bật. Thu nhập vẫn được ghi nhận, nhưng hiện chưa thể rút.')).toBeVisible();
  31 |   await expect(page.getByText(/gross hoàn 9\.000 đ và net earning được đảo 6\.500 đ/)).toBeVisible();
  32 |   await expect(page.getByText(/Refund sau payout: 1 đơn, gross 5\.000 đ, net 3\.500 đ/)).toBeVisible();
  33 | 
  34 |   const statements = page.locator('article');
  35 |   await expect(statements).toHaveCount(6);
  36 |   await expect(statements.getByText('HTTP Errors and Retries', { exact: true })).toBeVisible();
  37 |   await expect(statements.getByText('Course Payments', { exact: true })).toBeVisible();
  38 |   await expect(statements.getByText('Creator Refund Basics', { exact: true })).toBeVisible();
  39 |   await expect(statements.getByText('Phí nền tảng · 20%', { exact: true })).toBeVisible();
  40 |   await expect(statements.getByText('Phí nền tảng · 30%', { exact: true }).first()).toBeVisible();
  41 |   await expect(statements.getByText('Phí nền tảng · 40%', { exact: true })).toBeVisible();
  42 |   await expect(page.getByText('Payout đang xử lý')).toBeVisible();
  43 |   await expect(page.getByText('Đơn đã hoàn sau payout')).toBeVisible();
  44 | 
  45 |   await page.setViewportSize({ width: 390, height: 844 });
  46 |   const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  47 |   expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
  48 |   await page.goto('/instructor/settings');
  49 |   await expect(page.getByText('Payout chưa khả dụng trong pilot')).toBeVisible();
  50 |   await expect(page.getByRole('button', { name: 'Gửi yêu cầu rút tiền' })).toHaveCount(0);
  51 |   expect(consoleErrors).toEqual([]);
  52 |   expect(pageErrors).toEqual([]);
  53 | });
  54 | 
```