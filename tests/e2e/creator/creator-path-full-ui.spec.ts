import { expect as baseExpect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { creatorScenario } from '../helpers/creator-scenario';
import type { CreatorLearningPathOwnerDto } from '@lms/types';
const expect = baseExpect.configure({ timeout: 30_000 });

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

async function publishArticleContent(s: Awaited<ReturnType<typeof creatorScenario>>, suffix: string, publish = true) {
  const categories = await s.ok(s.creator.token, '/course/api/categories');
  expect(categories.length).toBeGreaterThan(0);
  const categoryId = categories[0].id;
  const title = `${s.marker} ${suffix}`;
  const description = 'Development article explaining safe HTTP retries and Content access.';
  const content = await s.ok(s.creator.token, '/course/api/courses', 'POST', {
    title, description, price: 0, level: 'BEGINNER', categoryId,
    creatorResourceKind: 'CONTENT', contentFormat: 'ARTICLE', idempotencyKey: randomUUID(),
  }, 201);
  s.courses.push(content.id);
  const curriculum = await s.ok(s.creator.token, `/course/api/courses/${content.id}/curriculum`);
  const lesson = curriculum.chapters.flatMap((chapter: { lessons: Array<{ id: string }> }) => chapter.lessons)[0];
  expect(lesson, 'Content has its system-managed primary lesson').toBeTruthy();
  const thumbnail = `${process.env.E2E_BASE_URL || 'http://localhost:3000'}/nexedu-logo.svg`;
  const promise = {
    outcomes: [], targetLearners: ['Beginning web developers'], prerequisites: ['Basic HTTP'],
    workload: 'Five minutes reading', guidedLearningMinutes: 5, optionalPracticeMinutes: null,
    language: 'en', completionSummary: 'Read the article.', accessibilitySummary: 'Readable text article.',
  };
  const current = await s.readCourse(content.id);
  await s.ok(s.creator.token, `/course/api/instructor/courses/${content.id}/draft-save`, 'POST', {
    commandId: randomUUID(), expectedRevision: current.draftRevision,
    metadata: { title, description, thumbnail, price: 0, level: 'BEGINNER', categoryId },
    authoringDraft: {
      creatorContentFormat: 'ARTICLE',
      creatorContentDocument: {
        title, description, priceVnd: 0,
        lesson: { stableLessonKey: `lesson:${lesson.id}`, title: `${suffix} article`, format: 'ARTICLE',
          source: { kind: 'TEXT', body: 'When an HTTP write times out, keep the original input and request identifier. Query its status before retrying and reuse the idempotency key to avoid duplicate writes.' } },
        practice: [],
      },
      promise, completionPolicy: { completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: [] },
    },
  });
  if (!publish) return s.readCourse(content.id);
  const input = { thumbnail, promise, completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: [] };
  const preflight = await s.ok(s.creator.token, `/course/api/instructor/courses/${content.id}/publish-preflight`, 'POST', input);
  expect(preflight.ready, `Content must pass real owner readiness: ${JSON.stringify(preflight.blockers)}`).toBe(true);
  expect(preflight.blockers).toEqual([]);
  await s.ok(s.creator.token, `/course/api/courses/${content.id}/publish`, 'POST', { ...input, expectedSourceFingerprint: preflight.sourceFingerprint });
  const published = await s.readCourse(content.id);
  expect(published.status).toBe('PUBLISHED');
  expect(published.activeVersionId).toBeTruthy();
  return published;
}

test('Path Q&A dynamically overrides private Content policy and preserves read-only history', async ({ page }) => {
  test.setTimeout(300_000);
  const s = await creatorScenario();
  try {
    const source = await publishArticleContent(s, 'Private Q&A Content', false);
    expect((await s.call(undefined, `/course/api/courses/${source.slug}`)).response.status()).toBe(404);
    const categories = await s.ok(s.creator.token, '/course/api/categories');
    async function publishPath(suffix: string) {
      const product = await s.ok(s.creator.token, '/course/api/courses', 'POST', {title:`${s.marker} ${suffix}`,description:'A Course path containing a private Content snapshot.',price:0,level:'BEGINNER',categoryId:categories[0].id,creatorResourceKind:'COURSE',idempotencyKey:randomUUID()},201);
      s.courses.push(product.id);
      await s.ok(s.creator.token, `/course/api/instructor/courses/${product.id}/skill-imports`, 'POST', {commandId:randomUUID(),expectedRevision:product.draftRevision,sourceKind:'CONTENT',sourceContentId:source.id,expectedSourceRevision:source.draftRevision,replaceExisting:false});
      const thumbnail = `${process.env.E2E_BASE_URL || 'http://localhost:3000'}/nexedu-logo.svg`;
      const current = await s.readCourse(product.id);
      await s.ok(s.creator.token, `/course/api/courses/${product.id}`, 'PUT', {thumbnail,expectedRevision:current.draftRevision});
      const curriculum=await s.ok(s.creator.token, `/course/api/courses/${product.id}/curriculum`);
      const lesson=curriculum.chapters.flatMap((chapter:{lessons:{id:string}[]})=>chapter.lessons)[0];
      const promise={outcomes:['Explain safe HTTP retries.'],targetLearners:['Beginning developers'],prerequisites:[],workload:'Five minutes reading',guidedLearningMinutes:5,optionalPracticeMinutes:null,language:'en',completionSummary:'Read the lesson.',accessibilitySummary:'Plain text lesson.',supportPromise:{hasDirectSupport:false,supportTermsSummary:'Self-paced lesson.'}};
      const input={thumbnail,promise,completionMode:'CONTENT_ONLY',requiredAssessmentKeys:[],outcomeMappings:[{outcome:promise.outcomes[0],lessonKeys:[`lesson:${lesson.id}`],assessmentVersionIds:[],assessmentEvidence:[]}]};
      const preflight=await s.ok(s.creator.token, `/course/api/instructor/courses/${product.id}/publish-preflight`, 'POST',input);
      expect(preflight.blockers).toEqual([]);
      await s.ok(s.creator.token, `/course/api/courses/${product.id}/publish`,'POST',{...input,expectedSourceFingerprint:preflight.sourceFingerprint});
      return {...await s.readCourse(product.id),lessonId:lesson.id};
    }
    const a=await publishPath('Path A'),b=await publishPath('Path B');
    const learner=await s.actor('LEARNER');
    for(const product of [a,b])await s.ok(learner.token,`/learning/api/courses/${product.id}/enroll`,'POST',{},201);
    const list=(courseId:string)=>s.ok(learner.token,`/learning/api/courses/${courseId}/qa`);
    expect((await list(a.id)).permissions.canAsk).toBe(false);
    await s.ok(s.creator.token,`/course/api/courses/${a.id}/qa-configuration`,'PUT',{commandId:randomUUID(),expectedRevision:0,enabled:true});
    expect((await list(a.id)).permissions.canAsk).toBe(true);
    expect((await list(b.id)).permissions.canAsk).toBe(false);
    const input={title:'Question in Path A',content:'Explain this private Content in the current Path.',lessonId:a.lessonId,courseVersionId:a.activeVersionId,idempotencyKey:randomUUID()};
    const question=await s.ok(learner.token,`/learning/api/courses/${a.id}/qa`,'POST',input,201);
    const enrolledCreator=await s.actor('CREATOR');
    await s.ok(enrolledCreator.token,`/learning/api/courses/${a.id}/enroll`,'POST',{},201);
    const learnerComment=await s.ok(enrolledCreator.token,`/learning/api/courses/${a.id}/qa/${question.id}/answers`,'POST',{content:'I am another learner in this Path.',idempotencyKey:randomUUID()},201);
    expect(learnerComment.isOfficialAnswer).toBe(false);
    expect((await s.ok(learner.token,`/learning/api/qa/${question.id}`)).state).toBe('PENDING');
    expect((await s.call(enrolledCreator.token,`/learning/api/creator/questions/${question.id}/note`)).response.status()).toBe(404);
    expect((await list(b.id)).items).toHaveLength(0);
    const forged=await s.call(learner.token,`/learning/api/courses/${b.id}/qa/${question.id}/answers`,'POST',{content:'Wrong Path context',idempotencyKey:randomUUID()});
    expect(forged.response.status()).toBe(409);
    await s.signIn(page,s.creator.email,`/creator/studio/courses/${a.id}?step=5`);
    await page.getByRole('button',{name:'Tắt hỏi đáp',exact:true}).click();
    await page.getByRole('dialog').getByRole('button',{name:'Tắt hỏi đáp',exact:true}).click();
    await expect(page.getByText('Đang chỉ xem lịch sử hỏi đáp',{exact:true})).toBeVisible();
    await page.reload();
    await expect(page.getByText('Đang chỉ xem lịch sử hỏi đáp',{exact:true})).toBeVisible();
    const history=await s.ok(learner.token,`/learning/api/qa/${question.id}`);
    expect(history.content).toBe(input.content);expect(history.permissions.canReply).toBe(false);
    const blocked=await s.call(learner.token,`/learning/api/courses/${a.id}/qa/${question.id}/answers`,'POST',{content:'No writes while disabled',idempotencyKey:randomUUID()});
    expect(blocked.response.status()).toBe(403);
    await page.getByRole('button',{name:'Bật hỏi đáp',exact:true}).click();
    await expect(page.getByText('Đang tiếp nhận hỏi đáp',{exact:true})).toBeVisible();
    expect((await s.ok(learner.token,`/learning/api/qa/${question.id}`)).permissions.canReply).toBe(true);
    expect((await s.readCourse(source.id)).draftRevision).toBe(source.draftRevision);
    expect((await s.readCourse(a.id)).activeVersionId).toBe(a.activeVersionId);
    expect((await s.call(learner.token,`/learning/api/learn/${source.id}`)).response.status()).toBe(403);
  } finally {await s.cleanup();}
});

test('Creator combines four distinct Contents into one self-published path without changing Content versions or access', async ({ page, browser }) => {
  test.setTimeout(360_000);
  const s = await creatorScenario();
  const guestContext = await browser.newContext();
  try {
    const contents = [];
    for (const suffix of ['JavaScript', 'TypeScript', 'REST API', 'Database']) {
      contents.push(await publishArticleContent(s, suffix));
    }
    await s.courseBudget(50);
    await s.signIn(page, s.creator.email, '/creator/studio/learning-paths');
    await page.getByRole('button', { name: 'Tạo lộ trình', exact: true }).click();
    await page.waitForURL(/\/creator\/studio\/learning-paths\/[^/?]+$/);
    const editorUrl = page.url();
    const pathId = new URL(page.url()).pathname.split('/').at(-1)!;
    s.paths.push(pathId);
    const read = async () => await s.ok(s.creator.token, `/course/api/creator/learning-paths/${pathId}`) as CreatorLearningPathOwnerDto;
    const contentIds = (path: CreatorLearningPathOwnerDto) => path.document.stages.flatMap(stage => stage.entries.map(entry => {
      expect(entry.kind).toBe('CONTENT');
      return entry.kind === 'CONTENT' ? entry.contentId : null;
    }));
    const title = `${s.marker} multiple Contents`;
    await page.getByLabel('Tên lộ trình', { exact: true }).fill(title);
    await page.getByLabel('Mô tả', { exact: true }).fill('Four independent Contents combined into optional learning stages.');
    await page.getByRole('textbox', { name: 'Mục tiêu', exact: true }).fill('Connect language foundations with an API and database project.');
    for (let stage = 0; stage < 2; stage++) {
      await page.getByRole('button', { name: 'Thêm chặng', exact: true }).click();
      await page.getByLabel(`Tên chặng ${stage + 1}`, { exact: true }).fill(stage ? 'API and database' : 'Language foundations');
      for (let entry = 0; entry < 2; entry++) await page.getByRole('button', { name: 'Thêm nội dung', exact: true }).nth(stage).click();
    }
    for (let index = 0; index < contents.length; index++) {
      await page.getByRole('combobox', { name: /^Loại nội dung/ }).nth(index).click();
      await page.getByRole('option').filter({ hasText: contents[index].title }).click();
      await page.getByLabel(/^Vì sao nội dung này hữu ích\?/).nth(index).fill(`Apply Content ${index + 1} in the combined project.`);
    }
    await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Đã lưu bản nháp lộ trình. Bạn có thể xuất bản khi sẵn sàng.' })).toBeVisible();
    await page.goto(editorUrl);
    await page.reload();
    await expect(page.getByRole('textbox', { name: 'Tên lộ trình', exact: true })).toHaveValue(title);
    expect(contentIds(await read())).toEqual(contents.map(content => content.id));
    expect((await read()).document).toMatchObject({ schemaVersion: 2, learningMode: 'FREE' });

    await page.getByRole('button', { name: 'Chuyển mục 1 xuống trong chặng 1', exact: true }).click();
    await page.getByRole('button', { name: 'Chuyển chặng 1 xuống', exact: true }).click();
    await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Đã lưu bản nháp lộ trình. Bạn có thể xuất bản khi sẵn sàng.' })).toBeVisible();
    await page.goto(editorUrl);
    const expected = [contents[2], contents[3], contents[1], contents[0]];
    expect(contentIds(await read())).toEqual(expected.map(content => content.id));
    await page.getByRole('button', { name: 'Xuất bản lộ trình', exact: true }).click();
    await expect.poll(async () => (await read()).status).toBe('PUBLISHED');
    const published = await read();
    const guest = await guestContext.newPage();
    await guest.goto('/courses');
    await expect(guest).toHaveURL(/\/creator-paths$/);
    const pathResults = guest.locator('#creator-path-catalog');
    const search = guest.getByRole('textbox', { name: 'Tìm kiếm lộ trình Creator', exact: true });
    await search.fill(title);
    await search.press('Enter');
    await expect.poll(() => new URL(guest.url()).searchParams.get('q')).toBe(title);
    await expect(pathResults.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await pathResults.getByRole('link', { name: 'Xem chi tiết & giá', exact: true }).click();
    await expect(guest.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await expect(guest.getByRole('heading', { name: 'Bạn sẽ nhận được gì từ lộ trình này?', exact: true })).toHaveCount(0);
    const contentActions = guest.locator('[id^="creator-path-entry-"]');
    await expect(contentActions).toHaveCount(4);
    const publishedEntries = published.document.stages.flatMap(stage => stage.entries);
    const publicPath = await s.ok(undefined, `/course/api/creator-learning-paths/${published.slug}`);
    expect(publicPath.stages.flatMap((stage: { entries: Array<{ contentId: string; courseVersionId: string }> }) => stage.entries)
      .map((entry: { contentId: string; courseVersionId: string }) => [entry.contentId, entry.courseVersionId]))
      .toEqual(expected.map(content => [content.id, content.activeVersionId]));
    for (let index = 0; index < expected.length; index++) {
      await expect(contentActions.nth(index)).toHaveAttribute('id', `creator-path-entry-${publishedEntries[index].id}`);
      await expect(contentActions.nth(index)).toHaveText('Học miễn phí');
      await expect(guest.getByText(expected[index].title, { exact: true })).toBeVisible();
      const current = await s.readCourse(expected[index].id);
      expect(current.activeVersionId).toBe(expected[index].activeVersionId);
      expect(Number(current.price)).toBe(Number(expected[index].price));
    }
    const learner = await s.actor('LEARNER');
    expect(await s.ok(learner.token, '/learning/api/my-enrollments')).toEqual([]);
    await s.ok(learner.token, `/course/api/creator-learning-paths/${published.slug}`);
    expect(await s.ok(learner.token, '/learning/api/my-enrollments')).toEqual([]);
    for (const course of contents) {
      expect((await s.call(learner.token, `/learning/api/learn/${course.id}`)).response.status()).toBe(403);
    }
    await s.ok(learner.token, `/learning/api/courses/${contents[0].id}/enroll`, 'POST', {}, 201);
    expect(await s.ok(learner.token, '/learning/api/my-enrollments')).toHaveLength(1);
    const enrolled = await s.ok(learner.token, `/learning/api/learn/${contents[0].id}`);
    expect(enrolled.course.courseVersionId).toBe(contents[0].activeVersionId);
    for (const course of contents.slice(1)) {
      expect((await s.call(learner.token, `/learning/api/learn/${course.id}`)).response.status()).toBe(403);
    }
    await guest.setViewportSize({ width: 390, height: 844 });
    expect(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally {
    await guestContext.close();
    await s.cleanup();
  }
});

test('Creator builds a complete Content path, recovers edits and public availability, and self-publishes', async ({ page, browser }) => {
  test.setTimeout(360_000);
  page.setDefaultTimeout(20_000);
  const s = await creatorScenario();
  const guestContext = await browser.newContext();
  let pathId = '';
  try {
    // Private library articles receive serving snapshots through the Path publish command.
    const contents = [await publishArticleContent(s, 'HTTP foundation', false), await publishArticleContent(s, 'Safe retry practice', false)];
    await s.courseBudget(65);
    await s.signIn(page, s.creator.email, '/creator/studio/learning-paths');
    await page.getByRole('button', { name: 'Tạo lộ trình', exact: true }).click();
    await page.waitForURL(/\/creator\/studio\/learning-paths\/[^/?]+$/);
    const editorUrl = page.url();
    pathId = new URL(page.url()).pathname.split('/').at(-1)!;
    s.paths.push(pathId);
    const endpoint = `/course/api/creator/learning-paths/${pathId}`;
    const read = async () => await s.ok(s.creator.token, endpoint) as CreatorLearningPathOwnerDto;
    const title = `${s.marker} complete HTTP path`;
    await page.getByLabel('Tên lộ trình', { exact: true }).fill(title);
    await page.getByLabel('Mô tả', { exact: true }).fill('A complete development path.\n- Combine two article Contents into learning stages.');
    await page.getByLabel(/^Mục tiêu/).fill('Design a safe HTTP retry strategy and apply it in a small backend project.');
    await page.getByRole('combobox', { name: 'Đối tượng phù hợp', exact: true }).click();
    await page.getByRole('option', { name: 'Người đi làm muốn nâng cao kỹ năng', exact: true }).click();
    await page.getByLabel('Ước lượng thời gian (giờ)').fill('2');
    await page.getByRole('button', { name: 'Thêm ý', exact: true }).click();
    await page.getByLabel('Kết quả nhận được 1', { exact: true }).fill('Design safe HTTP retry boundaries.');
    await page.getByRole('button', { name: 'Thêm ý', exact: true }).click();
    await page.getByLabel('Kết quả nhận được 2', { exact: true }).fill('Apply the policy in a backend project.');
    await page.getByRole('combobox', { name: 'Cách học lộ trình', exact: true }).click();
    await page.getByRole('option', { name: 'Tuần tự — hoàn thành Content trước để mở Content tiếp theo', exact: true }).click();
    for (let stage = 0; stage < 2; stage++) {
      await page.getByRole('button', { name: 'Thêm chặng', exact: true }).click();
      await page.getByLabel(`Tên chặng ${stage + 1}`, { exact: true }).fill(stage ? 'Apply safe retries' : 'Build the foundation');
      await page.getByPlaceholder('Mô tả ngắn nội dung của chặng.', { exact: true }).nth(stage).fill(stage ? 'Apply safe retry boundaries.' : 'Read the HTTP foundation article.');
      await page.getByRole('button', { name: 'Thêm nội dung', exact: true }).nth(stage).click();
    }
    const selectors = page.getByRole('combobox', { name: /^Loại nội dung/ });
    for (let entry = 0; entry < contents.length; entry++) {
      await selectors.nth(entry).click();
      await page.getByRole('option').filter({ hasText: contents[entry].title }).click();
      await page.getByLabel(/^Vì sao nội dung này hữu ích\?/).nth(entry).fill(`Development learning step ${entry + 1}: connect the referenced Content to safe HTTP retries.`);
    }
    const beforeSave = await read();
    await page.getByRole('button', { name: 'Xuất bản lộ trình', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Hãy lưu bản nháp trước khi xuất bản.' })).toBeVisible();
    expect((await read()).draftRevision).toBe(beforeSave.draftRevision);
    expect((await read()).publicRevision).toBe(beforeSave.publicRevision);
    await expect(page).toHaveURL(editorUrl);
    await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Đã lưu bản nháp lộ trình. Bạn có thể xuất bản khi sẵn sàng.' })).toBeVisible();
    await expect(page).toHaveURL(editorUrl);
    await page.reload();
    await expect(page.getByLabel('Tên lộ trình', { exact: true })).toHaveValue(title);
    const saved = await read();
    expect(saved.document.stages).toHaveLength(2);
    expect(saved.document).toMatchObject({ schemaVersion: 2, learningMode: 'SEQUENTIAL', targetAudience: 'Người đi làm muốn nâng cao kỹ năng', estimatedHours: 2 });
    expect(saved.document.learningOutcomes).toEqual(['Design safe HTTP retry boundaries.', 'Apply the policy in a backend project.']);
    expect(saved.document.stages.flatMap(stage => stage.entries).map(entry => entry.kind === 'CONTENT' ? entry.contentId : entry.kind)).toEqual(contents.map(content => content.id));

    await test.step('network failure preserves input and retries the same save', async () => {
      await page.getByLabel(/^Mục tiêu/).fill('Local goal retained during a network failure.');
      const actionUrl = `**/creator/studio/learning-paths/${pathId}`;
      await page.route(actionUrl, route => route.request().method() === 'POST' ? route.abort('failed') : route.continue());
      await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Thử lưu lại', exact: true })).toBeVisible();
      await expect(page.getByLabel(/^Mục tiêu/)).toHaveValue('Local goal retained during a network failure.');
      expect((await read()).draftRevision).toBe(saved.draftRevision);
      await page.unroute(actionUrl);
      await page.getByRole('button', { name: 'Thử lưu lại', exact: true }).click();
      await expect.poll(async () => (await read()).document.goal).toBe('Local goal retained during a network failure.');
      await expect(page.getByRole('status').filter({ hasText: 'Đã lưu bản nháp lộ trình. Bạn có thể xuất bản khi sẵn sàng.' })).toBeVisible();
      await page.goto(editorUrl);
    });

    await test.step('CAS conflict keeps local input until the server revision is explicitly loaded', async () => {
      await expect(page.getByLabel('Tên lộ trình', { exact: true })).toHaveValue(title);
      const current = await read();
      await s.ok(s.creator.token, `${endpoint}/draft-save`, 'POST', {
        commandId: randomUUID(), expectedRevision: current.draftRevision,
        document: { ...current.document, description: 'Concurrent server edit retained for comparison.' },
      });
      await page.getByLabel('Tên lộ trình', { exact: true }).fill(`${title} local stale edit`);
      await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
      await expect(page.getByText('Có bản mới hơn trên máy chủ', { exact: true })).toBeVisible();
      await expect(page.getByLabel('Tên lộ trình', { exact: true })).toHaveValue(`${title} local stale edit`);
      await page.getByText('Xem bản máy chủ', { exact: true }).click();
      await expect(page.locator('pre')).toContainText('Concurrent server edit retained for comparison.');
      await page.getByRole('button', { name: /Nạp revision .* vào biểu mẫu/ }).click();
      await expect(page.getByLabel('Tên lộ trình', { exact: true })).toHaveValue(title);
    });

    const unpublished = await read();
    expect((await s.call(undefined, `/course/api/creator-learning-paths/${unpublished.slug}`)).response.status()).toBe(404);
    const publishActionUrl = `**/creator/studio/learning-paths/${pathId}`;
    await page.route(publishActionUrl, route => route.request().method() === 'POST' ? route.abort('failed') : route.continue());
    await page.getByRole('button', { name: 'Xuất bản lộ trình', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Không thể kết nối để xuất bản.' })).toBeVisible();
    expect((await read()).status).toBe(unpublished.status);
    await page.unroute(publishActionUrl);
    await page.getByRole('button', { name: 'Xuất bản lộ trình', exact: true }).click();
    await expect.poll(async () => (await read()).status).toBe('PUBLISHED');
    await page.waitForURL(url => url.pathname === '/creator/studio/learning-paths');
    await page.goto(editorUrl);
    const published = await read();
    const contentVersions = new Map<string, string>();
    for (const content of contents) {
      const snapshot = await s.readCourse(content.id);
      expect(snapshot.activeVersionId).toBeTruthy();
      contentVersions.set(content.id, snapshot.activeVersionId);
    }
    const guest = await guestContext.newPage();
    await guest.goto('/creator-paths');
    await guest.getByLabel('Tìm kiếm lộ trình Creator', { exact: true }).fill(title);
    for (let search = 0; search < 2; search++) {
      await guest.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
      await expect(guest.getByRole('heading', { name: title, exact: true })).toBeVisible();
    }
    await s.ok(s.creator.token, `${endpoint}/archive`, 'POST', {
      commandId: randomUUID(), expectedRevision: published.draftRevision, reason: 'Scenario-owned public availability recovery check.',
    });
    await guest.goto(`/creator-paths/${published.slug}`);
    await expect(guest.getByRole('heading', { name: 'Chưa tải được lộ trình', exact: true })).toBeVisible();
    await expect(guest.getByRole('button', { name: 'Thử lại', exact: true })).toBeVisible();
    const archived = await read();
    await s.ok(s.creator.token, `${endpoint}/publish`, 'POST', {
      commandId: randomUUID(), expectedRevision: archived.draftRevision, expectedFingerprint: archived.draftFingerprint,
    });
    await guest.getByRole('button', { name: 'Thử lại', exact: true }).click();
    await expect(guest.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await expect(guest.getByRole('heading', { name: 'Bạn sẽ nhận được gì từ lộ trình này?', exact: true })).toBeVisible();
    await expect(guest.getByText('Design safe HTTP retry boundaries.', { exact: true })).toBeVisible();
    await expect(guest.getByText('Apply the policy in a backend project.', { exact: true })).toBeVisible();
    const publicPath = await s.ok(undefined, `/course/api/creator-learning-paths/${published.slug}`);
    expect(publicPath.learningOutcomes).toEqual(['Design safe HTTP retry boundaries.', 'Apply the policy in a backend project.']);
    for (const content of contents) await expect(guest.getByText(content.title, { exact: true })).toBeVisible();
    await expect(guest.getByRole('button', { name: 'Học miễn phí', exact: true })).toHaveCount(2);
    await guest.setViewportSize({ width: 390, height: 844 });
    expect(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    for (const content of contents) expect((await s.readCourse(content.id)).activeVersionId).toBe(contentVersions.get(content.id));
    await page.reload();
    await expect(page.getByRole('button', { name: 'Lưu trữ lộ trình', exact: true })).toBeVisible();
    await page.route(publishActionUrl, route => route.request().method() === 'POST' ? route.abort('failed') : route.continue());
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Lưu trữ lộ trình', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Không thể kết nối để lưu trữ lộ trình.' })).toBeVisible();
    expect((await read()).status).toBe('PUBLISHED');
    await page.unroute(publishActionUrl);
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Lưu trữ lộ trình', exact: true }).click();
    await expect.poll(async () => (await read()).status).toBe('ARCHIVED');
    expect((await s.call(undefined, `/course/api/creator-learning-paths/${published.slug}`)).response.status()).toBe(404);
    await guest.goto(`/courses?q=${encodeURIComponent(title)}`);
    await expect(guest.getByRole('heading', { name: 'Không tìm thấy lộ trình', exact: true })).toBeVisible();
    for (const content of contents) expect((await s.readCourse(content.id)).activeVersionId).toBe(contentVersions.get(content.id));
  } finally {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await guestContext.close();
    await s.cleanup();
  }
});
