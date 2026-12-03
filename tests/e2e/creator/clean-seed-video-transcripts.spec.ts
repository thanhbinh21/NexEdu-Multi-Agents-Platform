import { expect, test } from '@playwright/test';
import data from '../../../data/creator-paths/seed.json';
import { contentId, creatorId, seedUuid } from '../../../scripts/seed/clean-creator-path-data.mjs';


test.use({ trace: 'off', video: 'off', screenshot: 'off', channel: 'chrome' });

test('seed Video Path registers without Payment and delivers native approved transcript', async ({ page }) => {
  test.setTimeout(120_000);
  const password = process.env.NEXEDU_DEMO_PASSWORD || process.env.E2E_PASSWORD!;
  async function api(token: string | undefined, endpoint: string, method = 'GET', payload?: unknown) {
    const response = await page.request.fetch(`${process.env.GATEWAY_URL || 'http://localhost:8000'}${endpoint}`, { method, headers: token ? { authorization: `Bearer ${token}` } : {}, ...(payload ? { data: payload } : {}) });
    expect(response.ok()).toBe(true);
    const body = await response.json(); expect(body.success).toBe(true); return body.data;
  }
  const item = data.creatorPaths.find(item => item.key === 'path-python-foundations-video')!;
  const owner = data.creators.find(owner => owner.key === item.creatorKey)!;
  const session = await api(undefined, '/auth/login', 'POST', { email: owner.email, password });
  expect(session.user.id).toBe(creatorId(owner.key));
  const token = session.accessToken;
  const paths = await api(token, '/course/api/creator/learning-paths');
  const path = paths.find((row: { document: { title: string } }) => row.document.title === item.title);
  expect(path?.status).toBe('PUBLISHED');
  const publicPath = await api(undefined, `/course/api/creator-learning-paths/${path.slug}`);
  const entry = publicPath.stages[0].entries[0];
  const source = data.contents.find(content => content.key === item.stages[0].entries[0].contentKey)!;
  expect(entry.contentId).toBe(contentId(data, source.key));
  let paymentRequests = 0;
  page.on('request', request => { if (/payment.*quote/i.test(request.url())) paymentRequests++; });
  await page.goto(`/login?returnTo=${encodeURIComponent(`/creator-paths/${path.slug}`)}`);
  await page.getByLabel('Email', { exact: true }).fill('clean-thaovy@nexedu.test');
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 30000 });
  await page.goto(`/creator-paths/${path.slug}`);
  const register = page.getByRole('button', { name: 'Ghi danh miễn phí', exact: true });
  if (await register.count()) {
    await register.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Ghi danh miễn phí', exact: true }).click();
    await expect(page.getByText('Dịch vụ tạm thời chưa xử lý được yêu cầu. Hãy thử lại sau.', { exact: true })).toHaveCount(0);
    await expect(page.getByRole('link', { name: 'Vào học', exact: true }).first()).toBeVisible({ timeout: 30000 });
  }
  expect(paymentRequests).toBe(0);
  const lessonId = seedUuid(`${data.datasetId}:lesson:${source.key}`);
  await page.goto(`/learn/${entry.contentId}/lesson/${lessonId}?creatorPathId=${path.id}&creatorPathRevision=${path.publicRevision}`);
  await expect(page.getByRole('heading', { name: source.title, exact: true }).first()).toBeVisible({ timeout: 30000 });
  await page.getByText('Phụ đề và bản chép lời đã duyệt', { exact: false }).click();
  const cues = page.getByRole('list', { name: 'Transcript theo thời gian' }).locator('li');
  await expect(cues).toHaveCount(887, { timeout: 30000 });
  await expect(page.locator('iframe[src*="youtube-nocookie.com/embed/nykOeWgQcHM"]')).toBeVisible();
  const seek = page.getByRole('button', { name: 'Phát từ 0:11', exact: true }).first();
  await expect(seek).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tắt phụ đề', exact: true })).toBeVisible({ timeout: 30000 });
  const videoFrame = page.frameLocator('iframe[src*="youtube-nocookie.com/embed/nykOeWgQcHM"]');
  const play = videoFrame.locator('button.ytp-large-play-button');
  await play.click({ timeout: 30000 });
  await seek.click();
  await expect.poll(() => page.evaluate(() => {
    const frame = document.querySelector<HTMLIFrameElement>('iframe[src*="youtube"]');
    const api = (window as unknown as { YT?: { get(id: string): { getCurrentTime?(): number } } }).YT;
    return frame?.id && api ? api.get(frame.id)?.getCurrentTime?.() ?? 0 : 0;
  }), { timeout: 30000 }).toBeGreaterThanOrEqual(11);
});
