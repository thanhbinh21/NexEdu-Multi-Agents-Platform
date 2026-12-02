import { randomUUID } from 'node:crypto';
import { expect as baseExpect, test } from '@playwright/test';
import { creatorScenario } from '../helpers/creator-scenario';

const expect = baseExpect.configure({ timeout: 15_000 });

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('Creator Course Q&A keeps private notes owner-scoped and publishes a version-bound FAQ', async ({ page, browser }) => {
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
  const title = `${scenario.marker} Q&A ${suffix}`;
  const questionTitle = `How should I scope this Course question ${suffix}?`;
  const questionBody = 'This question is a bounded development fixture for Course Q&A and FAQ acceptance.';
  const privateNote = `Private Creator note ${suffix}; only the Course owner can read it.`;
  const faqAnswer = 'Keep the question attached to the published CourseVersion, then write a reviewed answer in the FAQ editor.';
  let courseId: string | undefined;
  const learnerId = learner.id;
  let creatorContext: Awaited<ReturnType<typeof browser.newContext>> | undefined;
  let learnerContext: Awaited<ReturnType<typeof browser.newContext>> | undefined;
  let otherContext: Awaited<ReturnType<typeof browser.newContext>> | undefined;

  try {
    const categories = await scenario.ok(scenario.creator.token, '/course/api/categories');
    const course = await scenario.ok(scenario.creator.token, '/course/api/courses', 'POST', {
      title,
      description: 'Development-only Course for verifying owner-scoped Q&A and version-pinned FAQ publishing.',
      price: 0,
      level: 'BEGINNER',
      categoryId: categories[0].id,
      creatorResourceKind: 'COURSE',
      idempotencyKey: randomUUID(),
    }, 201);
    courseId = course.id;
    scenario.courses.push(courseId!);

    const chapter = await scenario.ok(scenario.creator.token, `/course/api/courses/${courseId}/chapters`, 'POST', {
      title: 'Course Q&A fixture', expectedRevision: course.draftRevision,
    }, 201);
    const current = await scenario.readCourse(courseId);
    const primaryLesson = await scenario.ok(scenario.creator.token, `/course/api/courses/${courseId}/chapters/${chapter.id}/lessons`, 'POST', {
      title: 'Ask about the lesson',
      isFree: true,
      sourceType: 'UPLOAD',
      content: 'This Course lesson is a technical fixture. Learners can ask a question, and the Course owner can review the answer into a version-bound FAQ.',
      expectedRevision: current.draftRevision,
    }, 201);
    const promise = {
      outcomes: ['Explain the lesson in your own words.'],
      targetLearners: ['Development learner scenario'],
      prerequisites: [],
      workload: 'Five minutes of reading',
      guidedLearningMinutes: 5,
      optionalPracticeMinutes: null,
      language: 'en',
      completionSummary: 'Read the short Course lesson.',
      accessibilitySummary: 'Plain text Course lesson for technical verification.',
      supportPromise: {
        hasDirectSupport: true,
        supportedTypes: ['QA_QUESTION'],
        expectedResponseWindowHours: null,
        supportTermsSummary: 'Development fixture only; no human response-time promise is made.',
      },
    };
    const thumbnail = `${baseURL}/nexedu-logo.svg`;
    await scenario.ok(scenario.creator.token, `/course/api/courses/${courseId}`, 'PUT', {
      thumbnail, expectedRevision: (await scenario.readCourse(courseId)).draftRevision,
    });
    const publishInput = { completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: [{
      outcome: promise.outcomes[0], lessonKeys: [`lesson:${primaryLesson.id}`], assessmentVersionIds: [], assessmentEvidence: [],
    }], thumbnail, promise };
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
      lessonId: primaryLesson.id,
      idempotencyKey: randomUUID(),
    }, 201);
    const comment = await scenario.ok(learner.token, `/learning/api/courses/${courseId}/qa/${question.id}/answers`, 'POST', {content:'A clarification before the Creator replies.',idempotencyKey:randomUUID()},201);
    expect(comment.isOfficialAnswer).toBe(false);
    expect((await scenario.ok(learner.token, `/learning/api/qa/${question.id}`)).state).toBe('PENDING');
    console.info('[creator-course-qa-faq fixture]', JSON.stringify({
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
    creatorPage.setDefaultTimeout(25_000);
    const creatorPageErrors: string[] = [];
    creatorPage.on('pageerror', (error) => creatorPageErrors.push(error.message));
    await scenario.signIn(creatorPage, scenario.creator.email, `/creator/studio/qa?courseId=${courseId}&questionId=${question.id}`);
    const questionThread = creatorPage.getByRole('button').filter({ has: creatorPage.getByRole('heading', { name: questionTitle, exact: true }) });
    await expect(questionThread).toHaveAttribute('aria-current', 'true');
    await expect(creatorPage.getByRole('button', { name: /^Cần xử lý \(/ })).toContainText('1');
    await creatorPage.getByRole('button', { name: /^Cần xử lý \(/ }).click();
    await expect(questionThread).toBeVisible();
    await creatorPage.getByLabel('Tìm câu hỏi, học viên').fill(suffix);
    await expect(questionThread).toBeVisible();
    await creatorPage.getByText('Lọc', { exact: true }).click();
    const vietnamDate = await creatorPage.evaluate(() => new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
    }).format(new Date()));
    await test.step('Set day filter', async () => { await creatorPage.getByLabel('Thời gian đặt câu hỏi').fill(vietnamDate); });
    await expect(questionThread).toBeVisible();
    await test.step('Open time filter selector', async () => { await creatorPage.getByRole('combobox', { name: 'Loại bộ lọc thời gian' }).click(); });
    await test.step('Choose month filter', async () => { await creatorPage.getByRole('option', { name: 'Theo tháng' }).click(); });
    await creatorPage.getByLabel('Thời gian đặt câu hỏi').fill(vietnamDate.slice(0, 7));
    await expect(questionThread).toBeVisible();
    await test.step('Open time filter selector', async () => { await creatorPage.getByRole('combobox', { name: 'Loại bộ lọc thời gian' }).click(); });
    await test.step('Choose year filter', async () => { await creatorPage.getByRole('option', { name: 'Theo năm' }).click(); });
    await creatorPage.getByLabel('Thời gian đặt câu hỏi').fill(vietnamDate.slice(0, 4));
    await expect(questionThread).toBeVisible();
    await creatorPage.getByText('Lọc', { exact: true }).click();
    await creatorPage.setViewportSize({ width: 390, height: 844 });
    expect(await creatorPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await creatorPage.getByRole('button', { name: 'Danh sách', exact: true }).click();
    await expect(questionThread).toBeVisible();
    await questionThread.click();
    await expect(creatorPage.getByLabel('Phản hồi cho học viên')).toBeVisible();
    await creatorPage.setViewportSize({ width: 1280, height: 800 });
    await creatorPage.getByRole('button', { name: /^Tất cả/ }).click();

    // AI replies were removed from product scope; manual Q&A remains fully usable.
    await expect(creatorPage.getByRole('button',{name:'Gợi ý trả lời AI',exact:true})).toHaveCount(0);
    expect((await scenario.call(scenario.creator.token, `/learning/api/creator/questions/${question.id}/ai-replies/capability`)).response.status()).toBe(404);

    const answerContent = 'The owner has reviewed this development question and can now pin a version-specific FAQ.';
    await creatorPage.getByLabel('Phản hồi cho học viên').fill(answerContent);
    await creatorPage.getByLabel('Phản hồi cho học viên').press('Control+Enter');
    await expect(creatorPage.getByText(answerContent, { exact: true })).toBeVisible().catch(async (error) => {
      const response = await scenario.call(scenario.creator.token, `/learning/api/courses/${courseId}/qa?courseVersionId=${published.activeVersionId}`);
      const detail = await scenario.call(scenario.creator.token, `/learning/api/qa/${question.id}`);
      const stored = detail.body.data?.answers?.some((answer: { content: string }) => answer.content === answerContent);
      console.info('Q&A reply readback', { status: response.response.status(), stored });
      throw error;
    });
    await expect(creatorPage.getByRole('button', { name: /^Cần xử lý \(/ })).toContainText('0');
    const answeredThread = await scenario.ok(scenario.creator.token, `/learning/api/qa/${question.id}`);
    const answer = answeredThread.answers.find((item: { content: string }) => item.content === answerContent);
    expect(answer.isOfficialAnswer).toBe(true);
    expect(answeredThread.state).toBe('ANSWERED');
    const template = await scenario.ok(scenario.creator.token, '/learning/api/creator/qa-templates', 'POST', {title:'Version guidance',content:'Use the version attached to your enrollment.'}, 201);
    expect((await scenario.ok(scenario.creator.token, '/learning/api/creator/qa-templates')).items.some((item:{id:string})=>item.id===template.id)).toBe(true);
    expect((await scenario.call(otherCreator.token, `/learning/api/creator/qa-templates/${template.id}`, 'PUT', {title:'Forbidden',content:'Cross-owner edit'})).response.status()).toBe(404);
    await scenario.ok(scenario.creator.token, `/learning/api/creator/qa-templates/${template.id}`, 'PUT', {title:'Updated guidance',content:'Review the pinned version before retrying.'});
    await scenario.ok(scenario.creator.token, `/learning/api/creator/qa-templates/${template.id}`, 'DELETE');
    await scenario.ok(scenario.admin, `/learning/api/admin/learning/qa/answers/${answer.id}/moderate`, 'PATCH', {action:'HIDE',reason:'Development official-answer moderation regression'});
    expect((await scenario.ok(learner.token, `/learning/api/qa/${question.id}`)).state).toBe('PENDING');
    await scenario.ok(scenario.admin, `/learning/api/admin/learning/qa/answers/${answer.id}/moderate`, 'PATCH', {action:'UNHIDE',reason:'Development official-answer restoration regression'});
    expect((await scenario.ok(learner.token, `/learning/api/qa/${question.id}`)).state).toBe('ANSWERED');
    if (process.env.E2E_QA_SCREENSHOT_DIR) {
      for (const viewport of [{width:1600,height:1000},{width:1280,height:800},{width:820,height:1180},{width:390,height:844}]) {
        await creatorPage.setViewportSize(viewport);
        await expect(creatorPage.getByLabel('Phản hồi cho học viên')).toBeVisible();
        expect(await creatorPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        if (viewport.width >= 768) {
          const outerScroll = await creatorPage.locator('#creator-main-content').evaluate(element => {
            const container = element.parentElement!;
            return {height:container.clientHeight,content:container.scrollHeight};
          });
          expect(outerScroll.content).toBeLessThanOrEqual(outerScroll.height + 1);
          const sendBounds = await creatorPage.getByRole('button', {name:'Gửi phản hồi',exact:true}).boundingBox();
          expect(sendBounds).not.toBeNull();
          expect(sendBounds!.y + sendBounds!.height).toBeLessThanOrEqual(viewport.height);
          const replyBounds = await creatorPage.getByText(answerContent, {exact:true}).boundingBox();
          expect(replyBounds?.height).toBeGreaterThan(20);
        }
        await creatorPage.screenshot({path:`${process.env.E2E_QA_SCREENSHOT_DIR}/creator-qa-${viewport.width}.png`,fullPage:true});
        if (viewport.width < 768) {
          await creatorPage.getByRole('heading',{name:questionTitle,exact:true}).evaluate((element) => element.scrollIntoView({block:'start'}));
          await creatorPage.screenshot({path:`${process.env.E2E_QA_SCREENSHOT_DIR}/creator-qa-${viewport.width}-conversation.png`,fullPage:true});
        }
      }
      await creatorPage.setViewportSize({width:1280,height:800});
    }

    // Public API regressions: moderation must serialize with replies for both actors.
    await scenario.ok(scenario.admin, `/learning/api/admin/learning/qa/${question.id}/moderate`, 'PATCH', { action: 'LOCK', reason: 'Development Q&A lock regression' });
    for (const actor of [learner, scenario.creator]) {
      const blocked = await scenario.call(actor.token, `/learning/api/courses/${courseId}/qa/${question.id}/answers`, 'POST', { content: 'Must not be stored while locked', idempotencyKey: randomUUID() });
      expect(blocked.response.status()).toBe(409);
    }
    await scenario.ok(scenario.admin, `/learning/api/admin/learning/qa/${question.id}/moderate`, 'PATCH', { action: 'UNLOCK', reason: 'Development Q&A unlock regression' });
    const followUpKey = randomUUID();
    const followUpPayload = { content: 'Please explain the version boundary again.', idempotencyKey: followUpKey };
    const followUp = await scenario.ok(learner.token, `/learning/api/courses/${courseId}/qa/${question.id}/answers`, 'POST', followUpPayload, 201);
    expect(followUp.isOfficialAnswer).toBe(false);
    const replay = await scenario.ok(learner.token, `/learning/api/courses/${courseId}/qa/${question.id}/answers`, 'POST', followUpPayload);
    expect(replay.id).toBe(followUp.id);
    expect((await scenario.ok(learner.token, `/learning/api/qa/${question.id}`)).state).toBe('FOLLOW_UP');
    expect((await scenario.ok(scenario.creator.token, `/learning/api/creator/questions/${question.id}/history`)).items.some((item:{eventType:string})=>item.eventType==='FOLLOW_UP')).toBe(true);
    await scenario.ok(scenario.creator.token, `/learning/api/creator/questions/${question.id}/read`, 'POST', {lastActivityAt:answeredThread.lastActivityAt});
    const unreadInbox = await scenario.ok(scenario.creator.token, `/learning/api/creator/qa-inbox?courseId=${courseId}&unread=true`);
    expect(unreadInbox.questions.some((item:{id:string})=>item.id===question.id)).toBe(true);
    await expect.poll(async () => {
      const notifications = await scenario.ok(scenario.creator.token, '/notification/api/my?limit=50');
      return notifications.items.filter((item:{type:string;metadata:{questionId?:string;answerId?:string}})=>item.type==='QA_FOLLOW_UP_CREATED'&&item.metadata.questionId===question.id&&item.metadata.answerId===followUp.id).length;
    },{timeout:30_000,intervals:[1000,2000]}).toBe(1);
    await scenario.ok(learner.token, `/learning/api/qa/${question.id}/state`, 'PATCH', { state: 'RESOLVED' });
    await scenario.ok(learner.token, `/learning/api/qa/${question.id}/state`, 'PATCH', { state: 'FOLLOW_UP' });
    await scenario.ok(scenario.creator.token, `/learning/api/qa/${question.id}/state`, 'PATCH', { state: 'CLOSED' });
    const closedReply = await scenario.call(learner.token, `/learning/api/courses/${courseId}/qa/${question.id}/answers`, 'POST', { content: 'Closed conversation write', idempotencyKey: randomUUID() });
    expect(closedReply.response.status()).toBe(403);
    await scenario.ok(scenario.creator.token, `/learning/api/qa/${question.id}/state`, 'PATCH', { state: 'PENDING' });

    await expect(creatorPage.locator('a[href="/creator/studio/contents"]')).toBeVisible();
    await expect(creatorPage.locator('a[href="/creator/studio/learning-paths"]')).toHaveCount(0);
    await expect(creatorPage.getByRole('button', { name: /Nội dung cũ/ })).toHaveCount(0);
    await expect(creatorPage.locator('a[href="/creator/studio/courses"]')).toBeVisible();
    await expect(creatorPage.locator('a[href="/creator/studio/skills"]')).toHaveCount(0);
    await expect(creatorPage.locator('a[href="/creator/studio/reviews"]')).toHaveCount(1);
    await creatorPage.goto('/creator/studio');
    await expect(creatorPage.locator('main')).toContainText('Nội dung cập nhật gần đây');
    await expect(creatorPage.getByText('Bài nộp lịch sử chờ chấm', { exact: true })).toHaveCount(0);
    await expect(creatorPage.getByText(/rà soát bài nộp từ các khóa học lịch sử/i)).toHaveCount(0);
    await expect(creatorPage.locator('a[href="/creator/studio/reviews"]')).toHaveCount(1);
    await creatorPage.goto(`/creator/studio/qa?courseId=${courseId}&questionId=${question.id}`);
    await creatorPage.getByRole('button', { name: 'Ghi chú riêng', exact: true }).click();
    await creatorPage.getByLabel('Ghi chú riêng', { exact: true }).fill(privateNote);
    await creatorPage.getByRole('button', { name: 'Lưu ghi chú', exact: true }).click();
    await expect(creatorPage.getByRole('status').filter({ hasText: 'Đã lưu ghi chú riêng.' })).toBeVisible();
    await creatorPage.reload();
    await creatorPage.getByRole('button', { name: 'Ghi chú riêng', exact: true }).click();
    await expect(creatorPage.getByLabel('Ghi chú riêng', { exact: true })).toHaveValue(privateNote);

    otherContext = await browser.newContext({ baseURL });
    const otherPage = await otherContext.newPage();
    otherPage.setDefaultTimeout(25_000);
    await scenario.signIn(otherPage, otherCreator.email, '/creator/studio/qa');
    await expect(otherPage.getByText(questionTitle, { exact: true })).toHaveCount(0);
    const otherQuestions = await scenario.call(otherCreator.token, `/learning/api/courses/${courseId}/qa?courseVersionId=${published.activeVersionId}`);
    expect(otherQuestions.response.status()).toBe(403);
    const privateNoteAttempt = await scenario.call(otherCreator.token, `/learning/api/creator/questions/${question.id}/note`, 'PUT', { note: 'Cross-owner access must fail.' });
    expect(privateNoteAttempt.response.status()).toBe(403);
    const faqReadAttempt = await scenario.call(otherCreator.token, `/learning/api/courses/${courseId}/faqs?courseVersionId=${published.activeVersionId}`);
    expect(faqReadAttempt.response.status()).toBe(403);

    await creatorPage.getByRole('button', { name: 'Hội thoại', exact: true }).click();
    const faqLink = creatorPage.getByRole('link', { name: 'Đưa vào FAQ' });
    const faqPath = `/creator/studio/courses/${courseId}/faqs`;
    await expect(faqLink).toHaveAttribute('href', new RegExp(`^${faqPath}\\?`));
    await Promise.all([
      creatorPage.waitForURL((url) => url.pathname === faqPath
        && url.searchParams.get('sourceQuestionId') === question.id, { timeout: 60_000 }),
      faqLink.click(),
    ]);
    await expect(creatorPage.getByRole('heading', { name: 'FAQ của khóa học', exact: true })).toBeVisible();
    await expect(creatorPage.locator('#faq-question')).toHaveValue(questionTitle);
    await expect(creatorPage.locator('#faq-source-question')).toContainText(questionTitle);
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
    learnerPage.setDefaultTimeout(25_000);
    await scenario.openLearnerPage(learnerPage, learner, `/learn/${courseId}/lesson/${primaryLesson.id}`);
    await expect(learnerPage.getByRole('heading', { name: 'Hỏi đáp bài học', exact: true })).toBeVisible({ timeout: 45_000 }).catch(async (error) => {
      console.info('Learner lesson screen', {
        pathname: new URL(learnerPage.url()).pathname,
        headings: await learnerPage.getByRole('heading').allTextContents(),
        alerts: await learnerPage.getByRole('alert').allTextContents(),
      });
      throw error;
    });
    await expect(learnerPage.getByText(faqAnswer, { exact: true })).toBeVisible();
    await scenario.ok(scenario.admin, '/learning/api/admin/support/revoke-enrollment', 'POST', {userId:learnerId,courseId,reason:'Development verifies revoked Q&A authors lose history access.',idempotencyKey:randomUUID()});
    expect((await scenario.call(learner.token, `/learning/api/qa/${question.id}`)).response.status()).toBe(403);
    expect(creatorPageErrors).toEqual([]);
  } finally {
    if (courseId) {
      await scenario.call(scenario.admin, '/learning/api/admin/support/revoke-enrollment', 'POST', {
        userId: learnerId,
        courseId,
        reason: 'Revoke task-owned Course Q&A learner access after FAQ verification.',
        idempotencyKey: randomUUID(),
      });
    }
    await Promise.all([creatorContext?.close(), learnerContext?.close(), otherContext?.close()]);
    await scenario.cleanup();
  }
});
