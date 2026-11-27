import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import pg from 'pg';
import { internalHeaders } from '../../packages/nestjs-common/dist/governance.js';
import { loadDevelopmentIdentityEnv } from '../../scripts/lib/development-identities.cjs';

loadDevelopmentIdentityEnv();

const gateway = process.env.KONG_BASE_URL || 'http://localhost:8000';
const notificationService = process.env.PLATFORM_SERVICE_URL || 'http://localhost:3004';
const fixturePath = resolve('scripts/fixtures/nextedu-simplification-local.json');

type CatalogCheckpoint = { key: string; versionId: string; version: number };
type CourseCheckpoint = {
  id: string;
  slug: string;
  versionId: string;
  lessonId: string;
  mediaAssetId?: string;
  resourceAssetId?: string;
  legacy?: { learnerId: string; enrollmentId: string; versionId: string; lessonId: string; resourceAssetId: string };
};
type SimplificationFixture = {
  schemaVersion: 1;
  catalogs: { knowledge: CatalogCheckpoint; interview: CatalogCheckpoint };
  javaPack: { versionId: string; unitIds: Record<string, string> };
  courses: { free: CourseCheckpoint; paid: CourseCheckpoint };
  learner: { id: string; email: string };
};

type ApiBody<T> = { success: boolean; code: number; message: string; data: T; trace_id: string };
type Identity = { id: string; email: string; token: string; name?: string; role?: string };

// These journeys use only bounded development identities and never seed/reset runtime history.
test.use({ trace: 'off', video: 'off', screenshot: 'off' });
test.beforeEach(() => {
  test.skip(process.env.E2E_SKIP_SEED !== 'true', 'Run this policy suite with E2E_SKIP_SEED=true.');
});

function fixture(): SimplificationFixture {
  const parsed = JSON.parse(readFileSync(fixturePath, 'utf8')) as SimplificationFixture;
  if (parsed.schemaVersion !== 1 || !parsed.catalogs?.knowledge || !parsed.catalogs?.interview
    || !parsed.javaPack?.versionId || !parsed.courses?.free?.id || !parsed.courses?.paid?.id
    || !parsed.learner?.id || !parsed.learner?.email) {
    throw new Error(`The development acceptance checkpoint is incomplete: ${fixturePath}`);
  }
  return parsed;
}

async function api<T>(request: APIRequestContext, identity: Identity, method: 'get' | 'post' | 'put' | 'patch' | 'delete', path: string, data?: unknown) {
  const response = await request[method](`${gateway}${path}`, {
    headers: { Authorization: `Bearer ${identity.token}` },
    ...(data === undefined ? {} : { data }),
  });
  return { response, body: await response.json() as ApiBody<T> };
}

async function login(request: APIRequestContext, email: string): Promise<Identity> {
  const response = await request.post(`${gateway}/auth/login`, { data: { email, password: process.env.E2E_PASSWORD } });
  expect(response.status()).toBe(200);
  const body = (await response.json()).data;
  return { id: body.user.id, email, token: body.accessToken, name: body.user.name, role: body.user.role };
}

async function loginInBrowser(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/(?:dashboard|admin)(?:\?|$)/);
}

async function createSystemNotification(request: APIRequestContext, userId: string, title: string, body: string) {
  const response = await request.post(`${notificationService}/internal/notification/notifications`, {
    headers: internalHeaders('auth-service'),
    data: { userId, type: 'SYSTEM', title, body },
  });
  expect(response.status()).toBe(201);
  return (await response.json() as ApiBody<{ id: string }>).data;
}

async function notificationSnapshot(request: APIRequestContext, identity: Identity) {
  const result = await api<{ items: Array<{ id: string; title: string; readAt: string | null }>; unreadCount: number }>(
    request, identity, 'get', '/notification/api/my?limit=50',
  );
  expect(result.response.status()).toBe(200);
  expect(result.body.success).toBe(true);
  return result.body.data;
}

async function registerLearner(request: APIRequestContext, label: string): Promise<Identity> {
  const password = process.env.E2E_PASSWORD;
  expect(password, 'E2E_PASSWORD must be configured for bounded development identities').toBeTruthy();
  const email = `nextedu-policy-${label}-${randomUUID()}@nexedu.test`;
  await createDevelopmentSession({ email, password, name: `NEXEDU policy ${label}`, accountType: 'LEARNER' }, gateway);
  return login(request, email);
}

