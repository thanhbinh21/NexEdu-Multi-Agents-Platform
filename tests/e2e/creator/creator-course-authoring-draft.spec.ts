import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { creatorScenario } from '../helpers/creator-scenario';

let creatorEmail: string;
let scenario: Awaited<ReturnType<typeof creatorScenario>>;
const courseTitle = `Step 1 language regression ${Date.now()}`;
const apiBase = process.env.KONG_BASE_URL || 'http://localhost:8000';
let taskCourseId: string | null = null;

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test.beforeEach(async () => {
  scenario = await creatorScenario();
  creatorEmail = scenario.creator.email;
});

type Course = {
  id: string;
  slug: string;
  title: string;
  status: string;
  categoryId: string | null;
  description: string;
  thumbnail: string;
  draftRevision: number;
  promise?: { language: string } | null;
  authoringDraft: {
    promise: { outcomes: string[]; targetLearners: string[]; completionSummary: string; language: string; [key: string]: unknown };
    completionPolicy: { requiredAssessmentKeys: string[]; outcomeMappings: unknown[] };
  } | null;
};

async function login(page: Page) {
  await scenario.signIn(page, creatorEmail, '/creator/studio/courses');
}

async function accessToken(page: Page) {
  const cookie = (await page.context().cookies()).find((item) => item.name === 'accessToken');
  expect(cookie?.value).toBeTruthy();
  return cookie!.value;
}

async function ownerRequest(page: Page, method: 'get' | 'put' | 'post', path: string, data?: unknown) {
  for (let attempt = 0; ; attempt++) {
    const response = await page.request[method](`${apiBase}${path}`, {
      headers: { Authorization: `Bearer ${await accessToken(page)}` },
      ...(data === undefined ? {} : { data }),
    });
    if (response.status() !== 429 || attempt >= 2) return response;
    const reset = Number(response.headers()['retry-after'] || response.headers()['ratelimit-reset'] || 60);
    await page.waitForTimeout((Math.min(60, Math.max(1, reset)) + 1) * 1000);
  }
}

async function readCourse(page: Page, courseId: string): Promise<Course> {
  const response = await ownerRequest(page, 'get', `/course/api/instructor/courses/${courseId}`);
  expect(response.status()).toBe(200);
  const body = await response.json();
  expect(body.success).toBe(true);
  return body.data as Course;
}

test.afterEach(async ({ page }) => {
  const courseId = taskCourseId;
  taskCourseId = null;
  if (!courseId) return;

  const current = await readCourse(page, courseId);
  if (current.status === 'ARCHIVED') return;
  const archived = await ownerRequest(page, 'post', `/course/api/instructor/courses/${courseId}/draft-archive`, {
    commandId: randomUUID(),
    expectedRevision: current.draftRevision,
    reason: 'Archive the task-owned Step 1 language regression draft after technical verification.',
  });
  expect(archived.status()).toBe(200);
  expect((await readCourse(page, courseId)).status).toBe('ARCHIVED');
});

test.afterEach(async () => { await scenario?.cleanup(); });

