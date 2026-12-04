import { randomUUID } from 'node:crypto';
import { expect, request, test, type Route } from '@playwright/test';
import { creatorScenario } from '../helpers/creator-scenario';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';

async function postPracticeSubmission(
  client: Awaited<ReturnType<typeof request.newContext>>,
  token: string,
  path: string,
  data: Record<string, string>,
  idempotencyKey: string,
) {
  for (let attempt = 0; ; attempt += 1) {
    const response = await client.post(`${gateway}${path}`, {
      data,
      headers: {
        Authorization: `Bearer ${token}`,
        'x-idempotency-key': idempotencyKey,
      },
    });
    if (response.status() !== 429 || attempt >= 2) {
      return { status: response.status(), body: await response.json() };
    }
    const reset = Number(response.headers()['retry-after'] || response.headers()['ratelimit-reset'] || 60);
    await new Promise((resolve) => setTimeout(resolve, (Math.min(60, Math.max(1, reset)) + 1) * 1000));
  }
}

test('learner revises a Creator practice submission and the Creator preserves both attempts', async ({ page, browser }) => {
  test.setTimeout(300_000);
  const scenario = await creatorScenario();
  const api = await request.newContext({ timeout: 30_000 });
  let learnerContext: Awaited<ReturnType<typeof browser.newContext>> | undefined;
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(`Creator page: ${error.message}`));

  try {
    const content = await scenario.article('CONTENT', false, 'practice submission');
    const practiceKey = `submission-${randomUUID().replaceAll('-', '').slice(0, 12)}`;
    const practiceTitle = `${scenario.marker} Explain a safe retry`;
    const draft = await scenario.readCourse(content.id);
    const document = draft.authoringDraft.creatorContentDocument;

    await scenario.ok(scenario.creator.token, `/course/api/instructor/courses/${content.id}/draft-save`, 'POST', {
      commandId: randomUUID(),
      expectedRevision: draft.draftRevision,
      authoringDraft: {
        ...draft.authoringDraft,
        creatorContentFormat: 'ARTICLE',
        creatorContentDocument: {
          ...document,
          practice: [{
            key: practiceKey,
            title: practiceTitle,
            prompt: 'Explain how to safely retry an HTTP write after a timeout.',
            successCriteria: ['Keep the original idempotency key.', 'Check the original result before retrying.'],
            order: 0,
          }],
        },
      },
    });

    const pathDraft = await scenario.ok(scenario.creator.token, '/course/api/creator/learning-paths', 'POST', {
      commandId: randomUUID(),
      expectedRevision: 0,
      document: {
        schemaVersion: 2,
        learningMode: 'FREE',
        title: `${scenario.marker} practice review path`,
        description: 'A Development-only path that publishes the scenario-owned Creator Content.',
        goal: 'Read the article and submit a practice answer.',
        targetAudience: 'Development learners',
        prerequisites: [],
        estimatedHours: 0.1,
        stages: [{
          id: randomUUID(),
          title: 'Read and practice',
          entries: [{
            id: randomUUID(),
            kind: 'CONTENT',
            contentId: content.id,
            context: 'Read the article and submit the practice answer.',
          }],
        }],
      },
    }, 201);
    scenario.paths.push(pathDraft.id);
    const pathBeforePublish = await scenario.ok(scenario.creator.token, `/course/api/creator/learning-paths/${pathDraft.id}`);
    await scenario.ok(scenario.creator.token, `/course/api/creator/learning-paths/${pathDraft.id}/publish`, 'POST', {
      commandId: randomUUID(),
      expectedRevision: pathBeforePublish.draftRevision,
      expectedFingerprint: pathBeforePublish.draftFingerprint,
    });

    const published = await scenario.readCourse(content.id);
    expect(published).toMatchObject({ status: 'PUBLISHED', activeVersionId: expect.any(String) });

    const learner = await scenario.actor('LEARNER');
    const unauthorizedLearner = await scenario.actor('LEARNER');
    const otherCreator = await scenario.actor('CREATOR');
    await scenario.ok(learner.token, `/learning/api/creator-paths/${pathDraft.id}/register`, 'POST', { requestKey: randomUUID() }, 201);
    const enrollment = await scenario.ok(learner.token, `/learning/api/courses/${content.id}/enrollment-status`);
    expect(enrollment).toMatchObject({ status: 'ACTIVE', enrolled: true, courseVersionId: published.activeVersionId });

    const learning = await scenario.ok(learner.token, `/learning/api/learn/${content.id}`);
    expect(learning.course.courseVersionId).toBe(published.activeVersionId);
    const lesson = learning.chapters.flatMap((chapter: any) => chapter.lessons)
      .find((item: any) => item.id === content.lessonId);
    expect(lesson).toBeTruthy();
    const submissionPath = `/learning/api/learn/${content.id}/practices/${practiceKey}/submissions`;
    const validSubmission = {
      courseVersionId: published.activeVersionId,
      lessonVersionId: lesson.lessonVersionId,
      textContent: `${scenario.marker}: keep the original idempotency key and check the result before retrying.`,
      linkUrl: 'https://example.test/creator-practice-submission',
    };

    const unauthorized = await postPracticeSubmission(api, unauthorizedLearner.token, submissionPath, validSubmission, randomUUID());
    expect(unauthorized.status).toBe(403);
    expect(unauthorized.body.success).toBe(false);

    const wrongVersion = await postPracticeSubmission(api, learner.token, submissionPath, {
      ...validSubmission,
      courseVersionId: randomUUID(),
    }, randomUUID());
    expect(wrongVersion.status).toBe(403);
    expect(wrongVersion.body.success).toBe(false);

    const idempotencyKey = randomUUID();
    const concurrentSubmissions = await Promise.all([
      postPracticeSubmission(api, learner.token, submissionPath, validSubmission, idempotencyKey),
      postPracticeSubmission(api, learner.token, submissionPath, validSubmission, idempotencyKey),
    ]);
    expect(concurrentSubmissions.map((result) => result.status).sort()).toEqual([200, 201]);
    expect(concurrentSubmissions.every((result) => result.body.success)).toBe(true);
    expect(concurrentSubmissions[0].body.data.id).toBe(concurrentSubmissions[1].body.data.id);
    expect(concurrentSubmissions[0].body.data.attemptNumber).toBe(1);

    learnerContext = await browser.newContext({ baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000' });
    const learnerPage = await learnerContext.newPage();
    learnerPage.on('pageerror', (error) => pageErrors.push(`Learner page: ${error.message}`));
    await scenario.openLearnerPage(learnerPage, learner, `/learn/${content.id}/lesson/${content.lessonId}`);
    await learnerPage.getByRole('button', { name: /Bài thực hành/ }).click();
    const learnerSubmission = learnerPage.getByRole('region', { name: `Bài nộp: ${practiceTitle}`, exact: true });
    await expect(learnerSubmission).toBeVisible();
    await expect(learnerPage.getByText(validSubmission.textContent, { exact: true })).toBeVisible();
    await expect(learnerPage.getByText('Đang chờ phản hồi', { exact: true })).toBeVisible();

    const historyPath = `${submissionPath}?courseVersionId=${encodeURIComponent(published.activeVersionId)}&lessonVersionId=${encodeURIComponent(lesson.lessonVersionId)}`;
    const readHistory = () => scenario.ok(learner.token, historyPath);
    await expect.poll(async () => (await readHistory()).length).toBe(1);
    const firstHistory = await readHistory();
    const firstSubmission = firstHistory[0];
    expect(firstSubmission).toMatchObject({
      courseVersionId: published.activeVersionId,
      lessonVersionId: lesson.lessonVersionId,
      practiceKey,
      attemptNumber: 1,
      textContent: validSubmission.textContent,
      linkUrl: validSubmission.linkUrl,
      status: 'SUBMITTED',
    });

    const creatorQueuePath = '/learning/api/instructor/creator-practice-submissions?status=SUBMITTED&limit=25';
    const otherCreatorQueue = await scenario.ok(otherCreator.token, creatorQueuePath);
    expect(otherCreatorQueue.items.some((item: any) => item.id === firstSubmission.id)).toBe(false);
    const crossCreatorReview = await scenario.call(otherCreator.token, `/learning/api/creator-practice-submissions/${firstSubmission.id}/review`, 'POST', {
      status: 'PASSED',
      expectedUpdatedAt: firstSubmission.updatedAt,
    });
    expect(crossCreatorReview.response.status()).toBe(403);
    expect(crossCreatorReview.body.success).toBe(false);

    await scenario.signIn(page, scenario.creator.email, '/creator/studio/reviews');
    await expect(page.getByRole('heading', { name: 'Bài nộp thực hành', exact: true })).toBeVisible();
    await expect(page.getByText('Bài thực hành của học viên', { exact: true })).toBeVisible();
    await expect(page.getByText(validSubmission.textContent, { exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /Mở sản phẩm/ })).toHaveAttribute('href', validSubmission.linkUrl);

    const revisionNote = `${scenario.marker}: please include the check of the original write result.`;
    await page.getByLabel('Ghi chú cho học viên', { exact: true }).fill(revisionNote);
    await page.getByRole('group', { name: 'Phản hồi cho học viên' }).getByRole('button', { name: 'Cần làm lại', exact: true }).click();
    await expect(page.getByText('Đã lưu phản hồi: Cần làm lại.', { exact: true })).toBeVisible();
    await page.getByRole('group', { name: 'Lọc bài thực hành' }).getByRole('button', { name: 'Cần làm lại', exact: true }).click();
    await expect(page.getByText(revisionNote, { exact: false })).toBeVisible();

    const reviewedHistory = await readHistory();
    expect(reviewedHistory[0]).toMatchObject({ id: firstSubmission.id, status: 'NEEDS_REVISION', reviewNotes: revisionNote });
    expect(reviewedHistory[0].updatedAt).not.toBe(firstSubmission.updatedAt);
    const staleReview = await scenario.call(scenario.creator.token, `/learning/api/creator-practice-submissions/${firstSubmission.id}/review`, 'POST', {
      status: 'PASSED',
      expectedUpdatedAt: firstSubmission.updatedAt,
    });
    expect(staleReview.response.status()).toBe(409);
    expect(staleReview.body.success).toBe(false);

    await learnerPage.reload();
    await learnerPage.getByRole('button', { name: /Bài thực hành/ }).click();
    await expect(learnerPage.getByText(/Góp ý từ Creator:/)).toBeVisible();
    await expect(learnerPage.getByText(revisionNote, { exact: false })).toBeVisible();
    await expect(learnerPage.getByText('Cần làm lại', { exact: true })).toBeVisible();
    const updatedAnswer = `${scenario.marker}: first query the original write result, then retry with the same idempotency key.`;
    const updatedLink = 'https://example.test/creator-practice-submission-revised';
    await learnerPage.getByLabel('Nội dung bài làm', { exact: true }).fill(updatedAnswer);
    await learnerPage.getByLabel('Đường dẫn sản phẩm', { exact: true }).fill(updatedLink);
    const practiceDisclosure = learnerPage.getByRole('button', { name: /Bài thực hành/ });
    await practiceDisclosure.click();
    await expect(learnerPage.getByLabel('Nội dung bài làm', { exact: true })).toBeHidden();
    await practiceDisclosure.click();
    await expect(learnerPage.getByLabel('Nội dung bài làm', { exact: true })).toHaveValue(updatedAnswer);
    await expect(learnerPage.getByLabel('Đường dẫn sản phẩm', { exact: true })).toHaveValue(updatedLink);
    let matchingResubmitServerActions = 0;
    const loseResubmitAcknowledgement = async (route: Route) => {
      const routedRequest = route.request();
      const headers = await routedRequest.allHeaders();
      const body = routedRequest.postData() ?? '';
      const isResubmitAction = routedRequest.method() === 'POST'
        && Boolean(headers['next-action'])
        && body.includes(updatedAnswer)
        && body.includes(updatedLink);

      if (!isResubmitAction) {
        await route.continue();
        return;
      }

      matchingResubmitServerActions += 1;
      if (matchingResubmitServerActions > 1) {
        await route.continue();
        return;
      }

      const realActionResponse = await route.fetch();
      expect(realActionResponse.status()).toBe(200);
      await route.abort('failed');
    };
    await learnerPage.route('**/*', loseResubmitAcknowledgement);
    try {
      await learnerPage.getByRole('button', { name: 'Gửi bản cập nhật', exact: true }).click();
      await expect(learnerPage.getByText('Đã gửi bài thực hành. Phản hồi sẽ hiển thị trong lịch sử bên dưới.', { exact: true })).toBeVisible();
    } finally {
      await learnerPage.unroute('**/*', loseResubmitAcknowledgement);
    }
    expect(matchingResubmitServerActions).toBe(1);
    await expect(learnerPage.getByText('Đang chờ phản hồi', { exact: true })).toBeVisible();

    await expect.poll(async () => (await readHistory()).length).toBe(2);
    const resubmittedHistory = await readHistory();
    const secondSubmission = resubmittedHistory[0];
    expect(secondSubmission).toMatchObject({ attemptNumber: 2, status: 'SUBMITTED', textContent: updatedAnswer, linkUrl: updatedLink });
    expect(resubmittedHistory[1]).toMatchObject({ id: firstSubmission.id, attemptNumber: 1, status: 'NEEDS_REVISION', reviewNotes: revisionNote });

    await page.getByRole('group', { name: 'Lọc bài thực hành' }).getByRole('button', { name: 'Chờ xem xét', exact: true }).click();
    await expect(page.getByText(updatedAnswer, { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: /Lần gửi 2/ })).toBeVisible();
    await expect(page.getByText(revisionNote, { exact: false })).toBeVisible();
    const approvalNote = 'Đã đáp ứng tiêu chí thực hành.';
    await page.getByLabel('Ghi chú cho học viên', { exact: true }).fill(approvalNote);
    await page.getByRole('group', { name: 'Phản hồi cho học viên' }).getByRole('button', { name: 'Đạt', exact: true }).click();
    await expect(page.getByText('Đã lưu phản hồi: Đạt.', { exact: true })).toBeVisible();

    const finalHistory = await readHistory();
    expect(finalHistory).toHaveLength(2);
    expect(finalHistory[0]).toMatchObject({ id: secondSubmission.id, attemptNumber: 2, status: 'PASSED', reviewNotes: approvalNote });
    expect(finalHistory[1]).toMatchObject({ id: firstSubmission.id, attemptNumber: 1, status: 'NEEDS_REVISION', reviewNotes: revisionNote });

    await learnerPage.reload();
    await learnerPage.getByRole('button', { name: /Bài thực hành/ }).click();
    await expect(learnerPage.getByText('Đạt', { exact: true })).toBeVisible();
    await expect(learnerPage.getByText(approvalNote, { exact: false })).toBeVisible();
    await expect(learnerPage.getByText(revisionNote, { exact: false })).toBeVisible();
    await learnerPage.setViewportSize({ width: 390, height: 844 });
    expect(await learnerPage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await expect(learnerSubmission).toBeVisible();
    await expect(learnerPage.getByText(updatedAnswer, { exact: true })).toBeVisible();
    await expect(learnerPage.getByText(revisionNote, { exact: false })).toBeVisible();
    await expect(learnerPage.getByLabel('Nội dung bài làm', { exact: true })).toHaveCount(0);
    expect(pageErrors).toEqual([]);
    test.info().annotations.push({
      type: 'fixture',
      description: `Development-only scenario fixtures: Creator ${scenario.creator.id}, Content ${content.id}, Learner ${learner.id}, unauthorized learner ${unauthorizedLearner.id}; test-owned Content is archived and synthetic identities are suspended by creatorScenario cleanup. Creator practice submission history remains under Learning owner retention.`,
    });
  } finally {
    await learnerContext?.close();
    await api.dispose();
    await scenario.cleanup();
  }
});
