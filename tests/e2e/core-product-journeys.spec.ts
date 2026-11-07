import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const password = process.env.E2E_PASSWORD!;
const freeStudent = process.env.E2E_STUDENT_FREE_EMAIL || 'learner@nexedu.test';
const paidStudent = process.env.E2E_STUDENT_PAID_EMAIL || 'paid.learner@nexedu.test';
const instructor = process.env.E2E_INSTRUCTOR_EMAIL || 'creator@nexedu.test';
const admin = process.env.E2E_ADMIN_EMAIL || 'admin@nexedu.test';
const freeCourseSlug = process.env.E2E_FREE_COURSE_SLUG || 'nexedu-demo-free-course';
const freeCourseId = process.env.E2E_FREE_COURSE_ID || 'a2eb7daa-6ab9-503c-a2a0-070d077d073a';
const paidCourseId = process.env.E2E_PAID_COURSE_ID || '8b194093-1bab-5277-a01d-0578f9e9b739';
const pendingOrderId = process.env.E2E_PENDING_ORDER_ID || '1c73e873-cd4c-5f3e-a93c-0b8453b8ded7';

async function login(page: Page, email: string, destination: string) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForURL((url: URL) => url.pathname.startsWith(destination), { timeout: 120_000 });
}

test.describe('Core product journeys', () => {
  test.describe.configure({ mode: 'serial', timeout: 120_000 });
  test('Guest keeps an out-of-coverage goal as intent until login and scope selection', async ({ page }) => {
    const targetOutcome = 'Đi làm Fullstack trong một tháng bằng Kubernetes';
    await page.goto('/');

    const outcomeIds = await page.locator('dialog textarea').evaluateAll((fields) => fields.map((field) => field.id));
    expect(outcomeIds).toHaveLength(2);
    expect(new Set(outcomeIds).size).toBe(outcomeIds.length);

    await page.getByRole('button', { name: 'Bắt đầu từ mục tiêu' }).click();
    const outcome = page.getByRole('textbox', { name: 'Mục tiêu ngắn của bạn' });
    await expect(outcome).toBeVisible();
    await outcome.fill(targetOutcome);
    await page.getByRole('button', { name: 'Tiếp tục đăng nhập' }).last().click();
    await page.waitForURL((url: URL) => url.pathname === '/login');

    const draft = await page.evaluate(() => {
      const value = sessionStorage.getItem('nexedu.guest-goal-draft.v1');
      sessionStorage.removeItem('nexedu.guest-goal-draft.v1');
      return value ? JSON.parse(value) as { targetOutcome?: string } : null;
    });
    expect(draft?.targetOutcome).toBe(targetOutcome);
    expect(new URL(page.url()).searchParams.get('returnTo')).toBe('/dashboard?resume=goal');
  });

  test('S1 student resumes and persists free-course lesson completion', async ({ page }) => {
    await login(page, freeStudent, '/dashboard');
    await page.goto(`/courses/${freeCourseSlug}`);
    await expect(page.getByRole('heading', { name: /HTML\/CSS: Xây dựng website đầu tiên/i })).toBeVisible();
    await page.getByRole('button', { name: 'Vào học ngay' }).click();
    await page.waitForURL(new RegExp(`/learn/${freeCourseId}/lesson/`));
    await expect(page.getByRole('heading', { name: /Website hoạt động như thế nào/i })).toBeVisible();
    await page.getByRole('button', { name: 'Đánh dấu hoàn thành bài học' }).click();
    await expect(page.getByText('Đã xong').first()).toBeVisible();
    await page.reload();
    await expect(page.getByText('Đã xong').first()).toBeVisible();
  });

  test('S2 paid learner sees canonical order status and continuation action', async ({ page }) => {
    await login(page, paidStudent, '/dashboard');
    await page.goto('/dashboard/orders');
    await expect(page.getByRole('heading', { name: 'Lịch sử đơn hàng', exact: true })).toBeVisible();
    await expect(page.getByText(/Đơn #/).first()).toBeVisible();
    await expect(page.getByText(/Chờ thanh toán|Đã thanh toán|Đã hoàn tiền|Đã hết hạn/).first()).toBeVisible();
    const initialOrderCount = await page.getByText(/^Đơn #/).count();
    expect(await page.getByRole('button', { name: /Tiếp tục thanh toán|Thanh toán lại/ }).count()
      + await page.getByRole('link', { name: 'Vào học' }).count()).toBeGreaterThan(0);

    const expiredPayment = page.getByRole('button', { name: 'Thanh toán lại', exact: true }).first();
    if (await expiredPayment.count() > 0) {
      await expiredPayment.click();
      await expect(page.getByAltText('Mã QR thanh toán SePay')).toBeVisible();
      await expect(page.getByText('Quyền học chưa hoạt động.', { exact: true })).toBeVisible();
      await page.getByRole('button', { name: 'Kiểm tra lại trạng thái', exact: true }).click();
      await expect(page.getByAltText('Mã QR thanh toán SePay')).toBeVisible();

      const paymentCode = await page.locator('p').filter({ hasText: 'Nội dung:' }).locator('span').textContent();
      expect(paymentCode).toBeTruthy();
      await page.reload();
      await expect(page.getByText(`Đơn #${paymentCode}`, { exact: true })).toBeVisible();
      expect(await page.getByText(/^Đơn #/).count()).toBe(initialOrderCount + 1);
    }
  });

  test('S3 instructor answer is visible from the learner Q&A thread', async ({ page, context }) => {
    await login(page, freeStudent, '/dashboard');
    await page.goto('/dashboard/qa');
    await expect(page.getByRole('heading', { name: /hỏi đáp của tôi/i })).toBeVisible();
    await page.getByRole('link', { name: /How should I resume this lesson/i }).click();
    await expect(page).toHaveURL(/\/qa\//);
    await expect(page.getByRole('heading', { name: /How should I resume this lesson/i })).toBeVisible();

    const answer = `Core browser answer ${Date.now()}`;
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
    await expect(page.getByText('NEXEDU-RELIABILITY-0001')).toBeVisible();
    await page.getByRole('link', { name: 'Xem chứng chỉ' }).click();
    await expect(page).toHaveURL(/\/certificates\/NEXEDU-RELIABILITY-0001/);
    await expect(page.getByText('Valid certificate')).toBeVisible();
  });

  test('S5 support context reaches admin evidence/reply and returns resolution to student', async ({ page, context }) => {
    await login(page, freeStudent, '/dashboard');
    await page.goto(`/dashboard/support?courseId=${paidCourseId}&orderId=${pendingOrderId}`);
    await expect(page.getByRole('heading', { name: /hỗ trợ/i })).toBeVisible();
    await expect(page.getByText(/context|khóa học|đơn hàng/i).first()).toBeVisible();

    const reply = `Core support resolution ${Date.now()}`;
    await expect(page.getByText('Payment needs context').first()).toBeVisible();
    await context.clearCookies();
    await page.evaluate(() => window.localStorage.clear());
    await login(page, admin, '/admin');
    await page.goto('/admin/support');
    await expect(page.getByRole('heading', { name: /quản lý hỗ trợ/i })).toBeVisible();
    await page.getByRole('button', { name: /Payment needs context/i }).first().click();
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
    await page.goto(`/instructor/courses/${freeCourseSlug}`);
    await expect(page.getByText(/điều kiện xuất bản|publish/i).first()).toBeVisible();
  });

  test('I2 instructor learner report exposes server-side filters and export', async ({ page }) => {
    await login(page, instructor, '/instructor');
    await page.goto(`/instructor/courses/${freeCourseSlug}/learners`);
    await expect(page.getByLabel(/lọc trạng thái học viên/i)).toBeVisible();
    await expect(page.getByLabel(/tìm theo tên/i)).toBeVisible();
    await expect(page.getByRole('button', { name: /csv|xuất/i })).toBeVisible();
  });

  test('A1 admin can inspect order/refund work queue and status evidence', async ({ page }) => {
    await login(page, admin, '/admin');
    await page.goto('/admin/orders');
    await expect(page.getByRole('button', { name: 'Làm mới', exact: true })).toBeEnabled();
    await expect(page.getByRole('heading', { name: /đơn (thanh toán|hàng)|order/i })).toBeVisible();
    await expect(page.getByText(/Hoàn tiền|REFUNDED|Đã hoàn tiền|ORDER_REFUNDED/i).first()).toBeVisible();
    await page.getByRole('link', { name: /^Rút tiền/ }).click();
    await expect(page).toHaveURL(/\/admin\/payouts$/);
    await expect(page.getByRole('heading', { name: 'Quản lý rút tiền', exact: true })).toBeVisible();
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

  test('login surface remains usable across supported viewports', async ({ page }) => {
    for (const viewport of [{ width: 360, height: 800 }, { width: 768, height: 1024 }, { width: 1440, height: 900 }]) {
      await page.setViewportSize(viewport);
      await page.goto('/login');
      await expect(page.getByLabel('Email')).toBeVisible();
      await expect(page.getByRole('button', { name: 'Đăng nhập' })).toBeVisible();
    }
  });
});
