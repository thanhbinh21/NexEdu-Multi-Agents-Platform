import { expect, test, request, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('Creator video upload, transcript gates, Skill composition and enrolled playback use real services', async ({ page, browser }) => {
  test.setTimeout(480_000);
  page.setDefaultTimeout(25_000);
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  const client = await request.newContext({ timeout: 25_000 });
  const marker = `Demo Video ${randomUUID().slice(0, 8)}`;
  const creatorEmail = `video-creator-${randomUUID()}@nexedu.test`;
  const learnerEmail = `video-learner-${randomUUID()}@nexedu.test`;
  const videoFile = resolve('tests/fixtures/media/http-request-narrated.mp4');
  const coverFile = resolve('tests/fixtures/media/http-request-cover.png');
  const transcriptText = readFileSync(resolve('tests/fixtures/media/http-request-narrated.txt'), 'utf8').trim();
  const courses: Array<{ id: string; title: string; slug: string; versionId: string; mediaId: string; lessonId: string; lessonVersionId: string; hasApprovedTranscript: boolean }> = [];
  const userIds: string[] = [], sessions: string[] = [], pageErrors: string[] = [];
  const uploadIds = new Set<string>();
  const coverIds = new Set<string>();
  page.on('pageerror', error => pageErrors.push(error.message));
  let admin: string | undefined, owner: string | undefined, student: string | undefined;
  let succeeded = false;
  async function call(auth: string | undefined, path: string, method = 'GET', data?: unknown) {
    for (let attempt = 0; ; attempt++) {
      const response = await client.fetch(`${gateway}${path}`, { method, headers: auth ? { Authorization: `Bearer ${auth}` } : {}, ...(data === undefined ? {} : { data }) });
      if (response.status() !== 429 || attempt >= 2) return response;
      const seconds = Number(response.headers()['retry-after'] || response.headers()['ratelimit-reset'] || 60);
      await page.waitForTimeout((Math.min(60, Math.max(1, seconds)) + 1) * 1000);
    }
  }
  async function ok(auth: string | undefined, path: string, method = 'GET', data?: unknown, status = 200) {
    const response = await call(auth, path, method, data); const body = await response.json();
    expect(response.status(), `${path}: ${body.message}`).toBe(status);
    expect(body.success).toBe(true); return body.data;
  }
  async function cleanupUpload(id: string) {
    const response = await call(owner, `/media/api/media/${id}`, 'DELETE');
    if (response.status() === 409) {
      // Media deliberately retains even interrupted Course-bound uploads.
      // Preserve the owner policy rather than bypassing immutable references.
      expect.soft((await response.json()).message).toBe('Course content media is retained to protect published course versions');
    } else expect.soft([200, 204]).toContain(response.status());
  }
  const read = (id: string) => ok(owner, `/course/api/instructor/courses/${id}`);
  const curriculum = (id: string) => ok(owner, `/course/api/courses/${id}/curriculum`);
  async function budget() {
    const response = await call(owner, '/course/api/categories');
    const remaining = Number(response.headers()['x-ratelimit-remaining-minute'] || response.headers()['ratelimit-remaining'] || 0);
    if (remaining < 40) await page.waitForTimeout((Math.min(60, Math.max(1, Number(response.headers()['ratelimit-reset'] || 60))) + 1) * 1000);
  }
  async function loginUi(target: Page, email: string, returnTo: string) {
    await target.goto(`/login?returnTo=${encodeURIComponent(returnTo)}`);
    await target.getByLabel('Email', { exact: true }).fill(email);
    await target.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await target.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await target.waitForURL(url => url.pathname !== '/login');
    if (new URL(target.url()).pathname === '/creator/apply') {
      await target.getByRole('button', { name: 'Vào Creator Studio', exact: true }).click();
      await target.waitForURL(url => url.pathname.startsWith('/creator/studio'));
    }
    const token = (await target.context().cookies()).find(cookie => cookie.name === 'accessToken')?.value;
    if (token && !sessions.includes(token)) sessions.push(token);
  }
  function inputFor(course: { thumbnail: string; authoringDraft: { promise: unknown; completionPolicy: { outcomeMappings: unknown[] } } }) {
    return { thumbnail: course.thumbnail, promise: course.authoringDraft.promise, completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: course.authoringDraft.completionPolicy.outcomeMappings };
  }
  page.on('request', outgoing => {
    const match = new URL(outgoing.url()).pathname.match(/^\/api\/media\/([^/]+)\/upload$/);
    if (outgoing.method() === 'PUT' && match) uploadIds.add(match[1]);
  });
  try {
    admin = (await ok(undefined, '/auth/login', 'POST', { email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_PASSWORD })).accessToken;
    sessions.push(admin!);
    const creator = await createDevelopmentSession({ accountType: 'CREATOR', email: creatorEmail, password: process.env.E2E_PASSWORD, name: 'Development Video Creator' }, gateway);
    owner = creator.accessToken; sessions.push(owner!); userIds.push(creator.user.id);
    expect(creator.user.role).toBe('CREATOR');
    const application = await ok(owner, '/auth/creator/application', 'POST', { fullName: 'Development Video Creator', phone: '0900000000', expertise: 'HTTP video lessons', experienceYears: 1, bio: 'Technical acceptance of local narrated video, captions and pinned learning; not human validation.', professionalEvidence: [{ kind: 'PROJECT', url: 'https://example.test/video-development', description: 'Task-owned development media scenario.' }] }, 201);
    await ok(admin, `/auth/admin/creator/applications/${application.request?.id || application.id}/approve`, 'PUT', {});
    const learner = await createDevelopmentSession({ accountType: 'LEARNER', email: learnerEmail, password: process.env.E2E_PASSWORD, name: 'Development Video Learner' }, gateway);
    student = learner.accessToken; sessions.push(student!); userIds.push(learner.user.id);
    const categories = await ok(owner, '/course/api/categories');
    await loginUi(page, creatorEmail, '/creator/studio/courses');
    for (const kind of ['SINGLE_VIDEO', 'SKILL', 'COURSE', 'COMPOSED_COURSE'] as const) {
      await test.step(`Video ${kind}`, async () => {
        await budget();
        const single = kind === 'SINGLE_VIDEO', title = `${marker} · ${kind}`;
        const created = await ok(owner, '/course/api/courses', 'POST', { title, description: 'Development sample: five-second narrated HTTP video with matching transcript. Free, self-paced.', price: 0, categoryId: categories[0].id, level: 'BEGINNER', creatorResourceKind: kind === 'SKILL' ? 'SKILL' : 'COURSE', ...(single ? { format: 'SINGLE_VIDEO' } : {}), ...(single || kind === 'SKILL' ? { idempotencyKey: randomUUID() } : {}) }, 201);
        const record = { id: created.id, title, slug: created.slug, versionId: '', mediaId: '', lessonId: '', lessonVersionId: '', hasApprovedTranscript: kind === 'SKILL' || kind === 'COMPOSED_COURSE' };
        courses.push(record);
        let content = await curriculum(record.id);
        if (kind === 'COMPOSED_COURSE') {
          const source = courses[1];
          await ok(owner, `/course/api/courses/${record.id}`, 'PUT', { thumbnail: 'http://localhost:3000/nexedu-logo.svg', expectedRevision: (await read(record.id)).draftRevision });
          await page.goto(`/creator/studio/courses/${record.id}?step=3`);
          await page.getByRole('combobox', { name: 'Chọn Skill để ghép vào Course' }).selectOption(source.id);
          await page.getByRole('button', { name: 'Thêm snapshot', exact: true }).click();
          await expect(page.getByRole('list', { name: 'Skill đã ghép trong Course' })).toContainText(source.title);
          content = await curriculum(record.id);
          record.lessonId = content.chapters[0].lessons[0].id; record.mediaId = content.chapters[0].lessons[0].mediaAssetId;
          expect(record.mediaId).toBe(source.mediaId);
          expect((await ok(owner, `/course/api/lessons/${record.lessonId}/transcript`)).fullText).toBe(transcriptText);
        } else if (!single) {
          const chapter = await ok(owner, `/course/api/courses/${record.id}/chapters`, 'POST', { title: 'Short video chapter', expectedRevision: (await read(record.id)).draftRevision }, 201);
          const lesson = await ok(owner, `/course/api/courses/${record.id}/chapters/${chapter.id}/lessons`, 'POST', { title: 'HTTP request in five seconds', isFree: true, sourceType: 'UPLOAD', expectedRevision: (await read(record.id)).draftRevision }, 201);
          record.lessonId = lesson.id;
        } else record.lessonId = content.chapters[0].lessons[0].id;
        const draft = await read(record.id), outcome = 'Describe the browser request and server response.';
        await ok(owner, `/course/api/courses/${record.id}`, 'PUT', { expectedRevision: draft.draftRevision, authoringDraft: {
          ...(single ? { creatorContent: draft.authoringDraft.creatorContent } : {}),
          promise: { outcomes: single ? [] : [outcome], targetLearners: ['Beginning web learners'], prerequisites: [], workload: 'Watch the five-second development video.', guidedLearningMinutes: 1, optionalPracticeMinutes: 0, language: 'en', completionSummary: 'Watch the video. Technical sample, not an assessment.', accessibilitySummary: 'Matching English narration and reviewed transcript.', supportPromise: { hasDirectSupport: false, supportTermsSummary: 'Self-paced development demonstration.' } },
          completionPolicy: { requiredAssessmentKeys: [], outcomeMappings: single ? [] : [{ outcome, lessonKeys: [`lesson:${record.lessonId}`], assessmentVersionIds: [], assessmentEvidence: [] }] },
        } });
        const base = kind === 'SKILL' ? '/creator/studio/skills' : '/creator/studio/courses';
        await page.goto(single ? `${base}/${record.id}/single-video` : `${base}/${record.id}?step=2`);
        await expect(page.getByRole('button', { name: 'Chọn ảnh bìa', exact: true })).toBeEnabled({ timeout: 20_000 });
        const [coverPicker] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Chọn ảnh bìa', exact: true }).click()]);
        await coverPicker.setFiles(coverFile);
        await page.getByRole('button', { name: 'Dùng ảnh này', exact: true }).click();
        await expect(page.getByRole('dialog')).toBeHidden();
        const cover = page.locator(single ? '#single-video-thumbnail' : '#course-thumbnail-url');
        await expect(cover).not.toHaveValue(/nexedu-logo\.svg|^$/);
        const coverId = decodeURIComponent(await cover.inputValue()).match(/([a-f0-9-]{36})(?:\.[a-z0-9]+)?(?:\?|$)/i)?.[1];
        expect(coverId).toBeTruthy(); coverIds.add(coverId!);
        await page.getByRole('button', { name: single ? 'Lưu bản nháp' : 'Lưu chi tiết', exact: true }).click();
        await expect.poll(async () => (await read(record.id)).thumbnail).not.toMatch(/nexedu-logo\.svg|^$/);
        if (kind !== 'COMPOSED_COURSE') {
          if (!single) await page.goto(`${base}/${record.id}?step=4`);
          const input = page.locator(single ? 'input[type=file][accept="video/*"]' : 'input[type=file][aria-label^="Upload video cho bài học"]');
          const [picker] = await Promise.all([page.waitForEvent('filechooser'), page.getByText(single ? 'Chọn video chính để tải lên' : 'Upload video', { exact: true }).click()]);
          await picker.setFiles([]);
          if (single) {
            await input.setInputFiles({ name: 'unsupported.txt', mimeType: 'text/plain', buffer: Buffer.from('Not a video') });
            await expect(page.getByRole('alert').filter({ hasText: /MIME|định dạng|không.*hỗ trợ|không hợp lệ/ })).toBeVisible();
            await page.route('**/api/media/*/upload', route => route.request().method() === 'PUT' ? route.abort('failed') : route.continue());
            await input.setInputFiles(videoFile);
            await expect(page.getByRole('alert').filter({ hasText: 'Tải video thất bại. Bạn có thể thử lại cùng bản nháp này.' })).toBeVisible({ timeout: 30_000 });
            expect((await curriculum(record.id)).chapters[0].lessons[0].mediaAssetId).toBeNull();
            await page.unroute('**/api/media/*/upload');
          }
          await input.setInputFiles(videoFile);
          await expect.poll(async () => (await curriculum(record.id)).chapters[0].lessons[0].mediaAssetId, { timeout: 40_000 }).toBeTruthy();
          record.mediaId = (await curriculum(record.id)).chapters[0].lessons[0].mediaAssetId;
          await page.reload();
          const panel = page.getByRole('region', { name: 'Transcript review' });
          await expect(panel).toBeVisible();
          const missing = await ok(owner, `/course/api/instructor/courses/${record.id}/publish-preflight`, 'POST', inputFor(await read(record.id)));
          expect(missing.ready, `a transcript is optional for video publication: ${JSON.stringify(missing.blockers)}`).toBe(true);
          expect(missing.blockers).toEqual([]);
          if (!single) {
            await panel.locator('summary').filter({ hasText: 'Nhập transcript thủ công' }).click();
            await panel.getByRole('textbox', { name: 'Nội dung transcript nguyên văn', exact: true }).fill(transcriptText);
            await panel.getByRole('button', { name: 'Lưu bản manual', exact: true }).click();
            await expect(panel.getByRole('combobox', { name: 'Bản transcript', exact: true })).toContainText('PENDING');
            // The compact UI defaults to vi. Pin this real fixture's English language/timing via its owner API.
            await ok(owner, `/course/api/lessons/${record.lessonId}/transcript/manual`, 'POST', { fullText: transcriptText, language: 'en', segments: [{ start: 0, end: 5.5, text: transcriptText }] }, 201);
            expect((await ok(owner, `/course/api/instructor/courses/${record.id}/publish-preflight`, 'POST', inputFor(await read(record.id)))).ready).toBe(true);
            if (record.hasApprovedTranscript) {
              await page.reload();
              await panel.getByRole('button', { name: 'Duyệt cho học viên', exact: true }).click();
              await expect(panel.getByRole('combobox', { name: 'Bản transcript', exact: true })).toContainText('APPROVED');
            }
          }
        }
        await budget();
        await page.goto(single ? `${base}/${record.id}/single-video` : `${base}/${record.id}?step=5`);
        if (single) await page.getByRole('button', { name: 'Kiểm tra và xuất bản', exact: true }).click();
        await page.getByRole('button', { name: single ? 'Kiểm tra readiness' : 'Kiểm tra readiness theo Publisher', exact: true }).click();
        const publish = page.getByRole('button', { name: kind === 'SKILL' ? 'Xuất bản Skill' : 'Xuất bản khóa học', exact: true });
        await expect(publish).toBeEnabled({ timeout: 15_000 }); await publish.click();
        await page.getByRole('button', { name: 'Xuất bản ngay', exact: true }).click();
        // Current Creator publish returns to the public resource page.
        await page.waitForURL(url => url.pathname === `/courses/${record.slug}`, { timeout: 20_000 });
        const published = await read(record.id); record.versionId = published.activeVersionId;
        expect(published.status).toBe('PUBLISHED'); expect(record.versionId).toBeTruthy();
        expect((await call(undefined, `/media/api/media/${record.mediaId}/content`)).status()).toBe(401);
        expect((await call(student, `/learning/api/learn/${record.id}`)).status()).toBe(403);
        await ok(student, `/learning/api/courses/${record.id}/enroll`, 'POST', {}, 201);
        const learning = await ok(student, `/learning/api/learn/${record.id}`);
        expect(learning.course.courseVersionId).toBe(record.versionId);
        const pinnedLesson = learning.chapters[0].lessons[0]; record.lessonVersionId = pinnedLesson.lessonVersionId;
        expect(pinnedLesson.mediaAssetId).toBe(record.mediaId);
        // Course receives the enrollment signal from Learning's existing 5s
        // outbox worker. Wait for that real projection, never seed entitlement.
        await expect.poll(async () => (await client.get(`${gateway}/media/api/media/${record.mediaId}/content`, { headers: { Authorization: `Bearer ${student}`, Range: 'bytes=0-1023' } })).status(), { timeout: 20_000, intervals: [500, 1000, 2000] }).toBe(206);
        await expect.poll(async () => (await call(student, `/course/api/lessons/${record.lessonId}/transcript?lessonVersionId=${record.lessonVersionId}`)).status(), { timeout: 20_000, intervals: [500, 1000, 2000] }).toBe(record.hasApprovedTranscript ? 200 : 404);
        if (record.hasApprovedTranscript) {
          const transcript = await ok(student, `/course/api/lessons/${record.lessonId}/transcript?lessonVersionId=${record.lessonVersionId}`);
          expect(transcript.fullText).toBe(transcriptText); expect(transcript.language).toBe('en');
        } else {
          expect((await call(student, `/course/api/lessons/${record.lessonId}/transcript?lessonVersionId=${record.lessonVersionId}`)).status()).toBe(404);
        }
        const range = await client.get(`${gateway}/media/api/media/${record.mediaId}/content`, { headers: { Authorization: `Bearer ${student}`, Range: 'bytes=0-1023' } });
        expect(range.status()).toBe(206); expect(range.headers()['content-range']).toMatch(/^bytes 0-1023\//); expect((await range.body()).length).toBe(1024);
        console.log(`Published and enrolled video: ${kind}`);
      });
    }
    const learnerContext = await browser.newContext({ baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000' });
    try {
      const player = await learnerContext.newPage(); player.on('pageerror', error => pageErrors.push(error.message));
      await loginUi(player, learnerEmail, '/dashboard');
      for (const resource of courses) {
        await player.goto(`/learn/${resource.id}/lesson/${resource.lessonId}`);
        const video = player.locator('video'); await expect(video).toBeVisible();
        await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).readyState), { timeout: 20_000 }).toBeGreaterThanOrEqual(2);
        await video.evaluate(async element => { const video = element as HTMLVideoElement; video.muted = true; await video.play(); });
        await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).currentTime)).toBeGreaterThan(0);
        await video.evaluate(element => { const video = element as HTMLVideoElement; video.pause(); video.currentTime = video.duration / 2; });
        await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).seeking)).toBe(false);
        if (resource.hasApprovedTranscript) {
          await player.locator('summary').filter({ hasText: 'Transcript đã duyệt' }).click();
          await expect(player.getByRole('list', { name: 'Transcript theo thời gian' })).toContainText(transcriptText);
        } else {
          await expect(player.getByLabel('Đang tải transcript')).toHaveCount(0);
          await expect(player.locator('summary').filter({ hasText: 'Transcript đã duyệt' })).toHaveCount(0);
          await expect(video.locator('track[kind=captions]')).toHaveCount(0);
        }
        await video.evaluate(async element => {
          const video = element as HTMLVideoElement;
          video.currentTime = 0;
          video.playbackRate = 4;
          await video.play();
        });
        const completeButton = player.getByRole('button', { name: 'Đánh dấu hoàn thành bài học', exact: true });
        await expect(completeButton).toBeEnabled({ timeout: 10_000 });
        await completeButton.click();
        await expect(player.getByText(/Bạn đã hoàn thành bài học/)).toBeVisible({ timeout: 10_000 });
      }
    } finally { await learnerContext.close(); }
    const guestContext = await browser.newContext({ baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000' });
    try {
      const guest = await guestContext.newPage(); await guest.goto(`/courses?q=${encodeURIComponent(marker)}`);
      for (const resource of courses) await expect(guest.locator(`a[href^="/courses/${resource.slug}"]`).first()).toBeVisible();
      const skill = courses[1];
      await guest.goto(`/courses/${skill.slug}/resources/${skill.versionId}?lessonId=${skill.lessonVersionId}`);
      const video = guest.locator('video'); await expect(video).toBeVisible();
      await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).readyState), { timeout: 20_000 }).toBeGreaterThanOrEqual(2);
      const caption = video.locator('track[kind=captions]'); await expect(caption).toHaveCount(1);
      const captions = await client.get(new URL((await caption.getAttribute('src'))!, guest.url()).href);
      expect(captions.status()).toBe(200); expect(await captions.text()).toContain('WEBVTT'); expect(await captions.text()).toContain(transcriptText);
    } finally { await guestContext.close(); }
    expect((await ok(owner, '/auth/creator/application/me')).eligibility).toMatchObject({ role: 'CREATOR', credentialStatus: 'ACTIVE' });
    expect(pageErrors).toEqual([]); succeeded = true;
    if (process.env.E2E_KEEP_CREATOR_DEMOS === 'true') console.log(JSON.stringify({ catalog: `/courses?q=${encodeURIComponent(marker)}`, resources: courses.map(resource => ({ title: resource.title, url: `/courses/${resource.slug}` })) }));
  } finally {
    await page.unroute('**/api/media/*/upload');
    if (!succeeded || process.env.E2E_KEEP_CREATOR_DEMOS !== 'true') {
      if (admin) for (const course of courses) expect.soft((await call(admin, `/course/api/admin/courses/${course.id}/status`, 'PATCH', { status: 'ARCHIVED', reason: 'Archive task-owned video acceptance fixture.', commandId: randomUUID() })).status()).toBe(200);
      if (owner) for (const id of uploadIds) await cleanupUpload(id);
      if (admin) for (const id of userIds) expect.soft((await call(admin, `/auth/admin/users/${id}/status`, 'PATCH', { status: 'BANNED', reason: 'Disable task-owned video acceptance account.', commandId: randomUUID(), idempotencyKey: randomUUID() })).status()).toBe(200);
    } else if (owner) {
      const retained = new Set([...coverIds, ...courses.map(course => course.mediaId)]);
      for (const id of uploadIds) if (!retained.has(id)) await cleanupUpload(id);
    }
    for (const token of sessions) await call(token, '/auth/logout', 'POST');
    await client.dispose();
  }
});
import { createDevelopmentSession } from '../../../scripts/lib/development-identities.cjs';
