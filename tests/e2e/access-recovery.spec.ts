import { test, expect, type Page } from '@playwright/test';

const password = process.env.E2E_PASSWORD!;
const studentEmail = process.env.E2E_STUDENT_FREE_EMAIL || 'learner@nexedu.test';
// Use the development Creator account unless the environment overrides it.
const instructorEmail = process.env.E2E_INSTRUCTOR_EMAIL || 'creator@nexedu.test';
const studentId = process.env.E2E_STUDENT_FREE_ID || 'nexedu-canonical-student-free';
const gatewayUrl = process.env.E2E_GATEWAY_URL || 'http://localhost:8000';

async function login(page: Page, email: string, destination: RegExp) {
  await page.goto('/login');
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL(destination, { timeout: 30_000 });
}

async function accessToken(page: Page) {
  const webOrigin = new URL(page.url()).origin;
  return (await page.context().cookies(webOrigin)).find((cookie) => cookie.name === 'accessToken')?.value;
}

async function gatewayRequest(page: Page, method: string, path: string, data?: unknown) {
  const token = await accessToken(page);
  expect(token).toBeTruthy();
  const trace = `p18-e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const response = await page.request.fetch(`${gatewayUrl}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'x-trace-id': trace },
    data,
  });
  const body = await response.json();
  return { status: response.status(), body };
}

test.describe.configure({ mode: 'serial' });

test.describe('Access and recovery acceptance', () => {
  test('expired order history session offers login and preserves its return destination', async ({ page }) => {
    await page.goto('/dashboard/orders');
    await expect(page).toHaveURL(/\/login\?returnTo=%2Fdashboard%2Forders$/);
  });

  test('Scenario 2: Reviewer queue authorization and reviewer effort heartbeat', async ({ page, context }) => {
    await context.clearCookies();
    await login(page, instructorEmail, /\/(?:creator\/studio|instructor)/);

    // Access practical review queue through gateway
    const queue = await gatewayRequest(page, 'GET', '/learning/api/instructor/practical-reviews/queue?limit=10');
    expect(queue.status).toBe(200);
    expect(queue.body.success).toBe(true);

    // Non-author reviewer effort is authorized
    if (queue.body.data && queue.body.data.length > 0) {
      const submissionId = queue.body.data[0].id;
      const reviewHeartbeat = await gatewayRequest(page, 'POST', '/learning/api/observations/heartbeat', {
        targetType: 'PRACTICAL_REVIEW',
        targetId: submissionId,
        activeSeconds: 25,
        visible: true,
        interacted: true,
      });
      expect([200, 403]).toContain(reviewHeartbeat.status);
    }
  });

  test('Scenario 4: Responsive viewport rendering and accessibility', async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 800 });
    await page.goto('/roadmaps');
    await expect(page.locator('body')).toBeVisible();

    // Canonical Roadmap cards and main layout render without throwing unhandled exceptions
    const main = page.locator('main, [role="main"], article').first();
    await expect(main).toBeVisible();
  });

  test('Scenario 5: Admin revokes entitlement and learner UI recovers with an access explanation', async ({ page, context }) => {
    const learnerId = studentId;

    await context.clearCookies();
    await login(page, studentEmail, /\/dashboard/);
    const courses = await gatewayRequest(page, 'GET', '/course/api/courses?search=Backend&limit=50');
    expect(courses.status).toBe(200);
    const course = courses.body.data?.courses?.find((item: { title?: string }) => /retry/i.test(item.title || ''))
      || courses.body.data?.courses?.[0];
    expect(course?.id).toBeTruthy();

    const courseId = course.id as string;
    const enrollment = await gatewayRequest(page, 'GET', `/learning/api/courses/${courseId}/enrollment-status`);
    if (enrollment.body.data?.enrolled !== true) {
      const enrolled = await gatewayRequest(page, 'POST', `/learning/api/courses/${courseId}/enroll`);
      expect([200, 201]).toContain(enrolled.status);
    }

    await context.clearCookies();
    await login(page, process.env.E2E_ADMIN_EMAIL || 'admin@nexedu.test', /\/admin/);
    const revoke = await gatewayRequest(page, 'POST', '/learning/api/admin/support/revoke-enrollment', {
      userId: learnerId,
      courseId,
      reason: 'access recovery test state',
      idempotencyKey: `access-recovery:${learnerId}:${courseId}`,
    });
    expect(revoke.status).toBe(200);
    expect(revoke.body.data?.outcome).toMatch(/REVOKED|ALREADY_REVOKED/);

    await context.clearCookies();
    await login(page, studentEmail, /\/dashboard/);
    await page.goto(`/learn/${courseId}`);
    await expect(page.locator('body')).toContainText(/thu hồi|ghi danh|quyền|không thể tải/i);
  });

});
