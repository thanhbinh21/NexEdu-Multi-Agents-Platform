import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const password = process.env.E2E_PASSWORD!;
const studentEmail = process.env.E2E_STUDENT_FREE_EMAIL || 'learner@nexedu.test';
const instructorEmail = process.env.E2E_INSTRUCTOR_EMAIL || 'creator@nexedu.test';
const adminEmail = process.env.E2E_ADMIN_EMAIL || 'admin@nexedu.test';
const gatewayUrl = process.env.E2E_GATEWAY_URL || 'http://localhost:8000';
const foundationPrefix = 'nexedu-demo';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

async function login(page: Page, email: string, destination: RegExp) {
  await page.goto('/login');
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  await page.locator('form button[type="submit"]').click();
  await page.waitForURL(destination, { timeout: 60_000 });
}

async function accessToken(page: Page) {
  const webOrigin = new URL(page.url()).origin;
  return (await page.context().cookies(webOrigin)).find((cookie) => cookie.name === 'accessToken')?.value;
}

async function gatewayRequest(page: Page, method: string, path: string, data?: unknown) {
  const token = await accessToken(page);
  expect(token).toBeTruthy();
  const trace = `core-learning-browser-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const response = await page.request.fetch(`${gatewayUrl}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'x-trace-id': trace, 'x-idempotency-key': `core-learning-${trace}` },
    data,
  });
  const body = await response.json();
  expect(body).toEqual(expect.objectContaining({ success: true, code: expect.any(Number), data: expect.anything(), trace_id: expect.any(String) }));
  return body as { data: any; trace_id: string };
}

test.describe.configure({ mode: 'serial', timeout: 60_000 });

test.describe('Core learning browser and Kong evidence', () => {
  test('retires GoalPlan creation and redirects legacy learner entry through Kong', async ({ page }) => {
    await login(page, studentEmail, /\/dashboard/);
    const token = await accessToken(page);
    expect(token).toBeTruthy();

    const retired = await page.request.post(`${gatewayUrl}/learning/api/goal-plans`, {
      headers: { Authorization: `Bearer ${token}` },
      data: { goalId: 'FOUNDATION', topicKey: 'web-foundations', idempotencyKey: `retired-${Date.now()}` },
    });
    expect(retired.status()).toBe(410);
    expect(await retired.json()).toMatchObject({ success: false, code: 410, message: 'LEGACY_AUTHORING_RETIRED', data: null });

    await page.goto('/dashboard/paths?topic=web-foundations&returnTo=%2Froadmaps%2Fjava');
    await expect.poll(() => new URL(page.url()).pathname).toBe('/learning-packs');
    const catalogUrl = new URL(page.url());
    expect(catalogUrl.searchParams.get('topic')).toBe('web-foundations');
    expect(catalogUrl.searchParams.get('returnTo')).toBe('/roadmaps/java');
    await expect(page.getByRole('heading', { name: 'Tra cứu lộ trình cũ', exact: true })).toBeVisible();
  });

  test('renders role-complete Student, Instructor and Admin surfaces', async ({ page, context }) => {
    await login(page, studentEmail, /\/dashboard/);
    await expect(page.getByRole('heading', { name: /NexEdu Learner/ })).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText('Retry-Safe Backend Foundations', { exact: true })).toBeVisible({ timeout: 15_000 });

    await context.clearCookies();
    await login(page, instructorEmail, /\/instructor/);
    await page.goto('/instructor/reviews');
    await expect(page.getByRole('heading', { name: 'Practical review' })).toBeVisible();
    await expect(page.getByText('Practical review queue')).toBeVisible();

    await context.clearCookies();
    await login(page, adminEmail, /\/admin/);
    await page.goto('/admin/learning-foundation');
    await expect(page.getByRole('heading', { name: 'Learning foundation' })).toBeVisible();
    await expect(page.getByText('Published skill framework')).toBeVisible();
    await expect(page.getByText('Reliable Workflow Foundations')).toBeVisible({ timeout: 15_000 });
  });

  test('supports keyboard traversal, 200% visual zoom and an accessibility tree smoke @a11y-manual', async ({ page }) => {
    const consoleErrors: string[] = [];
    page.on('console', (message) => {
      if (message.type() === 'error') consoleErrors.push(message.text());
    });
    page.on('pageerror', (error) => consoleErrors.push(error.message));

    await login(page, studentEmail, /\/dashboard/);
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: /NexEdu Learner/ })).toBeVisible({ timeout: 15_000 });

    const focusedElements: Array<{ tag: string; visible: boolean }> = [];
    for (let index = 0; index < 12; index += 1) {
      await page.keyboard.press('Tab');
      const focused = await page.evaluate(() => {
        const element = document.activeElement as HTMLElement | null;
        if (!element) return null;
        const rect = element.getBoundingClientRect();
        const style = window.getComputedStyle(element);
        return { tag: element.tagName, visible: rect.width > 0 && rect.height > 0 && style.visibility !== 'hidden' && style.display !== 'none' };
      });
      if (focused) focusedElements.push(focused);
    }
    expect(focusedElements.some((element) => ['A', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA'].includes(element.tag))).toBe(true);
    expect(focusedElements.every((element) => element.visible)).toBe(true);

    const client = await page.context().newCDPSession(page);
    const accessibilityTree = await client.send('Accessibility.getFullAXTree');
    const roles = new Set((accessibilityTree.nodes ?? []).map((node: { role?: { value?: string } }) => node.role?.value));
    expect(roles.has('button')).toBe(true);
    expect(roles.has('link')).toBe(true);

    await page.setViewportSize({ width: 640, height: 900 });
    await client.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
    await expect(page.getByRole('heading', { name: /NexEdu Learner/ })).toBeVisible();
    const layout = await page.evaluate(() => ({ viewportWidth: window.innerWidth, documentWidth: document.documentElement.scrollWidth }));
    expect(layout.documentWidth).toBeLessThanOrEqual(layout.viewportWidth * 2 + 16);
    await client.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
    expect(consoleErrors).toEqual([]);
  });

  for (const [label, email, destination, route, heading] of [
      ['Student dashboard', studentEmail, /\/dashboard/, '/dashboard', 'NexEdu Learner'],
    ['Instructor review queue', instructorEmail, /\/instructor/, '/instructor/reviews', 'Practical review'],
    ['Admin learning foundation', adminEmail, /\/admin/, '/admin/learning-foundation', 'Learning foundation'],
  ] as const) {
    test(`${label} has no axe violations @a11y`, async ({ page }) => {
      await login(page, email, destination);
      await page.goto(route);
      const surfaceHeading = label === 'Student dashboard'
        ? page.getByRole('heading', { name: /NexEdu Learner/ })
        : page.getByText(heading, { exact: true }).first();
      await expect(surfaceHeading).toBeVisible({ timeout: 15_000 });
      const results = await new AxeBuilder({ page }).analyze();
      expect(results.violations).toEqual([]);
    });
  }
});
