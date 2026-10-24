import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { creatorScenario } from '../helpers/creator-scenario';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });
const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
let courseId: string;
let auth: string;
let scenario: Awaited<ReturnType<typeof creatorScenario>>;
async function call(page: Page, path: string, method = 'GET', data?: unknown) {
  return page.request.fetch(`${gateway}${path}`, { method, headers: { Authorization: `Bearer ${auth}` }, ...(data === undefined ? {} : { data }) });
}
test.beforeEach(async ({ page }) => {
  scenario = await creatorScenario();
  auth = scenario.creator.token;
  await scenario.signIn(page, scenario.creator.email, '/creator/studio/courses');
  const created = await call(page, '/course/api/courses', 'POST', { title: `UAT curriculum assessment ${randomUUID()}`, description: 'Task-owned technical authoring fixture.', price: 0 });
  expect(created.status()).toBe(201);
  courseId = (await created.json()).data.id;
  scenario.courses.push(courseId);
});
test.afterEach(async () => {
  await scenario?.cleanup();
  courseId = '';
});

test('Creator can reorder chapters and lessons and remove an unpublished lesson without changing another chapter', async ({ page }) => {
  test.setTimeout(180_000);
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
  const revision = (await read()).draftRevision;
  expect((await call(page, `${lessonPath}/reorder`, 'PUT', { lessons: [{ id: lessonA.id, order: 8 }], expectedRevision: revision - 1 })).status()).toBe(409);
  expect((await read()).draftRevision).toBe(revision);
  const otherCourse = await scenario.ok(auth, '/course/api/courses', 'POST', { title: `${scenario.marker} reorder isolation`, price: 0 }, 201);
  scenario.courses.push(otherCourse.id);
  const otherChapter = await scenario.ok(auth, `/course/api/courses/${otherCourse.id}/chapters`, 'POST', { title: 'Separate Course chapter', expectedRevision: otherCourse.draftRevision }, 201);
  const otherLesson = await scenario.ok(auth, `/course/api/courses/${otherCourse.id}/chapters/${otherChapter.id}/lessons`, 'POST', { title: 'Separate Course lesson', content: 'Bounded development fixture.', expectedRevision: (await scenario.readCourse(otherCourse.id)).draftRevision }, 201);
  const otherRevision = (await scenario.readCourse(otherCourse.id)).draftRevision;
  const mismatch = await call(page, `${chapterPath}/${otherChapter.id}/lessons/reorder`, 'PUT', { lessons: [{ id: otherLesson.id, order: 7 }], expectedRevision: revision });
  expect.soft(mismatch.status(), 'reorder must bind Chapter to the Course whose draft is locked').toBe(404);
  expect((await scenario.readCourse(otherCourse.id)).draftRevision).toBe(otherRevision);
  expect((await read()).draftRevision).toBe(revision);
  const otherCurriculum = await scenario.ok(auth, `/course/api/courses/${otherCourse.id}/curriculum`);
  expect(otherCurriculum.chapters[0].lessons[0].order).toBe(0);
});

test('Creator publishes a saved assessment with its real policy without publishing the Course', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto(`/creator/studio/courses/${courseId}?step=5`);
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
