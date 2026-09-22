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
  await page.waitForURL((url: URL) => url.pathname.startsWith(destination), { timeout: 120_000 });
}

test.describe('Phase 7.1 pilot browser journeys', () => {
  test.describe.configure({ mode: 'serial', timeout: 120_000 });
  test('S1 student resumes and persists free-course lesson completion', async ({ page }) => {
    await login(page, freeStudent, '/dashboard');
    await page.goto(`/courses/${freeCourseId}`);
    await expect(page.getByRole('heading', { name: /Phase 7 Pilot Free Course/i })).toBeVisible();
    await page.getByRole('button', { name: 'Vào học ngay' }).click();
    await page.waitForURL(new RegExp(`/learn/${freeCourseId}/lesson/`));
    await expect(page.getByRole('heading', { name: /Pilot lesson: first meaningful action/i })).toBeVisible();
    await page.getByRole('button', { name: 'Xong' }).click();
    await expect(page.getByText('Đã xong').first()).toBeVisible();
    await page.reload();
    await expect(page.getByText('Đã xong').first()).toBeVisible();
  });

  test('S2 paid learner sees canonical order status and continuation action', async ({ page }) => {
    await login(page, paidStudent, '/dashboard');
    await page.goto('/dashboard/orders');
    await expect(page.getByRole('heading', { name: /đơn (thanh toán|hàng)|order/i })).toBeVisible();
    await expect(page.getByText(/Đơn #/).first()).toBeVisible();
    await expect(page.getByText(/Chờ thanh toán|Đã thanh toán|Đã hoàn tiền/).first()).toBeVisible();
    expect(await page.getByRole('button', { name: /Tiếp tục thanh toán|Thanh toán lại/ }).count()
      + await page.getByRole('link', { name: 'Vào học' }).count()).toBeGreaterThan(0);
  });

  test('S3 instructor answer is visible from the learner Q&A thread', async ({ page, context }) => {
    await login(page, freeStudent, '/dashboard');
    await page.goto('/dashboard/qa');
    await expect(page.getByRole('heading', { name: /hỏi đáp của tôi/i })).toBeVisible();
    await page.getByRole('link', { name: /How should I resume this lesson/i }).click();
    await expect(page).toHaveURL(/\/qa\//);
    await expect(page.getByRole('heading', { name: /How should I resume this lesson/i })).toBeVisible();

    const answer = `Phase 7.1 browser answer ${Date.now()}`;
    await context.clearCookies();
    await page.evaluate(() => window.localStorage.clear());
    await login(page, instructor, '/instructor');
    await page.goto('/instructor/qa');
    await expect(page.getByRole('heading', { name: /Hộp thư Hỏi & Đáp/i })).toBeVisible();
    await page.getByLabel('Chọn khóa học để xem Q&A').selectOption(freeCourseId);
    await expect(page.getByText('How should I resume this lesson?')).toBeVisible();
    await page.getByPlaceholder(/Nhập câu trả lời giải đáp cho học viên/i).fill(answer);
    await page.getByRole('button', { name: 'Trả lời', exact: true }).click();

    await context.clearCookies();
    await page.evaluate(() => window.localStorage.clear());
    await login(page, freeStudent, '/dashboard');
    await page.goto('/dashboard/qa');
    await page.getByRole('link', { name: /How should I resume this lesson/i }).click();
    await expect(page).toHaveURL(/\/qa\//);
    await expect(page.getByText(answer)).toBeVisible();
  });

  test('S4 paid learner completes the required assessment and verifies certificate', async ({ page }) => {
    await login(page, paidStudent, '/dashboard');
    await page.goto(`/learn/${paidCourseId}`);
    await page.waitForURL(new RegExp(`/learn/${paidCourseId}/lesson/`));
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Bài đánh giá bắt buộc' })).toBeVisible();
    await page.getByRole('button', { name: 'Bắt đầu bài đánh giá' }).click();
    await page.getByText('A longer timeout').click();
    await expect(page.getByRole('button', { name: 'Nộp bài' })).toBeEnabled();
    await page.getByRole('button', { name: 'Nộp bài' }).click();
    await expect(page.getByText(/Kết quả:\s*0%.*Chưa đạt/)).toBeVisible();
    await page.getByRole('button', { name: 'Thử lại' }).click();
    await page.getByText('An idempotency key').click();
    await page.getByRole('button', { name: 'Nộp bài' }).click();
    await expect(page.getByText(/Kết quả:\s*100%.*Đạt/)).toBeVisible();
    await page.goto('/dashboard/certificates');
    await expect(page.getByText('NEXEDU-PHASE7-PILOT')).toBeVisible();
    await page.getByRole('link', { name: 'Xem chứng chỉ' }).click();
    await expect(page).toHaveURL(/\/certificates\/NEXEDU-PHASE7-PILOT/);
    await expect(page.getByText('Valid certificate')).toBeVisible();
  });

  test('S5 support context reaches admin evidence/reply and returns resolution to student', async ({ page, context }) => {
    await login(page, freeStudent, '/dashboard');
    await page.goto(`/dashboard/support?courseId=${paidCourseId}&orderId=phase7-pilot-order-pending`);
    await expect(page.getByRole('heading', { name: /hỗ trợ/i })).toBeVisible();
    await expect(page.getByText(/context|khóa học|đơn hàng/i).first()).toBeVisible();

    const reply = `Phase 7.1 support resolution ${Date.now()}`;
    await expect(page.getByText('Pilot pending payment needs context').first()).toBeVisible();
    await context.clearCookies();
    await page.evaluate(() => window.localStorage.clear());
    await login(page, admin, '/admin');
    await page.goto('/admin/support');
    await expect(page.getByRole('heading', { name: /quản lý hỗ trợ/i })).toBeVisible();
    await page.getByRole('button', { name: /Pilot pending payment needs context/i }).first().click();
    await expect(page.getByText(/Support case context|Người dùng|Order \/ version/i).first()).toBeVisible();
    await page.getByLabel('Phản hồi').fill(reply);
    await page.getByRole('button', { name: 'Gửi phản hồi' }).click();
    await page.getByRole('button', { name: 'Đã giải quyết' }).click();

    await context.clearCookies();
    await page.evaluate(() => window.localStorage.clear());
    await login(page, freeStudent, '/dashboard');
    await page.goto('/dashboard/support');
    await expect(page.getByText(reply)).toBeVisible();
    await expect(page.getByText('Đã giải quyết')).toBeVisible();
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

  test('A1 admin can inspect order/refund work queue and status evidence', async ({ page }) => {
    await login(page, admin, '/admin');
    await page.goto('/admin/orders');
    await expect(page.getByRole('heading', { name: /đơn (thanh toán|hàng)|order/i })).toBeVisible();
    await expect(page.getByText(/Hoàn tiền|REFUNDED|Đã hoàn tiền|ORDER_REFUNDED/i).first()).toBeVisible();
  });

  test('A2 admin moderation view exposes reason and immutable history workflow', async ({ page }) => {
    await login(page, admin, '/admin');
    await page.goto('/admin/courses');
    await expect(page.getByRole('heading', { name: /Vận hành nội dung|khóa học|course/i })).toBeVisible();
    await page.getByRole('button', { name: /Ẩn nội dung|Lưu trữ/ }).first().click();
    await expect(page.getByLabel(/Lý do ẩn nội dung/i)).toBeVisible();
    await page.getByRole('button', { name: 'Hủy' }).click();
    await page.getByRole('button', { name: 'Lịch sử' }).first().click();
    await expect(page.getByText(/lịch sử vận hành|lịch sử kiểm duyệt|moderation history/i).first()).toBeVisible();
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
