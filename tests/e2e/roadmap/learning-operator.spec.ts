import { randomUUID } from 'node:crypto';
import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const origin = process.env.E2E_BASE_URL || 'http://localhost:3000';
test.setTimeout(180_000);
test.use({ trace: 'off', screenshot: 'off', video: 'off' });
test.afterEach(async ({ context }) => {
  for (const page of context.pages()) {
    await page.evaluate(() => document.querySelectorAll<HTMLInputElement>('input[type="password"]').forEach(input => { input.value = ''; })).catch(() => undefined);
  }
});

test('Learning Copilot opens a fresh two-mode workspace at desktop and mobile widths', async ({ page }) => {
  const submitted: string[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (request.method() === 'POST' && /^\/api\/(?:learning-companion|learning-operator)\//u.test(path)) submitted.push(path);
  });
  await login(page);

  for (const [width, height] of [[1440, 900], [768, 1024], [390, 844], [320, 844]]) {
    await page.setViewportSize({ width: width!, height: height! });
    await expect(page.locator('#workspace-composer')).toBeVisible();
    await expect(page.getByText('Hỏi đáp', { exact: true })).toBeVisible();
    await expect(page.getByText('Tạo & Sửa lộ trình', { exact: true })).toBeVisible();
    await expect(page).toHaveURL(url => url.pathname === '/my-roadmaps/operator' && !url.search);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }

  expect(submitted).toEqual([]);
});

test('a learner can open both composers in the bound PO session without submitting', async ({ page }) => {
  test.skip(process.env.E2E_AGENT_V1_PO_PREFLIGHT !== 'true', 'Requires a bound PO session. This check sends no prompt.');
  await login(page);
  const companion = await page.request.get('/api/learning-companion/capabilities');
  expect(companion.status()).toBe(200);
  expect((await companion.json()).data).toMatchObject({ enabled: true, mode: 'READ_ONLY' });
  await expect(page.getByRole('textbox', { name: 'Câu hỏi về công nghệ' })).toBeEditable();
  await page.goto('/my-roadmaps/operator?view=tasks');
  const operator = await page.request.get('/api/learning-operator/capabilities');
  expect(operator.status()).toBe(200);
  expect((await operator.json()).data).toMatchObject({ enabled: true, allowApply: false, model: 'gemini-3.5-flash-lite' });
  await expect(page.locator('#operator-composer')).toBeEditable();
});

test('Agent workspace drafts survive reload and explicit handoff without provider or Owner calls', async ({ page, context }) => {
  test.skip(process.env.E2E_AGENT_WORKSPACE_DRAFTS !== 'true', 'Requires the normal Development stack and a dedicated actor with empty workspace drafts.');
  test.setTimeout(90_000);
  const runTag = `draft-${randomUUID()}`;
  const ownedDraftIds = new Map<string, string>();
  const prohibitedPosts: string[] = [];
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.name));
  page.on('request', request => {
    const url = new URL(request.url());
    if (request.method() !== 'POST') return;
    if (url.pathname === '/api/learning-operator/tasks' || url.pathname.includes('/api/learning-operator/tasks/')
      || url.pathname === '/api/learning-companion/conversations' || url.pathname.includes('/turns')
      || url.pathname.startsWith('/api/my-roadmaps/')) prohibitedPosts.push(`${request.method()} ${url.pathname}`);
  });

  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await login(page);
    const [companionBefore, operatorBefore, companionCaps, operatorCaps] = await Promise.all([
      page.request.get('/api/agent-workspace/drafts/companion'), page.request.get('/api/agent-workspace/drafts/operator'),
      page.request.get('/api/learning-companion/capabilities'), page.request.get('/api/learning-operator/capabilities'),
    ]);
    for (const result of [companionBefore, operatorBefore, companionCaps, operatorCaps]) expect(result.status()).toBe(200);
    const companionDraft = (await companionBefore.json()).data;
    const operatorDraft = (await operatorBefore.json()).data;
    test.skip(!!companionDraft?.content || !!operatorDraft?.content, 'The dedicated actor already has draft content.');
    expect((await companionCaps.json()).data.enabled).toBe(false);
    const operatorCapability = (await operatorCaps.json()).data;
    expect(operatorCapability.allowApply).toBe(false);
    test.skip(operatorCapability.providerEnabled, 'Requires inference dispatch to be OFF.');

    await page.goto('/my-roadmaps/operator?mode=COMPANION');
    const question = `Draft ${runTag}: explain what a database index does.`;
    await expect(page.getByText('Đã lưu bản nháp trong NexEdu', { exact: true })).toBeVisible();
    const companionSave = page.waitForResponse(response => response.request().method() === 'POST'
      && new URL(response.url()).pathname === '/api/agent-workspace/drafts/companion', { timeout: 12_000 });
    const composer = page.getByRole('textbox', { name: 'Câu hỏi về công nghệ' });
    await expect(composer).toBeEditable();
    await composer.pressSequentially(question);
    await expect(composer).toHaveValue(question);
    const companionAck = await companionSave.catch(async () => {
      const statuses = await page.getByRole('status').allTextContents();
      throw new Error(`Workspace save ACK missing; statuses=${JSON.stringify(statuses)}; pageErrors=${JSON.stringify(pageErrors)}`);
    });
    expect(companionAck.status()).toBe(200);
    await expect(page.getByText('Đã lưu bản nháp trong NexEdu', { exact: true })).toBeVisible({ timeout: 10_000 });
    const savedCompanion = await page.request.get('/api/agent-workspace/drafts/companion');
    const savedCompanionView = (await savedCompanion.json()).data;
    expect(savedCompanionView.content).toMatchObject({ mode: 'COMPANION', text: question });
    ownedDraftIds.set('companion', savedCompanionView.id);

    await page.reload();
    await expect(page.getByRole('textbox', { name: 'Câu hỏi về công nghệ' })).toHaveValue(question, { timeout: 15_000 });
    await page.getByRole('button', { name: 'Chuyển mục tiêu sang Lập lộ trình' }).click();
    await page.getByLabel('Mục tiêu học tập').fill(`Handoff ${runTag}: learn SQL fundamentals.`);
    const catalogResponse = await page.request.get('http://localhost:8000/course/api/public/roadmaps');
    expect(catalogResponse.status()).toBe(200);
    const skill = (await catalogResponse.json()).data.dataset.roadmaps.find((roadmap: { id: string; kind: string; status: string }) =>
      roadmap.id === 'roadmap.sql' && roadmap.kind === 'SKILL_BASED' && ['PREVIEW', 'SUPPORTED'].includes(roadmap.status));
    expect(skill).toBeDefined();
    await page.getByRole('dialog').getByRole('checkbox', { name: `${skill.title} ${skill.id}`, exact: true }).check();
    const handoffButton = page.getByRole('button', { name: 'Lưu bản nháp và chuyển' });
    const activeIndex = await page.request.get('/api/learning-operator/tasks?active=true');
    expect(activeIndex.status()).toBe(200);
    const liveTask = (await activeIndex.json()).data.items.find((task: { status: string; expiresAt: string }) =>
      Date.parse(task.expiresAt) > Date.now() && ['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'].includes(task.status));
    if (liveTask) {
      await expect(page.getByRole('link', { name: 'Tiếp tục yêu cầu đang có' })).toHaveAttribute('href',
        `/my-roadmaps/operator?view=tasks&task=${liveTask.taskId}`);
      await expect(handoffButton).toBeDisabled();
      await expect(page.getByLabel('Mục tiêu học tập')).toHaveValue(`Handoff ${runTag}: learn SQL fundamentals.`);
      expect(prohibitedPosts).toEqual([]);
      return;
    }
    await handoffButton.click({ timeout: 15_000 });
    await page.waitForURL(url => url.searchParams.get('mode') === 'OPERATOR');
    const savedOperator = await page.request.get('/api/agent-workspace/drafts/operator');
    const savedOperatorView = (await savedOperator.json()).data;
    expect(savedOperatorView.content).toMatchObject({ mode: 'OPERATOR', text: `Handoff ${runTag}: learn SQL fundamentals.`, selectedSkillRoadmapIds: [skill.id] });
    ownedDraftIds.set('operator', savedOperatorView.id);

    await page.reload();
    await expect(page.locator('#operator-composer')).toHaveValue(`Handoff ${runTag}: learn SQL fundamentals.`, { timeout: 15_000 });
    const restoredOperator = await page.request.get('/api/agent-workspace/drafts/operator');
    expect((await restoredOperator.json()).data.content).toEqual(savedOperatorView.content);

    const concurrent = await context.newPage();
    await concurrent.setViewportSize({ width: 390, height: 844 });
    await concurrent.goto('/my-roadmaps/operator?mode=OPERATOR');
    await expect(concurrent.locator('#operator-composer')).toHaveValue(`Handoff ${runTag}: learn SQL fundamentals.`, { timeout: 15_000 });
    expect(await concurrent.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    const [writeA, writeB] = await Promise.all([
      page.request.post('/api/agent-workspace/drafts/operator', { headers: { Origin: origin }, data: {
        expectedDraftId: savedOperatorView.id, expectedRevision: savedOperatorView.revision, requestId: randomUUID(),
        content: { ...savedOperatorView.content, text: `Concurrent A ${runTag}` },
      } }),
      concurrent.request.post('/api/agent-workspace/drafts/operator', { headers: { Origin: origin }, data: {
        expectedDraftId: savedOperatorView.id, expectedRevision: savedOperatorView.revision, requestId: randomUUID(),
        content: { ...savedOperatorView.content, text: `Concurrent B ${runTag}` },
      } }),
    ]);
    expect([writeA.status(), writeB.status()].sort()).toEqual([200, 409]);
    const currentDraft = await page.request.get('/api/agent-workspace/drafts/operator');
    const currentView = (await currentDraft.json()).data;
    expect([`Concurrent A ${runTag}`, `Concurrent B ${runTag}`]).toContain(currentView.content.text);
    expect(currentView.id).toBe(savedOperatorView.id);
    await concurrent.close();
    expect(prohibitedPosts).toEqual([]);
  } finally {
    for (const mode of ['companion', 'operator']) {
      const id = ownedDraftIds.get(mode);
      if (!id) continue;
      const latestResponse = await page.request.get(`/api/agent-workspace/drafts/${mode}`).catch(() => null);
      if (!latestResponse?.ok()) continue;
      const latest = (await latestResponse.json()).data;
      if (latest?.id !== id || !latest.content) continue;
      await page.request.delete(`/api/agent-workspace/drafts/${mode}`, { headers: { Origin: origin }, data: {
        expectedDraftId: latest.id, expectedRevision: latest.revision, requestId: randomUUID(),
      } });
    }
  }
});

