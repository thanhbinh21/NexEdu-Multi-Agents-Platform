# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: creator-studio-public-overview.spec.ts >> Course-free Creator sees published public work in Studio after reload
- Location: tests\e2e\creator-studio-public-overview.spec.ts:16:5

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
  5  | const packKey = 'P2_CREATOR_PUBLIC_HTTP_RETRY';
  6  | const packTitle = 'Xử lý an toàn khi request bị timeout';
  7  | 
  8  | async function login(page: Page) {
  9  |   await page.goto('/login');
  10 |   await page.getByLabel('Email').fill(creatorEmail);
  11 |   await page.getByLabel('Mật khẩu').fill(password);
  12 |   await page.getByRole('button', { name: 'Đăng nhập' }).click();
> 13 |   await page.waitForURL((url: URL) => url.pathname.startsWith('/instructor'), { timeout: 60_000 });
     |              ^ TimeoutError: page.waitForURL: Timeout 60000ms exceeded.
  14 | }
  15 | 
  16 | test('Course-free Creator sees published public work in Studio after reload', async ({ page }) => {
  17 |   test.setTimeout(120_000);
  18 |   const consoleErrors: string[] = [];
  19 |   const pageErrors: string[] = [];
  20 |   page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  21 |   page.on('pageerror', (error) => pageErrors.push(error.message));
  22 | 
  23 |   await login(page);
  24 |   await page.goto('/instructor');
  25 |   await expect(page.getByRole('heading', { name: 'Tổng quan Creator' })).toBeVisible();
  26 |   await expect(page.getByRole('heading', { name: 'Chưa có Course' })).toBeVisible();
  27 |   await expect(page.getByText('Bạn có thể chia sẻ kiến thức public miễn phí; tạo Course khi cần một lộ trình học có cấu trúc.')).toBeVisible();
  28 |   await expect(page.getByText('Kiến thức bạn đã chia sẻ', { exact: true })).toBeVisible();
  29 |   await expect(page.getByText('1 pack đang public')).toBeVisible();
  30 |   const publicPackLink = page.getByRole('link', { name: new RegExp(packTitle) });
  31 |   await expect(publicPackLink).toHaveAttribute('href', `/learning-packs/${packKey}`);
  32 |   await expect(publicPackLink).toContainText('Public · 1 Unit');
  33 | 
  34 |   await page.reload();
  35 |   await expect(page.getByText('1 pack đang public')).toBeVisible();
  36 |   await expect(page.getByRole('link', { name: new RegExp(packTitle) })).toHaveAttribute('href', `/learning-packs/${packKey}`);
  37 |   await page.setViewportSize({ width: 390, height: 844 });
  38 |   const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  39 |   expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
  40 |   expect(consoleErrors).toEqual([]);
  41 |   expect(pageErrors).toEqual([]);
  42 | });
  43 | 
```