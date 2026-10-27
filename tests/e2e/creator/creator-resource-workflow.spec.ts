import { randomUUID } from 'node:crypto';
import { test, expect as baseExpect, type APIRequestContext, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const expect = baseExpect.configure({ timeout: 30000 });
const gateway = process.env.KONG_BASE_URL || 'http://localhost:8000';

const instructorEmail = process.env.E2E_INSTRUCTOR_EMAIL!;
const adminEmail = process.env.E2E_ADMIN_EMAIL!;
const defaultPassword = process.env.E2E_PASSWORD!;

// Authenticated workflow requests carry development credentials and session tokens.
test.use({ trace: 'off', video: 'off', screenshot: 'off' });

async function requestData<T>(api: APIRequestContext, method: string, path: string, token: string, data?: unknown): Promise<T> {
  const response = await api.fetch(`${gateway}${path}`, {
    method,
    headers: { Authorization: `Bearer ${token}` },
    data,
  });
  const envelope = await response.json();
  expect(response.ok(), `${method} ${path} returned ${response.status()}: ${String(envelope.message || 'no API message')}`).toBeTruthy();
  expect(envelope.success).toBe(true);
  return envelope.data as T;
}

async function accessToken(page: Page): Promise<string> {
  const token = (await page.context().cookies()).find((cookie) => cookie.name === 'accessToken')?.value;
  expect(token, 'authenticated development session must expose its access token').toBeTruthy();
  return token!;
}

async function loginAs(page: Page, email: string, returnPath = '/') {
  expect(email, 'development actor must be configured').toBeTruthy();
  expect(defaultPassword, 'development password must be configured').toBeTruthy();
  await page.goto(`/login?returnTo=${encodeURIComponent(returnPath)}`);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(defaultPassword);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  try {
    await page.waitForURL((url) => !url.pathname.includes('/login'), { timeout: 30000, waitUntil: 'domcontentloaded' });
  } finally {
    if (page.url().includes('/login')) await page.getByLabel('Mật khẩu', { exact: true }).fill('', { timeout: 1000 }).catch(() => undefined);
  }
}

test.describe('R5 maintained runtime readers and review surfaces', () => {
  test('Creator ARTICLE draft survives refresh, stays frozen through review, then restores after changes or withdrawal', async ({ page, browser }) => {
    test.setTimeout(240000);
    const key = randomUUID();
    const headersFor = (token: string) => ({ Authorization: `Bearer ${token}` });
    let courseId = '';
    let instructorToken = '';
    let adminToken = '';
    let categoryId = '';
    let activeSubmission: { id: string; revision: number; sourceFingerprint: string } | null = null;
    let courseArchived = false;
    const reviewPage = await browser.newPage();

    try {
    await loginAs(page, instructorEmail, '/instructor/courses');
    await expect(page.getByRole('heading', { name: 'Tài nguyên của tôi', exact: true })).toBeVisible();
    instructorToken = await accessToken(page);
    const category = await requestData<{ id: string }>(page.request, 'POST', '/course/api/instructor/categories', instructorToken, {
      name: `Development ARTICLE recovery ${key.slice(0, 8)}`,
    });
    categoryId = category.id;
    const created = await requestData<{ id: string; draftRevision: number }>(page.request, 'POST', '/course/api/courses', instructorToken, {
      title: `ARTICLE recovery ${key.slice(0, 8)}`,
      description: 'Development-only ARTICLE fixture for Creator local draft recovery through the review workflow.',
      price: 0,
      level: 'BEGINNER',
      categoryId,
    });
    courseId = created.id;

    let promise = {
      outcomes: ['Explain the recovery contract'],
      targetLearners: ['Development test scenario'],
      prerequisites: [],
      workload: 'One short technical scenario',
      guidedLearningMinutes: null,
      optionalPracticeMinutes: null,
      language: 'en',
      completionSummary: 'Read the ARTICLE and identify its recovery boundary.',
      accessibilitySummary: 'Text-only ARTICLE with no media dependency.',
    };
    const articleDescription = 'Development-only ARTICLE fixture for Creator local draft recovery through the review workflow.';
    const articleThumbnail = 'https://example.com/nexedu-development-article.svg';
    const chapter = await requestData<{ id: string }>(page.request, 'POST', `/course/api/courses/${courseId}/chapters`, instructorToken, {
      title: `ARTICLE recovery chapter ${key.slice(0, 8)}`,
      expectedRevision: created.draftRevision,
    });
    const courseAfterChapter = await requestData<{ draftRevision: number }>(page.request, 'GET', `/course/api/instructor/courses/${courseId}`, instructorToken);
    const articleLesson = await requestData<{ id: string }>(page.request, 'POST', `/course/api/courses/${courseId}/chapters/${chapter.id}/lessons`, instructorToken, {
      title: 'Recovery ARTICLE',
      isFree: true,
      sourceType: 'UPLOAD',
      content: 'A development ARTICLE fixture. Preserve local edits while the submitted source is frozen, then restore them after an authorized unlock.',
      expectedRevision: courseAfterChapter.draftRevision,
    });
    const courseAfterLesson = await requestData<{ draftRevision: number }>(page.request, 'GET', `/course/api/instructor/courses/${courseId}`, instructorToken);
    const mappingsFor = (outcomes: string[]) => outcomes.map((value) => ({
      outcome: value, lessonKeys: [`lesson:${articleLesson.id}`], assessmentVersionIds: [], assessmentEvidence: [],
    }));
    await requestData(page.request, 'POST', `/course/api/instructor/courses/${courseId}/draft-save`, instructorToken, {
      commandId: randomUUID(),
      expectedRevision: courseAfterLesson.draftRevision,
      metadata: {
        title: `ARTICLE recovery ${key.slice(0, 8)}`,
        description: articleDescription,
        thumbnail: articleThumbnail,
        price: 0,
        level: 'BEGINNER',
        categoryId,
      },
      authoringDraft: {
        promise,
        completionPolicy: { requiredAssessmentKeys: [], outcomeMappings: mappingsFor(promise.outcomes) },
      },
    });

      await loginAs(reviewPage, adminEmail, '/admin/courses');
      adminToken = await accessToken(reviewPage);
      await page.goto(`/instructor/courses/${courseId}?step=1`);
      await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
      for (const width of [390, 1440]) {
        await page.setViewportSize({ width, height: 844 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        const accessibility = await new AxeBuilder({ page }).include('main').analyze();
        expect(accessibility.violations.filter((entry) => entry.impact === 'serious' || entry.impact === 'critical')).toEqual([]);
      }
      await page.getByLabel('Ngôn ngữ', { exact: true }).selectOption('ja');
      await expect.poll(() => page.evaluate((id) => {
        const storageKey = Object.keys(localStorage).find((candidate) => candidate.startsWith('course-wizard-draft-') && candidate.endsWith(id));
        return storageKey ? JSON.parse(localStorage.getItem(storageKey) || 'null')?.language : null;
      }, courseId), { timeout: 5000, message: 'language edits must belong to the actor-scoped recoverable draft' }).toBe('ja');
      await page.goto(`/instructor/courses/${courseId}?step=5`);
      await page.locator('[role="alert"]').filter({ hasText: /local/i }).getByRole('button').first().click();
      promise = { ...promise, language: 'ja' };
      const recoveryField = page.locator('#completion-summary');
      const saveRestoredDraft = async () => {
        const expectedSummary = await recoveryField.inputValue();
        const before = await requestData<{ draftRevision: number }>(page.request, 'GET', `/course/api/instructor/courses/${courseId}`, instructorToken);
        const saveResponse = page.waitForResponse((response) => response.request().method() === 'POST'
          && new URL(response.url()).pathname === `/instructor/courses/${courseId}`, { timeout: 30000 });
        await page.getByRole('button', { name: /mapping$/i }).click();
        expect((await saveResponse).ok(), 'restored ARTICLE server action must complete').toBe(true);
        await expect.poll(async () => {
          const saved = await requestData<{ draftRevision: number; authoringDraft?: { promise?: { completionSummary?: string } } }>(
            page.request, 'GET', `/course/api/instructor/courses/${courseId}`, instructorToken,
          );
          return saved.draftRevision > before.draftRevision && saved.authoringDraft?.promise?.completionSummary === expectedSummary;
        }, { timeout: 30000, message: 'owner must persist the restored ARTICLE with a new revision' }).toBe(true);
      };
      await expect(recoveryField).toHaveValue('Read the ARTICLE and identify its recovery boundary.');

      const firstLocalEdit = `Recovered ARTICLE outcome ${key}`;
      await recoveryField.fill(firstLocalEdit);
      await expect.poll(() => page.evaluate((candidate) => Object.keys(localStorage).find((storageKey) => storageKey.startsWith('course-wizard-draft-') && storageKey.endsWith(candidate)), courseId)).toBeTruthy();
      await page.reload();
      const recoveryRegion = page.locator('[role="alert"]').filter({ hasText: /local/i });
      const restoreButton = recoveryRegion.getByRole('button').first();
      await expect(restoreButton).toBeEnabled();
      await restoreButton.click();
      await expect(recoveryField).toHaveValue(firstLocalEdit);
      promise = { ...promise, completionSummary: firstLocalEdit };
      await saveRestoredDraft();
      let workflow = await requestData<{ draftRevision: number }>(page.request, 'GET', `/course/api/instructor/courses/${courseId}/workflow`, instructorToken);
      let preflight = await requestData<{ ready: boolean; sourceFingerprint: string; draftRevision: number }>(page.request, 'POST', `/course/api/instructor/courses/${courseId}/publish-preflight`, instructorToken, {
        completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: mappingsFor(promise.outcomes), thumbnail: articleThumbnail, promise,
      });
      expect(preflight.ready).toBe(true);
      expect(workflow.draftRevision).toBe(preflight.draftRevision);

      const submit = async (fingerprint: string, revision: number) => requestData<{ submissionId: string; status: string; revision: number }>(
        page.request, 'POST', `/course/api/instructor/courses/${courseId}/submissions`, instructorToken, {
          commandId: randomUUID(), expectedRevision: revision, expectedSourceFingerprint: fingerprint,
          publishInput: { completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: mappingsFor(promise.outcomes), thumbnail: 'https://example.com/nexedu-development-article.svg', promise },
        },
      );
      const review = async (submission: { id: string; revision: number; sourceFingerprint: string }, decision: 'APPROVE' | 'REQUEST_CHANGES') => requestData<{ status: string; revision: number }>(
        reviewPage.request, 'POST', `/course/api/admin/course-submissions/${submission.id}/review`, adminToken, {
          commandId: randomUUID(), decision, reason: decision === 'REQUEST_CHANGES' ? 'Development scenario requests a clearer recovery explanation.' : 'Development scenario approves the exact frozen ARTICLE snapshot.',
          expectedRevision: submission.revision, sourceFingerprint: submission.sourceFingerprint,
        },
      );

      const frozenLocalEdit = `Frozen local ARTICLE outcome ${key}`;
      await recoveryField.fill(frozenLocalEdit);
      await expect.poll(() => page.evaluate((id) => Object.keys(localStorage).some((storageKey) => storageKey.startsWith('course-wizard-draft-') && storageKey.endsWith(id)), courseId)).toBe(true);
      activeSubmission = { id: '', revision: 0, sourceFingerprint: preflight.sourceFingerprint };
      let submitted = await submit(preflight.sourceFingerprint, preflight.draftRevision);
      activeSubmission = { id: submitted.submissionId, revision: submitted.revision, sourceFingerprint: preflight.sourceFingerprint };
      expect(submitted.status).toBe('SUBMITTED');
      await page.reload();
      const frozenRecovery = page.locator('[role="alert"]').filter({ hasText: /local/i }).getByRole('button').first();
      await expect(frozenRecovery).toBeDisabled();
      await expect(recoveryField).not.toHaveValue(frozenLocalEdit);

      const changesRequested = await review(activeSubmission, 'REQUEST_CHANGES');
      expect(changesRequested.status).toBe('CHANGES_REQUESTED');
      activeSubmission = null;
      await page.reload();
      const unlockedRestore = page.locator('[role="alert"]').filter({ hasText: /local/i }).getByRole('button').first();
      await expect(unlockedRestore).toBeEnabled();
      await unlockedRestore.click();
      await expect(recoveryField).toHaveValue(frozenLocalEdit);
      promise = { ...promise, completionSummary: frozenLocalEdit };
      await saveRestoredDraft();
      workflow = await requestData<{ draftRevision: number }>(page.request, 'GET', `/course/api/instructor/courses/${courseId}/workflow`, instructorToken);
      await expect.poll(() => recoveryField.inputValue()).toBe(frozenLocalEdit);
      const serverCourse = await requestData<{ authoringDraft?: { promise?: { completionSummary?: string } } }>(page.request, 'GET', `/course/api/instructor/courses/${courseId}`, instructorToken);
      expect(serverCourse.authoringDraft?.promise?.completionSummary).toBe(frozenLocalEdit);

      const approvedLocalEdit = `Approved frozen ARTICLE outcome ${key}`;
      await recoveryField.fill(approvedLocalEdit);
      await expect.poll(() => page.evaluate((id) => Object.keys(localStorage).some((storageKey) => storageKey.startsWith('course-wizard-draft-') && storageKey.endsWith(id)), courseId)).toBe(true);
      preflight = await requestData<{ ready: boolean; sourceFingerprint: string; draftRevision: number }>(page.request, 'POST', `/course/api/instructor/courses/${courseId}/publish-preflight`, instructorToken, {
        completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: mappingsFor(promise.outcomes), thumbnail: articleThumbnail, promise,
      });
      expect(preflight.ready).toBe(true);
      submitted = await submit(preflight.sourceFingerprint, preflight.draftRevision);
      activeSubmission = { id: submitted.submissionId, revision: submitted.revision, sourceFingerprint: preflight.sourceFingerprint };
      const approved = await review(activeSubmission, 'APPROVE');
      expect(approved.status).toBe('APPROVED');
      activeSubmission.revision = approved.revision;
      await page.reload();
      const approvedRecovery = page.locator('[role="alert"]').filter({ hasText: /local/i }).getByRole('button').first();
      await expect(approvedRecovery).toBeDisabled();
      const withdrawn = await requestData<{ status: string }>(page.request, 'POST', `/course/api/instructor/submissions/${activeSubmission.id}/withdraw`, instructorToken, {
        commandId: randomUUID(), expectedRevision: activeSubmission.revision, reason: 'Development technical scenario unlocks local ARTICLE recovery after approval.',
      });
      expect(withdrawn.status).toBe('WITHDRAWN');
      activeSubmission = null;
      await page.reload();
      const afterWithdrawalRestore = page.locator('[role="alert"]').filter({ hasText: /local/i }).getByRole('button').first();
      await expect(afterWithdrawalRestore).toBeEnabled();
      await afterWithdrawalRestore.click();
      await expect(recoveryField).toHaveValue(approvedLocalEdit);
      await saveRestoredDraft();
      promise = { ...promise, completionSummary: approvedLocalEdit };
      const recoveredCourse = await requestData<{ draftRevision: number; authoringDraft?: { promise?: { completionSummary?: string } } }>(page.request, 'GET', `/course/api/instructor/courses/${courseId}`, instructorToken);
      expect(recoveredCourse.draftRevision).toBeGreaterThan(workflow.draftRevision);
      expect(recoveredCourse.authoringDraft?.promise?.completionSummary).toBe(approvedLocalEdit);
      expect((recoveredCourse.authoringDraft?.promise as { language?: string })?.language).toBe('ja');
      const finalCourse = await requestData<{ draftRevision: number; status: string }>(page.request, 'GET', `/course/api/instructor/courses/${courseId}`, instructorToken);
      const archived = await requestData<{ status: string }>(page.request, 'POST', `/course/api/instructor/courses/${courseId}/draft-archive`, instructorToken, {
        commandId: randomUUID(), expectedRevision: finalCourse.draftRevision, reason: 'Archive the task-owned ARTICLE recovery fixture after technical verification.',
      });
      expect(archived.status).toBe('ARCHIVED');
      const verifiedArchive = await requestData<{ status: string }>(page.request, 'GET', `/course/api/instructor/courses/${courseId}`, instructorToken);
      expect(verifiedArchive.status).toBe('ARCHIVED');
      courseArchived = true;
      const categoryDelete = await page.request.delete(`${gateway}/course/api/admin/categories/${categoryId}`, { headers: headersFor(adminToken) });
      if (categoryDelete.status() === 409) {
        const retainedCategory = await requestData<Array<{ id: string }>>(page.request, 'GET', '/course/api/categories', instructorToken);
        expect(retainedCategory.some((entry) => entry.id === categoryId), 'referenced development category must remain visible if Course history retains it').toBe(true);
      } else {
        expect(categoryDelete.status(), 'task-owned development category cleanup must succeed when no Course reference remains').toBe(200);
      }
    } finally {
      await reviewPage.close();
      if (courseId && instructorToken && !courseArchived) {
        const workflowResponse = await page.request.get(`${gateway}/course/api/instructor/courses/${courseId}/workflow`, { headers: headersFor(instructorToken) }).catch(() => null);
        if (workflowResponse?.ok()) {
          const workflow = (await workflowResponse.json()).data;
          const current = workflow.activeSubmission;
          if (current && ['SUBMITTED', 'APPROVED'].includes(current.status)) {
            await page.request.post(`${gateway}/course/api/instructor/submissions/${current.id}/withdraw`, {
              headers: headersFor(instructorToken), data: { commandId: randomUUID(), expectedRevision: current.revision, reason: 'Cleanup of task-owned development ARTICLE recovery fixture.' },
            });
          }
          const courseResponse = await page.request.get(`${gateway}/course/api/instructor/courses/${courseId}`, { headers: headersFor(instructorToken) });
          if (courseResponse.ok()) {
            const currentCourse = (await courseResponse.json()).data;
            const archived = await page.request.post(`${gateway}/course/api/instructor/courses/${courseId}/draft-archive`, {
              headers: headersFor(instructorToken), data: { commandId: randomUUID(), expectedRevision: currentCourse.draftRevision, reason: 'Cleanup of task-owned development ARTICLE recovery fixture.' },
            });
            expect(archived.ok(), 'task-owned Course fixture must be archived after the scenario').toBe(true);
            const readback = await page.request.get(`${gateway}/course/api/instructor/courses/${courseId}`, { headers: headersFor(instructorToken) });
            expect(readback.ok()).toBe(true);
            expect((await readback.json()).data.status).toBe('ARCHIVED');
          }
        }
      }
    }
    expect(courseArchived, 'fixture cleanup must archive and verify the task-owned Course').toBe(true);
  });

  test('Instructor views Creator Studio and can manage course drafts', async ({ page }) => {
    test.setTimeout(120000);
    await loginAs(page, instructorEmail, '/instructor/courses');

    await expect(page).toHaveURL(/\/instructor\/courses/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    await expect(page.getByRole('heading', { name: 'Tài nguyên của tôi', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Tạo tài nguyên mới', exact: true })).toBeVisible();
    const courseId = process.env.R5_BROWSER_COURSE_ID;
    expect(courseId, 'published technical Course fixture is required').toBeTruthy();
    const token = (await page.context().cookies()).find(c => c.name === 'accessToken')?.value;
    expect(token).toBeTruthy();
    const response = await page.request.get(`${gateway}/course/api/instructor/courses/${courseId}/workflow`, { headers: { Authorization: `Bearer ${token}` } });
    expect(response.status()).toBe(200);
    const workflow = (await response.json()).data;
    expect(workflow.publishedVersion.id).toBe(process.env.R5_BROWSER_VERSION_ID);
    await page.goto(`/instructor/courses/${courseId}?step=5`);
    await expect(page.getByText('Trạng thái kiểm duyệt', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Xuất bản khóa học', exact: true })).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const results = await new AxeBuilder({ page }).include('main').analyze();
    expect(results.violations.filter(v => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
  });

  test('Admin accesses Course Submissions Review Queue and Mapping Moderation tabs', async ({ page }) => {
    test.setTimeout(120000);
    await loginAs(page, adminEmail, '/admin/courses');

    await expect(page).toHaveURL(/\/admin\/courses/);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

    // Verify tabs exist: Hàng đợi kiểm duyệt, Duyệt liên kết Roadmap, Danh mục nội dung
    const submissionsTab = page.getByRole('button', { name: /Hàng đợi kiểm duyệt/i });
    const mappingsTab = page.getByRole('button', { name: /Duyệt liên kết Roadmap/i });
    const catalogTab = page.getByRole('button', { name: /Danh mục nội dung/i });

    await expect(submissionsTab).toBeVisible();
    await expect(mappingsTab).toBeVisible();
    await expect(catalogTab).toBeVisible();

    // Switching tabs does not throw or crash
    await mappingsTab.click();
    await expect(mappingsTab).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByText('Xét duyệt đề xuất liên kết Roadmap Item', { exact: true })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Lọc trạng thái liên kết', exact: true })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const results = await new AxeBuilder({ page }).include('main').analyze();
    expect(results.violations.filter(v => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);

    await catalogTab.click();
    await submissionsTab.click();
  });

  test('Guest reads canonical core even when no Creator supply is published', async ({ page }) => {
    test.setTimeout(120000);
    // Navigate to a canonical roadmap item
    await page.goto('/roadmaps/java/items/java-fundamentals');

    // Core content must be present and prominent
    const coreHeading = page.getByRole('heading', { name: /Nội dung cốt lõi/i });
    await expect(coreHeading).toBeVisible();
    await expect(page.getByRole('link', { name: 'Quay lại roadmap', exact: true })).toHaveAttribute('href', '/roadmaps/java#roadmap-item-java-fundamentals');
  });

  test('Guest exact FREE ARTICLE preserves reviewed version and return Item @a11y', async ({ page }) => {
    test.setTimeout(120000);
    const slug = process.env.R5_BROWSER_COURSE_SLUG;
    const version = process.env.R5_BROWSER_VERSION_ID;
    const lesson = process.env.R5_BROWSER_LESSON_ID;
    expect(slug, 'published technical fixture slug is required').toBeTruthy();
    expect(version, 'published exact version is required').toBeTruthy();
    expect(lesson, 'published exact lesson is required').toBeTruthy();
    const response = await page.request.get(`${gateway}/course/api/public/course-versions/${version}/free-preview?lessonVersionId=${lesson}`);
    expect(response.status()).toBe(200);
    const payload = (await response.json()).data;
    expect(payload.courseVersionId).toBe(version);
    expect(payload.lesson.id).toBe(lesson);
    const returnTo = '/roadmaps/sql/items/sql';
    await page.goto(`/courses/${slug}/resources/${version}?lessonId=${lesson}&returnTo=${encodeURIComponent(returnTo)}`);
    await expect(page.getByRole('heading', { level: 1, name: payload.lesson.title })).toBeVisible();
    await expect(page.getByText(payload.lesson.content, { exact: true })).toBeVisible();
    const back = page.getByRole('link', { name: 'Quay lại lộ trình', exact: true });
    await expect(back).toHaveAttribute('href', returnTo);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const results = await new AxeBuilder({ page }).include('main').analyze();
    expect(results.violations.filter(v => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
    await back.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/roadmaps\/sql\/items\/sql$/);
    await expect(page.getByRole('heading', { name: 'Nội dung cốt lõi', exact: true })).toBeVisible();
  });

  test('Admin sees actual immutable published submission and ARTICLE preview @a11y', async ({ page }) => {
    test.setTimeout(180000);
    const submissionId = process.env.R5_BROWSER_SUBMISSION_ID;
    expect(submissionId, 'published technical submission is required').toBeTruthy();
    await loginAs(page, adminEmail, `/admin/courses/submissions/${submissionId}`);
    const token = (await page.context().cookies()).find(c => c.name === 'accessToken')?.value;
    expect(token).toBeTruthy();
    const response = await page.request.get(`${gateway}/course/api/admin/course-submissions/${submissionId}`, { headers: { Authorization: `Bearer ${token}` } });
    expect(response.status()).toBe(200);
    const { submission } = (await response.json()).data;
    expect(submission.courseVersion.id).toBe(process.env.R5_BROWSER_VERSION_ID);
    expect(submission.status).toBe('PUBLISHED');
    await expect(page.getByText(submission.sourceFingerprint, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Xem trước (Preview)', exact: true }).click();
    await expect(page.getByText('A clarified, version-bound article body for the R5 development journey.', { exact: true })).toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const results = await new AxeBuilder({ page }).include('main').analyze();
    expect(results.violations.filter(v => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
  });

  test('Guest plays exact FREE VIDEO and loads approved captions across Kong @a11y', async ({ page }) => {
    test.setTimeout(120000);
    const slug = process.env.R5_BROWSER_VIDEO_SLUG;
    const version = process.env.R5_BROWSER_VIDEO_VERSION_ID;
    const lesson = process.env.R5_BROWSER_VIDEO_LESSON_ID;
    expect(slug, 'published VIDEO fixture slug is required').toBeTruthy();
    expect(version, 'published VIDEO version is required').toBeTruthy();
    expect(lesson, 'published VIDEO lesson is required').toBeTruthy();
    await page.goto(`/courses/${slug}/resources/${version}?lessonId=${lesson}`);
    const video = page.locator('video');
    await expect(video).toBeVisible();
    await expect(video).toHaveAttribute('crossorigin', 'anonymous');
    await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState)).toBeGreaterThanOrEqual(2);
    await video.evaluate((element: HTMLVideoElement) => {
      const track = element.querySelector('track');
      if (track) track.track.mode = 'showing';
      void element.play();
    });
    await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0);
    await expect.poll(() => video.evaluate(element => element.querySelector('track')?.readyState)).toBe(2);
    const cues = await video.evaluate(element => Array.from(element.querySelector('track')?.track.cues ?? []).map(cue => (cue as VTTCue).text));
    expect(cues).toEqual(['Nội dung video fixture đã được duyệt.']);
    await video.evaluate((element: HTMLVideoElement) => element.pause());
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const results = await new AxeBuilder({ page }).include('main').analyze();
    expect(results.violations.filter(v => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
  });

  test('Admin plays the frozen VIDEO through authenticated Media without learner writes', async ({ page }) => {
    test.setTimeout(180000);
    const submissionId = process.env.R5_BROWSER_VIDEO_SUBMISSION_ID;
    expect(submissionId, 'published VIDEO submission is required').toBeTruthy();
    await loginAs(page, adminEmail, `/admin/courses/submissions/${submissionId}`);
    const token = (await page.context().cookies()).find(c => c.name === 'accessToken')?.value;
    expect(token).toBeTruthy();
    const response = await page.request.get(`${gateway}/course/api/admin/course-submissions/${submissionId}`, { headers: { Authorization: `Bearer ${token}` } });
    expect(response.status()).toBe(200);
    const { submission } = (await response.json()).data;
    expect(submission.courseVersion.id).toBe(process.env.R5_BROWSER_VIDEO_VERSION_ID);
    await expect(page.getByText(submission.sourceFingerprint, { exact: true })).toBeVisible();
    const learnerWrites: string[] = [];
    page.on('request', request => {
      if (!['GET', 'HEAD'].includes(request.method()) && /\/(learning|payment)\//.test(request.url())) learnerWrites.push(request.url());
    });
    await page.getByRole('button', { name: 'Xem trước (Preview)', exact: true }).click();
    const video = page.locator('video');
    await expect(video).toHaveAttribute('src', `/api/media/${process.env.R5_BROWSER_VIDEO_MEDIA_ID}/content`);
    await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.readyState)).toBeGreaterThanOrEqual(2);
    await video.evaluate((element: HTMLVideoElement) => { void element.play(); });
    await expect.poll(() => video.evaluate((element: HTMLVideoElement) => element.currentTime)).toBeGreaterThan(0);
    await video.evaluate((element: HTMLVideoElement) => element.pause());
    await expect(page.getByText('Nội dung video fixture đã được duyệt.', { exact: true })).toBeVisible();
    expect(learnerWrites).toEqual([]);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    const results = await new AxeBuilder({ page }).include('main').analyze();
    expect(results.violations.filter(v => v.impact === 'critical' || v.impact === 'serious')).toEqual([]);
  });
});
