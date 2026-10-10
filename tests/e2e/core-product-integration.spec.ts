import { expect, test, type APIRequestContext, type Page, type TestInfo } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';

const gateway = process.env.GATEWAY_URL || process.env.KONG_BASE_URL || 'http://localhost:8000';

type Course = {
  id: string;
  slug: string;
  title: string;
  description: string;
  status: string;
  activeVersionId: string | null;
  activeVersionNumber: number | null;
  completionPolicy?: { completionMode?: string } | null;
  authoringDraft?: {
    completionPolicy?: {
      requiredAssessmentKeys: string[];
      outcomeMappings: Array<{ outcome: string; lessonKeys: string[] }>;
    };
  } | null;
};

type ApiHeaders = Record<string, string>;
type AuthenticatedActor = { headers: ApiHeaders; id: string };

async function authenticate(request: APIRequestContext, email: string): Promise<AuthenticatedActor> {
  const response = await request.post(`${gateway}/auth/login`, {
    data: { email, password: process.env.E2E_PASSWORD, rememberMe: false },
  });
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.success).toBe(true);
  return {
    headers: { Authorization: `Bearer ${body.data.accessToken}` },
    id: body.data.user.id as string,
  };
}

async function courseDb() {
  const { resolveDevelopmentTarget, verifyDevelopmentTarget } = await new Function('url', 'return import(url)')(
    pathToFileURL(resolve('scripts/lib/development-targets.mjs')).href,
  );
  const target = resolveDevelopmentTarget('course', { includeGenericOverrides: false });
  await verifyDevelopmentTarget(target);
  const db = new pg.Client({ connectionString: target.connectionString });
  await db.connect();
  return db;
}

async function readOwnerCourse(request: APIRequestContext, headers: ApiHeaders, courseId: string): Promise<Course> {
  const response = await request.get(`${gateway}/course/api/instructor/courses/${courseId}`, { headers });
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.success).toBe(true);
  return body.data as Course;
}

async function readPublicCourse(request: APIRequestContext, slug: string) {
  const response = await request.get(`${gateway}/course/api/courses/${encodeURIComponent(slug)}`);
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.success).toBe(true);
  return body.data as {
    id: string;
    slug: string;
    title: string;
    activeVersionId: string;
    activeVersionNumber: number;
    completionPolicy: { completionMode?: string };
    chapters: Array<{ title: string; lessons: Array<{ title: string }> }>;
  };
}

async function readOwnerPreview(request: APIRequestContext, headers: ApiHeaders, courseId: string) {
  const response = await request.get(`${gateway}/learning/api/learn/${courseId}`, { headers });
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.success).toBe(true);
  return body.data as {
    course: { courseVersionId: string; courseVersionNumber: number };
    chapters: Array<{ title: string; lessons: Array<{ title: string; content: string | null }> }>;
  };
}

async function readDraftCurriculum(request: APIRequestContext, headers: ApiHeaders, courseId: string) {
  const response = await request.get(`${gateway}/course/api/courses/${courseId}/curriculum`, { headers });
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.success).toBe(true);
  return body.data as { chapters: Array<{ id: string; lessons: Array<{ id: string; title: string; content: string | null }> }> };
}

async function loginInBrowser(page: Page, destination: string) {
  await page.goto(`/login?returnTo=${encodeURIComponent(destination)}`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_INSTRUCTOR_EMAIL!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL((url) => url.pathname !== '/login', { timeout: 60_000 });
}

function lessonContents(data: { chapters: Array<{ lessons: Array<{ title: string; content: string | null }> }> }) {
  return data.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => ({ title: lesson.title, content: lesson.content })));
}

async function archiveFreshCourse(request: APIRequestContext, testInfo: TestInfo, courseId: string) {
  const admin = await authenticate(request, process.env.E2E_ADMIN_EMAIL!);
  const response = await request.patch(`${gateway}/course/api/admin/courses/${courseId}/status`, {
    headers: admin.headers,
    data: {
      status: 'ARCHIVED',
      reason: 'Archive the fresh technical E2E Course fixture after lifecycle verification.',
    },
  });
  expect(response.status()).toBe(200);
  testInfo.annotations.push({ type: 'course-fixture-archived', description: courseId });
}

