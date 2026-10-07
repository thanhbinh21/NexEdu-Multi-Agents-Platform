import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { test, expect, type APIRequestContext } from '@playwright/test';
import pg from 'pg';

const gateway = process.env.KONG_BASE_URL || 'http://localhost:8000';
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
type Identity = { id: string; email: string; token: string };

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
  return { id: body.user.id, email, token: body.accessToken };
}

async function registerLearner(request: APIRequestContext, label: string): Promise<Identity> {
  const password = process.env.E2E_PASSWORD;
  expect(password, 'E2E_PASSWORD must be configured for bounded development identities').toBeTruthy();
  const email = `nextedu-policy-${label}-${randomUUID()}@nexedu.test`;
  const response = await request.post(`${gateway}/auth/register`, {
    data: { email, password, name: `NEXT Edu policy ${label}`, accountType: 'LEARNER' },
  });
  expect(response.status()).toBe(201);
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

async function cleanupIdentity(identity: Identity, extra?: { applicationId?: string; enrollmentId?: string; communityThreadId?: string }) {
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
    await auth.query('DELETE FROM audit_logs WHERE actor_id = $1 OR resource_id = $2', [identity.id, extra?.applicationId ?? '']);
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

test('A03-A06 catalog selections preserve mode, exact practice references, retries, CAS and old pins', async ({ request }) => {
  test.setTimeout(150_000);
  const data = fixture();
  const learner = await registerLearner(request, 'catalog');
  try {
    const knowledge = await publicCatalog(request, data.catalogs.knowledge);
    const interview = await publicCatalog(request, data.catalogs.interview);
    expect(knowledge.version.selection).toMatchObject({ mode: 'KNOWLEDGE' });
    expect(interview.version.selection).toMatchObject({ mode: 'INTERVIEW', roleKey: expect.any(String) });

    const firstPayload = {
      catalogSelection: { catalogVersionId: data.catalogs.knowledge.versionId, ...knowledge.version.selection },
      expectedActivePlanId: null,
      idempotencyKey: `policy-knowledge-${learner.id}`,
    };
    const first = await api<any>(request, learner, 'post', '/learning/api/goal-plans', firstPayload);
    expect(first.response.status()).toBe(201);
    const originalPlan = first.body.data;
    expect(originalPlan).toMatchObject({
      goalId: 'FOUNDATION', status: 'ACTIVE', catalogSelection: {
        catalogVersionId: data.catalogs.knowledge.versionId, mode: 'KNOWLEDGE',
      },
      packVersionId: null, pathVersionId: null,
    });

    const replay = await api<any>(request, learner, 'post', '/learning/api/goal-plans', firstPayload);
    expect(replay.response.status()).toBe(200);
    expect(replay.body.data.id).toBe(originalPlan.id);
    const changedReplay = await api<any>(request, learner, 'post', '/learning/api/goal-plans', {
      ...firstPayload, catalogSelection: { ...firstPayload.catalogSelection, focus: 'changed payload must conflict' },
    });
    expect(changedReplay.response.status()).toBe(409);

    const command = (focus: string) => ({
      catalogSelection: { catalogVersionId: data.catalogs.interview.versionId, ...interview.version.selection, focus },
      expectedActivePlanId: originalPlan.id,
      idempotencyKey: `policy-interview-${focus}-${learner.id}`,
    });
    const raced = await Promise.all([
      api<any>(request, learner, 'post', '/learning/api/goal-plans', command('first-command')),
      api<any>(request, learner, 'post', '/learning/api/goal-plans', command('second-command')),
    ]);
    expect(raced.map(({ response }) => response.status()).sort()).toEqual([201, 409]);
    const winningCommand = raced.find(({ response }) => response.status() === 201)!;
    const interviewPlan = winningCommand.body.data;
    expect(interviewPlan).toMatchObject({
      goalId: 'INTERVIEW', status: 'ACTIVE', catalogSelection: {
        catalogVersionId: data.catalogs.interview.versionId, mode: 'INTERVIEW', roleKey: interview.version.selection.roleKey,
      },
      packVersionId: null, pathVersionId: null,
    });

    const activeModules = interviewPlan.catalogSelection.modules.filter((module: any) => module.canStart && module.references.length > 0);
    const javaUnitIds = Object.values(data.javaPack.unitIds);
    const exactReference = activeModules.flatMap((module: any) => module.references)
      .find((reference: any) => javaUnitIds.includes(reference.unitId));
    expect(exactReference).toBeTruthy();
    expect(exactReference.packVersionId).toBe(data.javaPack.versionId);
    const unitResponse = await request.get(`${gateway}/course/api/public/learning-units/${encodeURIComponent(exactReference.unitId)}`);
    expect(unitResponse.status()).toBe(200);
    const unit = (await unitResponse.json()).data;
    const practiceKey = unit.practiceItems?.[0]?.key;
    expect(practiceKey).toBeTruthy();

    const practicePayload = {
      goalPlanId: interviewPlan.id, packVersionId: exactReference.packVersionId,
      unitId: exactReference.unitId, unitKey: exactReference.unitKey,
      practiceKey, response: 'Bounded technical self-check; this does not claim mastery.',
      selfReportedCorrect: false, idempotencyKey: `policy-practice-${learner.id}`,
    };
    const practice = await api<any>(request, learner, 'post', '/learning/api/foundation/practice-attempts', practicePayload);
    expect(practice.response.status()).toBe(201);
    expect(practice.body.data).toMatchObject({ kind: 'SELF_CHECK', authority: 'SELF_REPORTED', affectsMastery: false });
    const practiceReplay = await api<any>(request, learner, 'post', '/learning/api/foundation/practice-attempts', practicePayload);
    expect(practiceReplay.response.status()).toBe(200);
    expect(practiceReplay.body.data.id).toBe(practice.body.data.id);

    const forgedReference = await api<any>(request, learner, 'post', '/learning/api/foundation/practice-attempts', {
      ...practicePayload, unitId: randomUUID(), unitKey: 'FORGED_UNIT', practiceKey: 'FORGED_ITEM', idempotencyKey: `policy-forged-${learner.id}`,
    });
    expect(forgedReference.response.status()).toBe(400);
    const mastery = await api<any>(request, learner, 'get', '/learning/api/mastery');
    expect(mastery.response.status()).toBe(200);
    expect(mastery.body.data.evidence).toEqual([]);

    const resume = await api<any>(request, learner, 'post', `/learning/api/goal-plans/${originalPlan.id}/resume`, {
      expectedActivePlanId: interviewPlan.id, idempotencyKey: `policy-resume-${learner.id}`,
    });
    expect(resume.response.status()).toBe(200);
    expect(resume.body.data.id).toBe(originalPlan.id);
    expect(resume.body.data.catalogSelection.catalogVersionId).toBe(data.catalogs.knowledge.versionId);
    const history = await api<any[]>(request, learner, 'get', '/learning/api/goal-plans/history');
    expect(history.response.status()).toBe(200);
    expect(history.body.data.map((plan: any) => plan.catalogSelection?.catalogVersionId).filter(Boolean)).toEqual(expect.arrayContaining([
      data.catalogs.knowledge.versionId, data.catalogs.interview.versionId,
    ]));
  } finally {
    await cleanupIdentity(learner);
  }
});

test('A10-A12 NONE support stays separate from voluntary Community and safe-off paid access', async ({ request }) => {
  test.setTimeout(120_000);
  const data = fixture();
  const learner = await registerLearner(request, 'support-policy');
  let enrollmentId: string | undefined;
  let communityThreadId: string | undefined;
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

    const voluntary = await api<any>(request, learner, 'post', '/learning/api/community/threads', {
      title: `Voluntary Community ${learner.id}`, content: 'Public peer discussion remains available outside Course support.',
      kind: 'DISCUSSION', topicKey: 'java', tags: [], contextType: null, contextId: null,
    });
    expect(voluntary.response.status()).toBe(201);
    communityThreadId = voluntary.body.data.id;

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
    try {
      if (communityThreadId) {
        const removed = await api(request, learner, 'delete', `/learning/api/community/threads/${communityThreadId}`);
        expect(removed.response.status()).toBe(200);
      }
    } finally {
      await cleanupIdentity(learner, { enrollmentId, communityThreadId });
    }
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

test('A17 same-ID Creator credential exit preserves new learner history and blocks authoring', async ({ request }) => {
  test.setTimeout(180_000);
  const data = fixture();
  const learner = await registerLearner(request, 'creator-exit');
  let applicationId: string | undefined;
  try {
    const knowledge = await publicCatalog(request, data.catalogs.knowledge);
    const selected = await api<any>(request, learner, 'post', '/learning/api/goal-plans', {
      catalogSelection: { catalogVersionId: data.catalogs.knowledge.versionId, ...knowledge.version.selection },
      expectedActivePlanId: null, idempotencyKey: `policy-exit-goal-${learner.id}`,
    });
    expect(selected.response.status()).toBe(201);
    const historyBefore = await api<any[]>(request, learner, 'get', '/learning/api/goal-plans/history');
    expect(historyBefore.response.status()).toBe(200);

    const application = await api<any>(request, learner, 'post', '/auth/creator/application', {
      fullName: `NEXT Edu technical ${learner.id}`, phone: '0000000000', expertise: 'Technical development scenario',
      experienceYears: 0, bio: 'Agent-generated acceptance fixture; not a human qualification claim.',
    });
    expect(application.response.status()).toBe(201);
    applicationId = application.body.data.id;
    const admin = await login(request, process.env.E2E_ADMIN_EMAIL!);
    const approved = await api<any>(request, admin, 'put', `/auth/admin/creator/applications/${applicationId}/approve`, {});
    expect(approved.response.status()).toBe(200);

    const creator = await login(request, learner.email);
    expect(creator.id).toBe(learner.id);
    expect((await api<any[]>(request, creator, 'get', '/learning/api/goal-plans/history')).body.data).toEqual(historyBefore.body.data);
    expect((await api<any>(request, creator, 'get', '/course/api/creator/goal-packs')).response.status()).toBe(200);

    const auth = await ownerDb('auth');
    let currentCredential: { status: string; version: number };
    try {
      const result = await auth.query('SELECT status, version FROM creator_credentials WHERE user_id = $1', [learner.id]);
      expect(result.rowCount).toBe(1);
      currentCredential = result.rows[0];
    } finally {
      await auth.end();
    }
    const revoked = await api<any>(request, admin, 'patch', `/auth/admin/users/${learner.id}/creator-credential`, {
      status: 'REVOKED', expectedVersion: currentCredential!.version,
      reason: 'Bounded development credential-exit regression; no person or historical account is involved.',
      idempotencyKey: `policy-exit-${learner.id}`,
    });
    expect(revoked.response.status()).toBe(200);
    expect(revoked.body.data).toMatchObject({ credentialStatus: 'REVOKED', eligible: false });

    const afterExit = await login(request, learner.email);
    expect(afterExit.id).toBe(learner.id);
    const historyAfter = await api<any[]>(request, afterExit, 'get', '/learning/api/goal-plans/history');
    expect(historyAfter.response.status()).toBe(200);
    expect(historyAfter.body.data).toEqual(historyBefore.body.data);
    const directAuthoring = await api<any>(request, afterExit, 'post', '/course/api/courses', {
      format: 'SINGLE_VIDEO', idempotencyKey: randomUUID(), title: `Forbidden policy fixture ${learner.id}`,
    });
    expect(directAuthoring.response.status()).toBe(403);
    // Credential exit denies new mutations while keeping the same actor's authoring history readable.
    expect((await api<any>(request, afterExit, 'get', '/course/api/creator/goal-packs')).response.status()).toBe(200);
  } finally {
    await cleanupIdentity(learner, { applicationId });
  }
});
