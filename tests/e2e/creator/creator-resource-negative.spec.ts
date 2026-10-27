import { test, expect as baseExpect, type Page } from '@playwright/test';

const expect = baseExpect.configure({ timeout: 30000 });
const gateway = process.env.KONG_BASE_URL || 'http://localhost:8000';

const studentEmail = process.env.E2E_STUDENT_FREE_EMAIL!;
const defaultPassword = process.env.E2E_PASSWORD!;

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

async function loginAs(page: Page, email: string, returnPath = '/') {
  expect(email, 'development actor is required').toBeTruthy();
  expect(defaultPassword, 'development password is required').toBeTruthy();
  await page.goto(`/login?returnTo=${encodeURIComponent(returnPath)}`);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(defaultPassword);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  try {
    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 30000, waitUntil: 'domcontentloaded' });
  } finally {
    if (page.url().includes('/login')) await page.getByLabel('Mật khẩu', { exact: true }).fill('', { timeout: 1000 }).catch(() => undefined);
  }
}

test.describe('R5 Creator Resource Negative & Boundary Tests (Q03, Q04, Q07, Q10, Q14)', () => {
  test('Non-admin student cannot access admin submissions queue', async ({ page }) => {
    test.setTimeout(60000);
    await loginAs(page, studentEmail, '/admin/courses');

    const token = (await page.context().cookies()).find(c => c.name === 'accessToken')?.value;
    expect(token).toBeTruthy();
    const response = await page.request.get(`${gateway}/course/api/admin/course-submissions`, { headers: { Authorization: `Bearer ${token}` } });
    expect(response.status()).toBe(403);
    expect((await response.json()).success).toBe(false);

    await expect(page).not.toHaveURL(/\/admin\/courses/);
  });

  test('Non-instructor student cannot access creator studio course creation', async ({ page }) => {
    test.setTimeout(60000);
    await loginAs(page, studentEmail, '/instructor/courses/create');

    await expect(page).toHaveURL(/\/dashboard$/);
    const token = (await page.context().cookies()).find(c => c.name === 'accessToken')?.value;
    expect(token).toBeTruthy();
    const response = await page.request.get(`${gateway}/course/api/instructor/courses/00000000-0000-4000-8000-000000000001/workflow`, { headers: { Authorization: `Bearer ${token}` } });
    expect(response.status()).toBe(403);

  });

  test('Payment order creation rejects invalid/negative price boundary via API', async ({ page }) => {
    test.setTimeout(60000);
    await loginAs(page, studentEmail, '/');
    const cookies = await page.context().cookies();
    const token = cookies.find((c) => c.name === 'accessToken')?.value;

    expect(token, 'payment boundary needs an authenticated actor').toBeTruthy();
    const before = await page.request.get(`${gateway}/payment/api/orders/my`, { headers: { Authorization: `Bearer ${token}` } });
    expect(before.status()).toBe(200);
    const response = await page.request.post(`${gateway}/payment/api/orders`, {
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      data: { courseId: 'non-existent-course-boundary', expectedPriceVnd: -50000 },
    });
    expect(response.status()).toBe(400);
    expect((await response.json()).success).toBe(false);
    const after = await page.request.get(`${gateway}/payment/api/orders/my`, { headers: { Authorization: `Bearer ${token}` } });
    expect(after.status()).toBe(200);
    expect((await after.json()).data).toEqual((await before.json()).data);
  });

  test('Public course page gracefully handles non-existent or invalid creator course slugs', async ({ page }) => {
    test.setTimeout(60000);
    await page.goto('/courses/invalid-slug-r5-negative-test-not-found');

    // Should show 404 or safe fallback without throwing unhandled runtime error
    await expect(page.getByRole('heading', { name: '404', exact: true })).toBeVisible();
  });
});