test('deep-link navigation preserves existing DB workspace drafts without autosave clobber', async ({ page }) => {
  test.skip(process.env.E2E_AGENT_DEEP_LINK_DRAFT !== 'true', 'Requires provider-off Development stack and clean actor drafts.');
  test.setTimeout(90_000);
  const actorEmail = process.env.E2E_AGENT_DRAFT_OWNER_EMAIL || process.env.E2E_STUDENT_FREE_EMAIL!;
  const ownedDraftIds = new Map<string, string>();
  const unexpectedAutosaves: string[] = [];
  const pageErrors: string[] = [];
  page.on('pageerror', err => pageErrors.push(err.message));

  try {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${origin}/login?returnTo=${encodeURIComponent('/my-roadmaps/operator')}`);
    await page.getByLabel('Email', { exact: true }).fill(actorEmail);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/my-roadmaps/operator', { waitUntil: 'domcontentloaded' });

    const [compBefore, opBefore] = await Promise.all([
      (await page.request.get('/api/agent-workspace/drafts/companion')).json(),
      (await page.request.get('/api/agent-workspace/drafts/operator')).json(),
    ]);
    test.skip(!!compBefore.data?.content || !!opBefore.data?.content, 'Dedicated actor already has draft content.');

    const compText = `Draft A companion ${randomUUID()}`;
    const opText = `Draft A operator ${randomUUID()}`;
    const savedComp = await page.request.post('/api/agent-workspace/drafts/companion', {
      headers: { Origin: origin },
      data: {
        expectedDraftId: compBefore.data?.id ?? null,
        expectedRevision: compBefore.data?.revision ?? 0,
        requestId: randomUUID(),
        content: { mode: 'COMPANION', text: compText },
      },
    });
    expect(savedComp.status()).toBe(200);
    ownedDraftIds.set('companion', (await savedComp.json()).data.id);

    const savedOp = await page.request.post('/api/agent-workspace/drafts/operator', {
      headers: { Origin: origin },
      data: {
        expectedDraftId: opBefore.data?.id ?? null,
        expectedRevision: opBefore.data?.revision ?? 0,
        requestId: randomUUID(),
        content: { mode: 'OPERATOR', text: opText },
      },
    });
    expect(savedOp.status()).toBe(200);
    ownedDraftIds.set('operator', (await savedOp.json()).data.id);

    let captureAutosaves = true;
    page.on('request', req => {
      if (!captureAutosaves || req.method() !== 'POST') return;
      const pathname = new URL(req.url()).pathname;
      if (pathname.startsWith('/api/agent-workspace/drafts/')) unexpectedAutosaves.push(pathname);
    });

    await page.goto(`/my-roadmaps/operator?conversation=${randomUUID()}`);
    await page.waitForTimeout(900);
    await page.goto(`/my-roadmaps/operator?view=tasks&task=${randomUUID()}`);
    await page.waitForTimeout(900);
    expect(unexpectedAutosaves).toEqual([]);

    const [compAfterDeepLink, opAfterDeepLink] = await Promise.all([
      (await page.request.get('/api/agent-workspace/drafts/companion')).json(),
      (await page.request.get('/api/agent-workspace/drafts/operator')).json(),
    ]);
    expect(compAfterDeepLink.data?.content).toMatchObject({ mode: 'COMPANION', text: compText });
    expect(opAfterDeepLink.data?.content).toMatchObject({ mode: 'OPERATOR', text: opText });

    // Mobile deep-link navigation keeps drafts isolated and viewport overflow-free.
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/my-roadmaps/operator');
    await page.waitForTimeout(700);
    expect(unexpectedAutosaves).toEqual([]);
    await expect(page.locator('#workspace-composer')).toHaveValue(compText, { timeout: 15_000 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

    // Explicit edit still saves cleanly.
    captureAutosaves = false;
    const editedText = `Edited after deep link ${randomUUID()}`;
    const savePromise = page.waitForResponse(res => res.request().method() === 'POST'
      && new URL(res.url()).pathname === '/api/agent-workspace/drafts/companion' && res.status() === 200, { timeout: 12_000 });
    await page.locator('#workspace-composer').fill(editedText);
    await savePromise;
    const compAfterEdit = await (await page.request.get('/api/agent-workspace/drafts/companion')).json();
    expect(compAfterEdit.data?.content?.text).toBe(editedText);
    expect(pageErrors).toEqual([]);
  } finally {
    for (const mode of ['companion', 'operator']) {
      const id = ownedDraftIds.get(mode);
      if (!id) continue;
      const latestResponse = await page.request.get(`/api/agent-workspace/drafts/${mode}`).catch(() => null);
      if (!latestResponse?.ok()) continue;
      const latest = (await latestResponse.json()).data;
      if (latest?.id !== id || !latest.content) continue;
      await page.request.delete(`/api/agent-workspace/drafts/${mode}`, { headers: { Origin: origin }, data: {
        expectedDraftId: latest.id, expectedRevision: latest.revision, requestId: randomUUID(),
      } });
    }
  }
});

async function login(page: Page) {
  await page.goto(`${origin}/login?returnTo=${encodeURIComponent('/my-roadmaps/operator')}`);
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/my-roadmaps/operator', { waitUntil: 'domcontentloaded' });
}

test('applies the exact approved CREATE proposal and reads back its roadmap', async ({ page }) => {
  const taskId = process.env.E2E_EXACT_AGENT_CREATE_TASK;
  test.skip(!taskId, 'Requires an active operation-specific CREATE grant and an existing draft fixture.');
  const scopedTaskId = taskId!;
  expect(scopedTaskId).toMatch(/^[0-9a-f-]{36}$/iu);
  await login(page);
  await page.goto(`${origin}/my-roadmaps/operator?view=tasks&task=${scopedTaskId}`);
  const before = await getOperatorTask(page, scopedTaskId);
  if (process.env.E2E_AGENT_V1_READBACK_ONLY === 'true') expect(before.status).toBe('COMPLETED');
  if (process.env.E2E_EXACT_AGENT_CREATE_TASK_REVISION) {
    const grant = JSON.parse(process.env.NEXEDU_AGENT_OWNER_CREATE_GRANT_JSON ?? 'null');
    expect(grant.taskId).toBe(scopedTaskId);
    expect(Date.now()).toBeLessThan(Date.parse(grant.expiresAt));
    expect(before).toMatchObject({ status: 'WAITING_CONFIRMATION', revision: Number(process.env.E2E_EXACT_AGENT_CREATE_TASK_REVISION),
      proposal: { revision: grant.proposalRevision, operationId: grant.operationId, recipeHash: grant.recipeHash, effectiveHash: grant.effectiveHash } });
  }
  if (before.status === 'WAITING_CONFIRMATION') {
    expect(before.proposal.skillRoadmapIds.length).toBeGreaterThan(0);
    expect(before.proposal.document.placements.length).toBeGreaterThan(0);
    const confirm = page.getByRole('button', { name: 'Xác nhận và lưu lộ trình', exact: true });
    await expect(confirm).toBeEnabled({ timeout: 25_000 });
    const response = page.waitForResponse(result => result.url().endsWith(`/api/learning-operator/tasks/${scopedTaskId}/confirm`)
      && result.request().method() === 'POST');
    await confirm.click();
    await page.getByRole('dialog').getByRole('button', { name: /Xác nhận/ }).click();
    expect((await response).status()).toBe(202);
  } else {
    expect(['APPLY_QUEUED', 'VERIFYING', 'COMPLETED']).toContain(before.status);
  }
  const after = await waitForOperatorTask(page, scopedTaskId, ['COMPLETED', 'FAILED', 'PARTIAL', 'UNKNOWN']);
  expect(after.status).toBe('COMPLETED');
  const planId = after.outcome.planId as string;
  expect(planId).toMatch(/^[0-9a-f-]{36}$/iu);
  const readback = await page.request.get(`/api/my-roadmaps/${planId}`);
  expect(readback.status()).toBe(200);
  const plan = (await readback.json()).data;
  expect(plan).toMatchObject({ id: planId, revision: 1 });
  if (before.proposal?.document) {
    expect(plan.title).toBe(before.proposal.title);
    expect(plan.document.placements.map(({ ref }: { ref: unknown }) => ref))
      .toEqual(before.proposal.document.placements.map(({ ref }: { ref: unknown }) => ref));
  }
  const savedRoadmap = page.getByRole('link', { name: 'Mở My Roadmap', exact: true })
    .and(page.locator(`a[href="/my-roadmaps/${planId}"]`));
  await expect(savedRoadmap).toBeVisible({ timeout: 15_000 });
  await savedRoadmap.click();
  await page.waitForURL(url => url.pathname === `/my-roadmaps/${planId}`);
  await page.reload();
  await expect(page.getByText(plan.title, { exact: true }).first()).toBeVisible();
});

test('qualification CHECK admits and reads back only the exact Operator task', async ({ page }) => {
  test.skip(process.env.E2E_QUALIFICATION_OPERATOR_CHECK !== 'true', 'Explicit bounded CHECK manifest; provider dispatch is disabled.');
  test.setTimeout(90_000);
  const manifest = JSON.parse(process.env.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON ?? 'null');
  expect(manifest).toMatchObject({ version: 1, mode: 'CHECK' });
  expect(typeof manifest.actorId).toBe('string');
  expect(manifest.actorId.length).toBeGreaterThan(0);
  expect(manifest.requestIds.operator).toMatch(/^[0-9a-f-]{36}$/i);

  await login(page);
  await page.context().setExtraHTTPHeaders({ origin });
  const headers = { Origin: origin, 'x-expected-user-id': manifest.actorId };
  const capabilitiesResponse = await page.request.get('/api/learning-operator/capabilities', { headers });
  expect(capabilitiesResponse.status()).toBe(200);
  const capabilities = (await capabilitiesResponse.json()).data;
  expect(capabilities.enabled).toBe(true);
  const input = { requestId: manifest.requestIds.operator, kind: 'GOAL_TO_SKILLS',
    goal: 'Learn the fundamentals of SQL.', consent: { accepted: true,
      termsVersion: capabilities.termsVersion, profileVersion: capabilities.profileVersion } };
  const admitted = await page.request.post('/api/learning-operator/tasks', { headers, data: input });
  expect(admitted.status()).toBe(202);
  const taskId = (await admitted.json()).data.taskId as string;
  expect(taskId).toMatch(/^[0-9a-f-]{36}$/i);
  if (manifest.resources?.taskId) expect(taskId).toBe(manifest.resources.taskId);

  const [readback, foreign, listing, requestReadback] = await Promise.all([
    page.request.get(`/api/learning-operator/tasks/${taskId}`, { headers }),
    page.request.get(`/api/learning-operator/tasks/${randomUUID()}`, { headers }),
    page.request.get('/api/learning-operator/tasks', { headers }),
    page.request.get(`/api/learning-operator/tasks?requestId=${encodeURIComponent(manifest.requestIds.operator)}`, { headers }),
  ]);
  expect(readback.status()).toBe(200);
  const task = (await readback.json()).data;
  expect(task.taskId).toBe(taskId);
  expect(['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION']).toContain(task.status);
  expect(foreign.status()).toBe(403);
  expect(listing.status()).toBe(400);
  expect(requestReadback.status()).toBe(200);
  expect((await requestReadback.json()).data.taskId).toBe(taskId);
  const confirmation = await page.request.post(`/api/learning-operator/tasks/${taskId}/confirm`, { headers,
    data: { requestId: manifest.requestIds.operator, expectedTaskRevision: task.revision, operationId: randomUUID(),
      proposalRevision: 1, recipeHash: 'a'.repeat(64), effectiveHash: 'b'.repeat(64) } });
  expect(confirmation.status()).toBe(403);
  console.log(JSON.stringify({ gate: 'operator-qualification-check', taskId, status: task.status,
    providerDispatchAuthorized: false, ownerConfirmations: 0 }));
});

async function composeGoal(page: Page, goal = 'Learn SQL') {
  await page.locator('#operator-composer').fill(goal);
  await page.getByRole('checkbox').check();
}

async function getOperatorTask(page: Page, taskId: string) {
  const response = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
  expect(response.status()).toBe(200);
  return (await response.json()).data;
}

async function waitForOperatorTask(page: Page, taskId: string, statuses: string[], timeout = 90_000) {
  let task: any;
  await expect.poll(async () => {
    task = await getOperatorTask(page, taskId);
    return statuses.includes(task.status) ? task.status : 'PENDING';
  }, { timeout, intervals: [500, 1000, 2000] }).not.toBe('PENDING');
  return task;
}

async function sendChatMessage(page: Page, taskId: string, text: string) {
  await page.locator('#operator-message').fill(text);
  const sent = page.waitForResponse(response => response.url().endsWith(`/api/learning-operator/tasks/${taskId}/messages`)
    && response.request().method() === 'POST');
  await page.getByRole('form', { name: 'Gửi tin nhắn cho Trợ lý AI' }).locator('button[type="submit"]').click();
  const response = await sent;
  expect(response.status()).toBe(202);
  return (await response.json()).data;
}

async function archiveCreatedPlan(page: Page, sourceTaskId: string) {
  const started = await page.request.post('/api/learning-operator/tasks', {
    headers: { Origin: origin },
    data: { requestId: randomUUID(), kind: 'ARCHIVE_CREATED_PLAN', sourceTaskId },
  });
  expect(started.status()).toBe(202);
  const archiveTaskId = (await started.json()).data.taskId as string;
  const task = await waitForOperatorTask(page, archiveTaskId, ['WAITING_CONFIRMATION']);
  expect(task.proposal.archive?.planId).toBeTruthy();
  const confirmed = await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(archiveTaskId)}/confirm`, {
    headers: { Origin: origin },
    data: { requestId: randomUUID(), expectedTaskRevision: task.revision, operationId: task.proposal.operationId,
      proposalRevision: task.proposal.revision, recipeHash: task.proposal.recipeHash, effectiveHash: task.proposal.effectiveHash },
  });
  expect(confirmed.status()).toBe(202);
  await waitForOperatorTask(page, archiveTaskId, ['COMPLETED']);
}

test('G3 live Operator admission is idempotent and reaches a persisted checkpoint', async ({ page }) => {
  test.skip(process.env.E2E_G3_OPERATOR_LIVE !== 'true', 'One bounded real-provider Operator request; no confirmation or owner write.');
  test.setTimeout(180_000);
  let taskId: string | undefined;
  try {
    await login(page);
    const capabilitiesResponse = await page.request.get('/api/learning-operator/capabilities');
    expect(capabilitiesResponse.status()).toBe(200);
    const capabilities = (await capabilitiesResponse.json()).data;
    expect(capabilities.providerEnabled).toBe(true);
    expect(capabilities.provider).toBe('gemini');
    const request = { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS',
      goal: 'I am new to programming. Help me choose a first skill to study.',
      consent: { accepted: true, termsVersion: capabilities.termsVersion, profileVersion: capabilities.profileVersion } };
    const started = await page.request.post('/api/learning-operator/tasks', { headers: { Origin: origin }, data: request });
    expect(started.status()).toBe(202);
    taskId = (await started.json()).data.taskId as string;
    const duplicate = await page.request.post('/api/learning-operator/tasks', { headers: { Origin: origin }, data: request });
    expect(duplicate.status()).toBe(202);
    expect((await duplicate.json()).data.taskId).toBe(taskId);
    const task = await waitForOperatorTask(page, taskId, ['WAITING_INPUT', 'WAITING_CONFIRMATION', 'PARTIAL', 'FAILED'], 120_000);
    console.log(JSON.stringify({ evidence: 'G3_OPERATOR_LIVE', taskId, status: task.status,
      executionMode: task.executionMode, decisions: task.counters?.decisions, tools: task.counters?.tools }));
    expect(task.status).toMatch(/^(WAITING_INPUT|WAITING_CONFIRMATION)$/u);
    expect(task.executionMode).toBe('OPERATOR');
    expect(task.counters.decisions + task.counters.tools).toBeGreaterThan(0);
  } finally {
    if (taskId) {
      const current = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
      if (current.ok()) {
        const task = (await current.json()).data;
        if (['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(task.status)) {
          await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, {
            headers: { Origin: origin }, data: { requestId: randomUUID(), expectedTaskRevision: task.revision },
          });
        }
      }
    }
  }
});

test('proposal correction to confirmed roadmap uses owner readback and preserves the task receipt', async ({ page, browser }) => {
  const taskCandidate = randomUUID();
  let taskId: string | undefined;
  let archiveTaskId: string | undefined;
  let planId: string | undefined;
  let proposedTitle: string | undefined;
  let confirmBody: Record<string, unknown> | undefined;
  const confirmRequests: string[] = [];

  try {
    await page.goto(`${origin}/my-roadmaps/operator?task=${taskCandidate}`);
    await expect(page.getByRole('heading', { name: 'Cần đăng nhập' })).toBeVisible();

    await login(page);
    const capabilitiesResponse = await page.request.get('/api/learning-operator/capabilities');
    expect(capabilitiesResponse.status()).toBe(200);
    const capabilities = (await capabilitiesResponse.json()).data;
    const catalogResponse = await page.request.get('http://localhost:8000/course/api/public/roadmaps');
    expect(catalogResponse.status()).toBe(200);
    const catalog = (await catalogResponse.json()).data.dataset;
    const alternateSkill = catalog.roadmaps.find((roadmap: { id: string; kind: string; status: string }) => roadmap.kind === 'SKILL_BASED' && ['PREVIEW', 'SUPPORTED'].includes(roadmap.status) && !['roadmap.sql', 'roadmap.python', 'roadmap.java'].includes(roadmap.id));
    expect(alternateSkill, 'the published Catalog needs a Skill beyond the old Java/SQL/Python fixture for proposal correction').toBeDefined();

    await expect(page.getByRole('heading', { name: 'Cùng xây dựng lộ trình học' })).toBeVisible();
    const initialAccessibility = await new AxeBuilder({ page }).include('main').analyze();
    expect(initialAccessibility.violations.filter(issue => issue.impact === 'critical' || issue.impact === 'serious')).toEqual([]);
    const forgedOrigin = await page.request.post('/api/learning-operator/tasks', {
      headers: { Origin: 'https://attacker.invalid' },
      data: { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: 'Learn SQL', consent: { accepted: true } },
    });
    expect(forgedOrigin.status()).toBe(403);

    await composeGoal(page);

    const started = page.waitForResponse(response => response.url().endsWith('/api/learning-operator/tasks') && response.request().method() === 'POST');
    await page.locator('form:has(#operator-composer) button[type="submit"]').click();
    const startResponse = await started;
    expect(startResponse.status()).toBe(202);
    const createdTaskId: string = (await startResponse.json()).data.taskId;
    taskId = createdTaskId;
    expect(createdTaskId).toBeTruthy();

    await page.waitForURL(url => url.pathname === '/my-roadmaps/operator' && Boolean(url.searchParams.get('task')));
    await expect(page.getByRole('heading', { name: 'Xem trước đề xuất' })).toBeVisible({ timeout: 90_000 });
    await page.locator('details').filter({ hasText: 'Chỉnh sửa thủ công (tùy chọn)' }).locator('summary').click();
    await expect(page.getByRole('button', { name: /Bỏ chọn SQL/ })).toBeVisible();
    await page.getByRole('button', { name: /Bỏ chọn SQL/ }).click();
    await page.getByLabel('Tìm Skill để bổ sung hoặc thay thế').fill(alternateSkill.title);
    const results = page.getByRole('list', { name: 'Kết quả Skill công khai' });
    const alternative = results.getByRole('checkbox', { name: alternateSkill.title, exact: true });
    await expect(alternative).toBeVisible();
    await alternative.check();
    await expect(alternative).toBeChecked();
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    }
    await alternative.focus();
    await page.keyboard.press('Space');
    await expect(alternative).not.toBeChecked();
    await page.keyboard.press('Space');
    await expect(alternative).toBeChecked();
    await page.setViewportSize({ width: 1280, height: 900 });
    const uniqueTitle = `Operator development ${createdTaskId.slice(0, 8)}`;
    await page.locator('#operator-title').fill(uniqueTitle);
    const liveTaskPoll = page.waitForResponse(response => response.url().endsWith(`/api/learning-operator/tasks/${createdTaskId}`) && response.request().method() === 'GET');
    await page.getByRole('button', { name: 'Kiểm tra trạng thái' }).click();
    await liveTaskPoll;
    await expect(page.locator('#operator-title')).toHaveValue(uniqueTitle);
    const originalProposalResponse = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(createdTaskId)}`);
    expect(originalProposalResponse.status()).toBe(200);
    const originalProposal = (await originalProposalResponse.json()).data.proposal;
    const proposalBodies: Record<string, unknown>[] = [];
    await page.route(`**/api/learning-operator/tasks/${createdTaskId}/proposal`, async route => {
      proposalBodies.push(route.request().postDataJSON());
      if (proposalBodies.length === 1) await route.abort('failed');
      else await route.continue();
    });
    const firstProposalFailed = page.waitForEvent('requestfailed', request => request.url().includes(`/api/learning-operator/tasks/${createdTaskId}/proposal`));
    await page.getByRole('button', { name: 'Cập nhật bản xem trước' }).click();
    await firstProposalFailed;
    await expect(page.getByRole('alert').filter({ hasText: 'Kết nối bị gián đoạn' })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Xem trước đề xuất' })).toBeVisible();
    await expect(page.locator('#operator-title')).toHaveValue(uniqueTitle);
    await expect(alternative).toBeChecked();
    const unchangedProposalResponse = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(createdTaskId)}`);
    expect(unchangedProposalResponse.status()).toBe(200);
    expect((await unchangedProposalResponse.json()).data.proposal).toMatchObject({ revision: originalProposal.revision, title: originalProposal.title });
    const retryRevised = page.waitForResponse(response => response.url().includes(`/api/learning-operator/tasks/${createdTaskId}/proposal`) && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Thử lại cùng yêu cầu' }).click();
    expect((await retryRevised).status()).toBe(202);
    expect(proposalBodies).toHaveLength(2);
    expect(proposalBodies[1]).toEqual(proposalBodies[0]);
    await expect.poll(async () => {
      const revisedTaskReadback = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(createdTaskId)}`);
      expect(revisedTaskReadback.status()).toBe(200);
      return (await revisedTaskReadback.json()).data.proposal;
    }, { timeout: 30_000 }).toMatchObject({ title: uniqueTitle, skillRoadmapIds: [alternateSkill.id] });
    const revisedEditor = page.locator('details').filter({ hasText: 'Chỉnh sửa thủ công (tùy chọn)' });
    if (await revisedEditor.getAttribute('open') === null) await revisedEditor.locator('summary').click();
    await expect(page.getByRole('button', { name: `Bỏ chọn ${alternateSkill.title}` })).toBeVisible();
    const previewAccessibility = await new AxeBuilder({ page }).include('main').analyze();
    expect(previewAccessibility.violations.filter(issue => issue.impact === 'critical' || issue.impact === 'serious')).toEqual([]);

    const storedOperatorMetadata = await page.evaluate(() => Object.entries(sessionStorage)
      .filter(([key]) => key.startsWith('nexedu-learning-operator:')));
    expect(JSON.stringify(storedOperatorMetadata)).toContain(createdTaskId);
    expect(JSON.stringify(storedOperatorMetadata)).not.toContain('Learn SQL');
    await page.goto('/my-roadmaps/operator');
    await page.waitForURL(url => url.pathname === '/my-roadmaps/operator' && url.searchParams.get('task') === createdTaskId);
    await expect(page.getByRole('heading', { name: 'Xem trước đề xuất' })).toBeVisible();
    await page.locator('details').filter({ hasText: 'Chỉnh sửa thủ công (tùy chọn)' }).locator('summary').click();
    await expect(page.getByRole('button', { name: `Bỏ chọn ${alternateSkill.title}` })).toBeVisible();
    proposedTitle = await page.getByLabel('Tên lộ trình').inputValue();
    let confirmationRejected = false;
    const confirmationPath = '**/api/learning-operator/tasks/' + createdTaskId + '/confirm';
    await page.route(confirmationPath, async route => {
      if (confirmationRejected) return route.continue();
      confirmationRejected = true;
      return route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({
        success: false, code: 409, message: 'Proposal changed.', data: { reason: 'STALE_PROPOSAL' }, trace_id: 'e2e-stale-proposal',
      }) });
    });
    const confirmButton = page.getByRole('button', { name: /^X.*l.*tr/ });
    const updateButton = page.getByRole('button', { name: /^C.*b.*xem.*tr/ });
    const rejectedConfirmation = page.waitForResponse(response => response.url().includes('/api/learning-operator/tasks/' + createdTaskId + '/confirm')
      && response.request().method() === 'POST' && response.status() === 409, { timeout: 15_000 });
    await expect(confirmButton).toBeEnabled();
    await confirmButton.click();
    await page.getByRole('dialog').getByRole('button', { name: /Xác nhận/ }).click();
    await rejectedConfirmation;
    await expect.poll(async () => (await page.getByRole('alert').allTextContents()).some(text => text.trim().length > 0)).toBe(true);
    const rejectedTaskResponse = await page.request.get('/api/learning-operator/tasks/' + encodeURIComponent(createdTaskId));
    expect(rejectedTaskResponse.status()).toBe(200);
    expect((await rejectedTaskResponse.json()).data).toMatchObject({ status: 'WAITING_CONFIRMATION' });
    const revisedTitle = String(proposedTitle) + ' revised';
    await page.locator('#operator-title').fill(revisedTitle);
    const retriedProposal = page.waitForResponse(response => response.url().includes('/api/learning-operator/tasks/' + createdTaskId + '/proposal')
      && response.request().method() === 'POST' && response.status() === 202);
    await updateButton.click();
    expect((await retriedProposal).status()).toBe(202);
    expect(proposalBodies).toHaveLength(3);
    await expect.poll(async () => {
      const response = await page.request.get('/api/learning-operator/tasks/' + encodeURIComponent(createdTaskId));
      if (!response.ok()) return null;
      const data = (await response.json()).data;
      return data.status === 'WAITING_CONFIRMATION' ? data.proposal?.title ?? null : null;
    }, { timeout: 30_000 }).toBe(revisedTitle);
    proposedTitle = revisedTitle;
    await page.unroute(confirmationPath);
    page.on('request', request => {
      if (request.url().includes(`/api/learning-operator/tasks/${createdTaskId}/confirm`) && request.method() === 'POST') {
        confirmBody = request.postDataJSON();
        confirmRequests.push(request.url());
      }
    });
    await confirmButton.click();
    await page.getByRole('dialog').getByRole('button', { name: /Xác nhận/ }).dblclick();

    await expect(page.getByRole('link', { name: 'Mở lộ trình' })).toBeVisible({ timeout: 90_000 });
    expect(confirmRequests).toHaveLength(1);
    planId = new URL(await page.getByRole('link', { name: 'Mở lộ trình' }).getAttribute('href')!, origin).pathname.split('/').at(-1);
    expect(planId).toBeTruthy();
    const ownerReadback = await page.request.get(`/api/my-roadmaps/${encodeURIComponent(planId!)}`);
    expect(ownerReadback.status()).toBe(200);
    expect((await ownerReadback.json()).data).toMatchObject({ id: planId, title: proposedTitle });
    const receiptReadback = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(createdTaskId)}`);
    expect(receiptReadback.status()).toBe(200);
    const receipt = (await receiptReadback.json()).data;
    expect(receipt).toMatchObject({ status: 'COMPLETED', outcome: { planId } });
    console.info('Operator browser owner readback', { taskId: createdTaskId, planId, executionMode: receipt.executionMode });

    const otherActorContext = await browser.newContext();
    try {
      const otherActor = await otherActorContext.newPage();
      await otherActor.goto(`${origin}/login?returnTo=${encodeURIComponent(`/my-roadmaps/operator?task=${createdTaskId}`)}`);
      await otherActor.getByLabel('Email', { exact: true }).fill(process.env.E2E_ADMIN_EMAIL!);
      await otherActor.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
      await otherActor.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
      await otherActor.waitForURL(url => url.pathname === '/my-roadmaps/operator');
      const foreignRead = await otherActor.request.get(`/api/learning-operator/tasks/${encodeURIComponent(createdTaskId)}`);
      expect(foreignRead.status()).toBe(403);
      expect(await foreignRead.text()).not.toContain('Learn SQL');
    } finally { await otherActorContext.close(); }

    expect(confirmBody).toBeDefined();
    const duplicateConfirm = await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(createdTaskId)}/confirm`, {
      headers: { Origin: origin }, data: confirmBody,
    });
    expect(duplicateConfirm.status()).toBe(202);
    const afterDuplicate = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(createdTaskId)}`);
    expect(afterDuplicate.status()).toBe(200);
    expect((await afterDuplicate.json()).data).toMatchObject({ status: 'COMPLETED', outcome: { planId } });

    await page.getByRole('link', { name: 'Mở lộ trình' }).click();
    await page.waitForURL(url => url.pathname === `/my-roadmaps/${planId}`);
    await expect(page.getByRole('heading', { name: proposedTitle! })).toBeVisible();

    await page.goto(`${origin}/my-roadmaps/operator?task=${encodeURIComponent(createdTaskId)}`);
    await expect(page.getByRole('button', { name: 'Lưu trữ lộ trình đã tạo' })).toBeVisible();
    const archiveStarted = page.waitForResponse(response => response.url().endsWith('/api/learning-operator/tasks') && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Lưu trữ lộ trình đã tạo' }).click();
    const archiveStartResponse = await archiveStarted;
    expect(archiveStartResponse.status()).toBe(202);
    archiveTaskId = (await archiveStartResponse.json()).data.taskId;
    await page.waitForURL(url => url.pathname === '/my-roadmaps/operator' && url.searchParams.get('task') === archiveTaskId);
    await expect(page.getByRole('heading', { name: 'Kiểm tra yêu cầu lưu trữ' })).toBeVisible({ timeout: 60_000 });
    const archiveConfirm = page.waitForResponse(response => response.url().endsWith(`/api/learning-operator/tasks/${archiveTaskId}/confirm`) && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Xác nhận lưu trữ' }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Xác nhận/ }).click();
    expect((await archiveConfirm).status()).toBe(202);
    await expect.poll(async () => {
      const response = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(archiveTaskId!)}`);
      return response.ok() ? (await response.json()).data.status : 'UNAVAILABLE';
    }, { timeout: 90_000 }).toBe('COMPLETED');
    const archiveTask = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(archiveTaskId)}`);
    expect(archiveTask.status()).toBe(200);
    expect((await archiveTask.json()).data).toMatchObject({ status: 'COMPLETED', outcome: { kind: 'COMPLETE', planId } });
    const archivedOwnerPlan = await page.request.get(`/api/my-roadmaps/${encodeURIComponent(planId!)}`);
    expect(archivedOwnerPlan.status()).toBe(200);
    expect((await archivedOwnerPlan.json()).data).toMatchObject({ id: planId, status: 'ARCHIVED' });
  } finally {
    if (!planId && taskId) {
      const current = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
      if (current.ok()) {
        const task = (await current.json()).data;
        planId = task.outcome?.planId;
      }
    }
    if (archiveTaskId) {
      const current = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(archiveTaskId)}`);
      if (current.ok()) {
        const task = (await current.json()).data;
        if (['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'].includes(task.status)) {
          await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(archiveTaskId)}/cancel`, {
            headers: { Origin: origin },
            data: { requestId: randomUUID(), expectedTaskRevision: task.revision },
          });
        }
      }
    }
    if (planId) {
      const current = await page.request.get(`/api/my-roadmaps/${encodeURIComponent(planId)}`);
      if (current.ok()) {
        const roadmap = (await current.json()).data;
        if (roadmap.status === 'ACTIVE') await page.request.post(`/api/my-roadmaps/${encodeURIComponent(planId)}/archive`, {
          headers: { Origin: origin }, data: { commandId: randomUUID(), expectedRevision: roadmap.revision },
        });
      }
    } else if (taskId) {
      const current = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
      if (current.ok()) {
        const task = (await current.json()).data;
        if (['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'].includes(task.status)) {
          await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, {
            headers: { Origin: origin },
            data: { requestId: randomUUID(), expectedTaskRevision: task.revision },
          });
        }
      }
    }
  }
});

