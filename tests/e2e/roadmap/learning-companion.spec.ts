import { test, expect, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { COMPANION_BOUNDS, companionCapabilitiesSchema, companionTurnViewSchema } from '../../../packages/types/src/learning-companion';

const scripted = process.env.E2E_COMPANION_SCRIPTED === 'true';
const live = process.env.E2E_COMPANION_LIVE === 'true';
const origin = process.env.E2E_BASE_URL || 'http://localhost:3000';
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

test('Companion UI recovery matrix uses synthetic responses without provider calls', async ({ page }) => {
  test.skip(process.env.E2E_COMPANION_UI_MATRIX !== 'true', 'Explicit UI-only transport simulation; no Gemini evidence.');
  test.setTimeout(90_000);
  const hydrationErrors: string[] = [];
  page.on('console', message => {
    if (message.type() === 'error' && /hydration failed|hydrated but some attributes/i.test(message.text())) {
      hydrationErrors.push(message.text());
    }
  });
  await login(page);
  await page.getByRole('link', { name: /Tổng quan học tập/ }).click();
  await page.getByRole('link', { name: /Trợ lý AI/ }).click();
  expect(hydrationErrors).toEqual([]);
  const capabilities = companionCapabilitiesSchema.parse({ enabled: true, mode: 'READ_ONLY', reason: 'READY', developmentPreview: false,
    termsVersion: 'synthetic-companion-terms-v1', profileVersion: 'synthetic-companion-profile-v1',
    features: { history: true, actions: true, context: true, practice: false, images: false, memory: false }, bounds: COMPANION_BOUNDS });
  const conversationId = '39e2733a-2641-48e7-a5d3-4c1309354fe3';
  const turnId = '1dd93098-b7f3-43a0-8aca-55bdb94551ae';
  const actionTurnId = '1dd93098-b7f3-43a0-8aca-55bdb94552ae';
  const taskId = '1dd93098-b7f3-43a0-8aca-55bdb94553ae';
  let turns: unknown[] = [];
  let conversationRevision = 1;
  let turnPosts = 0;
  const actionRequests: Record<string, unknown>[] = [];
  let confirmPosts = 0;
  let quota = true;
  const operatorCapabilities = {
    enabled: true, allowApply: true, providerEnabled: true, provider: 'GEMINI', model: 'gemini-test',
    profileVersion: 'public-goal-v2', policyVersion: 'operator-v4', termsVersion: 'operator-v4',
    disclosure: 'Synthetic development recovery test.', executionMode: 'development',
    bounds: { skills: 3, calls: 4, tools: 4, activeMs: 60000 },
  };
  await page.route('**/api/learning-operator/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith('/capabilities')) {
      await route.fulfill({ json: { success: true, code: 200, message: 'Synthetic operator capabilities', data: operatorCapabilities, trace_id: '' } });
      return;
    }
    if (route.request().method() === 'POST' && /\/confirm$/.test(path)) confirmPosts++;
    await route.continue();
  });
  await page.route('**/api/learning-companion/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    let status = 200;
    let message = 'Synthetic UI verification';
    let data: unknown = path.endsWith('/capabilities') ? capabilities
      : { conversationId, revision: conversationRevision, status: 'ACTIVE', turns, nextCursor: null };
    if (request.method() === 'POST' && path.endsWith('/conversations')) data = { conversationId, revision: 1 };
    if (request.method() === 'GET' && path.endsWith('/conversations')) data = { items: [], nextCursor: null };
    if (request.method() === 'GET' && /\/conversations\/[^/]+\/turns\/[^/]+$/.test(path)) {
      data = turns.find((turn: any) => turn.turnId === path.split('/').at(-1)) ?? { turnId: path.split('/').at(-1), status: 'NOT_FOUND' };
    }
    if (request.method() === 'POST' && path.endsWith('/turns')) {
      turnPosts++;
      if (quota) { status = 429; data = { reason: 'PROVIDER_QUOTA_EXCEEDED' }; }
      else {
        conversationRevision++;
        status = 202; data = { conversationId, turnId, revision: conversationRevision };
        turns = [{ turnId, sequence: 1, status: 'UNKNOWN', revision: 2,
          createdAt: new Date().toISOString(), reason: 'PROVIDER_TIMEOUT_UNKNOWN' }];
      }
    }
    if (request.method() === 'POST' && path.endsWith('/actions/roadmap')) {
      const body = request.postDataJSON() as Record<string, unknown>;
      actionRequests.push(body);
      if (body.recovery === true) {
        status = 202;
        data = { conversationId, turnId: actionTurnId, taskId, revision: 3 };
      } else {
        const consent = body.operatorConsent as { termsVersion: string; profileVersion: string; accepted: true };
        turns = [{ turnId: actionTurnId, sequence: 2, status: 'COMPLETED', revision: 1, createdAt: new Date().toISOString(),
          inputText: 'Lộ trình Backend Developer', actionRecovery: {
            turnId: actionTurnId, requestId: body.requestId, phase: 'PREPARED', reviewedGoal: 'Lộ trình Backend Developer',
            recoveryAvailable: true, expectedRevision: body.expectedRevision, operatorConsent: consent,
          } }];
        status = 503; message = 'Chưa xác định được kết quả. Hãy kiểm tra trạng thái trước khi tiếp tục.'; data = { reason: 'UNKNOWN_OUTCOME' };
      }
    }
    if (request.method() === 'DELETE') data = { conversationId, revision: 3, status: 'DELETED', turns: [], nextCursor: null };
    await route.fulfill({ status, json: { success: status < 400, code: status, message, data, trace_id: '' } });
  });
  await page.goto(new URL(`/my-roadmaps/operator?conversation=${conversationId}`, origin).toString());
  const composer = page.locator('#companion-question');
  await expect(composer).toBeVisible({ timeout: 15_000 });
  await expect(composer).toBeEnabled({ timeout: 15_000 });
  expect(hydrationErrors).toEqual([]);
  await composer.fill('Giải thích Java');
  await composer.dispatchEvent('keydown', { key: 'Enter', code: 'Enter', isComposing: true });
  expect(turnPosts).toBe(0);
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  await page.getByRole('button', { name: 'Để sau', exact: true }).click();
  await expect(composer).toHaveValue('Giải thích Java');
  expect(turnPosts).toBe(0);
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  await page.getByRole('button', { name: 'Đồng ý và tiếp tục', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Đã chạm giới hạn sử dụng' })).toBeVisible();
  await expect(composer).toHaveValue('Giải thích Java');
  expect(turnPosts).toBe(1);
  quota = false;
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  await expect(page.getByText('Chưa xác định được kết quả của lượt hỏi này.', { exact: false })).toBeVisible();
  await page.reload();
  await expect(page.getByText(/không tự gửi lại/)).toBeVisible();
  expect(turnPosts).toBe(2);
  turns = [{ turnId, sequence: 1, status: 'COMPLETED', revision: 3, createdAt: new Date().toISOString(),
    inputText: 'Hiển thị code', answerOrigin: 'GEMINI', result: {
      blocks: [{ text: '<img src=x onerror=alert(1)>\n```java\nSystem.out.println(6);\n```', evidence: 'GENERAL', citationRefs: [] }],
      supportingSources: [], relatedResources: [], groundingStatus: 'GENERAL',
    } }];
  await page.reload();
  await expect(page.locator('article pre code')).toContainText('System.out.println(6);');
  await expect(page.locator('article img, article script')).toHaveCount(0);
  await expect(page.locator('article')).toContainText('<img src=x onerror=alert(1)>');
  const decision = { kind: 'PREPARE_ROADMAP', goal: 'Lộ trình Backend Developer', destination: { kind: 'CREATE' } };
  conversationRevision = 3;
  turns = [...turns, { turnId: actionTurnId, sequence: 2, status: 'COMPLETED', revision: 1,
    createdAt: new Date().toISOString(), inputText: 'Tạo My Roadmap cho tôi học Backend Developer', actionDecision: decision,
    result: { blocks: [{ text: 'Chưa có thay đổi nào được lưu.', evidence: 'GENERAL', citationRefs: [] }],
      groundingStatus: 'GENERAL', supportingSources: [], relatedResources: [], actionDecision: decision } }];
  await page.reload();
  expect(turnPosts).toBe(2);
  await expect(page.getByRole('button', { name: 'Chuẩn bị bản xem trước', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Chuẩn bị bản xem trước', exact: true }).click();
  const roadmapDialog = page.getByRole('dialog');
  await roadmapDialog.getByLabel('Mục tiêu học tập của bạn:').fill('Lộ trình Backend Developer');
  await roadmapDialog.locator('input[type="checkbox"]').nth(0).check();
  await roadmapDialog.locator('input[type="checkbox"]').nth(1).check();
  await roadmapDialog.getByRole('button', { name: 'Bắt đầu chuẩn bị', exact: true }).click();
  await expect.poll(() => actionRequests.length).toBe(1);
  const originalAction = actionRequests[0]!;
  expect(originalAction).toMatchObject({ goal: 'Lộ trình Backend Developer', operatorConsent: {
    termsVersion: operatorCapabilities.termsVersion, profileVersion: operatorCapabilities.profileVersion, accepted: true,
  } });
  await expect(page.getByText('Chưa xác định được kết quả. Hãy kiểm tra trạng thái trước khi tiếp tục.', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByText('Đang chờ hoàn tất chuẩn bị lộ trình', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Tiếp tục chuẩn bị', exact: true }).click();
  const recoveryDialog = page.getByRole('dialog');
  await expect(recoveryDialog.getByLabel('Mục tiêu học tập của bạn:')).toHaveValue('Lộ trình Backend Developer');
  await expect(recoveryDialog.getByRole('button', { name: 'Khôi phục yêu cầu đã gửi', exact: true })).toBeDisabled();
  await recoveryDialog.locator('input[type="checkbox"]').nth(0).check();
  await recoveryDialog.locator('input[type="checkbox"]').nth(1).check();
  await recoveryDialog.getByRole('button', { name: 'Khôi phục yêu cầu đã gửi', exact: true }).click();
  await expect.poll(() => actionRequests.length).toBe(2);
  expect(actionRequests[1]).toEqual({ recovery: true, requestId: originalAction.requestId,
    expectedRevision: originalAction.expectedRevision, operatorConsent: originalAction.operatorConsent });
  expect(actionRequests[1]).not.toHaveProperty('goal');
  expect(confirmPosts).toBe(0);
  turns = [{ turnId: actionTurnId, sequence: 2, status: 'COMPLETED', revision: 1, createdAt: new Date().toISOString(),
    inputText: 'Lộ trình Backend Developer', actionRecovery: {
      turnId: actionTurnId, requestId: originalAction.requestId, phase: 'PREPARED', reviewedGoal: 'Lộ trình Backend Developer',
      recoveryAvailable: true, taskId,
    } }];
  await page.reload();
  await page.getByRole('button', { name: 'Kết nối yêu cầu đã có', exact: true }).click();
  await expect.poll(() => actionRequests.length).toBe(3);
  expect(actionRequests[2]).toEqual({ recovery: true, requestId: originalAction.requestId });
  expect(actionRequests[2]).not.toHaveProperty('goal');
  expect(actionRequests[2]).not.toHaveProperty('expectedRevision');
  expect(actionRequests[2]).not.toHaveProperty('operatorConsent');
  await page.setViewportSize({ width: 360, height: 780 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByTitle('Thu gọn thanh bên').click();
  await page.getByRole('button', { name: 'Xóa hội thoại hiện tại', exact: true }).click();
  await page.getByRole('button', { name: 'Xóa hội thoại', exact: true }).click();
  await expect(page.locator('article')).toHaveCount(0);
  expect(turnPosts).toBe(2);
  console.log(JSON.stringify({ evidence: 'SYNTHETIC_UI_NO_PROVIDER', consent: true, ime: true, quotaDraft: true,
    timeoutUnknown: true, refreshNoRedispatch: true, escapedCode: true, roadmapRecoveryAfterReload: true,
    exactRequestBinding: true, legacyTaskBinding: true, noConfirmBeforePreview: confirmPosts === 0, mobile: true, deletion: true }));
});

async function login(page: Page) {
  await page.goto(new URL('/login?returnTo=%2Fmy-roadmaps%2Foperator', origin).toString());
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.locator('input[type="password"]').fill(process.env.E2E_PASSWORD!);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL(url => url.pathname === '/my-roadmaps/operator', { timeout: 30_000 });
}

test('G1 native append preserves confirmation, replay, cancellation and owner readback on the real runtime', async ({ page }) => {
  test.skip(process.env.E2E_G1_OWNER !== 'true', 'Explicit development Owner acceptance; no provider generation.');
  test.setTimeout(150_000);
  await login(page);
  await page.context().setExtraHTTPHeaders({ origin });
  const capability = (await (await page.request.get('/api/learning-operator/capabilities')).json()).data;
  expect(capability.enabled).toBe(true);
  const created = await page.request.post('/api/my-roadmaps', { data: {
    commandId: randomUUID(), title: `G1 development Backend ${randomUUID().slice(0, 8)}`, mode: 'BLANK',
  } });
  expect(created.status()).toBe(201);
  const { planId } = (await created.json()).data;
  const taskIds: string[] = [];
  const getPlan = async () => (await (await page.request.get(`/api/my-roadmaps/${planId}`)).json()).data;
  const getTask = async (id: string) => (await (await page.request.get(`/api/learning-operator/tasks/${id}`)).json()).data;
  const start = async (revision: number, skillRoadmapId: string) => {
    const body = { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: `Thêm ${skillRoadmapId} vào roadmap Backend của tôi`,
      consent: { accepted: true, termsVersion: capability.termsVersion, profileVersion: capability.profileVersion },
      append: { planId, expectedRevision: revision, skillRoadmapId } };
    const response = await page.request.post('/api/learning-operator/tasks', { data: body });
    expect(response.status()).toBe(202);
    const { taskId } = (await response.json()).data;
    taskIds.push(taskId);
    console.log(JSON.stringify({ evidence: 'REAL_OWNER_ADMISSION', taskId, planId }));
    await expect.poll(async () => (await getTask(taskId))?.status ?? 'UNAVAILABLE', { timeout: 30_000 }).not.toMatch(/QUEUED|RUNNING|UNAVAILABLE/);
    return { taskId, body, view: await getTask(taskId) };
  };
  try {
    const initial = await getPlan();
    const first = await start(initial.revision, 'roadmap.docker');
    expect(first.view.status).toBe('WAITING_CONFIRMATION');
    expect(first.view.proposal.append).toMatchObject({ planId, skillRoadmapId: 'roadmap.docker' });
    expect(first.view.proposal.append.addedItems.length).toBeGreaterThan(0);
    expect((await getPlan()).revision).toBe(initial.revision);
    const replay = await page.request.post('/api/learning-operator/tasks', { data: first.body });
    expect((await replay.json()).data.taskId).toBe(first.taskId);
    await page.goto(`/my-roadmaps/operator?task=${first.taskId}`);
    await expect(page.getByText('Docker', { exact: true }).first()).toBeVisible();
    const proposal = first.view.proposal;
    const confirmation = page.waitForResponse(response => response.request().method() === 'POST'
      && new URL(response.url()).pathname === `/api/learning-operator/tasks/${first.taskId}/confirm`);
    await page.getByRole('button', { name: 'Xác nhận thêm Skill', exact: true }).click();
    const ack = await confirmation;
    const confirm = ack.request().postDataJSON();
    expect(confirm).toMatchObject({ operationId: proposal.operationId, proposalRevision: proposal.revision,
      recipeHash: proposal.recipeHash, effectiveHash: proposal.effectiveHash });
    if (ack.status() !== 202) {
      const failure = await ack.json();
      console.log(JSON.stringify({ evidence: 'CONFIRM_REJECTION', status: ack.status(), reason: failure.data?.reason, traceId: failure.trace_id }));
    }
    expect(ack.status()).toBe(202);
    expect((await page.request.post(`/api/learning-operator/tasks/${first.taskId}/confirm`, { data: confirm })).status()).toBe(202);
    await expect.poll(async () => (await getTask(first.taskId))?.status ?? 'UNAVAILABLE', { timeout: 30_000 }).toBe('COMPLETED');
    const completed = await getTask(first.taskId);
    expect(completed.outcome).toMatchObject({ kind: 'COMPLETE', planId });
    expect(completed.counters.decisions).toBe(0);
    const after = await getPlan();
    expect(after.revision).toBe(initial.revision + 1);
    expect(after.document.placements.length).toBe(first.view.proposal.append.addedItems.length);
    const duplicate = await start(after.revision, 'roadmap.docker');
    expect(duplicate.view.outcome.reason).toBe('ALREADY_PRESENT');
    expect((await getPlan()).revision).toBe(after.revision);
    const cancelled = await start(after.revision, 'roadmap.sql');
    expect(cancelled.view.status).toBe('WAITING_CONFIRMATION');
    expect((await page.request.post(`/api/learning-operator/tasks/${cancelled.taskId}/cancel`, { data: {
      requestId: randomUUID(), expectedTaskRevision: cancelled.view.revision,
    } })).status()).toBe(202);
    await expect.poll(async () => (await getTask(cancelled.taskId)).status).toBe('CANCELLED');
    expect((await getPlan()).revision).toBe(after.revision);
    console.log(JSON.stringify({ evidence: 'REAL_WEB_KONG_AI_LEARNING_NEON_NO_PROVIDER', taskId: first.taskId,
      planId, outcome: completed.outcome.kind, decisions: completed.counters.decisions, revision: after.revision }));
  } finally {
    for (const taskId of taskIds) {
      const task = await getTask(taskId);
      if (task && ['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'PARTIAL', 'FAILED'].includes(task.status)) {
        await page.request.post(`/api/learning-operator/tasks/${taskId}/cancel`, { data: {
          requestId: randomUUID(), expectedTaskRevision: task.revision,
        } });
      }
    }
    const current = await getPlan();
    if (current?.status === 'ACTIVE') {
      const archived = await page.request.post(`/api/my-roadmaps/${planId}/archive`, { data: {
        commandId: randomUUID(), expectedRevision: current.revision,
      } });
      expect(archived.status()).toBe(200);
    }
  }
});

test('G1 bounded Gemini decisions distinguish grounded chat, personal read and append preparation', async ({ page }) => {
  test.skip(process.env.E2E_G1_LIVE !== 'true', 'At most three consented development turns; no automatic retry or model change.');
  test.setTimeout(360_000);
  await login(page);
  await page.context().setExtraHTTPHeaders({ origin });
  const capabilities = (await (await page.request.get('/api/learning-companion/capabilities')).json()).data;
  expect(capabilities.enabled).toBe(true);
  const title = `G1 development Backend ${randomUUID().slice(0, 8)}`;
  const fixture = await page.request.post('/api/my-roadmaps', { data: { commandId: randomUUID(), title, mode: 'BLANK' } });
  expect(fixture.status()).toBe(201);
  const { planId } = (await fixture.json()).data;
  let conversationId: string | undefined;
  const observations: Array<Record<string, unknown>> = [];
  try {
    const conversation = await page.request.post('/api/learning-companion/conversations', { data: {
      requestId: randomUUID(), consent: { accepted: true, termsVersion: capabilities.termsVersion, profileVersion: capabilities.profileVersion },
    } });
    expect(conversation.status()).toBe(201);
    conversationId = (await conversation.json()).data.conversationId;
    const run = async (scenario: string, text: string, ref?: { kind: string; id: string }) => {
      const current = (await (await page.request.get(`/api/learning-companion/conversations/${conversationId}`)).json()).data;
      let context: Record<string, unknown> = {};
      if (ref) {
        const resolved = await page.request.post('/api/learning-companion/contexts/resolve', { data: { refs: [ref] } });
        expect(resolved.status()).toBe(200);
        const { contexts } = (await resolved.json()).data;
        expect(contexts).toHaveLength(1);
        expect(contexts[0].providerDisposition).toBe('ELIGIBLE');
        context = { contextRefs: [ref], contextSnapshot: contexts.map((c: any) => ({ ref: c.ref, ...c.freshness })) };
      }
      const requestId = randomUUID();
      const started = Date.now();
      const admitted = await page.request.post(`/api/learning-companion/conversations/${conversationId}/turns`, { data: {
        requestId, expectedRevision: current.revision, text, ...context,
      } });
      expect(admitted.status()).toBe(202);
      const { turnId } = (await admitted.json()).data;
      let turn: ReturnType<typeof companionTurnViewSchema.parse>;
      await expect.poll(async () => {
        const response = await page.request.get(`/api/learning-companion/conversations/${conversationId}/turns/${turnId}`);
        expect(response.status()).toBe(200);
        turn = companionTurnViewSchema.parse((await response.json()).data);
        return ['QUEUED', 'RUNNING'].includes(turn.status) ? 'PENDING' : turn.status;
      }, { timeout: 100_000, intervals: [500, 1000, 2000] }).not.toBe('PENDING');
      observations.push({ scenario, requestId, turnId, status: turn!.status, reason: turn!.reason,
        origin: turn!.answerOrigin, action: turn!.result?.actionDecision, grounding: turn!.result?.groundingStatus,
        elapsedMs: Date.now() - started });
      console.log(JSON.stringify(observations.at(-1)));
      expect.soft(turn!.status, `${scenario}: failed/unknown calls are retained and never resent`).toBe('COMPLETED');
      return turn!;
    };
    const chat = await run('CHAT_PUBLIC_CONTEXT', 'Trong lộ trình Backend đã chọn, Java, Spring Boot và SQL liên quan thế nào và nên học theo thứ tự nào? Dựa vào các mục trong lộ trình.',
      { kind: 'PUBLIC_ROADMAP', id: 'roadmap.backend' });
    if (chat.status === 'COMPLETED') {
      expect.soft(chat.answerOrigin).toBe('GEMINI');
      expect.soft(chat.result?.groundingStatus).toBe('GROUNDED');
      expect.soft(chat.result?.blocks.map(b => b.text).join('\n')).toMatch(/Java|Spring|SQL/i);
    }
    if (process.env.E2E_G1_LIVE_RECHECK !== 'true') {
      const read = await run('READ_MY_ROADMAPS', 'Tôi đang có những roadmap cá nhân nào?');
      if (read.status === 'COMPLETED') expect.soft(read.result?.blocks.map(b => b.text).join('\n')).toContain(title);
    }
    const write = await run('WRITE_APPEND_DOCKER', `Thêm Docker vào roadmap ${title} của tôi.`, { kind: 'MY_ROADMAP', id: planId });
    if (write.status === 'COMPLETED') {
      expect.soft(write.result?.actionDecision).toMatchObject({ kind: 'PREPARE_ROADMAP', destination: {
        kind: 'APPEND', roadmapId: planId, skillRoadmapId: 'roadmap.docker',
      } });
      const plan = (await (await page.request.get(`/api/my-roadmaps/${planId}`)).json()).data;
      expect(plan.revision).toBe(1);
      expect(plan.document.placements).toHaveLength(0);
    }
    await page.goto(`/my-roadmaps/operator?conversation=${conversationId}`);
    await expect(page.locator('article')).toHaveCount(observations.length);
  } finally {
    if (conversationId) expect((await page.request.delete(`/api/learning-companion/conversations/${conversationId}`)).status()).toBe(200);
    const plan = (await (await page.request.get(`/api/my-roadmaps/${planId}`)).json()).data;
    expect((await page.request.post(`/api/my-roadmaps/${planId}/archive`, { data: {
      commandId: randomUUID(), expectedRevision: plan.revision,
    } })).status()).toBe(200);
  }
});

test('A0 fresh Gemini goal creates one owner-confirmed roadmap with readback', async ({ page }) => {
  test.skip(process.env.E2E_A0_CREATE_LIVE !== 'true', 'One explicitly authorized fresh CREATE run; never retry an UNKNOWN request.');
  test.setTimeout(360_000);
  const goal = 'Tạo mới lộ trình học Backend từ cơ bản đến nâng cao, dựa trên các Skill công khai phù hợp. Chỉ chuẩn bị bản xem trước, chưa lưu.';
  let conversationId: string | undefined;
  let taskId: string | undefined;
  let planId: string | undefined;
  let committed = false;
  await login(page);
  await page.context().setExtraHTTPHeaders({ origin });
  const companionCapabilities = (await (await page.request.get('/api/learning-companion/capabilities')).json()).data;
  const operatorCapabilities = (await (await page.request.get('/api/learning-operator/capabilities')).json()).data;
  expect(companionCapabilities).toMatchObject({ enabled: true, mode: 'READ_ONLY', developmentPreview: false });
  expect(operatorCapabilities).toMatchObject({ enabled: true, providerEnabled: true, allowApply: true });
  let confirmPosts = 0;
  page.on('request', request => {
    if (request.method() === 'POST' && new URL(request.url()).pathname.endsWith(`/tasks/${taskId}/confirm`)) confirmPosts++;
  });
  try {
    const composer = page.getByRole('textbox', { name: 'Câu hỏi về công nghệ' });
    await composer.fill(goal);
    const admission = page.waitForResponse(response => /\/api\/learning-companion\/conversations\/[^/]+\/turns$/.test(new URL(response.url()).pathname)
      && response.request().method() === 'POST');
    const send = page.getByRole('button', { name: 'Gửi', exact: true });
    await expect(send).toBeEnabled();
    await send.click();
    const consent = page.getByRole('dialog', { name: 'Bắt đầu trò chuyện với NexEdu AI' });
    await expect(consent).toBeVisible();
    await expect(consent).toContainText('Google');
    await page.getByRole('button', { name: 'Đồng ý và tiếp tục', exact: true }).click();
    const admitted = await admission;
    expect(admitted.status()).toBe(202);
    const turnRequestId = admitted.request().postDataJSON().requestId as string;
    const accepted = (await admitted.json()).data as { conversationId: string; turnId: string };
    conversationId = accepted.conversationId;
    let intent: ReturnType<typeof companionTurnViewSchema.parse> | undefined;
    await expect.poll(async () => {
      const response = await page.request.get(`/api/learning-companion/conversations/${conversationId}/turns/${accepted.turnId}`);
      expect(response.status()).toBe(200);
      intent = companionTurnViewSchema.parse((await response.json()).data);
      return ['QUEUED', 'RUNNING'].includes(intent.status) ? 'PENDING' : intent.status;
    }, { timeout: 90_000, intervals: [500, 1000, 2000] }).not.toBe('PENDING');
    expect(intent?.status).toBe('COMPLETED');
    expect(intent?.answerOrigin).toBe('GEMINI');
    expect(intent?.actionDecision).toMatchObject({ kind: 'PREPARE_ROADMAP', destination: { kind: 'CREATE' } });
    const decision = intent!.actionDecision;
    if (!decision || decision.kind !== 'PREPARE_ROADMAP' || decision.destination.kind !== 'CREATE') {
      throw new Error('Fresh intent did not produce a CREATE preparation decision.');
    }
    const intentArticle = page.locator('article').filter({ hasText: goal }).last();
    await intentArticle.getByRole('button', { name: 'Chuẩn bị bản xem trước', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Mục tiêu học tập của bạn:').fill(decision.goal);
    await dialog.locator('input[type="checkbox"]').nth(0).check();
    await dialog.locator('input[type="checkbox"]').nth(1).check();
    const actionAdmission = page.waitForResponse(response => response.url().endsWith(`/api/learning-companion/conversations/${conversationId}/actions/roadmap`)
      && response.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'Bắt đầu chuẩn bị', exact: true }).click();
    const action = await actionAdmission;
    expect(action.status()).toBe(202);
    const actionBody = action.request().postDataJSON() as { requestId: string; goal: string };
    const handoff = (await action.json()).data as { taskId: string; turnId: string; requestId?: string };
    expect(handoff.taskId).toMatch(/^[0-9a-f-]{36}$/iu);
    expect(handoff.requestId ?? actionBody.requestId).toBe(actionBody.requestId);
    taskId = handoff.taskId;
    const handoffTurnResponse = await page.request.get(`/api/learning-companion/conversations/${conversationId}/turns/${handoff.turnId}`);
    expect(handoffTurnResponse.status()).toBe(200);
    expect((await handoffTurnResponse.json()).data.actionRef).toEqual({ kind: 'ROADMAP', taskId });

    await page.goto(`/my-roadmaps/operator?task=${encodeURIComponent(taskId)}`);
    const getTask = async () => {
      const response = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId!)}`);
      expect(response.status()).toBe(200);
      return (await response.json()).data;
    };
    const terminal = ['WAITING_INPUT', 'WAITING_CONFIRMATION', 'PARTIAL', 'FAILED', 'UNKNOWN', 'CANCELLED'];
    let task: any;
    await expect.poll(async () => { task = await getTask(); return terminal.includes(task.status) ? task.status : 'PENDING'; },
      { timeout: 150_000, intervals: [300, 600, 1000] }).not.toBe('PENDING');
    if (task.status === 'WAITING_INPUT' && task.counters.decisions < 7) {
      const clarification = 'Ưu tiên một lộ trình Backend Developer từ nền tảng đến nâng cao, chỉ chọn các Skill công khai phù hợp nhất trong catalog.';
      await page.locator('#operator-message').fill(clarification);
      const sent = page.waitForResponse(response => response.url().endsWith(`/api/learning-operator/tasks/${taskId}/messages`)
        && response.request().method() === 'POST');
      await page.getByRole('form', { name: 'Gửi tin nhắn cho Trợ lý AI' }).locator('button[type="submit"]').click();
      expect((await sent).status()).toBe(202);
      await expect.poll(async () => { task = await getTask(); return terminal.includes(task.status) ? task.status : 'PENDING'; },
        { timeout: 120_000, intervals: [300, 600, 1000] }).not.toBe('PENDING');
    }
    expect(task.status).toBe('WAITING_CONFIRMATION');
    expect(task.counters.decisions).toBeLessThanOrEqual(7);
    expect(task.counters.tools).toBeLessThanOrEqual(12);
    expect(task.proposal).toMatchObject({ operationStatus: 'PREPARED' });
    expect(task.proposal.skillRoadmapIds.length).toBeGreaterThan(0);
    expect(task.toolTrace).toEqual(expect.arrayContaining(task.proposal.skillRoadmapIds.map((id: string) =>
      expect.objectContaining({ name: 'read_skill', status: 'data', sourceRefs: expect.arrayContaining([`ROADMAP:${id}`]) }))));
    const catalogResponse = await page.request.get('http://localhost:8000/course/api/public/roadmaps');
    expect(catalogResponse.status()).toBe(200);
    const publicCatalog = (await catalogResponse.json()).data.dataset.roadmaps as { id: string; kind: string; status: string }[];
    for (const id of task.proposal.skillRoadmapIds as string[]) {
      const skill = publicCatalog.find(entry => entry.id === id);
      expect(skill).toMatchObject({ kind: 'SKILL_BASED' });
      expect(['PREVIEW', 'SUPPORTED']).toContain(skill?.status);
    }
    const proposalTitle = task.proposal.title as string;
    const beforeConfirm = await page.request.get(`/api/my-roadmaps?status=ACTIVE&pageSize=50&search=${encodeURIComponent(proposalTitle)}`);
    expect(beforeConfirm.status()).toBe(200);
    expect(((await beforeConfirm.json()).data.entries as unknown[])).toHaveLength(0);
    await expect(page.getByRole('button', { name: 'Xác nhận và lưu lộ trình', exact: true })).toBeEnabled();
    const confirmation = page.waitForResponse(response => response.url().endsWith(`/api/learning-operator/tasks/${taskId}/confirm`)
      && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Xác nhận và lưu lộ trình', exact: true }).click();
    const confirmAck = await confirmation;
    expect(confirmAck.status()).toBe(202);
    expect(confirmAck.request().postDataJSON()).toMatchObject({ expectedTaskRevision: task.revision,
      operationId: task.proposal.operationId, proposalRevision: task.proposal.revision,
      recipeHash: task.proposal.recipeHash, effectiveHash: task.proposal.effectiveHash });
    expect(confirmPosts).toBe(1);
    await expect.poll(async () => { task = await getTask(); return ['COMPLETED', 'PARTIAL', 'FAILED', 'UNKNOWN'].includes(task.status) ? task.status : 'PENDING'; },
      { timeout: 60_000, intervals: [300, 600, 1000] }).not.toBe('PENDING');
    expect(task.status).toBe('COMPLETED');
    expect(task.outcome).toMatchObject({ kind: 'COMPLETE' });
    planId = task.outcome.planId;
    expect(planId).toMatch(/^[0-9a-f-]{36}$/iu);
    const ownerReadback = await page.request.get(`/api/my-roadmaps/${encodeURIComponent(planId!)}`);
    expect(ownerReadback.status()).toBe(200);
    expect((await ownerReadback.json()).data).toMatchObject({ id: planId, status: 'ACTIVE', title: proposalTitle });
    const committedSearch = await page.request.get(`/api/my-roadmaps?status=ACTIVE&pageSize=50&search=${encodeURIComponent(proposalTitle)}`);
    expect(((await committedSearch.json()).data.entries as { id: string }[]).filter(row => row.id === planId)).toHaveLength(1);
    console.log(JSON.stringify({ evidence: 'A0_FRESH_CREATE_LIVE', turnRequestId, conversationId, intentTurnId: accepted.turnId,
      actionRequestId: actionBody.requestId, taskId, decisionCount: task.counters.decisions, toolCount: task.counters.tools,
      status: task.status, outcome: task.outcome.kind, planId, revision: task.outcome.currentRevision,
      reservedUsdMicros: task.budget.reservedUsdMicros, actualUsdMicros: task.budget.actualUsdMicros }));
    committed = true;
    const archived = await page.request.post(`/api/my-roadmaps/${encodeURIComponent(planId!)}/archive`, { data: {
      commandId: randomUUID(), expectedRevision: task.outcome.currentRevision,
    } });
    expect(archived.status()).toBe(200);
    expect((await (await page.request.get(`/api/my-roadmaps/${encodeURIComponent(planId!)}`)).json()).data.status).toBe('ARCHIVED');
  } finally {
    if (!committed && taskId) {
      const currentResponse = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`).catch(() => undefined);
      const current = currentResponse?.ok() ? (await currentResponse.json()).data : undefined;
      if (current && ['WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(current.status)) {
        await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, { data: {
          requestId: randomUUID(), expectedTaskRevision: current.revision,
        } }).catch(() => undefined);
      }
    }
  }
});

test('Companion safe-off keeps manual learning available and sends no turn', async ({ page }) => {
  test.skip(scripted || live, 'This check requires the default disabled development process.');
  let mutations = 0;
  page.on('request', request => { if (request.url().includes('/api/learning-companion/conversations') && request.method() !== 'GET') mutations++; });
  await login(page);
  await expect(page.getByText('AI hiện chưa được mở cho tài khoản này.')).toBeVisible();
  await page.getByRole('button', { name: 'Java là gì?', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Câu hỏi về công nghệ' })).toHaveValue('Java là gì?');
  await expect(page.getByRole('button', { name: 'Gửi', exact: true })).toBeDisabled();
  await expect(page.getByRole('link', { name: 'Khám phá Roadmap', exact: true })).toHaveAttribute('href', '/roadmaps');
  expect(mutations).toBe(0);
});

test('scripted development Java journey preserves consent, real resources, refresh and owner deletion', async ({ page, context }) => {
  test.skip(!scripted, 'Scripted preview requires explicit development configuration; no live inference.');
  test.setTimeout(90_000);
  let conversationId: string | undefined;
  let turnPosts = 0;
  page.on('request', request => { if (/\/turns$/.test(new URL(request.url()).pathname) && request.method() === 'POST') turnPosts++; });
  try {
    await login(page);
    await expect(page.getByText('Bản minh họa development:', { exact: false })).toBeVisible();
    const composer = page.getByRole('textbox', { name: 'Câu hỏi về công nghệ' });
    await composer.fill('Java là gì?');
    await composer.dispatchEvent('keydown', { key: 'Enter', code: 'Enter', isComposing: true });
    expect(turnPosts).toBe(0);
    await page.getByRole('button', { name: 'Gửi', exact: true }).click();
    const consent = page.getByRole('dialog', { name: 'Bắt đầu trò chuyện với NexEdu AI' });
    await expect(consent).toBeVisible();
    await expect(consent).toContainText('Không gửi dữ liệu đến Gemini');
    await page.getByRole('button', { name: 'Để sau', exact: true }).click();
    await expect(composer).toHaveValue('Java là gì?');
    expect(turnPosts).toBe(0);
    await page.getByRole('button', { name: 'Gửi', exact: true }).click();
    await page.getByRole('button', { name: 'Đồng ý và tiếp tục', exact: true }).click();
    await expect(page.getByText('Java Virtual Machine (JVM)', { exact: false })).toBeVisible({ timeout: 25_000 });
    conversationId = new URL(page.url()).searchParams.get('conversation') ?? undefined;
    expect(conversationId).toBeTruthy();
    await expect(page.getByRole('heading', { name: 'Học thêm trên NexEdu', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Nguồn hỗ trợ câu trả lời', exact: true })).toHaveCount(0);
    const resource = page.locator('article a[href^="https://"]').first();
    await expect(resource).toBeVisible();
    const href = await resource.getAttribute('href');
    expect(href).toMatch(/^https:\/\//);
    const learningPage = await context.newPage();
    await learningPage.goto(href!, { waitUntil: 'domcontentloaded' });
    expect(new URL(learningPage.url()).protocol).toBe('https:');
    await learningPage.close();
    expect(turnPosts).toBe(1);
    let resume!: () => void;
    const resumeGate = new Promise<void>(resolve => { resume = resolve; });
    await page.route(`**/api/learning-companion/conversations/${conversationId}?*`, async route => { await resumeGate; await route.continue(); });
    await page.reload();
    await composer.fill('Java là gì?');
    await expect(page.getByRole('button', { name: 'Gửi', exact: true })).toBeDisabled();
    resume();
    await expect(page.getByText('Java Virtual Machine (JVM)', { exact: false })).toBeVisible();
    await page.unroute(`**/api/learning-companion/conversations/${conversationId}?*`);
    await composer.fill('');
    await page.setViewportSize({ width: 360, height: 780 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const hints = await page.evaluate(() => Object.entries(sessionStorage).filter(([key]) => key.startsWith('nexedu-companion:')));
    expect(hints.length).toBe(1);
    expect(JSON.parse(hints[0]![1])).toEqual({ conversationId });
    await page.getByRole('button', { name: 'Rút đồng ý và xóa hội thoại', exact: true }).click();
    await page.getByRole('button', { name: 'Xóa hội thoại', exact: true }).click();
    await expect(page.getByText('Java Virtual Machine (JVM)', { exact: false })).toHaveCount(0);
    const deleted = await page.request.get(`/api/learning-companion/conversations/${conversationId}`);
    expect((await deleted.json()).data).toMatchObject({ status: 'DELETED', turns: [] });
    const forbiddenTurn = await page.request.post(`/api/learning-companion/conversations/${conversationId}/turns`, {
      headers: { Origin: origin }, data: { requestId: crypto.randomUUID(), expectedRevision: 1, text: 'Java là gì?' },
    });
    expect(forbiddenTurn.status()).toBeGreaterThanOrEqual(400);
    await context.clearCookies();
    await page.reload();
    await expect(page.getByRole('link', { name: 'Đăng nhập bằng tài khoản học viên', exact: true })).toBeVisible();
    await expect(page.locator('article')).toHaveCount(0);
  } finally {
    conversationId ??= new URL(page.url()).searchParams.get('conversation') ?? undefined;
    if (conversationId) await page.request.delete(`/api/learning-companion/conversations/${conversationId}`, { headers: { Origin: origin } }).catch(() => undefined);
  }
});

test('scripted informal practice hides keys until reveal and stays hidden after deletion', async ({ page }) => {
  test.skip(!scripted, 'Scripted practice requires explicit development mode; no live inference.');
  test.setTimeout(90_000);
  let conversationId: string | undefined;
  let turnPosts = 0;
  let revealPosts = 0;
  page.on('request', request => {
    if (/\/turns$/.test(new URL(request.url()).pathname) && request.method() === 'POST') turnPosts++;
    if (/\/practice\/[^/]+\/reveal$/.test(new URL(request.url()).pathname) && request.method() === 'POST') revealPosts++;
  });
  try {
    await login(page);
    await expect(page.getByText('Bản minh họa development:', { exact: false })).toBeVisible();
    await page.getByLabel('Chế độ trò chuyện').selectOption('PRACTICE');
    await page.getByLabel('Số câu luyện tập').selectOption('3');
    const composer = page.getByRole('textbox', { name: 'Câu hỏi về công nghệ' });
    await composer.fill('Check a new technology concept');
    const admission = page.waitForResponse(response => /\/api\/learning-companion\/conversations\/[^/]+\/turns$/.test(new URL(response.url()).pathname)
      && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Gửi', exact: true }).click();
    await page.getByRole('button', { name: 'Đồng ý và tiếp tục', exact: true }).click();

    const card = page.getByRole('region', { name: 'Luyện tập AI — không phải đánh giá chính thức' });
    const acceptedResponse = await admission;
    const acceptedBody = await acceptedResponse.json();
    console.log(JSON.stringify({ practiceAdmissionStatus: acceptedResponse.status(), accepted: acceptedBody.success === true,
      reason: acceptedBody.data?.reason ?? null }));
    expect(acceptedResponse.status()).toBe(202);
    const accepted = acceptedBody.data as { conversationId: string; turnId: string };
    conversationId = accepted.conversationId;
    let latestTurn: { status?: string; reason?: string; answerOrigin?: string } = {};
    const startedAt = Date.now();
    try {
      await expect.poll(async () => {
        const response = await page.request.get(`/api/learning-companion/conversations/${conversationId}/turns/${accepted.turnId}`);
        latestTurn = response.ok() ? (await response.json()).data : { status: `HTTP_${response.status()}` };
        return latestTurn.status === 'COMPLETED' ? 'COMPLETED'
          : ['FAILED', 'UNKNOWN', 'CANCELLED'].includes(latestTurn.status ?? '') ? latestTurn.status : 'PENDING';
      }, { timeout: 25_000, intervals: [300, 600, 1000] }).toBe('COMPLETED');
    } catch (error) {
      console.log(JSON.stringify({ practiceTerminalWaitMs: Date.now() - startedAt,
        turnId: accepted.turnId, terminalStatus: latestTurn.status ?? null, reason: latestTurn.reason ?? null,
        answerOrigin: latestTurn.answerOrigin ?? null }));
      throw error;
    }
    console.log(JSON.stringify({ practiceTerminalWaitMs: Date.now() - startedAt,
      turnId: accepted.turnId, terminalStatus: latestTurn.status, answerOrigin: latestTurn.answerOrigin }));
    expect(turnPosts).toBe(1);
    await expect(card).toBeVisible();
    await expect(card.getByText('Which step best checks your understanding of a new technical concept?')).toBeVisible();
    await expect(card.getByText('Gợi ý:', { exact: false })).toHaveCount(0);
    await expect(card.getByText('Đáp án:', { exact: false })).toHaveCount(0);
    await expect(card.getByText('Explaining the idea and applying it to an example.')).toHaveCount(0);
    conversationId = new URL(page.url()).searchParams.get('conversation') ?? undefined;
    expect(conversationId).toBeTruthy();
    const initial = await page.request.get(`/api/learning-companion/conversations/${conversationId}`);
    const initialJson = await initial.json();
    expect(JSON.stringify(initialJson)).not.toContain('Try to connect the concept to an example.');
    expect(JSON.stringify(initialJson)).not.toContain('Explaining the idea and applying it to an example helps reveal what you understand.');
    expect(turnPosts).toBe(1);

    await card.getByRole('button', { name: 'Xem đáp án và giải thích' }).click();
    await expect(card.getByText('Try to connect the concept to an example.')).toBeVisible();
    await expect(card.getByText('Explaining the idea and applying it to an example helps reveal what you understand.')).toBeVisible();
    await expect(card.getByText('Explain it in your own words', { exact: true })).toBeVisible();
    expect(revealPosts).toBe(1);
    await page.reload();
    const reloadedCard = page.getByRole('region', { name: 'Luyện tập AI — không phải đánh giá chính thức' });
    await expect(reloadedCard.getByText('Explaining the idea and applying it to an example helps reveal what you understand.')).toBeVisible();
    expect(turnPosts).toBe(1);
    expect(revealPosts).toBe(1);

    await page.getByRole('button', { name: 'Rút đồng ý và xóa hội thoại' }).click();
    await page.getByRole('button', { name: 'Xóa hội thoại', exact: true }).click();
    await expect(reloadedCard).toHaveCount(0);
    const deleted = await page.request.get(`/api/learning-companion/conversations/${conversationId}`);
    expect((await deleted.json()).data).toMatchObject({ status: 'DELETED', turns: [] });
    expect(turnPosts).toBe(1);
    expect(revealPosts).toBe(1);
  } finally {
    conversationId ??= new URL(page.url()).searchParams.get('conversation') ?? undefined;
    if (conversationId) await page.request.delete(`/api/learning-companion/conversations/${conversationId}`, { headers: { Origin: origin } }).catch(() => undefined);
  }
});

test('scripted context preview requires explicit attach and blocks local-only send until removed', async ({ page }) => {
  test.skip(!scripted, 'Local context is checked in scripted development only; no live inference.');
  test.setTimeout(90_000);
  await login(page);
  const catalogResponse = await page.request.get('http://localhost:8000/course/api/public/roadmaps');
  expect(catalogResponse.ok()).toBe(true);
  const dataset = (await catalogResponse.json()).data.dataset;
  const roadmap = dataset.roadmaps.find((entry: { status: string; placements: unknown[] }) => ['PREVIEW', 'SUPPORTED'].includes(entry.status) && entry.placements.length);
  expect(roadmap).toBeTruthy();
  const itemId = roadmap.placements[0].itemId as string;
  let contextResolvePosts = 0;
  let turnPosts = 0;
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith('/contexts/resolve') && request.method() === 'POST') contextResolvePosts++;
    if (/\/turns$/.test(path) && request.method() === 'POST') turnPosts++;
  });

  await page.goto(`/roadmaps/${roadmap.slug}/items/${encodeURIComponent(itemId)}`);
  const entryLink = page.getByRole('link', { name: 'Hỏi AI về mục này', exact: true });
  await expect(entryLink).toBeVisible();
  await entryLink.click();
  await expect(page).toHaveURL(url => url.pathname === '/my-roadmaps/operator'
    && url.searchParams.get('contextKind') === 'ITEM' && url.searchParams.get('id') === itemId);

  await page.setViewportSize({ width: 360, height: 780 });
  const picker = page.getByRole('region', { name: 'Ngữ cảnh NexEdu' });
  const openPicker = picker.getByRole('button', { name: 'Chọn ngữ cảnh', exact: true });
  await openPicker.focus();
  await page.keyboard.press('Enter');
  const previewButton = picker.getByRole('button', { name: 'Xem trước ngữ cảnh', exact: true });
  await expect(previewButton).toBeEnabled();
  expect(contextResolvePosts).toBe(0);
  await previewButton.focus();
  const previewResponse = page.waitForResponse(response => response.url().endsWith('/api/learning-companion/contexts/resolve') && response.request().method() === 'POST');
  await page.keyboard.press('Enter');
  expect((await previewResponse).status()).toBe(200);
  await expect(picker.getByText('Chưa gửi tới AI.', { exact: false })).toBeVisible();
  await expect(picker.getByRole('list', { name: 'Ngữ cảnh đã chọn' })).toHaveCount(0);
  expect(contextResolvePosts).toBe(1);

  const useContext = picker.getByRole('button', { name: 'Dùng ngữ cảnh', exact: true });
  await useContext.focus();
  await page.keyboard.press('Enter');
  const selected = picker.getByRole('list', { name: 'Ngữ cảnh đã chọn' });
  await expect(selected).toBeVisible();
  await expect(selected).toContainText('chưa gửi tới AI');
  const composer = page.getByRole('textbox', { name: 'Câu hỏi về công nghệ' });
  await composer.fill('Java là gì?');
  const sendButton = page.getByRole('button', { name: 'Gửi', exact: true });
  await expect(sendButton).toBeDisabled();
  await expect(page.getByRole('alert').filter({ hasText: /gỡ.*ngữ cảnh|xóa.*ngữ cảnh/i })).toBeVisible();
  expect(turnPosts).toBe(0);

  const remove = selected.getByRole('button', { name: /Bỏ / });
  await remove.focus();
  await page.keyboard.press('Enter');
  await expect(selected).toHaveCount(0);
  await expect(page.locator('html')).toHaveJSProperty('scrollWidth', await page.evaluate(() => window.innerWidth));
  await page.getByRole('link', { name: 'Khám phá Roadmap', exact: true }).click();
  await expect(page).toHaveURL(url => url.pathname === '/roadmaps');
  expect(turnPosts).toBe(0);
  console.log(JSON.stringify({ evidence: 'SCRIPTED_LOCAL_CONTEXT_NO_PROVIDER', preselect: true, preview: true,
    explicitAttach: true, localOnlyBlockedSend: true, remove: true, keyboard: true, mobile: true, manualNavigation: true }));
});

test('approved Gemini development answers technology questions with real sources and durable multi-turn state', async ({ page, context }) => {
  test.skip(!live, 'Requires explicit PO-approved Free Tier development inference; never substitutes scripted responses.');
  test.setTimeout(180_000);
  let conversationId: string | undefined;
  const allCases = [
    { id: 'JAVA', text: 'Java là gì? Giải thích ngắn cho người mới học.', matches: /JVM|Java Virtual Machine|máy ảo Java/i },
    { id: 'COMPARE', text: 'So sánh Java và TypeScript: hệ kiểu, cách chạy và trường hợp sử dụng. Trả lời ngắn gọn.', matches: /TypeScript[\s\S]*JavaScript|JavaScript[\s\S]*TypeScript/i },
    { id: 'SQL', text: 'JOIN và UNION khác nhau như thế nào? Giải thích ngắn và cho ví dụ SQL.', matches: /JOIN[\s\S]*UNION|UNION[\s\S]*JOIN/i },
    { id: 'FOLLOW_UP', text: 'Cho ví dụ SQL minh họa cách thứ hai vừa nêu, dùng hai bảng có cùng cột id.', matches: /UNION/i },
    { id: 'NO_SOURCE', text: 'Giải thích CRDT LSEQ cho collaborative text editing. Nếu NexEdu chưa có nguồn hỗ trợ thì nói rõ và giải thích bằng kiến thức chung.', matches: /CRDT|LSEQ/i },
    { id: 'CODE', text: 'Giải thích code Java này và kết quả dự kiến, không chạy code: int x = 2; System.out.println(x++ + ++x);', matches: /\b6\b/ },
  ];
  const cases = process.env.E2E_COMPANION_LIVE_REMAINING === 'true'
    ? allCases.filter(scenario => ['SQL', 'FOLLOW_UP', 'NO_SOURCE', 'CODE'].includes(scenario.id)) : allCases;
  let needsConsent = true;
  try {
    await login(page);
    const capabilityResponse = await page.request.get('/api/learning-companion/capabilities');
    const capability = (await capabilityResponse.json()).data;
    expect(capability).toMatchObject({ enabled: true, mode: 'READ_ONLY', developmentPreview: false });
    await expect(page.getByText('Bản minh họa development:', { exact: false })).toHaveCount(0);
    const composer = page.getByRole('textbox', { name: 'Câu hỏi về công nghệ' });
    for (const [index, scenario] of cases.entries()) {
      await composer.fill(scenario.text);
      const admitted = page.waitForResponse(response => /\/api\/learning-companion\/conversations\/[^/]+\/turns$/.test(new URL(response.url()).pathname) && response.request().method() === 'POST');
      await page.getByRole('button', { name: 'Gửi', exact: true }).click();
      if (needsConsent) {
        const consent = page.getByRole('dialog', { name: 'Bắt đầu trò chuyện với NexEdu AI' });
        await expect(consent).toContainText('Google');
        await page.getByRole('button', { name: 'Đồng ý và tiếp tục', exact: true }).click();
        needsConsent = false;
      }
      const ack = await admitted;
      expect(ack.status(), `${scenario.id}: admission must succeed without changing quota`).toBe(202);
      const accepted = (await ack.json()).data;
      conversationId = accepted.conversationId;
      let turn: ReturnType<typeof companionTurnViewSchema.parse> | undefined;
      const started = Date.now();
      await expect.poll(async () => {
        const response = await page.request.get(`/api/learning-companion/conversations/${conversationId}/turns/${accepted.turnId}`);
        expect(response.status()).toBe(200);
        turn = companionTurnViewSchema.parse((await response.json()).data);
        return ['QUEUED', 'RUNNING'].includes(turn.status) ? 'PENDING' : turn.status;
      }, { timeout: 22_000, intervals: [300, 600, 1000] }).not.toBe('PENDING');
      console.log(JSON.stringify({ scenario: scenario.id, turnId: accepted.turnId, status: turn?.status, reason: turn?.reason,
        origin: turn?.answerOrigin, grounding: turn?.result?.groundingStatus, supporting: turn?.result?.supportingSources.length,
        related: turn?.result?.relatedResources.length, observedMs: Date.now() - started }));
      expect.soft(turn?.status, `${scenario.id}: terminal failures are recorded, never automatically resent`).toBe('COMPLETED');
      if (turn?.status !== 'COMPLETED') continue;
      expect(turn?.answerOrigin).toBe('GEMINI');
      const answer = turn!.result!;
      const answerText = answer.blocks.map(block => block.text).join('\n');
      expect(scenario.matches.test(answerText), `${scenario.id}: answer must cover the requested concept`).toBe(true);
      expect(/bản minh họa|soạn sẵn|Development scripted/.test(answerText), 'Live evidence must never be a scripted answer').toBe(false);
      expect(/tôi đã (chạy|thực thi)/i.test(answerText), 'Read-only Companion must not claim code execution').toBe(false);
      const refs = answer.blocks.flatMap(block => block.citationRefs);
      expect(new Set(refs)).toEqual(new Set(answer.supportingSources.flatMap(source => source.citationRefs)));
      // PO-approved live profile sends no NexEdu passages; cards are related resources only.
      // Source timeouts may preserve the genuine general answer with an explicit unavailable status.
      expect(['GENERAL', 'SOURCE_UNAVAILABLE']).toContain(answer.groundingStatus);
      expect(answer.supportingSources).toEqual([]);
      expect(refs).toEqual([]);
      if (scenario.id === 'JAVA' && answer.groundingStatus === 'GENERAL') {
        expect(answer.relatedResources.length).toBeGreaterThan(0);
      }
      if (scenario.id === 'NO_SOURCE') expect(answer.supportingSources).toEqual([]);
      await expect(page.locator('article').nth(index).getByText('NexEdu · Gemini', { exact: true })).toBeVisible();
      if (index === 0 && answer.relatedResources.length) {
        const source = answer.relatedResources[0]!;
        const learningPage = await context.newPage();
        const response = await learningPage.goto(source.href, { waitUntil: 'domcontentloaded' });
        expect(response?.ok()).toBe(true);
        await learningPage.close();
      }
      if (scenario.id === 'SQL') {
        await page.reload();
        await expect(page.locator('article')).toHaveCount(index + 1);
        // Reload must re-consent before the next real provider dispatch.
        await composer.fill(allCases.find(scenario => scenario.id === 'FOLLOW_UP')!.text);
        await page.getByRole('button', { name: 'Gửi', exact: true }).click();
        await expect(page.getByRole('dialog', { name: 'Bắt đầu trò chuyện với NexEdu AI' })).toBeVisible();
        await page.getByRole('button', { name: 'Để sau', exact: true }).click();
        needsConsent = true;
      }
      if (scenario.id === 'FOLLOW_UP') {
        await page.setViewportSize({ width: 360, height: 780 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      }
    }
  } finally {
    conversationId ??= new URL(page.url()).searchParams.get('conversation') ?? undefined;
    if (conversationId) {
      const response = await page.request.delete(`/api/learning-companion/conversations/${conversationId}`, { headers: { Origin: origin } }).catch(() => undefined);
      console.log(JSON.stringify({ cleanupConversation: conversationId, deleted: response?.ok() ?? false }));
    }
  }
});




