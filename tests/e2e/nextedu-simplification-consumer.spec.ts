import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import pg from 'pg';

const gateway = process.env.GATEWAY_URL || process.env.KONG_BASE_URL || 'http://localhost:8000';
const fixturePath = resolve('scripts/fixtures/nextedu-simplification-local.json');
const scenarioPassword = process.env.E2E_PASSWORD;

type CatalogCheckpoint = { key: string; versionId: string; version: number };
type CourseCheckpoint = {
  id: string;
  slug: string;
  versionId: string;
  lessonId: string;
  mediaAssetId: string;
  resourceAssetId: string;
  legacy?: { learnerId: string; enrollmentId: string; versionId: string; lessonId: string; resourceAssetId: string };
};
type SimplificationFixture = {
  schemaVersion: 1;
  catalogs: { knowledge: CatalogCheckpoint; interview: CatalogCheckpoint };
  courses: { free: CourseCheckpoint };
};
type ApiBody<T> = { success: boolean; code: number; message: string; data: T; trace_id: string };
type ScenarioLearner = { id: string; email: string };

test.use({ trace: 'off', video: 'off', screenshot: 'off' });
test.beforeEach(() => {
  test.skip(process.env.E2E_SKIP_SEED !== 'true', 'Run this consumer suite with E2E_SKIP_SEED=true.');
});

function fixture(): SimplificationFixture {
  const parsed = JSON.parse(readFileSync(fixturePath, 'utf8')) as SimplificationFixture;
  if (parsed.schemaVersion !== 1 || !parsed.catalogs?.knowledge?.key || !parsed.catalogs.knowledge.versionId
    || !parsed.catalogs?.interview?.key || !parsed.catalogs.interview.versionId
    || !parsed.courses?.free?.id || !parsed.courses.free.slug || !parsed.courses.free.versionId
    || !parsed.courses.free.lessonId || !parsed.courses.free.mediaAssetId || !parsed.courses.free.resourceAssetId) {
    throw new Error(`The development consumer checkpoint is incomplete: ${fixturePath}`);
  }
  return parsed;
}

async function registerScenarioLearner(request: APIRequestContext, label: string): Promise<ScenarioLearner> {
  expect(scenarioPassword, 'E2E_PASSWORD must be configured for bounded development identities').toBeTruthy();
  const email = `nextedu-consumer-${label}-${randomUUID()}@nexedu.test`;
  const registered = await request.post(`${gateway}/auth/register`, {
    data: { email, password: scenarioPassword, name: `NEXT Edu consumer ${label}`, accountType: 'LEARNER' },
  });
  expect(registered.status()).toBe(201);

  const login = await request.post(`${gateway}/auth/login`, { data: { email, password: scenarioPassword } });
  expect(login.status()).toBe(200);
  const body = (await login.json()).data;
  return { id: body.user.id as string, email };
}

async function loginInBrowser(page: Page, learner: ScenarioLearner, returnTo: string) {
  await page.goto(`/login?returnTo=${encodeURIComponent(returnTo)}`);
  await page.getByLabel('Email', { exact: true }).fill(learner.email);
  await page.getByLabel(/Mật khẩu/i).fill(scenarioPassword!);
  await page.getByRole('button', { name: /Đăng nhập/i }).click();
  await page.waitForURL((url) => url.pathname === new URL(returnTo, 'http://localhost').pathname, { timeout: 60_000 });
}