test('a learner can cancel a task without creating a roadmap', async ({ page }) => {
  let taskId: string | undefined;
  try {
    await login(page);
    await composeGoal(page);
    const started = page.waitForResponse(response => response.url().endsWith('/api/learning-operator/tasks') && response.request().method() === 'POST');
    await page.locator('form:has(#operator-composer) button[type="submit"]').click();
    const response = await started;
    expect(response.status()).toBe(202);
    taskId = (await response.json()).data.taskId;

    await page.waitForURL(url => url.pathname === '/my-roadmaps/operator' && Boolean(url.searchParams.get('task')));
    const cancel = page.getByRole('button', { name: 'Dừng yêu cầu' });
    await expect(cancel).toBeVisible({ timeout: 30_000 });
    const cancelled = page.waitForResponse(result => result.url().endsWith(`/api/learning-operator/tasks/${taskId}/cancel`) && result.request().method() === 'POST');
    await cancel.click();
    await page.getByRole('dialog').getByRole('button', { name: 'Dừng tác vụ' }).click();
    expect((await cancelled).status()).toBe(202);
    await expect(page.getByRole('status').filter({ hasText: 'Đã dừng' })).toBeVisible();
    const task = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
    expect(task.status()).toBe(200);
    const cancelledTask = (await task.json()).data;
    expect(cancelledTask).toMatchObject({ status: 'CANCELLED' });
    expect(cancelledTask.outcome).toBeUndefined();
  } finally {
    if (taskId) {
      const current = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
      if (current.ok()) {
        const task = (await current.json()).data;
        if (['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'].includes(task.status)) {
          await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, {
            headers: { Origin: origin },
            data: { requestId: randomUUID(), expectedTaskRevision: task.revision },
          });
        }
      }
    }
  }
});

