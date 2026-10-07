import { test, expect } from '@playwright/test';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('Admin reconciles a committed reply whose response is lost without duplicating it', async ({ page }) => {
  test.setTimeout(120_000);
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  const login = await page.request.post(`${gateway}/auth/login`, { data: { email: process.env.E2E_STUDENT_FREE_EMAIL, password: process.env.E2E_PASSWORD } });
  expect(login.status()).toBe(200);
  const learnerToken = (await login.json()).data.accessToken;
  const created = await page.request.post(`${gateway}/auth/support/tickets`, {
    headers: { Authorization: `Bearer ${learnerToken}` },
    data: { subject: `Pre-M6 development reply recovery ${Date.now()}`, description: 'Technical regression scenario; no human support validation.', category: 'OTHER' },
  });
  expect(created.status()).toBe(201);
  const ticket = (await created.json()).data;
  await page.goto(`/login?returnTo=${encodeURIComponent(`/admin/support?ticketId=${ticket.id}`)}`);
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_ADMIN_EMAIL!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  // Support is an Admin landing route, not an arbitrary allowed auth return.
  await page.waitForURL(url => url.pathname.startsWith('/admin'));
  await page.goto(`/admin/support?ticketId=${ticket.id}`);
  const token = (await page.context().cookies()).find(cookie => cookie.name === 'accessToken')!.value;
  const headers = { Authorization: `Bearer ${token}` };
  const message = `Development reply loss regression ${Date.now()}`;
  await expect(page.getByLabel('Phản hồi yêu cầu')).toBeVisible();
  await page.getByLabel('Phản hồi yêu cầu').fill(message);
  let intercepted = false;
  let committed = false;
  await page.route('**/admin/support?*', async route => {
    const request = route.request();
    if (!intercepted && request.method() === 'POST' && request.headers()['next-action'] && request.postData()?.includes(message)) {
      intercepted = true;
      try { await route.fetch(); } catch { throw new Error('Development reply request did not complete'); }
      committed = true;
      await route.abort('failed');
      return;
    }
    await route.continue();
  });
  await page.getByRole('button', { name: 'Gửi phản hồi', exact: true }).click();
  await expect.poll(() => intercepted).toBe(true);
  await expect.poll(() => committed, { timeout: 30_000 }).toBe(true);
  await expect(page.locator('p').filter({ hasText: message })).toBeVisible({ timeout: 30_000 });
  const result = await page.request.get(`${gateway}/auth/support/tickets/${ticket.id}`, { headers });
  expect(result.status()).toBe(200);
  expect((await result.json()).data.replies.filter((reply: {message: string}) => reply.message === message)).toHaveLength(1);
  await page.unroute('**/admin/support?*');
  const close = await page.request.patch(`${gateway}/auth/admin/support/tickets/${ticket.id}`, { headers, data: { status: 'CLOSED' } });
  expect(close.status()).toBe(200);
});
