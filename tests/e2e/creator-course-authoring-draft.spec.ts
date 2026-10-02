import { expect, test, type Page } from '@playwright/test';

const creatorEmail = process.env.P2_COURSE_AUTHOR_EMAIL || 'p2-course-author@nexedu.test';
const password = process.env.NEXEDU_P2_TEST_PASSWORD || '12345678';
const courseTitle = 'Plan 2 Course authoring draft acceptance';
const apiBase = process.env.KONG_BASE_URL || 'http://localhost:8000';

type Course = {
  id: string;
  slug: string;
  title: string;
  status: string;
  categoryId: string | null;
  description: string;
  thumbnail: string;
  draftRevision: number;
  authoringDraft: {
    promise: { outcomes: string[]; targetLearners: string[]; completionSummary: string };
    completionPolicy: { requiredAssessmentKeys: string[]; outcomeMappings: unknown[] };
  } | null;
};

async function login(page: Page) {
  await page.goto('/login');
  await page.locator('input[type="email"]').fill(creatorEmail);
  await page.locator('input[type="password"]').fill(password);
  await page.locator('button[type="submit"]').click();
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

test('Creator Course promise and assessment drafts survive reload and stale writes', async ({ page }) => {
  test.setTimeout(180_000);
  const assessmentTitle = `Retry safety acceptance check ${Date.now()}`;
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await login(page);
  const coursesResponse = await ownerRequest(page, 'get', '/course/api/instructor/courses');
  expect(coursesResponse.status()).toBe(200);
  const coursesBody = await coursesResponse.json();
  let course = (coursesBody.data as Course[]).find((item) => item.title === courseTitle);

  if (!course) {
    await page.goto('/instructor/courses/create');
    await page.locator('#create-course-form input').fill(courseTitle);
    await page.locator('button[form="create-course-form"]').click();
    await page.waitForURL((url: URL) => /\/instructor\/courses\/[0-9a-f-]+\?step=1/i.test(`${url.pathname}${url.search}`), { timeout: 30_000 });
    course = await readCourse(page, page.url().match(/\/courses\/([0-9a-f-]+)/i)![1]);
  }

  const courseId = course.id;
  await page.goto(`/instructor/courses/${courseId}?step=1`);
  const categorySelect = page.locator('select').first();
  await expect.poll(async () => categorySelect.locator('option').count(), { timeout: 20_000 }).toBeGreaterThan(1);
  const categoryId = await categorySelect.locator('option').nth(1).getAttribute('value');
  expect(categoryId).toBeTruthy();
  await categorySelect.selectOption(categoryId!);
  await page.getByRole('button', { name: /Lưu thông tin cơ bản/ }).click();
  await expect.poll(async () => (await readCourse(page, courseId)).categoryId, { timeout: 20_000 }).toBe(categoryId);

  await page.goto(`/instructor/courses/${courseId}?step=5`);
  const outcome = 'Explain safe retries without duplicating a write';
  const learner = 'Backend developers who own retrying clients';
  const completion = 'Read the lesson and pass the saved knowledge check.';
  await page.locator('#course-outcomes').fill(outcome);
  await page.locator('#target-learners').fill(learner);
  await page.locator('#completion-summary').fill(completion);

  const assessment = page.getByRole('region', { name: 'Assessment authoring' });
  await expect(assessment).toBeVisible();
  await expect(assessment.getByText(/Đang tải bản nháp/)).toHaveCount(0, { timeout: 20_000 });
  await assessment.getByLabel('Tên bài đánh giá').fill(assessmentTitle);
  await assessment.getByLabel('Nội dung câu 1').fill('What should a client do after a write request times out?');
  await assessment.getByLabel('Lựa chọn A câu 1').fill('Check the operation status before retrying.');
  await assessment.getByLabel('Lựa chọn B câu 1').fill('Repeat the write without an idempotency key.');
  await assessment.getByLabel('Lựa chọn C câu 1').fill('Assume the server never received the request.');
  await assessment.getByLabel('Lựa chọn D câu 1').fill('Retry with a new operation identifier.');
  await assessment.getByLabel('A là đáp án đúng').check();
  await assessment.getByRole('button', { name: 'Lưu bản nháp' }).click();
  await expect(assessment.getByRole('status').filter({ hasText: 'Đã lưu bản nháp đánh giá.' })).toBeVisible();

  await page.getByRole('button', { name: /Lưu bản nháp cam kết và mapping/ }).click();
  await expect.poll(async () => {
    const latest = await readCourse(page, courseId);
    return latest.authoringDraft?.promise.outcomes[0];
  }, { timeout: 20_000 }).toBe(outcome);

  course = await readCourse(page, courseId);
  expect(course.authoringDraft).toMatchObject({
    promise: { outcomes: [outcome], targetLearners: [learner], completionSummary: completion },
    completionPolicy: { requiredAssessmentKeys: [], outcomeMappings: [] },
  });
  expect(course.draftRevision).toBeGreaterThan(0);

  await page.reload();
  await expect(page.locator('#course-outcomes')).toHaveValue(outcome);
  await expect(page.locator('#target-learners')).toHaveValue(learner);
  await expect(page.locator('#completion-summary')).toHaveValue(completion);
  await expect(assessment.getByLabel('Tên bài đánh giá')).toHaveValue(assessmentTitle);
  await expect(assessment.getByLabel('Nội dung câu 1')).toHaveValue('What should a client do after a write request times out?');
  await expect(assessment.getByLabel('A là đáp án đúng')).toBeChecked();

  const staleWrite = await ownerRequest(page, 'put', `/course/api/courses/${courseId}`, {
    expectedRevision: course.draftRevision - 1,
    authoringDraft: {
      ...course.authoringDraft!,
      promise: { ...course.authoringDraft!.promise, outcomes: ['Stale overwrite'] },
    },
  });
  expect(staleWrite.status()).toBe(409);
  expect((await readCourse(page, courseId)).authoringDraft?.promise.outcomes).toEqual([outcome]);

  await page.goto(`/instructor/courses/${courseId}?step=2`);
  const description = 'A short backend course used to verify persisted authoring and publish readiness.';
  const thumbnail = 'http://localhost:3000/nexedu-logo.svg';
  await page.getByPlaceholder('Nhập mô tả chi tiết về khóa học...').fill(description);
  await page.locator('#course-thumbnail-url').fill(thumbnail);
  await page.getByRole('button', { name: 'Lưu chi tiết' }).click({ timeout: 15_000 });
  await expect.poll(async () => {
    const latest = await readCourse(page, courseId);
    return [latest.description, latest.thumbnail];
  }, { timeout: 20_000 }).toEqual([description, thumbnail]);

  await page.goto(`/instructor/courses/${courseId}?step=5`);
  await page.getByRole('button', { name: /Kiểm tra readiness theo Publisher/ }).click();
  await expect(page.getByText(/Publisher yêu cầu chỉnh sửa trước khi xuất bản/)).toBeVisible({ timeout: 30_000 });
  const publishAttempt = await ownerRequest(page, 'post', `/course/api/courses/${courseId}/publish`, {
    promise: course.authoringDraft!.promise,
    requiredAssessmentKeys: [],
    outcomeMappings: [],
  });
  expect(publishAttempt.status()).toBe(400);
  const afterFailedPublish = await readCourse(page, courseId);
  expect(afterFailedPublish.status).toBe('DRAFT');
  expect(afterFailedPublish.authoringDraft?.promise.outcomes).toEqual([outcome]);

  await page.setViewportSize({ width: 390, height: 844 });
  const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
