import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });
const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
let courseId: string;
let auth: string;
async function call(page: Page, path: string, method = 'GET', data?: unknown) {
  return page.request.fetch(`${gateway}${path}`, { method, headers: { Authorization: `Bearer ${auth}` }, ...(data === undefined ? {} : { data }) });
}
test.beforeEach(async ({ page }) => {
  await page.goto('/login?returnTo=%2Finstructor%2Fcourses');
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_INSTRUCTOR_EMAIL!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/instructor/courses');
  auth = (await page.context().cookies()).find(cookie => cookie.name === 'accessToken')!.value;
  const created = await call(page, '/course/api/courses', 'POST', { title: `UAT curriculum assessment ${randomUUID()}`, description: 'Task-owned technical authoring fixture.', price: 0 });
  expect(created.status()).toBe(201);
  courseId = (await created.json()).data.id;
});
test.afterEach(async ({ page }) => {
  if (courseId) {
    const read = await call(page, `/course/api/instructor/courses/${courseId}`);
    const course = (await read.json()).data;
    expect((await call(page, `/course/api/instructor/courses/${courseId}/draft-archive`, 'POST', { commandId: randomUUID(), expectedRevision: course.draftRevision, reason: 'Archive task-owned curriculum/assessment fixture.' })).status()).toBe(200);
  }
  await call(page, '/auth/logout', 'POST');
  courseId = '';
});

test('Creator can reorder chapters and lessons and remove an unpublished lesson without changing another chapter', async ({ page }) => {
  test.setTimeout(90_000);
  const read = async () => (await (await call(page, `/course/api/instructor/courses/${courseId}`)).json()).data;
  async function create(path: string, title: string) {
    const response = await call(page, path, 'POST', { title, isFree: true, content: 'A development ARTICLE lesson.', expectedRevision: (await read()).draftRevision });
    expect(response.status()).toBe(201); return (await response.json()).data;
  }
  const chapterPath = `/course/api/courses/${courseId}/chapters`;
  const first = await create(chapterPath, 'First development chapter');
  const second = await create(chapterPath, 'Second development chapter');
  const lessonPath = `${chapterPath}/${first.id}/lessons`;
  const lessonA = await create(lessonPath, 'First development lesson');
  const lessonB = await create(lessonPath, 'Second development lesson');
  const chapters = await call(page, `${chapterPath}/reorder`, 'PUT', { chapters: [{ id: second.id, order: 0 }, { id: first.id, order: 1 }], expectedRevision: (await read()).draftRevision });
  expect.soft(chapters.status(), 'Chapter reorder must reach the canonical reorder handler').toBe(200);
  const lessons = await call(page, `${lessonPath}/reorder`, 'PUT', { lessons: [{ id: lessonB.id, order: 0 }, { id: lessonA.id, order: 1 }], expectedRevision: (await read()).draftRevision });
  expect.soft(lessons.status(), 'Lesson reorder must reach the canonical reorder handler').toBe(200);
  expect((await call(page, `${lessonPath}/${lessonB.id}`, 'DELETE', { expectedRevision: (await read()).draftRevision })).status()).toBe(200);
  const curriculum = (await (await call(page, `/course/api/courses/${courseId}/curriculum`)).json()).data;
  if (chapters.ok()) expect(curriculum.chapters.map((chapter: { id: string }) => chapter.id)).toEqual([second.id, first.id]);
  expect(curriculum.chapters.find((chapter: { id: string }) => chapter.id === first.id).lessons.map((lesson: { id: string }) => lesson.id)).toEqual([lessonA.id]);
});

test('Creator publishes a saved assessment with its real policy without publishing the Course', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto(`/instructor/courses/${courseId}?step=5`);
  const panel = page.getByRole('region', { name: 'Assessment authoring' });
  const reloadWorkflow = page.getByRole('button', { name: 'Thử tải lại', exact: true });
  await expect.poll(async () => {
    if (await reloadWorkflow.isVisible()) await reloadWorkflow.click();
    return panel.getByLabel('Tên bài đánh giá', { exact: true }).isEnabled();
  }, { timeout: 20_000 }).toBe(true);
  await expect(panel.getByText('Đang tải bản nháp…', { exact: true })).toHaveCount(0);
  await panel.getByLabel('Tên bài đánh giá', { exact: true }).fill(`Development assessment ${randomUUID()}`);
  await panel.getByLabel('Nội dung câu 1', { exact: true }).fill('Which operation publishes the Course?');
  for (const [key, text] of Object.entries({ A: 'The explicit reviewed Course publish command.', B: 'Saving an assessment.', C: 'Opening the editor.', D: 'Uploading a thumbnail.' })) await panel.getByLabel(`Lựa chọn ${key} câu 1`, { exact: true }).fill(text);
  await panel.getByLabel('A là đáp án đúng', { exact: true }).check();
  await panel.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
  await expect(panel.getByRole('status').filter({ hasText: 'Đã lưu bản nháp đánh giá.' })).toBeVisible();
  const saved = (await (await call(page, `/learning/api/assessments/authoring?courseId=${courseId}`)).json()).data[0].versions[0];
  expect(saved.passScore).toBe(80);
  expect(saved.attemptLimit).toBe(3);
  await page.reload();
  await expect(panel.getByLabel('Nội dung câu 1', { exact: true })).toHaveValue('Which operation publishes the Course?');
  await panel.getByRole('button', { name: 'Publish assessment', exact: true }).click();
  await expect.poll(async () => (await (await call(page, `/learning/api/assessments?courseId=${courseId}`)).json()).data.length, { timeout: 20_000 }).toBe(1);
  const versions = (await (await call(page, `/learning/api/assessments?courseId=${courseId}`)).json()).data;
  expect(versions[0].id).toBe(saved.id);
  expect(versions[0].status).toBe('PUBLISHED');
  const course = (await (await call(page, `/course/api/instructor/courses/${courseId}`)).json()).data;
  expect(course.status).toBe('DRAFT');
  expect(course.activeVersionId).toBeNull();
  expect((await page.request.get(`${gateway}/course/api/courses/${course.slug}`)).status()).toBe(404);
});
