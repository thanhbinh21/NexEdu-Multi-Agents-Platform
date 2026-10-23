import { expect, test, request as playwrightRequest } from '@playwright/test';
import { randomUUID } from 'node:crypto';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('Free ARTICLE review rejects stale decisions and keeps the published version immutable during revision', async ({ page }) => {
  test.setTimeout(180_000);
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  const client = await playwrightRequest.newContext();
  const sessions: string[] = [];
  let courseId: string | undefined;
  async function login(email: string) {
    const response = await client.post(`${gateway}/auth/login`, { data: { email, password: process.env.E2E_PASSWORD } });
    expect(response.status()).toBe(200);
    const auth = (await response.json()).data.accessToken;
    sessions.push(auth);
    return auth;
  }
  async function call(auth: string, path: string, method = 'GET', data?: unknown) {
    return client.fetch(`${gateway}${path}`, { method, headers: { Authorization: `Bearer ${auth}` }, ...(data === undefined ? {} : { data }) });
  }
  async function ok(auth: string, path: string, method = 'GET', data?: unknown, status = 200) {
    const response = await call(auth, path, method, data);
    const body = await response.json();
    expect(response.status(), `${path}: ${body.message}`).toBe(status);
    return body.data;
  }
  const creator = await login(process.env.E2E_INSTRUCTOR_EMAIL!);
  const reviewer = await login('knowledge-reviewer@nexedu.test');
  const admin = await login(process.env.E2E_ADMIN_EMAIL!);
  const read = () => ok(creator, `/course/api/instructor/courses/${courseId}`);
  const title = `UAT revision safety ${randomUUID()}`;
  try {
    const categories = await ok(creator, '/course/api/categories');
    const created = await ok(creator, '/course/api/courses', 'POST', { title, description: 'Development ARTICLE safety scenario with two editorial rounds.', price: 0, level: 'BEGINNER', categoryId: categories[0].id }, 201);
    courseId = created.id;
    const chapter = await ok(creator, `/course/api/courses/${courseId}/chapters`, 'POST', { title: 'Development safety', expectedRevision: (await read()).draftRevision }, 201);
    const content = '# Development ARTICLE heading\n\nA paragraph with `safe code` and https://example.com/reference\n\n- First item\n- Second item\n\n<script>alert(1)</script>\n<img src=x onerror="alert(2)">\n[jump](javascript:alert(3))';
    const lesson = await ok(creator, `/course/api/courses/${courseId}/chapters/${chapter.id}/lessons`, 'POST', { title: 'Safe ARTICLE rendering', isFree: true, content, expectedRevision: (await read()).draftRevision }, 201);
    const promise = { outcomes: ['Read development content safely'], targetLearners: ['Development testers'], prerequisites: [], workload: 'Ten minutes', guidedLearningMinutes: 10, optionalPracticeMinutes: 0, language: 'vi', completionSummary: 'Read the ARTICLE content.', accessibilitySummary: 'Text content.', supportPromise: { hasDirectSupport: false, supportTermsSummary: 'No direct support.' }, instructorRelevanceStatement: 'Technical regression only.' };
    const mapping = [{ outcome: promise.outcomes[0], lessonKeys: [`lesson:${lesson.id}`], assessmentVersionIds: [], assessmentEvidence: [] }];
    await ok(creator, `/course/api/courses/${courseId}`, 'PUT', { thumbnail: 'http://localhost:3000/nexedu-logo.svg', expectedRevision: (await read()).draftRevision, authoringDraft: { promise, completionPolicy: { requiredAssessmentKeys: [], outcomeMappings: mapping } } });
    const publishInput = { completionMode: 'CONTENT_ONLY', promise, requiredAssessmentKeys: [], outcomeMappings: mapping };
    const submit = async () => ok(creator, `/course/api/instructor/courses/${courseId}/submissions`, 'POST', { commandId: randomUUID(), expectedRevision: (await read()).draftRevision, publishInput }, 201);
    const detail = (id: string) => ok(reviewer, `/course/api/admin/course-submissions/${id}`);
    const firstCommand = { commandId: randomUUID(), expectedRevision: (await read()).draftRevision, publishInput };
    const first = await ok(creator, `/course/api/instructor/courses/${courseId}/submissions`, 'POST', firstCommand, 201);
    const firstId = first.submissionId || first.id;
    const submissionReplay = await ok(creator, `/course/api/instructor/courses/${courseId}/submissions`, 'POST', firstCommand, 201);
    expect(submissionReplay.submissionId || submissionReplay.id).toBe(firstId);
    const duplicateActive = await call(creator, `/course/api/instructor/courses/${courseId}/submissions`, 'POST', { ...firstCommand, commandId: randomUUID() });
    expect(duplicateActive.status()).toBe(409);
    const pending = await detail(firstId);
    const sub = pending.submission || pending;
    await page.goto('/login?returnTo=%2Fadmin%2Fcourses');
    await page.getByLabel('Email', { exact: true }).fill('knowledge-reviewer@nexedu.test');
    await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/admin/courses');
    await page.goto(`/admin/courses/submissions/${firstId}`);
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    const progressPath = `/learning/api/courses/${courseId}/progress`;
    expect((await call(reviewer, progressPath)).status()).toBe(403);
    await page.getByRole('button', { name: 'Xem trước (Preview)', exact: true }).click();
    await expect(page.getByText('Development ARTICLE heading', { exact: true })).toBeVisible();
    expect((await call(reviewer, progressPath)).status()).toBe(403);
    const staleWindow = await page.context().newPage();
    await staleWindow.goto(`/admin/courses/submissions/${firstId}`);
    await expect(staleWindow.getByRole('button', { name: 'Duyệt bản gửi', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Từ chối', exact: true }).click();
    const dialog = page.getByRole('dialog');
    const faultReason = 'Development review network failure preserves this reason.';
    await dialog.getByLabel('Lý do từ chối (bắt buộc)').fill(faultReason);
    let interrupted = 0;
    let reviewCommand: Record<string, unknown> | undefined;
    await page.route(`**/admin/courses/submissions/${firstId}`, async route => {
      if (route.request().method() === 'POST' && route.request().postData()?.includes(faultReason)) {
        const args = JSON.parse(route.request().postData()!);
        reviewCommand = args.find((item: { commandId?: string } | null) => item && typeof item === 'object' && item.commandId);
        interrupted++; await route.abort('failed');
      }
      else await route.continue();
    });
    await dialog.getByRole('button', { name: 'Từ chối bản gửi', exact: true }).click();
    await expect.poll(() => interrupted).toBe(1);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Lý do từ chối (bắt buộc)')).toHaveValue(faultReason);
    expect((await detail(firstId)).submission.status).toBe('SUBMITTED');
    await page.unroute(`**/admin/courses/submissions/${firstId}`);
    const premature = await call(admin, `/course/api/courses/${courseId}/publish`, 'POST', { commandId: randomUUID(), submissionId: firstId, expectedRevision: sub.revision });
    expect(premature.status()).toBe(409);
    expect((await client.get(`${gateway}/course/api/courses/${created.slug}`)).status()).toBe(404);
    expect(reviewCommand?.commandId).toBeTruthy();
    await dialog.getByRole('button', { name: 'Từ chối bản gửi', exact: true }).click();
    await expect(dialog).toHaveCount(0);
    const rejectBody = reviewCommand!;
    const rejected = (await detail(firstId)).submission;
    expect(rejected.status).toBe('REJECTED');
    await staleWindow.getByRole('button', { name: 'Duyệt bản gửi', exact: true }).click();
    await staleWindow.getByRole('dialog').getByRole('button', { name: 'Phê duyệt', exact: true }).click();
    await expect(staleWindow.getByRole('alert').filter({ hasText: /INVALID_STATE|REJECTED/ })).toBeVisible();
    await staleWindow.close();
    const replay = await ok(reviewer, `/course/api/admin/course-submissions/${firstId}/review`, 'POST', rejectBody);
    expect(replay.replayed).toBe(true);
    const stale = await call(reviewer, `/course/api/admin/course-submissions/${firstId}/review`, 'POST', { ...rejectBody, commandId: randomUUID(), decision: 'APPROVE' });
    expect(stale.status()).toBe(409);
    expect((await call(admin, `/course/api/courses/${courseId}/publish`, 'POST', { commandId: randomUUID(), submissionId: firstId })).status()).toBe(409);
    expect((await client.get(`${gateway}/course/api/courses/${created.slug}`)).status()).toBe(404);
    const workflow = await ok(creator, `/course/api/instructor/courses/${courseId}/workflow`);
    expect(JSON.stringify(workflow)).toContain(faultReason);
    const second = await submit();
    const secondId = second.submissionId || second.id;
    const secondDetail = await detail(secondId);
    const secondSub = secondDetail.submission || secondDetail;
    const frozenLessonId = secondSub.courseVersion.sections[0].lessons[0].id;
    const approved = await ok(reviewer, `/course/api/admin/course-submissions/${secondId}/review`, 'POST', { commandId: randomUUID(), expectedRevision: secondSub.revision, decision: 'APPROVE', reason: 'Technical content safety fixture approved for development publication.' });
    await ok(admin, `/course/api/courses/${courseId}/publish`, 'POST', { commandId: randomUUID(), submissionId: secondId, expectedRevision: approved.revision });
    const current = await read();
    const publicBefore = await client.get(`${gateway}/course/api/courses/${current.slug}`);
    expect(publicBefore.status()).toBe(200);
    const serving = (await publicBefore.json()).data;
    const dialogs: string[] = [];
    page.on('dialog', async dialog => { dialogs.push(dialog.message()); await dialog.dismiss(); });
    await page.goto(`/courses/${current.slug}`);
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible();
    const preview = await client.get(`${gateway}/course/api/public/course-versions/${current.activeVersionId}/lessons/${frozenLessonId}/free-preview`);
    expect(preview.status()).toBe(200);
    expect(JSON.stringify((await preview.json()).data)).toContain('<script>alert(1)</script>');
    await page.goto(`/courses/${current.slug}/resources/${current.activeVersionId}?lessonId=${frozenLessonId}`);
    await expect(page.getByText('Development ARTICLE heading', { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('listitem').filter({ hasText: 'First item' })).toBeVisible();
    await expect(page.locator('code').filter({ hasText: 'safe code' })).toBeVisible();
    await expect(page.getByRole('link', { name: 'https://example.com/reference', exact: true })).toHaveAttribute('href', 'https://example.com/reference');
    expect(dialogs).toEqual([]);
    expect(await page.locator('main script, main img[onerror], main a[href^="javascript:"]').count()).toBe(0);
    const changedTitle = `${title} revised`;
    await ok(creator, `/course/api/instructor/courses/${courseId}/draft-save`, 'POST', { commandId: randomUUID(), expectedRevision: current.draftRevision, metadata: { title: changedTitle }, primaryLessonPatch: undefined });
    const during = (await (await client.get(`${gateway}/course/api/courses/${current.slug}`)).json()).data;
    expect(during.title).toBe(serving.title);
    expect(during.activeVersionId).toBe(serving.activeVersionId);
    const third = await submit();
    const thirdId = third.submissionId || third.id;
    const thirdDetail = await detail(thirdId);
    const thirdSub = thirdDetail.submission || thirdDetail;
    const approvedRevision = await ok(reviewer, `/course/api/admin/course-submissions/${thirdId}/review`, 'POST', { commandId: randomUUID(), expectedRevision: thirdSub.revision, decision: 'APPROVE', reason: 'Approve development revision after confirming old public content remains intact.' });
    await ok(admin, `/course/api/courses/${courseId}/publish`, 'POST', { commandId: randomUUID(), submissionId: thirdId, expectedRevision: approvedRevision.revision });
    const final = (await (await client.get(`${gateway}/course/api/courses/${current.slug}`)).json()).data;
    expect(final.title).toBe(changedTitle);
    expect(final.activeVersionId).not.toBe(serving.activeVersionId);
    const oldPreview = await client.get(`${gateway}/course/api/public/course-versions/${current.activeVersionId}/lessons/${frozenLessonId}/free-preview`);
    // Public preview serves the active published version; retired versions stay in review history.
    expect(oldPreview.status()).toBe(404);
    const historical = await detail(secondId);
    expect(historical.submission.courseVersion.sections[0].lessons[0].content).toBe(content);
    test.info().annotations.push({ type: 'fixture', description: `Development Course ${courseId}; old version ${serving.activeVersionId}, new version ${final.activeVersionId}. Enrollment pinning is not asserted.` });
  } finally {
    if (courseId) {
      const course = await read();
      if (course.status !== 'ARCHIVED') {
        const archived = await call(admin, `/course/api/admin/courses/${courseId}/status`, 'PATCH', { status: 'ARCHIVED', reason: 'Archive task-owned technical regression content.', commandId: randomUUID() });
        expect(archived.status()).toBe(200);
      }
    }
    for (const auth of sessions) await call(auth, '/auth/logout', 'POST');
    await client.dispose();
  }
});
