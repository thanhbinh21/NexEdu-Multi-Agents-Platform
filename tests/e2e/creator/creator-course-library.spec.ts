import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { creatorScenario } from '../helpers/creator-scenario';
import { createOnePagePdf } from '../helpers/pdf-fixture';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('a private lesson updates only the selected Course draft and keeps existing learning pinned', async ({ page, browser }) => {
  test.setTimeout(360_000);
  const scenario = await creatorScenario();
  const { token } = scenario.creator;
  try {
    const categories = await scenario.ok(token, '/course/api/categories');
    const description = 'A reusable lesson about retrying HTTP operations safely.';
    const create = async (kind: 'CONTENT' | 'COURSE', suffix: string) => {
      const course = await scenario.ok(token, '/course/api/courses', 'POST', {
        title: scenario.marker + ' ' + suffix,
        description,
        categoryId: categories[0].id,
        creatorResourceKind: kind,
        idempotencyKey: randomUUID(),
        ...(kind === 'CONTENT' ? { contentFormat: 'ARTICLE' } : {}),
      }, 201);
      scenario.courses.push(course.id);
      return course;
    };
    const source = await create('CONTENT', 'Library');
    const a = await create('COURSE', 'Course A');
    const b = await create('COURSE', 'Course B');
    console.info('[creator library fixtures]', { source: source.id, a: a.id, b: b.id });
    const curriculum = (id: string) => scenario.ok(token, `/course/api/courses/${id}/curriculum`);
    const lessonKey = `lesson:${(await curriculum(source.id)).chapters[0].lessons[0].id}`;
    const saveSource = async (body: string) => {
      const prior = await scenario.readCourse(source.id);
      await scenario.ok(token, `/course/api/instructor/courses/${source.id}/draft-save`, 'POST', {
        commandId: randomUUID(),
        expectedRevision: prior.draftRevision,
        authoringDraft: {
          creatorContentFormat: 'ARTICLE',
          creatorContentDocument: {
            title: source.title, description, priceVnd: 0,
            attachments: prior.authoringDraft?.creatorContentDocument?.attachments ?? [],
            practice: [{
              key: 'retry-key', title: 'Retry a write', prompt: 'Identify the key that stays the same.',
              successCriteria: ['Reuse the original key.'], solution: 'Keep the original key.', order: 0,
            }],
            lesson: { stableLessonKey: lessonKey, title: 'Retry safe writes', format: 'ARTICLE', source: { kind: 'TEXT', body } },
          },
        },
      });
      return scenario.readCourse(source.id);
    };
    await saveSource('Keep the original idempotency key when retrying a timed out write.');
    await scenario.signIn(page, scenario.creator.email, `/creator/studio/contents/${source.id}?step=4`);
    await page.getByLabel('Thêm PDF đính kèm cho Content', { exact: true }).setInputFiles({
      name: 'retry-reference.pdf', mimeType: 'application/pdf', buffer: createOnePagePdf(),
    });
    await expect(page.getByText('retry-reference · retry-reference.pdf', { exact: true })).toBeVisible({ timeout: 45_000 });
    const first = await scenario.readCourse(source.id);
    const attachment = first.authoringDraft.creatorContentDocument.attachments[0];
    expect(attachment.filename).toBe('retry-reference.pdf');
    const privateDetail = await scenario.call(undefined, `/course/api/courses/${source.slug}`);
    expect(privateDetail.response.status()).toBe(404);
    const importDraft = async (courseId: string, revision: number, replaceExisting = false) => {
      const target = await scenario.readCourse(courseId);
      const input = {
        commandId: randomUUID(), expectedRevision: target.draftRevision, sourceKind: 'CONTENT',
        sourceContentId: source.id, expectedSourceRevision: revision, replaceExisting,
      };
      const path = `/course/api/instructor/courses/${courseId}/skill-imports`;
      await scenario.ok(token, path, 'POST', input);
      const saved = await scenario.readCourse(courseId);
      await scenario.ok(token, path, 'POST', input);
      expect((await scenario.readCourse(courseId)).draftRevision).toBe(saved.draftRevision);
      return saved;
    };
    await importDraft(a.id, first.draftRevision);
    const draftB = await importDraft(b.id, first.draftRevision);
    const learner = await scenario.actor('LEARNER');
    const thumbnail = `${process.env.E2E_BASE_URL || 'http://localhost:3000'}/nexedu-logo.svg`;
    const beforeThumbnail = await scenario.readCourse(a.id);
    await scenario.ok(token, `/course/api/courses/${a.id}`, 'PUT', {
      thumbnail, expectedRevision: beforeThumbnail.draftRevision,
    });
    const draftA = await scenario.readCourse(a.id);
    const publishedInput = {
      thumbnail, completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: [],
      promise: {
        outcomes: ['Explain how to retry a write safely.'], targetLearners: ['Beginning web developers'], prerequisites: [],
        guidedLearningMinutes: 5, optionalPracticeMinutes: null, workload: 'Five minutes of reading.',
        language: 'en', completionSummary: 'Read the reusable lesson.',
        accessibilitySummary: 'Text lesson.', supportPromise: { hasDirectSupport: false, supportTermsSummary: 'Self-paced lesson.' },
      },
    };
    const publish = async () => {
      const lessonId = (await curriculum(a.id)).chapters[0].lessons[0].id;
      const input = { ...publishedInput, outcomeMappings: [{
        outcome: publishedInput.promise.outcomes[0], lessonKeys: [`lesson:${lessonId}`], assessmentVersionIds: [], assessmentEvidence: [],
      }] };
      const preflight = await scenario.ok(token, `/course/api/instructor/courses/${a.id}/publish-preflight`, 'POST', input);
      expect(preflight.blockers).toEqual([]);
      await scenario.ok(token, `/course/api/courses/${a.id}/publish`, 'POST', {
        ...input, expectedSourceFingerprint: preflight.sourceFingerprint,
      });
      return scenario.readCourse(a.id);
    };
    const published = await publish();
    const publicDetail = await scenario.ok(undefined, `/course/api/courses/${published.slug}`);
    expect(publicDetail.creatorResourceKind).toBe('COURSE');
    expect(publicDetail.activeVersionId).toBe(published.activeVersionId);
    await scenario.ok(learner.token, `/learning/api/courses/${a.id}/enroll`, 'POST', {}, 201);
    const readLearning = () => scenario.ok(learner.token, `/learning/api/learn/${a.id}`);
    const originalLearning = await readLearning();
    const originalLesson = originalLearning.chapters[0].lessons[0];
    expect(originalLesson.creatorContentDocument.practice[0]).toMatchObject({ key: 'retry-key', solutionAvailable: true });
    expect(originalLesson.creatorContentDocument.practice[0]).not.toHaveProperty('solution');
    expect(originalLesson.creatorContentDocument.attachments).toEqual([attachment]);
    await scenario.ok(learner.token, `/learning/api/learn/${a.id}/practices/retry-key/self-check`, 'PUT', {
      courseVersionId: published.activeVersionId, lessonVersionId: originalLesson.lessonVersionId, selfChecked: true,
    });
    const next = await saveSource('Check the outcome before retrying and keep the original idempotency key.');
    expect((await scenario.readCourse(a.id)).draftRevision).toBe(draftA.draftRevision);
    const updatedA = await importDraft(a.id, next.draftRevision, true);
    expect(updatedA.activeVersionId).toBe(published.activeVersionId);
    expect((await scenario.readCourse(b.id)).draftRevision).toBe(draftB.draftRevision);
    const republished = await publish();
    expect(republished.activeVersionId).not.toBe(published.activeVersionId);
    const afterUpdate = await readLearning();
    expect(afterUpdate.course.courseVersionId).toBe(originalLearning.course.courseVersionId);
    expect(originalLearning.course.courseVersionId).toBe(published.activeVersionId);
    expect(afterUpdate.chapters[0].lessons[0].creatorContentDocument.lesson.source.body)
      .toBe('Keep the original idempotency key when retrying a timed out write.');
    expect(afterUpdate.chapters[0].lessons[0].creatorContentDocument.practice[0].selfChecked).toBe(true);
    expect(afterUpdate.chapters[0].lessons[0].creatorContentDocument.attachments).toEqual([attachment]);
    await scenario.ok(token, `/course/api/instructor/courses/${source.id}/draft-archive`, 'POST', {
      commandId: randomUUID(), expectedRevision: next.draftRevision, reason: 'Archive the run-owned private source.',
    });
    expect((await readLearning()).course.courseVersionId).toBe(published.activeVersionId);
    const learnerContext = await browser.newContext({ baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000' });
    try {
      const learnerPage = await learnerContext.newPage();
      await scenario.openLearnerPage(learnerPage, learner, '/dashboard/courses');
      await expect(learnerPage.getByRole('heading', { name: 'Khóa học của tôi', exact: true })).toBeVisible({ timeout: 30_000 });
      const ownedCourse = learnerPage.getByRole('listitem').filter({
        has: learnerPage.getByRole('heading', { name: a.title, exact: true }),
      });
      await ownedCourse.getByRole('link', { name: 'Vào học', exact: true }).click();
      await learnerPage.waitForURL(new RegExp(`/learn/${a.id}/lesson/${originalLesson.id}`));
      const pdf = learnerPage.getByRole('region', { name: 'PDF: retry-reference' });
      await expect(pdf.locator('canvas')).toHaveAttribute('aria-label', /Trang 1 trên 1/, { timeout: 45_000 });
    } finally {
      await learnerContext.close();
    }
    await page.goto(`/creator/studio/courses/${a.id}?step=3`);
    const libraryPanel = page.getByText('Thêm nội dung từ thư viện', { exact: true });
    await expect(libraryPanel).toBeVisible({ timeout: 45_000 }).catch(async (error) => {
      const url = new URL(page.url());
      console.info('Studio route', url.pathname, url.searchParams.get('step'), 'heading',
        await page.locator('main h1').allTextContents());
      throw error;
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(libraryPanel).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  } finally {
    await scenario.cleanup();
  }
});
