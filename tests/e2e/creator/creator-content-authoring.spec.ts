import { randomUUID } from 'node:crypto';
import { expect, test, type Locator } from '@playwright/test';
import { creatorScenario } from '../helpers/creator-scenario';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

function removeDeletedScenarioCourse(scenario: Awaited<ReturnType<typeof creatorScenario>>, courseId: string) {
  const cleanupIndex = scenario.courses.indexOf(courseId);
  if (cleanupIndex >= 0) scenario.courses.splice(cleanupIndex, 1);
}

async function expectTextareaFits(textarea: Locator) {
  await expect.poll(() => textarea.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeLessThanOrEqual(2);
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

test('Creator practice Markdown fields grow, preview safely, and preserve long text', async ({ page }) => {
  test.setTimeout(180_000);
  const scenario = await creatorScenario();
  await page.addInitScript(() => {
    Object.defineProperty(window, '__practiceMarkdownXss', { configurable: true, value: false, writable: true });
  });
  try {
    const draft = await scenario.article('CONTENT', false, 'practice Markdown authoring');
    await scenario.signIn(page, scenario.creator.email, `/creator/studio/contents/${draft.id}?step=2`);
    await page.getByRole('button', { name: 'Thêm thực hành', exact: true }).click();
    await page.getByLabel('Tên thực hành 1', { exact: true }).fill('Long Markdown exercise');

    const repeatedLines = (label: string) => Array.from({ length: 30 }, (_, index) =>
      `${label} detail ${index + 1}: this line stays visible while the Markdown field grows.`);
    const prompt = [
      '## Practice brief', '', 'A **bold prompt marker** explains the task.', '',
      '- Prompt list marker remains readable.', '',
      '<img src=x onerror="window.__practiceMarkdownXss = true">',
      '',
      ...repeatedLines('Prompt'),
    ].join('\n');
    const criteria = Array.from({ length: 10 }, (_, index) =>
      `- ${index === 0 ? '**Bold criterion marker**: ' : 'Criterion '}${index + 1}: ${'expected output and evidence '.repeat(10)}`,
    ).join('\n');
    const hint = ['**Bold hint marker**', '', '- Hint list marker.', '', ...repeatedLines('Hint')].join('\n');
    const solution = [
      '**Bold solution marker**', '', '- Solution list marker.', '', '```ts',
      'const safeResult = true;', '```', ...repeatedLines('Solution'),
    ].join('\n');
    const fields = [
      { label: 'Đề bài thực hành 1', value: prompt },
      { label: 'Tiêu chí tham khảo 1', value: criteria },
      { label: 'Gợi ý thực hành 1', value: hint },
      { label: 'Lời giải tham khảo 1', value: solution },
    ];

    for (const field of fields) await page.getByLabel(field.label, { exact: true }).fill(field.value);
    for (const field of fields) await expectTextareaFits(page.getByLabel(field.label, { exact: true }));
    await expect(page.getByRole('button', { name: 'Soạn', exact: true })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Xem trước Markdown', exact: true })).toHaveCount(0);
    const promptPreview = page.getByRole('region', { name: 'Đề bài thực hành 1 — Markdown đã định dạng' });
    const criteriaPreview = page.getByRole('region', { name: 'Tiêu chí tham khảo 1 — Markdown đã định dạng' });
    const hintPreview = page.getByRole('region', { name: 'Gợi ý thực hành 1 — Markdown đã định dạng' });
    const solutionPreview = page.getByRole('region', { name: 'Lời giải tham khảo 1 — Markdown đã định dạng' });
    await expect(promptPreview.locator('strong').filter({ hasText: 'bold prompt marker' })).toBeVisible();
    await expect(promptPreview.locator('ul li').filter({ hasText: 'Prompt list marker remains readable.' })).toBeVisible();
    await expect(promptPreview.getByText(/<img src=x onerror=/)).toBeVisible();
    await expect(promptPreview.locator('img[src="x"]')).toHaveCount(0);
    await expect(criteriaPreview.locator('strong').filter({ hasText: 'Bold criterion marker' })).toBeVisible();
    await expect(criteriaPreview.locator('ul li').filter({ hasText: 'Criterion 2:' })).toBeVisible();
    await expect(hintPreview.locator('strong').filter({ hasText: 'Bold hint marker' })).toBeVisible();
    await expect(hintPreview.locator('ul li').filter({ hasText: 'Hint list marker.' })).toBeVisible();
    await expect(solutionPreview.locator('strong').filter({ hasText: 'Bold solution marker' })).toBeVisible();
    await expect(solutionPreview.locator('ul li').filter({ hasText: 'Solution list marker.' })).toBeVisible();
    await expect(solutionPreview.locator('pre[data-language="ts"] code')).toHaveText('const safeResult = true;');
    await expect.poll(() => page.evaluate(() => (window as Window & { __practiceMarkdownXss?: boolean }).__practiceMarkdownXss)).toBe(false);
    await page.getByRole('button', { name: 'Lưu thực hành', exact: true }).click();
    await expect.poll(async () => (await scenario.readCourse(draft.id)).authoringDraft.creatorContentDocument.practice.length).toBe(1);
    await page.reload();
    for (const field of fields) {
      const textarea = page.getByLabel(field.label, { exact: true });
      await expect(textarea).toHaveValue(field.value);
      await expectTextareaFits(textarea);
    }

    const promptField = page.getByLabel('Đề bài thực hành 1', { exact: true });
    const expandedPrompt = `${prompt}\n${repeatedLines('Additional prompt').join('\n')}`;
    await promptField.fill(expandedPrompt);
    await expectTextareaFits(promptField);
    const expandedHeight = await promptField.evaluate((element) => element.clientHeight);
    const shortPrompt = [
      '## Practice brief', '', 'A **bold prompt marker** explains the task.', '',
      '- Prompt list marker remains readable.', '',
      '<img src=x onerror="window.__practiceMarkdownXss = true">',
    ].join('\n');
    await promptField.fill(shortPrompt);
    await expect.poll(() => promptField.evaluate((element) => element.clientHeight)).toBeLessThan(expandedHeight);
    await expectTextareaFits(promptField);
    await expect(promptPreview.locator('strong').filter({ hasText: 'bold prompt marker' })).toBeVisible();
    await expect(promptPreview.locator('ul li').filter({ hasText: 'Prompt list marker remains readable.' })).toBeVisible();
    await expect(promptPreview.getByText(/<img src=x onerror=/)).toBeVisible();
    await expect(promptPreview.locator('img[src="x"]')).toHaveCount(0);
    await expect.poll(() => page.evaluate(() => (window as Window & { __practiceMarkdownXss?: boolean }).__practiceMarkdownXss)).toBe(false);
    for (const field of fields) await expectTextareaFits(page.getByLabel(field.label, { exact: true }));
    await page.setViewportSize({ width: 390, height: 844 });
    for (const field of fields) await expectTextareaFits(page.getByLabel(field.label, { exact: true }));

    await page.getByRole('button', { name: 'Lưu thực hành', exact: true }).click();
    await expect.poll(async () => (await scenario.readCourse(draft.id)).authoringDraft.creatorContentDocument.practice[0].prompt).toBe(shortPrompt);
    await page.reload();
    for (const field of fields) {
      const expected = field.label === 'Đề bài thực hành 1' ? shortPrompt : field.value;
      await expect(page.getByLabel(field.label, { exact: true })).toHaveValue(expected);
      await expectTextareaFits(page.getByLabel(field.label, { exact: true }));
    }
    const saved = (await scenario.readCourse(draft.id)).authoringDraft.creatorContentDocument.practice[0];
    expect(saved).toMatchObject({
      title: 'Long Markdown exercise', prompt: shortPrompt, successCriteria: criteria.split('\n'), hint, solution,
    });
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

test.describe('Content library live read-only regression', () => {

  test('Content library table matches live owner data and filters responsively', async ({ page, request }, testInfo) => {
    test.setTimeout(180_000);
    page.setDefaultTimeout(15_000);
    const { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } = await import('../../../scripts/lib/development-identities.cjs');
    loadDevelopmentIdentityEnv();
    const creator = resolveDevelopmentIdentities().find(({ id }) => id === 'nexedu-canonical-creator');
    expect(creator, 'canonical Development Creator identity must be configured').toBeTruthy();

    const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
    const webOrigin = new URL(process.env.E2E_BASE_URL || 'http://localhost:3000');
    const loginResponse = await request.post(new URL('/auth/login', gateway).toString(), {
      data: { email: creator!.email, password: creator!.password, rememberMe: false },
    });
    expect(loginResponse.status()).toBe(200);
    const login = await loginResponse.json();
    expect(login.success).toBe(true);
    expect(login.data?.user?.role).toBe('CREATOR');
    const accessToken = login.data?.accessToken as string | undefined;
    expect(accessToken).toBeTruthy();
    await page.context().addCookies([{
      name: 'accessToken', value: accessToken!, url: webOrigin.origin, httpOnly: true,
      secure: webOrigin.protocol === 'https:', sameSite: 'Lax',
    }]);
    const authHeaders = { Authorization: `Bearer ${accessToken}` };

    const [courseResponse, pathResponse] = await Promise.all([
      request.get(new URL('/course/api/instructor/courses', gateway).toString(), { headers: authHeaders }),
      request.get(new URL('/course/api/creator/learning-paths', gateway).toString(), { headers: authHeaders }),
    ]);
    expect(courseResponse.status()).toBe(200);
    expect(pathResponse.status()).toBe(200);
    const courseEnvelope = await courseResponse.json();
    const pathEnvelope = await pathResponse.json();
    expect(courseEnvelope.success).toBe(true);
    expect(pathEnvelope.success).toBe(true);

    type ContentRow = {
      id: string; title: string; description: string | null; creatorResourceKind: string;
      contentFormat: string | null; contentHasPdf: boolean; status: string; updatedAt: string;
    };
    type PathRow = { id: string; document: { title: string; stages: Array<{ entries: Array<{ kind: string; contentId?: string }> }> } };
    const ownerRows = courseEnvelope.data as ContentRow[];
    const contentRows = ownerRows.filter((row) => row.creatorResourceKind === 'CONTENT');
    const paths = pathEnvelope.data as PathRow[];
    expect(contentRows.length).toBeGreaterThan(0);
    const newestFirst = (rows: ContentRow[]) => [...rows].sort((left, right) => Date.parse(right.updatedAt) - Date.parse(left.updatedAt));
    const newestContent = newestFirst(contentRows);
    const pathContentIds = (path: PathRow) => new Set(path.document.stages
      .flatMap((stage) => stage.entries).filter((entry) => entry.kind === 'CONTENT')
      .map((entry) => entry.contentId).filter((id): id is string => Boolean(id)));
    const pathWithContent = paths.find((path) => contentRows.some((row) => pathContentIds(path).has(row.id)));

    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.goto('/creator/studio/contents');
    await expect(page.getByRole('heading', { name: 'Nội dung của tôi', exact: true })).toBeVisible();
    const stats = page.getByRole('region', { name: 'Thống kê nội dung' });
    const panel = page.getByRole('region', { name: 'Danh sách nội dung' });
    const table = page.getByRole('table', { name: 'Danh sách nội dung của tôi' });
    const search = page.getByRole('searchbox', { name: 'Tìm nội dung' });
    const status = page.getByRole('combobox', { name: 'Lọc trạng thái nội dung' });
    const type = page.getByRole('combobox', { name: 'Lọc loại nội dung' });
    const pathFilter = page.getByRole('combobox', { name: 'Lọc lộ trình' });
    const sort = page.getByRole('combobox', { name: 'Sắp xếp nội dung' });
    const pageSize = page.getByRole('combobox', { name: 'Số dòng mỗi trang' });
    await expect(stats).toBeVisible();
    await expect(panel).toBeVisible();
    await expect(table).toBeVisible({ timeout: 30_000 });
    await expect(search).toBeVisible();
    for (const control of [status, type, pathFilter, sort, pageSize]) await expect(control).toBeVisible();

    const rowLinks = () => table.getByRole('link', { name: 'Mở Studio', exact: true });
    async function visibleIds(): Promise<string[]> {
      const links = await rowLinks().all();
      const ids: string[] = [];
      for (const link of links) {
        const href = await link.getAttribute('href');
        expect(href).toBeTruthy();
        const id = decodeURIComponent(new URL(href!, webOrigin).pathname.split('/').at(-1)!);
        expect(href).toBe(`/creator/studio/contents/${encodeURIComponent(id)}`);
        ids.push(id);
      }
      return ids;
    }
    async function expectRows(expected: ContentRow[], limit = 10, pageNumber = 1): Promise<void> {
      const expectedIds = newestFirst(expected).slice((pageNumber - 1) * limit, pageNumber * limit).map(({ id }) => id).sort();
      await expect.poll(async () => (await visibleIds()).sort()).toEqual(expectedIds);
    }

    const published = contentRows.filter((row) => row.status === 'PUBLISHED');
    const drafts = contentRows.filter((row) => row.status === 'DRAFT');
    const archived = contentRows.filter((row) => row.status === 'ARCHIVED');
    const statValues = [contentRows.length, published.length, drafts.length, archived.length];
    for (const value of new Set(statValues)) {
      await expect(stats.getByText(String(value), { exact: true })).toHaveCount(statValues.filter((item) => item === value).length);
    }
    await expectRows(contentRows);
    expect(await rowLinks().count()).toBe(Math.min(10, contentRows.length));
    expect(pathWithContent, 'live owner paths should expose at least one direct Content relationship for the filter').toBeTruthy();

    const accentRow = contentRows.find((row) => row.title.normalize('NFD').replace(/\p{M}/gu, '') !== row.title);
    const searchRow = accentRow ?? contentRows[0];
    await search.fill(searchRow.title);
    await expectRows(contentRows.filter((row) => row.title === searchRow.title));
    if (accentRow) {
      await search.fill(accentRow.title.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').replace(/Đ/g, 'D'));
      await expect(table.getByRole('row').filter({ hasText: accentRow.title })).toBeVisible();
    }
    await search.fill('nexedu-content-table-no-match-8f41');
    await expect(rowLinks()).toHaveCount(0);
    await expect(panel.getByText(/Không tìm thấy|Chưa có nội dung/u)).toBeVisible();
    await panel.getByRole('button', { name: /Xóa bộ lọc|Xóa tìm kiếm/u }).click();
    await expectRows(contentRows);
    if (contentRows.length > 10) {
      await page.getByRole('button', { name: 'Trang tiếp theo', exact: true }).click();
      await expectRows(contentRows, 10, 2);
    }

    await status.focus();
    await status.press('ArrowDown');
    await status.press('ArrowDown');
    await status.press('Enter');
    await expectRows(published);
    await status.click();
    await page.getByRole('option', { name: /Bản nháp/u }).click();
    await expectRows(drafts);
    await status.click();
    await page.getByRole('option', { name: 'Đã lưu trữ', exact: true }).click();
    await expectRows(archived);
    await status.click();
    await page.getByRole('option', { name: /Mọi trạng thái|Mọi lộ trình|Mọi loại nội dung/u }).click();
    await expectRows(contentRows);

    await sort.click();
    await page.getByRole('option', { name: 'Cập nhật mới nhất', exact: true }).click();
    const visibleDates = (await visibleIds()).map((id) => Date.parse(contentRows.find((row) => row.id === id)!.updatedAt));
    expect(visibleDates).toEqual([...visibleDates].sort((left, right) => right - left));

    await pathFilter.click();
    await page.getByRole('option', { name: pathWithContent!.document.title, exact: true }).click();
    const pathIds = pathContentIds(pathWithContent!);
    await expectRows(contentRows.filter((row) => pathIds.has(row.id)));
    await pathFilter.click();
    await page.getByRole('option', { name: /Mọi trạng thái|Mọi lộ trình|Mọi loại nội dung/u }).click();
    await expectRows(contentRows);

    await type.click();
    await page.getByRole('option', { name: 'Video', exact: true }).click();
    await expectRows(contentRows.filter((row) => row.contentFormat === 'VIDEO'));
    await type.click();
    await page.getByRole('option', { name: 'Bài đọc', exact: true }).click();
    await expectRows(contentRows.filter((row) => row.contentFormat === 'ARTICLE' && !row.contentHasPdf));
    await type.click();
    await page.getByRole('option', { name: 'PDF', exact: true }).click();
    await expectRows(contentRows.filter((row) => row.contentHasPdf));
    await type.click();
    await page.getByRole('option', { name: 'Chưa phân loại', exact: true }).click();
    await expectRows(contentRows.filter((row) => !row.contentFormat && !row.contentHasPdf));
    await type.click();
    await page.getByRole('option', { name: /Mọi trạng thái|Mọi lộ trình|Mọi loại nội dung/u }).click();

    await pageSize.click();
    await page.getByRole('option', { name: '20', exact: true }).click();
    await expectRows(contentRows, 20);
    await pageSize.click();
    await page.getByRole('option', { name: '50', exact: true }).click();
    await expectRows(contentRows, 50);
    await page.getByRole('button', { name: /Tải lại|Làm mới/u }).click();
    await expectRows(contentRows, 50);
    await expect(page.getByRole('button', { name: 'Làm mới', exact: true })).toBeEnabled({ timeout: 30_000 });
    await pageSize.click();
    await page.getByRole('option', { name: '10', exact: true }).click();
    await expectRows(contentRows);

    for (const [width, height] of [[768, 900], [375, 812]] as const) {
      await page.setViewportSize({ width, height });
      const widths = await page.evaluate(() => ({ body: document.body.scrollWidth, root: document.documentElement.scrollWidth, viewport: innerWidth }));
      expect(Math.max(widths.body, widths.root)).toBeLessThanOrEqual(widths.viewport);
      await expect(panel).toBeVisible();
    }
    const desktop = testInfo.outputPath('creator-content-library-desktop.png');
    await page.setViewportSize({ width: 1779, height: 1000 });
    const expandNavigation = page.getByRole('button', { name: 'Mở rộng thanh điều hướng', exact: true });
    if (await expandNavigation.isVisible()) await expandNavigation.click();
    await expect(page.getByRole('button', { name: 'Thu gọn thanh điều hướng', exact: true })).toBeVisible();
    await expect.poll(() => page.getByRole('complementary', { name: 'Thanh điều hướng Creator Studio' }).evaluate((node) => Math.round(node.getBoundingClientRect().width))).toBe(256);
    await page.locator('#creator-main-content').evaluate((node) => { if (node.parentElement) node.parentElement.scrollTop = 0; });
    await page.screenshot({ path: desktop, fullPage: true });
    await testInfo.attach('Creator Content library desktop', { path: desktop, contentType: 'image/png' });
    await page.setViewportSize({ width: 375, height: 812 });
    const mobile = testInfo.outputPath('creator-content-library-mobile.png');
    await page.locator('#creator-main-content').evaluate((node) => { if (node.parentElement) node.parentElement.scrollTop = 0; });
    await page.screenshot({ path: mobile, fullPage: true });
    await testInfo.attach('Creator Content library mobile', { path: mobile, contentType: 'image/png' });
    console.log('Creator Content library screenshots:', desktop, mobile);
  });
});