async function deleteArchivedCourseFixture(courseId: string, ownerId: string, title: string, testInfo: TestInfo) {
  const db = await courseDb();
  try {
    await db.query('BEGIN');
    const guard = await db.query(
      'SELECT id FROM courses WHERE id = $1 AND instructor_id = $2 AND title = $3 AND status = $4 FOR UPDATE',
      [courseId, ownerId, title, 'ARCHIVED'],
    );
    expect(guard.rowCount).toBe(1);
    const deletedMappings = await db.query(
      `DELETE FROM knowledge_resource_mappings
       WHERE course_id = $1 AND creator_id = $2
         AND course_version_id IN (SELECT id FROM course_versions WHERE course_id = $1)
       RETURNING id`,
      [courseId, ownerId],
    );
    testInfo.annotations.push({
      type: 'course-fixture-mapping-cleanup',
      description: deletedMappings.rows.map((row: { id: string }) => row.id).join(','),
    });
    const deleted = await db.query(
      'DELETE FROM courses WHERE id = $1 AND instructor_id = $2 AND title = $3 AND status = $4 RETURNING id',
      [courseId, ownerId, title, 'ARCHIVED'],
    );
    expect(deleted.rowCount).toBe(1);
    await db.query('COMMIT');
    testInfo.annotations.push({ type: 'course-fixture-db-cleaned', description: courseId });
  } catch (error) {
    await db.query('ROLLBACK').catch(() => undefined);
    throw error;
  } finally {
    await db.end();
  }
}