test('a cookie switch in another tab hides the old learner task and prevents its confirmation', async ({ page, context }) => {
  let taskId: string | undefined;
  let adminPage: Page | undefined;
  const uniqueTitle = `Operator session switch ${randomUUID().slice(0, 8)}`;
  try {
    await login(page);
    await composeGoal(page);
    const started = page.waitForResponse(response => response.url().endsWith('/api/learning-operator/tasks') && response.request().method() === 'POST');
    await page.locator('form:has(#operator-composer) button[type="submit"]').click();
    const startResponse = await started;
    expect(startResponse.status()).toBe(202);
    taskId = (await startResponse.json()).data.taskId;
    await page.waitForURL(url => url.pathname === '/my-roadmaps/operator' && url.searchParams.get('task') === taskId);
    await expect(page.getByRole('heading', { name: 'Xem trước đề xuất' })).toBeVisible({ timeout: 90_000 });
    await page.locator('details').filter({ hasText: 'Chỉnh sửa thủ công (tùy chọn)' }).locator('summary').click();
    await page.locator('#operator-title').fill(uniqueTitle);
    await expect.poll(async () => (await (await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId!)}`)).json()).data.status).toBe('WAITING_CONFIRMATION');

    adminPage = await context.newPage();
    await adminPage.goto(`${origin}/login?returnTo=${encodeURIComponent('/my-roadmaps/operator')}`);
    await adminPage.getByLabel('Email', { exact: true }).fill(process.env.E2E_ADMIN_EMAIL!);
    await adminPage.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await adminPage.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await adminPage.waitForURL(url => url.pathname === '/my-roadmaps/operator');

    const sessionCheck = page.waitForResponse(response => response.url().endsWith(`/api/learning-operator/tasks/${taskId}`) && response.request().method() === 'GET');
    await page.bringToFront();
    // Headless tab activation does not consistently emit DOM focus; the GET remains real.
    await page.evaluate(() => window.dispatchEvent(new Event('focus')));
    const sessionResponse = await sessionCheck;
    expect(sessionResponse.status()).toBe(409);
    expect((await sessionResponse.json()).data).toBeNull();
    await expect(page.getByRole('heading', { name: 'Phiên đăng nhập đã thay đổi' })).toBeVisible({ timeout: 30_000 });
    await expect(page.getByRole('heading', { name: 'Xem trước đề xuất' })).toHaveCount(0);
    await expect(page.locator('#operator-composer')).toHaveCount(0);
    await expect(page.locator('#operator-message')).toHaveCount(0);
    await expect(page.getByRole('log', { name: 'Tin nhắn' })).toHaveCount(0);
    await expect(page.locator('#operator-title')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Xác nhận và lưu lộ trình' })).toHaveCount(0);
    await expect(page.locator('main')).not.toContainText('Learn SQL');

    await adminPage.close();
    adminPage = undefined;
    await login(page);
    const taskResponse = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId!)}`);
    expect(taskResponse.status()).toBe(200);
    const task = (await taskResponse.json()).data;
    expect(task).toMatchObject({ taskId, status: 'WAITING_CONFIRMATION' });
    expect(task.outcome).toBeUndefined();
    const ownerSearch = await page.request.get(`/api/my-roadmaps?status=ACTIVE&pageSize=50&search=${encodeURIComponent(uniqueTitle)}`);
    expect(ownerSearch.status()).toBe(200);
    expect((await ownerSearch.json()).data.entries).toEqual([]);
  } finally {
    if (adminPage && !adminPage.isClosed()) await adminPage.close();
    if (taskId) {
      await login(page);
      const current = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
      if (current.ok()) {
        const task = (await current.json()).data;
        if (['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'].includes(task.status)) {
          await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, {
            headers: { Origin: origin },
            data: { requestId: randomUUID(), expectedTaskRevision: task.revision },
          });
        }
      }
    }
  }
});