async function registerCreator(request: APIRequestContext, label: string): Promise<Identity> {
  const password = process.env.E2E_PASSWORD;
  expect(password, 'E2E_PASSWORD must be configured for bounded development identities').toBeTruthy();
  const email = `nextedu-policy-${label}-${randomUUID()}@nexedu.test`;
  const session = await createDevelopmentSession({ email, password, name: `NEXEDU policy ${label}`, accountType: 'CREATOR' }, gateway);
  expect(session.user.role).toBe('CREATOR');
  return login(request, email);
}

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

async function cleanupIdentity(identity: Identity, extra?: { applicationId?: string; enrollmentId?: string; communityThreadId?: string; auditResourceId?: string }) {
  const learning = await ownerDb('learning');
  try {
    if (extra?.communityThreadId) {
      await learning.query('DELETE FROM questions WHERE id = $1 AND user_id = $2', [extra.communityThreadId, identity.id]);
    }
    await learning.query('DELETE FROM questions WHERE user_id = $1', [identity.id]);
    await learning.query('DELETE FROM learning_journey_events WHERE user_id = $1', [identity.id]);
    await learning.query('DELETE FROM foundation_practice_attempts WHERE user_id = $1', [identity.id]);
    await learning.query('DELETE FROM goal_plans WHERE user_id = $1', [identity.id]);
    await learning.query("DELETE FROM support_action_audits WHERE request->>'userId' = $1", [identity.id]);
    await learning.query('DELETE FROM enrollments WHERE user_id = $1', [identity.id]);
    await learning.query("DELETE FROM outbox_events WHERE event_key = $1 OR payload->>'user_id' = $1 OR payload->>'actor_user_id' = $1 OR payload->>'recipient_user_id' = $1", [identity.id]);
  } finally {
    await learning.end();
  }

  const auth = await ownerDb('auth');
  try {
    const credentials = await auth.query('SELECT id FROM creator_credentials WHERE user_id = $1', [identity.id]);
    for (const row of credentials.rows) {
      await auth.query('DELETE FROM creator_credential_decisions WHERE credential_id = $1', [row.id]);
    }
    await auth.query('DELETE FROM notification_outbox WHERE recipient_user_id = $1 OR source_resource_id = $2', [identity.id, extra?.applicationId ?? '']);
    await auth.query('DELETE FROM audit_logs WHERE actor_id = $1 OR resource_id = $2 OR resource_id = $3', [identity.id, extra?.applicationId ?? '', extra?.auditResourceId ?? '']);
    await auth.query('DELETE FROM instructor_requests WHERE user_id = $1', [identity.id]);
    await auth.query('DELETE FROM users WHERE id = $1', [identity.id]);
  } finally {
    await auth.end();
  }

  const notifications = await ownerDb('notification');
  try {
    await notifications.query('DELETE FROM notifications WHERE user_id = $1', [identity.id]);
  } finally {
    await notifications.end();
  }
}

async function publicCatalog(request: APIRequestContext, checkpoint: CatalogCheckpoint) {
  const response = await request.get(`${gateway}/course/api/public/learning-paths/${encodeURIComponent(checkpoint.key)}?version=${checkpoint.version}`);
  expect(response.status()).toBe(200);
  const result = (await response.json()) as ApiBody<any>;
  expect(result.data.version.id).toBe(checkpoint.versionId);
  expect(result.data.version.version).toBe(checkpoint.version);
  return result.data as { key: string; version: any };
}

