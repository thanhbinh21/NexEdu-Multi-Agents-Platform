# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: creator-earnings-disabled-payout.spec.ts >> Creator sees verified zero earnings and cannot request a disabled payout
- Location: tests\e2e\creator-earnings-disabled-payout.spec.ts:14:5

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
  3  | const creatorEmail = process.env.P2_ZERO_EARNINGS_CREATOR_EMAIL || 'p2-course-author@nexedu.test';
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
  14 | test('Creator sees verified zero earnings and cannot request a disabled payout', async ({ page }) => {
  15 |   test.setTimeout(120_000);
  16 |   const consoleErrors: string[] = [];
  17 |   const pageErrors: string[] = [];
  18 |   page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  19 |   page.on('pageerror', (error) => pageErrors.push(error.message));
  20 | 
  21 |   await login(page);
  22 |   await page.goto('/instructor/analytics');
  23 |   await expect(page.getByRole('heading', { name: 'Phân tích kênh' })).toBeVisible();
  24 |   await expect(page.getByText('Payout chưa được bật. Thu nhập vẫn được ghi nhận, nhưng hiện chưa thể rút.')).toBeVisible();
  25 |   await expect(page.getByRole('heading', { name: 'Bảng kê theo đơn hàng' })).toBeVisible();
  26 |   await expect(page.getByText('Chưa có earning theo đơn hàng')).toBeVisible();
  27 |   await expect(page.getByRole('button', { name: 'Làm mới số liệu' })).toBeVisible();
  28 | 
  29 |   const analyticsAction = '**/instructor/analytics**';
  30 |   await page.route(analyticsAction, async (route) => {
  31 |     if (route.request().method() === 'POST') await route.abort();
  32 |     else await route.continue();
  33 |   });
  34 |   await page.getByRole('button', { name: 'Làm mới số liệu' }).click();
  35 |   await expect(page.getByText('Không tải được dữ liệu doanh thu. Hãy tải lại trang để thử lại.', { exact: true })).toBeVisible();
  36 |   await expect(page.getByRole('button', { name: 'Tải lại dữ liệu' })).toBeVisible();
  37 | 
  38 |   await page.unroute(analyticsAction);
  39 |   consoleErrors.length = 0;
  40 |   pageErrors.length = 0;
  41 |   await page.getByRole('button', { name: 'Tải lại dữ liệu' }).click();
  42 |   await expect(page.getByText('Payout chưa được bật. Thu nhập vẫn được ghi nhận, nhưng hiện chưa thể rút.')).toBeVisible();
  43 |   await expect(page.getByRole('heading', { name: 'Bảng kê theo đơn hàng' })).toBeVisible();
  44 |   await expect(page.getByText('Chưa có earning theo đơn hàng')).toBeVisible();
  45 | 
  46 |   await page.goto('/instructor/settings');
  47 |   await expect(page.getByText('Payout chưa khả dụng trong pilot')).toBeVisible();
  48 |   await expect(page.getByRole('button', { name: 'Gửi yêu cầu rút tiền' })).toHaveCount(0);
  49 |   await expect(page.getByText('Tính năng tạo payout chỉ khả dụng sau khi capability được bật.')).toBeVisible();
  50 |   await page.setViewportSize({ width: 390, height: 844 });
  51 |   const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  52 |   expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
  53 |   expect(consoleErrors).toEqual([]);
  54 |   expect(pageErrors).toEqual([]);
  55 | });
  56 | 
```