import { test, expect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('A09/A19 Creator default single-video authoring preserves draft and Paid selection', async ({ page }) => {
  test.setTimeout(150_000);
  expect(process.env.E2E_SKIP_SEED).toBe('true');
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  const login = await page.request.post(`${gateway}/auth/login`, { data: {
    email: process.env.E2E_INSTRUCTOR_EMAIL, password: process.env.E2E_PASSWORD,
  } });
  expect(login.status()).toBe(200);
  const identity = (await login.json()).data;
  const headers = { Authorization: `Bearer ${identity.accessToken}` };
  let courseId: string | undefined;
  const title = `NEXEDU draft regression ${randomUUID()}`;
  try {
    await page.goto('/login?returnTo=%2Finstructor%2Fcourses%2Fcreate', { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_INSTRUCTOR_EMAIL!);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/instructor');
    await page.goto('/instructor/courses/create', { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Chủ đề', { exact: false }).fill(title);
    await page.getByLabel('Tóm tắt nội dung', { exact: false }).fill('Technical development draft. Preserve a single concrete topic and resources.');
    await page.getByRole('button', { name: 'Tiếp tục thêm video', exact: true }).click();
    await page.waitForURL(url => /\/instructor\/courses\/[0-9a-f-]+\/single-video$/.test(url.pathname));
    courseId = page.url().match(/\/courses\/([^/]+)\//)![1];
    await expect(page.getByLabel('Chủ đề', { exact: false })).toHaveValue(title);
    await expect(page.getByText('Không bao gồm hỏi đáp hay hỗ trợ riêng từ Creator.', { exact: false }).first()).toBeVisible();
    await expect(page.getByRole('region', { name: 'Assessment authoring' })).toHaveCount(0);
    await page.getByLabel('Quyền truy cập', { exact: true }).selectOption('PAID');
    await expect(page.getByLabel('Quyền truy cập', { exact: true })).toHaveValue('PAID');
    await page.getByLabel('Giá nội dung', { exact: true }).fill('120000');
    await page.getByLabel('URL ảnh bìa', { exact: false }).fill('http://localhost:3000/nexedu-logo.svg');
    await page.getByLabel('Người xem phù hợp', { exact: false }).fill('Backend developers exploring safe retries.');
    await page.getByLabel('Thời lượng hoặc cách sử dụng', { exact: false }).fill('Short technical video with an original checklist.');
    await page.getByLabel('Mẹo và kinh nghiệm', { exact: true }).fill('Reconcile an operation before retrying.');
    await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect.poll(async () => {
      const read = await page.request.get(`${gateway}/course/api/instructor/courses/${courseId}`, { headers });
      const course = (await read.json()).data;
      return { price: Number(course.draftPrice ?? course.price), tips: course.authoringDraft?.creatorContent?.tips };
    }, { timeout: 30_000 }).toEqual({ price: 120000, tips: ['Reconcile an operation before retrying.'] });
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.getByLabel('Quyền truy cập', { exact: true })).toHaveValue('PAID');
    await expect(page.getByLabel('Giá nội dung', { exact: true })).toHaveValue('120000');
    await expect(page.getByLabel('Mẹo và kinh nghiệm', { exact: true })).toHaveValue('Reconcile an operation before retrying.');
    await page.getByRole('button', { name: 'Kiểm tra và xuất bản', exact: true }).click();
    await expect(page.getByRole('alert').getByText(/Bản nháp cần đúng một video chính/)).toBeVisible({ timeout: 30_000 });
    await expect(page.getByLabel('Chủ đề', { exact: false })).toHaveValue(title);
    await expect(page.getByLabel('Mẹo và kinh nghiệm', { exact: true })).toHaveValue('Reconcile an operation before retrying.');
    const blockedDraftResponse = await page.request.get(`${gateway}/course/api/instructor/courses/${courseId}`, { headers });
    expect(blockedDraftResponse.status()).toBe(200);
    expect((await blockedDraftResponse.json()).data.status).toBe('DRAFT');
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    const scan = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa']).analyze();
    expect(scan.violations.filter(v => v.impact === 'critical' || v.impact === 'serious').map(v => ({
      id: v.id, nodes: v.nodes.map(node => ({ target: node.target, reason: node.failureSummary })),
    }))).toEqual([]);
  } finally {
    // Only the fresh unpublished draft created by this test may be removed.
    if (!courseId) {
      const list = await page.request.get(`${gateway}/course/api/instructor/courses`, { headers });
      if (list.ok()) courseId = (await list.json()).data.find((row: any) => row.title === title)?.id;
    }
    if (courseId) {
      const removed = await page.request.delete(`${gateway}/course/api/courses/${courseId}`, { headers });
      expect(removed.status()).toBe(200);
    }
  }
});

test.describe('M6-4 retained Course publication', () => {
  const courseId = process.env.M6_4_CREATOR_COURSE_ID;
  const existingLearnerId = process.env.M6_4_EXISTING_LEARNER_ID;
  const oldCourseVersionId = process.env.M6_4_OLD_COURSE_VERSION_ID;
  const privateMediaAssetId = process.env.M6_4_PRIVATE_MEDIA_ASSET_ID;
  const hasExplicitDevelopmentFixture = Boolean(courseId && existingLearnerId && oldCourseVersionId && privateMediaAssetId);

  test.skip(!hasExplicitDevelopmentFixture, 'Set the four M6-4 development fixture IDs to run the retained-Course lifecycle check.');

  test('canonical Creator publishes a Paid v2 through Studio while an existing Learner stays pinned to v1', async ({ page }) => {
    test.setTimeout(180_000);
    expect(process.env.E2E_SKIP_SEED).toBe('true');

    const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
    const creatorLogin = await page.request.post(`${gateway}/auth/login`, { data: {
      email: process.env.E2E_INSTRUCTOR_EMAIL,
      password: process.env.E2E_PASSWORD,
      rememberMe: false,
    } });
    expect(creatorLogin.status()).toBe(200);
    const creatorIdentity = (await creatorLogin.json()).data;
    const creatorHeaders = { Authorization: `Bearer ${creatorIdentity.accessToken}` };

    const learnerLogin = await page.request.post(`${gateway}/auth/login`, { data: {
      email: process.env.E2E_STUDENT_FREE_EMAIL,
      password: process.env.E2E_PASSWORD,
      rememberMe: false,
    } });
    expect(learnerLogin.status()).toBe(200);
    const learnerIdentity = (await learnerLogin.json()).data;
    const learnerHeaders = { Authorization: `Bearer ${learnerIdentity.accessToken}` };

    const readOwnerCourse = async () => {
      const response = await page.request.get(`${gateway}/course/api/instructor/courses/${courseId}`, { headers: creatorHeaders });
      expect(response.status()).toBe(200);
      const body = await response.json();
      expect(body.success).toBe(true);
      return body.data as any;
    };

    const readLearnerPin = async (headers: Record<string, string>) => {
      const response = await page.request.get(`${gateway}/learning/api/courses/${courseId}/enrollment-status`, { headers });
      expect(response.status()).toBe(200);
      const body = await response.json();
      expect(body.success).toBe(true);
      return body.data as { status: string; enrolled: boolean; courseVersionId: string | null };
    };

    try {
      const initialCourse = await readOwnerCourse();
      expect(initialCourse).toMatchObject({ id: courseId, status: 'PUBLISHED', activeVersionId: expect.any(String) });
      expect(initialCourse.authoringDraft?.creatorContent?.format).toBe('SINGLE_VIDEO');
      const originalPrice = Number(initialCourse.draftPrice ?? initialCourse.price ?? 0);
      const publicBeforeResponse = await page.request.get(`${gateway}/course/api/courses/${initialCourse.slug}`);
      expect(publicBeforeResponse.status()).toBe(200);
      const publicBefore = (await publicBeforeResponse.json()).data;
      expect(publicBefore.activeVersionId).toBe(oldCourseVersionId);
      expect(publicBefore.price).toBe(0);

      // The retained fixture must already be ACTIVE on this exact historical version.
      // Reruns never create or remove an enrollment.
      const initialLearnerPin = await readLearnerPin(learnerHeaders);
      expect(initialLearnerPin).toMatchObject({ status: 'ACTIVE', enrolled: true, courseVersionId: oldCourseVersionId });
      const learnerPinBefore = await readLearnerPin(learnerHeaders);
      expect(learnerPinBefore).toMatchObject({ status: 'ACTIVE', enrolled: true, courseVersionId: oldCourseVersionId });

      const deliveryBefore = await page.request.get(`${gateway}/media/api/media/${privateMediaAssetId}/delivery`, { headers: learnerHeaders });
      expect(deliveryBefore.status()).toBe(200);
      expect((await deliveryBefore.json()).data).toMatchObject({ mediaId: privateMediaAssetId, deliveryPolicy: 'AUTHENTICATED_REQUEST' });
      const privateBytesBefore = await page.request.get(`${gateway}/media/api/media/${privateMediaAssetId}/content`, {
        headers: { ...learnerHeaders, Range: 'bytes=0-31' },
      });
      expect(privateBytesBefore.status()).toBe(206);
      const firstPrivateBytes = await privateBytesBefore.body();
      expect(firstPrivateBytes.byteLength).toBe(32);

      const creatorLearnersBeforeResponse = await page.request.get(
        `${gateway}/learning/api/instructor/courses/${courseId}/learners?page=1&pageSize=100`,
        { headers: creatorHeaders },
      );
      expect(creatorLearnersBeforeResponse.status()).toBe(200);
      const creatorLearnersBefore = (await creatorLearnersBeforeResponse.json()).data.learners as Array<any>;
      const existingLearnerPinBefore = creatorLearnersBefore.find((learner) => learner.userId === existingLearnerId);
      expect(existingLearnerPinBefore).toMatchObject({
        userId: existingLearnerId,
        courseVersionId: oldCourseVersionId,
        revokedAt: null,
      });

      await page.goto(`/login?returnTo=${encodeURIComponent(`/instructor/courses/${courseId}/single-video`)}`, { waitUntil: 'domcontentloaded' });
      await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_INSTRUCTOR_EMAIL!);
      await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
      await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
      await page.waitForURL(url => url.pathname === '/instructor', { timeout: 60_000 });
      await page.goto(`/instructor/courses/${courseId}/single-video`, { waitUntil: 'domcontentloaded' });
      await expect(page.getByRole('heading', { name: 'Studio nội dung video' })).toBeVisible();

      const tips = page.getByLabel('Mẹo và kinh nghiệm', { exact: true });
      const originalTipsText = await tips.inputValue();
      const originalResources = initialCourse.authoringDraft.creatorContent.resources as Array<any>;
      const newResourceIndex = originalResources.length + 1;
      const suffix = randomUUID().slice(0, 8);
      const changedTip = `Kiểm tra đúng phiên bản và quyền truy cập trước khi sử dụng tài liệu (${suffix}).`;
      const changedResourceTitle = `Tài liệu theo phiên bản ${suffix}`;
      const changedResourceDescription = 'Đối chiếu nội dung tài liệu với CourseVersion đang được phục vụ.';
      const nextPrice = originalPrice > 0 ? originalPrice : 1200;

      await page.locator('#single-video-price').selectOption('PAID');
      await page.getByLabel('Giá nội dung', { exact: true }).fill(String(nextPrice));
      await tips.fill(changedTip);
      await page.getByRole('button', { name: /Thêm tài liệu/ }).click();
      await page.getByLabel(`Tên tài liệu ${newResourceIndex}`, { exact: true }).fill(changedResourceTitle);
      await page.getByLabel(`Mô tả tài liệu ${newResourceIndex}`, { exact: true }).fill(changedResourceDescription);
      // This LINK exercises authoring and publication only; it is not rights-acceptance evidence.
      await page.getByLabel(`URL tài liệu ${newResourceIndex}`, { exact: true }).fill(`https://example.com/nexedu-${suffix}`);

      await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
      await expect(page.getByText('Đã lưu nội dung và chính sách hỗ trợ NONE.', { exact: true })).toBeVisible({ timeout: 30_000 });
      await expect.poll(async () => {
        const saved = await readOwnerCourse();
        const content = saved.authoringDraft?.creatorContent;
        return {
          price: Number(saved.draftPrice ?? saved.price),
          tips: content?.tips,
          resource: content?.resources?.find((resource: any) => resource.title === changedResourceTitle)?.description,
        };
      }, { timeout: 30_000 }).toEqual({ price: nextPrice, tips: [changedTip], resource: changedResourceDescription });

      await page.reload({ waitUntil: 'domcontentloaded' });
      await expect(page.locator('#single-video-price')).toHaveValue('PAID');
      await expect(page.getByLabel('Giá nội dung', { exact: true })).toHaveValue(String(nextPrice));
      await expect(page.getByLabel('Mẹo và kinh nghiệm', { exact: true })).toHaveValue(changedTip);
      await expect(page.getByLabel(`Tên tài liệu ${newResourceIndex}`, { exact: true })).toHaveValue(changedResourceTitle);
      await expect(page.getByLabel(`Mô tả tài liệu ${newResourceIndex}`, { exact: true })).toHaveValue(changedResourceDescription);

      await page.getByRole('button', { name: 'Kiểm tra và xuất bản', exact: true }).click();
      await page.waitForURL(url => url.pathname === `/instructor/courses/${courseId}/detail`, { timeout: 90_000 });

      await expect.poll(async () => {
        const updated = await readOwnerCourse();
        return updated.activeVersionNumber;
      }, { timeout: 30_000 }).toBe(initialCourse.activeVersionNumber + 1);
      const publishedCourse = await readOwnerCourse();
      expect(publishedCourse.activeVersionId).not.toBe(initialCourse.activeVersionId);
      expect(publishedCourse).toMatchObject({
        status: initialCourse.status,
        moderationVersion: initialCourse.moderationVersion,
        saleStatus: initialCourse.saleStatus,
        servingStatus: initialCourse.servingStatus,
      });

      const publicAfterResponse = await page.request.get(`${gateway}/course/api/courses/${publishedCourse.slug}`);
      expect(publicAfterResponse.status()).toBe(200);
      const publicAfter = (await publicAfterResponse.json()).data;
      expect(publicAfter).toMatchObject({
        activeVersionId: publishedCourse.activeVersionId,
        activeVersionNumber: initialCourse.activeVersionNumber + 1,
        price: nextPrice,
      });
      expect(publicAfter.creatorContent.tips).toEqual([]);
      expect(publicAfter.creatorContent.resources).toContainEqual(expect.objectContaining({ title: changedResourceTitle, kind: 'LINK' }));

      const existingLearnerPinAfter = await readLearnerPin(learnerHeaders);
      expect(existingLearnerPinAfter).toMatchObject({ status: 'ACTIVE', enrolled: true, courseVersionId: oldCourseVersionId });
      const privateBytesAfter = await page.request.get(`${gateway}/media/api/media/${privateMediaAssetId}/content`, {
        headers: { ...learnerHeaders, Range: 'bytes=0-31' },
      });
      expect(privateBytesAfter.status()).toBe(206);
      expect(await privateBytesAfter.body()).toEqual(firstPrivateBytes);

      const creatorLearnersAfterResponse = await page.request.get(
        `${gateway}/learning/api/instructor/courses/${courseId}/learners?page=1&pageSize=100`,
        { headers: creatorHeaders },
      );
      expect(creatorLearnersAfterResponse.status()).toBe(200);
      const creatorLearnersAfter = (await creatorLearnersAfterResponse.json()).data.learners as Array<any>;
      const existingLearnerPinAfterPublish = creatorLearnersAfter.find((learner) => learner.userId === existingLearnerId);
      expect(existingLearnerPinAfterPublish).toMatchObject({
        userId: existingLearnerId,
        courseVersionId: oldCourseVersionId,
        revokedAt: null,
      });
      expect(originalTipsText).not.toBe(changedTip);
    } finally {
      await page.request.post(`${gateway}/auth/logout`, { headers: creatorHeaders }).catch(() => undefined);
      await page.request.post(`${gateway}/auth/logout`, { headers: learnerHeaders }).catch(() => undefined);
    }
  });
});
