import { expect, test, request as playwrightRequest, type Page, type APIRequestContext } from '@playwright/test';
import { randomUUID } from 'node:crypto';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });
const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
const emails = { creator: process.env.E2E_INSTRUCTOR_EMAIL!, admin: process.env.E2E_ADMIN_EMAIL! };
async function login(page: Page, role: keyof typeof emails) {
  const path = role === 'admin' ? '/admin/courses' : '/instructor/courses';
  await page.goto(`/login?returnTo=${encodeURIComponent(path)}`);
  await page.getByLabel('Email', { exact: true }).fill(emails[role]);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(url => url.pathname === path);
}
async function token(request: APIRequestContext, email: string) {
  const isolated = await playwrightRequest.newContext();
  try {
    const response = await isolated.post(`${gateway}/auth/login`, { data: { email, password: process.env.E2E_PASSWORD } });
    expect(response.status()).toBe(200);
    return (await response.json()).data.accessToken as string;
  } finally { await isolated.dispose(); }
}
async function api(request: APIRequestContext, auth: string, path: string, method = 'GET', data?: unknown) {
  return request.fetch(`${gateway}${path}`, { method, headers: { Authorization: `Bearer ${auth}` }, ...(data === undefined ? {} : { data }) });
}
test.afterEach(async ({ page }) => {
  const auth = (await page.context().cookies()).find(item => item.name === 'accessToken')?.value;
  if (auth) await api(page.request, auth, '/auth/logout', 'POST');
});

test('Creator profile rejects unsafe links and persists task-owned public metadata', async ({ page }) => {
  test.setTimeout(90_000);
  await login(page, 'creator');
  const auth = (await page.context().cookies()).find(item => item.name === 'accessToken')!.value;
  const originalResponse = await api(page.request, auth, '/course/api/instructors/profile');
  expect(originalResponse.status()).toBe(200);
  const original = (await originalResponse.json()).data;
  const marker = `Development profile ${randomUUID()}`;
  let changed = false;
  try {
    await page.goto('/instructor/profile');
    const name = page.getByPlaceholder('VD: Nguyễn Văn A');
    await expect(name).toHaveValue(original.displayName);
    const website = page.getByPlaceholder('https://example.com', { exact: true });
    const unsafe = await api(page.request, auth, '/course/api/instructors/profile', 'PUT', { displayName: original.displayName, socialLinks: { website: 'javascript:alert(1)' } });
    expect(unsafe.status()).toBe(400);
    await website.fill('https://example.com/development-profile');
    await page.getByPlaceholder('VD: Creator frontend | chia sẻ React, Next.js').fill(marker);
    await page.getByPlaceholder('VD: nguyen-van-a').fill(`uat-profile-${randomUUID()}`);
    await page.getByRole('button', { name: 'Lưu hồ sơ', exact: true }).click();
    await expect.poll(async () => {
      const current = (await (await api(page.request, auth, '/course/api/instructors/profile')).json()).data;
      changed = current.headline === marker;
      return current.headline;
    }).toBe(marker);
    await page.reload();
    await expect(page.getByPlaceholder('VD: Creator frontend | chia sẻ React, Next.js')).toHaveValue(marker);
    const current = (await (await api(page.request, auth, '/course/api/instructors/profile')).json()).data;
    const publicResponse = await page.request.get(`${gateway}/course/api/instructors/${current.slug}`);
    expect(publicResponse.status()).toBe(200);
    expect(JSON.stringify((await publicResponse.json()).data)).toContain(marker);
    await page.goto(`/instructors/${current.slug}`);
    await expect(page.getByText(marker, { exact: true }).first()).toBeVisible();
  } finally {
    if (changed) {
      const restored = await api(page.request, auth, '/course/api/instructors/profile', 'PUT', {
      displayName: original.displayName, headline: original.headline || '', bio: original.bio || '',
      avatar: original.avatar || '', slug: original.slug || '', socialLinks: original.socialLinks || {},
    });
      expect(restored.status()).toBe(200);
    }
  }
});

