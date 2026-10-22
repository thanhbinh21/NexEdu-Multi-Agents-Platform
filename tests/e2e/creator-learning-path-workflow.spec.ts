import { expect, request as playwrightRequest, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { PrismaClient as AuthPrisma } from '../../services/auth-service/src/generated/prisma/index.js';
import { createAuthPrismaAdapter } from '../../services/auth-service/src/lib/prisma-adapter.js';
import { PrismaClient as CoursePrisma } from '../../services/course-service/src/generated/prisma/index.js';
import { createCoursePrismaAdapter } from '../../services/course-service/src/lib/prisma-adapter.js';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';

async function cleanupScenario(input: { creatorId?: string; creatorEmail?: string; applicationId?: string; pathId?: string }) {
  const { resolveDevelopmentTarget } = await import('../../scripts/lib/development-targets.mjs');
  const authTarget = resolveDevelopmentTarget('auth');
  const courseTarget = resolveDevelopmentTarget('course');
  const auth = new AuthPrisma({ adapter: createAuthPrismaAdapter(authTarget.connectionString) });
  const course = new CoursePrisma({ adapter: createCoursePrismaAdapter(courseTarget.connectionString) });

  try {
    if (input.pathId && input.creatorId) {
      await course.creatorLearningPath.deleteMany({ where: { id: input.pathId, creatorId: input.creatorId } });
    }
    if (!input.creatorId || !input.creatorEmail) return;

    await auth.$transaction(async (tx) => {
      const credential = await tx.creatorCredential.findUnique({ where: { userId: input.creatorId! }, select: { id: true } });
      if (credential) await tx.creatorCredentialDecision.deleteMany({ where: { credentialId: credential.id } });
      await tx.notificationOutbox.deleteMany({
        where: {
          OR: [
            { recipientUserId: input.creatorId! },
            ...(input.applicationId ? [{ sourceResourceId: input.applicationId }] : []),
          ],
        },
      });
      await tx.auditLog.deleteMany({
        where: {
          OR: [
            { actorId: input.creatorId! },
            ...(input.applicationId ? [{ resourceId: input.applicationId }] : []),
          ],
        },
      });
      if (input.applicationId) {
        await tx.instructorRequest.deleteMany({ where: { id: input.applicationId, userId: input.creatorId! } });
      } else {
        await tx.instructorRequest.deleteMany({ where: { userId: input.creatorId! } });
      }
      await tx.creatorCredential.deleteMany({ where: { userId: input.creatorId! } });
      await tx.refreshToken.deleteMany({ where: { userId: input.creatorId! } });
      await tx.user.deleteMany({ where: { id: input.creatorId!, email: input.creatorEmail! } });
    });
  } finally {
    await Promise.all([auth.$disconnect(), course.$disconnect()]);
  }
}

test('Creator path requires an active credential, receives independent Admin review, then publishes a public snapshot', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const client = await playwrightRequest.newContext();
  const creatorEmail = `creator-path-${randomUUID()}@nexedu.test`;
  const password = process.env.E2E_PASSWORD;
  const adminEmail = process.env.E2E_ADMIN_EMAIL;
  const pathTitle = `Development Creator path ${randomUUID().slice(0, 8)}`;
  const stageId = randomUUID();
  const entryId = randomUUID();
  const sessions: string[] = [];
  let creatorId: string | undefined;
  let applicationId: string | undefined;
  let pathId: string | undefined;
  let guestPage: Awaited<ReturnType<typeof browser.newPage>> | undefined;
  const pageErrors: string[] = [];

  async function call(path: string, method = 'GET', token?: string, data?: unknown) {
    const response = await client.fetch(`${gateway}${path}`, {
      method,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      ...(data === undefined ? {} : { data }),
    });
    const body = await response.json();
    return { response, body };
  }

  try {
    expect(password, 'development password must be configured').toBeTruthy();
    expect(adminEmail, 'development Admin identity must be configured').toBeTruthy();

    const registration = await call('/auth/register', 'POST', undefined, {
      accountType: 'CREATOR', email: creatorEmail, password, name: 'Creator Path Technical Fixture',
    });
    expect(registration.response.status()).toBe(201);
    const creatorToken = registration.body.data.accessToken as string;
    creatorId = registration.body.data.user.id as string;
    sessions.push(creatorToken);
    expect(registration.body.data.user.role).toBe('CREATOR');

    const application = await call('/auth/creator/application', 'POST', creatorToken, {
      fullName: 'Creator Path Technical Fixture', phone: '0901234567', expertise: 'Frontend engineering',
      specialization: 'React and accessibility', experienceYears: 3,
      bio: 'Synthetic development application for Creator path technical acceptance.',
      professionalEvidence: [{ kind: 'PROJECT', url: 'https://example.com/creator-path-project', description: 'Synthetic project reference for technical verification.' }],
    });
    expect(application.response.status()).toBe(201);
    applicationId = application.body.data.id as string;

    const pendingWrite = await call('/course/api/creator/learning-paths', 'POST', creatorToken, {
      commandId: randomUUID(), expectedRevision: 0,
      document: { title: pathTitle, description: '', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null, stages: [] },
    });
    expect(pendingWrite.response.status()).toBe(403);
    expect(pendingWrite.body).toMatchObject({ success: false, code: 403, data: null });

    const adminLogin = await call('/auth/login', 'POST', undefined, { email: adminEmail, password, rememberMe: true });
    expect(adminLogin.response.status()).toBe(200);
    const adminToken = adminLogin.body.data.accessToken as string;
    sessions.push(adminToken);
    expect(adminLogin.body.data.user.id).not.toBe(creatorId);
    const queue = await call('/auth/admin/creator/applications?status=pending&page=1&limit=100', 'GET', adminToken);
    expect(queue.response.status()).toBe(200);
    const ownApplication = queue.body.data.requests.find((item: { userId: string }) => item.userId === creatorId);
    expect(ownApplication?.id).toBe(applicationId);
    const approval = await call(`/auth/admin/creator/applications/${applicationId}/approve`, 'PUT', adminToken, {});
    expect(approval.response.status()).toBe(200);

    const eligibility = await call('/auth/creator/application/me', 'GET', creatorToken);
    expect(eligibility.body.data.eligibility).toMatchObject({ role: 'CREATOR', credentialStatus: 'ACTIVE', eligible: true });

    const document = {
      title: pathTitle,
      description: 'Technical snapshot only; this is not a human usefulness evaluation.',
      goal: 'Show a Creator can submit, receive an independent decision, and publish.',
      targetAudience: 'Development acceptance',
      prerequisites: [],
      estimatedHours: 0.5,
      stages: [{
        id: stageId,
        title: 'Public free resource',
        description: 'A single optional external reference.',
        entries: [{
          id: entryId, kind: 'EXTERNAL_FREE', url: 'https://developer.mozilla.org/',
          title: 'MDN Web Docs', context: 'Free public reference for browser platform concepts.',
        }],
      }],
    };
    const created = await call('/course/api/creator/learning-paths', 'POST', creatorToken, {
      commandId: randomUUID(), expectedRevision: 0, document,
    });
    expect(created.response.status()).toBe(201);
    pathId = created.body.data.id as string;
    const pathSlug = created.body.data.slug as string;
    const submitted = await call(`/course/api/creator/learning-paths/${pathId}/submit`, 'POST', creatorToken, {
      commandId: randomUUID(), expectedRevision: created.body.data.draftRevision,
    });
    expect(submitted.response.status()).toBe(200);

    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.goto('/login?returnTo=%2Fadmin%2Fcreator-learning-paths');
    await page.getByLabel('Email', { exact: true }).fill(adminEmail!);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(password!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 30_000 });
    await page.goto('/admin/creator-learning-paths');
    await expect(page.getByRole('heading', { name: 'Duyệt lộ trình Creator', exact: true })).toBeVisible();
    await expect(page.getByText(pathTitle, { exact: true })).toBeVisible();
    await page.getByLabel('Nhận xét có ý nghĩa cho Creator').last().fill('Independent technical review completed for this development fixture.');
    await page.getByRole('button', { name: 'Duyệt', exact: true }).last().click();
    await expect(page.getByRole('status').filter({ hasText: 'Đã ghi nhận quyết định và audit.' })).toBeVisible();

    const owner = await call(`/course/api/creator/learning-paths/${pathId}`, 'GET', creatorToken);
    expect(owner.body.data.status).toBe('APPROVED');
    expect(owner.body.data.latestSubmission.status).toBe('APPROVED');
    const published = await call(`/course/api/creator/learning-paths/${pathId}/publish`, 'POST', creatorToken, {
      commandId: randomUUID(), expectedRevision: owner.body.data.latestSubmission.draftRevision,
      submissionId: owner.body.data.latestSubmission.id,
      expectedFingerprint: owner.body.data.latestSubmission.fingerprint,
    });
    expect(published.response.status()).toBe(200);
    const publicBefore = await call(`/course/api/creator-learning-paths/${pathSlug}`);
    expect(publicBefore.body).toMatchObject({ success: true, code: 200 });
    expect(publicBefore.body.data.stages[0].entries[0]).toMatchObject({ title: 'MDN Web Docs', access: 'EXTERNAL', availability: 'AVAILABLE' });

    guestPage = await browser.newPage();
    guestPage.on('pageerror', (error) => pageErrors.push(error.message));
    await guestPage.goto('/creator-paths');
    await expect(guestPage.getByRole('heading', { name: pathTitle, exact: true })).toBeVisible();
    await guestPage.getByRole('region', { name: 'Lộ trình Creator đã xuất bản' })
      .filter({ hasText: pathTitle })
      .getByRole('link', { name: 'Xem lộ trình' })
      .click();
    await expect(guestPage.getByRole('heading', { name: pathTitle, exact: true })).toBeVisible();
    await expect(guestPage.getByRole('link', { name: 'Mở tài liệu' })).toHaveAttribute('href', 'https://developer.mozilla.org/');
    await guestPage.setViewportSize({ width: 390, height: 844 });
    const dimensions = await guestPage.evaluate(() => ({ viewport: innerWidth, document: document.documentElement.scrollWidth }));
    expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
    expect(pageErrors).toEqual([]);

    const currentOwner = await call(`/course/api/creator/learning-paths/${pathId}`, 'GET', creatorToken);
    const archived = await call(`/course/api/creator/learning-paths/${pathId}/archive`, 'POST', creatorToken, {
      commandId: randomUUID(), expectedRevision: currentOwner.body.data.draftRevision,
      reason: 'Archive the task-owned development acceptance fixture.',
    });
    expect(archived.body.data.status).toBe('ARCHIVED');
    const hiddenPublic = await call(`/course/api/creator-learning-paths/${pathSlug}`);
    expect(hiddenPublic.response.status()).toBe(404);
  } finally {
    if (creatorId) {
      for (const token of sessions) await call('/auth/logout', 'POST', token).catch(() => undefined);
    }
    await guestPage?.close().catch(() => undefined);
    await page.context().clearCookies().catch(() => undefined);
    try {
      await cleanupScenario({ creatorId, creatorEmail, applicationId, pathId });
    } finally {
      await client.dispose();
    }
  }
});
