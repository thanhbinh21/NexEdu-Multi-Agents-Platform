import { expect, test, type Page } from '@playwright/test';

const creatorEmail = process.env.P2_COURSE_AUTHOR_EMAIL || 'p2-course-author@nexedu.test';
const password = process.env.NEXEDU_P2_TEST_PASSWORD!;
const apiBase = process.env.KONG_BASE_URL || 'http://localhost:8000';

type Course = {
  id: string;
  slug: string;
  title: string;
  status: string;
  price: number;
  draftPrice: number | null;
  draftRevision: number;
  activeVersionId: string | null;
  activeVersionNumber: number | null;
};

async function login(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(creatorEmail);
  await page.getByLabel('Mật khẩu').fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForURL((url: URL) => url.pathname.startsWith('/instructor'), { timeout: 60_000 });
}

async function accessToken(page: Page) {
  const cookie = (await page.context().cookies()).find((item) => item.name === 'accessToken');
  expect(cookie?.value).toBeTruthy();
  return cookie!.value;
}

async function ownerRequest(page: Page, method: 'get' | 'put' | 'post', path: string, data?: unknown) {
  return page.request[method](`${apiBase}${path}`, {
    headers: { Authorization: `Bearer ${await accessToken(page)}` },
    ...(data === undefined ? {} : { data }),
  });
}

async function readCourse(page: Page, courseId: string): Promise<Course> {
  const response = await ownerRequest(page, 'get', `/course/api/instructor/courses/${courseId}`);
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.success).toBe(true);
  return body.data as Course;
}

async function readPublicCourse(page: Page, slug: string) {
  let body: { success?: boolean; data?: { price: number; activeVersionNumber: number } } | undefined;
  await expect.poll(async () => {
    const response = await page.request.get(`${apiBase}/course/api/courses/${slug}`);
    if (response.status() !== 200) return response.status();
    body = await response.json();
    return 200;
  }, { timeout: 15_000, intervals: [250, 500, 1_000, 2_000] }).toBe(200);
  expect(body?.success).toBe(true);
  return body!.data!;
}

async function readLessonContent(page: Page, courseId: string) {
  const response = await ownerRequest(page, 'get', `/course/api/courses/${courseId}/curriculum`);
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.success).toBe(true);
  return (body.data.chapters as Array<{ lessons: Array<{ content: string | null }> }>)
    .flatMap((chapter) => chapter.lessons)
    .map((lesson) => lesson.content)
    .find((content) => content !== null) ?? null;
}

