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
  const title = `NEXT Edu draft regression ${randomUUID()}`;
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