async function accessToken(page: Page): Promise<string> {
  const cookie = (await page.context().cookies()).find((item) => item.name === 'accessToken');
  expect(cookie?.value, 'Browser login should retain the authenticated learner session').toBeTruthy();
  return cookie!.value;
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

async function cleanupScenarioLearner(learner: ScenarioLearner) {
  const learning = await ownerDb('learning');
  try {
    await learning.query('DELETE FROM learning_journey_events WHERE user_id = $1', [learner.id]);
    await learning.query('DELETE FROM foundation_practice_attempts WHERE user_id = $1', [learner.id]);
    await learning.query('DELETE FROM goal_plans WHERE user_id = $1', [learner.id]);
    await learning.query('DELETE FROM lesson_progress WHERE user_id = $1', [learner.id]);
    await learning.query('DELETE FROM enrollments WHERE user_id = $1', [learner.id]);
    await learning.query("DELETE FROM outbox_events WHERE event_key = $1 OR payload->>'user_id' = $1", [learner.id]);
  } finally {
    await learning.end();
  }

  const auth = await ownerDb('auth');
  try {
    await auth.query('DELETE FROM audit_logs WHERE actor_id = $1', [learner.id]);
    await auth.query('DELETE FROM users WHERE id = $1', [learner.id]);
  } finally {
    await auth.end();
  }

  const notifications = await ownerDb('notification');
  try {
    await notifications.query('DELETE FROM notifications WHERE user_id = $1', [learner.id]);
  } finally {
    await notifications.end();
  }
}

async function authenticatedGet<T>(page: Page, token: string, path: string) {
  const response = await page.request.get(`${gateway}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  return { response, body: await response.json() as ApiBody<T> };
}

async function publicCatalog(request: APIRequestContext, checkpoint: CatalogCheckpoint) {
  const response = await request.get(
    `${gateway}/course/api/public/learning-paths/${encodeURIComponent(checkpoint.key)}?version=${checkpoint.version}`,
  );
  expect(response.status()).toBe(200);
  const result = (await response.json()) as ApiBody<any>;
  expect(result.data.version).toMatchObject({ id: checkpoint.versionId, version: checkpoint.version });
  return result.data as { key: string; version: any };
}

test('free video consumer keeps the published pin, resource access, completion and no-certificate policy', async ({ page, context, request }) => {
  test.setTimeout(150_000);
  const data = fixture();
  const course = data.courses.free;
  const learner = await registerScenarioLearner(request, 'free-course');
  let resourceTab: Page | undefined;

  try {
    await page.setViewportSize({ width: 390, height: 844 });
    const destination = `/courses/${course.slug}`;
    await loginInBrowser(page, learner, destination);

    const publicCourse = await page.request.get(`${gateway}/course/api/courses/${encodeURIComponent(course.slug)}`);
    expect(publicCourse.status()).toBe(200);
    const currentCourse = (await publicCourse.json()).data;
    expect(currentCourse.activeVersionId).toBe(course.versionId);
    expect(currentCourse.completionPolicy).toMatchObject({
      completionMode: 'CONTENT_ONLY',
      certificateEligible: false,
      requiredAssessmentKeys: [],
    });
    expect(currentCourse.creatorContent.resources).toHaveLength(1);
    expect(currentCourse.creatorContent.resources[0]).toMatchObject({ kind: 'FILE' });
    expect(currentCourse.creatorContent.resources[0].mediaAssetId).toBeUndefined();

    await expect(page.getByRole('button', { name: 'Đăng ký miễn phí', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Đăng ký miễn phí', exact: true }).click();
    await page.waitForURL((url) => url.pathname === `/learn/${course.id}/lesson/${course.lessonId}`, { timeout: 60_000 });
    const lessonUrl = page.url();
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Kinh nghiệm và tài liệu', exact: true })).toBeVisible();
    await expect(page.getByText(`Nội dung được ghim theo phiên bản nội dung ${currentCourse.activeVersionNumber}`, { exact: false })).toBeVisible();
    await expect(page.getByText(/Phiên bản này không cấp chứng chỉ/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    const token = await accessToken(page);
    const status = await authenticatedGet<any>(page, token, `/learning/api/courses/${course.id}/enrollment-status`);
    expect(status.response.status()).toBe(200);
    expect(status.body.data).toMatchObject({ status: 'ACTIVE', enrolled: true, courseVersionId: course.versionId });
    const learnData = await authenticatedGet<any>(page, token, `/learning/api/learn/${course.id}`);
    expect(learnData.response.status()).toBe(200);
    expect(learnData.body.data.course.courseVersionId).toBe(course.versionId);
    expect(learnData.body.data.course.creatorContent.resources.map((resource: any) => resource.mediaAssetId)).toContain(course.resourceAssetId);
    const pinnedLesson = learnData.body.data.chapters.flatMap((chapter: any) => chapter.lessons)
      .find((lesson: any) => lesson.id === course.lessonId);
    expect(pinnedLesson.mediaAssetId).toBe(course.mediaAssetId);

    resourceTab = await context.newPage();
    await resourceTab.setViewportSize({ width: 390, height: 844 });
    await resourceTab.goto(lessonUrl);
    await expect(resourceTab.getByRole('heading', { name: 'Kinh nghiệm và tài liệu', exact: true })).toBeVisible();
    const resourcePath = `/api/media/${course.resourceAssetId}/content`;
    await resourceTab.route(`**${resourcePath}`, (route) => route.fulfill({
      status: 503, contentType: 'application/json', body: JSON.stringify({ success: false, code: 503, data: null }),
    }));
    await resourceTab.getByRole('button', { name: 'Tải tệp', exact: true }).click();
    await expect(resourceTab.getByRole('alert').filter({ hasText: 'Không mở được tệp' })).toBeVisible();
    await expect(resourceTab).toHaveURL(lessonUrl);
    await resourceTab.unroute(`**${resourcePath}`);
    const resourceResponse = resourceTab.waitForResponse((response) => {
      return new URL(response.url()).pathname === resourcePath;
    }, { timeout: 30_000 });
    await resourceTab.getByRole('button', { name: 'Tải tệp', exact: true }).click();
    const deliveredResource = await resourceResponse;
    expect(deliveredResource.status()).toBe(200);
    expect(deliveredResource.headers()['content-type']).toContain('application/pdf');
    const resourceBytes = await deliveredResource.body();
    expect(resourceBytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    await resourceTab.close();
    resourceTab = undefined;

    const video = page.locator('video').first();
    await expect(video).toBeAttached();
    await expect.poll(() => video.evaluate((element) => (element as HTMLVideoElement).duration), { timeout: 30_000 }).toBeGreaterThan(0);
    const encodedDuration = await video.evaluate((element) => (element as HTMLVideoElement).duration);
    expect(Math.abs(encodedDuration - 33.75)).toBeLessThan(0.5);
    // Start actual native playback from the focused video control without changing currentTime.
    await video.focus();
    await page.keyboard.press('Space');
    await expect.poll(() => video.evaluate((element) => (element as HTMLVideoElement).paused)).toBe(false);
    await expect.poll(() => video.evaluate((element) => (element as HTMLVideoElement).currentTime), {
      timeout: 60_000,
      intervals: [500, 1_000],
    }).toBeGreaterThanOrEqual(encodedDuration * 0.82);
    const complete = page.getByRole('button', { name: 'Đánh dấu hoàn thành bài học', exact: true });
    await expect(complete).toBeEnabled();
    await complete.click();
    await expect(page.getByText(/Bạn đã hoàn thành khóa học|Bạn đã hoàn thành bài học này|Bạn đã xem xong nội dung trong phiên bản này/)).toBeVisible({ timeout: 30_000 });

    await page.keyboard.press('?');
    await expect(page.getByRole('dialog', { name: 'Phím tắt' })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Phím tắt' })).toHaveCount(0);

    const progress = await authenticatedGet<any>(page, token, `/learning/api/courses/${course.id}/progress`);
    expect(progress.response.status()).toBe(200);
    const lessonProgress = progress.body.data.lessons.find((item: any) => item.lessonId === course.lessonId);
    expect(lessonProgress).toMatchObject({ isCompleted: true, source: 'VERSIONED_EVIDENCE' });
    expect(lessonProgress.lastWatched).toBeGreaterThanOrEqual(Math.floor(encodedDuration * 0.8));
    expect(progress.body.data.completionDecision?.outcome).toBe('COMPLETED');
    const certificates = await authenticatedGet<any[]>(page, token, '/learning/api/certificates');
    expect(certificates.response.status()).toBe(200);
    expect(certificates.body.data.some((certificate) => certificate.courseId === course.id)).toBe(false);

    await page.goto('/dashboard/overview');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`/learn/${course.id}/lesson/${course.lessonId}`));
    await page.goForward();
    await expect(page).toHaveURL(/\/dashboard\/overview$/);

    await page.getByRole('button', { name: 'Mở menu dashboard', exact: true }).click();
    await page.getByRole('button', { name: 'Về trang chủ', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/');
    await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('button', { name: 'Mở menu điều hướng', exact: true })).toBeFocused();
    await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
    await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/login', { timeout: 30_000 });
    await page.goto('/dashboard/overview');
    await page.waitForURL((url) => url.pathname === '/login', { timeout: 30_000 });
  } finally {
    await resourceTab?.close().catch(() => undefined);
    await cleanupScenarioLearner(learner);
  }
});

test('saved learning path survives refresh, history resume, dashboard navigation and a second tab', async ({ page, context, request }) => {
  test.setTimeout(150_000);
  const data = fixture();
  const learner = await registerScenarioLearner(request, 'learning-path');
  let dashboardTab: Page | undefined;

  try {
    await page.setViewportSize({ width: 390, height: 844 });
    const knowledge = await publicCatalog(request, data.catalogs.knowledge);
    const interview = await publicCatalog(request, data.catalogs.interview);
    expect(knowledge.version.selection).toMatchObject({ mode: 'KNOWLEDGE', topicKey: expect.any(String) });
    expect(interview.version.selection).toMatchObject({ mode: 'INTERVIEW', roleKey: expect.any(String) });

    const pathUrl = `/learning-packs/${encodeURIComponent(data.catalogs.knowledge.key)}?catalogVersion=${knowledge.version.version}&mode=KNOWLEDGE&topic=${encodeURIComponent(knowledge.version.selection.topicKey)}`;
    await loginInBrowser(page, learner, pathUrl);
    const saveFirst = page.getByRole('button', { name: 'Lưu lộ trình', exact: true });
    const ownerLoadError = page.getByRole('status').filter({
      hasText: /Chưa kết nối được dịch vụ học tập|Chưa tải được lộ trình đã lưu|Service temporarily unavailable|Authentication temporarily unavailable|Session expired|signed-in account changed/i,
    });
    await expect.poll(async () => (await saveFirst.isVisible().catch(() => false)) || (await ownerLoadError.isVisible().catch(() => false)), {
      timeout: 30_000,
      message: 'Wait for the saved-plan form or a visible learning-owner error',
    }).toBe(true);
    await expect(ownerLoadError, 'Learning owner must load before changing the saved path').toBeHidden();
    await expect(saveFirst).toBeVisible();
    await expect(page.getByText('Chọn lộ trình học', { exact: true })).toBeVisible({ timeout: 30_000 });
    const focusInput = page.getByLabel(/Trọng tâm \(không bắt buộc\)/).last();
    await focusInput.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.type('timeout-outcome');
    await saveFirst.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Chọn lộ trình khác', exact: true })).toBeVisible({ timeout: 30_000 });

    const token = await accessToken(page);
    const firstPlanResult = await authenticatedGet<any>(page, token, '/learning/api/goal-plans/current');
    expect(firstPlanResult.response.status()).toBe(200);
    const firstPlan = firstPlanResult.body.data;
    expect(firstPlan.catalogSelection).toMatchObject({
      catalogVersionId: data.catalogs.knowledge.versionId,
      mode: 'KNOWLEDGE',
      topicKey: knowledge.version.selection.topicKey,
      focus: 'timeout-outcome',
    });
    await page.reload();
    await expect(page.getByRole('button', { name: 'Chọn lộ trình khác', exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('Trọng tâm đã chọn: timeout-outcome', { exact: true })).toBeVisible();

    dashboardTab = await context.newPage();
    await dashboardTab.setViewportSize({ width: 390, height: 844 });
    await dashboardTab.goto('/dashboard/overview');
    await expect(dashboardTab.getByRole('heading', { name: 'Đang học', exact: true })).toBeVisible({ timeout: 30_000 });
    const knowledgeTitle = knowledge.version.titleVi || knowledge.version.title;
    await expect(dashboardTab.getByText(knowledgeTitle, { exact: false })).toBeVisible();

    await page.getByRole('button', { name: 'Chọn lộ trình khác', exact: true }).click();
    await page.getByRole('button', { name: /Luyện phỏng vấn/ }).click();
    const roleSelect = page.getByRole('combobox', { name: 'Vai trò', exact: true });
    await expect(roleSelect).toBeVisible();
    await roleSelect.selectOption(interview.version.selection.roleKey, { timeout: 10_000 });
    await expect(roleSelect).toHaveValue(interview.version.selection.roleKey, { timeout: 10_000 });
    const versionSelect = page.getByLabel('Lộ trình', { exact: true });
    if (await versionSelect.count()) await versionSelect.selectOption(data.catalogs.interview.versionId);
    const secondFocus = page.getByLabel(/Trọng tâm \(không bắt buộc\)/).last();
    await secondFocus.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.type('idempotent-reconciliation');
    await page.getByRole('button', { name: 'Xác nhận đổi lộ trình', exact: true }).click();

    await expect.poll(async () => {
      const current = await authenticatedGet<any>(page, token, '/learning/api/goal-plans/current');
      return current.response.status() === 200 ? current.body.data?.catalogSelection : null;
    }, { timeout: 30_000, message: 'Wait for the learning owner to persist the selected Interview path' }).toMatchObject({
      catalogVersionId: data.catalogs.interview.versionId,
      mode: 'INTERVIEW',
      focus: 'idempotent-reconciliation',
    });
    const secondPlanResult = await authenticatedGet<any>(page, token, '/learning/api/goal-plans/current');
    expect(secondPlanResult.response.status()).toBe(200);
    expect(secondPlanResult.body.data.id).not.toBe(firstPlan.id);
    expect(secondPlanResult.body.data.catalogSelection).toMatchObject({
      catalogVersionId: data.catalogs.interview.versionId,
      mode: 'INTERVIEW',
      roleKey: interview.version.selection.roleKey,
      focus: 'idempotent-reconciliation',
    });
    await expect(roleSelect).toHaveValue(interview.version.selection.roleKey);
    await expect(secondFocus).toHaveValue('idempotent-reconciliation');
    await dashboardTab.reload();
    await expect(dashboardTab.getByText(interview.version.titleVi || interview.version.title, { exact: false })).toBeVisible({ timeout: 30_000 });

    const history = page.locator('details').filter({ hasText: 'Lịch sử lộ trình' });
    await history.locator('summary').click();
    await expect(history.getByText(`${knowledgeTitle} · Học và ôn kiến thức · trọng tâm timeout-outcome`, { exact: true })).toBeVisible();
    const resume = history.getByRole('button', { name: 'Tiếp tục lộ trình này', exact: true });
    await expect(resume).toBeVisible();
    await resume.click();
    await expect(page.getByRole('button', { name: 'Chọn lộ trình khác', exact: true })).toBeVisible({ timeout: 30_000 });

    const resumedPlanResult = await authenticatedGet<any>(page, token, '/learning/api/goal-plans/current');
    expect(resumedPlanResult.body.data.id).toBe(firstPlan.id);
    expect(resumedPlanResult.body.data.catalogSelection.focus).toBe('timeout-outcome');
    await dashboardTab.reload();
    await expect(dashboardTab.getByText(knowledgeTitle, { exact: false })).toBeVisible({ timeout: 30_000 });

    await page.goto('/dashboard/overview');
    await expect(page.getByRole('heading', { name: 'Đang học', exact: true })).toBeVisible();
    await page.goto('/learning-packs');
    await expect(page.getByRole('button', { name: 'Chọn lộ trình khác', exact: true })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/dashboard\/overview$/);
    await expect(page.getByText(knowledgeTitle, { exact: false })).toBeVisible();
    await page.goForward();
    await expect(page).toHaveURL(/\/learning-packs$/);

    await page.goto(pathUrl);
    await expect(page.getByText('Trọng tâm đã chọn: timeout-outcome', { exact: true })).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
    await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/login', { timeout: 30_000 });
    await page.goto(pathUrl);
    await expect(page.getByRole('link', { name: 'Đăng nhập để lưu', exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('Trọng tâm đã chọn: timeout-outcome', { exact: true })).toHaveCount(0);
    await dashboardTab.goto('/dashboard/overview');
    await dashboardTab.waitForURL((url) => url.pathname === '/login', { timeout: 30_000 });
  } finally {
    await dashboardTab?.close().catch(() => undefined);
    await cleanupScenarioLearner(learner);
  }
});
