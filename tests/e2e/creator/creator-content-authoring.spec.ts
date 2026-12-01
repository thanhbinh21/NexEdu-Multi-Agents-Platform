import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { creatorScenario } from '../helpers/creator-scenario';

function removeDeletedScenarioCourse(scenario: Awaited<ReturnType<typeof creatorScenario>>, courseId: string) {
  const cleanupIndex = scenario.courses.indexOf(courseId);
  if (cleanupIndex >= 0) scenario.courses.splice(cleanupIndex, 1);
}

test('Creator saves information once and authors Content in three steps', async ({ page }) => {
  test.setTimeout(180_000);
  const scenario = await creatorScenario();
  try {
    await scenario.signIn(page, scenario.creator.email, '/creator/studio/contents/create');
    await expect(page.getByRole('navigation', { name: 'Các bước tạo Content' })).toBeVisible();
    const title = `${scenario.marker} three-step article`;
    const summary = 'A bounded technical fixture verifies the three-step Content authoring workflow.';
    await page.getByRole('radio', { name: /^Bài đọc/ }).check();
    await page.getByLabel('Tên Content').fill(title);
    await page.getByLabel('Tóm tắt').fill(summary);
    await page.getByRole('combobox', { name: 'Danh mục *', exact: true }).click();
    await page.getByRole('option').nth(1).click();
    await page.getByRole('combobox', { name: 'Ngôn ngữ', exact: true }).click();
    await page.getByRole('option', { name: 'English', exact: true }).click();
    await page.getByRole('radio', { name: /^Trả phí/ }).check();
    await page.getByLabel('Giá dự kiến').fill('1000');
    await page.getByRole('button', { name: 'Lưu và tiếp tục', exact: true }).click();
    try {
      await expect(page).toHaveURL(/\/contents\/[^/?]+\?step=2$/);
    } catch (error) {
      // Creation can succeed before a later metadata save fails; retain and archive that exact fixture too.
      const drafts = await scenario.ok(scenario.creator.token, '/course/api/instructor/courses');
      for (const draft of drafts) if (draft.title === title) scenario.courses.push(draft.id);
      throw new Error(`Creation did not navigate: ${await page.getByRole('alert').allTextContents()}`, { cause: error });
    }
    const id = new URL(page.url()).pathname.split('/').pop()!;
    scenario.courses.push(id);
    await expect(page.getByRole('button', { name: /^Bước / })).toHaveCount(3);
    const publishStep = page.getByRole('button', { name: 'Bước 3: Kiểm tra & xuất bản', exact: true });
    await expect(publishStep).toBeDisabled();
    const created = await scenario.readCourse(id);
    expect(created).toMatchObject({ title, description: summary, level: 'BEGINNER' });
    expect(Number(created.draftPrice ?? created.price)).toBe(1000);
    expect(created.categoryId).toBeTruthy();
    expect(created.authoringDraft.promise.language).toBe('en');
    await page.getByRole('button', { name: 'Bước 1: Thông tin', exact: true }).click();
    await expect(page.getByLabel('Tên Content', { exact: true })).toHaveValue(title);
    await expect(page.getByLabel('Tóm tắt', { exact: true })).toHaveValue(summary);
    await expect(page.getByRole('combobox', { name: 'Ngôn ngữ', exact: true })).toHaveText('English');
    const amended = `${summary} Updated without recreating the draft.`;
    await page.getByLabel('Tóm tắt', { exact: true }).fill(amended);
    await page.getByRole('button', { name: 'Lưu thông tin', exact: true }).click();
    await expect.poll(async () => (await scenario.readCourse(id)).description).toBe(amended);
    await page.reload();
    await expect(page.getByLabel('Tóm tắt', { exact: true })).toHaveValue(amended);
    await expect(page.getByRole('combobox', { name: 'Ngôn ngữ', exact: true })).toHaveText('English');
    await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click();
    await expect(page).toHaveURL(/step=2$/);
    await expect(publishStep).toBeDisabled();
    const body = 'This technical article explains durable retries, a stable idempotency key, and checking the original outcome before retrying an uncertain request.';
    await page.locator('textarea[placeholder="Soạn bài đọc chính tại đây."]').fill(body);
    await page.getByRole('button', { name: 'Lưu bài đọc', exact: true }).click();
    await expect(publishStep).toBeEnabled();
    await page.getByRole('button', { name: 'Tiếp tục', exact: true }).click();
    await expect(page).toHaveURL(/step=3$/);
    await expect(page.getByText('Xuất bản Content', { exact: true }).first()).toBeVisible();
    await page.reload();
    await expect(page.getByText('Xuất bản Content', { exact: true }).first()).toBeVisible();
    const draft = await scenario.readCourse(id);
    expect(draft.status).toBe('DRAFT');
    expect(draft.authoringDraft.creatorContentDocument.lesson.source).toEqual({ kind: 'TEXT', body });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally {
    await scenario.cleanup();
  }
});

test('Creator can cancel and then delete an owned draft Content', async ({ page }) => {
  test.setTimeout(180_000);
  const scenario = await creatorScenario();
  try {
    const draft = await scenario.article('CONTENT', false, 'draft deletion');
    await scenario.signIn(page, scenario.creator.email, '/creator/studio/contents');

    const deleteButton = page.getByRole('button', { name: `Xóa Content: ${draft.title}`, exact: true });
    await expect(deleteButton).toBeVisible();

    const otherCreator = await scenario.actor('CREATOR');
    const nonOwnerDelete = await scenario.call(otherCreator.token, `/course/api/courses/${draft.id}`, 'DELETE');
    expect(nonOwnerDelete.response.status()).toBe(403);
    expect(nonOwnerDelete.body.success).toBe(false);

    const unauthorized = await scenario.call(undefined, `/course/api/courses/${draft.id}`, 'DELETE');
    // Kong conceals this protected write route from anonymous callers with 404.
    expect([401, 404]).toContain(unauthorized.response.status());
    expect(unauthorized.body.success).toBe(false);
    expect((await scenario.readCourse(draft.id)).status).toBe('DRAFT');

    await deleteButton.click();
    let dialog = page.getByRole('dialog');
    await expect(dialog.getByRole('heading', { name: 'Xóa Content này?', exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(deleteButton).toBeVisible();
    expect((await scenario.readCourse(draft.id)).status).toBe('DRAFT');

    await deleteButton.click();
    dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Xóa Content', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('heading', { name: draft.title, exact: true })).toHaveCount(0);
    removeDeletedScenarioCourse(scenario, draft.id);
    await page.reload();
    await expect(page.getByRole('heading', { name: draft.title, exact: true })).toHaveCount(0);

    const remaining = await scenario.ok(scenario.creator.token, '/course/api/instructor/courses');
    expect(remaining.some((course: { id: string }) => course.id === draft.id)).toBe(false);

    const repeatedDelete = await scenario.call(scenario.creator.token, `/course/api/courses/${draft.id}`, 'DELETE');
    expect(repeatedDelete.response.status()).toBe(200);
    expect(repeatedDelete.body.success).toBe(true);
    const deletedOwnerRead = await scenario.call(scenario.creator.token, `/course/api/instructor/courses/${draft.id}`);
    expect(deletedOwnerRead.response.status()).toBe(404);
    const staleEdit = await scenario.call(scenario.creator.token, `/course/api/courses/${draft.id}`, 'PUT', {
      title: draft.title,
      description: draft.description,
      expectedRevision: draft.draftRevision ?? 0,
    });
    expect(staleEdit.response.status()).toBe(404);
  } finally {
    await scenario.cleanup();
  }
});

test('Deleting archived published Content preserves learner history and an existing order snapshot', async ({ page, browser }) => {
  test.setTimeout(240_000);
  const scenario = await creatorScenario();
  let historicalLearnerToken: string | undefined;
  let learnerContext: Awaited<ReturnType<typeof browser.newContext>> | undefined;
  try {
    const content = await scenario.article('CONTENT', true, 'archived deletion');
    const learner = await scenario.actor('LEARNER');

    // Read a pre-existing development learner's order history without creating or changing an order.
    const historicalLearner = await scenario.ok(undefined, '/auth/login', 'POST', {
      email: process.env.E2E_STUDENT_FREE_EMAIL,
      password: process.env.E2E_PASSWORD,
    });
    historicalLearnerToken = historicalLearner.accessToken as string;
    const historicalOrders = await scenario.ok(historicalLearnerToken, '/payment/api/orders/my');
    expect(historicalOrders.length, 'the read-only account must have an existing order to snapshot').toBeGreaterThan(0);
    const existingOrder = historicalOrders[0] as { id: string; status: string; amount: number | string };
    const existingOrderSnapshot = { id: existingOrder.id, status: existingOrder.status, amount: existingOrder.amount };

    const published = await scenario.readCourse(content.id);
    expect(published).toMatchObject({ status: 'PUBLISHED', activeVersionId: expect.any(String) });

    await scenario.signIn(page, scenario.creator.email, '/creator/studio/contents');
    const publishedDeleteButton = page.getByRole('button', { name: `Xóa Content: ${content.title}`, exact: true });
    await expect(publishedDeleteButton).toHaveCount(0);

    const publishedDelete = await scenario.call(scenario.creator.token, `/course/api/courses/${content.id}`, 'DELETE');
    expect(publishedDelete.response.status()).toBe(409);
    expect(publishedDelete.body.success).toBe(false);
    expect((await scenario.readCourse(content.id)).status).toBe('PUBLISHED');

    await scenario.ok(learner.token, `/learning/api/courses/${content.id}/enroll`, 'POST', {}, 201);
    const pinBefore = await scenario.ok(learner.token, `/learning/api/courses/${content.id}/enrollment-status`);
    expect(pinBefore).toMatchObject({ status: 'ACTIVE', enrolled: true, courseVersionId: published.activeVersionId });

    const readLearning = () => scenario.ok(learner.token, `/learning/api/learn/${content.id}`);
    const learningBefore = await readLearning();
    expect(learningBefore.course).toMatchObject({
      courseVersionId: published.activeVersionId,
      courseVersionNumber: published.activeVersionNumber,
    });
    const contentSourceBefore = learningBefore.course.creatorContentDocument?.lesson.source;
    expect(contentSourceBefore).toMatchObject({
      kind: 'TEXT',
      body: expect.stringContaining('When an HTTP write times out'),
    });
    const lessonBefore = learningBefore.chapters.flatMap((chapter: { lessons: Array<{ id: string; lessonVersionId?: string; content: string | null; contentType: string | null }> }) => chapter.lessons)
      .find((lesson: { id: string }) => lesson.id === content.lessonId);
    expect(lessonBefore).toBeTruthy();
    const lessonSnapshot = {
      lessonVersionId: lessonBefore.lessonVersionId,
      content: lessonBefore.content,
      contentType: lessonBefore.contentType,
    };
    expect(lessonSnapshot.lessonVersionId).toBeTruthy();
    expect(contentSourceBefore?.kind).toBe('TEXT');
    const canonicalBodyBefore = contentSourceBefore.body;

    await scenario.ok(scenario.admin, `/course/api/admin/courses/${content.id}/status`, 'PATCH', {
      status: 'ARCHIVED',
      reason: 'Archive the scenario-owned published Content before the deletion acceptance flow.',
      commandId: randomUUID(),
    });
    expect((await scenario.readCourse(content.id)).status).toBe('ARCHIVED');
    const pinBeforeDelete = await scenario.ok(learner.token, `/learning/api/courses/${content.id}/enrollment-status`);
    expect(pinBeforeDelete).toEqual(pinBefore);

    await page.reload();
    const archivedDeleteButton = page.getByRole('button', { name: `Xóa Content: ${content.title}`, exact: true });
    await expect(archivedDeleteButton).toBeVisible();
    await archivedDeleteButton.click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Xóa Content', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    await expect(page.getByRole('heading', { name: content.title, exact: true })).toHaveCount(0);
    removeDeletedScenarioCourse(scenario, content.id);
    await page.reload();
    await expect(page.getByRole('heading', { name: content.title, exact: true })).toHaveCount(0);

    const pinAfterDelete = await scenario.ok(learner.token, `/learning/api/courses/${content.id}/enrollment-status`);
    expect(pinAfterDelete).toEqual(pinBeforeDelete);
    const learningAfter = await readLearning();
    expect(learningAfter.course).toMatchObject({
      courseVersionId: published.activeVersionId,
      courseVersionNumber: published.activeVersionNumber,
    });
    expect(learningAfter.course.creatorContentDocument?.lesson.source).toEqual(contentSourceBefore);
    expect(learningAfter.course.creatorContentDocument?.lesson.source.body).toBe(canonicalBodyBefore);
    const lessonAfter = learningAfter.chapters.flatMap((chapter: { lessons: Array<{ id: string; lessonVersionId?: string; content: string | null; contentType: string | null }> }) => chapter.lessons)
      .find((lesson: { id: string }) => lesson.id === content.lessonId);
    expect(lessonAfter).toMatchObject(lessonSnapshot);

    const ordersAfter = await scenario.ok(historicalLearnerToken, '/payment/api/orders/my');
    expect(ordersAfter.some((order: { id: string; status: string; amount: number | string }) =>
      order.id === existingOrderSnapshot.id
      && order.status === existingOrderSnapshot.status
      && order.amount === existingOrderSnapshot.amount,
    )).toBe(true);

    learnerContext = await browser.newContext({ baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000' });
    const learnerPage = await learnerContext.newPage();
    await scenario.signIn(learnerPage, learner.email, `/learn/${content.id}/lesson/${content.lessonId}`);
    await expect(learnerPage.getByText(/When an HTTP write times out/)).toBeVisible();

  } finally {
    if (historicalLearnerToken) await scenario.call(historicalLearnerToken, '/auth/logout', 'POST');
    await learnerContext?.close();
    await scenario.cleanup();
  }
});