test('Creator and Admin exchange support replies and reload the same conversation', async ({ page, browser }) => {
  test.setTimeout(120_000);
  await login(page, 'creator');
  const creatorToken = (await page.context().cookies()).find(item => item.name === 'accessToken')!.value;
  const adminToken = await token(page.request, emails.admin);
  const subject = `UAT support ${randomUUID()}`;
  let ticketId: string | undefined;
  const adminContext = await browser.newContext();
  const admin = await adminContext.newPage();
  try {
    await page.goto('/dashboard/support');
    await page.getByLabel('Tiêu đề', { exact: true }).fill(subject);
    await page.getByLabel('Mô tả chi tiết', { exact: true }).fill('Development two-way support scenario. No provider operation or human support claim.');
    await page.getByRole('button', { name: 'Gửi yêu cầu', exact: true }).click();
    await expect(page.getByRole('group', { name: 'Danh sách ticket của tôi' }).getByText(subject)).toBeVisible();
    const tickets = (await (await api(page.request, creatorToken, '/auth/support/tickets/my')).json()).data;
    ticketId = (Array.isArray(tickets) ? tickets : tickets.tickets).find((item: { subject: string }) => item.subject === subject).id;
    await login(admin, 'admin');
    await admin.goto(`/admin/support?ticketId=${ticketId}`);
    await expect(admin.getByRole('heading', { name: subject, exact: true })).toBeVisible();
    await admin.getByLabel('Phản hồi yêu cầu').fill('Development Admin response for the Creator conversation.');
    await admin.getByRole('button', { name: 'Gửi phản hồi', exact: true }).click();
    await expect(admin.getByText('Development Admin response for the Creator conversation.', { exact: true })).toBeVisible();
    await expect.poll(async () => (await (await api(page.request, creatorToken, `/auth/support/tickets/${ticketId}`)).json()).data.replies.length).toBe(1);
    await page.goto(`/dashboard/support?ticketId=${ticketId}`);
    await page.reload();
    await expect(page.getByText('Development Admin response for the Creator conversation.', { exact: true })).toBeVisible();
    await page.getByLabel('Phản hồi thêm').fill('Development Creator follow-up after reloading.');
    await page.getByRole('button', { name: 'Gửi phản hồi', exact: true }).click();
    await expect(page.getByText('Development Creator follow-up after reloading.', { exact: true })).toBeVisible();
    await expect.poll(async () => (await (await api(page.request, adminToken, `/auth/support/tickets/${ticketId}`)).json()).data.replies.length).toBe(2);
    await admin.reload();
    await expect(admin.getByRole('heading', { name: subject, exact: true })).toBeVisible();
    await expect(admin.getByText('Development Creator follow-up after reloading.', { exact: true })).toBeVisible();
    const read = await api(page.request, adminToken, `/auth/support/tickets/${ticketId}`);
    expect(read.status()).toBe(200);
    expect((await read.json()).data.replies).toHaveLength(2);
  } finally {
    if (!ticketId) {
      const list = (await (await api(page.request, creatorToken, '/auth/support/tickets/my')).json()).data;
      ticketId = (Array.isArray(list) ? list : list.tickets)?.find((item: { subject: string }) => item.subject === subject)?.id;
    }
    if (ticketId) expect((await api(page.request, adminToken, `/auth/admin/support/tickets/${ticketId}`, 'PATCH', { status: 'CLOSED' })).status()).toBe(200);
    const ownTickets = (await (await api(page.request, creatorToken, '/auth/support/tickets/my')).json()).data;
    for (const item of ownTickets || []) {
      if (/^UAT support [a-f0-9-]{36}$/.test(item.subject) && item.status !== 'CLOSED') {
        expect((await api(page.request, adminToken, `/auth/admin/support/tickets/${item.id}`, 'PATCH', { status: 'CLOSED' })).status()).toBe(200);
      }
    }
    await api(page.request, adminToken, '/auth/logout', 'POST');
    await adminContext.close();
  }
});

test('Admin Roadmap export and diff do not publish or modify the public catalog', async ({ page }) => {
  test.setTimeout(90_000);
  await login(page, 'admin');
  const before = await page.request.get(`${gateway}/course/api/public/roadmaps`);
  expect(before.status()).toBe(200);
  const baseline = (await before.json()).data;
  await page.goto('/admin/roadmaps');
  await expect(page.getByRole('heading', { name: 'Bản thảo biên tập Roadmap', exact: true })).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Tải bản sửa cục bộ' }).click();
  const result = await download;
  expect(result.suggestedFilename()).toBe('nexedu-roadmap-draft.json');
  expect(await result.failure()).toBeNull();
  await result.delete();
  await page.getByRole('button', { name: 'So sánh bản hiện tại' }).click();
  await expect(page.getByText(/Bản ghi khác biệt Diff \(0\)/)).toBeVisible();
  const after = await page.request.get(`${gateway}/course/api/public/roadmaps`);
  expect((await after.json()).data).toEqual(baseline);
});