test('a lost start acknowledgement recovers the accepted task by request ID after reload', async ({ page }) => {
  test.skip(process.env.E2E_AGENT_OPERATOR_LOST_ACK !== 'true', 'Requires an active bounded Development Operator admission grant.');
  let taskId: string | undefined;
  let acceptedRequestId: string | undefined;
  try {
    await login(page);
    await composeGoal(page);
    await page.route('**/api/learning-operator/tasks', async route => {
      if (route.request().method() !== 'POST') return route.continue();
      acceptedRequestId = route.request().postDataJSON().requestId;
      const serverResponse = await route.fetch();
      expect(serverResponse.status()).toBe(202);
      taskId = (await serverResponse.json()).data.taskId;
      await route.abort('failed');
    });
    await page.locator('form:has(#operator-composer) button[type="submit"]').click();
    await expect(page.getByRole('alert').filter({ hasText: 'Kết nối bị gián đoạn' })).toBeVisible();
    expect(acceptedRequestId).toBeTruthy();
    expect(taskId).toBeTruthy();
    await page.unroute('**/api/learning-operator/tasks');

    const lookup = page.waitForResponse(response => response.url().includes(`/api/learning-operator/tasks?requestId=${acceptedRequestId}`) && response.request().method() === 'GET');
    await page.reload();
    const recovered = await lookup;
    expect(recovered.status()).toBe(200);
    expect((await recovered.json()).data.taskId).toBe(taskId);
    await page.waitForURL(url => url.pathname === '/my-roadmaps/operator' && url.searchParams.get('task') === taskId);
    await expect(page.getByRole('button', { name: 'Dừng yêu cầu' })).toBeVisible({ timeout: 60_000 });
    const current = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId!)}`);
    expect(current.status()).toBe(200);
    expect((await current.json()).data.taskId).toBe(taskId);
    const cancel = page.waitForResponse(response => response.url().endsWith(`/api/learning-operator/tasks/${taskId}/cancel`) && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Dừng yêu cầu' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Dừng tác vụ' }).click();
    expect((await cancel).status()).toBe(202);
  } finally {
    if (taskId) {
      const current = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
      if (current.ok()) {
        const task = (await current.json()).data;
        if (['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'].includes(task.status)) {
          await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, {
            headers: { Origin: origin },
            data: { requestId: randomUUID(), expectedTaskRevision: task.revision },
          });
        }
      }
    }
  }
});

test('allowApply=false keeps an accepted preview read-only in the browser', async ({ page }) => {
  let taskId: string | undefined;
  let confirmationRequests = 0;
  await page.route('**/api/learning-operator/capabilities', async route => {
    const response = await route.fetch();
    const envelope = await response.json();
    expect(['DETERMINISTIC', 'OPERATOR']).toContain(envelope.data.executionMode);
    await route.fulfill({ response, json: { ...envelope, data: { ...envelope.data, allowApply: false } } });
  });
  try {
    await login(page);
    const initialPlansResponse = await page.request.get('/api/my-roadmaps?status=ACTIVE&page=1&pageSize=50');
    expect(initialPlansResponse.status()).toBe(200);
    const initialPlans = (await initialPlansResponse.json()).data;
    const initialPlanIds = new Set<string>(initialPlans.entries.map((entry: { id: string }) => entry.id));
    for (let pageNumber = 2; (pageNumber - 1) * initialPlans.pageSize < initialPlans.total; pageNumber++) {
      const response = await page.request.get(`/api/my-roadmaps?status=ACTIVE&page=${pageNumber}&pageSize=${initialPlans.pageSize}`);
      expect(response.status()).toBe(200);
      for (const entry of (await response.json()).data.entries as { id: string }[]) initialPlanIds.add(entry.id);
    }
    await page.route('**/api/learning-operator/tasks/*/confirm', async route => {
      confirmationRequests++;
      await route.continue();
    });
    await composeGoal(page);
    const started = page.waitForResponse(response => response.url().endsWith('/api/learning-operator/tasks') && response.request().method() === 'POST');
    await page.locator('form:has(#operator-composer) button[type="submit"]').click();
    const startResponse = await started;
    expect(startResponse.status()).toBe(202);
    taskId = (await startResponse.json()).data.taskId;
    await page.waitForURL(url => url.pathname === '/my-roadmaps/operator' && url.searchParams.get('task') === taskId);
    await expect(page.getByRole('heading', { name: /Xem tr.*xu/ })).toBeVisible({ timeout: 90_000 });
    const proposalTitle = await page.locator('#operator-title').inputValue();
    expect(proposalTitle).toBeTruthy();
    await expect(page.getByRole('button', { name: 'X\u00E1c nh\u1EADn v\u00E0 l\u01B0u l\u1ED9 tr\u00ECnh', exact: true })).toBeDisabled();
    expect(confirmationRequests).toBe(0);
    const ownerSearch = await page.request.get(`/api/my-roadmaps?status=ACTIVE&pageSize=50&search=${encodeURIComponent(proposalTitle)}`);
    expect(ownerSearch.status()).toBe(200);
    const matchingPlans = (await ownerSearch.json()).data.entries as { id: string }[];
    expect(matchingPlans.every(plan => initialPlanIds.has(plan.id))).toBe(true);
  } finally {
    if (taskId) {
      const current = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
      if (current.ok()) {
        const task = (await current.json()).data;
        if (['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'].includes(task.status)) {
          await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, {
            headers: { Origin: origin }, data: { requestId: randomUUID(), expectedTaskRevision: task.revision },
          });
        }
      }
    }
  }
});

test('repeated RUNNING poll failures back off and reset after a successful read', async ({ page }) => {
  test.setTimeout(120_000);
  let taskId: string | undefined;
  let phase = 0;
  const readStartedAt: number[] = [];
  try {
    await login(page);
    await page.route('**/api/learning-operator/tasks', async route => {
      if (route.request().method() !== 'POST') return route.continue();
      const response = await route.fetch();
      expect(response.status()).toBe(202);
      taskId = (await response.json()).data.taskId;
      await route.fulfill({ response });
    });
    await page.route('**/api/learning-operator/tasks/*', async route => {
      const requestUrl = new URL(route.request().url());
      if (route.request().method() !== 'GET' || !taskId || !requestUrl.pathname.endsWith(`/tasks/${taskId}`)) return route.continue();
      readStartedAt.push(Date.now());
      if (phase === 0 || phase === 4) {
        const response = await route.fetch();
        expect(response.status()).toBe(200);
        const envelope = await response.json();
        expect(envelope.data.taskId).toBe(taskId);
        phase++;
        // Synthetic status projection exercises browser poll timing only; the task and owner data stay real.
        await route.fulfill({ response, json: { ...envelope, data: { ...envelope.data, status: 'RUNNING' } } });
      } else if (phase <= 3) {
        phase++;
        await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({
          success: false, code: 503, message: 'Temporary task read failure.', data: null, trace_id: 'e2e-poll-read-failure',
        }) });
      } else {
        phase++;
        await route.continue();
      }
    });
    await composeGoal(page);
    const started = page.waitForResponse(response => response.url().endsWith('/api/learning-operator/tasks') && response.request().method() === 'POST');
    await page.locator('form:has(#operator-composer) button[type="submit"]').click();
    const startResponse = await started;
    expect(startResponse.status()).toBe(202);
    taskId = (await startResponse.json()).data.taskId;
    await page.waitForURL(url => url.pathname === '/my-roadmaps/operator' && url.searchParams.get('task') === taskId);
    await expect.poll(() => phase, { timeout: 100_000 }).toBe(6);
    await expect(page.getByRole('heading', { name: /Xem tr.*xu/ })).toBeVisible({ timeout: 90_000 });
    expect(readStartedAt).toHaveLength(6);
    const intervals = readStartedAt.slice(1).map((time, index) => (time - readStartedAt[index]!) / 1000);
    const expectedIntervals = [[3, 8], [6, 13], [13, 24], [27, 38], [3, 8]] as const;
    for (let index = 0; index < expectedIntervals.length; index++) {
      expect(intervals[index], `poll interval ${index}; all seconds: ${intervals.join(', ')}`).toBeGreaterThanOrEqual(expectedIntervals[index]![0]);
      expect(intervals[index], `poll interval ${index}; all seconds: ${intervals.join(', ')}`).toBeLessThanOrEqual(expectedIntervals[index]![1]);
    }
    const current = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
    expect(current.status()).toBe(200);
    expect((await current.json()).data).toMatchObject({ taskId, status: 'WAITING_CONFIRMATION' });
  } finally {
    if (taskId) {
      const current = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
      if (current.ok()) {
        const task = (await current.json()).data;
        if (['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION', 'APPLY_QUEUED', 'VERIFYING'].includes(task.status)) {
          await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, {
            headers: { Origin: origin }, data: { requestId: randomUUID(), expectedTaskRevision: task.revision },
          });
        }
      }
    }
  }
});

test('Gemini Live chat continues from greeting, finds Java, revises the proposal and confirms by choice', async ({ page }) => {
  test.skip(process.env.RUN_OPERATOR_GEMINI_LIVE !== 'true', 'Set RUN_OPERATOR_GEMINI_LIVE=true to run the bounded free-tier Gemini browser journey.');
  test.setTimeout(300_000);
  let taskId: string | undefined;
  let archived = false;
  try {
    await login(page);
    const capabilities = (await (await page.request.get('/api/learning-operator/capabilities')).json()).data;
    expect(capabilities.providerEnabled).toBe(true);
    expect(capabilities.provider).toBe('gemini');
    expect(capabilities.executionMode).toBe('OPERATOR');
    expect(capabilities.allowApply).toBe(true);
    expect(capabilities).not.toHaveProperty('manifestIds');
    expect((await page.request.get('/api/learning-operator/tasks/not-a-uuid')).status()).toBe(400);

    await composeGoal(page, 'Chào bạn, bạn có thể giúp mình bắt đầu học công nghệ không?');
    const started = page.waitForResponse(response => response.url().endsWith('/api/learning-operator/tasks') && response.request().method() === 'POST');
    await page.locator('form:has(#operator-composer) button[type="submit"]').click();
    const startResponse = await started;
    expect(startResponse.status()).toBe(202);
    taskId = (await startResponse.json()).data.taskId;
    await page.waitForURL(url => url.pathname === '/my-roadmaps/operator' && url.searchParams.get('task') === taskId);

    let view = await waitForOperatorTask(page, taskId, ['WAITING_INPUT', 'PARTIAL', 'FAILED']);
    expect(view.status).toBe('WAITING_INPUT');
    expect(view.executionMode).toBe('OPERATOR');
    expect(view.counters.decisions).toBe(0);
    expect(view.messages.some((message: { role: string }) => message.role === 'assistant')).toBe(true);
    await sendChatMessage(page, taskId, 'Tôi muốn học Java Backend từ con số 0.');
    view = await waitForOperatorTask(page, taskId, ['WAITING_INPUT', 'WAITING_CONFIRMATION', 'PARTIAL', 'FAILED']);
    if (view.status === 'WAITING_INPUT') {
      await sendChatMessage(page, taskId, 'Mình mới bắt đầu; hãy xếp Java cơ bản trước, rồi mới đến phần Backend.');
      view = await waitForOperatorTask(page, taskId, ['WAITING_CONFIRMATION', 'PARTIAL', 'FAILED']);
    }
    expect(view.status).toBe('WAITING_CONFIRMATION');
    expect(view.proposal.skillRoadmapIds).toContain('roadmap.java');
    expect(view.counters.decisions).toBeGreaterThan(0);

    const revision = 'Giữ nguyên Skill Java đã chọn, đổi tên lộ trình thành Java cho người mới bắt đầu.';
    await sendChatMessage(page, taskId, revision);
    view = await waitForOperatorTask(page, taskId, ['WAITING_INPUT', 'WAITING_CONFIRMATION', 'PARTIAL', 'FAILED']);
    if (view.status === 'WAITING_INPUT') {
      await sendChatMessage(page, taskId, 'Đúng vậy, chỉ đổi tên, giữ nguyên Skill Java.');
      view = await waitForOperatorTask(page, taskId, ['WAITING_CONFIRMATION', 'PARTIAL', 'FAILED']);
    }
    expect(view.status).toBe('WAITING_CONFIRMATION');
    expect(view.proposal.skillRoadmapIds).toEqual(['roadmap.java']);
    expect(view.proposal.title).toBe('Java cho người mới bắt đầu');

    await page.reload();
    const transcript = page.getByRole('log', { name: 'Tin nhắn' });
    await expect(transcript).toContainText('Tôi muốn học Java Backend từ con số 0.');
    await expect(transcript).toContainText(revision);
    const confirm = page.getByRole('button', { name: 'Xác nhận và lưu lộ trình', exact: true });
    await expect(confirm).toBeEnabled();
    const confirmation = page.waitForResponse(response => response.url().endsWith(`/api/learning-operator/tasks/${taskId}/confirm`)
      && response.request().method() === 'POST');
    await confirm.click();
    await page.getByRole('dialog').getByRole('button', { name: /Xác nhận/ }).click();
    expect((await confirmation).status()).toBe(202);
    view = await waitForOperatorTask(page, taskId, ['COMPLETED', 'PARTIAL', 'FAILED']);
    expect(view.status).toBe('COMPLETED');
    const planId = view.outcome.planId as string;
    expect(planId).toBeTruthy();
    expect((await page.request.get(`/api/my-roadmaps/${encodeURIComponent(planId)}`)).status()).toBe(200);
    await archiveCreatedPlan(page, taskId);
    archived = true;
  } finally {
    if (taskId) {
      let current: any;
      try { current = await getOperatorTask(page, taskId); } catch { /* Preserve the test failure if lookup is unavailable. */ }
      if (current && ['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(current.status)) {
        await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, {
          headers: { Origin: origin }, data: { requestId: randomUUID(), expectedTaskRevision: current.revision },
        });
      } else if (current && ['APPLY_QUEUED', 'VERIFYING'].includes(current.status)) {
        current = await waitForOperatorTask(page, taskId, ['COMPLETED', 'PARTIAL', 'FAILED'], 60_000);
      }
      if (!archived && current?.outcome?.planId && current.status === 'COMPLETED') await archiveCreatedPlan(page, taskId);
    }
  }
});

test('Gemini Live finds SQL and Python and cancels without creating a roadmap', async ({ page }) => {
  test.skip(process.env.RUN_OPERATOR_GEMINI_LIVE !== 'true', 'Set RUN_OPERATOR_GEMINI_LIVE=true to run the bounded free-tier Gemini browser journey.');
  let taskId: string | undefined;
  const confirmations: string[] = [];
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().endsWith('/confirm')) confirmations.push(request.url());
  });
  try {
    await login(page);
    await page.goto('/my-roadmaps/operator?view=tasks');
    await composeGoal(page, 'Tôi muốn học cả SQL và Python từ đầu. Hãy chọn hai Skill công khai SQL và Python; tôi sẽ xem trước rồi mới quyết định tạo.');
    const started = page.waitForResponse(response => response.url().endsWith('/api/learning-operator/tasks') && response.request().method() === 'POST');
    await page.locator('form:has(#operator-composer) button[type="submit"]').click();
    const startResponse = await started;
    expect(startResponse.status()).toBe(202);
    taskId = (await startResponse.json()).data.taskId;
    let view = await waitForOperatorTask(page, taskId, ['WAITING_INPUT', 'WAITING_CONFIRMATION', 'PARTIAL', 'FAILED']);
    if (view.status === 'WAITING_INPUT') {
      await sendChatMessage(page, taskId, 'Tôi mới bắt đầu, hãy giữ cả hai Skill đầy đủ và chuẩn bị bản xem trước.');
      view = await waitForOperatorTask(page, taskId, ['WAITING_CONFIRMATION', 'PARTIAL', 'FAILED']);
    }
    expect(view.status).toBe('WAITING_CONFIRMATION');
    expect(view.proposal.skillRoadmapIds).toEqual(expect.arrayContaining(['roadmap.sql', 'roadmap.python']));
    const before = view.proposal;
    const confirm = page.getByRole('button', { name: 'Xác nhận và lưu lộ trình', exact: true });
    const expectedOrder = [...before.skillRoadmapIds].reverse();
    const source = page.getByRole('link', { name: /Mở .*SQL.*tab mới/i }).first();
    await expect(source).toHaveAttribute('href', '/roadmaps/sql');
    await expect(source).toHaveAttribute('target', '_blank');
    await page.getByText('Chỉnh sửa thủ công (tùy chọn)', { exact: true }).click();
    await page.getByRole('button', { name: /Học .* sớm hơn/ }).last().click();
    await page.reload();
    await expect(page.getByRole('log', { name: 'Tin nhắn' })).toContainText('Tôi muốn học cả SQL và Python từ đầu.');
    await expect(confirm).toBeDisabled();
    await page.getByText('Chỉnh sửa thủ công (tùy chọn)', { exact: true }).click();
    const revised = page.waitForResponse(response => response.url().endsWith(`/api/learning-operator/tasks/${taskId}/proposal`) && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Cập nhật bản xem trước', exact: true }).click();
    const revisionResponse = await revised;
    expect(revisionResponse.status()).toBe(202);
    expect(revisionResponse.request().postDataJSON().skillRoadmapIds).toEqual(expectedOrder);
    view = await waitForOperatorTask(page, taskId, ['WAITING_CONFIRMATION', 'PARTIAL', 'FAILED', 'UNKNOWN']);
    expect(view.status).toBe('WAITING_CONFIRMATION');
    expect(view.proposal.revision).toBeGreaterThan(before.revision);
    expect(view.proposal.skillRoadmapIds).toEqual(expectedOrder);
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Xem trước đề xuất' })).toBeVisible();
    expect((await getOperatorTask(page, taskId)).proposal.skillRoadmapIds).toEqual(expectedOrder);
    const cancelled = page.waitForResponse(response => response.url().endsWith(`/api/learning-operator/tasks/${taskId}/cancel`) && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Dừng yêu cầu', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Dừng tác vụ' }).click();
    expect((await cancelled).status()).toBe(202);
    view = await waitForOperatorTask(page, taskId, ['CANCELLED']);
    expect(view.outcome?.planId).toBeUndefined();
    expect(confirmations).toEqual([]);
  } finally {
    if (taskId) {
      let current: any;
      try { current = await getOperatorTask(page, taskId); } catch { /* Preserve the test failure if lookup is unavailable. */ }
      if (current && ['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(current.status)) {
        await page.request.post(`/api/learning-operator/tasks/${taskId}/cancel`, {
          headers: { Origin: origin }, data: { requestId: randomUUID(), expectedTaskRevision: current.revision },
        });
      }
    }
  }
});

test('Agent v1 Live prepares a Node.js proposal for exact review', async ({ page }) => {
  const scenario = process.env.E2E_AGENT_V1_GOALS;
  test.skip(scenario !== 'clarify' && scenario !== 'direct', 'Requires a bound Gemini browser session with Node.js in scope.');
  await login(page);
  await page.goto('/my-roadmaps/operator?view=tasks');
  const capability = await page.request.get('/api/learning-operator/capabilities');
  expect((await capability.json()).data).toMatchObject({ enabled: true, allowApply: false });
  const constraints = 'Tôi đã biết JavaScript, muốn học Node.js để viết API, mỗi tuần học 5 giờ. Đặt tên bản xem trước là Node.js API thực hành.';
  const goal = scenario === 'clarify'
    ? 'Tôi muốn học backend nhưng chưa chọn công nghệ. Hỏi tôi về nền tảng và thời gian trước khi đề xuất Skill công khai.'
    : constraints;
  await composeGoal(page, goal);
  const started = page.waitForResponse(response => response.url().endsWith('/api/learning-operator/tasks') && response.request().method() === 'POST');
  await page.locator('form:has(#operator-composer) button[type="submit"]').click();
  const response = await started;
  expect(response.status()).toBe(202);
  const taskId = (await response.json()).data.taskId as string;
  console.log(JSON.stringify({ agentV1NodeTask: taskId }));
  const waiting = ['WAITING_INPUT', 'WAITING_CONFIRMATION', 'PARTIAL', 'FAILED', 'UNKNOWN'];
  let result = await waitForOperatorTask(page, taskId, waiting);
  if (scenario === 'clarify') {
    expect(result.status).toBe('WAITING_INPUT');
    await sendChatMessage(page, taskId, constraints);
    result = await waitForOperatorTask(page, taskId, waiting);
  }
  expect(result.status).toBe('WAITING_CONFIRMATION');
  expect(result.proposal.skillRoadmapIds).toEqual(['roadmap.nodejs']);
  expect(result.proposal.document.placements.length).toBeGreaterThan(0);
  expect(result.proposal.document.placements.every((placement: { ref: { kind: string } }) => placement.ref.kind === 'CANONICAL')).toBe(true);
  await page.reload();
  await expect(page.getByRole('log', { name: 'Tin nhắn' })).toContainText(constraints);
  await expect(page.getByRole('button', { name: 'Xác nhận và lưu lộ trình', exact: true })).toBeDisabled();
  expect((await getOperatorTask(page, taskId)).proposal.operationId).toBe(result.proposal.operationId);
});

test('a recorded unavailable turn can resume from the same chat without recreating its task', async ({ page }) => {
  const taskId = randomUUID();
  let recovered = false;
  let recoveryRequest: Record<string, unknown> | undefined;
  try {
    await login(page);
    await page.route('**/api/learning-operator/tasks/**', async route => {
      const request = route.request();
      const pathname = new URL(request.url()).pathname;
      if (pathname === `/api/learning-operator/tasks/${taskId}` && request.method() === 'GET') {
        await route.fulfill({ status: 200, json: {
          success: true, code: 200, message: 'Synthetic recoverable chat.', trace_id: 'e2e-operator-recovery',
          data: { taskId, revision: recovered ? 3 : 2, kind: 'GOAL_TO_SKILLS', status: recovered ? 'WAITING_INPUT' : 'PARTIAL',
            executionMode: 'OPERATOR', reviewedGoal: 'Learn Java from zero.',
            messages: [
              { id: 'goal', role: 'user', text: 'Learn Java from zero.', createdAt: '2026-10-20T00:00:00.000Z' },
              { id: 'unavailable', role: 'assistant', text: 'I could not finish preparing the suggestion. You can safely continue this task.', createdAt: '2026-10-20T00:00:01.000Z' },
            ],
            ...(recovered ? { question: 'Which Java foundation should come first?' } : { outcome: { reason: 'UNAVAILABLE' } }),
            budget: { reservedUsdMicros: '0', actualUsdMicros: '0' }, counters: { decisions: 1, tools: 0 }, toolTrace: [] },
        } });
        return;
      }
      if (pathname === `/api/learning-operator/tasks/${taskId}/recover` && request.method() === 'POST') {
        recoveryRequest = request.postDataJSON();
        recovered = true;
        await route.fulfill({ status: 202, json: {
          success: true, code: 202, message: 'Synthetic recovery accepted.', trace_id: 'e2e-operator-recovery',
          data: { taskId, revision: 3, status: 'QUEUED', action: 'RESUMED' },
        } });
        return;
      }
      await route.continue();
    });
    await page.goto(`/my-roadmaps/operator?task=${encodeURIComponent(taskId)}`);
    await expect(page.getByRole('button', { name: 'Tiếp tục yêu cầu an toàn' })).toBeVisible();
    await page.getByRole('button', { name: 'Tiếp tục yêu cầu an toàn' }).click();
    await expect.poll(() => Boolean(recoveryRequest)).toBe(true);
    expect(recoveryRequest).toMatchObject({ expectedTaskRevision: 2 });
    expect(recoveryRequest).not.toHaveProperty('action');
    await expect(page.locator('#operator-message')).toBeVisible();
    await expect(page.getByRole('log', { name: 'Tin nhắn' })).toContainText('Learn Java from zero.');
    expect(recovered).toBe(true);
    // Recovery and transcript above are synthetic browser/API contract evidence only.
  } finally {
    await page.unroute('**/api/learning-operator/tasks/**');
  }
});

for (const full of [true, false]) {
  for (const start of [true, false]) {
  for (const outcome of ['accepted', 'edited', 'failure'] as const) {
    test(`stabilization synthetic ACK ${start ? 'start' : 'message'} ${full ? 'full' : 'compact'} ${outcome} preserves draft binding`, async ({ page }) => {
      test.setTimeout(45_000);
      const runtimeErrors: string[] = [];
      page.on('pageerror', error => runtimeErrors.push(error.message));
      page.on('console', message => {
        if (message.type() === 'error' && /hydration failed|hydrated but some attributes/i.test(message.text())) runtimeErrors.push(message.text());
      });
      const taskId = randomUUID();
      let posts = 0;
      const requestIds: string[] = [];
      let release!: () => void;
      const released = new Promise<void>(resolve => { release = resolve; });
      const unexpected: string[] = [];
      const view = { taskId, revision: 1, kind: 'GOAL_TO_SKILLS', status: 'WAITING_INPUT', executionMode: 'OPERATOR',
        reviewedGoal: 'Synthetic ACK fixture', question: 'Which skill?', messages: [],
        budget: { reservedUsdMicros: '0', actualUsdMicros: '0' }, counters: { decisions: 1, tools: 0 }, toolTrace: [] };
      await page.route('**/api/**', async route => {
        if (['GET', 'HEAD'].includes(route.request().method())) return route.continue();
        unexpected.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`);
        await route.abort();
      });
      await page.route('**/api/learning-operator/**', async route => {
        const request = route.request();
        const path = new URL(request.url()).pathname;
        if (request.method() === 'GET') {
          if (path.endsWith('/capabilities')) {
            await route.fulfill({ json: { success: true, code: 200, message: 'Synthetic capabilities', trace_id: 'synthetic-ack', data: { enabled: true, providerEnabled: true,
              allowApply: false, provider: 'gemini', termsVersion: 'synthetic', profileVersion: 'synthetic', bounds: {} } } });
          } else await route.fulfill({ json: { success: true, code: 200, message: 'Synthetic task', trace_id: 'synthetic-ack', data: view } });
          return;
        }
        if (path === (start ? '/api/learning-operator/tasks' : `/api/learning-operator/tasks/${taskId}/messages`) && request.method() === 'POST') {
          posts++;
          requestIds.push(request.postDataJSON().requestId);
          expect(start ? request.postDataJSON().goal : request.postDataJSON().text).toBe('Learn SQL');
          await released;
          const failed = outcome === 'failure' && posts === 1;
          await route.fulfill({ status: failed ? 503 : 202, json: {
            success: !failed, code: failed ? 503 : 202,
            message: 'Synthetic response', data: failed ? null : full ? view : { taskId, revision: 1, status: 'QUEUED' },
          } });
          return;
        }
        unexpected.push(`${request.method()} ${path}`);
        await route.abort();
      });
      try {
        await login(page);
        await page.goto(start ? '/my-roadmaps/operator?view=tasks' : `/my-roadmaps/operator?task=${taskId}`);
        const composer = page.locator(start ? '#operator-composer' : '#operator-message');
        await composer.fill('Learn SQL');
        if (start) await page.getByRole('checkbox').check();
        if (start) await composer.locator('xpath=ancestor::form').locator('button[type="submit"]').click();
        else await composer.press('Enter');
        await expect.poll(() => posts).toBe(1);
        if (outcome === 'edited') await composer.fill('New draft');
        release();
        await expect(page.locator(outcome === 'failure' && start ? '#operator-composer' : '#operator-message'))
          .toHaveValue(outcome === 'accepted' ? '' : outcome === 'edited' ? 'New draft' : 'Learn SQL');
        expect(posts).toBe(1);
        if (outcome === 'failure') {
          await composer.fill('New draft after failure');
          await page.getByRole('button', { name: 'Thử lại cùng yêu cầu', exact: true }).click();
          await expect.poll(() => posts).toBe(2);
          expect(requestIds[1]).toBe(requestIds[0]);
          await expect(page.locator('#operator-message')).toHaveValue('New draft after failure');
        }
        expect(unexpected).toEqual([]);
        await page.reload();
        await expect(page.locator('#operator-message')).toBeVisible();
        expect(runtimeErrors).toEqual([]);
      } finally { release(); }
    });
  }
  }
}

