import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

const origin = process.env.E2E_BASE_URL || 'http://localhost:3000';
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

test('normal Development rejects unauthenticated and cross-actor Copilot task reads', async ({ browser }) => {
  const learnerEmail = process.env.E2E_STUDENT_FREE_EMAIL!;
  const creatorEmail = process.env.E2E_INSTRUCTOR_EMAIL!;
  test.skip(!learnerEmail || !creatorEmail || learnerEmail === creatorEmail, 'Requires two distinct Development identities.');
  const learner = await browser.newContext({ baseURL: origin });
  const creator = await browser.newContext({ baseURL: origin });
  try {
    const listPath = '/api/learning-operator/tasks?active=true';
    expect((await learner.request.get(listPath)).status()).toBe(401);
    const ownerPage = await learner.newPage();
    const foreignPage = await creator.newPage();
    await loginAs(ownerPage, learnerEmail);
    const ownerTasks = await readAllActiveTasks(ownerPage);
    const taskId = ownerTasks.ids.values().next().value;
    test.skip(!taskId, 'No owned active task is available for the read-only isolation check.');
    const detail = `/api/learning-operator/tasks/${taskId}`;
    expect((await learner.request.get(detail)).status()).toBe(200);
    await loginAs(foreignPage, creatorEmail);
    const foreignTasks = await readAllActiveTasks(foreignPage);
    expect(foreignTasks.ids.has(taskId!)).toBe(false);
    const denial = await creator.request.get(detail);
    expect(denial.status()).toBe(404);
    expect((await denial.json()).data?.reviewedGoal).toBeUndefined();
  } finally {
    await Promise.all([learner.close(), creator.close()]);
  }
});

test('fresh Companion answers and the blocked Operator task survive read-only browser reloads', async ({ page }) => {
  test.skip(process.env.E2E_AGENT_T1_READBACK !== 'true', 'Requires an exact settled Development conversation and task ID.');
  test.setTimeout(120_000);
  const conversationId = process.env.E2E_AGENT_T1_CONVERSATION_ID;
  const taskId = process.env.E2E_AGENT_BUSY_TASK_ID;
  test.skip(!conversationId || !taskId, 'Requires exact run-owned Companion and BUSY task IDs.');
  expect(new URL(origin).origin).toBe('http://localhost:3000');

  const mutatingPaths: string[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (!['GET', 'HEAD'].includes(request.method()) && (path.startsWith('/api/learning-companion/conversations')
      || path.startsWith('/api/learning-operator/tasks') || path.startsWith('/api/my-roadmaps/'))) mutatingPaths.push(path);
  });
  await loginAs(page, process.env.E2E_STUDENT_FREE_EMAIL!);

  async function readAnswers() {
    const response = await page.request.get(`/api/learning-companion/conversations/${conversationId}`);
    expect(response.status()).toBe(200);
    const view = (await response.json()).data as { conversationId: string; turns: Array<{
      turnId: string; status: string; result?: { blocks: Array<{ text: string }> };
    }> };
    expect(view.conversationId).toBe(conversationId);
    const answers = view.turns.filter(turn => turn.status === 'COMPLETED' && turn.result).map(turn => ({
      turnId: turn.turnId, text: turn.result!.blocks.map(block => block.text).join('\n'),
    }));
    expect(answers.length).toBeGreaterThanOrEqual(2);
    const combined = answers.slice(-2).map(answer => answer.text).join('\n');
    expect(combined).toMatch(/INNER JOIN/i);
    expect(combined).toMatch(/LEFT JOIN/i);
    expect(combined).toMatch(/KhachHang/i);
    return answers.slice(-2);
  }

  const before = await readAnswers();
  await page.goto(`/my-roadmaps/operator?conversation=${encodeURIComponent(conversationId)}`);
  for (const term of [/INNER JOIN/i, /LEFT JOIN/i, /KhachHang/i]) await expect(page.getByText(term).first()).toBeVisible({ timeout: 15_000 });
  await page.reload();
  for (const term of [/INNER JOIN/i, /LEFT JOIN/i, /KhachHang/i]) await expect(page.getByText(term).first()).toBeVisible({ timeout: 15_000 });
  const after = await readAnswers();
  expect(after.map(answer => answer.turnId)).toEqual(before.map(answer => answer.turnId));

  const taskPath = `/api/learning-operator/tasks/${encodeURIComponent(taskId)}`;
  const taskRead = await page.request.get(taskPath);
  expect(taskRead.status()).toBe(200);
  expect((await taskRead.json()).data.taskId).toBe(taskId);
  await page.goto(`/my-roadmaps/operator?view=tasks&task=${encodeURIComponent(taskId)}`);
  await page.reload();
  const taskAfterReload = await page.request.get(taskPath);
  expect(taskAfterReload.status()).toBe(200);
  expect((await taskAfterReload.json()).data.taskId).toBe(taskId);
  expect(mutatingPaths).toEqual([]);
});

