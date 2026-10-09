# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: community-learning-bridge.spec.ts >> authenticated community thread hydrates its reply control without mismatch
- Location: tests\e2e\community-learning-bridge.spec.ts:16:5

# Error details

```
Error: expect(page).toHaveURL(expected) failed

Expected pattern: /\/dashboard(?:\/|$)/
Received string:  "http://localhost:3000/login"
Timeout: 5000ms

Call log:
  - Expect "toHaveURL" with timeout 5000ms
    14 × locator resolved to <html lang="vi">…</html>
       - unexpected value "http://localhost:3000/login"

```

```yaml
- link "NEXT Edu Logo NEXT Edu":
  - /url: /
  - img "NEXT Edu Logo"
  - text: NEXT Edu
- heading "Trở Lại Với Hành Trình Học Tập Của Bạn" [level=1]
- paragraph: Đăng nhập để lưu nhu cầu, kiểm tra phạm vi đã công bố và theo dõi bước tiếp theo khi có nội dung phù hợp.
- paragraph: Mục tiêu rõ ràng
- paragraph: Ghi lại nhu cầu học; nội dung đã công bố xác định phạm vi hỗ trợ.
- paragraph: Kiến thức có nguồn
- paragraph: Kiểm tra phạm vi, prerequisite và nguồn được công bố của từng resource.
- paragraph: Bước tiếp theo
- paragraph: Theo dõi hoạt động tiếp theo gắn với nội dung đã chọn.
- text: Đăng Nhập Truy cập nền tảng học tập thế hệ mới Email
- textbox "Email":
  - /placeholder: nhapemail@domain.com
  - text: paid.learner@nexedu.test
- text: Mật khẩu
- link "Quên mật khẩu?":
  - /url: /forgot-password
- textbox "Mật khẩu":
  - /placeholder: Nhập mật khẩu của bạn
  - text: rEZOOsKRpe0jKG45CLNEpcvtPm_iYohe
- checkbox "Ghi nhớ đăng nhập trên thiết bị này" [checked]
- text: Ghi nhớ đăng nhập trên thiết bị này
- paragraph: Invalid email or password
- button "Đăng nhập"
- text: Hoặc tiếp tục với
- button "Tiếp tục với Google"
- status
- paragraph:
  - text: Chưa có tài khoản?
  - link "Đăng ký ngay":
    - /url: /register
- alert
- status "Thông báo"
```

# Test source

```ts
  1  | import { createHash } from 'node:crypto';
  2  | import { expect, test, type Page } from '@playwright/test';
  3  | import pg from 'pg';
  4  | 
  5  | const password = process.env.E2E_PASSWORD!;
  6  | const paidLearnerId = 'nexedu-canonical-student-paid';
  7  | 
  8  | async function loginAsPaidLearner(page: Page) {
  9  |   await page.goto('/login');
  10 |   await page.locator('input[name="email"]').fill('paid.learner@nexedu.test');
  11 |   await page.locator('input[name="password"]').fill(password);
  12 |   await page.getByRole('button', { name: 'Đăng nhập' }).click();
> 13 |   await expect(page).toHaveURL(/\/dashboard(?:\/|$)/);
     |                      ^ Error: expect(page).toHaveURL(expected) failed
  14 | }
  15 | 
  16 | test('authenticated community thread hydrates its reply control without mismatch', async ({ page }) => {
  17 |   const hydrationErrors: string[] = [];
  18 |   page.on('console', (message) => {
  19 |     if (message.type() === 'error' && /hydration failed|hydration mismatch/i.test(message.text())) {
  20 |       hydrationErrors.push(message.text());
  21 |     }
  22 |   });
  23 | 
  24 |   await loginAsPaidLearner(page);
  25 | 
  26 |   await page.goto('/community/threads/nexedu-canonical-community-thread-01');
  27 |   await expect(page.getByRole('button', { name: 'Gửi phản hồi' })).toBeEnabled();
  28 |   await expect(page.getByRole('region', { name: 'Học tiếp từ thảo luận này' })).toBeVisible();
  29 |   expect(hydrationErrors).toEqual([]);
  30 | });
  31 | 
  32 | test('expired refresh session returns a protected deep link to login', async ({ page, context }) => {
  33 |   await loginAsPaidLearner(page);
  34 |   const cookies = await context.cookies('http://localhost:3000');
  35 |   const refreshToken = cookies.find((cookie) => cookie.name === 'refreshToken')?.value;
  36 |   expect(refreshToken).toBeTruthy();
  37 |   const refreshTokenHash = createHash('sha256').update(refreshToken!).digest('hex');
  38 |   if (process.env.NODE_ENV !== 'development' || !process.env.DATABASE_URL) {
  39 |     throw new Error('Run the session-expiry acceptance test through the verified development database wrapper.');
  40 |   }
  41 |   const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
  42 | 
  43 |   try {
  44 |     await client.connect();
  45 |     const expired = await client.query(`
  46 |       UPDATE refresh_tokens SET expires_at = NOW() - INTERVAL '1 second'
  47 |       WHERE token = $1 AND user_id = $2 RETURNING id
  48 |     `, [refreshTokenHash, paidLearnerId]);
  49 |     expect(expired.rowCount).toBe(1);
  50 | 
  51 |     await context.clearCookies({ name: 'accessToken' });
  52 |     await page.goto('/dashboard/orders');
  53 |     await expect(page).toHaveURL(/\/login\?returnTo=%2Fdashboard%2Forders$/);
  54 |   } finally {
  55 |     if (client) {
  56 |       await client.query('DELETE FROM refresh_tokens WHERE token = $1 AND user_id = $2', [refreshTokenHash, paidLearnerId]).catch(() => undefined);
  57 |       await client.end().catch(() => undefined);
  58 |     }
  59 |   }
  60 | });
  61 | 
```