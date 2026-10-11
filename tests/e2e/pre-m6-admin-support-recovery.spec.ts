import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('Admin reconciles a committed reply whose response is lost without duplicating it', async ({ page }) => {
  test.setTimeout(120_000);
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  const learnerLogin = await page.request.post(`${gateway}/auth/login`, { data: { email: process.env.E2E_STUDENT_FREE_EMAIL, password: process.env.E2E_PASSWORD } });
  expect(learnerLogin.status()).toBe(200);
  const learnerToken = (await learnerLogin.json()).data.accessToken as string;
  const adminLogin = await page.request.post(`${gateway}/auth/login`, { data: { email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_PASSWORD } });
  expect(adminLogin.status()).toBe(200);
  const adminToken = (await adminLogin.json()).data.accessToken as string;
  const adminHeaders = { Authorization: `Bearer ${adminToken}` };

  let ticketId: string | undefined;
  try {
    const created = await page.request.post(`${gateway}/auth/support/tickets`, {
      headers: { Authorization: `Bearer ${learnerToken}` },
      data: { subject: `M6 development reply recovery ${Date.now()}`, description: 'Technical regression scenario; no human support validation.', category: 'OTHER' },
    });
    expect(created.status()).toBe(201);
    ticketId = (await created.json()).data.id as string;

    await page.goto(`/login?returnTo=${encodeURIComponent(`/admin/support?ticketId=${ticketId}`)}`);
    await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_ADMIN_EMAIL!);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL(url => url.pathname.startsWith('/admin'));
    await page.goto(`/admin/support?ticketId=${ticketId}`);

    const message = `Development reply loss regression ${Date.now()}`;
    await expect(page.getByLabel('Phản hồi yêu cầu')).toBeVisible();
    const hasHorizontalOverflow = () => page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
    expect(await hasHorizontalOverflow()).toBe(false);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await hasHorizontalOverflow()).toBe(false);
    const accessibility = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(accessibility.violations.filter(violation => violation.impact === 'serious' || violation.impact === 'critical')
      .map(violation => ({ id: violation.id, nodes: violation.nodes.map(node => node.target) }))).toEqual([]);
    await page.getByLabel('Phản hồi yêu cầu').fill(message);
    let intercepted = false;
    let committed = false;
    await page.route('**/admin/support?*', async route => {
      const request = route.request();
      if (!intercepted && request.method() === 'POST' && request.headers()['next-action'] && request.postData()?.includes(message)) {
        intercepted = true;
        try {
          const response = await route.fetch();
          committed = response.ok();
        } catch {
          throw new Error('Development reply request did not complete');
        }
        await route.abort('failed');
        return;
      }
      await route.continue();
    });
    await page.getByRole('button', { name: 'Gửi phản hồi', exact: true }).click();
    await expect.poll(() => intercepted).toBe(true);
    await expect.poll(() => committed, { timeout: 30_000 }).toBe(true);
    await expect(page.locator('p').filter({ hasText: message })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('Đã gửi phản hồi cho người dùng.', { exact: true })).toBeVisible();

    const result = await page.request.get(`${gateway}/auth/support/tickets/${ticketId}`, { headers: adminHeaders });
    expect(result.status()).toBe(200);
    expect((await result.json()).data.replies.filter((reply: { message: string }) => reply.message === message)).toHaveLength(1);
  } finally {
    await page.unroute('**/admin/support?*');
    if (ticketId) {
      const close = await page.request.patch(`${gateway}/auth/admin/support/tickets/${ticketId}`, {
        headers: adminHeaders,
        data: { status: 'CLOSED' },
      });
      expect(close.status()).toBe(200);
    }
  }
});
