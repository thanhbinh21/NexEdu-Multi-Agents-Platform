import { expect, test, request as playwrightRequest } from '@playwright/test';
import { randomUUID } from 'node:crypto';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('Admin rejects a task-owned Creator application and a stale approval cannot overwrite it', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  const client = await playwrightRequest.newContext();
  const email = `uat-reject-${randomUUID()}@nexedu.test`;
  let userId: string | undefined;
  let applicantToken: string | undefined;
  let adminToken: string | undefined;
  const reason = 'Development rejection scenario: provide additional evidence before approval.';
  async function api(auth: string | undefined, path: string, method = 'GET', data?: unknown) {
    return client.fetch(`${gateway}${path}`, { method, headers: auth ? { Authorization: `Bearer ${auth}` } : {}, ...(data === undefined ? {} : { data }) });
  }
  try {
    const register = await api(undefined, '/auth/register', 'POST', { accountType: 'CREATOR', email, name: 'Development rejected applicant', password: process.env.E2E_PASSWORD });
    expect(register.status()).toBe(201);
    const applicantLogin = await api(undefined, '/auth/login', 'POST', { email, password: process.env.E2E_PASSWORD });
    expect(applicantLogin.status()).toBe(200);
    const applicant = (await applicantLogin.json()).data;
    applicantToken = applicant.accessToken;
    userId = applicant.user.id;
    const created = await api(applicantToken, '/auth/creator/application', 'POST', { fullName: 'Development rejected applicant', phone: '0900000000', expertise: 'Technical testing', experienceYears: 1, bio: 'Development-only application to test rejection and stale decisions.' });
    expect(created.status()).toBe(201);
    const createdData = (await created.json()).data;
    const applicationId = createdData.request?.id || createdData.id;
    expect(applicationId).toBeTruthy();
    await page.goto('/login?returnTo=%2Fadmin%2Fcourses');
    await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_ADMIN_EMAIL!);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/admin/courses');
    adminToken = (await page.context().cookies()).find(cookie => cookie.name === 'accessToken')!.value;
    await page.goto(`/admin/instructor-requests/${applicationId}`);
    await expect(page.getByText(email, { exact: true }).first()).toBeVisible();
    await page.getByLabel('Lý do từ chối', { exact: true }).fill(reason);
    const staleWindow = await page.context().newPage();
    await staleWindow.goto(`/admin/instructor-requests/${applicationId}`);
    await expect(staleWindow.getByRole('button', { name: 'Duyệt', exact: true })).toBeVisible();
    const trigger = page.getByRole('button', { name: 'Từ chối', exact: true });
    await trigger.focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Tab');
    expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Shift+Tab');
    expect(await dialog.evaluate(element => element.contains(document.activeElement))).toBe(true);
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    await expect(trigger).toBeFocused();
    await expect(page.getByLabel('Lý do từ chối', { exact: true })).toHaveValue(reason);
    const pending = await api(adminToken, `/auth/admin/creator/applications/${applicationId}`);
    expect((await pending.json()).data.status).toBe('pending');
    await trigger.click();
    await dialog.getByRole('button', { name: 'Từ chối', exact: true }).click();
    await expect.poll(async () => (await (await api(adminToken, `/auth/admin/creator/applications/${applicationId}`)).json()).data.status).toBe('rejected');
    const stale = await api(adminToken, `/auth/admin/creator/applications/${applicationId}/approve`, 'PUT', {});
    expect(stale.status()).toBe(400);
    expect((await stale.json()).message).toBe('Đơn này đã được xử lý');
    await staleWindow.getByRole('button', { name: 'Duyệt', exact: true }).click();
    await staleWindow.getByRole('dialog').getByRole('button', { name: 'Duyệt hồ sơ', exact: true }).click();
    await expect(staleWindow.getByText('Đơn này đã được xử lý', { exact: true }).first()).toBeVisible();
    await staleWindow.close();
    const ownerRead = await api(applicantToken, '/auth/creator/application/me');
    expect((await ownerRead.json()).data.request.rejectionReason).toBe(reason);
    const denied = await api(applicantToken, '/course/api/courses', 'POST', { title: 'Must stay unauthorized', price: 0 });
    expect(denied.status()).toBe(403);
    const context = await browser.newContext();
    try {
      const applicantPage = await context.newPage();
      await applicantPage.goto('http://localhost:3000/login');
      await applicantPage.getByLabel('Email', { exact: true }).fill(email);
      await applicantPage.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
      await applicantPage.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
      await applicantPage.waitForURL(url => url.pathname !== '/login');
      await applicantPage.goto('http://localhost:3000/creator/apply');
      await expect(applicantPage.getByRole('region', { name: 'Trạng thái hồ sơ gần nhất' })).toContainText(reason);
    } finally { await context.close(); }
    const setStatus = async (status: string) => api(adminToken, `/auth/admin/users/${userId}/status`, 'PATCH', { status, reason: 'Technical verification of account suspension and access recovery.', commandId: randomUUID(), idempotencyKey: randomUUID() });
    expect((await setStatus('BANNED')).status()).toBe(200);
    expect((await api(applicantToken, '/auth/support/tickets/my')).status()).toBe(403);
    expect((await api(undefined, '/auth/login', 'POST', { email, password: process.env.E2E_PASSWORD })).status()).toBe(403);
    expect((await setStatus('ACTIVE')).status()).toBe(200);
    expect((await api(undefined, '/auth/login', 'POST', { email, password: process.env.E2E_PASSWORD })).status()).toBe(200);
    test.info().annotations.push({ type: 'fixture', description: `Rejected development application ${applicationId}; task-owned user ${userId}.` });
  } finally {
    if (userId && adminToken) {
      expect((await api(adminToken, `/auth/admin/users/${userId}/status`, 'PATCH', { status: 'BANNED', reason: 'Disable task-owned rejected applicant after technical testing.', commandId: randomUUID(), idempotencyKey: randomUUID() })).status()).toBe(200);
    }
    if (applicantToken) await api(applicantToken, '/auth/logout', 'POST');
    if (adminToken) await api(adminToken, '/auth/logout', 'POST');
    await client.dispose();
  }
});
