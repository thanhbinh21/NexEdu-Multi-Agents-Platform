import { expect, test, request as playwrightRequest } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('Creator video upload rejects a wrong MIME type and recovers from interrupted bytes without false readiness', async ({ page }) => {
  test.setTimeout(120_000);
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  let courseId: string | undefined;
  let headers: Record<string, string> | undefined;
  const uploadIds = new Set<string>();
  const editorial = await playwrightRequest.newContext();
  let adminToken: string | undefined;
  let reviewerToken: string | undefined;
  let published = false;
  try {
    await page.goto('/login?returnTo=%2Finstructor%2Fcourses');
    await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_INSTRUCTOR_EMAIL!);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/instructor/courses');
    headers = { Authorization: `Bearer ${(await page.context().cookies()).find(cookie => cookie.name === 'accessToken')!.value}` };
    const created = await page.request.post(`${gateway}/course/api/courses`, { headers, data: { title: `UAT video recovery ${randomUUID()}`, description: 'Development media upload and transcript state transition scenario.', format: 'SINGLE_VIDEO', idempotencyKey: randomUUID(), price: 0 } });
    expect(created.status()).toBe(201);
    courseId = (await created.json()).data.id;
    await page.goto(`/instructor/courses/${courseId}/single-video`);
    await expect(page.getByRole('heading', { name: 'Studio nội dung video' })).toBeVisible();
    const input = page.locator('input[type=file][accept="video/*"]');
    await input.setInputFiles({ name: 'unsupported.txt', mimeType: 'text/plain', buffer: Buffer.from('A development input that is not a video.') });
    await expect(page.getByRole('alert').filter({ hasText: /MIME|định dạng|không.*hỗ trợ|không hợp lệ/ })).toBeVisible();
    let interrupted = 0;
    await page.route('**/api/media/*/upload', async route => {
      if (route.request().method() === 'PUT') {
        uploadIds.add(new URL(route.request().url()).pathname.split('/')[3]);
        interrupted++;
        await route.abort('failed');
      } else await route.continue();
    });
    const file = resolve('apps/web-client/public/demo/media/http-request-overview.mp4');
    await input.setInputFiles(file);
    await expect.poll(() => interrupted).toBe(1);
    await expect(page.getByRole('alert').filter({ hasText: 'Tải video thất bại. Bạn có thể thử lại cùng bản nháp này.' })).toBeVisible();
    await expect(page.getByText('Video riêng tư đã gắn vào bản nháp.', { exact: true })).toHaveCount(0);
    await page.unroute('**/api/media/*/upload');
    page.on('request', request => {
      if (request.method() === 'PUT' && /\/api\/media\/[^/]+\/upload$/.test(new URL(request.url()).pathname)) uploadIds.add(new URL(request.url()).pathname.split('/')[3]);
    });
    await input.setInputFiles(file);
    await expect(page.getByText('Video riêng tư đã gắn vào bản nháp.', { exact: true })).toBeVisible({ timeout: 40_000 });
    await page.reload();
    await expect(page.getByText('Video riêng tư đã gắn vào bản nháp.', { exact: true })).toBeVisible();
    const transcript = page.getByRole('region', { name: 'Transcript review' });
    const text = 'Development synthetic caption fixture. This text tests review state and is not an accuracy evaluation of the demo video.';
    await transcript.getByLabel('Nội dung transcript').fill(text);
    await transcript.getByRole('button', { name: 'Lưu bản manual' }).click();
    await expect(transcript.getByText('MANUAL · READY · PENDING', { exact: true })).toBeVisible();
    await transcript.getByRole('button', { name: 'Duyệt cho học viên' }).click();
    await expect(transcript.getByText('MANUAL · READY · APPROVED', { exact: true })).toBeVisible();
    await page.reload();
    await expect(transcript.getByLabel('Nội dung transcript')).toHaveValue(text);
    await expect(transcript.getByText('MANUAL · READY · APPROVED', { exact: true })).toBeVisible();
    await page.getByLabel('URL ảnh bìa', { exact: false }).fill('http://localhost:3000/nexedu-logo.svg');
    await page.getByLabel('Người xem phù hợp', { exact: false }).fill('Development testers');
    await page.getByLabel('Thời lượng hoặc cách sử dụng', { exact: false }).fill('Demo video for transport and playback testing.');
    await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    const readCourse = async () => (await (await page.request.get(`${gateway}/course/api/instructor/courses/${courseId}`, { headers })).json()).data;
    await expect.poll(async () => (await readCourse()).authoringDraft?.promise?.targetLearners).toEqual(['Development testers']);
    const draft = await readCourse();
    const submitted = await page.request.post(`${gateway}/course/api/instructor/courses/${courseId}/submissions`, { headers, data: { commandId: randomUUID(), expectedRevision: draft.draftRevision, publishInput: { promise: draft.authoringDraft.promise, completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: [] } } });
    expect(submitted.status()).toBe(201);
    const submission = (await submitted.json()).data;
    const submissionId = submission.submissionId || submission.id;
    const login = async (email: string) => {
      const response = await editorial.post(`${gateway}/auth/login`, { data: { email, password: process.env.E2E_PASSWORD } });
      expect(response.status()).toBe(200);
      return (await response.json()).data.accessToken;
    };
    reviewerToken = await login('knowledge-reviewer@nexedu.test');
    adminToken = await login(process.env.E2E_ADMIN_EMAIL!);
    const reviewed = await editorial.post(`${gateway}/course/api/admin/course-submissions/${submissionId}/review`, { headers: { Authorization: `Bearer ${reviewerToken}` }, data: { commandId: randomUUID(), expectedRevision: submission.revision, decision: 'APPROVE', reason: 'Synthetic development video fixture; approval verifies the technical workflow only.' } });
    expect(reviewed.status()).toBe(200);
    const review = (await reviewed.json()).data;
    const publication = await editorial.post(`${gateway}/course/api/courses/${courseId}/publish`, { headers: { Authorization: `Bearer ${adminToken}` }, data: { commandId: randomUUID(), submissionId, expectedRevision: review.revision } });
    expect(publication.status()).toBe(200);
    published = true;
    const course = await readCourse();
    const detail = await editorial.get(`${gateway}/course/api/admin/course-submissions/${submissionId}`, { headers: { Authorization: `Bearer ${adminToken}` } });
    const lesson = (await detail.json()).data.submission.courseVersion.sections[0].lessons[0];
    await page.goto(`/courses/${course.slug}/resources/${course.activeVersionId}?lessonId=${lesson.id}`);
    const video = page.locator('video');
    await expect(video).toBeVisible();
    await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).readyState), { timeout: 20_000 }).toBeGreaterThanOrEqual(1);
    await video.evaluate(async element => { await (element as HTMLVideoElement).play(); });
    await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).currentTime)).toBeGreaterThan(0);
    await video.evaluate(element => { const videoElement = element as HTMLVideoElement; videoElement.pause(); videoElement.currentTime = videoElement.duration / 2; });
    await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).seeking)).toBe(false);
    await expect(video.locator('track[kind=captions]')).toHaveCount(1);
    const captionUrl = await video.locator('track').getAttribute('src');
    const caption = await editorial.get(captionUrl!);
    expect(caption.status()).toBe(200);
    expect(await caption.text()).toContain('WEBVTT');
    test.info().annotations.push({ type: 'fixture', description: `Development video Course ${courseId}; upload/retry, manual review, public playback, seek and caption transport. Synthetic text is not caption accuracy evidence.` });
  } finally {
    await page.unroute('**/api/media/*/upload');
    if (headers && courseId) {
      const current = await page.request.get(`${gateway}/course/api/instructor/courses/${courseId}`, { headers });
      const course = (await current.json()).data;
      const archive = published
        ? await editorial.patch(`${gateway}/course/api/admin/courses/${courseId}/status`, { headers: { Authorization: `Bearer ${adminToken}` }, data: { status: 'ARCHIVED', commandId: randomUUID(), reason: 'Archive task-owned video playback fixture.' } })
        : await page.request.post(`${gateway}/course/api/instructor/courses/${courseId}/draft-archive`, { headers, data: { commandId: randomUUID(), expectedRevision: course.draftRevision, reason: 'Archive task-owned media retry regression fixture.' } });
      expect(archive.status()).toBe(200);
      for (const id of uploadIds) {
        const deleted = await page.request.delete(`${gateway}/media/api/media/${id}`, { headers });
        expect([200, 204, 409]).toContain(deleted.status());
      }
      await page.request.post(`${gateway}/auth/logout`, { headers });
    }
    for (const auth of [adminToken, reviewerToken]) if (auth) await editorial.post(`${gateway}/auth/logout`, { headers: { Authorization: `Bearer ${auth}` } });
    await editorial.dispose();
  }
});