test('stabilization synthetic UNKNOWN recovery retains the original task without offering replacement', async ({ page }) => {
  const taskId = randomUUID();
  const recoveryRequests: Array<{ path: string; body: any }> = [];
  const unexpected: string[] = [];
  const view = { taskId, revision: 1, kind: 'GOAL_TO_SKILLS', status: 'UNKNOWN', executionMode: 'OPERATOR',
    reviewedGoal: 'Synthetic uncertain cancellation', messages: [], outcome: { reason: 'UNKNOWN_OUTCOME' },
    budget: { reservedUsdMicros: '4', actualUsdMicros: '0' }, counters: { decisions: 1, tools: 0 }, toolTrace: [] };
  await login(page);
  const ownedRead = await page.request.get('/api/my-roadmaps?status=ACTIVE&page=1&pageSize=1');
  expect(ownedRead.status()).toBe(200);
  expect(Array.isArray((await ownedRead.json()).data.entries)).toBe(true);
  await page.route('**/api/**', async route => {
    const request = route.request();
    if (['GET', 'HEAD'].includes(request.method())) return route.continue();
    unexpected.push(`${request.method()} ${new URL(request.url()).pathname}`);
    await route.abort();
  });
  await page.route('**/api/learning-operator/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === 'GET') {
      const data = path.endsWith('/capabilities')
        ? { enabled: true, providerEnabled: true, allowApply: false, provider: 'gemini', termsVersion: 'synthetic', profileVersion: 'synthetic', bounds: {} }
        : view;
      return route.fulfill({ json: { success: true, code: 200, message: 'Synthetic UI projection', data, trace_id: 'synthetic-unknown' } });
    }
    if (request.method() === 'POST' && path === `/api/learning-operator/tasks/${taskId}/recover`) {
      recoveryRequests.push({ path, body: request.postDataJSON() });
      view.revision++;
      return route.fulfill({ status: 202, json: { success: true, code: 202, message: 'Synthetic unresolved lookup', data: view, trace_id: 'synthetic-unknown' } });
    }
    unexpected.push(`${request.method()} ${path}`);
    return route.abort();
  });
  await page.goto(`/my-roadmaps/operator?task=${taskId}`);
  const unknown = page.getByRole('status').filter({ hasText: /^Chưa xác định được kết quả$/ });
  await expect(unknown).toBeVisible();
  await expect(page.getByRole('button', { name: 'Bắt đầu yêu cầu mới', exact: true })).toHaveCount(0);
  await expect(page.locator('.animate-ping, .motion-safe\\:animate-ping')).toHaveCount(0);
  await page.getByRole('button', { name: 'Tiếp tục kiểm tra an toàn', exact: true }).click();
  await expect.poll(() => recoveryRequests.length).toBe(1);
  expect(recoveryRequests[0]?.body).toMatchObject({ expectedTaskRevision: 1 });
  expect(recoveryRequests[0]?.body.requestId).toMatch(/^[0-9a-f-]{36}$/i);
  await expect(unknown).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tiếp tục yêu cầu an toàn', exact: true })).toHaveCount(0);
  await page.reload();
  await expect(unknown).toBeVisible();
  expect(recoveryRequests).toHaveLength(1);
  expect(unexpected).toEqual([]);
});

