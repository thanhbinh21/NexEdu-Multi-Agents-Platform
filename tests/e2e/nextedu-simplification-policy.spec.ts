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
const notificationService = process.env.NOTIFICATION_SERVICE_URL || 'http://localhost:3005';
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
type Identity = { id: string; email: string; token: string; name?: string };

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
  return { id: body.user.id, email, token: body.accessToken, name: body.user.name };
}

async function loginInBrowser(page: Page, email: string) {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).toHaveURL(/\/(?:dashboard|admin)(?:\?|$)/);
}

async function createSystemNotification(request: APIRequestContext, userId: string, title: string, body: string) {
  const response = await request.post(`${notificationService}/internal/notifications`, {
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
  const response = await request.post(`${gateway}/auth/register`, {
    data: { email, password, name: `NEXEDU policy ${label}`, accountType: 'LEARNER' },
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

test('Unit pending self-check stays scoped to its personal-path revision', async ({ page, request }) => {
  test.setTimeout(90_000);
  const learner = await registerLearner(request, 'unit-revision');
  try {
    const unitId = 'f8e8fa88-dcbf-4bc3-8501-0ae9aa9a4b0a';
    const unitResponse = await request.get(`${gateway}/course/api/public/learning-units/${encodeURIComponent(unitId)}`);
    expect(unitResponse.status()).toBe(200);
    const unit = (await unitResponse.json()).data;
    const practice = unit.practiceItems?.[0];
    expect(practice?.choices?.length).toBeGreaterThanOrEqual(2);

    await page.goto('/login');
    await page.getByLabel('Email', { exact: true }).fill(learner.email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL(url => url.pathname.startsWith('/dashboard'), { timeout: 60_000 });

    const goalPlanId = randomUUID();
    const draftKey = `nexedu.self-check.pending:${learner.id}:${unitId}:${goalPlanId}`;
    const pending = {
      [practice.key]: {
        goalPlanId,
        expectedPersonalPathRevision: 1,
        packVersionId: unit.packVersionId,
        unitId,
        unitKey: unit.key,
        practiceKey: practice.key,
        response: practice.choices[0].key,
        selfReportedCorrect: false,
        idempotencyKey: randomUUID(),
      },
    };
    await page.evaluate(({ key, value }) => sessionStorage.setItem(key, JSON.stringify(value)), { key: draftKey, value: pending });

    const route = (revision: number) => `/learn/unit/${unitId}?goalPlanId=${goalPlanId}&personalPathRevision=${revision}&returnTo=%2Flearning-packs`;
    await page.goto(route(1));
    await expect(page.getByRole('radio').first()).toBeChecked();
    await expect(page.getByRole('status').filter({ hasText: 'đang chờ xác nhận lưu' })).toBeVisible();

    await page.evaluate((url) => window.history.pushState({}, '', url), route(2));
    await expect(page).toHaveURL(new RegExp('personalPathRevision=2'));
    await expect(page.getByRole('radio').first()).not.toBeChecked();
    await expect(page.getByRole('status').filter({ hasText: 'đang chờ xác nhận lưu' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Mở đúng ngữ cảnh để thử lưu lại' })).toHaveAttribute('href', /personalPathRevision=1/);
    const retainedRevisions = await page.evaluate((key) => {
      const raw = sessionStorage.getItem(key);
      return raw ? Object.values(JSON.parse(raw) as Record<string, { expectedPersonalPathRevision?: number }>).map(value => value.expectedPersonalPathRevision).sort() : [];
    }, draftKey);
    expect(retainedRevisions).toEqual([1]);

    await page.evaluate((url) => window.history.pushState({}, '', url), route(1));
    await expect(page).toHaveURL(new RegExp('personalPathRevision=1'));
    await expect(page.getByRole('radio').first()).toBeChecked();
    await expect(page.getByRole('status').filter({ hasText: 'đang chờ xác nhận lưu' })).toBeVisible();
  } finally {
    await cleanupIdentity(learner);
  }
});

test('committed Unit practice history stays visible after its exact personal-path Unit moves to a new revision', async ({ page, request }) => {
  test.setTimeout(120_000);
  const data = fixture();
  const learner = await registerLearner(request, 'unit-history-revision');
  try {
    const knowledge = await publicCatalog(request, data.catalogs.knowledge);
    const createdPlan = await api<any>(request, learner, 'post', '/learning/api/goal-plans', {
      catalogSelection: { catalogVersionId: data.catalogs.knowledge.versionId, ...knowledge.version.selection },
      expectedActivePlanId: null,
      idempotencyKey: `unit-history-${learner.id}`,
    });
    expect(createdPlan.response.status()).toBe(201);
    const plan = createdPlan.body.data;
    const selected = plan.catalogSelection.modules
      .filter((module: any) => module.canStart)
      .flatMap((module: any) => module.references.map((reference: any) => ({ module, reference })))
      .find(({ reference }: any) => Object.values(data.javaPack.unitIds).includes(reference.unitId));
    expect(selected).toBeTruthy();
    const referenceOptions = plan.catalogSelection.modules
      .filter((module: any) => module.canStart)
      .flatMap((module: any) => module.references.map((reference: any) => ({ module, reference })))
      .filter(({ reference }: any) => reference.unitId !== selected!.reference.unitId);
    expect(referenceOptions.length).toBeGreaterThan(0);
    const second = referenceOptions[0]!;

    const unitId = selected!.reference.unitId as string;
    const unitResponse = await request.get(`${gateway}/course/api/public/learning-units/${encodeURIComponent(unitId)}`);
    expect(unitResponse.status()).toBe(200);
    const unit = (await unitResponse.json()).data;
    const practice = unit.practiceItems?.[0];
    expect(practice?.choices?.length).toBeGreaterThanOrEqual(2);

    const pathItems = [selected!, second].map(({ module, reference }: any, index: number) => ({
      itemId: `unit-history-check-${index + 1}`,
      kind: 'KNOWLEDGE',
      packVersionId: reference.packVersionId,
      unitId: reference.unitId,
      unitKey: reference.unitKey,
      sourceCatalogVersionId: data.catalogs.knowledge.versionId,
      sourceModuleKey: module.key,
    }));
    const initialPath = await api<any>(request, learner, 'put', `/learning/api/goal-plans/${plan.id}/personal-path`, {
      commandId: randomUUID(),
      expectedActivePlanId: plan.id,
      expectedRevision: 0,
      title: 'Practice history revision check',
      items: pathItems,
    });
    expect(initialPath.response.status()).toBe(200);
    expect(initialPath.body.data.revision).toBe(1);

    const response = practice.choices[0].key as string;
    const graded = await request.post(`${gateway}/course/api/public/learning-units/${encodeURIComponent(unitId)}/practice/${encodeURIComponent(practice.key)}/answer`, {
      data: { itemKey: practice.key, answer: response },
    });
    expect(graded.status()).toBe(200);
    const grade = (await graded.json()).data;
    const recorded = await api<any>(request, learner, 'post', '/learning/api/foundation/practice-attempts', {
      goalPlanId: plan.id,
      expectedPersonalPathRevision: 1,
      packVersionId: unit.packVersionId,
      unitId,
      unitKey: unit.key,
      practiceKey: practice.key,
      response,
      selfReportedCorrect: grade.isCorrect,
      idempotencyKey: randomUUID(),
    });
    expect(recorded.response.status()).toBe(201);
    expect(recorded.body.data.personalPathRevision).toBe(1);
    const committedAttempts = await api<any>(request, learner, 'get', `/learning/api/foundation/practice-attempts?${new URLSearchParams({ packVersionId: unit.packVersionId, unitKey: unit.key, goalPlanId: plan.id })}`);
    expect(committedAttempts.response.status()).toBe(200);
    expect(committedAttempts.body.data).toContainEqual(expect.objectContaining({ id: recorded.body.data.id, personalPathRevision: 1 }));

    await page.goto('/login');
    await page.getByLabel('Email', { exact: true }).fill(learner.email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL(url => url.pathname.startsWith('/dashboard'), { timeout: 60_000 });

    const route = (revision: number) => `/learn/unit/${unitId}?goalPlanId=${plan.id}&personalPathRevision=${revision}&returnTo=%2Fdashboard%3Fresume%3Dgoal`;
    await page.goto(route(1));
    await expect(page.getByText(/Đã lưu lần gần nhất/)).toBeVisible();

    const reorderedPath = await api<any>(request, learner, 'put', `/learning/api/goal-plans/${plan.id}/personal-path`, {
      commandId: randomUUID(),
      expectedActivePlanId: plan.id,
      expectedRevision: 1,
      title: 'Practice history revision check',
      items: [...pathItems].reverse(),
    });
    expect(reorderedPath.response.status()).toBe(200);
    expect(reorderedPath.body.data.revision).toBe(2);

    const ownerPath = await api<any>(request, learner, 'get', `/learning/api/goal-plans/${plan.id}/personal-path`);
    expect(ownerPath.response.status()).toBe(200);
    const nextItem = ownerPath.body.data.items.find((item: any) => item.itemId === ownerPath.body.data.nextAction.itemId);
    expect(nextItem?.kind).toBe('KNOWLEDGE');

    await page.goto(route(2));
    await expect(page.getByText(/Đã lưu lần gần nhất.*bản 1/)).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Bước tiếp theo trong lộ trình đã lưu', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Tiếp tục khám phá', exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Thử kiểm chứng rồi chọn bước tiếp theo', exact: true })).toHaveCount(0);
    const nextLinkName = nextItem.unitId === unitId ? 'Đọc lại Unit trong lộ trình' : 'Mở Unit tiếp theo';
    const nextLink = page.getByRole('link', { name: nextLinkName, exact: true });
    await expect(nextLink).toHaveAttribute('href', new RegExp(`${nextItem.unitId}.*goalPlanId=${plan.id}.*personalPathRevision=2`));
    await expect(page.getByRole('link', { name: 'Chọn phần tiếp theo', exact: true })).toHaveAttribute('href', '/dashboard?resume=goal');
  } finally {
    await page.context().clearCookies();
    await cleanupIdentity(learner);
  }
});

test('Admin Foundation StudyGuide create, edit and reload retains its saved content', async ({ page }) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(8_000);
  page.setDefaultNavigationTimeout(15_000);
  let packKey: string | undefined;
  let courseDb: Awaited<ReturnType<typeof ownerDb>> | undefined;
  try {
    await page.goto('/login');
    await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_ADMIN_EMAIL!);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL(url => url.pathname.startsWith('/admin'), { timeout: 60_000 });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/admin/learning-foundation');
    await expect(page.getByRole('heading', { name: 'Nền tảng học tập', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Tạo nội dung Foundation', exact: true }).click();
    packKey = await page.getByLabel('Pack key', { exact: true }).inputValue();
    expect(packKey).toMatch(/^FOUNDATION_[A-F0-9]{10}$/);
    courseDb = await ownerDb('course');
    const readStoredCoreIdeas = async () => {
      const result = await courseDb!.query<{ coreIdeas: string[] | null }>(
        `SELECT u.study_guide -> 'coreIdeas' AS "coreIdeas"
         FROM learning_units u
         JOIN goal_learning_pack_versions v ON v.id = u.pack_version_id
         JOIN goal_learning_packs p ON p.id = v.pack_id
         WHERE p.key = $1
         LIMIT 1`,
        [packKey],
      );
      return result.rows[0]?.coreIdeas ?? null;
    };
    const title = 'Technical StudyGuide persistence check';
    await page.getByLabel('Tiêu đề', { exact: true }).fill(title);
    await page.getByLabel('Mô tả', { exact: true }).fill('Development-only Foundation draft used to verify StudyGuide editor persistence.');
    await page.getByRole('textbox', { name: 'Change summary', exact: true }).fill('Verify StudyGuide editor create, edit and reload.');
    await page.getByRole('button', { name: 'Thêm unit', exact: true }).click();
    await expect(page.getByPlaceholder('Ví dụ: Khi nào nên thử lại request?')).toBeVisible({ timeout: 5_000 });

    await page.getByPlaceholder('Ví dụ: Khi nào nên thử lại request?').fill('StudyGuide persistence boundary');
    await page.getByRole('button', { name: 'Lưu draft', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByText('Unit 1: mở Ánh xạ kỹ thuật và nhập Concept key (ít nhất 2 ký tự).', { exact: true })).toBeVisible();
    const conceptKey = page.getByLabel('Concept key (bắt buộc)', { exact: true });
    await expect(conceptKey).toBeFocused();
    await page.keyboard.type('study-guide.persistence');
    await expect(conceptKey).toHaveValue('study-guide.persistence');
    await page.getByPlaceholder('Giải thích ý chính và điều người đọc sẽ hiểu.').fill('This technical scenario checks that Admin-authored StudyGuide content remains attached to the exact Foundation draft revision.');
    await page.getByPlaceholder('Mô hình tư duy giúp người đọc hiểu chủ đề.').fill('Persist authored study material in the owner revision and confirm it through a fresh read after reload.');
    await page.getByPlaceholder('Mỗi dòng một ví dụ').fill('A draft saved through the Admin editor can be reopened with its StudyGuide intact.');
    await page.getByPlaceholder('Mỗi dòng một trường hợp không áp dụng').fill('Do not treat a local editor state as persisted content.');
    await page.getByPlaceholder('Mỗi dòng một hiểu lầm').fill('Seeing a field before navigation does not prove it was saved.');
    await page.getByPlaceholder('Mỗi dòng một đánh đổi').fill('An owner readback verifies persistence at the cost of one reload.');
    await page.getByPlaceholder('Mỗi dòng một câu hỏi/cách kiểm tra').fill('Reopen the saved revision and compare its authored fields.');
    const guideRegion = page.getByRole('region', { name: 'Hướng dẫn học tập cho unit 1' });
    await guideRegion.getByRole('button', { name: 'Tạo hướng dẫn', exact: true }).click();
    const originalCoreIdeas = 'Reliable StudyGuide field survives an Admin draft reload.';
    await page.getByPlaceholder('Mỗi dòng một ý chính được giải thích trong bài').fill([
      originalCoreIdeas,
      'Use owner readback to validate saved content.',
      'Keep StudyGuide data in the versioned Unit.',
      'Reopen drafts before making the next edit.',
    ].join('\n'));
    await page.getByPlaceholder('Mỗi dòng một câu hỏi giúp người học tự kiểm tra cách hiểu').fill('Which read proves this guide belongs to the saved revision?');
    await page.getByPlaceholder('Giải thích khi bài có ít hơn 5 hoặc nhiều hơn 10 câu tự kiểm tra.').fill('This small development draft omits quiz items because its purpose is to exercise StudyGuide persistence.');
    await page.getByRole('button', { name: 'Thêm nguồn', exact: true }).last().click();
    await page.getByLabel('Tên nguồn', { exact: true }).last().fill('NexEdu StudyGuide persistence fixture');
    await page.getByLabel('URI nguồn', { exact: true }).last().fill('https://example.org/nexedu-studyguide-persistence');
    await page.getByLabel('Version nguồn', { exact: true }).last().fill('development-fixture-v1');

    const mainWidth = await page.locator('main').evaluate(element => ({ clientWidth: element.clientWidth, scrollWidth: element.scrollWidth }));
    expect(mainWidth.scrollWidth).toBeLessThanOrEqual(mainWidth.clientWidth);
    const accessibility = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(accessibility.violations
      .filter(violation => violation.impact === 'serious' || violation.impact === 'critical')
      .map(violation => ({ id: violation.id, impact: violation.impact, targets: violation.nodes.map(node => ({ target: node.target, failureSummary: node.failureSummary })) })))
      .toEqual([]);

    await page.getByRole('button', { name: 'Lưu draft', exact: true }).click();
    await expect(page.getByText(`Biên tập ${packKey} · v1`, { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect.poll(readStoredCoreIdeas, { timeout: 30_000, intervals: [500, 1_000, 2_000] }).toEqual([
      originalCoreIdeas,
      'Use owner readback to validate saved content.',
      'Keep StudyGuide data in the versioned Unit.',
      'Reopen drafts before making the next edit.',
    ]);

    await page.reload();
    const packRow = page.locator('section').filter({ hasText: `${packKey} · 1 phiên bản · Owner NEXEDU Foundation` });
    await expect(packRow.getByRole('button', { name: 'Sửa draft', exact: true })).toBeVisible();
    await packRow.getByRole('button', { name: 'Sửa draft', exact: true }).click();
    const persistedCoreIdeas = page.getByPlaceholder('Mỗi dòng một ý chính được giải thích trong bài');
    await expect(persistedCoreIdeas).toHaveValue(new RegExp(originalCoreIdeas));
    const updatedCoreIdea = 'Edited StudyGuide field survives a second owner readback.';
    await persistedCoreIdeas.fill([
      updatedCoreIdea,
      'Use owner readback to validate saved content.',
      'Keep StudyGuide data in the versioned Unit.',
      'Reopen drafts before making the next edit.',
    ].join('\n'));
    await page.getByRole('button', { name: 'Lưu draft', exact: true }).click();
    await expect.poll(readStoredCoreIdeas, { timeout: 30_000, intervals: [500, 1_000, 2_000] }).toEqual([
      updatedCoreIdea,
      'Use owner readback to validate saved content.',
      'Keep StudyGuide data in the versioned Unit.',
      'Reopen drafts before making the next edit.',
    ]);
    await page.reload();
    const updatedPackRow = page.locator('section').filter({ hasText: `${packKey} · 1 phiên bản · Owner NEXEDU Foundation` });
    await updatedPackRow.getByRole('button', { name: 'Sửa draft', exact: true }).click();
    await expect(page.getByPlaceholder('Mỗi dòng một ý chính được giải thích trong bài')).toHaveValue(new RegExp(updatedCoreIdea));
  } finally {
    if (packKey) {
      const course = courseDb ?? await ownerDb('course');
      try {
        const versions = await course.query<{ id: string; packId: string; status: string }>(
          'SELECT v.id, v.pack_id AS "packId", v.status FROM goal_learning_pack_versions v JOIN goal_learning_packs p ON p.id = v.pack_id WHERE p.key = $1',
          [packKey],
        );
        for (const version of versions.rows) {
          await course.query('DELETE FROM goal_learning_pack_versions WHERE id = $1 AND pack_id = $2 AND status = \'DRAFT\'', [version.id, version.packId]);
        }
        await course.query('DELETE FROM goal_learning_packs p WHERE p.key = $1 AND NOT EXISTS (SELECT 1 FROM goal_learning_pack_versions v WHERE v.pack_id = p.id)', [packKey]);
      } finally {
        await course.end();
        courseDb = undefined;
      }
    } else if (courseDb) {
      await courseDb.end();
    }
    await page.context().clearCookies();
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
      fullName: `NEXEDU technical ${learner.id}`, phone: '0000000000', expertise: 'Technical development scenario',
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