test('Creator publishes a pending price as a new CourseVersion without changing the serving offer early', async ({ page }) => {
  test.setTimeout(240_000);
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const nextDevInstrumentationErrors: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('pageerror', (error) => {
    if (error.message.includes("Failed to execute 'measure' on 'Performance':")
      && error.message.includes('CreatorEntryPage')
      && error.message.includes('negative time stamp')) {
      nextDevInstrumentationErrors.push(error.message);
      return;
    }
    pageErrors.push(error.message);
  });

  await login(page);
  const titlePrefix = 'P2 published price acceptance';
  const savedCourses = await ownerRequest(page, 'get', '/course/api/instructor/courses');
  expect(savedCourses.status()).toBe(200);
  const existingCourse = ((await savedCourses.json()).data as Course[])
    .find((item) => item.title.startsWith(titlePrefix) && item.status === 'PUBLISHED');
  let course: Course;

  if (existingCourse) {
    course = await readCourse(page, existingCourse.id);
  } else {
    const title = `${titlePrefix} ${Date.now()}`;
    const description = 'A short course for testing versioned offer updates in the development environment.';
    await page.goto('/instructor/courses/create');
    await page.locator('#create-course-form input').fill(title);
    await page.locator('button[form="create-course-form"]').click();
    await page.waitForURL((url: URL) => /\/instructor\/courses\/[0-9a-f-]+\?step=1/i.test(`${url.pathname}${url.search}`), { timeout: 30_000 });
    const courseId = page.url().match(/\/courses\/([0-9a-f-]+)/i)![1];

    await page.goto(`/instructor/courses/${courseId}?step=1`);
    const categorySelect = page.locator('select').first();
    await expect.poll(async () => categorySelect.locator('option').count(), { timeout: 20_000 }).toBeGreaterThan(1);
    await categorySelect.selectOption(await categorySelect.locator('option').nth(1).getAttribute('value') || '');
    await page.getByRole('button', { name: /Lưu thông tin cơ bản/ }).click();

    await page.goto(`/instructor/courses/${courseId}?step=2`);
    await page.getByPlaceholder('Nhập mô tả chi tiết về khóa học...').fill(description);
    await page.locator('#course-thumbnail-url').fill('http://localhost:3000/nexedu-logo.svg');
    await page.getByRole('button', { name: 'Trả phí' }).click();
    await page.getByPlaceholder('Giá (VND)').fill('1200');
    await page.getByRole('button', { name: 'Lưu chi tiết' }).click();
    await expect.poll(async () => (await readCourse(page, courseId)).price).toBe(1200);

    const chapterResponse = await ownerRequest(page, 'post', `/course/api/courses/${courseId}/chapters`, { title: 'Versioned offer' });
    expect(chapterResponse.status()).toBe(201);
    const chapterId = (await chapterResponse.json()).data.id as string;
    const lessonResponse = await ownerRequest(page, 'post', `/course/api/courses/${courseId}/chapters/${chapterId}/lessons`, {
      title: 'Understand the offer change',
      isFree: false,
      sourceType: 'UPLOAD',
      content: 'A paid short lesson with authored text content and a concrete learning outcome.',
    });
    expect(lessonResponse.status()).toBe(201);
    const lessonId = (await lessonResponse.json()).data.id as string;

    const assessmentResponse = await ownerRequest(page, 'post', '/learning/api/assessments', {
      courseId,
      scope: 'FINAL_COURSE',
      purpose: 'COURSE_COMPLETION',
      title: 'Offer update acceptance check',
      description: 'Check understanding of a versioned Course offer.',
      passScore: 80,
      attemptLimit: 3,
      retryDelaySec: 0,
      feedbackPolicy: 'ON_SUBMIT',
      items: [{
        itemKey: 'Q1',
        prompt: 'When does a new Course price become public?',
        choices: [
          { key: 'A', text: 'After Publisher commits the next CourseVersion.' },
          { key: 'B', text: 'As soon as a draft price is saved.' },
        ],
        correctKey: 'A',
        rationale: 'The current CourseVersion remains the serving offer until publish succeeds.',
        points: 1,
      }],
    });
    expect(assessmentResponse.status()).toBe(201);
    const assessment = (await assessmentResponse.json()).data;
    const assessmentRevision1 = assessment.versions[0] as {
      id: string; updatedAt: string;
    };
    const assessmentVersionId = assessmentRevision1.id;
    const assessmentPublishPath = `/learning/api/assessments/${assessment.id}/publish`;
    const missingRevisionPublish = await ownerRequest(page, 'post', assessmentPublishPath, {});
    expect(missingRevisionPublish.status()).toBe(400);

    const revision2Save = await ownerRequest(page, 'put', `/learning/api/assessments/${assessment.id}/draft`, {
      expectedUpdatedAt: assessmentRevision1.updatedAt,
      purpose: 'COURSE_COMPLETION',
      conceptKeys: [],
      skillKeys: [],
      definitionVersion: 'v1',
      sourceReferences: [],
      title: 'Offer update acceptance check R2',
      description: 'The assessment draft changed after revision R1 was reviewed.',
      passScore: 80,
      attemptLimit: 3,
      retryDelaySec: 0,
      feedbackPolicy: 'ON_SUBMIT',
      items: [{
        itemKey: 'Q1',
        prompt: 'When does a new Course price become public?',
        choices: [
          { key: 'A', text: 'After Publisher commits the next CourseVersion.' },
          { key: 'B', text: 'As soon as a draft price is saved.' },
        ],
        correctKey: 'A',
        rationale: 'Only the latest reviewed assessment revision may be published.',
        points: 1,
      }],
    });
    expect(revision2Save.status()).toBe(200);
    const assessmentRevision2 = (await revision2Save.json()).data as {
      id: string; status: string; title: string; updatedAt: string;
    };
    expect(assessmentRevision2).toMatchObject({ id: assessmentVersionId, status: 'DRAFT', title: 'Offer update acceptance check R2' });
    expect(assessmentRevision2.updatedAt).not.toBe(assessmentRevision1.updatedAt);

    const staleRevisionPublish = await ownerRequest(page, 'post', assessmentPublishPath, {
      expectedUpdatedAt: assessmentRevision1.updatedAt,
    });
    expect(staleRevisionPublish.status()).toBe(409);
    const retainedDrafts = await ownerRequest(page, 'get', `/learning/api/assessments/authoring?courseId=${courseId}`);
    expect(retainedDrafts.status()).toBe(200);
    const retainedAssessment = ((await retainedDrafts.json()).data as Array<{
      id: string; versions: Array<{ id: string; status: string; title: string; updatedAt: string }>;
    }>).find((draft) => draft.id === assessment.id);
    expect(retainedAssessment?.versions[0]).toMatchObject({
      id: assessmentVersionId,
      status: 'DRAFT',
      title: 'Offer update acceptance check R2',
      updatedAt: assessmentRevision2.updatedAt,
    });

    const publishAssessmentResponse = await ownerRequest(page, 'post', assessmentPublishPath, {
      expectedUpdatedAt: assessmentRevision2.updatedAt,
    });
    expect(publishAssessmentResponse.status()).toBe(201);
    expect((await publishAssessmentResponse.json()).data).toMatchObject({
      id: assessmentVersionId,
      status: 'PUBLISHED',
      title: 'Offer update acceptance check R2',
      updatedAt: assessmentRevision2.updatedAt,
    });

    const outcome = 'Explain when a saved Course price becomes public';
    const promise = {
      outcomes: [outcome],
      targetLearners: ['Learners comparing a Course offer before purchase'],
      prerequisites: [],
      workload: 'One short text lesson and one final knowledge check',
      guidedLearningMinutes: 8,
      optionalPracticeMinutes: null,
      language: 'en',
      completionSummary: 'Read the lesson and pass the final check.',
      accessibilitySummary: 'Text lesson and keyboard-accessible assessment.',
    };
    const outcomeMappings = [{
      outcome,
      lessonKeys: [`lesson:${lessonId}`],
      assessmentVersionIds: [assessmentVersionId],
      assessmentEvidence: [{ assessmentVersionId, itemKeys: ['Q1'] }],
    }];
    const beforeAuthoringSave = await readCourse(page, courseId);
    const authoringSave = await ownerRequest(page, 'put', `/course/api/courses/${courseId}`, {
      expectedRevision: beforeAuthoringSave.draftRevision,
      authoringDraft: {
        promise,
        completionPolicy: { requiredAssessmentKeys: [assessmentVersionId], outcomeMappings },
      },
    });
    expect(authoringSave.status()).toBe(200);

    const firstPublish = await ownerRequest(page, 'post', `/course/api/courses/${courseId}/publish`, {
      promise,
      requiredAssessmentKeys: [assessmentVersionId],
      outcomeMappings,
    });
    expect(firstPublish.status()).toBe(200);
    expect((await firstPublish.json()).data).toMatchObject({ status: 'PUBLISHED', activeVersionNumber: 1 });
    course = await readCourse(page, courseId);
    expect(course).toMatchObject({ price: 1200, draftPrice: null, activeVersionNumber: 1 });
  }

  const courseId = course.id;
  const title = course.title;
  const firstPrice = course.price;
  const firstVersion = course.activeVersionNumber ?? 0;
  const nextPrice = firstPrice + 600;
  expect(firstVersion).toBeGreaterThan(0);
  expect(course).toMatchObject({ price: firstPrice, draftPrice: null, activeVersionNumber: firstVersion });

  expect(await readPublicCourse(page, course.slug)).toMatchObject({ price: firstPrice, activeVersionNumber: firstVersion });

  await page.goto(`/instructor/courses/${courseId}?step=2`);
  await page.getByRole('button', { name: 'Miễn phí' }).click();
  await expect(page.getByPlaceholder('Giá (VND)')).toHaveValue('0');
  await expect(page.getByPlaceholder('Giá (VND)')).toBeDisabled();
  await page.getByRole('button', { name: 'Lưu chi tiết' }).click();
  await expect.poll(async () => {
    const latest = await readCourse(page, courseId);
    return [latest.price, latest.draftPrice, latest.activeVersionNumber];
  }).toEqual([firstPrice, 0, firstVersion]);

  await page.reload();
  await expect(page.getByPlaceholder('Giá (VND)')).toHaveValue('0');
  expect(await readPublicCourse(page, course.slug)).toMatchObject({ price: firstPrice, activeVersionNumber: firstVersion });

  await page.goto(`/instructor/courses/${courseId}?step=5`);
  await page.getByRole('button', { name: 'Kiểm tra readiness theo Publisher' }).click();
  await expect(page.getByText(/Publisher yêu cầu chỉnh sửa trước khi xuất bản/)).toBeVisible({ timeout: 30_000 });
  course = await readCourse(page, courseId);
  expect(course).toMatchObject({ price: firstPrice, draftPrice: 0, activeVersionNumber: firstVersion });

  await page.goto(`/instructor/courses/${courseId}?step=2`);
  await page.getByRole('button', { name: 'Trả phí' }).click();
  await page.getByPlaceholder('Giá (VND)').fill(String(nextPrice));
  await page.getByRole('button', { name: 'Lưu chi tiết' }).click();
  await expect.poll(async () => {
    const latest = await readCourse(page, courseId);
    return [latest.price, latest.draftPrice, latest.activeVersionNumber];
  }).toEqual([firstPrice, nextPrice, firstVersion]);

  await page.reload();
  await expect(page.getByPlaceholder('Giá (VND)')).toHaveValue(String(nextPrice));
  expect(await readPublicCourse(page, course.slug)).toMatchObject({ price: firstPrice, activeVersionNumber: firstVersion });

  await page.goto(`/instructor/courses/${courseId}?step=5`);
  await page.getByRole('button', { name: 'Kiểm tra readiness theo Publisher' }).click();
  await expect(page.getByText('Publisher xác nhận đã sẵn sàng')).toBeVisible({ timeout: 30_000 });
  course = await readCourse(page, courseId);
  expect(course).toMatchObject({ price: firstPrice, draftPrice: nextPrice, activeVersionNumber: firstVersion });

  await page.setViewportSize({ width: 390, height: 844 });
  const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
  await expect(page.getByRole('button', { name: 'Xuất bản bản cập nhật' })).toBeVisible();
  await page.getByRole('button', { name: 'Xuất bản bản cập nhật' }).click();
  await expect(page.getByRole('dialog')).toContainText('CourseVersion mới');
  await page.getByRole('dialog').getByRole('button', { name: 'Xuất bản bản cập nhật' }).click();
  await page.waitForURL((url: URL) => url.pathname === `/courses/${course.slug}`, { timeout: 60_000 });
  await expect(page.getByText(`${nextPrice.toLocaleString('vi-VN')}đ`, { exact: true })).toBeVisible();

  expect(await readPublicCourse(page, course.slug)).toMatchObject({ price: nextPrice, activeVersionNumber: firstVersion + 1 });
  course = await readCourse(page, courseId);
  expect(course).toMatchObject({ price: nextPrice, draftPrice: null, activeVersionNumber: firstVersion + 1 });
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(nextDevInstrumentationErrors.length).toBeLessThanOrEqual(1);
  if (nextDevInstrumentationErrors.length > 0) {
    test.info().annotations.push({
      type: 'development-runtime',
      description: 'Next.js dev profiling emitted one non-visible negative Performance.measure timestamp while redirecting from CreatorEntryPage.',
    });
  }
});

