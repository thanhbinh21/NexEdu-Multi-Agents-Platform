import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { creatorScenario } from '../helpers/creator-scenario';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('Creator self-publishes; Admin moderates and exchanges private feedback without revoking existing learning', async ({ page, browser }) => {
  test.setTimeout(360_000);
  const s = await creatorScenario();
  const adminContext = await browser.newContext();
  const creatorContext = await browser.newContext();
  const pageErrors: string[] = [];
  for (const context of [adminContext, creatorContext]) {
    context.on('page', (openedPage) => {
      openedPage.on('pageerror', (error) => pageErrors.push(error.name));
      openedPage.on('console', (message) => {
        if (message.type() === 'error') pageErrors.push('console.error');
      });
    });
  }
  let pathId = '';
  try {
    const categories = await s.ok(s.creator.token, '/course/api/categories');
    const categoryId = categories[0].id;
    const title = `${s.marker} post-publication moderation`;
    const content = await s.ok(s.creator.token, '/course/api/courses', 'POST', {
      title, description: 'Development-only article for Creator Path moderation acceptance.',
      price: 0, level: 'BEGINNER', categoryId, creatorResourceKind: 'CONTENT', contentFormat: 'ARTICLE', idempotencyKey: randomUUID(),
    }, 201);
    s.courses.push(content.id);
    const curriculum = await s.ok(s.creator.token, `/course/api/courses/${content.id}/curriculum`);
    const lesson = curriculum.chapters.flatMap((chapter: any) => chapter.lessons)[0];
    const promise = {
      outcomes: [], targetLearners: ['Development learners'], prerequisites: [], workload: 'Five minutes',
      guidedLearningMinutes: 5, optionalPracticeMinutes: null, language: 'en',
      completionSummary: 'Read this article.', accessibilitySummary: 'Text article.',
    };
    const thumbnail = 'http://localhost:3000/nexedu-logo.svg';
    const current = await s.readCourse(content.id);
    await s.ok(s.creator.token, `/course/api/instructor/courses/${content.id}/draft-save`, 'POST', {
      commandId: randomUUID(), expectedRevision: current.draftRevision,
      metadata: { title, description: content.description, thumbnail, price: 0, level: 'BEGINNER', categoryId },
      authoringDraft: {
        creatorContentFormat: 'ARTICLE',
        creatorContentDocument: {
          title, description: content.description, priceVnd: 0,
          lesson: { stableLessonKey: `lesson:${lesson.id}`, title: 'Moderation article', format: 'ARTICLE', source: { kind: 'TEXT', body: 'A development article for verifying snapshot access after post-publication moderation.' } }, practice: [],
        }, promise, completionPolicy: { completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: [] },
      },
    });
    const publishInput = { thumbnail, promise, completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: [] };
    const preflight = await s.ok(s.creator.token, `/course/api/instructor/courses/${content.id}/publish-preflight`, 'POST', publishInput);
    expect(preflight.ready).toBe(true);
    await s.ok(s.creator.token, `/course/api/courses/${content.id}/publish`, 'POST', { ...publishInput, expectedSourceFingerprint: preflight.sourceFingerprint });
    const path = await s.ok(s.creator.token, '/course/api/creator/learning-paths', 'POST', {
      commandId: randomUUID(), expectedRevision: 0,
      document: { schemaVersion: 2, learningMode: 'FREE', title, description: 'Technical acceptance path.', goal: 'Verify moderation preserves learning.', targetAudience: 'Development learners', prerequisites: [], estimatedHours: 1,
        stages: [{ id: randomUUID(), title: 'Read and practice', entries: [{ id: randomUUID(), kind: 'CONTENT', contentId: content.id, context: 'Read this supporting article.' }] }] },
    }, 201);
    pathId = path.id; s.paths.push(pathId);
    const read = () => s.ok(s.creator.token, `/course/api/creator/learning-paths/${pathId}`);
    const creatorPage = await creatorContext.newPage();
    await s.signIn(creatorPage, s.creator.email, `/creator/studio/learning-paths/${pathId}`);
    await expect(creatorPage.getByRole('button', { name: 'Gửi Admin duyệt', exact: true })).toHaveCount(0);
    await creatorPage.getByRole('button', { name: 'Xuất bản lộ trình', exact: true }).click();
    await expect.poll(async () => (await read()).publicRevision).not.toBeNull();
    const published = await read();
    const learner = await s.actor('LEARNER');
    await s.ok(learner.token, `/learning/api/creator-paths/${pathId}/register`, 'POST', { requestKey: randomUUID() }, 201);
    const beforeManifest = await s.ok(learner.token, `/learning/api/creator-paths/${pathId}/manifest`);
    const admin = await adminContext.newPage();
    await s.signIn(admin, process.env.E2E_ADMIN_EMAIL!, `/admin/courses/creator-paths/${pathId}`);
    await admin.getByRole('tab', { name: /Góp ý/ }).click();
    await admin.getByLabel('Tiêu đề góp ý', { exact: true }).fill('Clarify the learning goal');
    await admin.getByLabel('Nội dung góp ý', { exact: true }).fill('Please clarify the goal in the next published revision.');
    await admin.getByRole('button', { name: 'Gửi góp ý', exact: true }).click();
    await expect(admin.getByText('Clarify the learning goal', { exact: true }).first()).toBeVisible();
    await expect.poll(async () => {
      const notifications = await s.ok(s.creator.token, '/notification/api/my?limit=100');
      return notifications.items.some((item: any) => item.metadata?.pathId === pathId && item.metadata?.threadId);
    }, { timeout: 30_000 }).toBe(true);

    await admin.getByRole('button', { name: 'Ẩn lộ trình', exact: true }).click();
    await admin.getByLabel('Lý do ẩn', { exact: true }).fill('Technical moderation scenario: revise the learning goal.');
    await admin.getByRole('dialog').getByRole('button', { name: 'Ẩn lộ trình', exact: true }).click();
    await expect.poll(async () => (await read()).moderationStatus).toBe('HIDDEN');
    expect((await s.call(undefined, `/course/api/creator-learning-paths/${published.slug}`)).response.status()).toBe(404);
    const otherLearner = await s.actor('LEARNER');
    expect((await s.call(otherLearner.token, `/learning/api/creator-paths/${pathId}/register`, 'POST', { requestKey: randomUUID() })).response.status()).toBe(404);
    const afterManifest = await s.ok(learner.token, `/learning/api/creator-paths/${pathId}/manifest`);
    expect(afterManifest.pathFingerprint).toBe(beforeManifest.pathFingerprint);
    expect(afterManifest.contentOrder).toEqual(beforeManifest.contentOrder);
    const beforeEdit = await read();
    await s.ok(s.creator.token, `/course/api/creator/learning-paths/${pathId}/draft-save`, 'POST', {
      commandId: randomUUID(), expectedRevision: beforeEdit.draftRevision,
      document: { ...beforeEdit.document, goal: 'Clarified learning goal after Admin feedback.' },
    });
    const revised = await read();
    await s.ok(s.creator.token, `/course/api/creator/learning-paths/${pathId}/publish`, 'POST', {
      commandId: randomUUID(), expectedRevision: revised.draftRevision, expectedFingerprint: revised.draftFingerprint,
    });
    expect((await read()).moderationStatus).toBe('HIDDEN');
    await creatorPage.reload();
    await expect(creatorPage.getByText('Clarify the learning goal', { exact: true }).first()).toBeVisible();
    await creatorPage.getByLabel('Nội dung phản hồi', { exact: true }).fill('The learning goal has been clarified in the new revision.');
    await creatorPage.getByRole('checkbox', { name: 'Đã cập nhật, chờ kiểm tra', exact: true }).check();
    await creatorPage.getByRole('button', { name: 'Gửi phản hồi', exact: true }).click();
    await admin.reload();
    await admin.getByRole('tab', { name: /Góp ý/ }).click();
    await expect(admin.getByText('The learning goal has been clarified in the new revision.', { exact: true })).toBeVisible();
    await admin.getByRole('button', { name: 'Đánh dấu đã xử lý', exact: true }).click();
    await expect.poll(async () => {
      const threads = await s.ok(s.creator.token, `/course/api/creator/learning-paths/${pathId}/feedback-threads`);
      return threads.find((thread: { subject: string; status: string }) => thread.subject === 'Clarify the learning goal')?.status;
    }).toBe('RESOLVED');
    await admin.getByRole('button', { name: 'Hiện lại lộ trình', exact: true }).click();
    // The unhide confirmation also requires an explicit moderation reason.
    const reason = admin.getByRole('dialog').getByRole('textbox');
    if (await reason.count()) await reason.fill('The revised goal has been checked.');
    await admin.getByRole('dialog').getByRole('button', { name: 'Hiện lại lộ trình', exact: true }).click();
    await expect.poll(async () => (await read()).moderationStatus).toBe('VISIBLE');
    await s.ok(undefined, `/course/api/creator-learning-paths/${published.slug}`);
    await admin.setViewportSize({ width: 375, height: 812 });
    expect(await admin.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await admin.goto('/admin/creator-learning-paths');
    await expect(admin).toHaveURL(/\/admin\/courses/);
    await expect(admin.getByRole('button', { name: 'Lộ trình', exact: true })).toHaveAttribute('aria-pressed', 'true');
    await expect(admin.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await creatorPage.setViewportSize({ width: 390, height: 844 });
    expect(await creatorPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    expect(pageErrors).toEqual([]);
  } finally {
    await adminContext.close(); await creatorContext.close(); await s.cleanup();
  }
});
