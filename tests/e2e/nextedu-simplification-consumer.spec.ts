import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { buildLearningUnitHref } from '../../apps/web-client/src/lib/learning/goal-journey';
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
  courses: { free: CourseCheckpoint; paid: CourseCheckpoint };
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
    || !parsed.courses.free.lessonId || !parsed.courses.free.mediaAssetId || !parsed.courses.free.resourceAssetId
    || !parsed.courses?.paid?.id || !parsed.courses.paid.slug || !parsed.courses.paid.versionId
    || !parsed.courses.paid.lessonId || !parsed.courses.paid.mediaAssetId || !parsed.courses.paid.resourceAssetId) {
    throw new Error(`The development consumer checkpoint is incomplete: ${fixturePath}`);
  }
  return parsed;
}

async function registerScenarioLearner(request: APIRequestContext, label: string): Promise<ScenarioLearner> {
  expect(scenarioPassword, 'E2E_PASSWORD must be configured for bounded development identities').toBeTruthy();
  const email = `nextedu-consumer-${label}-${randomUUID()}@nexedu.test`;
  await createDevelopmentSession({ email, password: scenarioPassword, name: `NEXEDU consumer ${label}`, accountType: 'LEARNER' }, gateway);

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

test('Goal/Pack creation is retired while the legacy paths alias preserves catalog context', async ({ page }) => {
  test.setTimeout(90_000);
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => {
    pageErrors.push(error.message);
  });
  await loginInBrowser(page, { id: '', email: process.env.E2E_STUDENT_FREE_EMAIL || 'learner@nexedu.test' }, '/dashboard');
  const token = await accessToken(page);

  const retiredCreate = await page.request.post(`${gateway}/learning/api/goal-plans`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { goalId: 'FOUNDATION', topicKey: 'java', focus: 'retired-authoring-contract' },
  });
  expect(retiredCreate.status()).toBe(410);
  expect(await retiredCreate.json()).toMatchObject({ success: false, code: 410, message: 'LEGACY_AUTHORING_RETIRED', data: null });

  await page.goto('/my-roadmaps');
  await expect(page.getByRole('heading', { name: 'Lộ trình của tôi', exact: true })).toBeVisible();
  expect(pageErrors, 'direct authenticated navigation must not crash the client').toEqual([]);

  await page.goto('/dashboard/paths?mode=KNOWLEDGE&topic=java&role=frontend&focus=React%20basics&catalogVersion=3&focusModuleKey=react.basics&returnTo=%2Froadmaps%2Fjava');
  await expect.poll(() => new URL(page.url()).pathname).toBe('/learning-packs');
  const catalogUrl = new URL(page.url());
  expect(catalogUrl.searchParams.get('mode')).toBe('KNOWLEDGE');
  expect(catalogUrl.searchParams.get('topic')).toBe('java');
  expect(catalogUrl.searchParams.get('role')).toBe('frontend');
  expect(catalogUrl.searchParams.get('focus')).toBe('React basics');
  expect(catalogUrl.searchParams.get('catalogVersion')).toBe('3');
  expect(catalogUrl.searchParams.get('focusModuleKey')).toBe('react.basics');
  expect(catalogUrl.searchParams.get('returnTo')).toBe('/roadmaps/java');
  await expect(page.getByRole('heading', { name: 'Tra cứu lộ trình cũ', exact: true })).toBeVisible();
  expect(pageErrors, 'legacy route navigation must not crash the authenticated client').toEqual([]);
});
import { createDevelopmentSession } from '../../scripts/lib/development-identities.cjs';