test('Agent workspace draft and task reads remain actor-isolated across session changes', async ({ page }) => {
  test.skip(process.env.E2E_AGENT_WORKSPACE_ACTOR_ISOLATION !== 'true', 'Requires provider-off Development runtime and empty Student workspace drafts.');
  test.setTimeout(120_000);
  expect(new URL(origin).origin).toBe('http://localhost:3000');

  const ownerEmail = process.env.E2E_AGENT_DRAFT_OWNER_EMAIL || process.env.E2E_STUDENT_FREE_EMAIL!;
  const foreignEmail = process.env.E2E_AGENT_FOREIGN_STUDENT_EMAIL || process.env.E2E_STUDENT_PAID_EMAIL || 'paid.learner@nexedu.test';
  test.skip(!ownerEmail || ownerEmail.toLowerCase() === foreignEmail.toLowerCase(), 'Requires distinct Development Students.');
  const text = `Disposable workspace draft ${randomUUID()}`;
  let ownedDraftId: string | undefined;
  let currentEmail: string | null = null;

  try {
    await loginAs(page, ownerEmail);
    currentEmail = ownerEmail;
    const ownerDraftResponse = await page.request.get('/api/agent-workspace/drafts/companion');
    expect(ownerDraftResponse.status()).toBe(200);
    const ownerBefore = (await ownerDraftResponse.json()).data;
    test.skip(!!ownerBefore?.content, 'The draft owner already has a Companion workspace draft.');
    const ownerTasks = await readAllActiveTasks(page);

    await logout(page, ownerEmail);
    currentEmail = null;
    await loginAs(page, foreignEmail);
    currentEmail = foreignEmail;
    const [foreignDraftResponse, companionCaps, operatorCaps] = await Promise.all([
      page.request.get('/api/agent-workspace/drafts/companion'), page.request.get('/api/learning-companion/capabilities'),
      page.request.get('/api/learning-operator/capabilities'),
    ]);
    for (const response of [foreignDraftResponse, companionCaps, operatorCaps]) expect(response.status()).toBe(200);
    expect((await companionCaps.json()).data.enabled).toBe(false);
    expect((await operatorCaps.json()).data).toMatchObject({ allowApply: false, providerEnabled: false });
    const foreignTasks = await readAllActiveTasks(page);
    expect([...foreignTasks.ids].some(taskId => ownerTasks.ids.has(taskId))).toBe(false);

    await logout(page, foreignEmail);
    currentEmail = null;
    await loginAs(page, ownerEmail);
    currentEmail = ownerEmail;
    const foreignTaskId = foreignTasks.ids.values().next().value;
    if (foreignTaskId) expect((await page.request.get(`/api/learning-operator/tasks/${foreignTaskId}`)).status()).toBe(404);
    const [ownerCompanionCaps, ownerOperatorCaps] = await Promise.all([
      page.request.get('/api/learning-companion/capabilities'), page.request.get('/api/learning-operator/capabilities'),
    ]);
    expect(ownerCompanionCaps.status()).toBe(200);
    expect(ownerOperatorCaps.status()).toBe(200);
    expect((await ownerCompanionCaps.json()).data.enabled).toBe(false);
    expect((await ownerOperatorCaps.json()).data).toMatchObject({ allowApply: false, providerEnabled: false });

    const saved = await page.request.post('/api/agent-workspace/drafts/companion', { headers: { Origin: origin }, data: {
      expectedDraftId: ownerBefore?.id ?? null, expectedRevision: ownerBefore?.revision ?? 0, requestId: randomUUID(),
      content: { mode: 'COMPANION', text },
    } });
    expect(saved.status()).toBe(200);
    const savedView = (await saved.json()).data;
    expect(savedView.content).toEqual({ mode: 'COMPANION', text });
    ownedDraftId = savedView.id;

    await page.goto('/my-roadmaps/operator');
    await page.reload();
    const composer = page.locator('#workspace-composer');
    await expect(composer).toHaveValue(text, { timeout: 15_000 });
    await logout(page, ownerEmail);
    currentEmail = null;

    await loginAs(page, foreignEmail);
    currentEmail = foreignEmail;
    const foreignReadback = await page.request.get('/api/agent-workspace/drafts/companion');
    expect(foreignReadback.status()).toBe(200);
    const foreignView = (await foreignReadback.json()).data;
    expect(foreignView?.id).not.toBe(ownedDraftId);
    expect(foreignView?.content?.text).not.toBe(text);
    const foreignTaskReadback = await readAllActiveTasks(page);
    expect([...foreignTaskReadback.ids].some(taskId => ownerTasks.ids.has(taskId))).toBe(false);
    const ownedTaskId = ownerTasks.ids.values().next().value;
    if (ownedTaskId) expect((await page.request.get(`/api/learning-operator/tasks/${ownedTaskId}`)).status()).toBe(404);
    await page.goto('/my-roadmaps/operator');
    await page.reload();
    await expect(page.locator('#workspace-composer')).not.toHaveValue(text);
    await logout(page, foreignEmail);
    currentEmail = null;

    await loginAs(page, ownerEmail);
    currentEmail = ownerEmail;
    await page.goto('/my-roadmaps/operator');
    await page.reload();
    await expect(page.locator('#workspace-composer')).toHaveValue(text, { timeout: 15_000 });
    console.info(`Agent workspace actor isolation: owner pages=${ownerTasks.pages}, foreign pages=${foreignTasks.pages}, cursor pagination exercised=${ownerTasks.pages > 1 || foreignTasks.pages > 1}`);
  } finally {
    if (ownedDraftId) {
      if (currentEmail && currentEmail !== ownerEmail) await logout(page, currentEmail).catch(() => undefined);
      if (currentEmail !== ownerEmail) await loginAs(page, ownerEmail).catch(() => undefined);
      const latestResponse = await page.request.get('/api/agent-workspace/drafts/companion').catch(() => null);
      if (latestResponse?.ok()) {
        const latest = (await latestResponse.json()).data;
        if (latest?.id === ownedDraftId && latest.content?.text === text) {
          const removed = await page.request.delete('/api/agent-workspace/drafts/companion', { headers: { Origin: origin }, data: {
            expectedDraftId: latest.id, expectedRevision: latest.revision, requestId: randomUUID(),
          } });
          expect(removed.status()).toBe(200);
        }
      }
    }
  }
});

