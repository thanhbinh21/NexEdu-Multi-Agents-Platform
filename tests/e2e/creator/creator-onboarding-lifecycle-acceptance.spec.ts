import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext } from '@playwright/test';
import { createDevelopmentSession } from '../../../scripts/lib/development-identities.cjs';
import { creatorAdminIdentity } from '../helpers/creator-scenario';

const gateway = process.env.GATEWAY_URL || process.env.KONG_BASE_URL || 'http://localhost:8000';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

async function api(request: APIRequestContext, path: string, token?: string, method = 'GET', data?: unknown, headers: Record<string, string> = {}) {
  const response = await request.fetch(`${gateway}${path}`, {
    method, timeout: 20_000,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers },
    ...(data === undefined ? {} : { data }),
  });
  return { response, body: await response.json().catch(() => null) as any };
}

test.use({ actionTimeout: 15_000, navigationTimeout: 30_000 });

test('Learner application approval preserves the learner identity and does not grant Studio access', async ({ browser, page, request }) => {
  test.setTimeout(180_000);
  const adminIdentity = creatorAdminIdentity();
  const password = adminIdentity.password;
  expect(password).toBeTruthy();
  expect(adminIdentity.email).toBeTruthy();

  const runId = randomUUID();
  const creatorEmail = `creator-onboarding-${runId}@nexedu.test`;
  const applicantEmail = `learner-onboarding-${runId}@nexedu.test`;
  let applicantId: string | undefined;
  let applicantToken: string | undefined;
  let adminToken: string | undefined;
  let applicationId: string | undefined;
  let accessRequestId: string | undefined;
  const adminContext = await browser.newContext();
  const adminPage = await adminContext.newPage();

  async function ownAccessRequest() {
    if (!adminToken) return null;
    const result = await api(request, `/auth/admin/creator/access-requests?search=${encodeURIComponent(creatorEmail)}&limit=10`, adminToken);
    if (!result.response.ok()) return null;
    const requests = result.body?.data?.requests;
    if (!Array.isArray(requests)) return null;
    const matches = requests.filter((item: { email?: string }) => item.email?.toLowerCase() === creatorEmail.toLowerCase());
    return matches.length === 1 ? matches[0] : null;
  }

  try {
    const applicant = await createDevelopmentSession({
      accountType: 'LEARNER', email: applicantEmail, name: `Creator lifecycle ${runId.slice(0, 8)}`, password,
    }, gateway);
    applicantId = applicant.user.id;
    applicantToken = applicant.accessToken;
    expect(applicant.user.role).toBe('LEARNER');
    console.info('[creator-onboarding fixture]', JSON.stringify({ applicantId }));

    const adminLogin = await api(request, '/auth/login', undefined, 'POST', {
      email: adminIdentity.email, password,
    });
    expect(adminLogin.response.status()).toBe(200);
    adminToken = adminLogin.body.data.accessToken;
    expect(adminToken).toBeTruthy();

    const historyBefore = await api(request, '/learning/api/my-enrollments', applicantToken);
    expect(historyBefore.response.status()).toBe(200);
    const initialApplication = await api(request, '/auth/creator/application/me', applicantToken);
    expect(initialApplication.response.status()).toBe(200);
    expect(initialApplication.body.data.eligibility).toMatchObject({ role: 'LEARNER', accountStatus: 'ACTIVE', eligible: false });

    await page.goto('/login?returnTo=%2Fcontribute', { timeout: 30_000 });
    await page.getByLabel('Email', { exact: true }).fill(applicantEmail);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(password!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/contribute', { timeout: 30_000 });
    await expect(page.getByRole('button', { name: 'Gửi hồ sơ Creator', exact: true })).toBeVisible();
    await page.locator('#creator-fullName').fill(`Creator lifecycle ${runId.slice(0, 8)}`);
    await page.locator('#creator-phone').fill('0900000000');
    await page.getByLabel('Email sẽ nhận lời mời Creator', { exact: false }).fill(creatorEmail);
    await page.locator('#creator-expertise').fill('Web engineering');
    await page.locator('#creator-experienceYears').fill('2');
    await page.locator('#creator-bio').fill('Development-only Creator application lifecycle acceptance.');
    await page.locator('#creator-professionalEvidenceKind').click();
    await page.getByRole('option', { name: 'Bài viết chuyên môn', exact: true }).click();
    await page.locator('#creator-professionalEvidenceUrl').fill(`https://example.test/${runId}`);
    await page.locator('#creator-professionalEvidenceDescription').fill('Run-owned technical verification reference.');
    await page.getByRole('button', { name: 'Gửi hồ sơ Creator', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/contribute/status');
    await expect(page.getByText('Hồ sơ đang chờ duyệt', { exact: true })).toBeVisible();

    const ownApplication = await api(request, '/auth/creator/application/me', applicantToken);
    expect(ownApplication.response.status()).toBe(200);
    expect(ownApplication.body.data.request).toMatchObject({ email: creatorEmail, status: 'pending', userId: applicantId });
    expect(ownApplication.body.data.request).not.toHaveProperty('invitationCodeHash');
    expect(ownApplication.body.data.request).not.toHaveProperty('invitationOtpHash');
    applicationId = ownApplication.body.data.request.id;
    console.info('[creator-onboarding fixture]', JSON.stringify({ applicantId, applicationId }));

    const forgedRoleWrite = await api(request, '/course/api/courses', applicantToken, 'POST', {
      title: `Forbidden Creator write ${runId}`,
      description: 'This request must not create a resource for a Learner.',
      creatorResourceKind: 'CONTENT', price: 0,
    }, { 'x-user-id': 'forged-creator', 'x-user-role': 'CREATOR' });
    expect(forgedRoleWrite.response.status()).toBe(403);
    const deniedAdminRead = await api(request, `/auth/admin/creator/applications/${applicationId}`, applicantToken);
    expect(deniedAdminRead.response.status()).toBe(403);

    await adminPage.goto('/login?returnTo=%2Fadmin%2Fcourses');
    await adminPage.getByLabel('Email', { exact: true }).fill(adminIdentity.email);
    await adminPage.getByLabel('Mật khẩu', { exact: true }).fill(password!);
    await adminPage.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await adminPage.waitForURL(url => url.pathname === '/admin/courses');
    await adminPage.goto(`/admin/creator-applications/${applicationId}`);
    await expect(adminPage.getByText(creatorEmail, { exact: true }).first()).toBeVisible();
    await adminPage.getByRole('button', { name: 'Duyệt', exact: true }).click();
    await adminPage.getByRole('dialog').getByRole('button', { name: 'Duyệt hồ sơ', exact: true }).click();

    await expect.poll(async () => {
      const result = await api(request, `/auth/admin/creator/applications/${applicationId}`, adminToken);
      return result.body?.data?.status;
    }, { timeout: 30_000 }).toBe('approved');

    const approvedApplication = await api(request, `/auth/admin/creator/applications/${applicationId}`, adminToken);
    expect(approvedApplication.body.data.applicantRole).toBe('LEARNER');
    expect(approvedApplication.body.data).not.toHaveProperty('invitationCodeHash');
    expect(approvedApplication.body.data).not.toHaveProperty('invitationOtpHash');

    const learnerStatus = await api(request, '/auth/creator/application/me', applicantToken);
    expect(learnerStatus.body.data.eligibility).toMatchObject({
      role: 'LEARNER', accountStatus: 'ACTIVE', credentialStatus: 'REVOKED', eligible: false,
    });
    expect(learnerStatus.body.data.request).toMatchObject({ email: creatorEmail, status: 'approved', userId: applicantId });
    await expect.poll(async () => {
      const invite = await ownAccessRequest();
      accessRequestId = invite?.id;
      return invite?.emailDeliveryStatus;
    }, { timeout: 30_000 }).toBe('SENT');
    console.info('[creator-onboarding fixture]', JSON.stringify({ applicantId, applicationId, accessRequestId }));

    await page.reload();
    await expect(page.getByRole('heading', { name: 'Hồ sơ đã được duyệt', exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/Tài khoản Learner và lịch sử học không thay đổi/)).toBeVisible();
    await page.goto('/creator/studio');
    await expect(page).toHaveURL(/\/(?:contribute\/status|dashboard)(?:\?.*)?$/, { timeout: 30_000 });

    const historyAfter = await api(request, '/learning/api/my-enrollments', applicantToken);
    expect(historyAfter.response.status()).toBe(200);
    expect(historyAfter.body.data).toEqual(historyBefore.body.data);

    const remainingCreatorWrite = await api(request, '/course/api/courses', applicantToken, 'POST', {
      title: `Forbidden post-approval write ${runId}`,
      description: 'Approval alone must not activate Creator capabilities.',
      creatorResourceKind: 'CONTENT', price: 0,
    }, { 'x-user-id': 'forged-creator', 'x-user-role': 'CREATOR' });
    expect(remainingCreatorWrite.response.status()).toBe(403);
  } finally {
    if (adminToken && applicationId) {
      const application = await api(request, `/auth/admin/creator/applications/${applicationId}`, adminToken).catch(() => null);
      if (application?.body?.data?.status === 'pending') {
        await api(request, `/auth/admin/creator/applications/${applicationId}/reject`, adminToken, 'PUT', {
          reason: 'Development acceptance fixture ended before review completion.',
        });
      }
    }
    const invite = await ownAccessRequest().catch(() => null);
    if (adminToken && invite?.id && invite.status === 'APPROVED' && !invite.invitationUsedAt && !invite.userId) {
      accessRequestId = invite.id;
      await api(request, `/auth/admin/creator/access-requests/${accessRequestId}/revoke`, adminToken, 'POST');
    }
    if (adminToken && applicantId) {
      await api(request, `/auth/admin/users/${applicantId}/status`, adminToken, 'PATCH', {
        status: 'SUSPENDED', reason: 'Disable run-owned Creator onboarding acceptance identity.',
        commandId: randomUUID(), idempotencyKey: randomUUID(),
      });
    }
    await adminContext.close();
  }
});
