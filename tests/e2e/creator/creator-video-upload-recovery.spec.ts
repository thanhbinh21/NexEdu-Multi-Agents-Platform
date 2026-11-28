import { expect, test, request, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

async function settleWithin<T>(work: Promise<T>, milliseconds: number, code: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      work,
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error(`${code}_TIMEOUT`)), milliseconds); }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function createOnePagePdf(): Buffer {
  const stream = 'BT /F1 18 Tf 36 72 Td (NexEdu PDF reader check) Tj ET';
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 300 144] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    `5 0 obj\n<< /Length ${Buffer.byteLength(stream, 'ascii')} >>\nstream\n${stream}\nendstream\nendobj\n`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  for (const object of objects) {
    offsets.push(Buffer.byteLength(pdf, 'ascii'));
    pdf += object;
  }
  const xrefOffset = Buffer.byteLength(pdf, 'ascii');
  pdf += `xref\n0 ${offsets.length}\n0000000000 65535 f \n`;
  for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'ascii');
}

test('Creator Content video upload, transcript review, retry and enrolled playback use real services', async ({ page, browser }) => {
  test.setTimeout(360_000);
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
  const extraContentIds: string[] = [];
  const creatorPathIds: string[] = [];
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
  page.on('request', outgoing => {
    const match = new URL(outgoing.url()).pathname.match(/^\/api\/media\/([^/]+)\/upload$/);
    if (outgoing.method() === 'PUT' && match) uploadIds.add(match[1]);
  });
  try {
    const secondaryAdmin = resolveDevelopmentIdentities().find(identity => identity.role === 'ADMIN' && identity.email !== process.env.E2E_ADMIN_EMAIL);
    if (!secondaryAdmin) throw new Error('An existing secondary Development Admin is required for this isolated test.');
    admin = (await ok(undefined, '/auth/login', 'POST', { email: secondaryAdmin.email, password: secondaryAdmin.password })).accessToken;
    sessions.push(admin!);
    const creator = await createDevelopmentSession({ accountType: 'CREATOR', email: creatorEmail, password: process.env.E2E_PASSWORD, name: 'Development Video Creator' }, gateway);
    owner = creator.accessToken; sessions.push(owner!); userIds.push(creator.user.id);
    expect(creator.user.role).toBe('CREATOR');
    const application = await ok(owner, '/auth/creator/application', 'POST', { fullName: 'Development Video Creator', phone: '0900000000', expertise: 'HTTP video lessons', experienceYears: 1, bio: 'Technical acceptance of local narrated video, captions and pinned learning; not human validation.', professionalEvidence: [{ kind: 'PROJECT', url: 'https://example.test/video-development', description: 'Task-owned development media scenario.' }] }, 201);
    await ok(admin, `/auth/admin/creator/applications/${application.request?.id || application.id}/approve`, 'PUT', {});
    const learner = await createDevelopmentSession({ accountType: 'LEARNER', email: learnerEmail, password: process.env.E2E_PASSWORD, name: 'Development Video Learner' }, gateway);
    student = learner.accessToken; sessions.push(student!); userIds.push(learner.user.id);
    const categories = await ok(owner, '/course/api/categories');
    console.log('[creator-video-e2e] stage=accounts_and_course_setup');
    await loginUi(page, creatorEmail, '/creator/studio/contents');
    await budget();
    const title = `${marker} · VIDEO Content`;
    const description = 'Development sample: five-second narrated HTTP video. Free, self-paced Content.';
    const created = await ok(owner, '/course/api/courses', 'POST', {
      title, description, price: 0, categoryId: categories[0].id, level: 'BEGINNER',
      creatorResourceKind: 'CONTENT', contentFormat: 'VIDEO', idempotencyKey: randomUUID(),
    }, 201);
    const record = { id: created.id, title, slug: created.slug, versionId: '', mediaId: '', lessonId: '', lessonVersionId: '', hasApprovedTranscript: true };
    courses.push(record);
    const initialCurriculum = await curriculum(record.id);
    const primaryLesson = initialCurriculum.chapters.flatMap((chapter: { lessons: Array<{ id: string; mediaAssetId?: string | null }> }) => chapter.lessons)[0];
    expect(primaryLesson).toBeTruthy();
    expect(primaryLesson.mediaAssetId).toBeFalsy();
    record.lessonId = primaryLesson.id;

    await page.goto(`/creator/studio/contents/${record.id}?step=2`);
    await expect(page.getByRole('button', { name: 'Chọn ảnh bìa', exact: true })).toBeEnabled({ timeout: 20_000 });
    const [coverPicker] = await Promise.all([page.waitForEvent('filechooser'), page.getByRole('button', { name: 'Chọn ảnh bìa', exact: true }).click()]);
    await coverPicker.setFiles(coverFile);
    await page.getByRole('button', { name: 'Dùng ảnh này', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    const cover = page.locator('#course-thumbnail-url');
    await expect(cover).not.toHaveValue(/nexedu-logo\.svg|^$/);
    const thumbnailUrl = await cover.inputValue();
    const coverId = decodeURIComponent(thumbnailUrl).match(/([a-f0-9-]{36})(?:\.[a-z0-9]+)?(?:\?|$)/i)?.[1];
    expect(coverId).toBeTruthy(); coverIds.add(coverId!);
    await page.getByRole('button', { name: 'Lưu chi tiết', exact: true }).click();
    await expect.poll(async () => (await read(record.id)).thumbnail).not.toMatch(/nexedu-logo\.svg|^$/);

    await page.goto(`/creator/studio/contents/${record.id}?step=4`);
    const videoInput = page.locator('input[type=file][aria-label^="Upload video cho bài học"]');
    await videoInput.setInputFiles({ name: 'unsupported.txt', mimeType: 'text/plain', buffer: Buffer.from('Not a video') });
    await expect(page.getByRole('alert').filter({ hasText: /MIME|định dạng|không.*hỗ trợ|không hợp lệ/ })).toBeVisible();
    await page.route('**/api/media/*/upload', route => route.request().method() === 'PUT' ? route.abort('failed') : route.continue());
    await videoInput.setInputFiles(videoFile);
    await expect(page.getByRole('alert').filter({ hasText: 'Upload video thất bại sau 3 lần thử. Vui lòng kiểm tra kết nối rồi thử lại.' })).toBeVisible({ timeout: 30_000 });
    expect((await curriculum(record.id)).chapters[0].lessons[0].mediaAssetId).toBeNull();
    await page.unroute('**/api/media/*/upload').catch(() => undefined);
    await videoInput.setInputFiles(videoFile);
    await expect.poll(async () => (await curriculum(record.id)).chapters[0].lessons[0].mediaAssetId, { timeout: 40_000 }).toBeTruthy();
    record.mediaId = (await curriculum(record.id)).chapters[0].lessons[0].mediaAssetId;
    console.log('[creator-video-e2e] stage=video_upload_recovered');
    await page.reload();
    const panel = page.getByRole('region', { name: 'Transcript review' });
    await expect(panel).toBeVisible();

    const promise = {
      outcomes: [], targetLearners: ['Beginning web learners'], prerequisites: [],
      workload: 'Watch the five-second development video.', guidedLearningMinutes: 1,
      optionalPracticeMinutes: 0, language: 'en', completionSummary: 'Watch the video.',
      accessibilitySummary: 'Short narrated video with reviewed English transcript.',
      supportPromise: { hasDirectSupport: false, supportTermsSummary: 'Self-paced technical development sample.' },
    };
    const current = await read(record.id);
    const document = {
      title, description, priceVnd: 0,
      lesson: {
        stableLessonKey: `lesson:${record.lessonId}`, title: 'HTTP request in five seconds', format: 'VIDEO',
        source: { kind: 'MEDIA', mediaAssetId: record.mediaId },
      },
      practice: [],
    };
    await ok(owner, `/course/api/instructor/courses/${record.id}/draft-save`, 'POST', {
      commandId: randomUUID(), expectedRevision: current.draftRevision,
      metadata: { title, description, thumbnail: thumbnailUrl, price: 0, level: 'BEGINNER', categoryId: categories[0].id },
      authoringDraft: {
        creatorContentFormat: 'VIDEO', creatorContentDocument: document, promise,
        completionPolicy: { completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: [] },
      },
    });
    await page.reload();
    await expect(panel).toBeVisible();
    await panel.locator('summary').filter({ hasText: 'Nhập transcript thủ công' }).click();
    await panel.getByRole('textbox', { name: 'Nội dung transcript nguyên văn', exact: true }).fill(transcriptText);
    await panel.getByRole('button', { name: 'Lưu bản manual', exact: true }).click();
    await expect(panel.getByRole('combobox', { name: 'Bản transcript', exact: true })).toContainText('PENDING');
    await ok(owner, `/course/api/lessons/${record.lessonId}/transcript/manual`, 'POST', {
      fullText: transcriptText, language: 'en', segments: [{ start: 0, end: 5.5, text: transcriptText }],
    }, 201);
    await page.reload();
    const transcriptPanel = page.getByRole('region', { name: 'Transcript review' });
    await expect(transcriptPanel).toBeVisible();
    await transcriptPanel.getByRole('button', { name: 'Duyệt cho học viên', exact: true }).click();
    await expect.poll(() => transcriptPanel.getByRole('status').last().textContent()).not.toBe('');
    const transcriptReviewMessage = await transcriptPanel.getByRole('status').last().textContent();
    expect(transcriptReviewMessage, `Transcript review result: ${transcriptReviewMessage}`).toContain('Đã duyệt');
    await expect(transcriptPanel.getByRole('combobox', { name: 'Bản transcript', exact: true })).toContainText('APPROVED');
    console.log('[creator-video-e2e] stage=transcript_approved');

    const publishInput = {
      completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: [],
      thumbnail: thumbnailUrl, promise,
    };
    const preflight = await ok(owner, `/course/api/instructor/courses/${record.id}/publish-preflight`, 'POST', publishInput);
    expect(preflight.ready, JSON.stringify(preflight.blockers)).toBe(true);
    expect(preflight.blockers).toEqual([]);
    await ok(owner, `/course/api/courses/${record.id}/publish`, 'POST', {
      ...publishInput, expectedSourceFingerprint: preflight.sourceFingerprint,
    });
    const published = await read(record.id); record.versionId = published.activeVersionId;
    expect(published.status).toBe('PUBLISHED'); expect(record.versionId).toBeTruthy();
    expect((await call(undefined, `/media/api/media/${record.mediaId}/content`)).status()).toBe(401);
    expect((await call(student, `/learning/api/learn/${record.id}`)).status()).toBe(403);
    await ok(student, `/learning/api/courses/${record.id}/enroll`, 'POST', {}, 201);
    const learning = await ok(student, `/learning/api/learn/${record.id}`);
    expect(learning.course.courseVersionId).toBe(record.versionId);
    const pinnedLesson = learning.chapters[0].lessons[0]; record.lessonVersionId = pinnedLesson.lessonVersionId;
    expect(pinnedLesson.mediaAssetId).toBe(record.mediaId);
    await expect.poll(async () => (await client.get(`${gateway}/media/api/media/${record.mediaId}/content`, { headers: { Authorization: `Bearer ${student}`, Range: 'bytes=0-1023' } })).status(), { timeout: 20_000, intervals: [500, 1000, 2000] }).toBe(206);
    await expect.poll(async () => (await call(student, `/course/api/lessons/${record.lessonId}/transcript?lessonVersionId=${record.lessonVersionId}`)).status(), { timeout: 20_000, intervals: [500, 1000, 2000] }).toBe(200);
    const transcript = await ok(student, `/course/api/lessons/${record.lessonId}/transcript?lessonVersionId=${record.lessonVersionId}`);
    expect(transcript.fullText).toBe(transcriptText); expect(transcript.language).toBe('en');
    const range = await client.get(`${gateway}/media/api/media/${record.mediaId}/content`, { headers: { Authorization: `Bearer ${student}`, Range: 'bytes=0-1023' } });
    expect(range.status()).toBe(206); expect(range.headers()['content-range']).toMatch(/^bytes 0-1023\//); expect((await range.body()).length).toBe(1024);
    console.log('[creator-video-e2e] stage=published_video_enrolled');

    const articleTitle = `${marker} · Path Article`;
    const articleDescription = 'A short free article used to check rapid switching inside a Creator Path.';
    const article = await ok(owner, '/course/api/courses', 'POST', {
      title: articleTitle, description: articleDescription, price: 0, categoryId: categories[0].id, level: 'BEGINNER',
      creatorResourceKind: 'CONTENT', contentFormat: 'ARTICLE', idempotencyKey: randomUUID(),
    }, 201);
    extraContentIds.push(article.id);
    const articleCurriculum = await curriculum(article.id);
    const articleLesson = articleCurriculum.chapters.flatMap((chapter: { lessons: Array<{ id: string }> }) => chapter.lessons)[0];
    expect(articleLesson).toBeTruthy();
    const articleVersionDraft = await read(article.id);
    const articlePromise = {
      outcomes: [], targetLearners: ['Beginning web learners'], prerequisites: [], workload: 'Read a short article.',
      guidedLearningMinutes: 1, optionalPracticeMinutes: 0, language: 'en', completionSummary: 'Read the article.',
      accessibilitySummary: 'Plain text article.',
      supportPromise: { hasDirectSupport: false, supportTermsSummary: 'Self-paced technical development sample.' },
    };
    await ok(owner, `/course/api/instructor/courses/${article.id}/draft-save`, 'POST', {
      commandId: randomUUID(), expectedRevision: articleVersionDraft.draftRevision,
      metadata: { title: articleTitle, description: articleDescription, thumbnail: 'http://localhost:3000/nexedu-logo.svg', price: 0, level: 'BEGINNER', categoryId: categories[0].id },
      authoringDraft: {
        creatorContentFormat: 'ARTICLE',
        creatorContentDocument: {
          title: articleTitle, description: articleDescription, priceVnd: 0,
          lesson: {
            stableLessonKey: `lesson:${articleLesson.id}`, title: 'Fast switching article', format: 'ARTICLE',
            source: { kind: 'TEXT', body: 'This short article confirms that the Content reader follows the selected Creator Path node.' },
          },
          practice: [],
        },
        promise: articlePromise,
        completionPolicy: { completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: [] },
      },
    });
    await page.goto(`/creator/studio/contents/${article.id}?step=4`);
    await page.getByLabel('Thêm PDF đính kèm cho Content', { exact: true }).setInputFiles({
      name: 'http-reference.pdf', mimeType: 'application/pdf', buffer: createOnePagePdf(),
    });
    await expect(page.getByRole('main').getByText('http-reference · http-reference.pdf', { exact: true })).toBeVisible({ timeout: 30_000 });
    await expect.poll(async () => (await read(article.id)).authoringDraft.creatorContentDocument.attachments?.[0]?.filename, { timeout: 20_000 }).toBe('http-reference.pdf');
    await page.goto(`/creator/studio/contents/${article.id}/detail`);
    const creatorPdfPreview = page.getByRole('region', { name: 'PDF: http-reference' });
    await expect(creatorPdfPreview).toBeVisible();
    await expect(creatorPdfPreview.locator('canvas')).toHaveAttribute('aria-label', /Trang 1 trên 1/, { timeout: 30_000 });
    console.log('[creator-video-e2e] stage=creator_pdf_attachment_previewed');
    const articlePublishInput = { completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: [], thumbnail: 'http://localhost:3000/nexedu-logo.svg', promise: articlePromise };
    const articlePreflight = await ok(owner, `/course/api/instructor/courses/${article.id}/publish-preflight`, 'POST', articlePublishInput);
    expect(articlePreflight.ready, JSON.stringify(articlePreflight.blockers)).toBe(true);
    expect(articlePreflight.blockers).toEqual([]);
    await ok(owner, `/course/api/courses/${article.id}/publish`, 'POST', {
      ...articlePublishInput, expectedSourceFingerprint: articlePreflight.sourceFingerprint,
    });
    const publishedArticle = await read(article.id);
    expect(publishedArticle.status).toBe('PUBLISHED');

    const pathTitle = `${marker} · Navigation Path`;
    const creatorPath = await ok(owner, '/course/api/creator/learning-paths', 'POST', {
      commandId: randomUUID(), expectedRevision: 0,
      document: {
        schemaVersion: 2, title: pathTitle, description: 'Two free Content items used to verify rapid reader switching.',
        goal: 'Open Content in order and move between completed lessons.', targetAudience: 'Development learners.',
        learningMode: 'SEQUENTIAL',
        prerequisites: [], estimatedHours: 0.1,
        stages: [{ id: randomUUID(), title: 'Video and article', entries: [
          { id: randomUUID(), kind: 'CONTENT', contentId: record.id, context: 'Short narrated video.' },
          { id: randomUUID(), kind: 'CONTENT', contentId: article.id, context: 'Short text article.' },
        ] }],
      },
    }, 201);
    creatorPathIds.push(creatorPath.id);
    const creatorPathUrl = `/course/api/creator/learning-paths/${creatorPath.id}`;
    let pathDraft = await ok(owner, creatorPathUrl);
    await ok(owner, `${creatorPathUrl}/submit`, 'POST', { commandId: randomUUID(), expectedRevision: pathDraft.draftRevision });
    pathDraft = await ok(owner, creatorPathUrl);
    const pathSubmission = pathDraft.latestSubmission;
    await ok(admin, `/course/api/admin/creator-learning-paths/${creatorPath.id}/review`, 'POST', {
      commandId: randomUUID(), submissionId: pathSubmission.id, expectedRevision: pathSubmission.revision,
      expectedFingerprint: pathSubmission.fingerprint, decision: 'APPROVE',
      reason: 'Synthetic development review: two published Content items belong to this Creator.',
    });
    pathDraft = await ok(owner, creatorPathUrl);
    await ok(owner, `${creatorPathUrl}/publish`, 'POST', {
      commandId: randomUUID(), expectedRevision: pathDraft.latestSubmission.draftRevision,
      submissionId: pathDraft.latestSubmission.id, expectedFingerprint: pathDraft.latestSubmission.fingerprint,
    });
    pathDraft = await ok(owner, creatorPathUrl);
    expect(pathDraft.status).toBe('PUBLISHED');
    await ok(student, `/learning/api/creator-paths/${creatorPath.id}/register`, 'POST', { requestKey: randomUUID() }, 201);
    const pathEnrollments = await ok(student, '/learning/api/my-enrollments');
    expect(pathEnrollments.filter((enrollment: { id: string }) => enrollment.id === record.id)).toHaveLength(1);
    expect(pathEnrollments.filter((enrollment: { id: string }) => enrollment.id === article.id)).toHaveLength(1);
    console.log('[creator-video-e2e] stage=path_published_and_registered');

    const learnerContext = await browser.newContext({ baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000' });
    try {
      const player = await learnerContext.newPage();
      player.setDefaultTimeout(25_000);
      player.on('pageerror', error => pageErrors.push(error.message));
      await loginUi(player, learnerEmail, '/dashboard');
      console.log('[creator-video-e2e] stage=learner_browser_login');
      await player.goto(`/creator-paths/${pathDraft.slug}?view=sections`);
      await expect(player.getByRole('heading', { name: pathTitle })).toBeVisible();
      await expect(player.getByText(/Lộ trình này học tuần tự/)).toBeVisible();
      await expect(player.getByText('Hoàn thành bài trước để mở', { exact: true })).toBeVisible();
      console.log('[creator-video-e2e] stage=sequential_path_locks_later_content');
      for (const [index, resource] of courses.entries()) {
        const streamUrlPattern = `**/api/media/${resource.mediaId}/content**`;
        let firstStreamFailed = false;
        if (index === 0) {
          await player.route(streamUrlPattern, async (route) => {
            if (!firstStreamFailed) {
              firstStreamFailed = true;
              await route.fulfill({ status: 503, contentType: 'text/plain', body: 'Synthetic one-time development network interruption.' });
              return;
            }
            await route.continue();
          });
        }
        await player.goto(`/learn/${resource.id}/lesson/${resource.lessonId}`);
        const video = player.locator('video'); await expect(video).toBeVisible();
        console.log('[creator-video-e2e] stage=learner_video_reader_open');
        if (index === 0) {
          await expect(player.getByRole('alert').filter({ hasText: 'Không thể phát video.' })).toBeVisible({ timeout: 20_000 });
          expect(firstStreamFailed).toBe(true);
          await expect(player.getByRole('button', { name: 'Xác nhận lại quyền và thử lại', exact: true })).toBeVisible();
          await player.unroute(streamUrlPattern);
          await player.getByRole('button', { name: 'Xác nhận lại quyền và thử lại', exact: true }).click();
        }
        await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).readyState), { timeout: 20_000 }).toBeGreaterThanOrEqual(2);
        await settleWithin(video.evaluate(async element => { const video = element as HTMLVideoElement; video.muted = true; await video.play(); }), 8_000, 'VIDEO_PLAY_START');
        await expect.poll(() => video.evaluate(element => (element as HTMLVideoElement).currentTime)).toBeGreaterThan(0);
        console.log('[creator-video-e2e] stage=learner_video_playback_started');
        if (resource.hasApprovedTranscript) {
          await player.locator('summary').filter({ hasText: 'bản chép lời đã duyệt' }).click();
          await expect(player.getByRole('list', { name: 'Transcript theo thời gian' })).toContainText(transcriptText);
        } else {
          await expect(player.getByLabel('Đang tải transcript')).toHaveCount(0);
          await expect(player.locator('summary').filter({ hasText: 'bản chép lời đã duyệt' })).toHaveCount(0);
          await expect(video.locator('track[kind=captions]')).toHaveCount(0);
        }
        await settleWithin(video.evaluate(async element => {
          const video = element as HTMLVideoElement;
          video.playbackRate = 4;
          if (video.paused) await video.play();
        }), 8_000, 'VIDEO_COMPLETION_PLAY_START');
        await expect.poll(() => video.evaluate(element => {
          const video = element as HTMLVideoElement;
          return video.duration > 0 ? video.currentTime / video.duration : 0;
        }), { timeout: 20_000 }).toBeGreaterThanOrEqual(0.8);
        const completeButton = player.getByRole('button', { name: 'Đánh dấu hoàn thành bài học', exact: true });
        await expect(completeButton).toBeEnabled({ timeout: 10_000 });
        console.log('[creator-video-e2e] stage=learner_video_ready_to_complete');
        await completeButton.click();
        try {
          await expect(player.getByText(/Bạn đã hoàn thành bài học/)).toBeVisible({ timeout: 15_000 });
        } catch (error) {
          const alertCount = await player.getByRole('alert').count();
          console.log(`[creator-video-e2e] stage=video_completion_not_confirmed alert_count=${alertCount}`);
          throw error;
        }
        console.log('[creator-video-e2e] stage=learner_video_completed');
      }

      await player.goto(`/creator-paths/${pathDraft.slug}?view=sections`);
      console.log('[creator-video-e2e] stage=public_path_open');
      await expect(player.getByRole('heading', { name: pathTitle })).toBeVisible();
      await expect(player.getByText(/Lộ trình này học tuần tự/)).toBeVisible();
      await expect(player.getByText('Hoàn thành bài trước để mở', { exact: true })).toHaveCount(0);
      const [pathReader] = await Promise.all([
        player.waitForEvent('popup'),
        player.getByRole('link', { name: 'Vào học', exact: true }).click(),
      ]);
      pathReader.setDefaultTimeout(25_000);
      console.log('[creator-video-e2e] stage=path_reader_popup_open');
      pathReader.on('pageerror', error => pageErrors.push(error.message));
      await expect(pathReader).toHaveURL(new RegExp(`/learn/${article.id}/lesson/`));
      const readerUrl = new URL(pathReader.url());
      console.log(`[creator-video-e2e] reader_route=lesson return_context=${readerUrl.searchParams.has('returnTo')} path_context=${readerUrl.searchParams.has('creatorPathId')}`);
      await expect(player).toHaveURL(new RegExp(`/creator-paths/${pathDraft.slug}`));
      await expect(pathReader.getByText('This short article confirms that the Content reader follows the selected Creator Path node.', { exact: true })).toBeVisible({ timeout: 25_000 });
      await expect(pathReader.locator('[data-nav="prev"]')).toBeVisible({ timeout: 25_000 });
      await pathReader.locator('[data-nav="prev"]').click();
      await expect(pathReader).toHaveURL(new RegExp(`/learn/${record.id}/lesson/`));
      await pathReader.locator('[data-nav="next"]').click();
      await expect(pathReader).toHaveURL(new RegExp(`/learn/${article.id}/lesson/`));
      await expect(pathReader.getByText('This short article confirms that the Content reader follows the selected Creator Path node.', { exact: true })).toBeVisible();
      const learnerPdf = pathReader.getByRole('region', { name: 'PDF: http-reference' });
      await expect(learnerPdf).toBeVisible();
      await expect(learnerPdf.locator('canvas')).toHaveAttribute('aria-label', /Trang 1 trên 1/, { timeout: 30_000 });
      console.log('[creator-video-e2e] stage=path_reader_article_navigation');
      await pathReader.close();
    } finally { await learnerContext.close(); }
    expect((await ok(owner, '/auth/creator/application/me')).eligibility).toMatchObject({ role: 'CREATOR', credentialStatus: 'ACTIVE' });
    expect(pageErrors).toEqual([]); succeeded = true;
    if (process.env.E2E_KEEP_CREATOR_DEMOS === 'true') console.log(JSON.stringify({ catalog: `/courses?q=${encodeURIComponent(marker)}`, resources: courses.map(resource => ({ title: resource.title, url: `/courses/${resource.slug}` })) }));
  } finally {
    if (!page.isClosed()) await page.unroute('**/api/media/*/upload').catch(() => undefined);
    if (!succeeded || process.env.E2E_KEEP_CREATOR_DEMOS !== 'true') {
      if (owner) for (const id of creatorPathIds) {
        const current = await call(owner, `/course/api/creator/learning-paths/${id}`);
        if (current.status() === 200) {
          const path = (await current.json()).data;
          if (path?.status !== 'ARCHIVED') expect.soft((await call(owner, `/course/api/creator/learning-paths/${id}/archive`, 'POST', { commandId: randomUUID(), expectedRevision: path.draftRevision, reason: 'Archive task-owned Creator Path navigation fixture.' })).status()).toBe(200);
        }
      }
      if (admin) for (const course of courses) expect.soft((await call(admin, `/course/api/admin/courses/${course.id}/status`, 'PATCH', { status: 'ARCHIVED', reason: 'Archive task-owned video acceptance fixture.', commandId: randomUUID() })).status()).toBe(200);
      if (admin) for (const id of extraContentIds) expect.soft((await call(admin, `/course/api/admin/courses/${id}/status`, 'PATCH', { status: 'ARCHIVED', reason: 'Archive task-owned article navigation fixture.', commandId: randomUUID() })).status()).toBe(200);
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
import { createDevelopmentSession, resolveDevelopmentIdentities } from '../../../scripts/lib/development-identities.cjs';
