import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { creatorScenario } from './helpers/creator-scenario';

test.use({ trace: 'off', screenshot: 'off', video: 'off' });
const mode = process.env.E2E_CREATOR_TRANSCRIPTION_MODE || 'disabled';
test(`Creator AI transcript ${mode}: draft review, immutable publish and learner captions`, async ({ page, browser }) => {
  test.setTimeout(360_000);
  const scenario = await creatorScenario();
  const narration = readFileSync(resolve('tests/fixtures/media/http-request-narrated.txt'), 'utf8').trim();
  try {
    const course = await scenario.article('SKILL', false, ' AI transcript');
    await scenario.signIn(page, scenario.creator.email, `/creator/studio/skills/${course.id}?step=4`);
    await page.locator('input[type=file][aria-label^="Upload video cho bài học"]').setInputFiles(resolve('tests/fixtures/media/http-request-narrated.mp4'));
    const panel = page.getByRole('region', { name: 'Transcript review' });
    await expect(panel).toBeVisible({ timeout: 40_000 });
    const base = `/course/api/creator/courses/${course.id}/lessons/${course.lessonId}/transcription`;
    const expectedMode = mode === 'gemini-unqualified-test' ? 'gemini' : mode;
    await expect.poll(async () => (await scenario.ok(scenario.creator.token, `${base}/capability`)).mode).toBe(expectedMode);
    if (mode === 'gemini-unqualified-test') {
      const capability = await scenario.ok(scenario.creator.token, `${base}/capability`);
      expect(capability).toMatchObject({ enabled: true, mode: 'gemini', unqualifiedTest: true });
      await expect(panel).not.toContainText('qualification');
      await expect(panel).not.toContainText('Tôi đồng ý gửi audio');
      await expect(panel.getByRole('checkbox')).toHaveCount(0);
      await expect(panel.getByRole('button', { name: 'Tạo transcript bằng AI', exact: true })).toBeEnabled();
      expect((await scenario.ok(scenario.creator.token, `${base}/transcripts`)).job).toBeNull();
      return;
    }
    if (mode === 'disabled') {
      await expect(panel.getByRole('button', { name: 'Tạo transcript bằng AI', exact: true })).toBeDisabled();
      const input = { commandId: randomUUID(), expectedRevision: (await scenario.readCourse(course.id)).draftRevision, language: 'en', providerConsent: true };
      expect((await scenario.call(scenario.creator.token, `${base}/jobs`, 'POST', input)).response.status()).toBe(503);
      await panel.locator('summary').filter({ hasText: 'Nhập transcript thủ công' }).click();
      await panel.getByRole('textbox', { name: 'Nội dung transcript nguyên văn', exact: true }).fill(narration);
      await panel.getByRole('button', { name: 'Lưu bản manual', exact: true }).click();
      await expect(panel.getByRole('combobox', { name: 'Bản transcript', exact: true })).toContainText('PENDING');
      // Existing timed manual API stays available with STT off.
      await scenario.ok(scenario.creator.token, `/course/api/lessons/${course.lessonId}/transcript/manual`, 'POST', {
        fullText: narration, language: 'en', segments: [{ start: 0, end: 5, text: narration }],
      }, 201);
      await page.reload();
      expect((await scenario.ok(scenario.creator.token, `${base}/transcripts`)).job).toBeNull();
    } else {
      await panel.getByRole('combobox', { name: 'Ngôn ngữ audio', exact: true }).selectOption('en');
      await panel.getByRole('button', { name: 'Tạo transcript bằng AI', exact: true }).click();
      await expect(panel.getByText('Đã tạo bản nháp', { exact: true })).toBeVisible({ timeout: 120_000 });
      await panel.getByRole('combobox', { name: 'Bản transcript', exact: true }).selectOption({ index: 1 });
      if (mode === 'mock') await expect(panel).toContainText('Development mock');
    }
    await panel.getByRole('textbox', { name: 'Lời nói đoạn 1', exact: true }).fill(narration);
    await panel.getByRole('spinbutton', { name: 'Kết thúc (giây)', exact: true }).fill('4.5');
    await panel.getByRole('spinbutton', { name: 'Kết thúc (giây)', exact: true }).focus();
    await page.keyboard.press('Tab');
    await expect(panel.getByRole('textbox', { name: 'Lời nói đoạn 1', exact: true })).toBeFocused();
    // A failed save must leave both text and timestamps available for retry.
    const editorRequests = `**/creator/studio/skills/${course.id}*`;
    await page.route(editorRequests, route => route.request().method() === 'POST' ? route.abort('failed') : route.continue());
    await panel.getByRole('button', { name: 'Lưu chỉnh sửa', exact: true }).click();
    await expect(panel).toContainText('Mất kết nối. Nội dung chỉnh sửa được giữ lại');
    await expect(panel.getByRole('textbox', { name: 'Lời nói đoạn 1', exact: true })).toHaveValue(narration);
    await expect(panel.getByRole('spinbutton', { name: 'Kết thúc (giây)', exact: true })).toHaveValue('4.5');
    await page.unroute(editorRequests);
    await panel.getByRole('button', { name: 'Lưu chỉnh sửa', exact: true }).click();
    await expect(panel).toContainText('Đã lưu bản chỉnh sửa.');
    const select = panel.getByRole('button', { name: 'Chọn cho bản nháp', exact: true });
    if (mode !== 'disabled') {
      await select.click();
      await expect(panel).toContainText('Đã chọn bản dùng khi xuất bản.');
    } else await expect(select).toBeDisabled();
    await panel.getByRole('button', { name: 'Duyệt cho học viên', exact: true }).click();
    await expect(panel).toContainText('Đã duyệt. Cần xuất bản phiên bản mới');
    await page.reload();
    await expect(panel.getByRole('textbox', { name: 'Lời nói đoạn 1', exact: true })).toHaveValue(narration);
    await expect(panel.getByRole('spinbutton', { name: 'Kết thúc (giây)', exact: true })).toHaveValue('4.5');
    await panel.locator('video').evaluate((video: HTMLVideoElement) => { video.currentTime = 2; });
    await panel.getByRole('button', { name: 'Nghe 0:00', exact: true }).click();
    expect(await panel.locator('video').evaluate((video: HTMLVideoElement) => video.currentTime)).toBeLessThan(.5);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await panel.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    await page.setViewportSize({ width: 1280, height: 900 });
    const current = await scenario.readCourse(course.id);
    const input = { thumbnail: current.thumbnail, promise: current.authoringDraft.promise, completionMode: 'CONTENT_ONLY', ...current.authoringDraft.completionPolicy };
    const preflight = await scenario.ok(scenario.creator.token, `/course/api/instructor/courses/${course.id}/publish-preflight`, 'POST', input);
    expect(preflight.blockers).toEqual([]);
    const published = await scenario.ok(scenario.creator.token, `/course/api/courses/${course.id}/publish`, 'POST', { ...input, expectedSourceFingerprint: preflight.sourceFingerprint });
    const learner = await scenario.actor('LEARNER');
    await scenario.ok(learner.token, `/learning/api/courses/${course.id}/enroll`, 'POST', {}, 201);
    const learning = await scenario.ok(learner.token, `/learning/api/learn/${course.id}`);
    expect(learning.course.courseVersionId).toBe(published.activeVersionId);
    const lessonVersionId = learning.chapters[0].lessons[0].lessonVersionId;
    const transcriptPath = `/course/api/lessons/${course.lessonId}/transcript?lessonVersionId=${lessonVersionId}`;
    await expect.poll(async () => (await scenario.call(learner.token, transcriptPath)).response.status(), { timeout: 25_000 }).toBe(200);
    expect((await scenario.ok(learner.token, transcriptPath)).fullText).toBe(narration);
    const learnerContext = await browser.newContext();
    try {
      const learnerPage = await learnerContext.newPage();
      await scenario.signIn(learnerPage, learner.email, `/learn/${course.id}/lesson/${course.lessonId}`);
      await learnerPage.locator('summary').filter({ hasText: 'Transcript đã duyệt' }).click();
      await expect(learnerPage.getByRole('list', { name: 'Transcript theo thời gian' })).toContainText(narration);
    } finally { await learnerContext.close(); }
    const list = await scenario.ok(scenario.creator.token, `${base}/transcripts`);
    const selected = list.transcripts.find((row: { selected: boolean }) => row.selected);
    await scenario.ok(scenario.creator.token, `${base}/transcripts/${selected.id}/save`, 'POST', {
      commandId: randomUUID(), expectedRevision: list.revision, segments: [{ start: 0, end: 5, text: 'New pending working draft, not the published transcript.' }],
    });
    expect((await scenario.ok(learner.token, transcriptPath)).fullText).toBe(narration);
    const foreign = await scenario.actor('CREATOR');
    expect((await scenario.call(foreign.token, `${base}/transcripts`)).response.status()).toBe(404);
  } finally { await scenario.cleanup(); }
});
