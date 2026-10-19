import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('eligible Creator validates a Free single-video draft and cannot submit it without a video', async ({ page }) => {
  test.setTimeout(150_000);
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  const title = `UAT-AC single-video ${randomUUID()}`;
  const description = 'Development validation scenario for a single video. No publication or payment operation.';
  let courseId: string | undefined;
  let headers: Record<string, string> | undefined;
  let adminToken: string | undefined;
  try {
    await page.goto('/login?returnTo=%2Finstructor%2Fcourses');
    await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_INSTRUCTOR_EMAIL!);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/instructor/courses');
    const token = (await page.context().cookies()).find(cookie => cookie.name === 'accessToken')!.value;
    headers = { Authorization: `Bearer ${token}` };
    await page.goto('/instructor/courses/create');
    await page.getByRole('radio', { name: 'Một video chính', exact: true }).check();
    await page.getByLabel('Chủ đề', { exact: false }).fill('x');
    await page.getByLabel('Tóm tắt nội dung', { exact: false }).fill(description);
    await page.getByRole('button', { name: 'Tiếp tục thêm video', exact: true }).click();
    await expect(page.locator('main').getByRole('alert')).toContainText('Chủ đề cần từ 3 đến 120 ký tự.');
    await page.getByLabel('Chủ đề', { exact: false }).fill(title);
    await page.getByLabel('Tóm tắt nội dung', { exact: false }).fill('short');
    await page.getByRole('button', { name: 'Tiếp tục thêm video', exact: true }).click();
    await expect(page.locator('main').getByRole('alert')).toContainText('Tóm tắt cần ít nhất 10 ký tự.');
    await page.getByLabel('Tóm tắt nội dung', { exact: false }).fill(description);
    await page.getByRole('button', { name: 'Tiếp tục thêm video', exact: true }).click();
    await page.waitForURL(url => /\/instructor\/courses\/[^/]+\/single-video$/.test(url.pathname));
    courseId = new URL(page.url()).pathname.split('/')[3];
    await expect(page.getByRole('heading', { name: 'Studio nội dung video', exact: true })).toBeVisible();
    const save = page.getByRole('button', { name: 'Lưu bản nháp', exact: true });
    await page.getByLabel('Chủ đề', { exact: false }).fill('');
    await save.click();
    await expect(page.locator('main').getByRole('alert')).toContainText('Chủ đề cần ít nhất 3 ký tự.');
    await page.getByLabel('Chủ đề', { exact: false }).fill(title);
    await page.getByLabel('URL ảnh bìa', { exact: false }).fill('not-a-url');
    await page.getByLabel('Người xem phù hợp', { exact: false }).fill('Development testers checking safe draft recovery.');
    await page.getByLabel('Thời lượng hoặc cách sử dụng', { exact: false }).fill('A short development video will be attached later.');
    await page.getByLabel('Mẹo và kinh nghiệm', { exact: true }).fill('Preserve the draft when validation fails.');
    await save.click();
    await expect(page.getByRole('alert').filter({ hasText: /URL|url|ảnh bìa|Invalid/ })).toBeVisible();
    const invalidRead = await page.request.get(`${gateway}/course/api/instructor/courses/${courseId}`, { headers });
    expect(invalidRead.status()).toBe(200);
    expect((await invalidRead.json()).data.thumbnail).not.toBe('not-a-url');
    await expect(page.getByLabel('Mẹo và kinh nghiệm', { exact: true })).toHaveValue('Preserve the draft when validation fails.');
    await page.getByLabel('URL ảnh bìa', { exact: false }).fill('http://localhost:3000/nexedu-logo.svg');
    await page.getByLabel('Quyền truy cập', { exact: true }).selectOption('FREE');
    await save.click();
    await expect.poll(async () => {
      const read = await page.request.get(`${gateway}/course/api/instructor/courses/${courseId}`, { headers });
      return (await read.json()).data.authoringDraft?.creatorContent?.tips;
    }).toEqual(['Preserve the draft when validation fails.']);
    await page.reload();
    await expect(page.getByLabel('Chủ đề', { exact: false })).toHaveValue(title);
    await expect(page.getByLabel('Quyền truy cập', { exact: true })).toHaveValue('FREE');
    await expect(page.getByLabel('Mẹo và kinh nghiệm', { exact: true })).toHaveValue('Preserve the draft when validation fails.');
    await page.getByRole('button', { name: 'Kiểm tra và gửi duyệt', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: /video chính/ })).toBeVisible();
    const read = await page.request.get(`${gateway}/course/api/instructor/courses/${courseId}`, { headers });
    expect(read.status()).toBe(200);
    const draft = (await read.json()).data;
    expect(draft.status).toBe('DRAFT');
    expect(draft.activeVersionId).toBeNull();
    expect(draft.authoringDraft.creatorContent.format).toBe('SINGLE_VIDEO');
    expect((await page.request.get(`${gateway}/course/api/courses/${encodeURIComponent(draft.slug)}`)).status()).toBe(404);
    const adminLogin = await page.request.post(`${gateway}/auth/login`, {
      data: { email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_PASSWORD },
    });
    expect(adminLogin.status()).toBe(200);
    adminToken = (await adminLogin.json()).data.accessToken;
    const publish = await page.request.post(`${gateway}/course/api/courses/${courseId}/publish`, {
      headers: { Authorization: `Bearer ${adminToken}` },
      data: { commandId: randomUUID(), expectedRevision: draft.draftRevision },
    });
    expect(publish.status()).toBe(403);
    expect((await publish.json()).message).toContain('approved submission');
    expect((await page.request.get(`${gateway}/course/api/courses/${encodeURIComponent(draft.slug)}`)).status()).toBe(404);
  } finally {
    if (headers) {
      if (!courseId) {
        const list = await page.request.get(`${gateway}/course/api/instructor/courses`, { headers });
        if (list.ok()) courseId = (await list.json()).data.find((row: { title: string }) => row.title === title)?.id;
      }
      if (courseId) {
        const read = await page.request.get(`${gateway}/course/api/instructor/courses/${courseId}`, { headers });
        expect(read.status()).toBe(200);
        const draft = (await read.json()).data;
        if (draft.status !== 'ARCHIVED') {
          const archive = await page.request.post(`${gateway}/course/api/instructor/courses/${courseId}/draft-archive`, {
            headers,
            data: { commandId: randomUUID(), expectedRevision: draft.draftRevision, reason: 'Archive task-owned single-video validation fixture after technical regression.' },
          });
          expect(archive.status()).toBe(200);
        }
      }
      await page.request.post(`${gateway}/auth/logout`, { headers });
    }
    if (adminToken) {
      await page.request.post(`${gateway}/auth/logout`, { headers: { Authorization: `Bearer ${adminToken}` } });
    }
  }
});