test('Step 1 language preserves the saved promise and policy across reload, autosave, and stale writes', async ({ page }) => {
  test.setTimeout(300_000);
  const assessmentTitle = `Retry safety acceptance check ${Date.now()}`;
  const outcome = 'Explain safe retries without duplicating a write';
  const learner = 'Backend developers who own retrying clients';
  const completion = 'Read the lesson and pass the saved knowledge check.';
  const unsavedCompletion = 'Finish the saved lesson and explain why retrying is safe.';
  const description = 'A short backend course used to verify persisted authoring and publish readiness.';
  const thumbnail = 'http://localhost:3000/nexedu-logo.svg';
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await login(page);
  const categoriesResponse = await ownerRequest(page, 'get', '/course/api/categories');
  expect(categoriesResponse.status()).toBe(200);
  const categories = (await categoriesResponse.json()).data as Array<{ id: string }>;
  expect(categories.length).toBeGreaterThan(0);
  const categoryId = categories[0].id;

  const createdResponse = await ownerRequest(page, 'post', '/course/api/courses', {
    title: courseTitle,
    description,
    price: 0,
    level: 'BEGINNER',
    categoryId,
  });
  expect(createdResponse.status()).toBe(201);
  const created = (await createdResponse.json()).data as { id: string };
  const courseId = created.id;
  taskCourseId = courseId;
  let course = await readCourse(page, courseId);

  const chapterResponse = await ownerRequest(page, 'post', `/course/api/courses/${courseId}/chapters`, {
    title: 'Retry safety',
    expectedRevision: course.draftRevision,
  });
  expect(chapterResponse.status()).toBe(201);
  const chapter = (await chapterResponse.json()).data as { id: string };
  course = await readCourse(page, courseId);

  const lessonResponse = await ownerRequest(page, 'post', `/course/api/courses/${courseId}/chapters/${chapter.id}/lessons`, {
    title: 'Idempotent retries',
    isFree: true,
    sourceType: 'UPLOAD',
    content: 'A meaningful development lesson fixture for Step 1 authoring persistence.',
    expectedRevision: course.draftRevision,
  });
  expect(lessonResponse.status()).toBe(201);
  const lesson = (await lessonResponse.json()).data as { id: string };
  course = await readCourse(page, courseId);

  const seededDraft = {
    promise: {
      outcomes: [outcome],
      targetLearners: [learner],
      prerequisites: ['Experience with backend write requests'],
      workload: 'One short technical lesson',
      guidedLearningMinutes: 20,
      optionalPracticeMinutes: 10,
      language: 'en',
      completionSummary: completion,
      accessibilitySummary: 'Readable lesson text with keyboard-accessible controls.',
      supportPromise: { hasDirectSupport: false, supportedTypes: [], supportTermsSummary: 'Self-paced; no direct support.' },
      instructorRelevanceStatement: 'Development fixture for retry safety authoring.',
    },
    completionPolicy: {
      requiredAssessmentKeys: [],
      outcomeMappings: [{
        outcome,
        lessonKeys: [`lesson:${lesson.id}`],
        assessmentVersionIds: [],
        assessmentEvidence: [],
      }],
    },
  };
  await page.goto(`/creator/studio/courses/${courseId}?step=1`);
  const categorySelect = page.locator('#course-category');
  await expect.poll(async () => categorySelect.locator('option').count(), { timeout: 20_000 }).toBeGreaterThan(1);
  await categorySelect.selectOption(categoryId);
  await page.locator('#course-language').selectOption('en');
  await expect.poll(async () => (await readCourse(page, courseId)).categoryId, { timeout: 20_000 }).toBe(categoryId);
  await expect.poll(async () => (await readCourse(page, courseId)).authoringDraft?.promise.language, { timeout: 20_000 }).toBe('en');
  course = await readCourse(page, courseId);

  const seededResponse = await ownerRequest(page, 'put', `/course/api/courses/${courseId}`, {
    thumbnail,
    authoringDraft: seededDraft,
    expectedRevision: course.draftRevision,
  });
  expect(seededResponse.status()).toBe(200);

  await page.goto(`/creator/studio/courses/${courseId}?step=4`);
  const [lessonVideoPicker] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByText('Upload video', { exact: true }).click(),
  ]);
  await lessonVideoPicker.setFiles([]);

  await page.goto(`/creator/studio/courses/${courseId}?step=5`);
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
    completionPolicy: {
      requiredAssessmentKeys: [],
      outcomeMappings: [{ outcome, lessonKeys: [`lesson:${lesson.id}`], assessmentVersionIds: [] }],
    },
  });
  expect(course.draftRevision).toBeGreaterThan(0);

  const originalDraft = course.authoringDraft!;
  const originalLanguage = originalDraft.promise.language;
  const updatedLanguage = originalLanguage === 'en' ? 'ja' : 'en';
  await page.locator('#completion-summary').fill(unsavedCompletion);
  await expect.poll(async () => page.evaluate(({ nextLanguage, nextCompletion }) => Object.values(localStorage).some((value) => {
    try {
      const draft = JSON.parse(value) as { language?: string; completionSummary?: string };
      return draft.language === nextLanguage && draft.completionSummary === nextCompletion;
    } catch {
      return false;
    }
  }), { nextLanguage: originalLanguage, nextCompletion: unsavedCompletion }), { timeout: 10_000 }).toBe(true);
  await page.getByRole('button', { name: 'Bước 1: Cơ bản' }).click();
  await expect(page.locator('#course-language')).toHaveValue(originalLanguage);
  await page.locator('#course-language').selectOption(updatedLanguage);
  await expect.poll(async () => page.evaluate(({ nextLanguage, nextCompletion }) => Object.values(localStorage).some((value) => {
    try {
      const draft = JSON.parse(value) as { language?: string; completionSummary?: string };
      return draft.language === nextLanguage && draft.completionSummary === nextCompletion;
    } catch {
      return false;
    }
  }), { nextLanguage: updatedLanguage, nextCompletion: unsavedCompletion }), { timeout: 10_000 }).toBe(true);
  await expect.poll(async () => (await readCourse(page, courseId)).authoringDraft?.promise.language, { timeout: 20_000 }).toBe(updatedLanguage);
  const languageUpdatedCourse = await readCourse(page, courseId);
  expect(languageUpdatedCourse.authoringDraft?.promise).toEqual({
    ...originalDraft.promise,
    language: updatedLanguage,
  });
  expect(languageUpdatedCourse.authoringDraft?.completionPolicy).toEqual(originalDraft.completionPolicy);

  await page.goto(`/creator/studio/courses/${courseId}?step=5`);
  await page.getByRole('button', { name: 'Khôi phục bản local' }).click();
  await expect(page.locator('#completion-summary')).toHaveValue(unsavedCompletion);
  await page.getByRole('button', { name: /Lưu bản nháp cam kết và mapping/ }).click();
  await expect.poll(async () => (await readCourse(page, courseId)).authoringDraft?.promise.completionSummary, { timeout: 20_000 }).toBe(unsavedCompletion);
  course = await readCourse(page, courseId);
  expect(course.authoringDraft?.promise).toEqual({
    ...originalDraft.promise,
    supportPromise: { hasDirectSupport: false, supportTermsSummary: 'Self-paced; no direct support.' },
    language: updatedLanguage,
    completionSummary: unsavedCompletion,
  });
  expect(course.authoringDraft?.completionPolicy).toEqual(originalDraft.completionPolicy);

  await page.goto(`/creator/studio/courses/${courseId}?step=1`);
  await page.reload();
  await expect(page.locator('#course-language')).toHaveValue(updatedLanguage);

  await page.goto(`/creator/studio/courses/${courseId}?step=5`);
  await page.reload();
  await expect(page.locator('#course-outcomes')).toHaveValue(outcome);
  await expect(page.locator('#target-learners')).toHaveValue(learner);
  await expect(page.locator('#completion-summary')).toHaveValue(unsavedCompletion);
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

  await page.goto(`/creator/studio/courses/${courseId}?step=2`);
  const [thumbnailPicker] = await Promise.all([
    page.waitForEvent('filechooser'),
    page.getByRole('button', { name: 'Chọn ảnh bìa', exact: true }).click(),
  ]);
  await thumbnailPicker.setFiles([]);
  await page.getByPlaceholder('Nhập mô tả chi tiết về khóa học...').fill(description);
  await page.locator('#course-thumbnail-url').fill(thumbnail);
  await page.getByRole('button', { name: 'Lưu chi tiết' }).click({ timeout: 15_000 });
  await expect.poll(async () => {
    const latest = await readCourse(page, courseId);
    return [latest.description, latest.thumbnail];
  }, { timeout: 20_000 }).toEqual([description, thumbnail]);

  await page.goto(`/creator/studio/courses/${courseId}?step=5`);
  await page.getByRole('button', { name: /Kiểm tra readiness theo Publisher/ }).click();
  await expect(page.getByRole('main').getByText(/Publisher xác nhận nội dung đã sẵn sàng/)).toBeVisible({ timeout: 30_000 });
  expect((await readCourse(page, courseId)).status).toBe('DRAFT');

  await page.setViewportSize({ width: 390, height: 844 });
  const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
