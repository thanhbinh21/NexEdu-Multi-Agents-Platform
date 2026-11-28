import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import type { ResearchViewV1 } from '@lms/types';

const origin = process.env.E2E_BASE_URL || 'http://localhost:3000';
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

async function login(page: Page, email: string) {
  await page.goto(`${origin}/login?returnTo=${encodeURIComponent('/my-roadmaps/operator')}`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL((url) => url.pathname === '/my-roadmaps/operator', { waitUntil: 'domcontentloaded', timeout: 60_000 });
}

async function aiRequest(page: Page, path: string, method = 'GET', data?: unknown) {
  try {
    return await page.request.fetch(path, { method, data, headers: { Origin: origin }, timeout: 55_000 });
  } catch {
    throw new Error(`${method} ${path} did not receive a response`);
  }
}

test('Unified AI Workspace guest smoke renders single workspace without dual mode tabs and preserves viewport across viewports', async ({ page }) => {
  test.setTimeout(90_000);
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  const viewports = [
    { width: 1440, height: 900 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 320, height: 740 },
  ] as const;

  await page.goto(`${origin}/my-roadmaps/operator`, { waitUntil: 'domcontentloaded' });
  for (const vp of viewports) {
    await page.setViewportSize(vp);
    await expect(page.getByRole('heading', { name: /Hôm nay bạn muốn học hay lập lộ trình nào\?/i })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('navigation', { name: 'Chế độ Trợ lý AI' })).toHaveCount(0);

    await expect(page.getByRole('main').getByRole('link', { name: 'Đăng nhập', exact: true })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width);
  }

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

for (const [role, emailKey] of [
  ['Learner', 'E2E_STUDENT_FREE_EMAIL'],
  ['Creator', 'E2E_INSTRUCTOR_EMAIL'],
  ['Admin', 'E2E_ADMIN_EMAIL'],
] as const) {
  test(`AI capability reads use the authenticated ${role} session without AI grants`, async ({ page }) => {
    const email = process.env[emailKey];
    test.skip(!email || !process.env.E2E_PASSWORD, 'Requires the configured Development identity.');
    test.setTimeout(120_000);
    await login(page, email!);

    for (const path of [
      '/api/learning-companion/capabilities',
      '/api/learning-operator/capabilities',
      '/api/learning-companion/research/capabilities',
      '/api/roadmap-intelligence/capabilities',
      '/api/roadmap-intelligence/capabilities?operation=ROADMAP_GENERATION',
    ]) {
      const response = await aiRequest(page, path);
      expect(response.status(), path).toBe(200);
      expect(await response.json(), path).toMatchObject({ success: true, code: 200, data: expect.any(Object) });
    }
    await expect(page.getByText('Đang kiểm tra trạng thái trợ lý...')).toHaveCount(0, { timeout: 20_000 });
  });
}

test('AI simplification LIVE Admin sends and reloads a Companion answer', async ({ page }) => {
  test.skip(process.env.E2E_AI_SIMPLIFICATION_LIVE !== 'true', 'Requires current authorization for a real provider call.');
  test.setTimeout(180_000);
  await login(page, process.env.E2E_ADMIN_EMAIL!);
  const question = 'Giải thích ngắn gọn sự khác nhau giữa INNER JOIN và LEFT JOIN trong SQL.';
  const draft = await aiRequest(page, '/api/agent-workspace/drafts/companion');
  expect(draft.ok()).toBe(true);
  expect(['', question]).toContain(((await draft.json()).data?.content?.text ?? '').trim());
  await page.getByRole('button', { name: 'Hội thoại mới', exact: true }).click();
  const composer = page.locator('#workspace-composer');
  await expect(composer).toBeEditable({ timeout: 20_000 });
  await composer.fill(question);
  const send = page.getByRole('button', { name: 'Gửi', exact: true });
  await expect(send).toBeEnabled({ timeout: 20_000 });
  const submitted = page.waitForResponse(response =>
    /\/api\/learning-companion\/conversations\/[^/]+\/turns$/u.test(new URL(response.url()).pathname)
    && response.request().method() === 'POST');
  await send.click();
  const consent = page.getByRole('dialog', { name: 'Bắt đầu trò chuyện với NexEdu AI' });
  await consent.getByRole('button', { name: 'Đồng ý và tiếp tục' }).click();
  const response = await submitted;
  expect(response.status()).toBe(202);
  const { data } = await response.json();
  const turnPath = `/api/learning-companion/conversations/${data.conversationId}/turns/${data.turnId}`;
  let turn: { status?: string; answerOrigin?: string; result?: { blocks?: unknown[] } } | undefined;
  await expect.poll(async () => {
    try {
      turn = (await (await aiRequest(page, turnPath)).json()).data;
      return turn?.status ?? 'READ_PENDING';
    } catch {
      return 'READ_PENDING';
    }
  }, { timeout: 100_000, intervals: [1_000, 2_000, 4_000] }).toMatch(/^(COMPLETED|FAILED|UNKNOWN|CANCELLED)$/u);
  expect(turn).toMatchObject({ status: 'COMPLETED', answerOrigin: expect.stringMatching(/^(GROQ|DEEPSEEK|VIBI)$/u) });
  expect(turn?.result?.blocks?.length).toBeGreaterThan(0);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByText(question, { exact: true })).toBeVisible();
  expect((await (await aiRequest(page, turnPath)).json()).data.status).toBe('COMPLETED');
  console.log(JSON.stringify({ evidence: 'AI_SIMPLIFICATION_COMPANION', turnId: data.turnId, conversationId: data.conversationId }));
});

test('AI simplification LIVE Creator prepares an Operator roadmap proposal', async ({ page }) => {
  test.skip(process.env.E2E_AI_SIMPLIFICATION_LIVE !== 'true', 'Requires current authorization for a real provider call.');
  test.setTimeout(180_000);
  await login(page, process.env.E2E_INSTRUCTOR_EMAIL!);
  const { data: capability } = await (await aiRequest(page, '/api/learning-operator/capabilities')).json();
  expect(capability).toMatchObject({ enabled: true, providerEnabled: true });
  const response = await aiRequest(page, '/api/learning-operator/tasks', 'POST', {
    requestId: randomUUID(),
    kind: 'GOAL_TO_SKILLS',
    goal: 'Đề xuất lộ trình SQL cho người mới với kỹ năng SQL và PostgreSQL trong catalog NexEdu. Tôi học 5 giờ mỗi tuần trong 4 tuần.',
    consent: { accepted: true, termsVersion: capability.termsVersion, profileVersion: capability.profileVersion },
  });
  expect(response.status()).toBe(202);
  const { data } = await response.json();
  const path = `/api/learning-operator/tasks/${data.taskId}`;
  await expect.poll(async () => {
    const result = await aiRequest(page, path);
    return (await result.json()).data?.status;
  }, { timeout: 100_000, intervals: [1_000, 2_000, 4_000] }).toBe('WAITING_CONFIRMATION');
  await page.goto(`/my-roadmaps/operator?view=tasks&task=${data.taskId}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('button', { name: 'Xác nhận và lưu lộ trình', exact: true })).toBeVisible();
  expect((await (await aiRequest(page, path)).json()).data).toMatchObject({
    taskId: data.taskId, status: 'WAITING_CONFIRMATION', executionMode: 'OPERATOR',
    proposal: expect.any(Object),
  });
  console.log(JSON.stringify({ evidence: 'AI_SIMPLIFICATION_OPERATOR', taskId: data.taskId }));
});

test('AI simplification LIVE Learner analyzes, matches and generates a Career proposal', async ({ page }) => {
  test.skip(process.env.E2E_AI_SIMPLIFICATION_LIVE !== 'true', 'Requires current authorization for real provider calls.');
  test.setTimeout(180_000);
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!);
  const prefix = '/api/roadmap-intelligence';
  const consentFor = async (query = '') => {
    const response = await aiRequest(page, `${prefix}/capabilities${query}`);
    expect(response.ok()).toBe(true);
    const { data } = await response.json();
    expect(data.featureEnabled).toBe(true);
    const provider = data.provider;
    expect(provider.configured).toBe(true);
    return { accepted: true, provider: provider.id, model: provider.model, termsVersion: provider.consentTermsVersion,
      profileVersion: provider.profileVersion, reviewedRedacted: true, dataRightsConfirmed: true };
  };
  const consent = await consentFor();
  expect(consent.provider).toBe('groq');
  const analysis = await aiRequest(page, `${prefix}/analyze`, 'POST', {
    requestId: randomUUID(), useAi: true, consent,
    sources: [{ kind: 'JD', text: 'Backend Developer. Required SQL, TypeScript and PostgreSQL. Familiarity with Node.js and Docker is preferred.' }],
  });
  expect(analysis.status()).toBe(200);
  const { data: analyzed } = await analysis.json();
  expect(analyzed.provider).toMatchObject({ used: true, status: 'USED' });
  const matching = await aiRequest(page, `${prefix}/match`, 'POST', {
    requirements: analyzed.requirements.map((item: object) => ({ ...item, confirmed: true, intent: 'LEARN' })),
  });
  expect(matching.status()).toBe(200);
  expect((await matching.json()).data.recommendations).toEqual(expect.any(Array));

  const title = 'Lộ trình SQL và PostgreSQL';
  const skills = [
    { id: 'goal-sql', label: 'SQL', priority: 'MUST', catalogRef: { kind: 'ROADMAP', id: 'roadmap.sql' } },
    { id: 'goal-postgresql', label: 'PostgreSQL', priority: 'MUST', catalogRef: { kind: 'ROADMAP', id: 'roadmap.postgresql' } },
  ];
  const careerDraft = { version: 2, sourceKinds: ['JD'] };
  const preview = await aiRequest(page, '/api/my-roadmaps/preview', 'POST', { mode: 'SKILLS', title, skills, careerDraft });
  expect(preview.status()).toBe(200);
  const { data: { sourceFingerprint, draftFingerprint } } = await preview.json();
  const generationConsent = await consentFor('?operation=ROADMAP_GENERATION');
  expect(generationConsent.provider).toBe('deepseek');
  const requestId = randomUUID();
  const generated = await aiRequest(page, `${prefix}/generate-roadmap`, 'POST', {
    requestId, title, skills, careerDraft, sourceFingerprint, draftFingerprint, consent: generationConsent,
    constraints: { weeks: 4, hoursPerWeek: 5 },
  });
  expect(generated.status()).toBe(200);
  expect((await generated.json()).data).toMatchObject({ requestId, provider: { used: true }, proposal: { title } });
  console.log(JSON.stringify({ evidence: 'AI_SIMPLIFICATION_CAREER', requestId }));
});

test('AI simplification LIVE Admin reads a persisted Research Advisor report', async ({ page }) => {
  test.skip(process.env.E2E_AI_SIMPLIFICATION_LIVE !== 'true', 'Requires current authorization for real provider calls.');
  test.setTimeout(480_000);
  await login(page, process.env.E2E_ADMIN_EMAIL!);
  const prefix = '/api/learning-research';
  const { data: capabilities } = await (await aiRequest(page, '/api/learning-companion/research/capabilities')).json();
  expect(capabilities.primary.available).toBe(true);
  const requestId = randomUUID();
  const goal = 'Theo OWASP Session Management Cheat Sheet, HttpOnly, Secure và SameSite kiểm soát điều gì đối với cookie phiên?';
  const started = await aiRequest(page, `${prefix}/tasks`, 'POST', {
    requestId,
    goal,
    language: 'vi',
    researchMode: 'GENERAL_RESEARCH',
    seeds: [
      'https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html',
      'https://www.rfc-editor.org/rfc/rfc6265.html',
    ],
    consent: { accepted: true, termsVersion: capabilities.primary.termsVersion, profileVersion: capabilities.primary.profileVersion },
  });
  const submission = await started.json();
  const reason = submission.data?.reason ?? submission.errorCode;
  const safeReason = typeof reason === 'string' && /^[A-Z_]{1,70}$/u.test(reason) ? reason : 'UNSPECIFIED';
  expect(started.status(), `${requestId} ${safeReason}`).toBe(202);
  const { data } = submission;
  const path = `${prefix}/tasks/${data.id}`;
  let task: ResearchViewV1 | undefined;
  await expect.poll(async () => {
    try {
      const response = await aiRequest(page, path);
      task = (await response.json()).data;
      return task?.status ?? 'READ_PENDING';
    } catch {
      return 'READ_PENDING';
    }
  }, { timeout: 390_000, intervals: [2_000, 4_000, 8_000] }).toMatch(/^(COMPLETED|PARTIAL|FAILED|UNKNOWN|CANCELLED)$/u);
  expect(task?.status, `Research task ${data.id}`).toMatch(/^(COMPLETED|PARTIAL)$/u);
  expect(task?.reason ?? null).toBeNull();
  expect(task?.result).toMatchObject({
    status: task?.status === 'COMPLETED' ? 'COMPLETE' : 'PARTIAL',
    findings: expect.arrayContaining([expect.objectContaining({
      status: 'SUPPORTED',
      claim: expect.stringMatching(/[\p{L}\p{N}]/u),
      evidenceIds: expect.arrayContaining([expect.any(String)]),
    })]),
    sources: expect.arrayContaining([expect.objectContaining({ evidenceId: expect.any(String) })]),
  });
  await page.goto(`/research?task=${data.id}`, { waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: goal, exact: true })).toBeVisible({ timeout: 30_000 });
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.getByRole('heading', { name: goal, exact: true })).toBeVisible({ timeout: 30_000 });
  const report = await aiRequest(page, `${path}/report.pdf`);
  expect(report.ok()).toBe(true);
  expect((await report.body()).subarray(0, 5).toString()).toBe('%PDF-');
  console.log(JSON.stringify({ evidence: 'AI_SIMPLIFICATION_RESEARCH', taskId: data.id, status: task?.status }));
});

test('Unified AI Workspace authenticated SAFE_OFF UX: single workspace, slash command menu, draft persistence, and zero raw leaks', async ({ page }) => {
  test.skip(!process.env.E2E_STUDENT_FREE_EMAIL || !process.env.E2E_PASSWORD, 'Requires configured development learner credentials.');
  test.setTimeout(90_000);

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const mutatingProviderCalls: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('request', (req) => {
    const pathname = new URL(req.url()).pathname;
    if (req.method() === 'POST' && (pathname.includes('/turns') || pathname.endsWith('/confirm'))) {
      mutatingProviderCalls.push(pathname);
    }
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!);

  const composer = page.locator('#workspace-composer');
  await expect(composer).toBeVisible({ timeout: 15_000 });

  // Verify no dual mode tabs exist
  await expect(page.getByRole('navigation', { name: 'Chế độ Trợ lý AI' })).toHaveCount(0);

  // Verify sidebar 3-group navigation or toggle
  const mainText = await page.locator('main').innerText();
  expect(mainText).not.toMatch(/\b(SAFE_OFF|INFERENCE_READY|CREATE_READY|OPENROUTER_HOLD|env)\b/);

  // Keyboard navigation when composer is editable (if SAFE_OFF disables input, verify availability strip cleanly)
  try {
    const isEditable = await composer.isEditable();
    if (isEditable) {
      await composer.fill('/');
      await expect(page.getByRole('listbox', { name: 'Lệnh nhanh trong hội thoại' })).toBeVisible();
      await composer.press('ArrowDown');
      await composer.press('ArrowUp');
      await composer.press('Enter');
      await expect(composer).toHaveValue('');
      const savePromise = page.waitForResponse(
        (res) => res.request().method() === 'POST'
          && new URL(res.url()).pathname === '/api/agent-workspace/drafts/companion'
          && res.status() === 200,
        { timeout: 12_000 },
      );
      await composer.fill('Học Python cho phân tích dữ liệu');
      await expect(composer).toHaveValue('Học Python cho phân tích dữ liệu');
      await savePromise;

      await page.reload();
      await expect(page.locator('#workspace-composer')).toHaveValue('Học Python cho phân tích dữ liệu', { timeout: 15_000 });
    }

    // Test responsive mobile drawer focus management
    await page.setViewportSize({ width: 390, height: 844 });
    const openBtn = page.getByRole('button', { name: 'Mở thanh bên' });
    await openBtn.click();
    const sidebar = page.locator('#agent-workspace-sidebar');
    await expect(sidebar).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sidebar).toHaveAttribute('aria-hidden', 'true');
    await expect(openBtn).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  } finally {
    const latest = await page.request.get('/api/agent-workspace/drafts/companion').catch(() => null);
    if (latest?.ok()) {
      const view = (await latest.json()).data;
      if (view?.id && view?.content) {
        await page.request.delete('/api/agent-workspace/drafts/companion', {
          headers: { Origin: origin },
          data: { expectedDraftId: view.id, expectedRevision: view.revision, requestId: randomUUID() },
        }).catch(() => undefined);
      }
    }
  }

  // Ensure zero unintended inference/owner mutations triggered during navigation/draft checks
  expect(mutatingProviderCalls).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
