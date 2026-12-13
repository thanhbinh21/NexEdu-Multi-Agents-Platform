import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { creatorScenario } from '../helpers/creator-scenario';
import { createOnePagePdf } from '../helpers/pdf-fixture';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('Creator uploads private video and PDF, saves and reopens the same draft', async ({ page, request }) => {
  test.setTimeout(240_000);
  const scenario = await creatorScenario();
  const { creator, ok } = scenario;
  // Media retains course-bound uploads even after the fixture course is archived.
  page.on('request', outgoing => {
    const match = new URL(outgoing.url()).pathname.match(/^\/api\/media\/([a-f0-9-]{36})\/upload$/i);
    if (outgoing.method() === 'PUT' && match) {
      test.info().annotations.push({ type: 'retained-course-media', description: match[1] });
    }
  });
  try {
    const categories = await ok(creator.token, '/course/api/categories');
    const course = await ok(creator.token, '/course/api/courses', 'POST', {
      title: scenario.marker, description: 'Test a narrated lesson and its supporting PDF in a private draft.',
      price: 0, categoryId: categories[0].id, level: 'BEGINNER', creatorResourceKind: 'CONTENT',
      contentFormat: 'VIDEO', idempotencyKey: randomUUID(),
    }, 201);
    scenario.courses.push(course.id);
    const path = '/creator/studio/contents/' + course.id;
    await scenario.signIn(page, creator.email, path);
    const video = readFileSync('tests/fixtures/media/http-request-narrated.mp4');
    const pdf = createOnePagePdf();
    const input = page.locator('#content-upload-video');
    await input.setInputFiles({ name: 'wrong.txt', mimeType: 'text/plain', buffer: Buffer.from('invalid') });
    await expect(page.getByText(/Chọn video MP4/)).toBeVisible();
    await input.setInputFiles({ name: 'lesson.mp4', mimeType: 'video/mp4', buffer: video });
    await expect(page.getByRole('status').filter({ hasText: /Đang tải tệp \d+%/ })).toBeVisible();
    await expect(page.getByText('Đã có video cho bài học')).toBeVisible({ timeout: 60_000 });
    const attachment = page.locator('#content-upload-attachment');
    await expect(attachment).toBeEnabled({ timeout: 30_000 });
    await attachment.setInputFiles({ name: 'lesson.pdf', mimeType: 'application/pdf', buffer: pdf });
    await expect(page.getByText('lesson.pdf', { exact: true })).toBeVisible({ timeout: 60_000 });
    await page.getByRole('button', { name: 'Lưu hoàn tất', exact: true }).first().click();
    await expect(page).toHaveURL(/\/studio\/contents$/, { timeout: 30_000 });
    await page.goto(path);
    await expect(page.getByText('Đã có video cho bài học')).toBeVisible();
    await expect(page.getByText('lesson.pdf', { exact: true })).toBeVisible();
    const draft = await scenario.readCourse(course.id);
    expect(draft.status).toBe('DRAFT');
    const doc = draft.authoringDraft.creatorContentDocument;
    const retained = test.info().annotations.filter(item => item.type === 'retained-course-media').map(item => item.description);
    expect(retained).toEqual([doc.lesson.source.mediaAssetId, doc.attachments[0].mediaAssetId]);
    const videoUrl = '/api/media/' + doc.lesson.source.mediaAssetId + '/content';
    const pdfUrl = '/api/media/' + doc.attachments[0].mediaAssetId + '/content';
    expect((await request.get(videoUrl)).status()).toBe(401);
    expect((await page.request.get(videoUrl)).status()).toBe(409);
    expect((await request.get(pdfUrl)).status()).toBe(401);
    const preview = await page.request.get(pdfUrl);
    expect(preview.status()).toBe(200);
    expect((await preview.body()).equals(pdf)).toBe(true);
    // Keep the signed URL out of failure messages, including when Mux rejects the domain.
    const playlist = page.waitForResponse(response => {
      const url = new URL(response.url());
      return url.hostname === 'stream.mux.com' && url.pathname.endsWith('.m3u8')
        && response.request().method() === 'GET';
    }, { timeout: 30_000 }).then(response => ({
      status: response.status(),
      signed: Boolean(new URL(response.url()).searchParams.get('token')),
    }));
    const [, hls] = await Promise.all([page.goto(path + '/detail'), playlist]);
    expect(hls).toEqual({ status: 200, signed: true });
    await expect(page.locator('canvas[aria-label^="Trang 1 trên 1"]')).toBeVisible({ timeout: 30_000 });
    const player = page.locator('mux-player');
    await expect(player).toBeVisible({ timeout: 30_000 });
    await player.evaluate(element => {
      const media = element as HTMLMediaElement;
      media.muted = true;
      void media.play();
    });
    await expect.poll(() => player.evaluate(element => (element as HTMLMediaElement).currentTime), { timeout: 30_000 }).toBeGreaterThan(0);
    await expect.poll(() => player.evaluate(element => (element as HTMLMediaElement).ended), { timeout: 30_000 }).toBe(true);
  } finally {
    await scenario.cleanup();
  }
});