async function expectPrivatePdfContent(request: APIRequestContext, identity: Identity, mediaId: string) {
  const response = await request.get(`${gateway}/media/api/media/${mediaId}/content`, {
    headers: { Authorization: `Bearer ${identity.token}` },
  });
  expect(response.status()).toBe(200);
  expect(response.headers()['content-type']).toContain('application/pdf');
  const bytes = await response.body();
  expect(bytes.byteLength).toBeGreaterThan(0);
  expect(bytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');
}
test('Retired Community thread and reply authoring preserve existing owner rows', async ({ request }) => {
  test.setTimeout(90000);
  const learner = await login(request, process.env.E2E_STUDENT_FREE_EMAIL!);
  const db = await ownerDb('learning');
  const snapshot = async () => {
    await db.query('BEGIN READ ONLY');
    try {
      const questions = await db.query('SELECT id, md5(to_jsonb(q)::text) AS hash FROM questions q WHERE user_id = $1 ORDER BY id', [learner.id]);
      const answers = await db.query('SELECT id, md5(to_jsonb(a)::text) AS hash FROM answers a WHERE user_id = $1 ORDER BY id', [learner.id]);
      return { questions: questions.rows, answers: answers.rows };
    } finally {
      await db.query('ROLLBACK');
    }
  };
  try {
    const before = await snapshot();
    const paths = ['/learning/api/community/threads', '/learning/api/community/threads/' + randomUUID() + '/replies'];
    for (const path of paths) {
      const retired = await api<null>(request, learner, 'post', path, {
        title: 'Development retirement scenario', content: 'Retired authoring must not write owner data.',
        kind: 'DISCUSSION', topicKey: 'java', tags: [],
      });
      expect(retired.response.status()).toBe(410);
      expect(retired.body).toMatchObject({ success: false, code: 410, message: 'LEGACY_AUTHORING_RETIRED', data: null });
      expect(retired.body.trace_id).toEqual(expect.any(String));
    }
    expect(await snapshot()).toEqual(before);
  } finally {
    await db.end();
  }
});
test('A10-A12 NONE support stays separate from safe-off paid access', async ({ request }) => {
  test.setTimeout(120_000);
  const data = fixture();
  const learner = await registerLearner(request, 'support-policy');
  let enrollmentId: string | undefined;
  try {
    const freeCourse = await request.get(`${gateway}/course/api/courses/${encodeURIComponent(data.courses.free.slug)}`);
    expect(freeCourse.status()).toBe(200);
    const free = (await freeCourse.json()).data;
    expect(free.activeVersionId).toBe(data.courses.free.versionId);
    expect(free.creatorContent.support.mode).toBe('NONE');
    expect(free.completionPolicy.completionMode).toBe('CONTENT_ONLY');
    expect(free.completionPolicy.requiredAssessmentKeys).toEqual([]);

    const enrolled = await api<null>(request, learner, 'post', `/learning/api/courses/${data.courses.free.id}/enroll`);
    expect(enrolled.response.status()).toBe(201);
    const enrollmentStatus = await api<any>(request, learner, 'get', `/learning/api/courses/${data.courses.free.id}/enrollment-status`);
    expect(enrollmentStatus.response.status()).toBe(200);
    expect(enrollmentStatus.body.data).toMatchObject({ status: 'ACTIVE', enrolled: true, courseVersionId: data.courses.free.versionId });
    const learning = await ownerDb('learning');
    try {
      const created = await learning.query(
        'SELECT id, course_version_id FROM enrollments WHERE user_id = $1 AND course_id = $2',
        [learner.id, data.courses.free.id],
      );
      expect(created.rowCount).toBe(1);
      expect(created.rows[0].course_version_id).toBe(data.courses.free.versionId);
      enrollmentId = created.rows[0].id;
    } finally {
      await learning.end();
    }

    const qna = await api<any>(request, learner, 'post', `/learning/api/courses/${data.courses.free.id}/qa`, {
      title: `Policy gate ${learner.id}`, content: 'Direct Course Q&A must honor the pinned NONE support contract.', lessonId: data.courses.free.lessonId,
    });
    expect(qna.response.status()).toBe(403);
    const qnaList = await api<any[]>(request, learner, 'get', `/learning/api/courses/${data.courses.free.id}/qa`);
    expect(qnaList.response.status()).toBe(200);
    expect(qnaList.body.data.some((question: any) => question.title === `Policy gate ${learner.id}`)).toBe(false);

    const paidDetail = await request.get(`${gateway}/course/api/courses/${encodeURIComponent(data.courses.paid.slug)}`);
    expect(paidDetail.status()).toBe(200);
    const paid = (await paidDetail.json()).data;
    expect(paid.activeVersionId).toBe(data.courses.paid.versionId);
    expect(paid.price).toBeGreaterThan(0);
    expect(paid.creatorContent.support.mode).toBe('NONE');
    expect(paid.creatorContent.tips).toEqual([]);
    expect(paid.creatorContent.resources.every((resource: any) => !resource.uri && !resource.mediaAssetId && !resource.description)).toBe(true);
    expect(paid.completionPolicy.completionMode).toBe('CONTENT_ONLY');
    expect(paid.completionPolicy.requiredAssessmentKeys).toEqual([]);

    const ordersBefore = await api<any[]>(request, learner, 'get', '/payment/api/orders/my');
    expect(ordersBefore.response.status()).toBe(200);
    const checkout = await api<any>(request, learner, 'post', '/payment/api/orders', { courseId: data.courses.paid.id });
    expect(checkout.response.status()).toBe(503);
    expect(checkout.body.message).toBe('Priced checkout is disabled in development');
    const ordersAfter = await api<any[]>(request, learner, 'get', '/payment/api/orders/my');
    expect(ordersAfter.body.data).toEqual(ordersBefore.body.data);
  } finally {
    await cleanupIdentity(learner, { enrollmentId });
  }
});

test('A11 legacy Course retains enrolled learner Q&A create, list, reply and history', async ({ request }) => {
  test.setTimeout(90_000);
  const learner = await registerLearner(request, 'legacy-qa');
  try {
    const courseId = '4fda2960-b274-4f96-8897-d21256519a60';
    const detail = await request.get(`${gateway}/course/api/courses/java-collections-qua-qun-l-sch`);
    expect(detail.status()).toBe(200);
    const course = (await detail.json()).data;
    expect(course.id).toBe(courseId);
    expect(course.creatorContent == null).toBe(true);
    const enroll = await api<any>(request, learner, 'post', `/learning/api/courses/${courseId}/enroll`);
    expect([200, 201]).toContain(enroll.response.status());
    const question = await api<any>(request, learner, 'post', `/learning/api/courses/${courseId}/qa`, {
      title: 'Development legacy Q&A compatibility check', content: 'Technical scenario only: where is the Collection example?',
    });
    expect(question.response.status()).toBe(201);
    const list = await api<any[]>(request, learner, 'get', `/learning/api/courses/${courseId}/qa`);
    expect(list.response.status()).toBe(200);
    expect(list.body.data.some(row => row.id === question.body.data.id)).toBe(true);
    const admin = await login(request, process.env.E2E_ADMIN_EMAIL!);
    const answer = await api<any>(request, admin, 'post', `/learning/api/courses/${courseId}/qa/${question.body.data.id}/answers`, {
      content: 'Development technical answer. This is not human support validation.',
    });
    expect(answer.response.status()).toBe(201);
    const history = await api<any>(request, learner, 'get', `/learning/api/qa/${question.body.data.id}`);
    expect(history.response.status()).toBe(200);
    expect(history.body.data.answers.some((row: any) => row.id === answer.body.data.id)).toBe(true);
  } finally { await cleanupIdentity(learner); }
});

test('A13 private paid Course files stay inaccessible before entitlement', async ({ request }) => {
  const data = fixture();
  const paidResourceId = data.courses.paid.resourceAssetId;
  expect(paidResourceId, 'A13 requires the populated private Paid resource').toBeTruthy();
  const learner = await registerLearner(request, 'paid-file-denied');
  try {
    const paid = await request.get(`${gateway}/course/api/courses/${encodeURIComponent(data.courses.paid.slug)}`);
    expect(paid.status()).toBe(200);
    expect((await paid.json()).data.price).toBeGreaterThan(0);
    const privateDelivery = await api<any>(request, learner, 'get', `/media/api/media/${paidResourceId}/delivery`);
    expect(privateDelivery.response.status()).toBe(403);
    const privateContent = await api<any>(request, learner, 'get', `/media/api/media/${paidResourceId}/content`);
    expect(privateContent.response.status()).toBe(403);
  } finally {
    await cleanupIdentity(learner);
  }
});

test('A13 revoked enrollment denies previously accessible private resources without removing its version pin', async ({ request }) => {
  test.setTimeout(90_000);
  const data = fixture();
  expect(data.courses.free.resourceAssetId, 'A13 requires actual private resource population').toBeTruthy();
  const learner = await registerLearner(request, 'revoked-resource');
  let enrollmentId: string | undefined;
  try {
    const enrolled = await api<any>(request, learner, 'post', `/learning/api/courses/${data.courses.free.id}/enroll`);
    expect([200, 201]).toContain(enrolled.response.status());
    const status = await api<any>(request, learner, 'get', `/learning/api/courses/${data.courses.free.id}/enrollment-status`);
    enrollmentId = status.body.data.enrollmentId;
    expect(status.body.data).toMatchObject({ enrolled: true, courseVersionId: data.courses.free.versionId });
    await expectPrivatePdfContent(request, learner, data.courses.free.resourceAssetId!);
    const admin = await login(request, process.env.E2E_ADMIN_EMAIL!);
    const revokePayload = { userId: learner.id, courseId: data.courses.free.id,
      reason: 'Bounded development resource revocation regression.', idempotencyKey: `resource-revoke-${learner.id}` };
    const revoke = await api<any>(request, admin, 'post', '/learning/api/admin/support/revoke-enrollment', revokePayload);
    expect(revoke.response.status()).toBe(200);
    expect(revoke.body.data).toMatchObject({ courseVersionId: data.courses.free.versionId, outcome: 'REVOKED' });
    enrollmentId = revoke.body.data.enrollmentId;
    const replay = await api<any>(request, admin, 'post', '/learning/api/admin/support/revoke-enrollment', revokePayload);
    expect(replay.response.status()).toBe(200);
    expect(replay.body.data).toEqual(revoke.body.data);
    for (const suffix of ['delivery', 'content']) {
      const denied = await request.get(`${gateway}/media/api/media/${data.courses.free.resourceAssetId}/${suffix}`, {
        headers: { Authorization: `Bearer ${learner.token}` },
      });
      expect(denied.status()).toBe(403);
    }
    const db = await ownerDb('learning');
    try {
      const preserved = await db.query('SELECT course_version_id, revoked_at FROM enrollments WHERE id = $1 AND user_id = $2', [enrollmentId, learner.id]);
      expect(preserved.rows[0]).toMatchObject({ course_version_id: data.courses.free.versionId, revoked_at: expect.any(Date) });
    } finally { await db.end(); }
  } finally { await cleanupIdentity(learner, { enrollmentId }); }
});

test('A14 exact course-version resources honor the old enrollment pin and reject v2 leakage', async ({ request }) => {
  test.setTimeout(120_000);
  const data = fixture();
  const legacy = data.courses.free.legacy;
  expect(legacy?.resourceAssetId, 'A14 requires a real v1 private resource checkpoint').toBeTruthy();
  expect(data.courses.free.resourceAssetId, 'A14 requires a real v2 private resource checkpoint').toBeTruthy();
  expect(legacy?.versionId).not.toBe(data.courses.free.versionId);
  if (!legacy) throw new Error('A14 legacy enrollment checkpoint is missing');

  const legacyLearner = await login(request, data.learner.email);
  expect(legacyLearner.id).toBe(legacy.learnerId);
  const status = await api<any>(request, legacyLearner, 'get', `/learning/api/courses/${data.courses.free.id}/enrollment-status`);
  expect(status.response.status()).toBe(200);
  expect(status.body.data).toMatchObject({ status: 'ACTIVE', enrolled: true, courseVersionId: legacy.versionId });

  const v1Delivery = await api<any>(request, legacyLearner, 'get', `/media/api/media/${legacy.resourceAssetId}/delivery`);
  expect(v1Delivery.response.status()).toBe(200);
  expect(v1Delivery.body.data).toMatchObject({ mediaId: legacy.resourceAssetId, deliveryPolicy: 'AUTHENTICATED_REQUEST', expiresAt: null });
  expect(v1Delivery.body.data.deliveryUrl).toBe(`/api/media/${legacy.resourceAssetId}/content`);
  await expectPrivatePdfContent(request, legacyLearner, legacy.resourceAssetId);

  const v2Delivery = await api<any>(request, legacyLearner, 'get', `/media/api/media/${data.courses.free.resourceAssetId}/delivery`);
  expect(v2Delivery.response.status()).toBe(403);
  const v2Content = await api<any>(request, legacyLearner, 'get', `/media/api/media/${data.courses.free.resourceAssetId}/content`);
  expect(v2Content.response.status()).toBe(403);

  const unentitled = await registerLearner(request, 'resource-denied');
  try {
    for (const assetId of [legacy.resourceAssetId, data.courses.free.resourceAssetId]) {
      const delivery = await api<any>(request, unentitled, 'get', `/media/api/media/${assetId}/delivery`);
      expect(delivery.response.status()).toBe(403);
      const content = await api<any>(request, unentitled, 'get', `/media/api/media/${assetId}/content`);
      expect(content.response.status()).toBe(403);
    }
  } finally {
    await cleanupIdentity(unentitled);
  }
});

test('A17 a separate Creator credential exit leaves the Learner identity and history unchanged', async ({ request }) => {
  test.setTimeout(180_000);
  const learner = await registerLearner(request, 'creator-exit');
  const creator = await registerCreator(request, 'creator-exit');
  let applicationId: string | undefined;
  try {
    const historyBefore = await api<any[]>(request, learner, 'get', '/learning/api/my-roadmaps');
    expect(historyBefore.response.status()).toBe(200);
    expect(historyBefore.body.data.items).toEqual([]);

    const duplicateCreatorRegistration = await request.post(`${gateway}/auth/register`, { data: {
      accountType: 'CREATOR', email: learner.email, name: 'Must not replace the existing Learner', password: `Development ${randomUUID()}`,
    } });
    expect(duplicateCreatorRegistration.status()).toBe(202);
    const duplicate = (await duplicateCreatorRegistration.json()).data;
    expect(duplicate.verificationRequired).toBe(true);
    expect(duplicate.user).toBeUndefined();
    expect(duplicate.accessToken).toBeUndefined();

    const learnerApplication = await api<any>(request, learner, 'post', '/auth/creator/application', {
      fullName: `NEXEDU technical ${learner.id}`, phone: '0000000000', expertise: 'Technical development scenario',
      experienceYears: 0, bio: 'Agent-generated acceptance fixture; not a human qualification claim.',
      professionalEvidence: [{ kind: 'ARTICLE', url: 'https://example.test/learner-application', description: 'Valid proof to isolate the account-role guard.' }],
    });
    expect(learnerApplication.response.status()).toBe(403);
    expect(learner.role).toBe('LEARNER');

    const application = await api<any>(request, creator, 'post', '/auth/creator/application', {
      fullName: `NEXEDU technical ${creator.id}`, phone: '0000000000', expertise: 'Technical development scenario',
      experienceYears: 0, bio: 'Agent-generated acceptance fixture; not a human qualification claim.',
      professionalEvidence: [{ kind: 'PROJECT', url: 'https://example.test/creator-project', description: 'Bounded account separation and credential-exit fixture.' }],
    });
    expect(application.response.status()).toBe(201);
    applicationId = application.body.data.id;
    const admin = await login(request, process.env.E2E_ADMIN_EMAIL!);
    const approved = await api<any>(request, admin, 'put', `/auth/admin/creator/applications/${applicationId}/approve`, {});
    expect(approved.response.status()).toBe(200);

    const approvedCreator = await login(request, creator.email);
    expect(approvedCreator.id).toBe(creator.id);
    expect(approvedCreator.id).not.toBe(learner.id);
    expect(approvedCreator.role).toBe('CREATOR');
    expect((await api<any[]>(request, learner, 'get', '/learning/api/my-roadmaps')).body.data).toEqual(historyBefore.body.data);
    expect((await api<any>(request, creator, 'get', '/course/api/creator/courses')).response.status()).toBe(200);

    const auth = await ownerDb('auth');
    let currentCredential: { status: string; version: number };
    try {
      const result = await auth.query('SELECT status, version FROM creator_credentials WHERE user_id = $1', [creator.id]);
      expect(result.rowCount).toBe(1);
      currentCredential = result.rows[0];
    } finally {
      await auth.end();
    }
    const revoked = await api<any>(request, admin, 'patch', `/auth/admin/users/${creator.id}/creator-credential`, {
      status: 'REVOKED', expectedVersion: currentCredential!.version,
      reason: 'Bounded development credential-exit regression; no person or historical account is involved.',
      idempotencyKey: `policy-exit-${creator.id}`,
    });
    expect(revoked.response.status()).toBe(200);
    expect(revoked.body.data).toMatchObject({ credentialStatus: 'REVOKED', eligible: false });

    const afterExit = await login(request, creator.email);
    expect(afterExit.id).toBe(creator.id);
    const historyAfter = await api<any[]>(request, afterExit, 'get', '/learning/api/my-roadmaps');
    expect(historyAfter.response.status()).toBe(200);
    expect(historyAfter.body.data).toEqual(historyBefore.body.data);
    const directAuthoring = await api<any>(request, afterExit, 'post', '/course/api/courses', {
      format: 'SINGLE_VIDEO', idempotencyKey: randomUUID(), title: `Forbidden policy fixture ${creator.id}`,
    });
    expect(directAuthoring.response.status()).toBe(403);
    // Credential exit denies new mutations while keeping the Creator identity active.
    expect((await api<any>(request, afterExit, 'get', '/course/api/creator/courses')).response.status()).toBe(200);
  } finally {
    await cleanupIdentity(learner);
    await cleanupIdentity(creator, { applicationId });
  }
});

test('G5 Notification list retries after an injected browser transport failure and confirms read state', async ({ page, request }) => {
  test.setTimeout(90_000);
  const learner = await registerLearner(request, 'notification-recovery');
  const firstTitle = `G5 in-app notification one ${learner.id}`;
  const secondTitle = `G5 in-app notification two ${learner.id}`;
  let injectedTransportFailure = false;
  try {
    await createSystemNotification(request, learner.id, firstTitle, 'Development-only notification used to verify list and read recovery.');
    await createSystemNotification(request, learner.id, secondTitle, 'Development-only notification used to verify mark-all readback.');

    await loginInBrowser(page, learner.email);
    await page.goto('/profile');
    await expect(page.getByText('Thông tin Công khai')).toBeVisible();

    let failFirstServerAction = true;
    await page.route('**/*', async (route) => {
      const browserRequest = route.request();
      if (failFirstServerAction && browserRequest.method() === 'POST' && browserRequest.headers()['next-action']) {
        failFirstServerAction = false;
        injectedTransportFailure = true;
        await route.abort('failed');
        return;
      }
      await route.continue();
    });

    await page.getByRole('button', { name: 'Thông báo', exact: true }).click();
    const listError = page.locator('div[role="alert"]').filter({ hasText: 'Chưa thể kết nối để tải thông báo' });
    await expect(listError).toBeVisible();
    expect(injectedTransportFailure).toBe(true);
    await expect(page.getByText('Chưa có thông báo nào.', { exact: true })).toHaveCount(0);

    await page.getByRole('button', { name: 'Thử tải lại', exact: true }).click();
    await expect(page.getByText(firstTitle, { exact: true })).toBeVisible();
    await expect(page.getByText(secondTitle, { exact: true })).toBeVisible();

    const firstCard = page.locator('li').filter({ hasText: firstTitle }).getByRole('button');
    await firstCard.click();
    await expect.poll(async () => (await notificationSnapshot(request, learner)).unreadCount).toBe(1);

    await page.getByRole('button', { name: 'Đánh dấu tất cả đã đọc', exact: true }).click();
    await expect.poll(async () => {
      const snapshot = await notificationSnapshot(request, learner);
      return { unreadCount: snapshot.unreadCount, unreadItems: snapshot.items.filter((item) => !item.readAt).length };
    }).toEqual({ unreadCount: 0, unreadItems: 0 });
    await expect(listError).toHaveCount(0);
  } finally {
    await cleanupIdentity(learner);
  }
});

test('G5 avatar delete keeps the current image and reports Auth rejection for a suspended owner', async ({ page, request }) => {
  test.setTimeout(90_000);
  const learner = await registerLearner(request, 'avatar-rejection');
  const avatarUrl = new URL('/nexedu-logo.svg', process.env.E2E_BASE_URL || 'http://localhost:3000').toString();
  try {
    const auth = await ownerDb('auth');
    try {
      await auth.query('UPDATE users SET avatar = $2 WHERE id = $1', [learner.id, avatarUrl]);
    } finally {
      await auth.end();
    }
    await loginInBrowser(page, learner.email);
    await page.goto('/profile');
    const avatar = page.getByRole('img', { name: learner.name! });
    await expect(avatar).toBeVisible();
    await expect(avatar).toHaveAttribute('src', expect.stringContaining('nexedu-logo.svg'));

    const admin = await login(request, process.env.E2E_ADMIN_EMAIL!);
    const suspended = await api<any>(request, admin, 'patch', `/auth/admin/users/${learner.id}/status`, {
      status: 'SUSPENDED', reason: 'Bounded G5 avatar owner-guard technical scenario.',
      idempotencyKey: `g5-avatar-suspend-${learner.id}`,
    });
    expect(suspended.response.status()).toBe(200);
    expect(suspended.body.data).toMatchObject({ id: learner.id, status: 'SUSPENDED' });

    await page.getByRole('button', { name: 'Xóa', exact: true }).click();
    await expect(page.getByRole('alert')).toBeVisible();
    await expect(page.getByRole('alert')).not.toContainText('Ảnh đại diện đã được xóa');
    await expect(avatar).toBeVisible();
    await expect(avatar).toHaveAttribute('src', expect.stringContaining('nexedu-logo.svg'));

    const readback = await ownerDb('auth');
    try {
      const stored = await readback.query('SELECT avatar, status FROM users WHERE id = $1', [learner.id]);
      expect(stored.rows[0]).toEqual({ avatar: avatarUrl, status: 'SUSPENDED' });
    } finally {
      await readback.end();
    }
  } finally {
    await cleanupIdentity(learner, { auditResourceId: learner.id });
  }
});

test('G5 ConfirmDialog closes with restored focus and preserves a rejected stale-Admin action for retry', async ({ page, request }) => {
  test.setTimeout(120_000);
  const courseId = 'b248351e-d7fb-4353-98c8-46cecc260108';
  const courseDb = await ownerDb('course');
  let course: { id: string; title: string; status: string; moderation_version: number };
  try {
    const result = await courseDb.query('SELECT id, title, status, moderation_version FROM courses WHERE id = $1', [courseId]);
    expect(result.rowCount).toBe(1);
    course = result.rows[0];
    expect(course.status).toBe('PUBLISHED');
  } finally {
    await courseDb.end();
  }

  const learner = await registerLearner(request, 'dialog-stale-admin');
  const rootAdmin = await login(request, process.env.E2E_ADMIN_EMAIL!);
  try {
    const promoted = await api<any>(request, rootAdmin, 'patch', `/auth/admin/users/${learner.id}/role`, {
      role: 'ADMIN', reason: 'Temporary development actor for the G5 dialog contract.',
    });
    expect(promoted.response.status()).toBe(200);
    const staleAdmin = await login(request, learner.email);
    const listed = await api<any>(request, staleAdmin, 'get', `/course/api/admin/courses?page=1&limit=10&search=${encodeURIComponent(course.title)}`);
    expect(listed.response.status()).toBe(200);
    expect(listed.body.data.courses.some((item: { id: string }) => item.id === courseId)).toBe(true);

    await loginInBrowser(page, learner.email);
    await page.goto('/admin/courses');
    await page.getByPlaceholder('Tìm theo tên khóa học...').fill(course.title);
    const courseRow = page.getByRole('row').filter({ hasText: course.title });
    await expect(courseRow).toBeVisible();

    const auth = await ownerDb('auth');
    try {
      const demoted = await auth.query("UPDATE users SET role = 'LEARNER' WHERE id = $1 AND role = 'ADMIN' RETURNING id", [learner.id]);
      expect(demoted.rowCount).toBe(1);
    } finally {
      await auth.end();
    }

    const reason = `G5 owner rejection ${learner.id}`;
    const rejected = await api<any>(request, staleAdmin, 'patch', `/course/api/admin/courses/${courseId}/status`, {
      status: 'ARCHIVED', reason,
    });
    expect(rejected.response.status()).toBe(403);
    expect(rejected.body).toMatchObject({ success: false, code: 403 });

    const archiveButton = courseRow.getByRole('button', { name: 'Ẩn', exact: true });
    await archiveButton.click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const reasonInput = page.getByLabel('Lý do ẩn nội dung (bắt buộc)');

    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(archiveButton).toBeFocused();

    await archiveButton.click();
    await expect(dialog).toBeVisible();
    await reasonInput.fill(reason);

    let releasePendingAction!: () => void;
    const pendingActionGate = new Promise<void>((resolve) => { releasePendingAction = resolve; });
    let signalFirstArchiveAction!: () => void;
    const firstArchiveActionStarted = new Promise<void>((resolve) => { signalFirstArchiveAction = resolve; });
    let signalFirstArchiveActionSettled!: () => void;
    const firstArchiveActionSettled = new Promise<void>((resolve) => { signalFirstArchiveActionSettled = resolve; });
    let archiveRouteStarted = false;
    const actionBodies: string[] = [];
    const actionRoute = '**/admin/courses**';
    await page.route(actionRoute, async (route) => {
      const browserRequest = route.request();
      const postData = browserRequest.postData() ?? '';
      if (browserRequest.method() === 'POST' && browserRequest.headers()['next-action']
        && postData.includes(courseId) && postData.includes(reason)) {
        actionBodies.push(postData);
        if (actionBodies.length === 1) {
          archiveRouteStarted = true;
          signalFirstArchiveAction();
          await pendingActionGate;
          try {
            await route.abort('failed');
          } finally {
            signalFirstArchiveActionSettled();
          }
          return;
        }
      }
      await route.continue();
    });

    try {
      const confirmButton = dialog.getByRole('button', { name: 'Ẩn nội dung', exact: true });
      const doubleClick = confirmButton.dblclick();
      await Promise.all([doubleClick, firstArchiveActionStarted]);
      expect(actionBodies).toHaveLength(1);
      await expect(dialog.getByRole('button', { name: 'Đang xử lý...', exact: true })).toBeDisabled();

      await page.keyboard.press('Escape');
      await expect(dialog).toBeVisible();
      await expect(reasonInput).toHaveValue(reason);
      expect(actionBodies).toHaveLength(1);

      releasePendingAction();
      await expect(dialog.getByRole('alert')).toContainText('Không thể xác nhận thao tác.');
      await expect(dialog).toBeVisible();
      await expect(reasonInput).toHaveValue(reason);

      await confirmButton.click();
      await expect(page.getByText('Cập nhật khóa học thất bại', { exact: true })).toBeVisible();
      await expect(dialog).toBeVisible();
      await expect(reasonInput).toHaveValue(reason);
      expect(actionBodies).toHaveLength(2);
      expect(actionBodies[1]).toContain(reason);
    } finally {
      releasePendingAction();
      if (archiveRouteStarted) await firstArchiveActionSettled;
      await page.unroute(actionRoute);
    }

    const readback = await ownerDb('course');
    try {
      const stored = await readback.query('SELECT status, moderation_version FROM courses WHERE id = $1', [courseId]);
      expect(stored.rows[0]).toEqual({ status: course.status, moderation_version: course.moderation_version });
    } finally {
      await readback.end();
    }
  } finally {
    await cleanupIdentity(learner, { auditResourceId: learner.id });
  }
});
import { createDevelopmentSession } from '../../scripts/lib/development-identities.cjs';