test('Creator lesson edits survive reload and publish as a new immutable CourseVersion', async ({ page }) => {
  test.setTimeout(180_000);
  const pageErrors: string[] = [];
  const instrumentationErrors: string[] = [];
  const consoleErrors: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('pageerror', (error) => {
    if (error.message.includes("Failed to execute 'measure' on 'Performance':")
      && error.message.includes('CreatorEntryPage')
      && error.message.includes('negative time stamp')) {
      instrumentationErrors.push(error.message);
      return;
    }
    pageErrors.push(error.message);
  });

  await login(page);
  const savedCourses = await ownerRequest(page, 'get', '/course/api/instructor/courses');
  expect(savedCourses.status()).toBe(200);
  const existingCourse = ((await savedCourses.json()).data as Course[])
    .find((item) => item.title.startsWith('P2 published price acceptance') && item.status === 'PUBLISHED');
  expect(existingCourse).toBeTruthy();
  let course = await readCourse(page, existingCourse!.id);
  const currentVersion = course.activeVersionNumber!;
  const revisionText = `This lesson explains the published offer and learner access for CourseVersion ${currentVersion + 1}.`;
  const currentPublic = await readPublicCourse(page, course.slug);
  expect(currentPublic.activeVersionNumber).toBe(currentVersion);

  await page.goto(`/instructor/courses/${course.id}?step=4`);
  const lessonContent = page.getByPlaceholder('Nhập nội dung/mô tả (không bắt buộc)').first();
  await lessonContent.fill(revisionText);
  await page.getByRole('button', { name: 'Lưu mô tả' }).first().click();
  await expect.poll(async () => readLessonContent(page, course.id)).toBe(revisionText);

  await page.reload();
  await expect(page.getByPlaceholder('Nhập nội dung/mô tả (không bắt buộc)').first()).toHaveValue(revisionText);
  const guestBeforePublish = await readPublicCourse(page, course.slug);
  expect(guestBeforePublish).toMatchObject({ price: currentPublic.price, activeVersionNumber: currentVersion });

  await page.goto(`/instructor/courses/${course.id}?step=5`);
  await page.getByRole('button', { name: 'Kiểm tra readiness theo Publisher' }).click();
  await expect(page.getByText('Publisher xác nhận đã sẵn sàng')).toBeVisible({ timeout: 30_000 });
  await page.setViewportSize({ width: 390, height: 844 });
  const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
  await page.getByRole('button', { name: 'Xuất bản bản cập nhật' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Xuất bản bản cập nhật' }).click();
  await page.waitForURL((url: URL) => url.pathname === `/courses/${course.slug}`, { timeout: 60_000 });

  const guestAfterPublish = await readPublicCourse(page, course.slug);
  expect(guestAfterPublish).toMatchObject({ price: currentPublic.price, activeVersionNumber: currentVersion + 1 });
  course = await readCourse(page, course.id);
  expect(course).toMatchObject({ price: currentPublic.price, draftPrice: null, activeVersionNumber: currentVersion + 1 });
  await expect(page.getByRole('heading', { name: course.title })).toBeVisible();
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  expect(instrumentationErrors.length).toBeLessThanOrEqual(1);
});
