import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { creatorScenario } from '../helpers/creator-scenario';
import { createOnePagePdf } from '../helpers/pdf-fixture';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('Creator uploads private video and PDF in 5-step wizard, previews video, plays transcript segment, saves and reopens draft', async ({ page, request }) => {
  test.setTimeout(240_000);
  const scenario = await creatorScenario();
  const { creator, ok } = scenario;
  const pageErrors: string[] = [];
  page.on('pageerror', (err) => pageErrors.push(err.message));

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
      title: scenario.marker,
      description: 'Test a narrated lesson, inline preview, transcript playback, and supporting PDF in a private draft.',
      price: 0,
      categoryId: categories[0].id,
      level: 'BEGINNER',
      creatorResourceKind: 'CONTENT',
      contentFormat: 'VIDEO',
      idempotencyKey: randomUUID(),
    }, 201);
    scenario.courses.push(course.id);

    const curriculum = await ok(creator.token, `/course/api/courses/${course.id}/curriculum`);
    const lessonId = curriculum.chapters[0].lessons[0].id as string;

    const path = '/creator/studio/contents/' + course.id;
    await scenario.signIn(page, creator.email, `${path}?step=2`);
    const video = readFileSync('tests/fixtures/media/http-request-narrated.mp4');
    const pdf = createOnePagePdf();

    // Scoped error inside Step 2 video area for wrong MIME/extension
    const input = page.locator('#content-upload-video');
    await input.setInputFiles({ name: 'wrong.txt', mimeType: 'text/plain', buffer: Buffer.from('invalid') });
    await expect(page.locator('#content-main [role="alert"]').filter({ hasText: /Chọn video MP4/ })).toBeVisible();

    // Upload real MP4, verify metadata + live preview before saving Content
    await input.setInputFiles({ name: 'lesson.mp4', mimeType: 'video/mp4', buffer: video });
    await expect(page.locator('#content-main').getByText('lesson.mp4', { exact: true })).toBeVisible({ timeout: 60_000 });
    await expect(page.locator('#content-main').getByText('MP4 (video/mp4)', { exact: true })).toBeVisible();
    await expect(page.locator('#content-main').getByText(/Đã tải lên|Đang xử lý phát trực tiếp|Sẵn sàng xem trước/)).toBeVisible({ timeout: 60_000 });

    const step2Player = page.locator('#content-main mux-player');
    await expect(step2Player).toBeVisible({ timeout: 60_000 });
    await step2Player.evaluate((element) => {
      const media = element as HTMLMediaElement;
      media.muted = true;
      void media.play();
    });
    await expect.poll(() => step2Player.evaluate((element) => (element as HTMLMediaElement).currentTime), { timeout: 30_000 }).toBeGreaterThan(0);

    // Step 3: PDF attachment
    await page.getByRole('button', { name: 'Tiếp theo', exact: true }).click();
    await expect(page.locator('#content-attachments')).toBeVisible();
    const attachment = page.locator('#content-upload-attachment');
    await expect(attachment).toBeEnabled({ timeout: 30_000 });
    await attachment.setInputFiles({ name: 'lesson.pdf', mimeType: 'application/pdf', buffer: pdf });
    await expect(page.getByText('lesson.pdf', { exact: true })).toBeVisible({ timeout: 60_000 });
    await expect(attachment).toBeEnabled({ timeout: 30_000 });

    // Create timestamped script for the uploaded video and verify Step 5 Nghe playback
    await ok(creator.token, `/course/api/lessons/${lessonId}/transcript/manual`, 'POST', {
      fullText: 'Intro segment. Second segment.',
      language: 'en',
      segments: [
        { start: 0, end: 1.5, text: 'Intro segment.' },
        { start: 1.8, end: 4.0, text: 'Second segment.' },
      ],
    }, 201);

    await page.getByRole('navigation', { name: 'Các bước tạo Content' }).getByRole('button', { name: /Transcript \/ Script/ }).click();
    const transcriptPanel = page.locator('#content-transcript');
    await expect(transcriptPanel).toBeVisible();
    const listenButton = transcriptPanel.getByRole('button', { name: 'Nghe 0:01', exact: true }).last();
    await expect(listenButton).toBeEnabled({ timeout: 45_000 });
    const step5Player = transcriptPanel.locator('mux-player');
    await step5Player.evaluate((element) => { (element as HTMLMediaElement).muted = true; });
    await listenButton.click();
    await expect.poll(() => step5Player.evaluate((element) => (element as HTMLMediaElement).currentTime), { timeout: 15_000 }).toBeGreaterThanOrEqual(1.8);
    await expect.poll(() => step5Player.evaluate((element) => !(element as HTMLMediaElement).paused), { timeout: 15_000 }).toBe(true);

    // Save Content and reopen draft across steps
    await page.getByRole('button', { name: 'Lưu hoàn tất', exact: true }).first().click();
    await expect(page).toHaveURL(/\/studio\/contents$/, { timeout: 30_000 });

    await page.goto(`${path}?step=2`);
    await expect(page.locator('#content-main').getByText('lesson.mp4', { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('#content-main').getByText('MP4 (video/mp4)', { exact: true })).toBeVisible();
    await expect(page.locator('#content-main mux-player')).toBeVisible({ timeout: 30_000 });

    await page.getByRole('button', { name: 'Tiếp theo', exact: true }).click();
    await expect(page.getByText('lesson.pdf', { exact: true })).toBeVisible();

    await page.getByRole('navigation', { name: 'Các bước tạo Content' }).getByRole('button', { name: /Transcript \/ Script/ }).click();
    const reopenedListen = page.locator('#content-transcript').getByRole('button', { name: 'Nghe 0:01', exact: true }).last();
    await expect(reopenedListen).toBeEnabled({ timeout: 45_000 });
    await page.locator('#content-transcript mux-player').evaluate((element) => { (element as HTMLMediaElement).muted = true; });
    await reopenedListen.click();
    await expect.poll(() => page.locator('#content-transcript mux-player').evaluate((element) => !(element as HTMLMediaElement).paused), { timeout: 15_000 }).toBe(true);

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
    expect(pageErrors).toEqual([]);
  } finally {
    await scenario.cleanup();
  }
});
