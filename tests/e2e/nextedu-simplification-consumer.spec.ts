import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { buildLearningUnitHref } from '../../apps/web-client/src/lib/goal-journey';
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
  const registered = await request.post(`${gateway}/auth/register`, {
    data: { email, password: scenarioPassword, name: `NEXEDU consumer ${label}`, accountType: 'LEARNER' },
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
  test.setTimeout(240_000);
  page.setDefaultTimeout(15_000);
  const data = fixture();
  const learner = await registerScenarioLearner(request, 'learning-path');
  let dashboardTab: Page | undefined;

  try {
    await page.setViewportSize({ width: 390, height: 844 });
    const knowledge = await publicCatalog(request, data.catalogs.knowledge);
    const interview = await publicCatalog(request, data.catalogs.interview);
    expect(knowledge.version.selection).toMatchObject({ mode: 'KNOWLEDGE', topicKey: expect.any(String) });
    expect(interview.version.selection).toMatchObject({ mode: 'INTERVIEW', roleKey: expect.any(String) });
    const knowledgeFocusModule = knowledge.version.sections.flatMap((section: any) => section.modules)
      .find((module: any) => module.canStart && module.references.length > 0);
    expect(knowledgeFocusModule, 'The published checkpoint needs an actionable Knowledge module').toBeTruthy();

    const pathUrl = `/learning-packs/${encodeURIComponent(data.catalogs.knowledge.key)}?catalogVersion=${knowledge.version.version}&mode=KNOWLEDGE&topic=${encodeURIComponent(knowledge.version.selection.topicKey)}&focusModuleKey=${encodeURIComponent(knowledgeFocusModule.key)}`;
    await loginInBrowser(page, learner, pathUrl);
    const legacyPathAlias = `/dashboard/paths?catalogVersion=${knowledge.version.version}&mode=KNOWLEDGE&topic=${encodeURIComponent(knowledge.version.selection.topicKey)}&focusModuleKey=${encodeURIComponent(knowledgeFocusModule.key)}`;
    await page.goto(legacyPathAlias);
    await expect(page).toHaveURL(new RegExp(`/learning-packs\\?.*catalogVersion=${knowledge.version.version}.*focusModuleKey=${encodeURIComponent(knowledgeFocusModule.key)}`));
    await page.goto(pathUrl);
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
    await expect(page.getByText(`Trọng tâm đã chọn: ${knowledgeFocusModule.title}`, { exact: true })).toBeVisible({ timeout: 30_000 });
    const focusInput = page.getByLabel(/Ghi chú trọng tâm \(không bắt buộc\)/).last();
    await focusInput.click();
    await page.keyboard.press('Control+A');
    await page.keyboard.type('timeout-outcome');
    await saveFirst.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: 'Chọn lộ trình khác', exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByLabel('Tên lộ trình', { exact: true }), 'The personal-path editor must load the saved goal before editing').toBeVisible({ timeout: 30_000 });

    const token = await accessToken(page);
    const firstPlanResult = await authenticatedGet<any>(page, token, '/learning/api/goal-plans/current');
    expect(firstPlanResult.response.status()).toBe(200);
    const firstPlan = firstPlanResult.body.data;
    expect(firstPlan.catalogSelection).toMatchObject({
      catalogVersionId: data.catalogs.knowledge.versionId,
      mode: 'KNOWLEDGE',
      topicKey: knowledge.version.selection.topicKey,
      focusModuleKey: knowledgeFocusModule.key,
      focus: 'timeout-outcome',
    });
    const catalogJourney = await authenticatedGet<any>(page, token, `/learning/api/learning-journey/current?goalPlanId=${firstPlan.id}`);
    expect(catalogJourney.response.status()).toBe(200);
    expect(catalogJourney.body.data.nextAction).toMatchObject({
      reasonCode: 'SELF_REPORTED_FOCUS', targetType: 'CATALOG_MODULE', targetId: knowledgeFocusModule.key,
    });

    const starterPersonalPath = await authenticatedGet<any>(page, token, `/learning/api/goal-plans/${firstPlan.id}/personal-path`);
    expect(starterPersonalPath.response.status()).toBe(200);
    const anchorKnowledge = starterPersonalPath.body.data.items.find((item: any) => item.kind === 'KNOWLEDGE' && item.sourceModuleKey === knowledgeFocusModule.key);
    expect(anchorKnowledge, 'The selected focus module must supply the Creator anchor Unit').toBeTruthy();

    const starterItems = starterPersonalPath.body.data.items;
    const crossingIndex = starterItems.findIndex((item: any, index: number, items: any[]) => index > 0
      && item.kind === 'KNOWLEDGE' && items[index - 1].kind === 'KNOWLEDGE'
      && (items[index - 1].sourceCatalogVersionId !== item.sourceCatalogVersionId || items[index - 1].sourceModuleKey !== item.sourceModuleKey));
    expect(crossingIndex, 'The development checkpoint needs adjacent Knowledge Units from different modules').toBeGreaterThanOrEqual(1);
    const movedKnowledge = starterItems[crossingIndex];
    const expectedKnowledgeOrder = [...starterItems];
    [expectedKnowledgeOrder[crossingIndex - 1], expectedKnowledgeOrder[crossingIndex]] = [expectedKnowledgeOrder[crossingIndex], expectedKnowledgeOrder[crossingIndex - 1]];
    const moveKnowledgeUp = page.getByRole('button', { name: `Di chuyển ${movedKnowledge.title} lên`, exact: true });
    await moveKnowledgeUp.focus();
    await page.keyboard.press('Enter');
    const visiblePositionNumbers = await page.locator('ol[aria-label="Thứ tự nội dung trong lộ trình"] > li > ol > li > span:first-child').allTextContents();
    expect(visiblePositionNumbers.map((value) => Number(value.trim()))).toEqual(expectedKnowledgeOrder.map((_item: any, index: number) => index + 1));

    const paidCourseResponse = await page.request.get(`${gateway}/course/api/courses/${encodeURIComponent(data.courses.paid.slug)}`);
    expect(paidCourseResponse.status()).toBe(200);
    const paidCourse = (await paidCourseResponse.json()).data;
    expect(paidCourse).toMatchObject({ id: data.courses.paid.id, activeVersionId: data.courses.paid.versionId });
    expect(paidCourse.creatorContent.resources.length).toBeGreaterThan(0);
    const paidResource = paidCourse.creatorContent.resources[0];
    const ordersBeforeCreator = await authenticatedGet<any[]>(page, token, '/payment/api/orders/my');
    expect(ordersBeforeCreator.response.status()).toBe(200);
    expect(ordersBeforeCreator.body.data.some((order) => order.courseId === data.courses.paid.id)).toBe(false);

    const pathTitle = 'Java timeout practice · Creator tùy chọn';
    await page.getByLabel('Tên lộ trình', { exact: true }).fill(pathTitle);
    await page.getByLabel('Tìm Course công khai', { exact: true }).fill(paidCourse.title);
    await page.getByRole('button', { name: 'Tìm', exact: true }).click();
    const creatorCourseSelect = page.getByLabel('Thêm Course Creator công khai', { exact: true });
    await expect(creatorCourseSelect.locator(`option[value="${data.courses.paid.id}"]`)).toHaveCount(1, { timeout: 30_000 });
    await creatorCourseSelect.selectOption(data.courses.paid.id);
    await page.getByRole('button', { name: 'Kiểm tra phiên bản', exact: true }).click();
    const creatorResourceSelect = page.getByLabel('Nội dung cần thêm', { exact: true });
    await expect(creatorResourceSelect.locator(`option[value="${paidResource.key}"]`)).toHaveCount(1, { timeout: 30_000 });
    await creatorResourceSelect.selectOption(paidResource.key);
    await page.getByLabel('Vị trí', { exact: true }).selectOption(anchorKnowledge.itemId);
    await page.getByRole('button', { name: 'Thêm Creator', exact: true }).click();
    await expect(page.getByText(paidResource.title, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Lưu lộ trình riêng', exact: true }).click();
    await expect(page.getByText('Đã lưu thay đổi', { exact: false })).toBeVisible({ timeout: 30_000 });

    const firstPersonalPath = await authenticatedGet<any>(page, token, `/learning/api/goal-plans/${firstPlan.id}/personal-path`);
    expect(firstPersonalPath.response.status()).toBe(200);
    expect(firstPersonalPath.body.data).toMatchObject({
      planId: firstPlan.id,
      revision: 1,
      snapshot: { title: pathTitle, mode: 'KNOWLEDGE', baseCatalogVersionId: data.catalogs.knowledge.versionId },
    });
    const displayedMovedKnowledge = firstPersonalPath.body.data.items.find((item: any) => item.itemId === movedKnowledge.itemId);
    expect(displayedMovedKnowledge).toMatchObject({ kind: 'KNOWLEDGE', itemId: movedKnowledge.itemId });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const personalPathA11y = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(personalPathA11y.violations.filter((violation) => violation.impact === 'critical' || violation.impact === 'serious').map((violation) => ({
      id: violation.id,
      nodes: violation.nodes.map((node) => ({ target: node.target, reason: node.failureSummary })),
    }))).toEqual([]);
    const savedCreatorItem = firstPersonalPath.body.data.snapshot.items.find((item: any) => item.kind === 'CREATOR');
    expect(savedCreatorItem).toMatchObject({
      courseId: data.courses.paid.id,
      courseVersionId: data.courses.paid.versionId,
      resourceKey: paidResource.key,
      attachedToItemId: anchorKnowledge.itemId,
    });
    const savedCreatorIndex = firstPersonalPath.body.data.snapshot.items.findIndex((item: any) => item.itemId === savedCreatorItem.itemId);
    const savedAnchorIndex = firstPersonalPath.body.data.snapshot.items.findIndex((item: any) => item.itemId === anchorKnowledge.itemId);
    expect(savedCreatorIndex).toBe(savedAnchorIndex + 1);
    expect(firstPersonalPath.body.data.snapshot.items.filter((item: any) => item.kind === 'KNOWLEDGE').map((item: any) => item.itemId))
      .toEqual(expectedKnowledgeOrder.map((item: any) => item.itemId));

    const movedUnitResponse = await page.request.get(`${gateway}/course/api/public/learning-units/${encodeURIComponent(movedKnowledge.unitId)}`);
    expect(movedUnitResponse.status()).toBe(200);
    const movedUnit = (await movedUnitResponse.json()).data;
    const practiceKey = movedUnit.practiceItems?.[0]?.key;
    expect(practiceKey, 'The selected Knowledge item needs a published self-check for remove/re-add continuity').toBeTruthy();
    const practiceIdempotencyKey = `personal-path-remove-readd:${learner.id}`;
    const focusedJourney = await authenticatedGet<any>(page, token, `/learning/api/learning-journey/current?goalPlanId=${firstPlan.id}`);
    expect(focusedJourney.response.status()).toBe(200);
    expect(focusedJourney.body.data.nextAction).toMatchObject({
      reasonCode: 'SELF_REPORTED_FOCUS', focus: knowledgeFocusModule.key,
    });
    expect(focusedJourney.body.data.items.find((item: any) => item.itemId === focusedJourney.body.data.nextAction.targetId))
      .toMatchObject({ kind: 'KNOWLEDGE', sourceModuleKey: knowledgeFocusModule.key });
    const practiceResponse = await page.request.post(`${gateway}/learning/api/foundation/practice-attempts`, {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        goalPlanId: firstPlan.id,
        expectedPersonalPathRevision: 1,
        packVersionId: movedKnowledge.packVersionId,
        unitId: movedKnowledge.unitId,
        unitKey: movedKnowledge.unitKey,
        practiceKey,
        response: 'Bounded development self-check before removing and re-adding this exact Unit.',
        selfReportedCorrect: false,
        idempotencyKey: practiceIdempotencyKey,
      },
    });
    expect(practiceResponse.status()).toBe(201);
    const practiceAttempt = (await practiceResponse.json()).data;
    expect(practiceAttempt).toMatchObject({
      goalPlanId: firstPlan.id,
      personalPathRevision: 1,
      kind: 'SELF_CHECK',
      authority: 'SELF_REPORTED',
      affectsMastery: false,
    });

    const creatorProjectionItem = firstPersonalPath.body.data.items.find((item: any) => item.itemId === savedCreatorItem.itemId);
    expect(creatorProjectionItem).toMatchObject({ kind: 'CREATOR', availability: 'AVAILABLE', access: 'LOCKED' });
    expect(creatorProjectionItem.publicCourseHref).toContain(`resourceVersionId=${data.courses.paid.versionId}`);
    expect(creatorProjectionItem.publicCourseHref).toContain(`resourceKey=${encodeURIComponent(paidResource.key)}`);
    const personalJourney = await authenticatedGet<any>(page, token, `/learning/api/learning-journey/current?goalPlanId=${firstPlan.id}`);
    expect(personalJourney.response.status()).toBe(200);
    expect(personalJourney.body.data.nextAction).toMatchObject({
      reasonCode: 'RESUME_UNFINISHED_ITEM', focus: knowledgeFocusModule.key, targetId: movedKnowledge.itemId,
    });
    expect(personalJourney.body.data.items.find((item: any) => item.itemId === personalJourney.body.data.nextAction.targetId))
      .toMatchObject({
        kind: 'KNOWLEDGE', sourceModuleKey: movedKnowledge.sourceModuleKey,
        selfPractice: { attempted: 1, needsRevisit: true, historyCount: 1 },
      });
    const ordersAfterCreator = await authenticatedGet<any[]>(page, token, '/payment/api/orders/my');
    expect(ordersAfterCreator.response.status()).toBe(200);
    expect(ordersAfterCreator.body.data.some((order) => order.courseId === data.courses.paid.id)).toBe(false);

    await page.reload();
    await expect(page.getByRole('button', { name: 'Chọn lộ trình khác', exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(`Trọng tâm đã chọn: ${knowledgeFocusModule.title}`, { exact: true })).toBeVisible();
    await expect(page.getByText(`${pathTitle} · bản 1`, { exact: true }).first()).toBeVisible();

    dashboardTab = await context.newPage();
    await dashboardTab.setViewportSize({ width: 390, height: 844 });
    await dashboardTab.goto(pathUrl);
    await expect(dashboardTab.getByLabel('Tên lộ trình', { exact: true })).toHaveValue(pathTitle, { timeout: 30_000 });
    const staleDraftTitle = `${pathTitle} · bản nháp tab hai`;
    await dashboardTab.getByLabel('Tên lộ trình', { exact: true }).fill(staleDraftTitle);

    await page.getByRole('button', { name: `Xóa ${displayedMovedKnowledge.title} khỏi lộ trình`, exact: true }).click();
    await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
    await expect(page.getByText('Đã lưu thay đổi', { exact: false })).toBeVisible({ timeout: 30_000 });
    const removedPath = await authenticatedGet<any>(page, token, `/learning/api/goal-plans/${firstPlan.id}/personal-path`);
    expect(removedPath.response.status()).toBe(200);
    expect(removedPath.body.data.revision).toBe(2);
    expect(removedPath.body.data.snapshot.items.some((item: any) => item.packVersionId === movedKnowledge.packVersionId && item.unitId === movedKnowledge.unitId))
      .toBe(false);
    const attemptAfterRemoval = await authenticatedGet<any[]>(page, token,
      `/learning/api/foundation/practice-attempts?goalPlanId=${encodeURIComponent(firstPlan.id)}&unitKey=${encodeURIComponent(movedKnowledge.unitKey)}`);
    expect(attemptAfterRemoval.response.status()).toBe(200);
    expect(attemptAfterRemoval.body.data).toContainEqual(expect.objectContaining({
      id: practiceAttempt.id,
      goalPlanId: firstPlan.id,
      personalPathRevision: 1,
      packVersionId: movedKnowledge.packVersionId,
      unitId: movedKnowledge.unitId,
    }));

    await dashboardTab.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
    await expect(dashboardTab.getByRole('alert').filter({ hasText: 'Phiên bản mới nhất là bản 2' }))
      .toContainText('Bản nháp hiện tại vẫn được giữ', { timeout: 30_000 });
    await expect(dashboardTab.getByLabel('Tên lộ trình', { exact: true })).toHaveValue(staleDraftTitle);
    dashboardTab.once('dialog', (dialog) => void dialog.accept());
    await dashboardTab.getByRole('button', { name: 'Tải lại và bỏ bản nháp', exact: true }).click();
    await expect(dashboardTab.getByLabel('Tên lộ trình', { exact: true })).toHaveValue(pathTitle);

    const addKnowledgeSelect = page.getByLabel('Thêm bài học', { exact: true });
    const knowledgeOption = addKnowledgeSelect.locator('option').filter({ hasText: displayedMovedKnowledge.title }).first();
    await expect(knowledgeOption).toBeAttached();
    const knowledgeOptionValue = await knowledgeOption.getAttribute('value');
    expect(knowledgeOptionValue).toBe(`KNOWLEDGE\u0000${movedKnowledge.packVersionId}\u0000${movedKnowledge.unitId}\u0000${movedKnowledge.unitKey}`);
    await addKnowledgeSelect.selectOption(knowledgeOptionValue!);
    await page.getByRole('button', { name: 'Thêm bài học', exact: true }).click();
    const customKnowledgeOption = await addKnowledgeSelect.locator('option').evaluateAll((options, currentOptionValue) => options
      .map(option => ({ value: (option as HTMLOptionElement).value, label: option.textContent?.trim() ?? '' }))
      .find(option => option.value.startsWith('KNOWLEDGE\u0000') && option.value !== currentOptionValue), knowledgeOptionValue);
    expect(customKnowledgeOption, 'The published catalog corpus needs a Knowledge Unit outside the saved template').toBeTruthy();
    await addKnowledgeSelect.selectOption(customKnowledgeOption!.value);
    await page.getByRole('button', { name: 'Thêm bài học', exact: true }).click();
    await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
    await expect(page.getByText('Đã lưu thay đổi', { exact: false })).toBeVisible({ timeout: 30_000 });
    const readdedPath = await authenticatedGet<any>(page, token, `/learning/api/goal-plans/${firstPlan.id}/personal-path`);
    expect(readdedPath.response.status()).toBe(200);
    expect(readdedPath.body.data.revision).toBe(3);
    const readdedKnowledge = readdedPath.body.data.items.find((item: any) => item.kind === 'KNOWLEDGE'
      && item.packVersionId === movedKnowledge.packVersionId && item.unitId === movedKnowledge.unitId);
    expect(readdedKnowledge).toMatchObject({ selfPractice: { historyCount: 1, attempted: 1, needsRevisit: true } });
    const starterReferences = new Set(starterItems.filter((item: any) => item.kind === 'KNOWLEDGE')
      .map((item: any) => `${item.packVersionId}\u0000${item.unitId}\u0000${item.unitKey}`));
    const customKnowledge = readdedPath.body.data.items.find((item: any) => item.kind === 'KNOWLEDGE'
      && !starterReferences.has(`${item.packVersionId}\u0000${item.unitId}\u0000${item.unitKey}`));
    expect(customKnowledge, 'The saved path should retain the added exact Unit reference').toBeTruthy();
    const customUnitResponse = await page.request.get(`${gateway}/course/api/public/learning-units/${encodeURIComponent(customKnowledge.unitId)}`);
    expect(customUnitResponse.status()).toBe(200);
    const customUnit = (await customUnitResponse.json()).data;
    const customPracticeKey = customUnit.practiceItems?.[0]?.key;
    expect(customPracticeKey, 'The additional Knowledge Unit needs a published self-check').toBeTruthy();
    const customPracticeResponse = await page.request.post(`${gateway}/learning/api/foundation/practice-attempts`, {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        goalPlanId: firstPlan.id,
        expectedPersonalPathRevision: 3,
        packVersionId: customKnowledge.packVersionId,
        unitId: customKnowledge.unitId,
        unitKey: customKnowledge.unitKey,
        practiceKey: customPracticeKey,
        response: 'Bounded development self-check on a Unit added outside the selected template.',
        selfReportedCorrect: true,
        idempotencyKey: `personal-path-added-unit:${learner.id}`,
      },
    });
    expect(customPracticeResponse.status()).toBe(201);
    const customPracticeAttempt = (await customPracticeResponse.json()).data;
    expect(customPracticeAttempt).toMatchObject({ goalPlanId: firstPlan.id, personalPathRevision: 3, authority: 'SELF_REPORTED', affectsMastery: false });
    await dashboardTab.goto('/dashboard/activity');
    await expect(dashboardTab.getByText(`${pathTitle} · bản 3`, { exact: true })).toBeVisible();
    await expect(dashboardTab.getByText(`${customKnowledge.title} · Tự báo đã đúng`, { exact: true })).toBeVisible();
    await dashboardTab.setViewportSize({ width: 390, height: 844 });
    expect(await dashboardTab.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const activityA11y = await new AxeBuilder({ page: dashboardTab }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(activityA11y.violations.filter((violation) => violation.impact === 'critical' || violation.impact === 'serious').map((violation) => ({
      id: violation.id,
      nodes: violation.nodes.map((node) => ({ target: node.target, reason: node.failureSummary })),
    }))).toEqual([]);
    const currentResumeHref = buildLearningUnitHref(movedKnowledge.unitId, '/dashboard?resume=goal', firstPlan.id, 3);
    await expect(page.getByRole('link', { name: 'Tiếp tục bài học', exact: true })).toHaveAttribute('href', currentResumeHref);
    await dashboardTab.goto(currentResumeHref);
    await expect(dashboardTab.getByText(/Đã lưu lần gần nhất .* · bản 1: cần xem lại\./)).toBeVisible({ timeout: 30_000 });

    await dashboardTab.goto('/dashboard/overview');
    await expect(dashboardTab.getByRole('heading', { name: pathTitle, exact: true })).toBeVisible({ timeout: 30_000 });
    const lockedCreatorLink = dashboardTab.getByRole('link', { name: 'Xem Course công khai', exact: true }).first();
    await expect(lockedCreatorLink).toBeVisible();
    const lockedCreatorHref = await lockedCreatorLink.getAttribute('href');
    expect(lockedCreatorHref).toBeTruthy();
    const lockedCreatorUrl = new URL(lockedCreatorHref!, 'http://localhost');
    expect(lockedCreatorUrl.pathname).toBe(`/courses/${data.courses.paid.slug}`);
    expect(lockedCreatorUrl.searchParams.get('resourceVersionId')).toBe(data.courses.paid.versionId);
    expect(lockedCreatorUrl.searchParams.get('resourceKey')).toBe(paidResource.key);
    expect(lockedCreatorUrl.hash).toBe(`#creator-resource-${paidResource.key}`);
    expect(lockedCreatorUrl.searchParams.get('returnTo')).toBe('/dashboard?resume=goal');
    await lockedCreatorLink.click();
    await expect(dashboardTab).toHaveURL(new RegExp(`/courses/${data.courses.paid.slug}\\?`));
    await expect(dashboardTab.locator(`#creator-resource-${paidResource.key}`)).toBeVisible();
    await expect.poll(() => dashboardTab.evaluate(() => (document.activeElement as HTMLElement | null)?.id)).toBe(`creator-resource-${paidResource.key}`);
    const returnToDashboard = dashboardTab.getByRole('link', { name: 'Quay lại nội dung trước', exact: true });
    await expect(returnToDashboard).toBeVisible();
    await returnToDashboard.click();
    await expect(dashboardTab).toHaveURL((url) => url.pathname === '/dashboard' && url.searchParams.get('resume') === 'goal');
    await dashboardTab.goto('/dashboard/overview');
    await expect(dashboardTab.getByRole('heading', { name: pathTitle, exact: true })).toBeVisible({ timeout: 30_000 });
    const knowledgeTitle = firstPlan.catalogSelection.title;
    await expect(dashboardTab.getByText(`Học và ôn kiến thức · mẫu gốc: ${knowledgeTitle}`, { exact: true })).toBeVisible();

    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Tiếp tục học', exact: true })).toHaveAttribute('href', '/dashboard');
    await expect(page.getByText('Học và ôn', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('Luyện phỏng vấn', { exact: true }).first()).toBeVisible();

    await page.goto('/learning-packs');
    await page.getByRole('button', { name: 'Chọn lộ trình khác', exact: true }).click();
    await page.getByRole('button', { name: /Luyện phỏng vấn/ }).click();
    const roleSelect = page.getByRole('combobox', { name: 'Vai trò', exact: true });
    await expect(roleSelect).toBeVisible();
    await roleSelect.selectOption(interview.version.selection.roleKey, { timeout: 10_000 });
    await expect(roleSelect).toHaveValue(interview.version.selection.roleKey, { timeout: 10_000 });
    const versionSelect = page.getByLabel('Lộ trình', { exact: true });
    if (await versionSelect.count()) await versionSelect.selectOption(data.catalogs.interview.versionId);
    const secondFocus = page.getByLabel(/Ghi chú trọng tâm \(không bắt buộc\)/).last();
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
    await expect(page.getByText(interview.version.titleVi || interview.version.title, { exact: false }).first()).toBeVisible();
    await dashboardTab.reload();
    await expect(dashboardTab.getByText(interview.version.titleVi || interview.version.title, { exact: false })).toBeVisible({ timeout: 30_000 });

    const history = page.locator('details').filter({ has: page.locator('summary').filter({ hasText: /^Lịch sử lộ trình \(\d+\)$/ }) });
    await history.locator('summary').click();
    await expect(history.getByText(`${pathTitle} · bản 3`, { exact: true })).toBeVisible();
    const resume = history.getByRole('button', { name: 'Tiếp tục lộ trình này', exact: true });
    await expect(resume).toBeVisible();
    await resume.click();
    await expect(page.getByRole('status').filter({ hasText: 'Đã tiếp tục lộ trình đã lưu.' })).toBeVisible({ timeout: 30_000 });
    await expect.poll(async () => {
      const current = await authenticatedGet<any>(page, token, '/learning/api/goal-plans/current');
      return current.response.status() === 200 ? current.body.data?.id : null;
    }, { timeout: 30_000, message: 'Wait for the learning owner to resume the selected historical plan' }).toBe(firstPlan.id);

    const resumedPlanResult = await authenticatedGet<any>(page, token, '/learning/api/goal-plans/current');
    expect(resumedPlanResult.body.data.id).toBe(firstPlan.id);
    expect(resumedPlanResult.body.data).toMatchObject({
      catalogSelection: {
        catalogVersionId: data.catalogs.knowledge.versionId,
        mode: 'KNOWLEDGE',
        focus: 'timeout-outcome',
        focusModuleKey: knowledgeFocusModule.key,
      },
      personalPath: { title: pathTitle },
      personalPathRevision: 3,
    });
    await dashboardTab.reload();
    await expect(dashboardTab.getByText(`Học và ôn kiến thức · mẫu gốc: ${knowledgeTitle}`, { exact: true })).toBeVisible({ timeout: 30_000 });

    await page.goto('/dashboard/overview');
    await expect(page.getByRole('heading', { name: pathTitle, exact: true })).toBeVisible();
    await page.goto('/learning-packs');
    await expect(page.getByRole('button', { name: 'Chọn lộ trình khác', exact: true })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/dashboard\/overview$/);
    await expect(page.getByText(`Học và ôn kiến thức · mẫu gốc: ${knowledgeTitle}`, { exact: true })).toBeVisible();
    await page.goForward();
    await expect(page).toHaveURL(/\/learning-packs$/);

    await page.goto(pathUrl);
    await expect(page.getByText(`Trọng tâm đã chọn: ${knowledgeFocusModule.title}`, { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('Trọng tâm đã chọn: timeout-outcome', { exact: true })).toHaveCount(0);
    await page.getByRole('button', { name: 'Mở menu điều hướng', exact: true }).click();
    await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
    await page.waitForURL((url) => url.pathname === '/login', { timeout: 30_000 });
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Chọn lộ trình học', exact: true })).toHaveAttribute('href', '/learning-packs');
    const exactReturnHref = `/learning-packs?catalogVersion=${knowledge.version.version}&mode=KNOWLEDGE&topic=${encodeURIComponent(knowledge.version.selection.topicKey)}&focus=timeout-outcome&focusModuleKey=${encodeURIComponent(knowledgeFocusModule.key)}&returnTo=%2Fdashboard%2Factivity`;
    await page.goto(exactReturnHref);
    await page.getByRole('link', { name: 'Đăng nhập để lưu lộ trình', exact: true }).click();
    await expect(page).toHaveURL(/\/login\?/);
    const loginReturn = new URL(page.url()).searchParams.get('returnTo');
    expect(loginReturn).toBeTruthy();
    const preservedIntent = new URL(loginReturn!, 'http://localhost');
    expect(preservedIntent.pathname).toBe('/learning-packs');
    expect(preservedIntent.searchParams.get('catalogVersion')).toBe(String(knowledge.version.version));
    expect(preservedIntent.searchParams.get('focusModuleKey')).toBe(knowledgeFocusModule.key);
    expect(preservedIntent.searchParams.get('focus')).toBe('timeout-outcome');
    expect(preservedIntent.searchParams.get('returnTo')).toBe('/dashboard/activity');
    await page.goto(pathUrl);
    await expect(page.getByRole('link', { name: 'Đăng nhập để lưu', exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('Trọng tâm đã chọn: timeout-outcome', { exact: true })).toHaveCount(0);
    await dashboardTab.goto('/dashboard/overview');
    await dashboardTab.waitForURL((url) => url.pathname === '/login', { timeout: 30_000 });

    const authDb = await ownerDb('auth');
    try {
      const suspended = await authDb.query("UPDATE users SET status = 'SUSPENDED' WHERE id = $1 AND status = 'ACTIVE' RETURNING id", [learner.id]);
      expect(suspended.rowCount).toBe(1);
    } finally {
      await authDb.end();
    }
    const restrictedCurrent = await authenticatedGet<any>(page, token, '/learning/api/goal-plans/current');
    const restrictedHistory = await authenticatedGet<any>(page, token, '/learning/api/goal-plans/history');
    const restrictedPath = await authenticatedGet<any>(page, token, `/learning/api/goal-plans/${firstPlan.id}/personal-path`);
    expect(restrictedCurrent.response.status()).toBe(403);
    expect(restrictedHistory.response.status()).toBe(403);
    expect(restrictedPath.response.status()).toBe(403);
    const restrictedPractice = await page.request.post(`${gateway}/learning/api/foundation/practice-attempts`, {
      headers: { Authorization: `Bearer ${token}` },
      data: {
        goalPlanId: firstPlan.id,
        expectedPersonalPathRevision: 1,
        packVersionId: movedKnowledge.packVersionId,
        unitId: movedKnowledge.unitId,
        unitKey: movedKnowledge.unitKey,
        practiceKey,
        response: 'Bounded development self-check before removing and re-adding this exact Unit.',
        selfReportedCorrect: false,
        idempotencyKey: practiceIdempotencyKey,
      },
    });
    expect(restrictedPractice.status()).toBe(403);
    const learningDb = await ownerDb('learning');
    try {
      const pathState = await learningDb.query('SELECT personal_path_revision FROM goal_plans WHERE id = $1 AND user_id = $2', [firstPlan.id, learner.id]);
      const persistedAttempt = await learningDb.query('SELECT id FROM foundation_practice_attempts WHERE id = $1 AND user_id = $2', [practiceAttempt.id, learner.id]);
      expect(pathState.rows[0]?.personal_path_revision).toBe(3);
      expect(persistedAttempt.rows).toHaveLength(1);
    } finally {
      await learningDb.end();
    }
  } finally {
    await dashboardTab?.close().catch(() => undefined);
    await cleanupScenarioLearner(learner);
  }
});
