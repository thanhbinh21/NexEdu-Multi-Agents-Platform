import { test, expect } from '@playwright/test';

test('Admin revalidates an exact contribution case before a reasoned disposition', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/login');
  await page.getByLabel('Email').fill(process.env.E2E_ADMIN_EMAIL!);
  await page.getByLabel('Mật khẩu').fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL((url) => url.pathname.startsWith('/admin'));
  const token = (await page.context().cookies()).find((cookie) => cookie.name === 'accessToken')?.value;
  expect(token).toBeTruthy();
  const gateway = process.env.E2E_GATEWAY_URL || 'http://localhost:8000';
  const headers = { Authorization: `Bearer ${token}` };
  const list = await page.request.get(`${gateway}/auth/admin/support/tickets?limit=100`, { headers });
  expect(list.status()).toBe(200);
  const cases = (await list.json()).data.items;
  const ticket = cases.find((item: { subject: string; contextEvidenceHash?: string }) => item.subject === 'M4 development contribution context verification' && item.contextEvidenceHash);
  expect(ticket, 'Retained M4 normal-flow development rehearsal case is required').toBeTruthy();
  if (ticket.status === 'CLOSED') {
    const reopen = await page.request.patch(`${gateway}/auth/admin/support/tickets/${ticket.id}`, {
      headers, data: { status: 'OPEN', expectedCaseVersion: ticket.caseVersion, reason: 'Development runtime rehearsal: verify Admin recovery and notification delivery.' },
    });
    expect(reopen.status()).toBe(200);
  }
  await page.goto(`/admin/support?ticketId=${ticket.id}`);
  const reason = page.getByLabel('Lý do quyết định hoặc xác minh lại');
  await expect(reason).toBeVisible();
  await expect(page.getByRole('button', { name: 'Đã đóng', exact: true })).toBeDisabled();
  await reason.fill('Development runtime rehearsal: exact context checked; no human adjudication or publication claim.');
  await page.getByRole('button', { name: 'Xác minh lại exact context' }).click();
  await expect(page.getByText('Đã xác minh lại context. Đọc lại revision trước khi quyết định.')).toBeVisible();
  await expect(reason).toHaveValue(/Development runtime rehearsal/);
  await page.getByRole('button', { name: 'Đã đóng', exact: true }).click();
  await expect(page.getByText('Đã cập nhật trạng thái ticket.')).toBeVisible();
  const after = await page.request.get(`${gateway}/auth/admin/support/tickets?limit=100`, { headers });
  const final = (await after.json()).data.items.find((item: { id: string }) => item.id === ticket.id);
  expect(final.status).toBe('CLOSED');
  expect(final.caseEvents.some((event: { eventType: string }) => event.eventType === 'CONTRIBUTION_CONTEXT_REVERIFIED')).toBe(true);
  expect(final.contextEvidenceHash).toMatch(/^[a-f0-9]{64}$/);
  const disposition = final.caseEvents.filter((event: { eventType: string }) => event.eventType === 'STATUS_CHANGED').at(-1);
  expect(disposition.metadata.contributionEvidenceHash).toBe(final.contextEvidenceHash);
  expect(disposition.metadata.contributionEvidence.metadata.author.id).toBe(disposition.metadata.contributionEvidence.author.id);
  const reopen = await page.request.patch(`${gateway}/auth/admin/support/tickets/${ticket.id}`, { headers,
    data: { status: 'OPEN', expectedCaseVersion: final.caseVersion, reason: 'Development rehearsal: reply versus exact-version disposition race.' } });
  expect(reopen.status()).toBe(200);
  const raceVersion = (await reopen.json()).data.caseVersion;
  const login = await page.request.post(`${gateway}/auth/login`, { data: { email: process.env.E2E_STUDENT_FREE_EMAIL, password: process.env.E2E_PASSWORD } });
  expect(login.status()).toBe(200);
  const reporterToken = (await login.json()).data.accessToken;
  const outcomes = await Promise.all([
    page.request.post(`${gateway}/auth/support/tickets/${ticket.id}/replies`, { headers: { Authorization: `Bearer ${reporterToken}` }, data: { message: 'Development rehearsal reply; this is not a content adjudication.' } }),
    page.request.patch(`${gateway}/auth/admin/support/tickets/${ticket.id}`, { headers, data: { status: 'CLOSED', expectedCaseVersion: raceVersion, reason: 'Development rehearsal close; verify serialization against concurrent reporter reply.' } }),
  ]);
  const statuses = outcomes.map((response) => response.status()).sort();
  expect([[200, 409], [201, 409]]).toContainEqual(statuses);
  const latestList = await page.request.get(`${gateway}/auth/admin/support/tickets?limit=100`, { headers });
  const latest = (await latestList.json()).data.items.find((item: { id: string }) => item.id === ticket.id);
  expect(latest.caseVersion).toBe(raceVersion + 1);
  if (latest.status !== 'CLOSED') {
    const close = await page.request.patch(`${gateway}/auth/admin/support/tickets/${ticket.id}`, { headers, data: { status: 'CLOSED', expectedCaseVersion: latest.caseVersion, reason: 'Development rehearsal cleanup: close after inspecting the winning reply.' } });
    expect(close.status()).toBe(200);
  }
});
