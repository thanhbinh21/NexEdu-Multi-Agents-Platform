import { expect, request, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('included CourseVersion Q&A leads to a reviewed FAQ and moderation hides it for that pin', async ({ page, browser }) => {
  test.setTimeout(360_000);
  page.setDefaultTimeout(25_000);
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  const baseURL = process.env.E2E_BASE_URL || 'http://localhost:3000';
  const client = await request.newContext({ timeout: 25_000 });
  const marker = `Plan 4 Q&A ${randomUUID().slice(0, 8)}`;
  const creatorEmail = `plan4-creator-${randomUUID()}@nexedu.test`;
  const learnerEmail = `plan4-learner-${randomUUID()}@nexedu.test`;
  const questionTitle = `${marker} retry question`;
  const sourceQuestion = 'How should I handle a retry after a timeout?';
  const faqQuestion = 'What is the safe retry pattern?';
  const faqAnswer = 'Retry only the same request with the same idempotency key. Keep the original input until the result is confirmed.';
  let admin: string | undefined;
  let creator: string | undefined;
  let learner: string | undefined;
  let creatorId: string | undefined;
  let learnerId: string | undefined;
  let courseId: string | undefined;
  let courseSlug: string | undefined;
  let lessonId: string | undefined;
  let succeeded = false;
  let creatorContext: Awaited<ReturnType<typeof browser.newContext>> | undefined;
  let learnerContext: Awaited<ReturnType<typeof browser.newContext>> | undefined;
  let adminContext: Awaited<ReturnType<typeof browser.newContext>> | undefined;
  const browserErrors: string[] = [];
  page.on('pageerror', (error) => browserErrors.push(error.message));

  async function call(token: string | undefined, path: string, method = 'GET', data?: unknown) {
    const response = await client.fetch(`${gateway}${path}`, {
      method,
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      ...(data === undefined ? {} : { data }),
    });
    return response;
  }
  async function ok(token: string | undefined, path: string, method = 'GET', data?: unknown, status = 200) {
    const response = await call(token, path, method, data);
    const body = await response.json();
    expect(response.status(), `${path}: ${body.message}`).toBe(status);
    expect(body.success).toBe(true);
    expect(body.trace_id).toBeTruthy();
    return body.data;
  }
  async function signIn(target: typeof page, email: string) {
    target.setDefaultTimeout(25_000);
    target.setDefaultNavigationTimeout(30_000);
    await target.goto('/login');
    await target.getByLabel('Email', { exact: true }).fill(email);
    await target.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await target.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(target).not.toHaveURL(/\/login/, { timeout: 30_000 });
  }
  async function saveButton(name: string) {
    const button = page.getByRole('button', { name, exact: true });
    await button.click();
    await expect(button).toBeEnabled();
    await page.waitForLoadState('networkidle');
  }
  async function waitForNotification(token: string, type: 'QA_QUESTION_CREATED' | 'QA_ANSWER_CREATED', expectedQuestionId?: string) {
    for (let attempt = 0; attempt < 45; attempt += 1) {
      const result = await ok(token, '/notification/api/my?limit=50');
      const match = result.items.find((item: { type: string; metadata: Record<string, unknown> }) =>
        item.type === type && (!expectedQuestionId || item.metadata.questionId === expectedQuestionId));
      if (match) return match;
      await page.waitForTimeout(2_000);
    }
    throw new Error(`Timed out waiting for ${type} in the development notification feed.`);
  }

  try {
    admin = (await ok(undefined, '/auth/login', 'POST', {
      email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_PASSWORD,
    })).accessToken;
    const registeredCreator = await createDevelopmentSession({
      accountType: 'CREATOR', email: creatorEmail, password: process.env.E2E_PASSWORD, name: marker,
    }, gateway);
    creator = registeredCreator.accessToken;
    creatorId = registeredCreator.user.id;
    expect(registeredCreator.user.role).toBe('CREATOR');
    const application = await ok(creator, '/auth/creator/application', 'POST', {
      fullName: marker, phone: '0900000000', expertise: 'Web development', experienceYears: 3,
      bio: 'Development-only Creator for Plan 4 technical acceptance; this scenario is not human validation.',
      professionalEvidence: [{ kind: 'PROJECT', url: 'https://example.test/plan4-qa', description: 'Synthetic development evidence for technical workflow checks.' }],
    }, 201);
    await ok(admin, `/auth/admin/creator/applications/${application.request?.id || application.id}/approve`, 'PUT', {});
    expect((await ok(creator, '/auth/creator/application/me')).eligibility).toMatchObject({ role: 'CREATOR', credentialStatus: 'ACTIVE', eligible: true });

    creatorContext = await browser.newContext({ baseURL });
    const creatorPage = await creatorContext.newPage();
    creatorPage.on('pageerror', (error) => browserErrors.push(error.message));
    await signIn(creatorPage, creatorEmail);
    if (new URL(creatorPage.url()).pathname === '/creator/apply') {
      await creatorPage.getByRole('button', { name: 'Vào Creator Studio', exact: true }).click();
    }
    const categories = await ok(creator, '/course/api/categories');
    const categoryId = categories.find((item: { name: string }) => /backend|web|typescript/i.test(item.name))?.id || categories[0].id;
    await creatorPage.goto('/creator/studio/courses/create');
    await creatorPage.getByRole('radio', { name: 'Khóa học nhiều bài', exact: true }).check();
    await creatorPage.locator('#creator-topic').fill(marker);
    await creatorPage.locator('#creator-summary').fill('Course development miễn phí dùng để kiểm tra policy Q&A theo CourseVersion, FAQ và moderation.');
    await creatorPage.getByRole('button', { name: 'Tạo khóa học nhiều bài', exact: true }).click();
    await creatorPage.waitForURL((url) => url.pathname.startsWith('/creator/studio/courses/') && !url.pathname.endsWith('/create'));
    courseId = new URL(creatorPage.url()).pathname.split('/').at(-1)!;

    await creatorPage.locator('#course-category').selectOption(categoryId);
    await creatorPage.locator('#course-language').selectOption('vi');
    await creatorPage.getByRole('button', { name: 'Lưu thông tin cơ bản', exact: true }).click();
    await creatorPage.waitForLoadState('networkidle');
    await creatorPage.goto(`/creator/studio/courses/${courseId}?step=2`);
    await creatorPage.locator('#course-thumbnail-url').fill(`${baseURL}/nexedu-logo.svg`);
    await creatorPage.getByRole('button', { name: 'Lưu chi tiết', exact: true }).click();
    await creatorPage.waitForLoadState('networkidle');
    await creatorPage.goto(`/creator/studio/courses/${courseId}?step=3`);
    await creatorPage.getByPlaceholder('Tên chương (hệ thống tự đánh số Chương 1, 2...)').fill(`${marker} lessons`);
    await creatorPage.getByRole('button', { name: 'Thêm chương', exact: true }).click();
    await expect(creatorPage.getByText(`${marker} lessons`, { exact: true })).toBeVisible();
    const lessonTitle = `${marker} lesson`;
    await creatorPage.getByPlaceholder('Tên bài học mới').last().fill(lessonTitle);
    await creatorPage.getByRole('button', { name: 'Thêm bài', exact: true }).last().click();
    await expect(creatorPage.getByText(lessonTitle, { exact: true })).toBeVisible();
    await creatorPage.goto(`/creator/studio/courses/${courseId}?step=4`);
    await creatorPage.getByPlaceholder('Nhập nội dung/mô tả (không bắt buộc)').last().fill('Development lesson: use a bounded retry policy and reuse the same request key after an uncertain network result.');
    await creatorPage.getByRole('button', { name: 'Lưu mô tả', exact: true }).last().click();
    await expect(creatorPage.getByRole('main').getByText(`Đã lưu mô tả cho "${lessonTitle}".`, { exact: true })).toBeVisible();
    await creatorPage.goto(`/creator/studio/courses/${courseId}?step=5`);
    await creatorPage.locator('#course-outcomes').fill('Giải thích cách xử lý retry sau một kết quả mạng chưa xác nhận.');
    await creatorPage.locator('#target-learners').fill('Người mới học phát triển backend.');
    await creatorPage.locator('#course-workload').fill('Khoảng 20 phút đọc và thực hành tùy chọn.');
    await creatorPage.locator('#guided-learning-minutes').fill('20');
    await creatorPage.locator('#optional-practice-minutes').fill('5');
    await creatorPage.locator('#completion-summary').fill('Đọc bài học bắt buộc và tự xác nhận đã hoàn thành.');
    await creatorPage.locator('#accessibility-summary').fill('Nội dung văn bản hỗ trợ bàn phím và trình đọc màn hình.');
    await creatorPage.locator('#instructor-relevance-statement').fill('Development Creator dùng cho kiểm thử kỹ thuật.');
    await creatorPage.getByRole('checkbox', { name: lessonTitle, exact: true }).check();
    await creatorPage.locator('#has-direct-support').check();
    await creatorPage.locator('#support-terms-summary').fill('Câu hỏi về nội dung bài học, ví dụ và cách thực hành.');
    await creatorPage.getByRole('button', { name: 'Lưu bản nháp cam kết và mapping', exact: true }).click();
    await expect(creatorPage.getByRole('button', { name: 'Lưu bản nháp cam kết và mapping', exact: true })).toBeEnabled();
    await creatorPage.getByRole('button', { name: 'Kiểm tra readiness theo Publisher', exact: true }).click();
    await expect(creatorPage.getByText('Publisher xác nhận đã sẵn sàng', { exact: true })).toBeVisible();
    await creatorPage.getByRole('button', { name: 'Xuất bản khóa học', exact: true }).click();
    await creatorPage.getByRole('button', { name: 'Xuất bản ngay', exact: true }).click();
    await expect(creatorPage.getByText('Đang công khai', { exact: true })).toBeVisible();

    const course = await ok(creator, `/course/api/instructor/courses/${courseId}`);
    courseSlug = course.slug;
    expect(course.activeVersionId).toBeTruthy();
    expect(course.completionPolicy.supportPromise).toMatchObject({ hasDirectSupport: true, supportedTypes: ['QA_QUESTION'], expectedResponseWindowHours: null });
    const publicCourse = await ok(undefined, `/course/api/courses/${course.slug}`);
    expect(publicCourse.promise.supportPromise.supportedTypes).toContain('QA_QUESTION');
    lessonId = publicCourse.chapters.flatMap((chapter: { lessons: Array<{ id: string; stableLessonKey?: string }> }) => chapter.lessons)
      .map((lesson: { id: string; stableLessonKey?: string }) => lesson.stableLessonKey?.startsWith('lesson:') ? lesson.stableLessonKey.slice(7) : lesson.id)[0];
    expect(lessonId).toBeTruthy();
    await creatorPage.goto(`/courses/${course.slug}`);
    await expect(creatorPage.getByText('CourseVersion này có Q&A cùng Creator.', { exact: true })).toBeVisible();

    const registeredLearner = await createDevelopmentSession({
      accountType: 'LEARNER', email: learnerEmail, password: process.env.E2E_PASSWORD, name: `${marker} Learner`,
    }, gateway);
    learner = registeredLearner.accessToken;
    learnerId = registeredLearner.user.id;
    await ok(learner, `/learning/api/courses/${courseId}/enroll`, 'POST', {}, 201);
    learnerContext = await browser.newContext({ baseURL });
    const learnerPage = await learnerContext.newPage();
    learnerPage.on('pageerror', (error) => browserErrors.push(error.message));
    await signIn(learnerPage, learnerEmail);
    const learnUrl = `/learn/${courseId}/lesson/${lessonId}`;
    await learnerPage.goto(learnUrl);
    await expect(learnerPage.getByRole('heading', { name: 'Hỏi đáp và câu trả lời thường gặp' })).toBeVisible();
    await expect(learnerPage.getByRole('heading', { name: 'Hỏi đáp cùng Creator' })).toBeVisible();
    await learnerPage.getByLabel('Tiêu đề câu hỏi').fill(questionTitle);
    await learnerPage.getByLabel('Nội dung câu hỏi').fill(sourceQuestion);
    await learnerPage.getByRole('button', { name: 'Đặt câu hỏi' }).click();
    await expect(learnerPage.getByText(questionTitle, { exact: true })).toBeVisible();
    const questionList = await ok(creator, `/learning/api/courses/${courseId}/qa?courseVersionId=${course.activeVersionId}`);
    const createdQuestion = questionList.find((item: { title: string }) => item.title === questionTitle);
    expect(createdQuestion).toBeTruthy();
    const questionNotification = await waitForNotification(creator!, 'QA_QUESTION_CREATED', createdQuestion.id);
    expect(questionNotification.metadata).toMatchObject({ courseId, questionId: createdQuestion.id });

    await creatorPage.getByRole('button', { name: /Thông báo/ }).click();
    await creatorPage.getByRole('button').filter({ hasText: questionTitle }).click();
    await creatorPage.waitForURL((url) => url.pathname === '/creator/studio/qa'
      && url.searchParams.get('courseId') === courseId
      && url.searchParams.get('questionId') === createdQuestion.id);
    await expect(creatorPage.locator(`#qa-question-${createdQuestion.id}`)).toHaveAttribute('aria-current', 'true');

    const answerContent = 'Retry the same operation with the same idempotency key after a timeout; do not create a new request key.';
    const questionCard = creatorPage.locator(`#qa-question-${createdQuestion.id}`);
    await questionCard.getByPlaceholder('Nhập câu trả lời giải đáp cho học viên...').fill(answerContent);
    await questionCard.getByRole('button', { name: 'Trả lời', exact: true }).click();
    await expect(questionCard.getByPlaceholder('Nhập câu trả lời giải đáp cho học viên...')).toHaveValue('');
    await expect(questionCard.getByText(answerContent, { exact: true })).toBeVisible();
    const answered = await ok(creator, `/learning/api/courses/${courseId}/qa?courseVersionId=${course.activeVersionId}`);
    const answerResult = answered.find((item: { id: string }) => item.id === createdQuestion.id).answers.find((answer: { content: string }) => answer.content === answerContent);
    expect(answerResult.isInstructor).toBe(true);
    await waitForNotification(learner!, 'QA_ANSWER_CREATED', createdQuestion.id);

    await creatorPage.goto(`/creator/studio/courses/${courseId}/faqs`);
    await expect(creatorPage.getByRole('heading', { name: 'FAQ của khóa học' })).toBeVisible();
    await creatorPage.getByRole('button', { name: 'FAQ mới' }).click();
    await creatorPage.locator('#faq-question').fill(faqQuestion);
    await creatorPage.locator('#faq-answer').fill(faqAnswer);
    await creatorPage.locator('#faq-source').selectOption(`${createdQuestion.id}:${answerResult.id}`);
    await creatorPage.getByRole('button', { name: 'Lưu bản nháp' }).click();
    await expect(creatorPage.getByText('Bản nháp FAQ đã được lưu.', { exact: true })).toBeVisible();
    const faqId = (await ok(creator, `/learning/api/courses/${courseId}/faqs?courseVersionId=${course.activeVersionId}`)).find((faq: { question: string }) => faq.question === faqQuestion).id;

    await ok(creator, `/learning/api/courses/${courseId}/faqs/${faqId}`, 'PUT', {
      expectedRevision: 0, question: faqQuestion, answer: `${faqAnswer} Keep the request input until completion is confirmed.`,
      lessonId: null, displayOrder: 0, isPublished: false,
    });
    await creatorPage.locator('#faq-question').fill(`${faqQuestion} local edit`);
    await creatorPage.getByRole('button', { name: 'Lưu bản nháp' }).click();
    await expect(creatorPage.getByText(/revision đã thay đổi/)).toBeVisible();
    await expect(creatorPage.locator('#faq-question')).toHaveValue(`${faqQuestion} local edit`);
    creatorPage.once('dialog', (dialog) => dialog.accept());
    await creatorPage.getByRole('button', { name: 'Tải lại phiên bản máy chủ' }).click();
    await expect(creatorPage.locator('#faq-question')).toHaveValue(faqQuestion);
    await creatorPage.getByRole('checkbox', { name: 'Ghim cho học viên' }).check();
    await creatorPage.getByRole('button', { name: 'Lưu và ghim' }).click();
    await expect(creatorPage.getByText('FAQ đã được ghim trong CourseVersion này.', { exact: true })).toBeVisible();

    await test.step('learner reads the pinned FAQ and submits a report', async () => {
      await learnerPage.goto(learnUrl);
      await expect(learnerPage.getByRole('heading', { name: faqQuestion, exact: true })).toBeVisible();
      await expect(learnerPage.getByText(`${faqAnswer} Keep the request input until completion is confirmed.`, { exact: true })).toBeVisible();
      const faqCard = learnerPage.locator('article').filter({ has: learnerPage.getByRole('heading', { name: faqQuestion, exact: true }) });
      await faqCard.getByText('Báo cáo câu trả lời', { exact: true }).click();
      await faqCard.getByLabel(`Lý do báo cáo FAQ ${faqQuestion}`).fill('The published answer needs an Admin review.');
      await faqCard.getByRole('button', { name: 'Gửi báo cáo' }).click();
      await expect(learnerPage.getByText('FAQ report submitted', { exact: false })).toBeVisible();
    });

    adminContext = await browser.newContext({ baseURL });
    const adminPage = await adminContext.newPage();
    adminPage.on('pageerror', (error) => browserErrors.push(error.message));
    await test.step('Admin hides the reported FAQ and learner access updates', async () => {
      await signIn(adminPage, process.env.E2E_ADMIN_EMAIL!);
      await adminPage.goto('/admin/course-faq-reports');
      await expect(adminPage.getByRole('heading', { name: 'Báo cáo FAQ' })).toBeVisible();
      const reportCard = adminPage.locator('main .glass-panel')
        .filter({ hasText: `Course ${courseId} · CourseVersion ${course.activeVersionId} ·` })
        .last();
      await expect(reportCard).toBeVisible();
      await reportCard.getByLabel(/Lý do xử lý/).fill('Source and wording reviewed; hide this FAQ pending correction.');
      await reportCard.getByRole('button', { name: 'Ẩn FAQ' }).click();
      await expect(adminPage.getByText('FAQ report resolved', { exact: true })).toBeVisible();

      await learnerPage.goto(learnUrl);
      await expect(learnerPage.getByRole('heading', { name: faqQuestion, exact: true })).toHaveCount(0);
      await learnerPage.setViewportSize({ width: 390, height: 844 });
      expect(await learnerPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    });
    expect(browserErrors).toEqual([]);
    succeeded = true;
  } finally {
    if (admin && courseId && learnerId) await call(admin, '/learning/api/admin/support/revoke-enrollment', 'POST', {
      userId: learnerId, courseId, reason: 'Revoke task-owned Plan 4 development acceptance access.', idempotencyKey: randomUUID(),
    });
    if (admin && courseId) await call(admin, `/course/api/admin/courses/${courseId}/status`, 'PATCH', {
      status: 'ARCHIVED', reason: 'Archive task-owned Plan 4 development acceptance content.', commandId: randomUUID(),
    });
    if (admin && creatorId) await call(admin, `/auth/admin/users/${creatorId}/status`, 'PATCH', {
      status: 'BANNED', reason: 'Disable task-owned Plan 4 development Creator identity.', commandId: randomUUID(), idempotencyKey: randomUUID(),
    });
    if (admin && learnerId) await call(admin, `/auth/admin/users/${learnerId}/status`, 'PATCH', {
      status: 'BANNED', reason: 'Disable task-owned Plan 4 development Learner identity.', commandId: randomUUID(), idempotencyKey: randomUUID(),
    });
    if (creator) await call(creator, '/auth/logout', 'POST');
    if (learner) await call(learner, '/auth/logout', 'POST');
    if (admin) await call(admin, '/auth/logout', 'POST');
    await Promise.all([creatorContext?.close(), learnerContext?.close(), adminContext?.close()]);
    await client.dispose();
    if (!succeeded) console.log('Plan 4 development scenario cleanup completed after an unsuccessful assertion.');
  }
});
import { createDevelopmentSession } from '../../../scripts/lib/development-identities.cjs';