test('Admin DLQ aliases and filters read real learning-service data without replay', async ({ page }) => {
  test.setTimeout(90_000);
  await login(page, 'admin');
  const auth = (await page.context().cookies()).find(item => item.name === 'accessToken')!.value;
  const list = await api(page.request, auth, '/learning/api/admin/dlq?page=1&limit=20');
  expect(list.status()).toBe(200);
  const data = (await list.json()).data;
  await page.goto('/admin/dlq');
  await expect(page.getByRole('heading', { name: 'Sự kiện lỗi hệ thống', exact: true })).toBeVisible();
  await page.goto('/admin/system');
  await expect(page.getByRole('heading', { name: 'Sự kiện lỗi hệ thống', exact: true })).toBeVisible();
  await page.getByLabel('Lọc theo trạng thái').selectOption('PENDING');
  await page.getByLabel('Lọc theo topic').selectOption('learning.enrollment.created');
  await expect(page.getByLabel('Lọc theo topic')).toHaveValue('learning.enrollment.created');
  await page.getByLabel('Lọc theo trạng thái').selectOption('');
  await page.getByLabel('Lọc theo topic').selectOption('');
  if (data.events.length > 0) {
    await page.getByRole('button', { name: 'Xem', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: 'Chi tiết sự kiện', exact: true })).toBeVisible();
    await expect(page.locator('pre')).toBeVisible();
    await page.getByRole('button', { name: 'Đóng', exact: true }).click();
    const after = await api(page.request, auth, `/learning/api/admin/dlq/${data.events[0].id}`);
    expect(after.status()).toBe(200);
    expect((await after.json()).data.status).toBe(data.events[0].status);
  }
  test.info().annotations.push({ type: 'fixture', description: `Real DLQ event count: ${data.pagination?.total ?? data.events?.length}` });
});

