# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: core-product-journeys.spec.ts >> Core product journeys >> A1 admin can inspect order/refund work queue and status evidence
- Location: tests\e2e\core-product-journeys.spec.ts:178:7

# Error details

```
Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:3000/login
Call log:
  - navigating to "http://localhost:3000/login", waiting until "load"

```

# Test source

```ts
  1   | import { test, expect, type Page } from '@playwright/test';
  2   | import AxeBuilder from '@axe-core/playwright';
  3   | 
  4   | const password = process.env.E2E_PASSWORD!;
  5   | const freeStudent = process.env.E2E_STUDENT_FREE_EMAIL || 'learner@nexedu.test';
  6   | const paidStudent = process.env.E2E_STUDENT_PAID_EMAIL || 'paid.learner@nexedu.test';
  7   | const instructor = process.env.E2E_INSTRUCTOR_EMAIL || 'creator@nexedu.test';
  8   | const admin = process.env.E2E_ADMIN_EMAIL || 'admin@nexedu.test';
  9   | const freeCourseSlug = process.env.E2E_FREE_COURSE_SLUG || 'nexedu-demo-free-course';
  10  | const freeCourseId = process.env.E2E_FREE_COURSE_ID || 'a2eb7daa-6ab9-503c-a2a0-070d077d073a';
  11  | const paidCourseId = process.env.E2E_PAID_COURSE_ID || '8b194093-1bab-5277-a01d-0578f9e9b739';
  12  | const pendingOrderId = process.env.E2E_PENDING_ORDER_ID || '1c73e873-cd4c-5f3e-a93c-0b8453b8ded7';
  13  | 
  14  | async function login(page: Page, email: string, destination: string) {
> 15  |   await page.goto('/login');
      |              ^ Error: page.goto: net::ERR_CONNECTION_REFUSED at http://localhost:3000/login
  16  |   await page.getByLabel('Email').fill(email);
  17  |   await page.getByLabel('Mật khẩu').fill(password);
  18  |   await page.getByRole('button', { name: 'Đăng nhập' }).click();
  19  |   await page.waitForURL((url: URL) => url.pathname.startsWith(destination), { timeout: 120_000 });
  20  | }
  21  | 
  22  | test.describe('Core product journeys', () => {
  23  |   test.describe.configure({ mode: 'serial', timeout: 120_000 });
  24  |   test('Guest keeps an out-of-coverage goal as intent until login and scope selection', async ({ page }) => {
  25  |     const targetOutcome = 'Đi làm Fullstack trong một tháng bằng Kubernetes';
  26  |     await page.goto('/');
  27  | 
  28  |     const outcomeIds = await page.locator('dialog textarea').evaluateAll((fields) => fields.map((field) => field.id));
  29  |     expect(outcomeIds).toHaveLength(2);
  30  |     expect(new Set(outcomeIds).size).toBe(outcomeIds.length);
  31  | 
  32  |     await page.getByRole('button', { name: 'Bắt đầu từ mục tiêu' }).click();
  33  |     const outcome = page.getByRole('textbox', { name: 'Mục tiêu ngắn của bạn' });
  34  |     await expect(outcome).toBeVisible();
  35  |     await outcome.fill(targetOutcome);
  36  |     await page.getByRole('button', { name: 'Tiếp tục đăng nhập' }).last().click();
  37  |     await page.waitForURL((url: URL) => url.pathname === '/login');
  38  | 
  39  |     const draft = await page.evaluate(() => {
  40  |       const value = sessionStorage.getItem('nexedu.guest-goal-draft.v1');
  41  |       sessionStorage.removeItem('nexedu.guest-goal-draft.v1');
  42  |       return value ? JSON.parse(value) as { targetOutcome?: string } : null;
  43  |     });
  44  |     expect(draft?.targetOutcome).toBe(targetOutcome);
  45  |     expect(new URL(page.url()).searchParams.get('returnTo')).toBe('/dashboard?resume=goal');
  46  |   });
  47  | 
  48  |   test('S1 student resumes and persists free-course lesson completion', async ({ page }) => {
  49  |     await login(page, freeStudent, '/dashboard');
  50  |     await page.goto(`/courses/${freeCourseSlug}`);
  51  |     await expect(page.getByRole('heading', { name: /HTML\/CSS: Xây dựng website đầu tiên/i })).toBeVisible();
  52  |     await page.getByRole('button', { name: 'Vào học ngay' }).click();
  53  |     await page.waitForURL(new RegExp(`/learn/${freeCourseId}/lesson/`));
  54  |     await expect(page.getByRole('heading', { name: /Website hoạt động như thế nào/i })).toBeVisible();
  55  |     await page.getByRole('button', { name: 'Đánh dấu hoàn thành bài học' }).click();
  56  |     await expect(page.getByText('Đã xong').first()).toBeVisible();
  57  |     await page.reload();
  58  |     await expect(page.getByText('Đã xong').first()).toBeVisible();
  59  |   });
  60  | 
  61  |   test('S2 paid learner sees canonical order status and continuation action', async ({ page }) => {
  62  |     await login(page, paidStudent, '/dashboard');
  63  |     await page.goto('/dashboard/orders');
  64  |     await expect(page.getByRole('heading', { name: 'Lịch sử đơn hàng', exact: true })).toBeVisible();
  65  |     await expect(page.getByText(/Đơn #/).first()).toBeVisible();
  66  |     await expect(page.getByText(/Chờ thanh toán|Đã thanh toán|Đã hoàn tiền|Đã hết hạn/).first()).toBeVisible();
  67  |     const initialOrderCount = await page.getByText(/^Đơn #/).count();
  68  |     expect(await page.getByRole('button', { name: /Tiếp tục thanh toán|Thanh toán lại/ }).count()
  69  |       + await page.getByRole('link', { name: 'Vào học' }).count()).toBeGreaterThan(0);
  70  | 
  71  |     const expiredPayment = page.getByRole('button', { name: 'Thanh toán lại', exact: true }).first();
  72  |     if (await expiredPayment.count() > 0) {
  73  |       await expiredPayment.click();
  74  |       await expect(page.getByAltText('Mã QR thanh toán SePay')).toBeVisible();
  75  |       await expect(page.getByText('Quyền học chưa hoạt động.', { exact: true })).toBeVisible();
  76  |       await page.getByRole('button', { name: 'Kiểm tra lại trạng thái', exact: true }).click();
  77  |       await expect(page.getByAltText('Mã QR thanh toán SePay')).toBeVisible();
  78  | 
  79  |       const paymentCode = await page.locator('p').filter({ hasText: 'Nội dung:' }).locator('span').textContent();
  80  |       expect(paymentCode).toBeTruthy();
  81  |       await page.reload();
  82  |       await expect(page.getByText(`Đơn #${paymentCode}`, { exact: true })).toBeVisible();
  83  |       expect(await page.getByText(/^Đơn #/).count()).toBe(initialOrderCount + 1);
  84  |     }
  85  |   });
  86  | 
  87  |   test('S3 instructor answer is visible from the learner Q&A thread', async ({ page, context }) => {
  88  |     await login(page, freeStudent, '/dashboard');
  89  |     await page.goto('/dashboard/qa');
  90  |     await expect(page.getByRole('heading', { name: /hỏi đáp của tôi/i })).toBeVisible();
  91  |     await page.getByRole('link', { name: /How should I resume this lesson/i }).click();
  92  |     await expect(page).toHaveURL(/\/qa\//);
  93  |     await expect(page.getByRole('heading', { name: /How should I resume this lesson/i })).toBeVisible();
  94  | 
  95  |     const answer = `Core browser answer ${Date.now()}`;
  96  |     await context.clearCookies();
  97  |     await page.evaluate(() => window.localStorage.clear());
  98  |     await login(page, instructor, '/instructor');
  99  |     await page.goto('/instructor/qa');
  100 |     await expect(page.getByRole('heading', { name: /Hộp thư Hỏi & Đáp/i })).toBeVisible();
  101 |     await page.getByLabel('Chọn khóa học để xem Q&A').selectOption(freeCourseId);
  102 |     await expect(page.getByText('How should I resume this lesson?')).toBeVisible();
  103 |     await page.getByPlaceholder(/Nhập câu trả lời giải đáp cho học viên/i).fill(answer);
  104 |     await page.getByRole('button', { name: 'Trả lời', exact: true }).click();
  105 | 
  106 |     await context.clearCookies();
  107 |     await page.evaluate(() => window.localStorage.clear());
  108 |     await login(page, freeStudent, '/dashboard');
  109 |     await page.goto('/dashboard/qa');
  110 |     await page.getByRole('link', { name: /How should I resume this lesson/i }).click();
  111 |     await expect(page).toHaveURL(/\/qa\//);
  112 |     await expect(page.getByText(answer)).toBeVisible();
  113 |   });
  114 | 
  115 |   test('S4 paid learner completes the required assessment and verifies certificate', async ({ page }) => {
```