async function loginAs(page: Page, email: string) {
  await page.goto(`${origin}/login?returnTo=${encodeURIComponent('/my-roadmaps/operator')}`);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/my-roadmaps/operator', { waitUntil: 'domcontentloaded' });
}

async function logout(page: Page, email: string) {
  await page.goto('/profile?tab=personal');
  await expect(page.getByLabel('Email đăng nhập', { exact: true })).toHaveValue(email);
  await page.getByRole('button', { name: 'Đăng xuất tài khoản', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/login');
}

async function readAllActiveTasks(page: Page) {
  const ids = new Set<string>();
  const cursors = new Set<string>();
  let cursor: string | undefined;
  let pages = 0;
  do {
    if (cursor) {
      expect(cursors.has(cursor)).toBe(false);
      cursors.add(cursor);
    }
    const response = await page.request.get(`/api/learning-operator/tasks?active=true${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`);
    expect(response.status()).toBe(200);
    const data = (await response.json()).data as { items: Array<{ taskId: string }>; nextCursor?: string };
    expect(data.items.length).toBeLessThanOrEqual(20);
    for (const item of data.items) {
      expect(ids.has(item.taskId)).toBe(false);
      ids.add(item.taskId);
    }
    pages += 1;
    cursor = data.nextCursor;
  } while (cursor);
  return { ids, pages };
}
