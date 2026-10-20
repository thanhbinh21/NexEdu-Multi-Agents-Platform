import { expect, test, request as playwrightRequest } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

async function ownerDb(service: string) {
  const { resolveDevelopmentTarget, verifyDevelopmentTarget } = await new Function('url', 'return import(url)')(
    pathToFileURL(resolve('scripts/lib/development-targets.mjs')).href,
  );
  const target = resolveDevelopmentTarget(service, { includeGenericOverrides: false });
  await verifyDevelopmentTarget(target);
  const db = new pg.Client({ connectionString: target.connectionString });
  await db.connect();
  return db;
}

test('Creator reaches application from the Home Studio link without a redirect loop', async ({ browser }) => {
  test.setTimeout(60_000);
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  const web = process.env.E2E_BASE_URL || 'http://localhost:3000';
  const client = await playwrightRequest.newContext();
  const email = `uat-home-studio-${randomUUID()}@nexedu.test`;
  const name = `Development home entry ${randomUUID()}`;
  const browserContext = await browser.newContext();
  const page = await browserContext.newPage();
  let userId: string | undefined;
  let setupToken: string | undefined;
  let browserToken: string | undefined;
  async function api(auth: string | undefined, path: string, method = 'GET', data?: unknown) {
    return client.fetch(`${gateway}${path}`, { method, headers: auth ? { Authorization: `Bearer ${auth}` } : {}, ...(data === undefined ? {} : { data }) });
  }

  try {
    const setupLogin = await api(undefined, '/auth/register', 'POST', {
      accountType: 'CREATOR', email, name, password: process.env.E2E_PASSWORD,
    });
    expect(setupLogin.status()).toBe(201);
    const login = await api(undefined, '/auth/login', 'POST', { email, password: process.env.E2E_PASSWORD });
    expect(login.status()).toBe(200);
    const identity = (await login.json()).data;
    userId = identity.user.id;
    setupToken = identity.accessToken;
    expect(identity.user.role).toBe('CREATOR');

    await page.goto(`${web}/login`);
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/creator/apply');
    browserToken = (await browserContext.cookies()).find(cookie => cookie.name === 'accessToken')?.value;
    await expect(page.getByRole('button', { name: 'Gửi hồ sơ Creator', exact: true })).toBeVisible();

    await page.goto(`${web}/`);
    await page.getByRole('link', { name: 'Creator Studio', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/creator/apply', { timeout: 30_000 });
    await expect(page.getByRole('button', { name: 'Gửi hồ sơ Creator', exact: true })).toBeVisible();
    const settledUrl = page.url();
    await page.waitForTimeout(750);
    expect(page.url()).toBe(settledUrl);
    await expect(page.getByText('Đang xác nhận credential Creator...')).toHaveCount(0);
  } finally {
    if (setupToken) await api(setupToken, '/auth/logout', 'POST');
    if (browserToken) await api(browserToken, '/auth/logout', 'POST');
    if (userId) {
      const authDb = await ownerDb('auth');
      try {
        await authDb.query('BEGIN');
        const applications = await authDb.query('SELECT id FROM instructor_requests WHERE user_id = $1', [userId]);
        const applicationIds = applications.rows.map((row: { id: string }) => row.id);
        await authDb.query('DELETE FROM notification_outbox WHERE recipient_user_id = $1 OR source_resource_id = ANY($2::text[])', [userId, applicationIds]);
        await authDb.query('DELETE FROM audit_logs WHERE resource_id = ANY($1::text[]) OR actor_id = $2', [[userId, ...applicationIds], userId]);
        await authDb.query('DELETE FROM instructor_requests WHERE user_id = $1', [userId]);
        await authDb.query('DELETE FROM creator_credential_decisions WHERE credential_id IN (SELECT id FROM creator_credentials WHERE user_id = $1)', [userId]);
        await authDb.query('DELETE FROM creator_credentials WHERE user_id = $1', [userId]);
        await authDb.query('DELETE FROM users WHERE id = $1 AND email = $2 AND role = $3', [userId, email, 'CREATOR']);
        await authDb.query('COMMIT');
      } catch (error) {
        await authDb.query('ROLLBACK').catch(() => undefined);
        throw error;
      } finally {
        await authDb.end();
      }
      const notificationDb = await ownerDb('notification');
      try {
        await notificationDb.query('DELETE FROM notifications WHERE user_id = $1', [userId]);
      } finally {
        await notificationDb.end();
      }
    }
    await browserContext.close();
    await client.dispose();
  }
});

test('Creator registers separately, resubmits after rejection, and Admin approval grants capability without changing role', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  const web = process.env.E2E_BASE_URL || 'http://localhost:3000';
  const client = await playwrightRequest.newContext();
  const email = `uat-reject-${randomUUID()}@nexedu.test`;
  let userId: string | undefined;
  let courseId: string | undefined;
  let applicantToken: string | undefined;
  let creatorBrowserToken: string | undefined;
  let approvedToken: string | undefined;
  let adminToken: string | undefined;
  const courseTitle = `Creator credential check ${randomUUID()}`;
  const creatorContext = await browser.newContext();
  const creatorPage = await creatorContext.newPage();
  const creatorLoginContext = await browser.newContext();
  const creatorLoginPage = await creatorLoginContext.newPage();
  const reason = 'Development rejection scenario: provide additional evidence before approval.';
  async function api(auth: string | undefined, path: string, method = 'GET', data?: unknown) {
    return client.fetch(`${gateway}${path}`, { method, headers: auth ? { Authorization: `Bearer ${auth}` } : {}, ...(data === undefined ? {} : { data }) });
  }
  try {
    await creatorPage.goto(`${web}/register/creator`);
    await expect(creatorPage.getByRole('heading', { name: 'Chia sẻ chuyên môn cùng cộng đồng' })).toBeVisible();
    await expect(creatorPage.getByText('Tạo tài khoản Creator mới, gửi hồ sơ chuyên môn và chờ Admin xét duyệt trước khi đóng góp nội dung.')).toBeVisible();
    await creatorPage.getByLabel('Họ và Tên', { exact: true }).fill('Development rejected applicant');
    await creatorPage.getByLabel('Email', { exact: true }).fill(email);
    await creatorPage.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await creatorPage.getByLabel('Xác nhận MK', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await creatorPage.getByRole('button', { name: 'Tạo tài khoản Creator', exact: true }).click();
    await creatorPage.waitForURL(url => url.pathname === '/creator/apply');
    const applicantLogin = await api(undefined, '/auth/login', 'POST', { email, password: process.env.E2E_PASSWORD });
    expect(applicantLogin.status()).toBe(200);
    const applicant = (await applicantLogin.json()).data;
    expect(applicant.user.role).toBe('CREATOR');
    applicantToken = applicant.accessToken;
    userId = applicant.user.id;
    await creatorLoginPage.goto(`${web}/login`);
    await creatorLoginPage.getByLabel('Email', { exact: true }).fill(email);
    await creatorLoginPage.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await creatorLoginPage.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await creatorLoginPage.waitForURL(url => url.pathname === '/creator/apply');
    creatorBrowserToken = (await creatorLoginContext.cookies()).find(cookie => cookie.name === 'accessToken')?.value;
    await expect(creatorLoginPage.getByRole('button', { name: 'Gửi hồ sơ Creator', exact: true })).toBeVisible();
    await creatorLoginPage.goto(`${web}/`);
    await creatorLoginPage.getByRole('link', { name: 'Creator Studio', exact: true }).click();
    await creatorLoginPage.waitForURL(url => url.pathname === '/creator/apply');
    await expect(creatorLoginPage.getByRole('button', { name: 'Gửi hồ sơ Creator', exact: true })).toBeVisible();
    const unsubmitted = await api(applicantToken, '/auth/creator/application/me');
    expect(unsubmitted.status()).toBe(200);
    expect((await unsubmitted.json()).data).toMatchObject({ request: null, eligibility: { applicationStatus: 'not_submitted', role: 'CREATOR', credentialStatus: 'REVOKED' } });
    await creatorPage.goto('/creator/status');
    await expect(creatorPage.getByText('Chưa hoàn tất hồ sơ Creator', { exact: true })).toBeVisible();
    await creatorPage.getByRole('link', { name: 'Hoàn tất hồ sơ', exact: true }).click();
    await creatorPage.waitForURL(url => url.pathname === '/creator/apply');
    await creatorPage.locator('#creator-fullName').fill('Development rejected applicant');
    await creatorPage.locator('#creator-phone').fill('0900000000');
    await creatorPage.locator('#creator-expertise').fill('Technical testing');
    await creatorPage.locator('#creator-experienceYears').fill('1');
    await creatorPage.locator('#creator-bio').fill('Development-only application to test rejection and stale decisions.');
    await creatorPage.locator('#creator-professionalEvidenceKind').selectOption({ label: 'Bài viết chuyên môn' });
    await creatorPage.locator('#creator-professionalEvidenceUrl').fill('https://example.test/development-proof');
    await creatorPage.locator('#creator-professionalEvidenceDescription').fill('Bounded technical acceptance fixture.');
    await creatorPage.locator('#creator-teachingOrganizationUrl').fill('https://example.test/teaching-center');
    await creatorPage.locator('#creator-facebookUrl').fill('https://www.facebook.com/example-creator');
    await creatorPage.getByRole('button', { name: 'Gửi hồ sơ Creator', exact: true }).click();
    await creatorPage.waitForURL(url => url.pathname === '/creator/status');
    await expect(creatorPage.getByText('Hồ sơ đang chờ duyệt', { exact: true })).toBeVisible();
    await creatorPage.setViewportSize({ width: 390, height: 844 });
    expect(await creatorPage.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const mobileAccessibility = await new AxeBuilder({ page: creatorPage }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(mobileAccessibility.violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')).toEqual([]);
    // A 720 CSS-pixel viewport is the reflow width for a 1440px desktop at 200% zoom.
    await creatorPage.setViewportSize({ width: 720, height: 450 });
    expect(await creatorPage.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(720);
    await creatorPage.setViewportSize({ width: 1440, height: 900 });
    expect(await creatorPage.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
    await creatorPage.goto('/studio');
    await expect(creatorPage).toHaveURL(/\/creator\/status$/);
    await expect(creatorPage.getByText('Hồ sơ đang chờ duyệt', { exact: true })).toBeVisible();
    await creatorPage.goto('/instructor/courses');
    await expect(creatorPage).toHaveURL(/\/creator\/status$/);
    await expect(creatorPage.getByText('Hồ sơ đang chờ duyệt', { exact: true })).toBeVisible();
    const ownerApplication = await api(applicantToken, '/auth/creator/application/me');
    const applicationId = (await ownerApplication.json()).data.request.id;
    expect(applicationId).toBeTruthy();
    await page.goto('/login?returnTo=%2Fadmin%2Fcourses');
    await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_ADMIN_EMAIL!);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/admin/courses');
    adminToken = (await page.context().cookies()).find(cookie => cookie.name === 'accessToken')!.value;
    await page.goto(`/admin/instructor-requests/${applicationId}`);
    await expect(page.getByText(email, { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Nơi từng giảng dạy', { exact: true })).toBeVisible();
    await expect(page.getByText('Hồ sơ chuyên môn', { exact: true })).toBeVisible();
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
    expect((await pending.json()).data.applicantRole).toBe('CREATOR');
    expect((await pending.json()).data.professionalEvidence.map((item: { kind: string }) => item.kind)).toEqual(['ARTICLE', 'TEACHING_ORGANIZATION', 'PROFESSIONAL_PROFILE']);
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
    await creatorPage.reload();
    await expect(creatorPage.getByText('Hồ sơ cần được cập nhật', { exact: true })).toBeVisible();
    await expect(creatorPage.getByText(reason, { exact: true })).toBeVisible();
    const resubmitLink = creatorPage.getByRole('link', { name: 'Sửa và gửi lại hồ sơ' });
    await resubmitLink.focus();
    await creatorPage.keyboard.press('Enter');
    await creatorPage.waitForURL(url => url.pathname === '/creator/apply');
    await expect(creatorPage.getByRole('button', { name: 'Gửi hồ sơ Creator', exact: true })).toBeEnabled();
    await creatorPage.locator('#creator-professionalEvidenceUrl').fill('https://example.test/development-proof-updated');
    await creatorPage.locator('#creator-professionalEvidenceDescription').fill('Updated development evidence after Admin feedback.');
    await creatorPage.getByRole('button', { name: 'Gửi hồ sơ Creator', exact: true }).click();
    await creatorPage.waitForURL(url => url.pathname === '/creator/status');
    await expect(creatorPage.getByText('Hồ sơ đang chờ duyệt', { exact: true })).toBeVisible();
    const resubmitted = (await (await api(applicantToken, '/auth/creator/application/me')).json()).data.request;
    const resubmittedId = resubmitted.id;
    expect(resubmittedId).toBeTruthy();
    expect(resubmittedId).not.toBe(applicationId);
    const categories = await api(applicantToken, '/course/api/categories');
    expect(categories.status()).toBe(200);
    const categoryId = (await categories.json()).data[0].id;
    const courseInput = { title: courseTitle, description: 'Task-owned development draft for Creator eligibility verification.', price: 0, categoryId };
    const denied = await api(applicantToken, '/course/api/courses', 'POST', courseInput);
    expect(denied.status()).toBe(403);

    await page.goto(`/admin/instructor-requests/${resubmittedId}`);
    await expect(page.getByText(email, { exact: true }).first()).toBeVisible();
    await page.getByRole('button', { name: 'Duyệt', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Duyệt hồ sơ', exact: true }).click();
    await expect.poll(async () => (await (await api(adminToken, `/auth/admin/creator/applications/${resubmittedId}`)).json()).data.status).toBe('approved');
    const approvedLogin = await api(undefined, '/auth/login', 'POST', { email, password: process.env.E2E_PASSWORD });
    const approved = (await approvedLogin.json()).data;
    approvedToken = approved.accessToken;
    expect(approved.user.id).toBe(userId);
    expect(approved.user.role).toBe('CREATOR');
    await creatorPage.reload();
    await expect(creatorPage.getByText('Quyền Creator đang hoạt động', { exact: true })).toBeVisible();
    await creatorPage.getByRole('link', { name: 'Cập nhật minh chứng', exact: true }).click();
    await creatorPage.waitForURL(url => url.pathname === '/creator/apply');
    await creatorPage.getByRole('button', { name: 'Cập nhật minh chứng chuyên môn', exact: true }).click();
    await creatorPage.locator('#creator-professionalEvidenceUrl').fill('https://example.test/approved-creator-evidence-update');
    await creatorPage.locator('#creator-professionalEvidenceDescription').fill('Technical evidence update while current credential remains active.');
    await creatorPage.getByRole('button', { name: 'Gửi cập nhật hồ sơ', exact: true }).click();
    await creatorPage.waitForURL(url => url.pathname === '/creator/status');
    await expect(creatorPage.getByText('Quyền Creator đang hoạt động', { exact: true })).toBeVisible();
    await expect(creatorPage.getByText('Yêu cầu cập nhật minh chứng đang được xem xét. Credential ACTIVE hiện có vẫn giữ nguyên.', { exact: true })).toBeVisible();
    const evidenceUpdate = (await (await api(applicantToken, '/auth/creator/application/me')).json()).data;
    expect(evidenceUpdate.request).toMatchObject({ requestType: 'EVIDENCE_UPDATE', status: 'pending' });
    expect(evidenceUpdate.eligibility).toMatchObject({ eligible: true, role: 'CREATOR', credentialStatus: 'ACTIVE' });
    await creatorPage.goto('/studio');
    await creatorPage.waitForURL(url => url.pathname === '/instructor');
    await expect(creatorPage.getByRole('heading', { name: 'Tổng quan Creator', exact: true })).toBeVisible();
    const createdCourse = await api(approvedToken, '/course/api/courses', 'POST', courseInput);
    expect(createdCourse.status()).toBe(201);
    courseId = (await createdCourse.json()).data.id;

    const setStatus = async (status: string) => api(adminToken, `/auth/admin/users/${userId}/status`, 'PATCH', { status, reason: 'Technical verification of account suspension and access recovery.', commandId: randomUUID(), idempotencyKey: randomUUID() });
    expect((await setStatus('BANNED')).status()).toBe(200);
    expect((await api(applicantToken, '/auth/support/tickets/my')).status()).toBe(403);
    expect((await api(undefined, '/auth/login', 'POST', { email, password: process.env.E2E_PASSWORD })).status()).toBe(403);
    expect((await setStatus('ACTIVE')).status()).toBe(200);
    const recoveredLogin = await api(undefined, '/auth/login', 'POST', { email, password: process.env.E2E_PASSWORD });
    expect(recoveredLogin.status()).toBe(200);
    const recoveredToken = (await recoveredLogin.json()).data.accessToken;
    await api(recoveredToken, '/auth/logout', 'POST');
    test.info().annotations.push({ type: 'fixture', description: `Rejected development application ${applicationId}; task-owned user ${userId}.` });
  } finally {
    if (applicantToken) await api(applicantToken, '/auth/logout', 'POST');
    if (creatorBrowserToken) await api(creatorBrowserToken, '/auth/logout', 'POST');
    if (approvedToken) await api(approvedToken, '/auth/logout', 'POST');
    if (adminToken) await api(adminToken, '/auth/logout', 'POST');
    if (courseId && userId) {
      const courseDb = await ownerDb('course');
      try {
        const deleted = await courseDb.query(
          'DELETE FROM courses WHERE id = $1 AND instructor_id = $2 AND title = $3 AND status = $4 RETURNING id',
          [courseId, userId, courseTitle, 'DRAFT'],
        );
        expect(deleted.rowCount).toBe(1);
      } finally {
        await courseDb.end();
      }
    }
    if (email) {
      const authDb = await ownerDb('auth');
      let cleanupUserId: string | undefined;
      try {
        await authDb.query('BEGIN');
        const owner = await authDb.query(
          'SELECT id FROM users WHERE email = $1 AND role = $2 AND name = $3',
          [email, 'CREATOR', 'Development rejected applicant'],
        );
        cleanupUserId = owner.rows[0]?.id as string | undefined;
        if (cleanupUserId) {
          const applications = await authDb.query(
            'SELECT id FROM instructor_requests WHERE user_id = $1',
            [cleanupUserId],
          );
          const applicationIds = applications.rows.map((row: { id: string }) => row.id);
          await authDb.query(
            'DELETE FROM notification_outbox WHERE recipient_user_id = $1 OR source_resource_id = ANY($2::text[])',
            [cleanupUserId, applicationIds],
          );
          await authDb.query(
            'DELETE FROM audit_logs WHERE resource_id = ANY($1::text[]) OR actor_id = $2',
            [[cleanupUserId, ...applicationIds], cleanupUserId],
          );
          await authDb.query('DELETE FROM instructor_requests WHERE user_id = $1', [cleanupUserId]);
          await authDb.query(
            'DELETE FROM creator_credential_decisions WHERE credential_id IN (SELECT id FROM creator_credentials WHERE user_id = $1)',
            [cleanupUserId],
          );
          await authDb.query('DELETE FROM creator_credentials WHERE user_id = $1', [cleanupUserId]);
          await authDb.query('DELETE FROM users WHERE id = $1 AND email = $2', [cleanupUserId, email]);
        }
        await authDb.query('COMMIT');
        if (cleanupUserId && (await authDb.query('SELECT id FROM users WHERE id = $1', [cleanupUserId])).rowCount !== 0) {
          throw new Error('Task-owned Creator account remained after cleanup.');
        }
      } catch (error) {
        await authDb.query('ROLLBACK').catch(() => undefined);
        throw error;
      } finally {
        await authDb.end();
      }
      const notificationDb = await ownerDb('notification');
      try {
        if (cleanupUserId) await notificationDb.query('DELETE FROM notifications WHERE user_id = $1', [cleanupUserId]);
      } finally {
        await notificationDb.end();
      }
    }
    await creatorContext.close();
    await creatorLoginContext.close();
    await client.dispose();
  }
});