test('Creator creates a generic Course, maps its exact v1 to Knowledge, and publishes an immutable CONTENT_ONLY v2', async ({ page, request, browser }, testInfo) => {
  test.setTimeout(360_000);
  page.setDefaultTimeout(30_000);
  expect(process.env.E2E_SKIP_SEED).toBe('true');
  expect(process.env.E2E_INSTRUCTOR_EMAIL).toBeTruthy();
  expect(process.env.E2E_ADMIN_EMAIL).toBeTruthy();
  expect(process.env.E2E_PASSWORD).toBeTruthy();

  const suffix = randomUUID().slice(0, 12);
  const title = `Technical generic Course ${suffix}`;
  const summary = `Development fixture for a generic Course authoring lifecycle (${suffix}).`;
  const chapterTitle = `Versioned learning chapter ${suffix}`;
  const lessonOneTitle = `Explain the first concept ${suffix}`;
  const lessonTwoTitle = `Apply the second concept ${suffix}`;
  const lessonOneContent = `Technical development evidence for concept one (${suffix}).`;
  const lessonTwoContentV1 = `Technical development evidence for concept two, first version (${suffix}).`;
  const lessonTwoContentV2 = `Technical development evidence for concept two, revised version (${suffix}).`;
  const outcomeOne = `Explain the first concept (${suffix})`;
  const outcomeTwo = `Apply the second concept (${suffix})`;
  const instructor = await authenticate(request, process.env.E2E_INSTRUCTOR_EMAIL!);
  const instructorHeaders = instructor.headers;
  const guestContext = await browser.newContext({ baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000' });
  const guestPage = await guestContext.newPage();
  const unitMappingContext = `Technical supplemental Course context for the SQL Unit (${suffix}).`;
  const moduleMappingContext = `Technical supplemental Course context for the relational data Module (${suffix}).`;
  const mappingIds: string[] = [];
  let courseId: string | undefined;
  let wasPublished = false;

  try {
    await loginInBrowser(page, '/instructor/courses/create');
    await page.goto('/instructor/courses/create', { waitUntil: 'domcontentloaded' });
    await expect(page.getByRole('radio', { name: 'Một video chính' })).toBeChecked();
    await page.getByRole('radio', { name: 'Khóa học nhiều bài' }).check();
    await page.getByLabel('Chủ đề', { exact: false }).fill(title);
    await page.getByLabel('Tóm tắt nội dung', { exact: false }).fill(summary);
    await page.getByRole('button', { name: 'Tạo khóa học nhiều bài', exact: true }).click();
    await page.waitForURL((url) => /\/instructor\/courses\/[0-9a-f-]+\?step=1$/i.test(`${url.pathname}${url.search}`), { timeout: 60_000 });
    courseId = page.url().match(/\/courses\/([0-9a-f-]+)\?/i)?.[1];
    expect(courseId).toBeTruthy();
    testInfo.annotations.push({ type: 'created-course-id', description: courseId! });

    const created = await readOwnerCourse(request, instructorHeaders, courseId!);
    expect(created).toMatchObject({ id: courseId, title, description: summary, status: 'DRAFT', activeVersionId: null });

    await page.goto(`/instructor/courses/${courseId}?step=1`, { waitUntil: 'domcontentloaded' });
    const categorySelect = page.locator('select').first();
    await expect.poll(() => categorySelect.locator('option').count(), { timeout: 30_000 }).toBeGreaterThan(1);
    const categoryId = await categorySelect.locator('option').nth(1).getAttribute('value');
    expect(categoryId).toBeTruthy();
    await categorySelect.selectOption(categoryId!);
    await page.getByRole('button', { name: /Lưu thông tin cơ bản/ }).click();

    await page.goto(`/instructor/courses/${courseId}?step=2`, { waitUntil: 'domcontentloaded' });
    await expect(page.getByPlaceholder('Nhập mô tả chi tiết về khóa học...')).toHaveValue(summary);
    await page.locator('#course-thumbnail-url').fill('http://localhost:3000/nexedu-logo.svg');
    await page.getByRole('button', { name: 'Lưu chi tiết', exact: true }).click();

    await page.goto(`/instructor/courses/${courseId}?step=3`, { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder(/Tên chương/).fill(chapterTitle);
    await page.getByRole('button', { name: 'Thêm chương', exact: true }).click();
    await expect(page.getByText(chapterTitle, { exact: true })).toBeVisible();
    await page.getByPlaceholder('Tên bài học mới').fill(lessonOneTitle);
    await page.getByRole('button', { name: 'Thêm bài', exact: true }).click();
    await expect(page.getByText(lessonOneTitle, { exact: true })).toBeVisible();
    await page.getByPlaceholder('Tên bài học mới').fill(lessonTwoTitle);
    await page.getByRole('button', { name: 'Thêm bài', exact: true }).click();
    await expect(page.getByText(lessonTwoTitle, { exact: true })).toBeVisible();
    const authoredCurriculum = await readDraftCurriculum(request, instructorHeaders, courseId!);
    const authoredLessons = authoredCurriculum.chapters.flatMap((chapter) => chapter.lessons);
    const lessonOneId = authoredLessons.find((lesson) => lesson.title === lessonOneTitle)?.id;
    const lessonTwoId = authoredLessons.find((lesson) => lesson.title === lessonTwoTitle)?.id;
    expect(lessonOneId).toBeTruthy();
    expect(lessonTwoId).toBeTruthy();
    await page.getByRole('button', { name: 'Tiếp tục', exact: false }).last().click();
    await page.waitForURL((url) => url.pathname === `/instructor/courses/${courseId}` && url.searchParams.get('step') === '4');

    const contentEditors = page.getByPlaceholder('Nhập nội dung/mô tả (không bắt buộc)');
    await expect(contentEditors).toHaveCount(2);
    await contentEditors.nth(0).fill(lessonOneContent);
    await page.getByRole('button', { name: 'Lưu mô tả', exact: true }).nth(0).click();
    await contentEditors.nth(1).fill(lessonTwoContentV1);
    await page.getByRole('button', { name: 'Lưu mô tả', exact: true }).nth(1).click();
    await expect.poll(async () => lessonContents(await readDraftCurriculum(request, instructorHeaders, courseId!)), { timeout: 30_000 })
      .toEqual([
        { title: lessonOneTitle, content: lessonOneContent },
        { title: lessonTwoTitle, content: lessonTwoContentV1 },
      ]);
    await page.getByRole('button', { name: 'Tiếp tục', exact: false }).last().click();
    await page.waitForURL((url) => url.pathname === `/instructor/courses/${courseId}` && url.searchParams.get('step') === '5');

    await page.locator('#course-outcomes').fill(`${outcomeOne}\n${outcomeTwo}`);
    await page.locator('#target-learners').fill('Learners building practical understanding through short text lessons.');
    await page.locator('#course-workload').fill('Two short text lessons; approximately 10 minutes.');
    await page.locator('#completion-summary').fill('Read both required text lessons.');
    const outcomeMapping = page.getByRole('region', { name: 'Liên kết kết quả học tập' });
    await outcomeMapping.getByRole('group', { name: outcomeOne }).getByLabel(lessonOneTitle, { exact: true }).check();
    await outcomeMapping.getByRole('group', { name: outcomeTwo }).getByLabel(lessonTwoTitle, { exact: true }).check();
    await page.getByRole('button', { name: 'Lưu bản nháp cam kết và mapping', exact: true }).click();
    await expect(page.getByRole('main').getByText('Đã lưu cam kết và mapping vào bản nháp.', { exact: true })).toBeVisible({ timeout: 30_000 });
    const expectedMappings = [
      { outcome: outcomeOne, lessonKeys: [`lesson:${lessonOneId}`] },
      { outcome: outcomeTwo, lessonKeys: [`lesson:${lessonTwoId}`] },
    ];
    await expect.poll(async () => (await readOwnerCourse(request, instructorHeaders, courseId!)).authoringDraft?.completionPolicy)
      .toMatchObject({ requiredAssessmentKeys: [], outcomeMappings: expectedMappings });
    await page.getByRole('button', { name: 'Kiểm tra readiness theo Publisher', exact: true }).click();
    await expect(page.getByRole('main').getByText('Publisher xác nhận nội dung đã sẵn sàng; bước kiểm tra này chưa xuất bản.', { exact: true })).toBeVisible({ timeout: 45_000 });

    await page.getByRole('button', { name: 'Xuất bản khóa học', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Xuất bản', exact: true }).click();
    await page.waitForURL((url) => url.pathname.startsWith('/courses/'), { timeout: 90_000 });
    const firstPublished = await readOwnerCourse(request, instructorHeaders, courseId!);
    expect(firstPublished).toMatchObject({ status: 'PUBLISHED', activeVersionNumber: 1 });
    expect(firstPublished.activeVersionId).toBeTruthy();
    wasPublished = true;

    const publicV1 = await readPublicCourse(request, firstPublished.slug);
    expect(publicV1).toMatchObject({
      id: courseId,
      title,
      activeVersionId: firstPublished.activeVersionId,
      activeVersionNumber: 1,
      completionPolicy: { completionMode: 'CONTENT_ONLY' },
    });
    expect(publicV1.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => lesson.title)))
      .toEqual([lessonOneTitle, lessonTwoTitle]);
    const learningV1 = await readOwnerPreview(request, instructorHeaders, courseId!);
    expect(learningV1.course).toMatchObject({ courseVersionId: firstPublished.activeVersionId, courseVersionNumber: 1 });
    expect(lessonContents(learningV1)).toEqual([
      { title: lessonOneTitle, content: lessonOneContent },
      { title: lessonTwoTitle, content: lessonTwoContentV1 },
    ]);

    const mappingInputs = [
      {
        source: { kind: 'COURSE', courseVersionId: firstPublished.activeVersionId! },
        targetNodeId: 'unit.sql',
        targetKind: 'UNIT',
        coverage: 'CONTEXT',
        context: unitMappingContext,
      },
      {
        source: { kind: 'COURSE', courseVersionId: firstPublished.activeVersionId! },
        targetNodeId: 'module.relational-data',
        targetKind: 'MODULE',
        coverage: 'CONTEXT',
        context: moduleMappingContext,
      },
    ];
    const proposedMappings: Array<{ id: string; revision: number; courseVersionId: string; targetNodeId: string; context: string }> = [];
    for (const input of mappingInputs) {
      const proposed = await request.post(`${gateway}/course/api/creator/knowledge/mappings`, {
        headers: instructorHeaders,
        data: input,
      });
      expect(proposed.status()).toBe(201);
      const mapping = (await proposed.json()).data;
      expect(mapping).toMatchObject({
        courseId,
        courseVersionId: firstPublished.activeVersionId,
        creatorId: instructor.id,
        targetNodeId: input.targetNodeId,
        targetKind: input.targetKind,
        coverage: 'CONTEXT',
        context: input.context,
        status: 'PROPOSED',
      });
      mappingIds.push(mapping.id as string);
      proposedMappings.push(mapping);
    }
    testInfo.annotations.push({ type: 'created-course-mapping-ids', description: mappingIds.join(',') });

    const admin = await authenticate(request, process.env.E2E_ADMIN_EMAIL!);
    for (const mapping of proposedMappings) {
      const reviewed = await request.post(`${gateway}/course/api/admin/knowledge/mappings/${mapping.id}/review`, {
        headers: admin.headers,
        data: { expectedRevision: mapping.revision, decision: 'APPROVE' },
      });
      expect(reviewed.status()).toBe(200);
      expect((await reviewed.json()).data).toMatchObject({
        id: mapping.id,
        status: 'APPROVED',
        reviewedBy: admin.id,
        courseVersionId: firstPublished.activeVersionId,
        targetNodeId: mapping.targetNodeId,
      });
    }

    const unitResourcesResponse = await request.get(`${gateway}/course/api/public/knowledge/nodes/unit.sql/resources`);
    expect(unitResourcesResponse.status()).toBe(200);
    const unitResources = (await unitResourcesResponse.json()).data as Array<{
      id: string; courseId: string; courseTitle: string; source: { kind: string; courseVersionId: string }; context: string; access: string;
    }>;
    expect(unitResources).toContainEqual(expect.objectContaining({
      id: mappingIds[0],
      courseId,
      courseTitle: title,
      source: { kind: 'COURSE', courseVersionId: firstPublished.activeVersionId },
      context: unitMappingContext,
      access: 'FREE',
    }));
    await guestPage.goto('/knowledge/unit.sql', { waitUntil: 'domcontentloaded' });
    const unitSupplement = guestPage.locator('#creator-resources li').filter({ hasText: unitMappingContext });
    await expect(unitSupplement).toBeVisible();
    const courseLink = unitSupplement.getByRole('link', { name: title, exact: true });
    await expect(courseLink).toBeVisible();
    const resourceUrl = new URL((await courseLink.getAttribute('href'))!, 'http://localhost:3000');
    expect(resourceUrl.pathname).toBe(`/courses/${firstPublished.slug}`);
    expect(resourceUrl.searchParams.get('resourceVersionId')).toBe(firstPublished.activeVersionId);
    expect(resourceUrl.searchParams.get('returnTo')).toBe('/knowledge/unit.sql');
    await expect(guestPage.getByRole('heading', { name: 'Kiến thức trọng tâm', exact: true })).toBeVisible();
    await expect(guestPage.getByRole('heading', { name: 'Câu hỏi ôn tập', exact: true })).toBeVisible();

    await page.goto(`/instructor/courses/${courseId}?step=4`, { waitUntil: 'domcontentloaded' });
    await page.getByPlaceholder('Nhập nội dung/mô tả (không bắt buộc)').nth(1).fill(lessonTwoContentV2);
    await page.getByRole('button', { name: 'Lưu mô tả', exact: true }).nth(1).click();
    await expect.poll(async () => lessonContents(await readDraftCurriculum(request, instructorHeaders, courseId!)), { timeout: 30_000 })
      .toEqual([
        { title: lessonOneTitle, content: lessonOneContent },
        { title: lessonTwoTitle, content: lessonTwoContentV2 },
      ]);

    const publicBeforeV2Publish = await readPublicCourse(request, firstPublished.slug);
    expect(publicBeforeV2Publish).toMatchObject({ activeVersionId: firstPublished.activeVersionId, activeVersionNumber: 1 });
    const learningBeforeV2Publish = await readOwnerPreview(request, instructorHeaders, courseId!);
    expect(learningBeforeV2Publish.course).toMatchObject({ courseVersionId: firstPublished.activeVersionId, courseVersionNumber: 1 });
    expect(lessonContents(learningBeforeV2Publish)).toEqual([
      { title: lessonOneTitle, content: lessonOneContent },
      { title: lessonTwoTitle, content: lessonTwoContentV1 },
    ]);
    const mappingsBeforeV2 = await request.get(`${gateway}/course/api/creator/knowledge/mappings`, { headers: instructorHeaders });
    expect(mappingsBeforeV2.status()).toBe(200);
    expect(((await mappingsBeforeV2.json()).data as Array<{ id: string; courseId: string; courseVersionId: string; status: string }>)
      .filter((mapping) => mapping.courseId === courseId)).toEqual(expect.arrayContaining([
        expect.objectContaining({ id: mappingIds[0], courseVersionId: firstPublished.activeVersionId, status: 'APPROVED' }),
        expect.objectContaining({ id: mappingIds[1], courseVersionId: firstPublished.activeVersionId, status: 'APPROVED' }),
      ]));

    await page.goto(`/instructor/courses/${courseId}?step=5`, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Kiểm tra readiness theo Publisher', exact: true }).click();
    await expect(page.getByRole('main').getByText('Publisher xác nhận nội dung đã sẵn sàng; bước kiểm tra này chưa xuất bản.', { exact: true })).toBeVisible({ timeout: 45_000 });
    await page.getByRole('button', { name: 'Xuất bản bản cập nhật', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Xuất bản bản cập nhật', exact: true }).click();
    await page.waitForURL((url) => url.pathname.startsWith('/courses/'), { timeout: 90_000 });

    await expect.poll(async () => (await readOwnerCourse(request, instructorHeaders, courseId!)).activeVersionNumber, { timeout: 60_000 }).toBe(2);
    const secondPublished = await readOwnerCourse(request, instructorHeaders, courseId!);
    expect(secondPublished).toMatchObject({ status: 'PUBLISHED', activeVersionNumber: 2 });
    expect(secondPublished.activeVersionId).not.toBe(firstPublished.activeVersionId);
    const publicV2 = await readPublicCourse(request, secondPublished.slug);
    expect(publicV2).toMatchObject({
      id: courseId,
      title,
      activeVersionId: secondPublished.activeVersionId,
      activeVersionNumber: 2,
      completionPolicy: { completionMode: 'CONTENT_ONLY' },
    });
    expect(publicV2.chapters.flatMap((chapter) => chapter.lessons.map((lesson) => lesson.title)))
      .toEqual([lessonOneTitle, lessonTwoTitle]);
    const learningV2 = await readOwnerPreview(request, instructorHeaders, courseId!);
    expect(learningV2.course).toMatchObject({ courseVersionId: secondPublished.activeVersionId, courseVersionNumber: 2 });
    expect(lessonContents(learningV2)).toEqual([
      { title: lessonOneTitle, content: lessonOneContent },
      { title: lessonTwoTitle, content: lessonTwoContentV2 },
    ]);
    const mappingsAfterV2 = await request.get(`${gateway}/course/api/creator/knowledge/mappings`, { headers: instructorHeaders });
    expect(mappingsAfterV2.status()).toBe(200);
    const courseMappingsAfterV2 = ((await mappingsAfterV2.json()).data as Array<{
      id: string; courseId: string; courseVersionId: string; status: string; targetNodeId: string;
    }>).filter((mapping) => mapping.courseId === courseId);
    expect(courseMappingsAfterV2).toHaveLength(2);
    expect(courseMappingsAfterV2).toEqual(expect.arrayContaining([
      expect.objectContaining({ id: mappingIds[0], courseVersionId: firstPublished.activeVersionId, status: 'APPROVED', targetNodeId: 'unit.sql' }),
      expect.objectContaining({ id: mappingIds[1], courseVersionId: firstPublished.activeVersionId, status: 'APPROVED', targetNodeId: 'module.relational-data' }),
    ]));
    const unitResourcesAfterV2 = await request.get(`${gateway}/course/api/public/knowledge/nodes/unit.sql/resources`);
    expect(unitResourcesAfterV2.status()).toBe(200);
    expect(((await unitResourcesAfterV2.json()).data as Array<{ courseId: string }>).some((resource) => resource.courseId === courseId)).toBe(false);

    await page.goto('/instructor/knowledge-mappings', { waitUntil: 'domcontentloaded' });
    const historicalMapping = page.locator('article').filter({ hasText: unitMappingContext });
    await expect(historicalMapping).toBeVisible();
    await expect(historicalMapping).toContainText(firstPublished.activeVersionId!);
    await expect(historicalMapping).toContainText('Tạo mapping mới cho version hiện tại');
    await expect(historicalMapping.getByRole('button', { name: 'Sửa đề xuất', exact: true })).toBeDisabled();
    await expect(historicalMapping.getByRole('button', { name: 'Rút đề xuất', exact: true })).toBeEnabled();

    await archiveFreshCourse(request, testInfo, courseId!);
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(historicalMapping).toBeVisible();
    await expect(historicalMapping).toContainText('Course đã lưu trữ');
    await expect(historicalMapping.getByRole('button', { name: 'Sửa đề xuất', exact: true })).toBeDisabled();
    await historicalMapping.getByRole('button', { name: 'Rút đề xuất', exact: true }).click();
    await expect(historicalMapping).toContainText('WITHDRAWN');
    await expect(historicalMapping.getByRole('button', { name: 'Đề xuất lại', exact: true })).toBeDisabled();
    const withdrawnHistory = await request.get(`${gateway}/course/api/creator/knowledge/mappings`, { headers: instructorHeaders });
    expect(withdrawnHistory.status()).toBe(200);
    expect((await withdrawnHistory.json()).data).toContainEqual(expect.objectContaining({
      id: mappingIds[0], status: 'WITHDRAWN', courseVersionId: firstPublished.activeVersionId,
    }));
  } finally {
    try {
      if (!courseId) {
        const list = await request.get(`${gateway}/course/api/instructor/courses`, { headers: instructorHeaders });
        expect(list.ok(), 'Exact-title Course fixture recovery must succeed before cleanup').toBe(true);
        const body = await list.json();
        courseId = (body.data as Course[]).find((course) => course.title === title)?.id;
        if (courseId) testInfo.annotations.push({ type: 'created-course-id', description: courseId });
      }
      if (courseId) {
        const current = await readOwnerCourse(request, instructorHeaders, courseId);
        wasPublished ||= Boolean(current.activeVersionId || current.status === 'PUBLISHED');
        if (wasPublished) {
          if (current.status !== 'ARCHIVED') await archiveFreshCourse(request, testInfo, courseId);
          try {
            if (mappingIds.length > 0) {
              await guestPage.reload({ waitUntil: 'domcontentloaded' });
              await expect(guestPage.locator('#creator-resources li').filter({ hasText: title })).toHaveCount(0);
              await expect(guestPage.getByRole('heading', { name: 'Kiến thức trọng tâm', exact: true })).toBeVisible();
              await expect(guestPage.getByRole('heading', { name: 'Câu hỏi ôn tập', exact: true })).toBeVisible();
              const archivedResources = await request.get(`${gateway}/course/api/public/knowledge/nodes/unit.sql/resources`);
              expect(archivedResources.status()).toBe(200);
              expect(((await archivedResources.json()).data as Array<{ courseId: string }>).some((resource) => resource.courseId === courseId)).toBe(false);
            }
          } finally {
            await deleteArchivedCourseFixture(courseId, instructor.id, title, testInfo);
          }
        } else {
          const removed = await request.delete(`${gateway}/course/api/courses/${courseId}`, { headers: instructorHeaders });
          expect(removed.status()).toBe(200);
        }
      }
    } finally {
      await guestContext.close();
    }
  }
});