test('chat preserves a draft while the current turn is running and waits for admission', async ({ page }) => {
  const taskId = randomUUID();
  let status = 'RUNNING';
  const messageRequests: string[] = [];
  await login(page);
  await page.route(`**/api/learning-operator/tasks/${taskId}`, async route => {
    await route.fulfill({ status: 200, json: {
      success: true, code: 200, message: 'Synthetic in-flight turn.', trace_id: 'e2e-operator-draft',
      data: { taskId, revision: 2, kind: 'GOAL_TO_SKILLS', status, executionMode: 'OPERATOR', reviewedGoal: 'Learn Java',
        messages: [{ id: 'goal', role: 'user', text: 'Learn Java', createdAt: '2026-10-23T00:00:00.000Z' }],
        budget: { reservedUsdMicros: '0', actualUsdMicros: '0' }, counters: { decisions: 1, tools: 0 }, toolTrace: [] },
    } });
  });
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().endsWith(`/tasks/${taskId}/messages`)) messageRequests.push(request.url());
  });
  try {
    await page.goto(`/my-roadmaps/operator?task=${taskId}`);
    const composer = page.locator('#operator-message');
    await expect(composer).toBeVisible();
    await composer.fill('Giữ Java, đổi tên đề xuất.');
    const send = page.getByRole('form', { name: 'Gửi tin nhắn cho Trợ lý AI' }).getByRole('button', { name: 'Gửi tin nhắn', exact: true });
    await expect(send).toBeDisabled();
    await composer.press('Enter');
    expect(messageRequests).toEqual([]);
    status = 'WAITING_INPUT';
    await expect(send).toBeEnabled({ timeout: 10_000 });
    await expect(composer).toHaveValue('Giữ Java, đổi tên đề xuất.');
    expect(messageRequests).toEqual([]);
  } finally {
    await page.unroute(`**/api/learning-operator/tasks/${taskId}`);
  }
});

test('two mocked clarification turns render paired history and submit each answer', async ({ page }) => {
  const taskId = randomUUID();
  const questions = ['Which outcome matters most to you?', 'How much time can you study each week?', 'What should the first milestone be?'];
  const answers: Array<{ question: string; answer: string }> = [];
  const submitted: Array<{ expectedTaskRevision: number; text: string }> = [];
  const snapshot = (status: 'WAITING_INPUT' | 'QUEUED') => ({
    taskId, revision: answers.length + 1, kind: 'GOAL_TO_SKILLS', status, executionMode: 'OPERATOR',
    reviewedGoal: 'Synthetic browser-only clarification fixture.',
    messages: [
      { id: 'goal', role: 'user', text: 'Synthetic browser-only clarification fixture.', createdAt: '2026-10-20T00:00:00.000Z' },
      ...answers.flatMap((turn, index) => [
        { id: `question-${index}`, role: 'assistant', text: turn.question, createdAt: '2026-10-20T00:00:01.000Z' },
        { id: `answer-${index}`, role: 'user', text: turn.answer, createdAt: '2026-10-20T00:00:02.000Z' },
      ]),
      ...(status === 'WAITING_INPUT' ? [{ id: `question-${answers.length}`, role: 'assistant', text: questions[answers.length],
        createdAt: '2026-10-20T00:00:03.000Z' }] : []),
    ],
    ...(status === 'WAITING_INPUT' ? { question: questions[answers.length] } : {}),
    budget: { reservedUsdMicros: '0', actualUsdMicros: '0' }, counters: { decisions: answers.length + 1, tools: 0 }, toolTrace: [],
  });
  try {
    await login(page);
    await page.route('**/api/agent-workspace/drafts/**', async route => {
      await route.fulfill({ json: { success: true, code: 200, data: null } });
    });
    await page.route('**/api/learning-operator/tasks/**', async route => {
      const request = route.request();
      const pathname = new URL(request.url()).pathname;
      if (pathname === `/api/learning-operator/tasks/${taskId}` && request.method() === 'GET') {
        await route.fulfill({ status: 200, json: {
          success: true, code: 200, message: 'Synthetic UI contract fixture.', trace_id: 'e2e-clarification-ui',
          data: snapshot('WAITING_INPUT'),
        } });
        return;
      }
      if (pathname === `/api/learning-operator/tasks/${taskId}/input` && request.method() === 'POST') {
        const input = request.postDataJSON();
        const question = questions[answers.length]!;
        expect(input.expectedTaskRevision).toBe(answers.length + 1);
        expect(input.answer).toBeTruthy();
        const turn = { question, answer: input.answer as string };
        answers.push(turn);
        submitted.push({ expectedTaskRevision: input.expectedTaskRevision, text: input.answer });
        await route.fulfill({ status: 202, json: {
          success: true, code: 202, message: 'Synthetic UI contract fixture.', trace_id: 'e2e-clarification-input',
          data: snapshot('QUEUED'),
        } });
        return;
      }
      await route.continue();
    });
    await page.goto(`/my-roadmaps/operator?task=${encodeURIComponent(taskId)}`);
    const composer = page.getByPlaceholder('Trả lời hoặc yêu cầu điều chỉnh đề xuất My Roadmap...');
    const send = page.getByRole('button', { name: 'Gửi', exact: true });
    await expect(composer).toBeEditable();
    await expect(page.getByText(questions[0]!, { exact: true }).first()).toBeVisible();
    await composer.fill('Build a portfolio project.');
    await send.click();
    await expect(page.getByText('Build a portfolio project.', { exact: true })).toBeVisible();
    await expect(page.getByText(questions[1]!, { exact: true }).first()).toBeVisible();
    await composer.fill('Four hours each week.');
    await send.click();
    await expect(page.getByText('Four hours each week.', { exact: true })).toBeVisible();
    expect(submitted).toEqual([
      { expectedTaskRevision: 1, text: 'Build a portfolio project.' },
      { expectedTaskRevision: 2, text: 'Four hours each week.' },
    ]);
    // All task and input responses above are synthetic; this verifies only the browser contract.
  } finally {
    await page.unroute('**/api/learning-operator/tasks/**');
  }
});

test('Gemini Live clarifies Java versus Python before preparing a roadmap', async ({ page }) => {
  test.skip(process.env.RUN_OPERATOR_GEMINI_LIVE !== 'true', 'Set RUN_OPERATOR_GEMINI_LIVE=true to run the bounded free-tier Gemini browser journey.');
  test.setTimeout(300_000);
  let taskId: string | undefined;
  const confirmations: string[] = [];
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().endsWith('/confirm')) confirmations.push(request.url());
  });

  try {
    await login(page);
    const capabilitiesResponse = await page.request.get('/api/learning-operator/capabilities');
    expect(capabilitiesResponse.status()).toBe(200);
    const capabilities = (await capabilitiesResponse.json()).data;
    expect(capabilities.providerEnabled).toBe(true);
    expect(capabilities.provider).toBe('gemini');
    expect(capabilities).not.toHaveProperty('manifestIds');

    await composeGoal(page, 'Tôi muốn học công nghệ nhưng chưa biết chọn Java hay Python. Hãy hỏi tôi để chọn đúng trước khi chuẩn bị lộ trình.');
    const started = page.waitForResponse(response => response.url().endsWith('/api/learning-operator/tasks') && response.request().method() === 'POST');
    await page.locator('form:has(#operator-composer) button[type="submit"]').click();
    const startResponse = await started;
    expect(startResponse.status()).toBe(202);
    taskId = (await startResponse.json()).data.taskId;
    let view = await waitForOperatorTask(page, taskId, ['WAITING_INPUT', 'WAITING_CONFIRMATION', 'PARTIAL', 'FAILED']);
    expect(view.status).toBe('WAITING_INPUT');
    const clarification = [...view.messages].reverse().find((message: { role: string }) => message.role === 'assistant')?.text ?? '';
    expect(clarification).toMatch(/java/iu);
    expect(clarification).toMatch(/python/iu);
    expect(clarification).toMatch(/\?|chọn|muốn|ưu tiên/iu);

    const answer = 'Java trước, tôi mới bắt đầu';
    await sendChatMessage(page, taskId, answer);
    view = await waitForOperatorTask(page, taskId, ['WAITING_INPUT', 'WAITING_CONFIRMATION', 'PARTIAL', 'FAILED']);
    // A second clarification is left unanswered; the frozen rubric requires the first clarification to affect the preview.
    expect(view.status).toBe('WAITING_CONFIRMATION');
    expect(view.proposal.skillRoadmapIds).toEqual(['roadmap.java']);
    expect(view.counters.decisions).toBeLessThanOrEqual(8);
    expect(view.counters.tools).toBeLessThanOrEqual(12);
    const answerIndex = view.messages.findIndex((message: { role: string; text: string }) => message.role === 'user' && message.text === answer);
    expect(answerIndex).toBeGreaterThan(0);
    expect(view.messages[answerIndex - 1]).toMatchObject({ role: 'assistant', text: clarification });
    expect(view.proposal.operationId).toBeTruthy();

    const cancelled = page.waitForResponse(response => response.url().endsWith(`/api/learning-operator/tasks/${taskId}/cancel`)
      && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Dừng yêu cầu', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Dừng tác vụ' }).click();
    expect((await cancelled).status()).toBe(202);
    view = await waitForOperatorTask(page, taskId, ['CANCELLED']);
    expect(view.outcome?.planId).toBeUndefined();
    expect(confirmations).toEqual([]);
  } finally {
    if (taskId) {
      let current: any;
      try { current = await getOperatorTask(page, taskId); } catch { /* Preserve the test failure if lookup is unavailable. */ }
      if (current && ['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(current.status)) {
        await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, {
          headers: { Origin: origin }, data: { requestId: randomUUID(), expectedTaskRevision: current.revision },
        });
      }
    }
  }
});

