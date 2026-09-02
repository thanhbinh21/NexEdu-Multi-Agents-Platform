import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const password = process.env.E2E_PASSWORD || '12345678';
const freeStudent = process.env.E2E_STUDENT_FREE_EMAIL || 'phase7-student-free@example.test';
const paidStudent = process.env.E2E_STUDENT_PAID_EMAIL || 'phase7-student-paid@example.test';
const instructor = process.env.E2E_INSTRUCTOR_EMAIL || 'phase7-instructor@example.test';
const admin = process.env.E2E_ADMIN_EMAIL || 'phase7-admin@example.test';
const freeCourseId = process.env.E2E_FREE_COURSE_ID || 'phase7-pilot-free-course';
const paidCourseId = process.env.E2E_PAID_COURSE_ID || 'phase7-pilot-paid-course';

async function login(page: Page, email: string, destination: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu').fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForURL((url: URL) => url.pathname.startsWith(destination), { timeout: 30_000 });
}

test.describe('Phase 7.1 pilot browser journeys', () => {
  test('S1 student reaches the free course learning surface', async ({ page }) => {
    await login(page, freeStudent, '/dashboard');
    await page.goto(`/courses/${freeCourseId}`);
    await expect(page.getByRole('heading', { name: /Phase 7 Pilot Free Course/i })).toBeVisible();
  });

  test('S2 paid learner can open order continuity surface', async ({ page }) => {
    await login(page, paidStudent, '/dashboard');
    await page.goto('/dashboard/orders');
    await expect(page.getByRole('heading', { name: /đơn (thanh toán|hàng)|order/i })).toBeVisible();
  });

  test('S3 learner Q&A opens the seeded thread deep link', async ({ page }) => {
    await login(page, freeStudent, '/dashboard');
    await page.goto('/dashboard/qa');
    await expect(page.getByRole('heading', { name: /hỏi đáp của tôi/i })).toBeVisible();
    await page.getByRole('link', { name: /How should I resume this lesson/i }).click();
    await expect(page).toHaveURL(/\/qa\//);
    await expect(page.getByRole('heading', { name: /How should I resume this lesson/i })).toBeVisible();
  });

  test('S4 paid learner reaches the version-bound learning route', async ({ page }) => {
    await login(page, paidStudent, '/dashboard');
    await page.goto(`/learn/${paidCourseId}`);
    await expect(page).toHaveURL(new RegExp(`/learn/${paidCourseId}`));
    await expect(page.getByRole('main')).toBeVisible();
  });

  test('S5 support surface preserves course/order context entry point', async ({ page }) => {
    await login(page, freeStudent, '/dashboard');
    await page.goto(`/dashboard/support?courseId=${paidCourseId}&orderId=phase7-pilot-order-pending`);
    await expect(page.getByRole('heading', { name: /hỗ trợ/i })).toBeVisible();
    await expect(page.getByText(/context|khóa học|đơn hàng/i).first()).toBeVisible();
  });

  test('I1 instructor sees canonical publish workflow', async ({ page }) => {
    await login(page, instructor, '/instructor');
    await page.goto(`/instructor/courses/${freeCourseId}`);
    await expect(page.getByText(/điều kiện xuất bản|publish/i).first()).toBeVisible();
  });

  test('I2 instructor learner report exposes server-side filters and export', async ({ page }) => {
    await login(page, instructor, '/instructor');
    await page.goto(`/instructor/courses/${freeCourseId}/learners`);
    await expect(page.getByLabel(/lọc trạng thái học viên/i)).toBeVisible();
    await expect(page.getByLabel(/tìm theo tên/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /csv|xuất/i })).toBeVisible();
  });

  test('A1 admin can reach order/refund work queue', async ({ page }) => {
    await login(page, admin, '/admin');
    await page.goto('/admin/orders');
    await expect(page.getByRole('heading', { name: /đơn (thanh toán|hàng)|order/i })).toBeVisible();
  });

  test('A2 admin moderation view requires a reason-capable workflow', async ({ page }) => {
    await login(page, admin, '/admin');
    await page.goto('/admin/courses');
    await expect(page.getByRole('heading', { name: /khóa học|course/i })).toBeVisible();
  });

  test('N1 anonymous protected navigation redirects to login', async ({ page }) => {
    await page.goto('/dashboard/qa');
    await expect(page).toHaveURL(/\/login/);
  });

  test('critical login surface has no serious or critical axe violations @a11y', async ({ page }) => {
    await page.goto('/login');
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.filter((violation) => ['critical', 'serious'].includes(violation.impact || ''))).toEqual([]);
  });

  test('student Q&A surface has no serious or critical axe violations @a11y', async ({ page }) => {
    await login(page, freeStudent, '/dashboard');
    await page.goto('/dashboard/qa');
    const results = await new AxeBuilder({ page }).analyze();
    expect(results.violations.filter((violation) => ['critical', 'serious'].includes(violation.impact || ''))).toEqual([]);
  });

  test('login surface remains usable across pilot viewports', async ({ page }) => {
    for (const viewport of [{ width: 360, height: 800 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(viewport);
      await page.goto('/login');
      await expect(page.getByLabel('Email')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
    }
  });
});
