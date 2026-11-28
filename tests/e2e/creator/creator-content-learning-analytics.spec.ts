import { randomUUID } from 'node:crypto';
import { expect as baseExpect, test } from '@playwright/test';
import { creatorScenario } from '../helpers/creator-scenario';

const expect = baseExpect.configure({ timeout: 15_000 });

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('Creator Content analytics isolates questions and private notes, then publishes a version-bound FAQ', async ({ page, browser }) => {
  test.setTimeout(360_000);
  page.setDefaultTimeout(25_000);
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  await expect.poll(async () => (await page.request.get(`${gateway}/auth/readyz`)).status(), {
    timeout: 60_000,
    intervals: [250, 500, 1_000, 2_000],
    message: 'Auth must be ready before development identities are created',
  }).toBe(200);
  const scenario = await creatorScenario();
  const otherCreator = await scenario.actor('CREATOR');
  const learner = await scenario.actor('LEARNER');
  const baseURL = process.env.E2E_BASE_URL || 'http://localhost:3000';
  const suffix = randomUUID().slice(0, 8);
  const title = `${scenario.marker} analytics ${suffix}`;
  const questionTitle = `How should I scope this analytics question ${suffix}?`;
  const questionBody = 'This question is a bounded development fixture for Creator analytics and FAQ acceptance.';
  const privateNote = `Private Creator note ${suffix}; only the Content owner can read it.`;
  const faqAnswer = 'Keep the question attached to the published Content version, then write a reviewed answer in the FAQ editor.';
  let courseId: string | undefined;
  const learnerId = learner.id;
  let creatorContext: Awaited<ReturnType<typeof browser.newContext>> | undefined;
  let learnerContext: Awaited<ReturnType<typeof browser.newContext>> | undefined;
  let otherContext: Awaited<ReturnType<typeof browser.newContext>> | undefined;

  try {
    const categories = await scenario.ok(scenario.creator.token, '/course/api/categories');
    const created = await scenario.ok(scenario.creator.token, '/course/api/courses', 'POST', {
      title,
      description: 'Development-only Content for verifying Creator learning analytics, private question notes, and version-pinned FAQ publishing.',
      price: 0,
      level: 'BEGINNER',
      categoryId: categories[0].id,
      creatorResourceKind: 'CONTENT',
      contentFormat: 'ARTICLE',
      idempotencyKey: randomUUID(),
    }, 201);
    courseId = created.id;
    scenario.courses.push(courseId!);

    const curriculum = await scenario.ok(scenario.creator.token, `/course/api/courses/${courseId}/curriculum`);
    const primaryLesson = curriculum.chapters.flatMap((chapter: { lessons: Array<{ id: string }> }) => chapter.lessons)[0];
    expect(primaryLesson, 'Content must use its single system-managed primary lesson').toBeTruthy();

    const document = {
      title,
      description: 'A short development article used to verify Creator question analytics and FAQ ownership.',
      priceVnd: 0,
      lesson: {
        stableLessonKey: `lesson:${primaryLesson.id}`,
        title: 'Read the Content and ask a question',
        format: 'ARTICLE',
        source: { kind: 'TEXT', body: 'This article is a technical fixture. Learners can ask a question about its content, and the owner can convert that question into a reviewed FAQ.' },
      },
      practice: [],
    };
    const promise = {
      outcomes: [],
      targetLearners: ['Development learner scenario'],
      prerequisites: [],
      workload: 'Five minutes of reading',
      guidedLearningMinutes: 5,
      optionalPracticeMinutes: null,
      language: 'en',
      completionSummary: 'Read the short ARTICLE.',
      accessibilitySummary: 'Plain text ARTICLE for technical verification.',
      supportPromise: {
        hasDirectSupport: true,
        supportedTypes: ['QA_QUESTION'],
        expectedResponseWindowHours: null,
        supportTermsSummary: 'Development fixture only; no human response-time promise is made.',
      },
    };
    const thumbnail = `${baseURL}/nexedu-logo.svg`;
    const current = await scenario.readCourse(courseId);
    await scenario.ok(scenario.creator.token, `/course/api/instructor/courses/${courseId}/draft-save`, 'POST', {
      commandId: randomUUID(),
      expectedRevision: current.draftRevision,
      metadata: { title, description: document.description, thumbnail, price: 0, level: 'BEGINNER', categoryId: categories[0].id },
      authoringDraft: {
        creatorContentFormat: 'ARTICLE',
        creatorContentDocument: document,
        promise,
        completionPolicy: { completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: [] },
      },
    });
    const publishInput = { completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: [], thumbnail, promise };
    const preflight = await scenario.ok(scenario.creator.token, `/course/api/instructor/courses/${courseId}/publish-preflight`, 'POST', publishInput);
    expect(preflight.ready, JSON.stringify(preflight.blockers)).toBe(true);
    expect(preflight.blockers).toEqual([]);
    await scenario.ok(scenario.creator.token, `/course/api/courses/${courseId}/publish`, 'POST', {
      ...publishInput,
      expectedSourceFingerprint: preflight.sourceFingerprint,
    });
    const published = await scenario.readCourse(courseId);
    expect(published.status).toBe('PUBLISHED');
    expect(published.activeVersionId).toBeTruthy();

    await scenario.ok(learner.token, `/learning/api/courses/${courseId}/enroll`, 'POST', {}, 201);
    const question = await scenario.ok(learner.token, `/learning/api/courses/${courseId}/qa`, 'POST', {
      title: questionTitle,
      content: questionBody,
      idempotencyKey: randomUUID(),
    }, 201);
    console.info('[creator-content-learning-analytics fixture]', JSON.stringify({
      creatorId: scenario.creator.id,
      otherCreatorId: otherCreator.id,
      learnerId,
      courseId,
      courseVersionId: published.activeVersionId,
      lessonId: primaryLesson.id,
      questionId: question.id,
    }));

    creatorContext = await browser.newContext({ baseURL });
    const creatorPage = await creatorContext.newPage();
    const creatorPageErrors: string[] = [];
    creatorPage.on('pageerror', (error) => creatorPageErrors.push(error.message));
    await scenario.signIn(creatorPage, scenario.creator.email, `/creator/studio/qa?courseId=${courseId}&questionId=${question.id}`);
    const questionThread = creatorPage.locator(`#qa-question-${question.id}`);
    await expect(questionThread).toHaveAttribute('aria-current', 'true');
    await questionThread.locator('summary').press('Enter');
    await expect(questionThread).not.toHaveAttribute('open');
    await questionThread.locator('summary').press('Enter');
    await expect(questionThread).toHaveAttribute('open', '');
    await expect(creatorPage.getByRole('button', { name: /Cần xử lý/ })).toContainText('1');
    await creatorPage.getByRole('button', { name: /Cần xử lý/ }).click();
    await expect(questionThread).toBeVisible();
    await creatorPage.getByRole('combobox', { name: 'Loại bộ lọc thời gian' }).click();
    await creatorPage.getByRole('option', { name: 'Theo ngày' }).click();
    const vietnamDate = await creatorPage.evaluate(() => new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date()));
    await creatorPage.getByLabel('Chọn ngày').fill(vietnamDate);
    await expect(questionThread).toBeVisible();
    await creatorPage.getByRole('combobox', { name: 'Loại bộ lọc thời gian' }).click();
    await creatorPage.getByRole('option', { name: 'Theo tháng' }).click();
    await creatorPage.getByLabel('Chọn tháng').fill(vietnamDate.slice(0, 7));
    await expect(questionThread).toBeVisible();
    await creatorPage.getByRole('combobox', { name: 'Loại bộ lọc thời gian' }).click();
    await creatorPage.getByRole('option', { name: 'Theo năm' }).click();
    await creatorPage.getByLabel('Nhập năm').fill(vietnamDate.slice(0, 4));
    await expect(questionThread).toBeVisible();
    await creatorPage.setViewportSize({ width: 390, height: 844 });
    expect(await creatorPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await creatorPage.setViewportSize({ width: 1280, height: 800 });
    await creatorPage.getByRole('button', { name: /Danh sách câu hỏi/ }).click();

    const answerContent = 'The owner has reviewed this development question and can now pin a version-specific FAQ.';
    await questionThread.getByLabel('Trả lời học viên').fill(answerContent);
    await questionThread.getByRole('button', { name: 'Trả lời', exact: true }).click();
    await expect(questionThread.getByLabel('Trả lời học viên')).toHaveValue('');
    await expect(questionThread.getByText(answerContent, { exact: true })).toBeVisible();
    await expect(creatorPage.getByRole('button', { name: /Cần xử lý/ })).toContainText('0');
    const answeredThreads = await scenario.ok(scenario.creator.token, `/learning/api/courses/${courseId}/qa?courseVersionId=${published.activeVersionId}`);
    const answer = answeredThreads.find((item: { id: string }) => item.id === question.id).answers.find((item: { content: string }) => item.content === answerContent);
    expect(answer.isInstructor).toBe(true);

    const ownerAnalytics = await scenario.ok(scenario.creator.token, '/learning/api/creator/content-analytics?days=30');
    const analyticsContent = ownerAnalytics.contents.find((content: { contentId: string }) => content.contentId === courseId);
    expect(analyticsContent).toBeTruthy();
    expect(analyticsContent.versions.find((version: { courseVersionId: string }) => version.courseVersionId === published.activeVersionId))
      .toMatchObject({ questionCount: 1, unansweredQuestionCount: 0 });
    await expect(creatorPage.locator('a[href="/creator/studio/contents"]')).toBeVisible();
    await expect(creatorPage.locator('a[href="/creator/studio/learning-paths"]')).toBeVisible();
    await expect(creatorPage.getByRole('button', { name: /Nội dung cũ/ })).toHaveCount(0);
    await expect(creatorPage.locator('a[href="/creator/studio/courses"]')).toHaveCount(0);
    await expect(creatorPage.locator('a[href="/creator/studio/skills"]')).toHaveCount(0);
    await expect(creatorPage.locator('a[href="/creator/studio/reviews"]')).toHaveCount(1);
    await creatorPage.goto('/creator/studio');
    await expect(creatorPage.locator('main')).toContainText('Nội dung cập nhật gần đây');
    await expect(creatorPage.getByText('Bài nộp lịch sử chờ chấm', { exact: true })).toHaveCount(0);
    await expect(creatorPage.getByText(/rà soát bài nộp từ các khóa học lịch sử/i)).toHaveCount(0);
    await expect(creatorPage.locator('a[href="/creator/studio/reviews"]')).toHaveCount(1);
    await creatorPage.goto('/creator/studio/learning-analytics');
    await expect(creatorPage.getByRole('heading', { name: 'Hoạt động học viên theo lộ trình', exact: true })).toBeVisible();
    await creatorPage.goto('/creator/studio/qa');
    const questionCard = creatorPage.locator('article').filter({ has: creatorPage.getByRole('heading', { name: questionTitle, exact: true }) });
    await expect(questionCard).toBeVisible();
    await expect(questionCard).toContainText('Đã trả lời');
    await expect(creatorPage.getByRole('link', { name: new RegExp(title) })).toBeVisible();
    await questionCard.getByLabel('Ghi chú riêng').fill(privateNote);
    await questionCard.getByRole('button', { name: 'Lưu ghi chú', exact: true }).click();
    await expect(creatorPage.getByRole('status').filter({ hasText: 'Đã lưu ghi chú riêng cho bạn.' })).toBeVisible();
    await creatorPage.reload();
    const persistedQuestion = creatorPage.locator('article').filter({ has: creatorPage.getByRole('heading', { name: questionTitle, exact: true }) });
    await expect(persistedQuestion.getByLabel('Ghi chú riêng')).toHaveValue(privateNote);

    otherContext = await browser.newContext({ baseURL });
    const otherPage = await otherContext.newPage();
    await scenario.signIn(otherPage, otherCreator.email, '/creator/studio/learning-analytics');
    await expect(otherPage.getByRole('heading', { name: 'Chưa có hoạt động học theo lộ trình', exact: true })).toBeVisible();
    await expect(otherPage.getByText(questionTitle, { exact: true })).toHaveCount(0);
    const otherAnalytics = await scenario.ok(otherCreator.token, '/learning/api/creator/content-analytics?days=30');
    expect(otherAnalytics.contents).toEqual([]);
    expect(otherAnalytics.questions).toEqual([]);
    const privateNoteAttempt = await scenario.call(otherCreator.token, `/learning/api/creator/questions/${question.id}/note`, 'PUT', { note: 'Cross-owner access must fail.' });
    expect(privateNoteAttempt.response.status()).toBe(403);
    const faqReadAttempt = await scenario.call(otherCreator.token, `/learning/api/courses/${courseId}/faqs?courseVersionId=${published.activeVersionId}`);
    expect(faqReadAttempt.response.status()).toBe(403);

    await persistedQuestion.getByRole('link', { name: 'Soạn FAQ' }).click();
    await expect(creatorPage).toHaveURL(new RegExp(`/creator/studio/courses/${courseId}/faqs\\?`));
    await expect(creatorPage.getByRole('heading', { name: 'FAQ của khóa học', exact: true })).toBeVisible();
    await expect(creatorPage.locator('#faq-question')).toHaveValue(questionTitle);
    await expect(creatorPage.locator('#faq-source')).toHaveValue(`${question.id}:${answer.id}`);
    await creatorPage.locator('#faq-answer').fill(faqAnswer);
    await creatorPage.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect(creatorPage.getByText('Bản nháp FAQ đã được lưu.', { exact: true })).toBeVisible({ timeout: 30_000 });
    const learnerFaqsBeforePublish = await scenario.ok(learner.token, `/learning/api/courses/${courseId}/faqs?courseVersionId=${published.activeVersionId}`);
    expect(learnerFaqsBeforePublish).toEqual([]);
    await creatorPage.reload();
    const draftRow = creatorPage.getByRole('button').filter({ hasText: questionTitle }).last();
    await expect(draftRow).toBeVisible();
    await draftRow.click();
    await expect(creatorPage.locator('#faq-answer')).toHaveValue(faqAnswer);
    await creatorPage.getByRole('checkbox', { name: 'Ghim cho học viên' }).check();
    await creatorPage.getByRole('button', { name: 'Lưu và ghim', exact: true }).click();
    await expect(creatorPage.getByText('FAQ đã được ghim trong CourseVersion này.', { exact: true })).toBeVisible({ timeout: 30_000 });
    const learnerFaqsAfterPublish = await scenario.ok(learner.token, `/learning/api/courses/${courseId}/faqs?courseVersionId=${published.activeVersionId}`);
    expect(learnerFaqsAfterPublish).toHaveLength(1);
    expect(learnerFaqsAfterPublish[0]).toMatchObject({
      courseVersionId: published.activeVersionId,
      question: questionTitle,
      answer: faqAnswer,
      isPublished: true,
    });

    learnerContext = await browser.newContext({ baseURL });
    const learnerPage = await learnerContext.newPage();
    await scenario.signIn(learnerPage, learner.email, `/learn/${courseId}/lesson/${primaryLesson.id}`);
    await learnerPage.locator('summary').filter({ hasText: /^Hỏi đáp/ }).click();
    await expect(learnerPage.getByRole('heading', { name: 'Hỏi đáp và FAQ' })).toBeVisible();
    await expect(learnerPage.getByRole('heading', { name: questionTitle, exact: true })).toBeVisible();
    await expect(learnerPage.getByText(faqAnswer, { exact: true })).toBeVisible();
    expect(creatorPageErrors).toEqual([]);
  } finally {
    if (courseId) {
      await scenario.call(scenario.admin, '/learning/api/admin/support/revoke-enrollment', 'POST', {
        userId: learnerId,
        courseId,
        reason: 'Revoke task-owned Plan 09 development learner access after FAQ verification.',
        idempotencyKey: randomUUID(),
      });
    }
    await Promise.all([creatorContext?.close(), learnerContext?.close(), otherContext?.close()]);
    await scenario.cleanup();
  }
});