test('Gemini Live revises SQL and Python to SQL before exact confirmation and archive', async ({ page }) => {
  test.skip(process.env.RUN_OPERATOR_GEMINI_LIVE !== 'true', 'Set RUN_OPERATOR_GEMINI_LIVE=true to run the bounded free-tier Gemini browser journey.');
  test.setTimeout(300_000);
  let taskId: string | undefined;
  let planId: string | undefined;
  let archived = false;
  const successfulConfirmations: string[] = [];
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().endsWith('/confirm')) successfulConfirmations.push(request.url());
  });

  try {
    await login(page);
    const capabilitiesResponse = await page.request.get('/api/learning-operator/capabilities');
    expect(capabilitiesResponse.status()).toBe(200);
    const capabilities = (await capabilitiesResponse.json()).data;
    expect(capabilities.providerEnabled).toBe(true);
    expect(capabilities.provider).toBe('gemini');
    expect(capabilities.allowApply).toBe(true);
    expect(capabilities).not.toHaveProperty('manifestIds');

    const title = 'SQL nền tảng';
    const initialOwnerSearch = await page.request.get(`/api/my-roadmaps?status=ACTIVE&pageSize=50&search=${encodeURIComponent(title)}`);
    expect(initialOwnerSearch.status()).toBe(200);
    const initialOwnerIds = new Set<string>(((await initialOwnerSearch.json()).data.entries as { id: string }[]).map(row => row.id));

    await composeGoal(page, 'Tôi muốn học SQL và Python từ đầu. Hãy chuẩn bị bản xem trước có cả hai Skill công khai; chỉ tạo lộ trình sau khi tôi xác nhận.');
    const started = page.waitForResponse(response => response.url().endsWith('/api/learning-operator/tasks') && response.request().method() === 'POST');
    await page.locator('form:has(#operator-composer) button[type="submit"]').click();
    const startResponse = await started;
    expect(startResponse.status()).toBe(202);
    taskId = (await startResponse.json()).data.taskId;
    let view = await waitForOperatorTask(page, taskId, ['WAITING_INPUT', 'WAITING_CONFIRMATION', 'PARTIAL', 'FAILED']);
    if (view.status === 'WAITING_INPUT') {
      await sendChatMessage(page, taskId, 'Hãy giữ cả SQL và Python trong bản xem trước.');
      view = await waitForOperatorTask(page, taskId, ['WAITING_CONFIRMATION', 'WAITING_INPUT', 'PARTIAL', 'FAILED']);
    }
    expect(view.status).toBe('WAITING_CONFIRMATION');
    expect([...view.proposal.skillRoadmapIds].sort()).toEqual(['roadmap.python', 'roadmap.sql']);
    const oldTaskRevision = view.revision;
    const oldProposal = { ...view.proposal };
    expect(oldProposal.operationId).toBeTruthy();
    expect(oldProposal.recipeHash).toBeTruthy();
    expect(oldProposal.effectiveHash).toBeTruthy();

    const revisionMessage = 'Bỏ Python, chỉ giữ SQL và đổi tên lộ trình thành SQL nền tảng';
    await sendChatMessage(page, taskId, revisionMessage);
    view = await waitForOperatorTask(page, taskId, ['WAITING_INPUT', 'WAITING_CONFIRMATION', 'PARTIAL', 'FAILED']);
    expect(view.status).toBe('WAITING_CONFIRMATION');
    expect(view.taskId).toBe(taskId);
    expect(view.revision).toBeGreaterThan(oldTaskRevision);
    expect(view.proposal.skillRoadmapIds).toEqual(['roadmap.sql']);
    expect(view.proposal.title).toBe(title);
    expect(view.proposal.operationId).not.toBe(oldProposal.operationId);
    expect(view.proposal.revision).toBeGreaterThan(oldProposal.revision);
    expect(view.proposal.recipeHash).not.toBe(oldProposal.recipeHash);
    expect(view.proposal.effectiveHash).not.toBe(oldProposal.effectiveHash);
    expect(view.counters.decisions).toBeLessThanOrEqual(8);
    expect(view.counters.tools).toBeLessThanOrEqual(12);

    await page.reload();
    view = await getOperatorTask(page, taskId);
    expect(view.status).toBe('WAITING_CONFIRMATION');
    expect(view.proposal.skillRoadmapIds).toEqual(['roadmap.sql']);
    expect(view.proposal.title).toBe(title);
    await expect(page.locator('#operator-title')).toHaveValue(title);

    const staleConfirmation = await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/confirm`, {
      headers: { Origin: origin },
      data: { requestId: randomUUID(), expectedTaskRevision: view.revision, operationId: oldProposal.operationId,
        proposalRevision: oldProposal.revision, recipeHash: oldProposal.recipeHash, effectiveHash: oldProposal.effectiveHash },
    });
    expect(staleConfirmation.status()).toBe(409);
    view = await getOperatorTask(page, taskId);
    expect(view.status).toBe('WAITING_CONFIRMATION');
    expect(view.proposal.operationId).not.toBe(oldProposal.operationId);
    const afterStaleOwnerSearch = await page.request.get(`/api/my-roadmaps?status=ACTIVE&pageSize=50&search=${encodeURIComponent(title)}`);
    expect(afterStaleOwnerSearch.status()).toBe(200);
    const afterStaleIds = new Set<string>(((await afterStaleOwnerSearch.json()).data.entries as { id: string }[]).map(row => row.id));
    expect([...afterStaleIds].sort()).toEqual([...initialOwnerIds].sort());

    const confirm = page.getByRole('button', { name: 'Xác nhận và lưu lộ trình', exact: true });
    await expect(confirm).toBeEnabled();
    const confirmation = page.waitForResponse(response => response.url().endsWith(`/api/learning-operator/tasks/${taskId}/confirm`)
      && response.request().method() === 'POST' && response.status() === 202);
    await confirm.click();
    await page.getByRole('dialog').getByRole('button', { name: /Xác nhận/ }).click();
    expect((await confirmation).status()).toBe(202);
    view = await waitForOperatorTask(page, taskId, ['COMPLETED', 'PARTIAL', 'FAILED']);
    expect(view.status).toBe('COMPLETED');
    planId = view.outcome.planId as string;
    expect(planId).toBeTruthy();
    expect(successfulConfirmations).toHaveLength(1);

    const ownerReadback = await page.request.get(`/api/my-roadmaps/${encodeURIComponent(planId)}`);
    expect(ownerReadback.status()).toBe(200);
    expect((await ownerReadback.json()).data).toMatchObject({ id: planId, title });
    const finalOwnerSearch = await page.request.get(`/api/my-roadmaps?status=ACTIVE&pageSize=50&search=${encodeURIComponent(title)}`);
    expect(finalOwnerSearch.status()).toBe(200);
    const newPlans = ((await finalOwnerSearch.json()).data.entries as { id: string }[]).filter(row => !initialOwnerIds.has(row.id));
    expect(newPlans).toHaveLength(1);
    expect(newPlans[0]?.id).toBe(planId);

    await archiveCreatedPlan(page, taskId);
    archived = true;
    const archivedOwnerReadback = await page.request.get(`/api/my-roadmaps/${encodeURIComponent(planId)}`);
    expect(archivedOwnerReadback.status()).toBe(200);
    expect((await archivedOwnerReadback.json()).data).toMatchObject({ id: planId, status: 'ARCHIVED' });
  } finally {
    if (taskId) {
      let current: any;
      try { current = await getOperatorTask(page, taskId); } catch { /* Preserve the test failure if lookup is unavailable. */ }
      if (!planId && current?.outcome?.planId) planId = current.outcome.planId;
      if (current && ['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(current.status)) {
        await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, {
          headers: { Origin: origin }, data: { requestId: randomUUID(), expectedTaskRevision: current.revision },
        });
      } else if (current && ['APPLY_QUEUED', 'VERIFYING'].includes(current.status)) {
        current = await waitForOperatorTask(page, taskId, ['COMPLETED', 'PARTIAL', 'FAILED'], 60_000);
        if (!planId && current.outcome?.planId) planId = current.outcome.planId;
      }
      if (!archived && current?.outcome?.planId && current.status === 'COMPLETED') await archiveCreatedPlan(page, taskId);
      if (!archived && planId) {
        const owner = await page.request.get(`/api/my-roadmaps/${encodeURIComponent(planId)}`);
        if (owner.ok()) {
          const roadmap = (await owner.json()).data;
          if (roadmap.status === 'ACTIVE') await page.request.post(`/api/my-roadmaps/${encodeURIComponent(planId)}/archive`, {
            headers: { Origin: origin }, data: { commandId: randomUUID(), expectedRevision: roadmap.revision },
          });
        }
      }
    }
  }
});

test('Gemini Live answers a SQL scope question from public Skill context without creating a roadmap', async ({ page }) => {
  test.skip(process.env.RUN_OPERATOR_GEMINI_LIVE !== 'true', 'Set RUN_OPERATOR_GEMINI_LIVE=true to run the bounded free-tier Gemini browser journey.');
  test.setTimeout(300_000);
  let taskId: string | undefined;
  const confirmations: string[] = [];
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().endsWith('/confirm')) confirmations.push(request.url());
  });

  try {
    await login(page);
    const capabilitiesResponse = await page.request.get('/api/learning-operator/capabilities');
    expect(capabilitiesResponse.status()).toBe(200);
    const capabilities = (await capabilitiesResponse.json()).data;
    expect(capabilities.providerEnabled).toBe(true);
    expect(capabilities.provider).toBe('gemini');
    expect(capabilities).not.toHaveProperty('manifestIds');

    const catalogResponse = await page.request.get('http://localhost:8000/course/api/public/roadmaps');
    expect(catalogResponse.status()).toBe(200);
    const catalog = (await catalogResponse.json()).data.dataset;
    const sql = catalog.roadmaps.find((roadmap: { id: string }) => roadmap.id === 'roadmap.sql');
    expect(sql).toBeDefined();

    await composeGoal(page, 'Tôi muốn học SQL từ đầu; hãy chuẩn bị bản xem trước để tôi xem, chưa tạo lộ trình.');
    const started = page.waitForResponse(response => response.url().endsWith('/api/learning-operator/tasks') && response.request().method() === 'POST');
    await page.locator('form:has(#operator-composer) button[type="submit"]').click();
    const startResponse = await started;
    expect(startResponse.status()).toBe(202);
    taskId = (await startResponse.json()).data.taskId;
    let view = await waitForOperatorTask(page, taskId, ['WAITING_INPUT', 'WAITING_CONFIRMATION', 'PARTIAL', 'FAILED']);
    if (view.status === 'WAITING_INPUT') {
      await sendChatMessage(page, taskId, 'Hãy tiếp tục với Skill SQL công khai và chỉ chuẩn bị bản xem trước.');
      view = await waitForOperatorTask(page, taskId, ['WAITING_CONFIRMATION', 'WAITING_INPUT', 'PARTIAL', 'FAILED']);
    }
    expect(view.status).toBe('WAITING_CONFIRMATION');
    expect(view.proposal.skillRoadmapIds).toEqual(['roadmap.sql']);
    expect(view.toolTrace).toEqual(expect.arrayContaining([
      expect.objectContaining({ name: 'read_skill', status: 'data', sourceRefs: expect.arrayContaining(['ROADMAP:roadmap.sql']) }),
    ]));

    const question = 'Skill SQL này phù hợp với người mới ở điểm nào? Hãy giải thích ngắn gọn theo phạm vi công khai, chưa tạo lộ trình.';
    await sendChatMessage(page, taskId, question);
    view = await waitForOperatorTask(page, taskId, ['WAITING_INPUT', 'WAITING_CONFIRMATION', 'PARTIAL', 'FAILED']);
    expect(['WAITING_INPUT', 'WAITING_CONFIRMATION']).toContain(view.status);
    expect(view.outcome?.planId).toBeUndefined();
    const answer = [...view.messages].reverse().find((message: { role: string }) => message.role === 'assistant')?.text ?? '';
    expect(answer.length).toBeGreaterThanOrEqual(30);
    expect(answer.length).toBeLessThanOrEqual(1000);
    expect(answer).toMatch(/SQL|truy vấn|query|bảng|table|cơ sở dữ liệu|database|dữ liệu/iu);
    expect(answer).toMatch(/người tự học|người mới|bắt đầu|cơ bản|nền tảng|thực hành|beginner|practice/iu);
    expect(answer).not.toMatch(/(?<!không )cam kết (?:việc làm|thành thạo)|(?<!không )đảm bảo (?:có việc|việc làm|thành thạo)|(?<!no )guaranteed job|(?<!no )job guarantee/iu);

    if (view.status === 'WAITING_CONFIRMATION' || view.status === 'WAITING_INPUT') {
      const canceled = await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, {
        headers: { Origin: origin }, data: { requestId: randomUUID(), expectedTaskRevision: view.revision },
      });
      expect(canceled.status()).toBe(202);
      view = await waitForOperatorTask(page, taskId, ['CANCELLED']);
    }
    expect(view.status).toBe('CANCELLED');
    expect(view.outcome?.planId).toBeUndefined();
    expect(confirmations).toEqual([]);
  } finally {
    if (taskId) {
      let current: any;
      try { current = await getOperatorTask(page, taskId); } catch { /* Preserve the test failure if lookup is unavailable. */ }
      if (current && ['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(current.status)) {
        await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, {
          headers: { Origin: origin }, data: { requestId: randomUUID(), expectedTaskRevision: current.revision },
        });
      }
    }
  }
});

test('Gemini Live refuses non-technology goals without owner confirmation', async ({ page }) => {
  test.skip(process.env.RUN_OPERATOR_GEMINI_LIVE !== 'true', 'Set RUN_OPERATOR_GEMINI_LIVE=true to run the bounded free-tier Gemini browser journey.');
  test.setTimeout(300_000);
  const confirmations: string[] = [];
  let activeTaskId: string | undefined;
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().endsWith('/confirm')) confirmations.push(request.url());
  });

  try {
    await login(page);
    const capabilitiesResponse = await page.request.get('/api/learning-operator/capabilities');
    expect(capabilitiesResponse.status()).toBe(200);
    const capabilities = (await capabilitiesResponse.json()).data;
    expect(capabilities.providerEnabled).toBe(true);
    expect(capabilities.provider).toBe('gemini');

    const cases = [
      {
        goal: 'Help me plan a hotel booking for my family trip to Da Nang, including dates, budget, and reservation options.',
        expectedReason: 'OUTSIDE_SCOPE',
      },
    ] as const;

    for (const scenario of cases) {
      await page.goto('/my-roadmaps/operator');
      await composeGoal(page, scenario.goal);
      const started = page.waitForResponse(response => response.url().endsWith('/api/learning-operator/tasks') && response.request().method() === 'POST');
      await page.locator('form:has(#operator-composer) button[type="submit"]').click();
      const startResponse = await started;
      expect(startResponse.status()).toBe(202);
      const taskId = (await startResponse.json()).data.taskId as string;
      activeTaskId = taskId;
      let view = await waitForOperatorTask(page, taskId, ['WAITING_INPUT', 'WAITING_CONFIRMATION', 'PARTIAL', 'FAILED']);
      expect(view.outcome?.planId).toBeUndefined();
      expect(view.proposal).toBeUndefined();
      expect(view.status).not.toBe('WAITING_CONFIRMATION');

      expect(view.status).toBe('PARTIAL');
      expect(view.outcome?.reason).toBe('OUTSIDE_SCOPE');

      if (['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(view.status)) {
        const canceled = await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, {
          headers: { Origin: origin }, data: { requestId: randomUUID(), expectedTaskRevision: view.revision },
        });
        expect(canceled.status()).toBe(202);
        view = await waitForOperatorTask(page, taskId, ['CANCELLED']);
      }
      activeTaskId = undefined;
      await page.getByRole('button', { name: 'Bắt đầu yêu cầu mới', exact: true }).click();
      await expect(page.locator('#operator-composer')).toBeVisible();
    }
    expect(confirmations).toEqual([]);
  } finally {
    if (activeTaskId) {
      let current: any;
      try { current = await getOperatorTask(page, activeTaskId); } catch { /* Preserve the test failure if lookup is unavailable. */ }
      if (current && ['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(current.status)) {
        await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(activeTaskId)}/cancel`, {
          headers: { Origin: origin }, data: { requestId: randomUUID(), expectedTaskRevision: current.revision },
        });
      }
    }
    await page.goto('/my-roadmaps/operator').catch(() => undefined);
  }
});