test('Creator dashboard shows explicit failure and recovers after a bounded transport fault', async ({ page }) => {
  test.setTimeout(90_000);
  await login(page, 'creator');
  await page.goto('/instructor');
  await expect(page.getByRole('heading', { name: 'Tổng quan Creator', exact: true })).toBeVisible();
  await expect(page.getByText('Đang tải danh sách khóa học...', { exact: true })).toHaveCount(0);
  await page.goto('/instructor/courses');
  let interrupted = 0;
  await page.route('**/instructor', async route => {
    if (route.request().method() === 'POST') { interrupted++; await route.abort('failed'); }
    else await route.continue();
  });
  await page.getByRole('complementary', { name: 'Điều hướng Creator Studio' }).getByRole('link', { name: /Bảng điều khiển/ }).click();
  await expect.poll(() => interrupted).toBeGreaterThan(0);
  await expect(page.getByText('Không tải được dữ liệu khóa học. Hãy thử tải lại trang.', { exact: true }).first()).toBeVisible();
  await page.unroute('**/instructor');
  await page.reload();
  await expect(page.getByText('Đang tải danh sách khóa học...', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Không tải được dữ liệu khóa học. Hãy thử tải lại trang.', { exact: true })).toHaveCount(0);
});

for (const role of ['admin', 'creator'] as const) {
  test(`${role} personal profile, private notifications and support survive reload`, async ({ page }) => {
    test.setTimeout(90_000);
    await login(page, role);
    const auth = (await page.context().cookies()).find(item => item.name === 'accessToken')!.value;
    const sidebarLink = role === 'admin'
      ? page.getByRole('complementary', { name: 'Điều hướng quản trị' }).locator('a[href="/admin/users"]')
      : page.getByRole('complementary', { name: 'Điều hướng Creator Studio' }).locator('a[href="/instructor/profile"]');
    await sidebarLink.focus();
    await sidebarLink.press('Enter');
    await page.waitForURL(url => url.pathname === (role === 'admin' ? '/admin/users' : '/instructor/profile'));
    await page.goto('/profile?tab=personal');
    await expect(page.getByLabel('Email đăng nhập', { exact: true })).toHaveValue(emails[role]);
    await expect(page.getByLabel('Chọn ảnh đại diện', { exact: true })).toHaveAttribute('accept', 'image/jpeg,image/png,image/webp,image/gif');
    await page.reload();
    await expect(page.getByLabel('Email đăng nhập', { exact: true })).toHaveValue(emails[role]);
    const notifications = await api(page.request, auth, '/notification/api/my?limit=10');
    expect(notifications.status()).toBe(200);
    const notificationButton = page.getByRole('banner').getByRole('button', { name: /^Thông báo(,|$)/ });
    await notificationButton.focus();
    await notificationButton.press('Enter');
    await expect(page.getByRole('button', { name: 'Đóng', exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(notificationButton).toBeFocused();
    const supportPath = role === 'admin' ? '/admin/support' : '/dashboard/support';
    const supportHeading = role === 'admin' ? 'Quản lý yêu cầu hỗ trợ' : 'Hỗ trợ hệ thống';
    await page.goto(supportPath);
    await expect(page.getByRole('heading', { name: supportHeading, exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('heading', { name: supportHeading, exact: true })).toBeVisible();
  });
}

test('Admin user search, role/status filters and empty recovery match real API data', async ({ page }) => {
  test.setTimeout(90_000);
  await login(page, 'admin');
  await page.goto('/admin/users');
  const search = page.getByPlaceholder('Tìm theo tên hoặc email...');
  const searchTerm = process.env.E2E_STUDENT_FREE_EMAIL!;
  await search.fill(searchTerm);
  await page.getByLabel('Lọc theo vai trò', { exact: true }).selectOption('');
  await page.getByLabel('Lọc theo trạng thái', { exact: true }).selectOption('ACTIVE');
  await expect(page.getByRole('row').filter({ hasText: searchTerm }).first()).toBeVisible();
  await search.fill(`no-user-${randomUUID()}`);
  await expect(page.getByRole('row').filter({ hasText: searchTerm })).toHaveCount(0);
  await expect(page.getByText(/Không tìm thấy|Chưa có người dùng/).first()).toBeVisible();
  await search.fill(searchTerm);
  const auth = (await page.context().cookies()).find(item => item.name === 'accessToken')!.value;
  const expected = await api(page.request, auth, `/auth/admin/users?search=${encodeURIComponent(searchTerm)}&status=ACTIVE&limit=10`);
  expect(expected.status()).toBe(200);
  expect((await expected.json()).data.users.length).toBeGreaterThan(0);
  await expect(page.getByRole('row').filter({ hasText: searchTerm }).first()).toBeVisible({ timeout: 15_000 });
  await page.getByLabel('Lọc theo vai trò', { exact: true }).selectOption('CREATOR');
  await expect(page.getByRole('heading', { name: 'Không tìm thấy người dùng', exact: true })).toBeVisible();
  await page.getByLabel('Lọc theo vai trò', { exact: true }).selectOption('');
  await expect(page.getByRole('row').filter({ hasText: searchTerm }).first()).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
  await expect(search).toBeVisible();
  await expect(page.getByLabel('Lọc theo vai trò', { exact: true })).toBeVisible();
});

test('Admin audit and notification history identify task-owned application decisions', async ({ page }) => {
  test.setTimeout(90_000);
  await login(page, 'admin');
  const auth = (await page.context().cookies()).find(item => item.name === 'accessToken')!.value;
  const auditResponse = await api(page.request, auth, '/auth/admin/audit-logs?action=CREATOR_APPLICATION_REJECTED&limit=20');
  expect(auditResponse.status()).toBe(200);
  const audit = (await auditResponse.json()).data.items.find((item: { targetLabel: string }) => item.targetLabel === 'Development rejected applicant');
  expect(audit).toBeTruthy();
  expect(audit.actorRole).toBe('ADMIN');
  expect(audit.resourceType).toBe('CREATOR_APPLICATION');
  const applicationResponse = await api(page.request, auth, `/auth/admin/creator/applications/${audit.resourceId}`);
  const application = (await applicationResponse.json()).data;
  expect(application.status).toBe('rejected');
  expect(application.reviewedBy).toBe(audit.actorId);
  await page.goto('/admin/audit-log');
  await page.getByPlaceholder('Lọc theo hành động...').fill('CREATOR_APPLICATION_REJECTED');
  await expect(page.getByText('CREATOR_APPLICATION_REJECTED', { exact: true }).first()).toBeVisible();
  await page.getByPlaceholder('Lọc theo hành động...').fill(`no-action-${randomUUID()}`);
  await expect(page.getByRole('heading', { name: 'Chưa có nhật ký hoạt động nào', exact: true })).toBeVisible();
  const history = await api(page.request, auth, '/notification/api/admin/history?limit=20&type=CREATOR_APPLICATION');
  expect(history.status()).toBe(200);
  const items = (await history.json()).data.items;
  expect(items.length).toBeGreaterThan(0);
  await page.goto('/admin/notifications');
  await expect(page.getByRole('heading', { name: 'Lịch sử thông báo', exact: true })).toBeVisible();
  await expect(page.getByText('Đang tải lịch sử thông báo...', { exact: true })).toHaveCount(0);
});

test('Admin learner filter includes current LEARNER identities as well as legacy Student accounts', async ({ page }) => {
  await login(page, 'admin');
  const auth = (await page.context().cookies()).find(item => item.name === 'accessToken')!.value;
  const client = await playwrightRequest.newContext();
  let learner: { id: string; email: string; role: string } | undefined;
  try {
    const response = await client.post(`${gateway}/auth/register`, { data: { accountType: 'LEARNER', name: 'Development learner filter', email: `uat-filter-${randomUUID()}@nexedu.test`, password: process.env.E2E_PASSWORD } });
    expect(response.status()).toBe(201);
    learner = (await response.json()).data.user;
    expect(learner!.role).toBe('LEARNER');
    await page.goto('/admin/users');
    await page.getByPlaceholder('Tìm theo tên hoặc email...').fill(learner!.email);
    await expect(page.getByRole('row').filter({ hasText: learner!.email })).toBeVisible();
    await page.getByLabel('Lọc theo vai trò', { exact: true }).selectOption('STUDENT');
    const filtered = await api(page.request, auth, `/auth/admin/users?search=${encodeURIComponent(learner!.email)}&role=STUDENT&limit=20`);
    expect(filtered.status()).toBe(200);
    expect((await filtered.json()).data.users.some((user: { id: string }) => user.id === learner!.id)).toBe(true);
    await expect(page.getByRole('row').filter({ hasText: learner!.email })).toBeVisible();
  } finally {
    if (learner) expect((await api(page.request, auth, `/auth/admin/users/${learner.id}/status`, 'PATCH', { status: 'BANNED', reason: 'Disable task-owned role filter fixture.', commandId: randomUUID(), idempotencyKey: randomUUID() })).status()).toBe(200);
    await client.dispose();
  }
});

test('Creator Q&A entry exposes the actual empty fixture and un-enrolled questions remain forbidden', async ({ page }) => {
  await login(page, 'creator');
  const auth = (await page.context().cookies()).find(item => item.name === 'accessToken')!.value;
  const mine = await api(page.request, auth, '/learning/api/qa/my');
  expect(mine.status()).toBe(200);
  await page.goto('/instructor/qa');
  await expect(page.getByRole('heading', { name: 'Hộp thư Hỏi & Đáp', exact: true })).toBeVisible();
  const denied = await api(page.request, auth, '/learning/api/courses/d5434437-0c91-4a02-b129-3bd41f1460f2/qa', 'POST', { title: 'Development missing enrollment probe', content: 'This request must not create a question without a pinned enrollment.' });
  expect(denied.status()).toBe(403);
  expect((await denied.json()).message).toContain('ghi danh');
  test.info().annotations.push({ type: 'coverage-gap', description: 'Entry and non-enrollment boundary only. C-30 answer/reload needs a supported Course and pinned learner enrollment; Payment remains deferred.' });
});

test('Creator work queue distinguishes an unavailable review API from a verified zero pending reviews', async ({ page }) => {
  await login(page, 'creator');
  let interrupted = 0;
  await page.route('**/instructor', async route => {
    if (route.request().method() === 'POST' && route.request().postData() === '[25]') {
      interrupted++;
      await route.abort('failed');
    } else await route.continue();
  });
  await page.getByRole('complementary', { name: 'Điều hướng Creator Studio' }).getByRole('link', { name: /Bảng điều khiển/ }).click();
  await expect.poll(() => interrupted).toBeGreaterThan(0);
  const queue = page.getByText('Hàng việc cần xử lý', { exact: true }).locator('xpath=../../../..');
  await expect(queue.getByText('Đang kiểm tra...', { exact: true })).toHaveCount(0);
  await expect(queue).toContainText(/Không.*(?:xác minh|tải|kiểm tra)|Thử lại/);
});
