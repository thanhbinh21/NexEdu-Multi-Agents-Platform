import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test, type Page } from '@playwright/test';
import type { ResearchViewV1 } from '@lms/types';
import { COMPANION_BOUNDS, COMPANION_SHARED_CONSENT_SCOPE } from '../../../packages/types/src/learning-companion';
import { buildAiContextPacket } from '../../../services/ai-service/src/learning-companion/unified-context';
import { PrismaService } from '../../../services/ai-service/src/infrastructure/prisma/prisma.service';

const origin = process.env.E2E_BASE_URL || 'http://localhost:3000';
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

for (const kind of ['ANALYSIS', 'REVIEW'] as const) {
  test(`Group 02 closure LIVE Main follow-up after completed ${kind}`, async ({ page }) => {
    test.skip(process.env.E2E_G2_CLOSURE_LIVE !== 'true', 'Explicit Group02 closure Development LIVE authorization only.');
    test.setTimeout(240_000);
    await login(page, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');
    await expect.poll(async () => (await aiRequest(page, '/api/learning-companion/capabilities')).status(),
      { timeout: 30_000, intervals: [1_000, 2_000] }).toBe(200);
    const conversationId = kind === 'ANALYSIS' ? 'e9e1f3a2-246b-4feb-a117-53376d332f3b' : '86771ca1-5c6a-4740-90ae-941d59d803eb';
    const view = async () => (await (await aiRequest(page, `/api/learning-companion/conversations/${conversationId}`)).json()).data;
    if (kind === 'ANALYSIS') {
      const tasks = (await (await aiRequest(page, `/api/learning-companion/tasks?conversationId=${conversationId}&limit=25`)).json()).data.items;
      expect(tasks).toContainEqual(expect.objectContaining({ kind: 'KNOWLEDGE_ANALYST', status: 'COMPLETED' }));
    } else {
      const sessionPath = `/api/learning-companion/conversations/${conversationId}/sessions/14d2d93c-21d4-4a56-973b-9931b90dff86`;
      const response = await aiRequest(page, sessionPath);
      expect(response.status()).toBe(200);
      const session = (await response.json()).data;
      if (session.status === 'ACTIVE') {
        const finished = await aiRequest(page, `${sessionPath}/finish`, 'POST', {
          schemaVersion: 2, requestId: randomUUID(), expectedRevision: session.revision,
          ...(session.openQuestionId ? { questionId: session.openQuestionId } : {}),
        });
        expect(finished.status()).toBe(202);
      }
      await expect.poll(async () => (await (await aiRequest(page, sessionPath)).json()).data.status,
        { timeout: 120_000, intervals: [1_000, 2_000, 3_000] }).toBe('COMPLETED');
    }
    const current = await view();
    const response = await aiRequest(page, `/api/learning-companion/conversations/${conversationId}/turns`, 'POST', {
      requestId: randomUUID(), expectedRevision: current.revision,
      text: kind === 'ANALYSIS'
        ? 'Sau phần phân tích vừa rồi, giải thích ngắn vai trò của transaction PostgreSQL trong quản lý mượn sách và cho một ví dụ đơn giản. Dùng kiến thức Catalog nếu có, không mở phân tích mới.'
        : 'Sau phần ôn tập vừa rồi, giải thích ngắn sự khác nhau giữa INNER JOIN và LEFT JOIN với một ví dụ quản lý thư viện. Không mở phiên ôn tập mới.',
    });
    expect(response.status()).toBe(202);
    const { turnId } = (await response.json()).data;
    let turn: any;
    await expect.poll(async () => {
      turn = (await view()).turns.find((t: any) => t.turnId === turnId);
      return turn?.status;
    }, { timeout: 180_000, intervals: [1_000, 2_000, 3_000] }).toMatch(/COMPLETED|FAILED|UNKNOWN|CANCELLED/);
    console.log(JSON.stringify({ evidence: 'G2_CLOSURE_FOLLOWUP', kind, conversationId, turnId, status: turn.status, reason: turn.reason }));
    expect(turn.status).toBe('COMPLETED');
    await page.goto(`${origin}/ai?conversation=${conversationId}`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#workspace-composer')).toBeEditable({ timeout: 30_000 });
    expect((await view()).turns.find((t: any) => t.turnId === turnId)?.status).toBe('COMPLETED');
    const { resolveAndVerifyDevelopmentTargets } = await new Function('specifier', 'return import(specifier)')(
      pathToFileURL(resolve('scripts/lib/development-targets.mjs')).href);
    const [target] = await resolveAndVerifyDevelopmentTargets(['ai']);
    process.env.DATABASE_URL_AI = target.connectionString;
    const db = new PrismaService();
    try {
      const run = await db.aiUnifiedRun.findUniqueOrThrow({ where: { turnId } });
      expect(run.status).toBe('COMPLETED');
      const steps = await db.aiRunStepReservation.findMany({ where: { runId: run.id } });
      expect(steps.length).toBeGreaterThan(0);
      expect(steps.every(step => step.status === 'SETTLED')).toBe(true);
      const requests = await db.aiProviderRequest.findMany({ where: { requestId: { in: steps.flatMap(step => step.providerRequestId ? [step.providerRequestId] : []) } },
        include: { attempts: true } });
      expect(requests.every(request => request.status === 'SETTLED' && request.attempts.length > 0)).toBe(true);
      console.log(JSON.stringify({ evidence: 'G2_CLOSURE_ACCOUNTING', kind, turnId, runId: run.id,
        requests: requests.map(request => ({ requestId: request.requestId, status: request.status, provider: request.provider, model: request.model,
          attempts: request.attempts.map(attempt => ({ id: attempt.attemptId, state: attempt.dispatchState,
            input: attempt.observedInputTokens, output: attempt.observedOutputTokens, usdMicros: attempt.observedUsdMicros })) })) }));
    } finally { await db.$disconnect(); }
  });
}

test('Group 02 opens the completed LIVE Analysis result and expands its workspace', async ({ page }) => {
  test.skip(process.env.E2E_G2_ANALYSIS_READBACK !== 'true', 'Exact completed Group02 task only.');
  test.setTimeout(120_000);
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');
  const conversationId = 'e9e1f3a2-246b-4feb-a117-53376d332f3b';
  const response = await aiRequest(page, `/api/learning-companion/tasks?conversationId=${conversationId}&limit=25`);
  const task = (await response.json()).data.items.find((item: any) => item.id === '8917591c-1e7d-4486-8675-4eab2b11ad81');
  expect(task.status).toBe('COMPLETED');
  expect(task.artifactId).toBeTruthy();
  const artifactResponse = await aiRequest(page, `/api/learning-companion/conversations/${conversationId}/artifacts/${task.artifactId}`);
  const artifact = (await artifactResponse.json()).data;
  expect(artifact.status).toBe('AVAILABLE');
  expect(artifact.body.length).toBeGreaterThan(200);
  await page.goto(`${origin}/ai?conversation=${conversationId}&artifact=${task.artifactId}`, { waitUntil: 'domcontentloaded' });
  const panel = page.locator('[aria-labelledby="unified-workspace-focus-title"]');
  await expect(panel).toBeVisible({ timeout: 30_000 });
  await page.screenshot({ path: '.tmp/product-completion/group02/live-analysis-result.png', fullPage: true });
  await page.getByRole('button', { name: 'Mở rộng Workspace', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Thu về chia đôi', exact: true })).toBeVisible();
  await page.screenshot({ path: '.tmp/product-completion/group02/live-analysis-expanded.png', fullPage: true });
  console.log(JSON.stringify({ evidence: 'G2_LIVE_ANALYSIS_READBACK', conversationId, taskId: task.id,
    artifactId: task.artifactId, status: artifact.status, bodyChars: artifact.body.length }));
});

test('Group 02 recalls corrected memory after runtime restart without a provider request', async ({ page }) => {
  test.skip(process.env.E2E_G2_RESTART_RECALL !== 'true', 'Run after the approved runtime restart.');
  test.setTimeout(120_000);
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');
  const cap = (await (await aiRequest(page, '/api/learning-companion/capabilities')).json()).data.unifiedConsentProfile;
  const created = await aiRequest(page, '/api/learning-companion/conversations', 'POST', { requestId: randomUUID(),
    engineVersion: 'UNIFIED_V1', workflowMode: 'CHAT', consent: { accepted: true, termsVersion: cap.termsVersion, profileVersion: cap.profileVersion } });
  expect(created.status()).toBe(201);
  const conversation = (await created.json()).data;
  const sent = await aiRequest(page, `/api/learning-companion/conversations/${conversation.conversationId}/turns`, 'POST', {
    requestId: randomUUID(), expectedRevision: conversation.revision, text: 'Bạn nhớ gì về tôi?',
  });
  expect(sent.status()).toBe(202);
  const turnId = (await sent.json()).data.turnId;
  let turn: any;
  await expect.poll(async () => {
    const view = (await (await aiRequest(page, `/api/learning-companion/conversations/${conversation.conversationId}`)).json()).data;
    turn = view.turns.find((t: any) => t.turnId === turnId);
    return turn?.status;
  }, { timeout: 60_000, intervals: [1_000, 2_000] }).toBe('COMPLETED');
  expect(turn.answerOrigin).toBe('LOCAL');
  expect(JSON.stringify(turn.result)).toMatch(/platform engineering/iu);
  expect(JSON.stringify(turn.result)).not.toContain('Mục tiêu của mình là trở thành lập trình viên frontend.');
  console.log(JSON.stringify({ evidence: 'G2_LIVE_RESTART_RECALL', conversationId: conversation.conversationId, turnId, result: turn.result }));
});

test('Group 02 forgets exact verification source conversations through owner deletion', async ({ page }) => {
  const ids = process.env.E2E_G2_FORGET_CONVERSATIONS?.split(',').filter(Boolean);
  test.skip(!ids?.length, 'Exact owned verification IDs required.');
  test.setTimeout(120_000);
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');
  for (const id of ids!) {
    expect(id).toMatch(/^[a-f0-9-]{36}$/);
    const response = await aiRequest(page, `/api/learning-companion/conversations/${id}`, 'DELETE');
    expect(response.status()).toBe(200);
    console.log(JSON.stringify({ evidence: 'G2_LIVE_SOURCE_FORGOTTEN', conversationId: id }));
  }
});

test('Group 02 cancels its undispatched verification turn through the owner route', async ({ page }) => {
  const conversationId = process.env.E2E_G2_CANCEL_CONVERSATION;
  test.skip(!conversationId, 'Exact Group 02 verification conversation only.');
  test.setTimeout(120_000);
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');
  const view = (await (await aiRequest(page, `/api/learning-companion/conversations/${conversationId}`)).json()).data;
  const turn = view.turns.find((item: any) => item.status === 'QUEUED');
  expect(turn).toBeTruthy();
  const response = await aiRequest(page, `/api/learning-companion/conversations/${conversationId}/turns/${turn.turnId}/cancel`, 'POST', {
    requestId: randomUUID(), expectedRevision: view.revision,
  });
  expect(response.status()).toBe(200);
  const result = (await response.json()).data;
  expect(result.status).toBe('CANCELLED');
  console.log(JSON.stringify({ evidence: 'G2_OWNER_CANCEL_UNDISPATCHED', conversationId, turnId: turn.turnId, status: result.status }));
});

test('Group 02 LIVE durable conversation memory and selective personalization', async ({ page }) => {
  test.skip(process.env.E2E_G2_LIVE !== 'true', 'Explicit Group 02 Development LIVE authorization only.');
  test.setTimeout(480_000);
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');
  const cap = (await (await aiRequest(page, '/api/learning-companion/capabilities')).json()).data;
  const profile = cap.unifiedConsentProfile;
  expect(profile).toBeTruthy();
  const conversations: string[] = [];
  const create = async () => {
    const response = await aiRequest(page, '/api/learning-companion/conversations', 'POST', {
      requestId: randomUUID(), engineVersion: 'UNIFIED_V1', workflowMode: 'CHAT',
      consent: { accepted: true, termsVersion: profile.termsVersion, profileVersion: profile.profileVersion },
    });
    expect(response.status()).toBe(201);
    const data = (await response.json()).data;
    conversations.push(data.conversationId);
    return data.conversationId as string;
  };
  const send = async (conversationId: string, text: string) => {
    const current = (await (await aiRequest(page, `/api/learning-companion/conversations/${conversationId}`)).json()).data;
    const response = await aiRequest(page, `/api/learning-companion/conversations/${conversationId}/turns`, 'POST', {
      requestId: randomUUID(), expectedRevision: current.revision, text,
    });
    expect(response.status()).toBe(202);
    const accepted = (await response.json()).data;
    let turn: any;
    await expect.poll(async () => {
      const view = (await (await aiRequest(page, `/api/learning-companion/conversations/${conversationId}`)).json()).data;
      turn = view.turns?.find((item: any) => item.turnId === accepted.turnId);
      return turn?.status;
    }, { timeout: 100_000, intervals: [1_000, 2_000, 3_000] }).toMatch(/COMPLETED|FAILED|UNKNOWN|CANCELLED/);
    console.log(JSON.stringify({ evidence: 'G2_LIVE_TURN', conversationId, turnId: accepted.turnId,
      status: turn.status, reason: turn.reason, answer: turn.answer ?? turn.result }));
    expect(turn.status).toBe('COMPLETED');
    return turn;
  };
  const first = await create();
  await send(first, 'Mình muốn học TypeScript để xây dựng giao diện thư viện. Mục tiêu của mình là trở thành lập trình viên frontend. Hãy gợi ý ngắn một bước đầu tiên.');
  const second = await create();
  const recall = await send(second, 'Bạn nhớ gì về tôi?');
  expect(JSON.stringify(recall)).toMatch(/TypeScript|frontend|thư viện/iu);
  await send(second, 'Dựa trên mục tiêu của tôi, tôi nên học gì tiếp về TypeScript? Trả lời ngắn và phân biệt điều tôi tự khai với năng lực đã xác minh.');
  await send(second, 'Mình đổi mục tiêu từ frontend sang platform engineering. Mình muốn học Kubernetes để quản lý hạ tầng. Hãy gợi ý ngắn một bước tiếp theo.');
  const third = await create();
  const updated = await send(third, 'Bạn nhớ gì về tôi?');
  expect(JSON.stringify(updated)).toMatch(/platform engineering|Kubernetes/iu);
  expect(JSON.stringify(updated)).not.toContain('Mục tiêu của mình là trở thành lập trình viên frontend.');
  await send(third, 'Giải thích LEFT JOIN trong SQL bằng một câu.');
  await page.goto(`${origin}/ai?conversation=${third}`, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#workspace-composer')).toBeVisible();
  await page.screenshot({ path: '.tmp/product-completion/group02/live-memory-desktop.png', fullPage: true });
  const { resolveAndVerifyDevelopmentTargets } = await new Function('specifier', 'return import(specifier)')(
    pathToFileURL(resolve('scripts/lib/development-targets.mjs')).href);
  const [target] = await resolveAndVerifyDevelopmentTargets(['ai']);
  process.env.DATABASE_URL_AI = target.connectionString;
  const db = new PrismaService();
  try {
    const runs = await db.aiUnifiedRun.findMany({ where: { conversationId: { in: conversations } } });
    const packets = runs.map(run => run.contextPacket as any).filter(Boolean);
    const generic = packets.find(packet => packet.goal === 'Giải thích LEFT JOIN trong SQL bằng một câu.');
    expect(generic).toBeTruthy();
    expect(generic.personalization).toBeUndefined();
    expect(generic.constraints).toEqual([]);
    expect(packets.some(packet => packet.goal?.includes('Dựa trên mục tiêu') && packet.personalization?.memoryRefs?.length > 0)).toBe(true);
    const firstConversation = await db.learningCompanionConversation.findUniqueOrThrow({ where: { id: first } });
    const notes = await db.aiLearnerMemory.findMany({ where: { ownerId: firstConversation.ownerId,
      conversationId: { in: conversations } }, select: { id: true, kind: true, topic: true, observation: true, revision: true,
      sourceTurnId: true, sourceRevision: true, tombstonedAt: true } });
    expect(notes.some(note => note.tombstonedAt && note.observation === null)).toBe(true);
    console.log(JSON.stringify({ evidence: 'G2_LIVE_MEMORY_DB', conversations, notes,
      selections: packets.map(packet => ({ goal: packet.goal, personalization: packet.personalization })) }));
  } finally { await db.$disconnect(); }
  console.log(JSON.stringify({ evidence: 'G2_LIVE_MEMORY_CONVERSATIONS', conversations }));
});

async function login(page: Page, email: string, returnTo = '/my-roadmaps/operator') {
  await page.goto(`${origin}/login?returnTo=${encodeURIComponent(returnTo)}`, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  const targetPath = new URL(returnTo, origin).pathname;
  await page.waitForURL((url) => url.pathname === targetPath, { waitUntil: 'domcontentloaded', timeout: 60_000 });
}

test('Group 02 LIVE Analysis and Review allow another conversation while background work runs', async ({ page }) => {
  test.skip(process.env.E2E_G2_CONCURRENT_LIVE !== 'true', 'Explicit Group 02 LIVE verification only.');
  test.setTimeout(600_000);
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');
  const cap = (await (await aiRequest(page, '/api/learning-companion/capabilities')).json()).data.unifiedConsentProfile;
  const create = async () => {
    const response = await aiRequest(page, '/api/learning-companion/conversations', 'POST', { requestId: randomUUID(),
      engineVersion: 'UNIFIED_V1', workflowMode: 'CHAT', consent: { accepted: true, termsVersion: cap.termsVersion, profileVersion: cap.profileVersion } });
    expect(response.status()).toBe(201);
    return (await response.json()).data;
  };
  const view = async (id: string) => (await (await aiRequest(page, `/api/learning-companion/conversations/${id}`)).json()).data;
  const send = async (id: string, text: string) => {
    const current = await view(id);
    const response = await aiRequest(page, `/api/learning-companion/conversations/${id}/turns`, 'POST', {
      requestId: randomUUID(), expectedRevision: current.revision, text,
    });
    expect(response.status()).toBe(202);
    return (await response.json()).data.turnId as string;
  };
  const finished = async (id: string, turnId: string) => {
    let turn: any;
    await expect.poll(async () => { turn = (await view(id)).turns.find((t: any) => t.turnId === turnId); return turn?.status; },
      { timeout: 180_000, intervals: [1_000, 2_000, 3_000] }).toMatch(/COMPLETED|FAILED|UNKNOWN|CANCELLED/);
    console.log(JSON.stringify({ evidence: 'G2_CONCURRENT_TURN', conversationId: id, turnId, status: turn.status, reason: turn.reason }));
    expect(turn.status).toBe('COMPLETED');
  };
  for (const kind of ['ANALYSIS', 'REVIEW'] as const) {
    if (process.env.E2E_G2_CONCURRENCY_KIND && process.env.E2E_G2_CONCURRENCY_KIND !== kind) continue;
    const existingAnalysisId = kind === 'ANALYSIS' ? process.env.E2E_G2_EXISTING_ANALYSIS_CONVERSATION : undefined;
    const a = existingAnalysisId ? await view(existingAnalysisId) : await create();
    const b = await create();
    await page.goto(`${origin}/ai?conversation=${b.conversationId}`, { waitUntil: 'domcontentloaded' });
    await expect(page.locator('#workspace-composer')).toBeEditable({ timeout: 25_000 });
    await view(b.conversationId);
    const startedAt = new Date().toISOString();
    let aTurn: string | undefined, sessionId: string | undefined;
    if (kind === 'ANALYSIS') {
      aTurn = await send(a.conversationId, 'Hãy nhờ Knowledge Analyst phân tích chuyên sâu và so sánh PostgreSQL với MongoDB cho hệ thống thư viện, bắt buộc đánh giá transaction, toàn vẹn dữ liệu và độ phức tạp vận hành. Cần nguồn chính thức và kết luận theo từng tiêu chí.');
      await expect.poll(async () => {
        const response = await aiRequest(page, `/api/learning-companion/tasks?conversationId=${a.conversationId}&limit=25`);
        const tasks = (await response.json()).data?.items ?? [];
        return tasks.some((t: any) => t.kind === 'KNOWLEDGE_ANALYST' && ['QUEUED', 'RUNNING'].includes(t.status));
      }, { timeout: 120_000, intervals: [1_000, 2_000] }).toBe(true);
    } else {
      const response = await aiRequest(page, `/api/learning-companion/conversations/${a.conversationId}/sessions`, 'POST', {
        schemaVersion: 2, requestId: randomUUID(), expectedRevision: a.revision,
        goal: 'Ôn tập PostgreSQL JOIN ở mức cơ bản', depth: 'SIMPLE',
      });
      expect(response.status()).toBe(202);
      sessionId = (await response.json()).data.id;
    }
    const bSentAt = new Date().toISOString();
    await expect(page.locator('#workspace-composer')).toBeEditable({ timeout: 20_000 });
    await page.locator('#workspace-composer').fill('HTTP 404 có nghĩa là gì? Trả lời một câu ngắn.');
    const [bResponse] = await Promise.all([
      page.waitForResponse(response => response.request().method() === 'POST'
        && new URL(response.url()).pathname === `/api/learning-companion/conversations/${b.conversationId}/turns`),
      page.getByRole('button', { name: 'Gửi', exact: true }).click(),
    ]);
    expect(bResponse.status()).toBe(202);
    const bTurn = (await bResponse.json()).data.turnId as string;
    await expect(page.locator(`a[href*="conversation=${a.conversationId}"]`).first()).toBeVisible({ timeout: 20_000 });
    const activityResponse = await aiRequest(page, `/api/learning-companion/history?kind=CONVERSATION&includeActivity=true&conversationId=${a.conversationId}`);
    const activity = (await activityResponse.json()).data.items[0].activity.state;
    await expect(page.locator(`a[href*="conversation=${a.conversationId}"]`).first().locator('..'))
      .toHaveAttribute('data-activity-state', activity, { timeout: 10_000 });
    await page.screenshot({ path: `.tmp/product-completion/group02/live-${kind.toLowerCase()}-background.png`, fullPage: true });
    await finished(b.conversationId, bTurn);
    if (aTurn) await finished(a.conversationId, aTurn);
    if (kind === 'ANALYSIS') {
      let task: any;
      await expect.poll(async () => {
        const response = await aiRequest(page, `/api/learning-companion/tasks?conversationId=${a.conversationId}&limit=25`);
        task = (await response.json()).data?.items?.find((item: any) => item.kind === 'KNOWLEDGE_ANALYST');
        return task?.status;
      }, { timeout: 180_000, intervals: [2_000, 3_000] }).toBe('COMPLETED');
      await page.goto(`${origin}/ai?conversation=${a.conversationId}&job=${task.id}`, { waitUntil: 'domcontentloaded' });
      await expect(page.locator('[aria-labelledby="unified-workspace-focus-title"]')).toBeVisible();
      await page.screenshot({ path: '.tmp/product-completion/group02/live-analysis-result.png', fullPage: true });
      await page.getByRole('button', { name: 'Mở rộng Workspace', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Thu về chia đôi', exact: true })).toBeVisible();
      await page.screenshot({ path: '.tmp/product-completion/group02/live-analysis-expanded.png', fullPage: true });
      await page.getByRole('button', { name: 'Thu về chia đôi', exact: true }).click();
    }
    if (sessionId) {
      let session: any;
      await expect.poll(async () => { session = (await (await aiRequest(page,
        `/api/learning-companion/conversations/${a.conversationId}/sessions/${sessionId}`)).json()).data;
        return session.pendingTurnId ? 'PENDING' : session.stage;
      }, { timeout: 180_000, intervals: [2_000, 3_000] }).toBe('QUESTION');
      await page.goto(`${origin}/ai?conversation=${a.conversationId}&session=${sessionId}`, { waitUntil: 'domcontentloaded' });
      await page.screenshot({ path: '.tmp/product-completion/group02/live-review-ready.png', fullPage: true });
    }
    console.log(JSON.stringify({ evidence: 'G2_CONCURRENT_TIMELINE', kind, a: a.conversationId, b: b.conversationId,
      aTurn, bTurn, sessionId, startedAt, bSentAt, bCompletedAt: new Date().toISOString() }));
    const { resolveAndVerifyDevelopmentTargets } = await new Function('specifier', 'return import(specifier)')(
      pathToFileURL(resolve('scripts/lib/development-targets.mjs')).href);
    const [target] = await resolveAndVerifyDevelopmentTargets(['ai']);
    process.env.DATABASE_URL_AI = target.connectionString;
    const db = new PrismaService();
    try {
      const runs = await db.aiUnifiedRun.findMany({ where: { conversationId: { in: [a.conversationId, b.conversationId] } } });
      const steps = await db.aiRunStepReservation.findMany({ where: { runId: { in: runs.map(r => r.id) } } });
      const requests = await db.aiProviderRequest.findMany({ where: { requestId: { in: steps.flatMap(s => s.providerRequestId ? [s.providerRequestId] : []) } } });
      const requestsFor = (id: string) => requests.filter(q => steps.some(s => s.providerRequestId === q.requestId
        && runs.some(r => r.id === s.runId && r.conversationId === id)));
      const overlap = requestsFor(a.conversationId).some(qa => requestsFor(b.conversationId).some(qb =>
        qa.createdAt < qb.updatedAt && qb.createdAt < qa.updatedAt));
      console.log(JSON.stringify({ evidence: 'G2_PROVIDER_OVERLAP', kind, overlap,
        requests: requests.map(q => ({ requestId: q.requestId, status: q.status, start: q.createdAt, end: q.updatedAt })) }));
      if (kind === 'REVIEW') expect(overlap).toBe(true);
      else {
        const child = await db.aiChildTask.findFirstOrThrow({ where: { conversationId: a.conversationId, kind: 'KNOWLEDGE_ANALYST' } });
        expect(requestsFor(b.conversationId).some(q => q.createdAt >= child.createdAt && q.updatedAt < child.updatedAt)).toBe(true);
      }
    } finally { await db.$disconnect(); }
  }
});

async function aiRequest(page: Page, path: string, method = 'GET', data?: unknown) {
  try {
    return await page.request.fetch(path, { method, data, headers: { Origin: origin }, timeout: 55_000 });
  } catch {
    throw new Error(`${method} ${path} did not receive a response`);
  }
}

test.describe('V2 Study Coach', () => {
  test('navigation, reflow and lost answer ACK preserve one graded response', async ({ page }) => {
    test.setTimeout(180_000);
    await login(page, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');
    const fixture = await createGroup02ReaderFixture(page, true, true);
    try {
      const { conversationId, sessionId } = fixture.result.openTarget;
      const path = `/api/learning-companion/conversations/${conversationId}/sessions/${sessionId}`;
      const writes: string[] = [];
      page.on('request', request => {
        const url = new URL(request.url());
        if (request.method() === 'POST' && url.pathname.includes('/sessions')) writes.push(url.pathname);
      });
      await page.setViewportSize({ width: 1884, height: 833 });
      await page.goto(`${origin}/ai?conversation=${conversationId}&session=${sessionId}`);
      const panel = page.locator('[aria-labelledby="unified-workspace-focus-title"]');
      const first = panel.getByRole('button', { name: /Mọi hàng bên trái/ });
      await expect(first).toBeVisible({ timeout: 30_000 });
      for (const [width, height] of [[1884, 833], [1366, 768], [390, 844], [320, 640]]) {
        await page.setViewportSize({ width, height });
        await expect(first).toBeVisible();
        await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      }
      await page.setViewportSize({ width: 1366, height: 768 });
      const expand = panel.getByRole('button', { name: /Mở rộng/ });
      const collapse = panel.getByRole('button', { name: /Thu về chia đôi/ });
      await expect(expand.or(collapse)).toBeVisible();
      if (await expand.isVisible()) await expand.click();
      await expect(collapse).toBeVisible();
      await collapse.click();
      const separator = page.getByRole('separator', { name: 'Điều chỉnh kích thước khung chat' });
      for (const [key, limit] of [['Home', 'aria-valuemin'], ['End', 'aria-valuemax']] as const) {
        await separator.press(key);
        await expect(separator).toHaveAttribute('aria-valuenow', (await separator.getAttribute(limit))!);
      }
      const container = page.locator('[data-workspace-layout]');
      for (const width of [693, 692, 691]) {
        await container.evaluate((el, px) => { el.style.flex = 'none'; el.style.width = px + 'px'; }, width);
        await expect(separator).toHaveCount(width < 692 ? 0 : 1);
        expect(await container.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
      }
      await container.evaluate(el => { el.style.removeProperty('flex'); el.style.removeProperty('width'); });
      await expect(separator).toBeVisible();
      await panel.getByRole('button', { name: /Hủy phiên/ }).click({ timeout: 8000 });
      await expect(page.getByRole('button', { name: 'Tiếp tục ôn', exact: true }).last()).toBeFocused();
      await page.keyboard.press('Escape');
      await expect(first).toBeEnabled();
      await panel.getByRole('button', { name: /Quay lại hội thoại/ }).click();
      await expect(panel).toBeHidden();
      await page.goBack();
      await expect(first).toBeVisible({ timeout: 20_000 });
      expect(writes).toEqual([]);
      const original = await (await aiRequest(page, path)).json();
      const initial = original.data;
      expect(initial.currentAnswer).toBeUndefined();
      let committed = false;
      let staleRead = false;
      await page.route('**' + path, async route => {
        await route.fulfill({ status: 200, json: original });
        staleRead = true;
      }, { times: 1 });
      await page.route('**' + path + '/responses', async route => {
        const response = await route.fetch({ maxRetries: 0 });
        committed = response.ok();
        await route.abort('failed');
      }, { times: 1 });
      await first.press('Enter');
      await expect.poll(() => committed).toBe(true);
      await expect.poll(() => staleRead).toBe(true);
      await expect(first).toBeDisabled();
      await expect(panel.getByText(/Giải thích ngắn|Đáp án đúng/).first()).toBeVisible({ timeout: 20_000 });
      await page.reload();
      await expect(panel.getByText(/Giải thích ngắn|Đáp án đúng/).first()).toBeVisible({ timeout: 20_000 });
      const recovered = (await (await aiRequest(page, path)).json()).data;
      expect(recovered).toMatchObject({ stage: 'REVEALED', currentAnswer: { selectedIndex: 0, isCorrect: true } });
      expect(recovered.revision).toBeGreaterThan(initial.revision);
      expect(writes).toEqual([path + '/responses']);
    } finally {
      await fixture.cleanup();
    }
  });

  for (const action of ['cancel', 'finish'] as const) {
    test(`UI04 explicit ${action} applies once`, async ({ page }) => {
      test.setTimeout(150_000);
      await login(page, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');
      const fixture = await createGroup02ReaderFixture(page, true, true);
      try {
        const { conversationId, sessionId } = fixture.result.openTarget;
        const path = `/api/learning-companion/conversations/${conversationId}/sessions/${sessionId}`;
        const writes: string[] = [];
        page.on('request', request => {
          if (request.method() === 'POST' && request.url().includes(path)) writes.push(new URL(request.url()).pathname);
        });
        await page.goto(`${origin}/ai?conversation=${conversationId}&session=${sessionId}`);
        const panel = page.locator('[aria-labelledby="unified-workspace-focus-title"]');
        await expect(panel.getByRole('button', { name: /Chỉ hàng khớp/ })).toBeEnabled({ timeout: 30_000 });
        if (action === 'cancel') {
          await panel.getByRole('button', { name: /Hủy phiên ôn tập/ }).click();
          await expect(page.getByRole('button', { name: 'Tiếp tục ôn', exact: true })).toBeFocused();
          expect(writes).toEqual([]);
        } else {
          await panel.getByRole('button', { name: /Chỉ hàng khớp/ }).press('Space');
          await expect(panel.getByRole('button', { name: /Kết thúc/ })).toBeVisible({ timeout: 15_000 });
        }
        const response = page.waitForResponse(r => r.url().endsWith(path + '/' + action) && r.request().method() === 'POST');
        if (action === 'cancel') await page.getByRole('button', { name: 'Hủy phiên', exact: true }).click();
        else await panel.getByRole('button', { name: /Kết thúc/ }).click();
        const result = await response;
        expect(result.ok()).toBe(true);
        const data = (await result.json()).data;
        if (action === 'cancel') {
          expect(data.status).toBe('CANCELLED');
          expect(data.quizSummary).toBeUndefined();
        } else expect(data).toMatchObject({ status: 'COMPLETED', quizSummary: {
          targetCount: 5, answeredCount: 1, wrongCount: 1, correctCount: 0, unansweredCount: 4,
        } });
        expect(writes).toEqual(action === 'cancel' ? [path + '/cancel'] : [path + '/responses', path + '/finish']);
      } finally { await fixture.cleanup(); }
    });
  }

  for (const mode of ['option', 'text'] as const) {
    test(`LIVE clarification ${mode}`, async ({ page }) => {
      test.skip(process.env.E2E_CLARIFICATION !== mode, 'Explicitly selected provider case');
      test.setTimeout(420_000);
      await login(page, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');
      await page.getByRole('button', { name: 'Hội thoại mới', exact: true }).first().click();
      const composer = page.locator('#workspace-composer');
      await composer.fill(mode === 'text'
        ? 'Mình cần bạn phân tích ngắn gọn một chủ đề lập trình cụ thể do mình chọn và cho ví dụ bằng tiếng Việt. Đừng tự chọn chủ đề thay mình.'
        : 'Hãy giải thích ngắn gọn một khái niệm lập trình bằng tiếng Việt và cho một ví dụ. Mình chưa chọn chủ đề.');
      const turns: string[] = [];
      page.on('request', request => {
        if (request.method() === 'POST' && request.url().endsWith('/turns')) turns.push(request.url());
      });
      await page.getByRole('button', { name: 'Gửi', exact: true }).click();
      const consent = page.getByRole('button', { name: /Đồng ý và tiếp tục/ });
      if (await consent.waitFor({ timeout: 8000 }).then(() => true, () => false)) await consent.click();
      const card = page.getByRole('region', { name: 'Làm rõ yêu cầu' });
      const field = card.getByRole('textbox');
      await expect(field).toBeVisible({ timeout: 180_000 });
      await field.fill('Kiểu dữ liệu trong TypeScript');
      await page.reload();
      await expect(field).toHaveValue('Kiểu dữ liệu trong TypeScript', { timeout: 25_000 });
      await composer.fill('Bản nháp độc lập');
      const option = card.locator('button[type=button]');
      expect(await option.count()).toBeLessThanOrEqual(1);
      const reply = page.waitForResponse(r => r.url().endsWith('/turns') && r.request().method() === 'POST');
      if (mode === 'option') await option.click({ timeout: 5000 });
      else await field.press('Enter');
      const result = await reply;
      expect(result.status()).toBe(202);
      const { data } = await result.json();
      await expect(field).toHaveCount(0);
      await expect(composer).toHaveValue('Bản nháp độc lập');
      await composer.clear();
      await expect(card.getByText('Đã hoàn tất')).toBeVisible({ timeout: 180_000 });
      const answer = (await (await aiRequest(page, new URL(result.url()).pathname + '/' + data.turnId)).json()).data;
      expect(answer.status).toBe('COMPLETED');
      expect(answer.clarification).toBeUndefined();
      expect(answer.result.blocks.length).toBeGreaterThan(0);
      if (mode === 'text') expect(JSON.stringify(answer.result.blocks)).toMatch(/TypeScript/i);
      expect(turns).toHaveLength(2);
      expect(turns[0]).toBe(turns[1]);
    });
  }

  test('forget only the selected Redis demo signals while keeping session history', async ({ page }) => {
    const id = process.env.E2E_COACH_FORGET_SESSION;
    test.skip(!id, 'Requires an explicitly scoped demo session');
    test.setTimeout(180_000);
    await login(page, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');
    const { resolveAndVerifyDevelopmentTargets } = await new Function('specifier', 'return import(specifier)')(
      pathToFileURL(resolve('scripts/lib/development-targets.mjs')).href);
    const [target] = await resolveAndVerifyDevelopmentTargets(['ai']);
    process.env.DATABASE_URL_AI = target.connectionString;
    const db = new PrismaService();
    try {
      const demo = await db.aiStudySession.findUniqueOrThrow({ where: { id: id! } });
      expect(demo.status).toBe('COMPLETED');
      expect(demo.goal).toMatch(/^Ôn tập Redis với Study Coach, (?:3|5|8|10|15|20) câu trắc nghiệm, mỗi lần một câu\.$/u);
      const signals = await db.aiLearnerMemory.findMany({ where: {
        sourceSessionId: demo.id, kind: 'FORMATIVE_PROGRESS', tombstonedAt: null,
      }, select: { id: true, revision: true } });
      expect(signals.length).toBeGreaterThan(0);
      const path = '/api/learning-companion/memories';
      const list = async () => {
        const result = await aiRequest(page, path);
        expect(result.status()).toBe(200);
        return new Set((await result.json()).data.items.map((item: { id: string }) => item.id));
      };
      const before = await list();
      for (const signal of signals) expect(before.has(signal.id)).toBe(true);
      for (const signal of signals) {
        const url = path + '/' + signal.id + '?revision=' + signal.revision;
        expect((await aiRequest(page, url, 'DELETE')).ok()).toBe(true);
        if (signal === signals[0]) expect((await aiRequest(page, url, 'DELETE')).ok()).toBe(true);
      }
      const after = await list();
      for (const signal of signals) expect(after.has(signal.id)).toBe(false);
      expect(await db.aiStudySession.findUniqueOrThrow({ where: { id: demo.id }, select: { status: true, revision: true } }))
        .toEqual({ status: 'COMPLETED', revision: demo.revision });
    } finally {
      await db.$disconnect();
    }
  });

  for (const count of [3, 5, 8, 10, 12, 15, 20]) {
    test(`LIVE exact count ${count}`, async ({ page }) => {
      test.skip(process.env.E2E_COACH_COUNT !== String(count), 'One explicitly selected provider case per run');
      test.setTimeout(600_000);
      await login(page, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');
      const resume = process.env.E2E_COACH_RESUME;
      if (resume) {
        expect(resume).toMatch(/^[0-9a-f-]{36}\/[0-9a-f-]{36}$/u);
        const [conversation, session] = resume.split('/');
        await page.goto(`${origin}/ai?conversation=${conversation}&session=${session}`);
      } else if (count === 12) {
        const profile = (await (await aiRequest(page, '/api/learning-companion/capabilities')).json()).data.unifiedConsentProfile;
        const created = await aiRequest(page, '/api/learning-companion/conversations', 'POST', {
          requestId: randomUUID(), engineVersion: 'UNIFIED_V1', workflowMode: 'CHAT',
          consent: { accepted: true, termsVersion: profile.termsVersion, profileVersion: profile.profileVersion },
        });
        expect(created.status()).toBe(201);
        await page.goto(`${origin}/ai?conversation=${(await created.json()).data.conversationId}`);
        await page.getByTestId('workspace-study-trigger').click();
        await page.locator('#unified-study-goal').fill('Ôn tập Redis');
        await page.locator('#unified-study-depth').selectOption('SIMPLE');
        await page.locator('#unified-study-count').fill('12');
        await expect(page.getByText(/Dự kiến 12 câu/)).toBeVisible();
        await page.getByRole('button', { name: 'Bắt đầu ôn tập', exact: true }).click();
      } else {
        await page.getByRole('button', { name: /Hội thoại mới/ }).first().click();
        const goal = count === 5
          ? 'Ôn tập Redis với Study Coach, 5 câu trắc nghiệm, dựa trên phần mình từng sai về Redis.'
          : `Ôn tập Redis với Study Coach, ${count} câu trắc nghiệm, mỗi lần một câu.`;
        await page.locator('#workspace-composer').fill(goal);
        await page.getByRole('button', { name: 'Gửi', exact: true }).click();
        const consent = page.getByRole('button', { name: /Đồng ý và tiếp tục/ });
        if (await consent.waitFor({ timeout: 5000 }).then(() => true, () => false)) await consent.click();
      }
      const panel = page.locator('[aria-labelledby="unified-workspace-focus-title"]');
      const open = page.getByRole('button', { name: /Mở phiên ôn tập|Tiếp tục ôn/ }).first();
      await expect(panel.or(open).first()).toBeVisible({ timeout: 180_000 });
      if (!await panel.isVisible()) await open.click();
      await expect(panel.getByText(`Câu 1/${count}`, { exact: true })).toBeVisible({ timeout: 90_000 });
      await expect(panel.getByRole('group', { name: /Các lựa chọn trắc nghiệm/ })).toBeVisible({ timeout: 180_000 });
      const query = new URL(page.url()).searchParams;
      const path = `/api/learning-companion/conversations/${query.get('conversation')}/sessions/${query.get('session')}`;
      const read = async () => {
        const response = await aiRequest(page, path);
        expect(response.status()).toBe(200);
        return (await response.json()).data;
      };
      const posts: string[] = [];
      page.on('request', request => {
        if (request.method() === 'POST' && request.url().includes(path)) posts.push(new URL(request.url()).pathname);
      });
      const seen = new Set<string>();
      let correct = 0;
      for (let index = 1; index <= count; index++) {
        const session = await read();
        expect(session).toMatchObject({ questionTarget: count, currentQuestionIndex: index, stage: 'QUESTION' });
        expect(session.currentAnswer).toBeUndefined();
        expect(session.question.prompt).not.toMatch(/Study Coach|mỗi lần một câu|bộ \d+ câu/iu);
        expect(session.quizItems).toBeUndefined();
        expect(session.explanation).toBeUndefined();
        expect(seen.has(session.question.id)).toBe(false);
        seen.add(session.question.id);
        const choices = panel.getByRole('group', { name: /Các lựa chọn trắc nghiệm/ }).getByRole('button');
        await expect(choices).toHaveCount(4);
        const answer = page.waitForResponse(r => r.url().endsWith(path + '/responses') && r.request().method() === 'POST');
        await choices.nth(index % 4).press(index % 2 ? 'Enter' : 'Space');
        const graded = (await (await answer).json()).data;
        expect(graded.stage).toBe('REVEALED');
        correct += Number(graded.currentAnswer.isCorrect);
        if (index === 13 && count === 20) {
          await page.reload();
          await expect(panel.getByText('Câu 13/20', { exact: true })).toBeVisible({ timeout: 30_000 });
          expect(await read()).toMatchObject({ revision: graded.revision, currentAnswer: graded.currentAnswer });
        }
        if (index === count) await expect(panel.getByRole('button', { name: /Kết thúc/ })).toHaveCount(0);
        const next = page.waitForResponse(r => r.url().endsWith(path + '/next') && r.request().method() === 'POST');
        await panel.getByRole('button', { name: index === count ? /Xem tổng kết/ : /Câu tiếp theo/ }).click();
        expect((await next).ok()).toBe(true);
      }
      expect(posts.filter(url => url.endsWith('/responses'))).toHaveLength(count);
      expect(posts.filter(url => url.endsWith('/next'))).toHaveLength(count);
      expect(await read()).toMatchObject({ status: 'COMPLETED', quizSummary: { correctCount: correct, answeredCount: count, targetCount: count, wrongCount: count - correct, unansweredCount: 0 } });
    });
  }
});

test('AI-02 grades once and distinguishes explanation loading without provider dispatch', async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');
  const fixture = await createGroup02ReaderFixture(page, true, true);
  try {
    const { conversationId, sessionId } = fixture.result.openTarget;
    await page.goto(`${origin}/ai?conversation=${conversationId}&session=${sessionId}`);
    const choice = page.getByRole('button', { name: /Mọi hàng bên trái/ });
    await expect(choice).toBeVisible({ timeout: 30_000 });
    const path = `/sessions/${sessionId}/responses`;
    const response = page.waitForResponse(r => r.url().endsWith(path));
    const start = Date.now();
    await choice.click();
    await expect(page.getByText('Đang kiểm tra đáp án…')).toBeVisible();
    const checkingMs = Date.now() - start;
    const result = await response;
    expect(result.ok()).toBe(true);
    await expect(page.getByText('Kết quả chấm nhanh')).toBeVisible();
    console.log({ checkingMs, clickToFeedbackMs: Date.now() - start, requestMs: result.request().timing().responseEnd });
    await page.reload();
    await expect(page.getByText('Kết quả chấm nhanh')).toBeVisible({ timeout: 20_000 });
    // Exercise a transport failure without admitting any new inference.
    let attempts = 0;
    await page.route(`**/sessions/${sessionId}/reveal`, async route => {
      attempts++;
      await new Promise(resolve => setTimeout(resolve, 500));
      await route.abort();
    });
    const explain = page.getByRole('button', { name: 'Phân tích thêm bằng AI' });
    await explain.evaluate(button => {
      (button as HTMLButtonElement).click();
      (button as HTMLButtonElement).click();
    });
    const pending = page.getByRole('button', { name: 'Đang phân tích…' });
    await expect(pending).toBeDisabled();
    await expect(pending.locator('.animate-spin')).toBeVisible();
    await expect(explain).toBeEnabled();
    expect(attempts).toBe(1);
    await fixture.setAnalysisPending(true);
    await page.reload();
    await expect(pending).toBeDisabled({ timeout: 15_000 });
    await expect(page.getByRole('button', { name: 'Câu tiếp theo' })).toBeDisabled();
    await page.route(`**/sessions/${sessionId}`, async route => {
      await new Promise(resolve => setTimeout(resolve, 2000));
      await route.continue();
    });
    await fixture.setAnalysisPending(false);
    await expect(explain).toBeEnabled({ timeout: 15_000 });
    await expect(page.getByText('Kết quả chấm nhanh')).toBeVisible();
  } finally { await fixture.cleanup(); }
});

async function createGroup02ReaderFixture(page: Page, review: boolean, batch = false) {
  const { resolveAndVerifyDevelopmentTargets } = await new Function('specifier', 'return import(specifier)')(
    pathToFileURL(resolve('scripts/lib/development-targets.mjs')).href);
  const [target] = await resolveAndVerifyDevelopmentTargets(['ai']);
  process.env.DATABASE_URL_AI = target.connectionString;
  const db = new PrismaService();
  const capabilities = (await (await aiRequest(page, '/api/learning-companion/capabilities')).json()).data;
  const profile = capabilities.unifiedConsentProfile ?? capabilities;
  const response = await aiRequest(page, '/api/learning-companion/conversations', 'POST', {
    requestId: randomUUID(), engineVersion: 'UNIFIED_V1', workflowMode: 'CHAT',
    consent: { accepted: true, termsVersion: profile.termsVersion, profileVersion: profile.profileVersion },
  });
  expect(response.status()).toBe(201);
  const conversationId = (await response.json()).data.conversationId as string;
  const conversation = await db.learningCompanionConversation.findUniqueOrThrow({ where: { id: conversationId } });
  const sessionId = randomUUID(), runId = randomUUID(), artifactId = randomUUID(), activityTurnId = randomUUID();
  const cleanup = async () => {
    try {
      await db.$transaction(async tx => {
        await tx.aiUnifiedArtifact.deleteMany({ where: { id: artifactId, conversationId, ownerId: conversation.ownerId } });
        await tx.aiUnifiedRun.deleteMany({ where: { id: runId, conversationId, ownerId: conversation.ownerId } });
        if (batch) await tx.aiStudySessionCommand.deleteMany({ where: { sessionId, conversationId, ownerId: conversation.ownerId, kind: { in: ['RESPOND', 'CANCEL', 'FINISH'] }, turnId: null } });
        if (batch) await tx.aiLearnerMemory.deleteMany({ where: { sourceSessionId: sessionId, conversationId, ownerId: conversation.ownerId } });
        await tx.aiStudySession.deleteMany({ where: { id: sessionId, conversationId, ownerId: conversation.ownerId } });
        await tx.learningCompanionConversation.deleteMany({ where: { id: conversationId, ownerId: conversation.ownerId } });
      });
      console.log(JSON.stringify({ evidence: 'G2_SYNTHETIC_READER_CLEANED', conversationId, sessionId, runId, artifactId, activityTurnId }));
    } finally { await db.$disconnect(); }
  };
  try {
    const packet = buildAiContextPacket({ ownerId: conversation.ownerId, conversationId, turnId: randomUUID(), runId,
      purpose: 'STUDY', goal: 'Ôn tập SQL — fixture kỹ thuật Group 02', policyVersion: 'g2-ui-fixture-v1',
      termsVersion: conversation.termsVersion, profileVersion: conversation.profileVersion, consentRevision: conversation.revision,
      createdAt: new Date().toISOString(), expiresAt: conversation.payloadExpiresAt.toISOString(), passages: [] });
    const summary = 'Dữ liệu kiểm thử tổng hợp cho reader; không phải kết quả provider hoặc bằng chứng năng lực.';
    const question = { id: randomUUID(), prompt: 'LEFT JOIN giữ những hàng nào?',
      choices: ['Mọi hàng bên trái', 'Chỉ hàng khớp', 'Chỉ hàng không khớp', 'Mọi hàng bên phải'] };
    await db.$transaction(async tx => {
      await tx.aiStudySession.create({ data: { id: sessionId, ownerId: conversation.ownerId, conversationId,
        requestId: randomUUID(), requestHash: packet.packetHash, goalHash: packet.goalHash, sourcePacketHash: packet.packetHash,
        goal: packet.goal, sourceRefs: [], stage: review ? 'QUESTION' : 'SUMMARY', status: review ? 'ACTIVE' : 'COMPLETED', summary,
        ...(review ? { sessionVersion: 2, ...(batch ? { question, openQuestionId: question.id } :
          { question: { id: randomUUID(), prompt: 'Fixture kỹ thuật: giải thích LEFT JOIN bằng lời của bạn.' } }),
          studyState: { schemaVersion: 2, depth: 'STANDARD', evidenceMode: 'GENERAL', questionTarget: 1,
            currentQuestionIndex: 1, completedQuestionIds: [], currentQuestionAttemptCount: 0,
            ...(batch ? { quizMode: 'BATCH_MCQ_V1', quizAnswers: [], questionTarget: 5,
              quizItems: Array.from({ length: 5 }, (_, i) => ({ ...question, id: i ? randomUUID() : question.id, index: i + 1,
                correctIndex: 0, explanation: 'LEFT JOIN giữ cả hàng trái không khớp.', focusConcept: 'SQL JOIN' })) } : {}),
            agenda: [{ index: 1, topic: 'SQL JOIN', evidenceMode: 'GENERAL' }], selectedSources: [] } } : {}),
        profileVersion: conversation.profileVersion, termsVersion: conversation.termsVersion, policyVersion: packet.policyVersion,
        consentRevision: conversation.revision, payloadExpiresAt: conversation.payloadExpiresAt, metadataExpiresAt: conversation.metadataExpiresAt } });
      await tx.aiUnifiedRun.create({ data: { id: runId, ownerId: conversation.ownerId, conversationId, turnId: packet.turnId,
        requestId: randomUUID(), requestHash: packet.packetHash, purpose: 'STUDY', phase: 'STUDY_SUMMARY_V1', status: 'COMPLETED', sessionId,
        sessionRevision: 1, sessionStage: 'SUMMARY', sourcePacketHash: packet.packetHash,
        goalHash: packet.goalHash, contextHash: packet.packetHash, contextPacket: packet,
        profileVersion: conversation.profileVersion, termsVersion: conversation.termsVersion, policyVersion: packet.policyVersion,
        consentRevision: conversation.revision, deadlineAt: new Date(Date.now() + 60_000),
        payloadExpiresAt: conversation.payloadExpiresAt, metadataExpiresAt: conversation.metadataExpiresAt } });
      await tx.aiUnifiedArtifact.create({ data: { id: artifactId, ownerId: conversation.ownerId, conversationId, parentRunId: runId,
        sessionId, kind: 'STUDY_SUMMARY', resultRevision: 1, resultHash: packet.packetHash, goalHash: packet.goalHash,
        contextHash: packet.packetHash, sourceRefs: [], payload: { title: 'Group 02 · Tổng kết ôn tập SQL', summary,
          body: `${summary}\n\n## Nội dung đã luyện\n\nPhân biệt INNER JOIN và LEFT JOIN; giữ điều kiện ON và WHERE rõ ràng.\n\n| Chủ đề | Ghi chú |\n|---|---|\n| INNER JOIN | Giữ các hàng khớp |\n| LEFT JOIN | Giữ mọi hàng bên trái |\n\n\`\`\`sql\nSELECT customer_id, COUNT(*) FROM orders GROUP BY customer_id ORDER BY customer_id;\n\`\`\``, limitations: [] },
        payloadExpiresAt: conversation.payloadExpiresAt, metadataExpiresAt: conversation.metadataExpiresAt } });
    });
    return { result: { status: review ? 'ACTIVE' : 'AVAILABLE', conversationId,
      openTarget: review ? { kind: 'SESSION', conversationId, sessionId } : { kind: 'ARTIFACT', conversationId, artifactId } }, cleanup,
      setAnalysisPending: async (pending: boolean) => {
        await db.aiStudySession.update({ where: { id: sessionId, conversationId, ownerId: conversation.ownerId },
          data: { pendingTurnId: pending ? activityTurnId : null, revision: { increment: 1 } } });
      },
      setProcessing: async (processing: boolean) => {
        if (processing) await db.learningCompanionTurn.create({ data: { id: activityTurnId, ownerId: conversation.ownerId, conversationId,
          requestId: randomUUID(), requestHash: 'g2-no-dispatch-activity-fixture', sequence: 1, conversationRevision: conversation.revision,
          status: 'QUEUED', input: { text: 'Fixture trạng thái UI, không có outbox hoặc provider dispatch.' },
          payloadExpiresAt: conversation.payloadExpiresAt, metadataExpiresAt: conversation.metadataExpiresAt } });
        else await db.learningCompanionTurn.updateMany({ where: { id: activityTurnId, conversationId, ownerId: conversation.ownerId },
          data: { status: 'CANCELLED', revision: { increment: 1 } } });
      } };
  } catch (error) { await cleanup(); throw error; }
}

test('Group 02 workspace responsive evidence uses persisted history without provider dispatch', async ({ page }) => {
  test.setTimeout(180_000);
  const phase = process.env.E2E_G2_SCREENSHOT_PHASE;
  test.skip(!phase || !['before', 'after'].includes(phase), 'Explicit Group 02 evidence run only.');
  const mutations: string[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (request.method() === 'POST' && /\/(turns|respond|start|confirm|research)$/u.test(path)) mutations.push(path);
  });
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');
  await expect(page.locator('#workspace-composer')).toBeVisible({ timeout: 30_000 });
  const reviewEvidence = process.env.E2E_G2_SCREENSHOT_KIND === 'review';
  const response = await aiRequest(page, `/api/learning-companion/history?limit=50&kind=${reviewEvidence ? 'STUDY_SESSION' : 'ARTIFACT'}`);
  expect(response.status()).toBe(200);
  const body = await response.json();
  const items = body.data.items as Array<{ status: string; conversationId?: string; openTarget: { kind: string; conversationId?: string; sessionId?: string; artifactId?: string } }>;
  if (phase === 'after') {
    const activity = await aiRequest(page, '/api/learning-companion/history?kind=CONVERSATION&includeActivity=true&limit=50');
    expect(activity.status()).toBe(200);
    const projected = (await activity.json()).data.items as Array<{ kind: string; activity?: { state: string } }>;
    expect(projected.length).toBeGreaterThan(0);
    expect(projected.every(item => item.kind === 'CONVERSATION' && ['IDLE', 'QUEUED', 'RUNNING', 'UNKNOWN'].includes(item.activity?.state ?? ''))).toBe(true);
  }
  const candidates = items.filter(item => reviewEvidence ? item.openTarget.kind === 'SESSION' && ['ACTIVE', 'COMPLETED'].includes(item.status)
    : item.openTarget.kind === 'ARTIFACT' && item.status === 'AVAILABLE');
  let result: typeof items[number] | undefined;
  for (const candidate of candidates.slice(0, 10)) {
    const target = candidate.openTarget;
    const detail = await aiRequest(page, `/api/learning-companion/conversations/${target.conversationId}/${target.sessionId ? 'sessions' : 'artifacts'}/${target.sessionId ?? target.artifactId}`);
    expect(detail.status()).toBe(200);
    const detailData = (await detail.json()).data;
    if (target.sessionId ? ['ACTIVE', 'COMPLETED'].includes(detailData.status) : detailData.status === 'AVAILABLE') {
      result = candidate;
      break;
    }
  }
  const fixture = !result || reviewEvidence ? await createGroup02ReaderFixture(page, reviewEvidence) : undefined;
  if (fixture) result = fixture.result;
  expect(result, 'Persisted Group 02 result must be reachable').toBeDefined();
  try {
  if (result?.openTarget.conversationId) {
    const target = result.openTarget;
    const query = new URLSearchParams({ conversation: target.conversationId! });
    if (target.sessionId) query.set('session', target.sessionId);
    if (target.artifactId) query.set('artifact', target.artifactId);
    await page.goto(`${origin}/ai?${query}`);
    await expect(page.getByRole('heading', { name: target.sessionId ? 'Phiên ôn tập' : 'Kết quả phân tích', exact: true })).toBeVisible({ timeout: 30_000 });
  }
  await expect(page.getByText('Đang tải nội dung…', { exact: true })).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByText('Đang tải lịch sử…', { exact: true })).toHaveCount(0, { timeout: 30_000 });
  await expect(page.getByText('Đang đồng bộ hội thoại và bản nháp, vui lòng chờ trong giây lát.', { exact: true })).toHaveCount(0, { timeout: 30_000 });
  if (phase === 'after') {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole('button', { name: 'Mở danh sách tác vụ AI', exact: true }).click({ timeout: 15_000 });
    const archive = page.getByRole('region', { name: reviewEvidence ? 'Phiên ôn tập trước đây' : 'Kết quả phân tích trước đây', exact: true });
    await expect(archive).toBeVisible();
    const archivedLink = archive.locator(`a[href*="${result?.openTarget.sessionId ?? result?.openTarget.artifactId}"]`);
    await expect(archivedLink).toBeVisible({ timeout: 15_000 });
    await archivedLink.click();
    await expect(page.getByRole('heading', { name: reviewEvidence ? 'Phiên ôn tập' : 'Kết quả phân tích', exact: true })).toBeVisible();
    const separator = page.getByRole('separator', { name: 'Điều chỉnh kích thước khung chat' });
    await expect(separator).toBeVisible();
    await separator.focus();
    await separator.press('Home');
    expect(await separator.getAttribute('aria-valuenow')).toBe(await separator.getAttribute('aria-valuemin'));
    await separator.press('End');
    expect(await separator.getAttribute('aria-valuenow')).toBe(await separator.getAttribute('aria-valuemax'));
    await separator.press('ArrowLeft');
    const bounds = (await separator.boundingBox())!;
    await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
    await page.mouse.down();
    await page.mouse.move(bounds.x - 70, bounds.y + bounds.height / 2, { steps: 5 });
    const draggedValue = await separator.getAttribute('aria-valuenow');
    await separator.dispatchEvent('pointercancel', { pointerId: 1 });
    await page.mouse.move(bounds.x - 140, bounds.y + bounds.height / 2);
    await page.mouse.up();
    expect(await separator.getAttribute('aria-valuenow')).toBe(draggedValue);
    const heading = page.getByRole('heading', { name: result?.openTarget.sessionId ? 'Phiên ôn tập' : 'Kết quả phân tích', exact: true });
    const originalHeading = await heading.elementHandle();
    const originalUrl = page.url();
    const draft = await page.locator('#workspace-composer').inputValue();
    const reviewDraft = page.locator('#study-session-response');
    if (reviewEvidence) {
      await expect(reviewDraft).toBeVisible();
      await reviewDraft.fill('Bản nháp ôn tập Group 02 chưa gửi.');
    }
    const answerBefore = reviewEvidence ? await reviewDraft.inputValue() : undefined;
    await page.getByRole('button', { name: 'Mở rộng Workspace', exact: true }).click();
    await expect(page.locator('[data-workspace-layout="expanded"]')).toBeVisible();
    expect(await heading.evaluate((node, original) => node === original, originalHeading)).toBe(true);
    await expect(page.locator('#workspace-composer')).toHaveValue(draft);
    expect(page.url()).toBe(originalUrl);
    if (answerBefore !== undefined) await expect(reviewDraft).toHaveValue(answerBefore);
    await page.screenshot({ path: `.tmp/product-completion/group02/after-${result?.openTarget.sessionId ? 'review-' : ''}expanded-1440.png`, fullPage: true });
    await page.getByRole('button', { name: 'Thu về chia đôi', exact: true }).click();
    await expect(separator).toBeVisible();
    expect(await heading.evaluate((node, original) => node === original, originalHeading)).toBe(true);
    if (answerBefore !== undefined) await expect(reviewDraft).toHaveValue(answerBefore);
  }
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }, { width: 320, height: 740 }]) {
    await page.setViewportSize(viewport);
    await expect(page.getByRole('heading', { name: 'NexEdu AI', exact: true })).toBeVisible({ timeout: 30_000 });
    if (phase === 'after' && viewport.width < 768) await expect(page.locator('#agent-workspace-sidebar')).toHaveCSS('display', 'none');
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    await page.screenshot({ path: `.tmp/product-completion/group02/${phase}-${result?.openTarget.sessionId ? 'review-' : ''}${viewport.width}.png`, fullPage: true });
  }
  expect(mutations).toEqual([]);
  } finally { await fixture?.cleanup(); }
});

test('Group 02 sidebar follows durable A activity while B is open without provider dispatch', async ({ page }) => {
  test.skip(process.env.E2E_G2_SCREENSHOT_PHASE !== 'after', 'Explicit Group 02 evidence run only.');
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');
  const a = await createGroup02ReaderFixture(page, false);
  let b: Awaited<ReturnType<typeof createGroup02ReaderFixture>> | undefined;
  try {
    await a.setProcessing(true);
    b = await createGroup02ReaderFixture(page, false);
    await page.goto(`${origin}/ai?conversation=${b.result.conversationId}`);
    const aRow = page.locator('#agent-workspace-sidebar li').filter({ has: page.locator(`a[href*="conversation=${a.result.conversationId}"]`) });
    await expect(aRow).toHaveAttribute('data-activity-state', 'QUEUED', { timeout: 15_000 });
    await expect(aRow.getByText('Đang chờ xử lý', { exact: true })).toBeVisible();
    await page.screenshot({ path: '.tmp/product-completion/group02/after-sidebar-background-1440.png', fullPage: true });
    await a.setProcessing(false);
    await expect(aRow).toHaveAttribute('data-activity-state', 'IDLE', { timeout: 8_000 });
    await page.reload();
    await expect(aRow).toHaveAttribute('data-activity-state', 'IDLE', { timeout: 15_000 });
  } finally { await b?.cleanup(); await a.cleanup(); }
});

test('Unified AI Workspace guest smoke renders single workspace without dual mode tabs and preserves viewport across viewports', async ({ page }) => {
  test.setTimeout(90_000);
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  let expectingNetworkAbort = false;
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (expectingNetworkAbort && (text.includes('Failed to load resource') || text.includes('net::ERR_FAILED'))) {
        return;
      }
      consoleErrors.push(text);
    }
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  const viewports = [
    { width: 1440, height: 900 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 320, height: 740 },
  ] as const;

  await page.goto(`${origin}/ai`, { waitUntil: 'domcontentloaded' });
  await expect(page).toHaveTitle('NexEdu AI');
  for (const vp of viewports) {
    await page.setViewportSize(vp);
    await expect(page.getByRole('heading', { name: 'NexEdu AI', exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('navigation', { name: 'Chế độ Trợ lý AI' })).toHaveCount(0);

    await expect(page.getByRole('main').getByRole('link', { name: 'Đăng nhập để tiếp tục', exact: true })).toBeVisible();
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
  console.log(JSON.stringify({ evidence: 'AI_SIMPLIFICATION_COMPANION_ADMITTED', turnId: data.turnId, conversationId: data.conversationId }));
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
  await expect(page.locator('article').filter({ hasText: question })).toBeVisible();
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

test('core LIVE answer readback opens the latest SQL fixture after reload without a new turn', async ({ page }) => {
  test.skip(process.env.E2E_COPILOT_CORE_READBACK !== 'true', 'Requires the settled SQL core fixture.');
  test.setTimeout(120_000);
  await login(page, process.env.E2E_ADMIN_EMAIL!);
  const question = 'Giải thích ngắn gọn sự khác nhau giữa INNER JOIN và LEFT JOIN trong SQL.';
  const listing = await aiRequest(page, '/api/learning-companion/conversations');
  expect(listing.status()).toBe(200);
  const items = (await listing.json()).data.items as Array<{ id: string; title: string }>;
  const fixture = items.find(item => item.title === question);
  expect(fixture).toBeTruthy();
  const detail = await aiRequest(page, `/api/learning-companion/conversations/${fixture!.id}`);
  const view = (await detail.json()).data;
  const turn = view.turns.find((entry: { status: string; inputText: string }) => entry.status === 'COMPLETED' && entry.inputText === question);
  expect(turn?.result?.blocks?.length).toBeGreaterThan(0);
  const submissions: string[] = [];
  page.on('request', request => {
    if (request.method() === 'POST' && /\/conversations(?:\/[^/]+\/turns)?$/u.test(new URL(request.url()).pathname)) submissions.push(request.url());
  });
  await page.goto(`/my-roadmaps/operator?conversation=${fixture!.id}`);
  await expect(page.locator('article').filter({ hasText: question })).toBeVisible();
  await page.reload();
  await expect(page.locator('article').filter({ hasText: question })).toBeVisible();
  expect(submissions).toEqual([]);
  console.log(JSON.stringify({ evidence: 'CORE_LIVE_READBACK', conversationId: fixture!.id, turnId: turn.turnId, answerOrigin: turn.answerOrigin }));
  if (process.env.E2E_COPILOT_CORE_FOLLOWUP === 'true') {
    const composer = page.locator('#workspace-composer');
    await composer.fill('Dựa vào câu trả lời trước, nếu muốn giữ cả khách hàng chưa có đơn hàng thì chọn phép JOIN nào? Giải thích và cho ví dụ SQL ngắn.');
    const accepted = page.waitForResponse(response => /\/conversations\/[^/]+\/turns$/u.test(new URL(response.url()).pathname)
      && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Gửi', exact: true }).click();
    const sent = await accepted;
    expect(sent.status()).toBe(202);
    const next = (await sent.json()).data;
    console.log(JSON.stringify({ evidence: 'CORE_FOLLOWUP_ADMITTED', conversationId: fixture!.id, turnId: next.turnId }));
    let answer: any;
    await expect.poll(async () => {
      answer = (await (await aiRequest(page, `/api/learning-companion/conversations/${fixture!.id}/turns/${next.turnId}`)).json()).data;
      return answer?.status;
    }, { timeout: 90_000, intervals: [1000, 2000, 4000] }).toMatch(/^(COMPLETED|FAILED|UNKNOWN)$/u);
    expect(answer.status).toBe('COMPLETED');
    expect(answer.result.blocks.map((block: { text: string }) => block.text).join('\n')).toMatch(/LEFT\s+(?:OUTER\s+)?JOIN/iu);
    await page.reload();
    await expect(page.locator('article').filter({ hasText: 'khách hàng chưa có đơn hàng' })).toBeVisible();
    console.log(JSON.stringify({ evidence: 'CORE_FOLLOWUP_COMPLETED', conversationId: fixture!.id, turnId: next.turnId, answerOrigin: answer.answerOrigin }));
  }
});

test('core Operator admission diagnosis reads Creator active task without dispatch', async ({ page }) => {
  test.skip(process.env.E2E_COPILOT_CORE_READBACK !== 'true', 'Requires core Development readback.');
  test.setTimeout(120_000);
  await login(page, process.env.E2E_INSTRUCTOR_EMAIL!);
  const response = await aiRequest(page, '/api/learning-operator/tasks?active=true');
  expect(response.status()).toBe(200);
  const items = (await response.json()).data.items;
  expect(Array.isArray(items)).toBe(true);
  console.log(JSON.stringify({ evidence: 'CORE_CREATOR_ACTIVE_READBACK', tasks: items.map((item: { taskId: string; status: string }) => ({ taskId: item.taskId, status: item.status })) }));
});

test('core LIVE Operator creates a fresh SQL fixture through exact confirmation and native readback', async ({ page }) => {
  test.skip(process.env.E2E_COPILOT_CORE_NATIVE !== 'true', 'Requires the core LIVE native fixture authorization.');
  test.setTimeout(180_000);
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!);
  const capability = (await (await aiRequest(page, '/api/learning-operator/capabilities')).json()).data;
  expect(capability).toMatchObject({ enabled: true, providerEnabled: true, allowApply: true });
  const requestId = randomUUID();
  const start = await aiRequest(page, '/api/learning-operator/tasks', 'POST', {
    requestId, kind: 'GOAL_TO_SKILLS',
    goal: `Tạo lộ trình SQL cho người mới học 5 giờ mỗi tuần trong 4 tuần, tập trung SELECT, JOIN và GROUP BY. Chọn Skill SQL công khai. Đặt tên Copilot Core SQL ${requestId.slice(0, 8)}.`,
    consent: { accepted: true, termsVersion: capability.termsVersion, profileVersion: capability.profileVersion },
  });
  const admitted = await start.json();
  console.log(JSON.stringify({ evidence: 'CORE_NATIVE_ADMISSION', requestId, status: start.status(), taskId: admitted.data?.taskId,
    reason: /^[A-Z_]+$/u.test(admitted.data?.reason ?? '') ? admitted.data.reason : undefined }));
  expect(start.status()).toBe(202);
  const taskId = admitted.data.taskId;
  const taskPath = `/api/learning-operator/tasks/${taskId}`;
  let task: any;
  await expect.poll(async () => {
    task = (await (await aiRequest(page, taskPath)).json()).data;
    return task?.status;
  }, { timeout: 100_000, intervals: [1000, 2000, 4000] }).toMatch(/^(WAITING_CONFIRMATION|WAITING_INPUT|FAILED|PARTIAL|UNKNOWN)$/u);
  expect(task.status).toBe('WAITING_CONFIRMATION');
  expect(task.proposal.skillRoadmapIds).toContain('roadmap.sql');
  expect(task.proposal.document.placements.length).toBeGreaterThan(0);
  const proposal = task.proposal;
  await page.goto(`/my-roadmaps/operator?task=${taskId}`);
  const confirm = page.getByRole('button', { name: 'Xác nhận và lưu lộ trình', exact: true });
  await expect(confirm).toBeEnabled();
  const confirmation = page.waitForResponse(response => new URL(response.url()).pathname === `${taskPath}/confirm` && response.request().method() === 'POST');
  await confirm.click();
  await page.getByRole('dialog').getByRole('button', { name: /Xác nhận/ }).click();
  expect((await confirmation).status()).toBe(202);
  await expect.poll(async () => {
    task = (await (await aiRequest(page, taskPath)).json()).data;
    return task?.status;
  }, { timeout: 60_000, intervals: [1000, 2000, 4000] }).toMatch(/^(COMPLETED|FAILED|PARTIAL|UNKNOWN)$/u);
  expect(task.status).toBe('COMPLETED');
  expect(task.outcome.kind).toBe('COMPLETE');
  const planId = task.outcome.planId;
  const readback = await aiRequest(page, `/api/my-roadmaps/${planId}`);
  expect(readback.status()).toBe(200);
  const plan = (await readback.json()).data;
  expect(plan.title).toBe(proposal.title);
  expect(plan.document.placements.map((entry: any) => entry.ref)).toEqual(proposal.document.placements.map((entry: any) => entry.ref));
  console.log(JSON.stringify({ evidence: 'CORE_NATIVE_COMMITTED', requestId, taskId, operationId: proposal.operationId, planId,
    readback: task.outcome.kind, decisions: task.counters.decisions, tools: task.counters.tools }));
  await page.reload();
  await expect(page.locator(`a[href="/my-roadmaps/${planId}"]`).first()).toBeVisible({ timeout: 25_000 });
});

test('core finite native fixture supports update remove append and cancel', async ({ page }) => {
  test.skip(process.env.E2E_COPILOT_NATIVE_MATRIX !== 'true' || !process.env.E2E_COPILOT_NATIVE_ENVELOPE,
    'Requires the exact finite Owner fixture grant and its envelope path.');
  test.setTimeout(360_000);
  const envelope = JSON.parse(readFileSync(process.env.E2E_COPILOT_NATIVE_ENVELOPE!, 'utf8'));
  expect(envelope.planId).toBe('37f884e7-8edd-4d35-a32b-06a1efe54fe2');
  expect(Date.now()).toBeLessThan(Date.parse(envelope.grant.expiresAt));
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!);
  const capability = (await (await aiRequest(page, '/api/learning-operator/capabilities')).json()).data;
  expect(capability.supportedKinds).toContain('EDIT_OWNED_ROADMAP');
  const consent = { accepted: true, termsVersion: capability.termsVersion, profileVersion: capability.profileVersion };
  const readPlan = async () => {
    const response = await aiRequest(page, `/api/my-roadmaps/${envelope.planId}`);
    expect(response.status()).toBe(200);
    return (await response.json()).data;
  };
  for (const entry of envelope.cases) {
    const before = await readPlan();
    const document = before.document;
    const leaf = [...document.placements].reverse().find((placement: any) => placement.ref.kind === 'CANONICAL'
      && !document.relations.some((relation: any) => relation.type === 'PREREQUISITE' && relation.fromPlacementId === placement.id)
      && (!placement.branchId || document.placements.some((other: any) => other.id !== placement.id && other.branchId === placement.branchId)));
    const title = `${before.title} verified`;
    const mode = entry.name === 'remove' ? 'REMOVE_PLACEMENTS' : 'RENAME_TITLE';
    const recipe = mode === 'REMOVE_PLACEMENTS'
      ? { mode, planId: before.id, expectedRevision: before.revision, placementIds: [leaf?.id] }
      : { mode, planId: before.id, expectedRevision: before.revision, title };
    const body = entry.name === 'append'
      ? { requestId: entry.requestId, kind: 'GOAL_TO_SKILLS', goal: 'Thêm kỹ năng Python công khai vào lộ trình SQL fixture.',
          append: { planId: before.id, expectedRevision: before.revision, skillRoadmapId: 'roadmap.python' }, consent }
      : { requestId: entry.requestId, kind: 'EDIT_OWNED_ROADMAP', operations: [mode], recipe, consent };
    if (entry.name === 'remove') expect(leaf).toBeTruthy();
    const started = await aiRequest(page, '/api/learning-operator/tasks', 'POST', body);
    const admission = (await started.json()).data;
    console.log(JSON.stringify({ evidence: 'CORE_MATRIX_ADMISSION', case: entry.name, taskId: admission?.taskId, status: started.status() }));
    expect(started.status()).toBe(202);
    expect(admission.taskId).toBe(entry.taskId);
    const path = `/api/learning-operator/tasks/${entry.taskId}`;
    let task: any;
    await expect.poll(async () => {
      task = (await (await aiRequest(page, path)).json()).data;
      return task?.status;
    }, { timeout: 65_000, intervals: [1000, 2000, 4000] }).toMatch(/^(WAITING_CONFIRMATION|FAILED|UNKNOWN|PARTIAL)$/u);
    expect(task.status).toBe('WAITING_CONFIRMATION');
    expect(task.counters.decisions).toBe(0);
    await page.goto(`/my-roadmaps/operator?task=${entry.taskId}`);
    if (entry.name === 'cancel') {
      const response = page.waitForResponse(res => new URL(res.url()).pathname === `${path}/cancel` && res.request().method() === 'POST');
      await page.getByRole('button', { name: 'Hủy đề xuất', exact: true }).click();
      await page.getByRole('dialog').getByRole('button', { name: 'Dừng tác vụ', exact: true }).click();
      expect([200, 202]).toContain((await response).status());
    } else {
      const response = page.waitForResponse(res => new URL(res.url()).pathname === `${path}/confirm` && res.request().method() === 'POST');
      await page.getByRole('button', { name: /^Xác nhận/ }).click();
      await page.getByRole('dialog').getByRole('button', { name: /Xác nhận/ }).click();
      expect((await response).status()).toBe(202);
    }
    await expect.poll(async () => {
      task = (await (await aiRequest(page, path)).json()).data;
      return task?.status;
    }, { timeout: 60_000, intervals: [1000, 2000, 4000] }).toMatch(/^(COMPLETED|CANCELLED|FAILED|PARTIAL|UNKNOWN)$/u);
    const after = await readPlan();
    expect(after.progress.progressRevision).toBe(before.progress.progressRevision);
    if (entry.name === 'cancel') {
      expect(task.status).toBe('CANCELLED');
      expect(after).toEqual(before);
    } else {
      expect(task).toMatchObject({ status: 'COMPLETED', outcome: { kind: 'COMPLETE', planId: before.id } });
      expect(after.revision).toBe(before.revision + 1);
      if (entry.name === 'rename') {
        expect(after.title).toBe(title);
        expect(after.document).toEqual(before.document);
      } else if (entry.name === 'remove') {
        expect(after.document.placements.map((row: any) => row.id)).toEqual(before.document.placements.filter((row: any) => row.id !== leaf.id).map((row: any) => row.id));
      } else {
        expect(after.document.placements.length).toBeGreaterThan(before.document.placements.length);
        for (const row of before.document.placements) expect(after.document.placements).toContainEqual(row);
      }
      await page.reload();
      await expect(page.getByRole('link', { name: 'Mở My Roadmap', exact: true })).toBeVisible({ timeout: 30_000 });
    }
    console.log(JSON.stringify({ evidence: 'CORE_MATRIX_VERIFIED', case: entry.name, taskId: entry.taskId, planId: after.id,
      revision: after.revision, status: task.status, decisions: task.counters.decisions, tools: task.counters.tools }));
  }
});

test('core LIVE catalog retrieval reaches an exactly confirmed native clone', async ({ page }) => {
  test.skip(process.env.E2E_COPILOT_CORE_CLONE !== 'true', 'Requires one bounded public retrieval and native clone fixture.');
  test.setTimeout(240_000);
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!);
  const capability = (await (await aiRequest(page, '/api/learning-companion/capabilities')).json()).data;
  const created = await aiRequest(page, '/api/learning-companion/conversations', 'POST', {
    requestId: randomUUID(), consent: { accepted: true, termsVersion: capability.termsVersion, profileVersion: capability.profileVersion },
  });
  expect(created.status()).toBe(201);
  const conversation = (await created.json()).data;
  const conversationId = conversation.conversationId;
  const sqlCase = process.env.E2E_COPILOT_SQL_CLONE === 'true';
  const diagnosis = process.env.E2E_COPILOT_CATALOG_DIAGNOSIS === 'true';
  const sourceId = sqlCase ? 'roadmap.sql' : 'roadmap.data-engineer';
  const sourceTitle = sqlCase ? 'SQL' : 'Kỹ sư Dữ liệu';
  const question = diagnosis ? 'Danh mục NexEdu có kỹ năng SQL hay không?'
    : sqlCase ? 'Tìm kỹ năng SQL công khai trong danh mục NexEdu. Giải thích phạm vi và nội dung chính để tôi xem trước khi chọn học.'
    : 'Tìm trong danh mục NexEdu hai lộ trình “Python” và “Kỹ sư Dữ liệu”. Cho tôi biết phạm vi của từng lộ trình; chưa chọn hoặc sao chép gì.';
  const submitted = await aiRequest(page, `/api/learning-companion/conversations/${conversationId}/turns`, 'POST', {
    requestId: randomUUID(), expectedRevision: conversation.revision, text: question,
  });
  expect(submitted.status()).toBe(202);
  const turnId = (await submitted.json()).data.turnId;
  console.log(JSON.stringify({ evidence: 'CORE_CLONE_ADMITTED', conversationId, turnId }));
  let turn: any;
  await expect.poll(async () => {
    turn = (await (await aiRequest(page, `/api/learning-companion/conversations/${conversationId}/turns/${turnId}`)).json()).data;
    return turn?.status;
  }, { timeout: 150_000, intervals: [1000, 2000, 4000] }).toMatch(/^(COMPLETED|FAILED|UNKNOWN|CANCELLED)$/u);
  console.log(JSON.stringify({ evidence: 'CORE_CATALOG_RESULT', conversationId, turnId, status: turn.status, reason: turn.reason }));
  expect(turn.status).toBe('COMPLETED');
  expect(turn.result.groundingStatus).toBe('GROUNDED');
  expect(turn.result.readView.candidates.map((candidate: any) => candidate.id)).toEqual(expect.arrayContaining(sqlCase ? [sourceId] : ['roadmap.python', sourceId]));
  if (diagnosis) return;
  await page.goto(`/my-roadmaps/operator?conversation=${conversationId}`);
  const candidateSection = page.getByRole('region', { name: 'Chọn lộ trình để sao chép' });
  await expect(candidateSection).toBeVisible({ timeout: 30_000 });
  const candidateRow = candidateSection.locator('li').filter({ hasText: sourceTitle }).first();
  await candidateRow.getByRole('button', { name: 'Sao chép', exact: true }).click();
  const title = `Copilot Core Clone ${conversationId.slice(0, 8)}`;
  await expect(page.locator(`#clone-title-${turnId}`)).toBeVisible({ timeout: 30_000 });
  await page.locator(`#clone-title-${turnId}`).fill(title);
  const commit = page.waitForResponse(response => new URL(response.url()).pathname === '/api/my-roadmaps' && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Xác nhận sao chép vào My Roadmap', exact: true }).click();
  await page.getByRole('button', { name: 'Xác nhận lưu', exact: true }).click();
  const committed = await commit;
  expect(committed.status()).toBe(201);
  const planId = (await committed.json()).data.planId;
  await expect(page.getByText('Đã xác minh bản sao trong My Roadmap.', { exact: true })).toBeVisible({ timeout: 30_000 });
  const readback = (await (await aiRequest(page, `/api/my-roadmaps/${planId}`)).json()).data;
  expect(readback).toMatchObject({ id: planId, title, sourceRoadmapId: sourceId });
  expect(readback.document.placements.length).toBeGreaterThan(0);
  const receipt = (await (await aiRequest(page, `/api/my-roadmaps/proposals/by-turn/${turnId}`)).json()).data;
  expect(receipt).toMatchObject({ status: 'CONFIRMED', receipt: { status: 'COMMITTED' } });
  await page.reload();
  await expect(page.getByText('Đã xác minh bản sao trong My Roadmap.', { exact: true })).toBeVisible({ timeout: 30_000 });
  console.log(JSON.stringify({ evidence: 'CORE_CLONE_VERIFIED', conversationId, turnId, planId, answerOrigin: turn.answerOrigin }));
});

test('core committed native fixture survives task and roadmap reload', async ({ page }) => {
  test.skip(!process.env.E2E_COPILOT_COMMITTED_TASK, 'Requires an exact committed fixture task.');
  test.setTimeout(120_000);
  const taskId = process.env.E2E_COPILOT_COMMITTED_TASK!;
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!);
  const task = (await (await aiRequest(page, `/api/learning-operator/tasks/${taskId}`)).json()).data;
  expect(['COMPLETED', 'PARTIAL']).toContain(task.status);
  expect(task.outcome.kind).toMatch(/^(COMPLETE|APPLIED_THEN_CHANGED|APPLIED_THEN_LEARNING_CHANGED)$/u);
  const planId = task.outcome.planId;
  const ownerReadback = await aiRequest(page, `/api/my-roadmaps/${planId}`);
  expect(ownerReadback.status()).toBe(200);
  const plan = (await ownerReadback.json()).data;
  expect(plan.revision).toBeGreaterThanOrEqual(task.outcome.committedRevision);
  await page.goto(`/my-roadmaps/operator?task=${taskId}`);
  await expect(page.locator(`a[href="/my-roadmaps/${planId}"]`).first()).toBeVisible({ timeout: 30_000 });
  await page.reload();
  await expect(page.locator(`a[href="/my-roadmaps/${planId}"]`).first()).toBeVisible({ timeout: 30_000 });
  await page.goto(`/my-roadmaps/${planId}`);
  await page.reload();
  await expect(page.getByText(plan.title, { exact: true }).first()).toBeVisible({ timeout: 20_000 });
  console.log(JSON.stringify({ evidence: 'CORE_NATIVE_RELOAD_VERIFIED', taskId, planId, decisions: task.counters.decisions, tools: task.counters.tools }));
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
      const draftText = 'Học Python cho phân tích dữ liệu';
      const savePromise = page.waitForResponse(
        (res) => {
          if (res.request().method() !== 'POST' || res.status() !== 200) return false;
          if (new URL(res.url()).pathname !== '/api/agent-workspace/drafts/companion') return false;
          try {
            const body = res.request().postDataJSON() as { content?: { text?: string } } | null;
            return body?.content?.text === draftText;
          } catch {
            return false;
          }
        },
        { timeout: 12_000 },
      );
      await composer.fill(draftText);
      await expect(composer).toHaveValue(draftText);
      await savePromise;

      await page.reload();
      await expect(page.locator('#workspace-composer')).toHaveValue(draftText, { timeout: 15_000 });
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

test('synthetic shared consent survives reload before a roadmap action', async ({ page }) => {
  test.skip(!process.env.E2E_STUDENT_FREE_EMAIL || !process.env.E2E_PASSWORD, 'Requires configured development learner credentials.');
  test.setTimeout(120_000);
  const conversationId = randomUUID();
  const draftId = randomUUID();
  const termsVersion = 'synthetic-companion-terms-v1';
  const profileVersion = 'synthetic-companion-profile-v1';
  const operatorConsent = { accepted: true as const, termsVersion: 'synthetic-operator-terms-v1', profileVersion: 'synthetic-operator-profile-v1' };
  const sharedConsent = { accepted: true as const, termsVersion, profileVersion, scope: COMPANION_SHARED_CONSENT_SCOPE, operatorConsent };
  const companionCapabilities = {
    enabled: true, mode: 'READ_ONLY', reason: 'READY', developmentPreview: false, termsVersion, profileVersion,
    features: { history: true, actions: true, context: false, practice: false, images: false, memory: false }, bounds: COMPANION_BOUNDS,
  };
  const roadmapCapabilities = {
    enabled: true, allowApply: false, providerEnabled: true, provider: 'GEMINI', model: 'synthetic-model',
    profileVersion: operatorConsent.profileVersion, policyVersion: 'synthetic-policy-v1', manifestVersion: 'synthetic-manifest-v1',
    termsVersion: operatorConsent.termsVersion, disclosure: 'Synthetic Operator terms.', executionMode: 'OPERATOR',
    bounds: { skills: 3, calls: 4, tools: 8, activeMs: 60_000 },
  };
  let storedConsent: Record<string, unknown> | null = null;
  let submittedConsent: (typeof sharedConsent) | null = null;
  let conversationCreates = 0;
  let turnPosts = 0;
  let roadmapPosts = 0;
  let roadmapRequest: Record<string, unknown> | null = null;
  let draftRevision = 0;
  let draftContent: Record<string, unknown> | null = null;
  const turns: Record<string, unknown>[] = [];
  const unexpectedMutations: string[] = [];

  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    const ok = (data: unknown, status = 200) => route.fulfill({ status, json: {
      success: status < 400, code: status, message: 'Synthetic browser fixture.', data, trace_id: 'synthetic-shared-consent',
    } });

    if (method === 'GET') {
      if (path === '/api/learning-companion/capabilities') return ok(companionCapabilities);
      if (path === '/api/learning-operator/capabilities') return ok(roadmapCapabilities);
      if (path === '/api/agent-workspace/drafts/companion') return ok(draftContent ? {
        id: draftId, mode: 'COMPANION', revision: draftRevision, content: draftContent,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      } : null);
      if (path === '/api/learning-companion/conversations') return ok({ items: storedConsent ? [{ id: conversationId, title: 'Synthetic conversation',
        createdAt: new Date().toISOString(), lastActivity: new Date().toISOString(), status: 'ACTIVE', turnCount: turns.length }] : [], nextCursor: null });
      if (path === `/api/learning-companion/conversations/${conversationId}`) return ok({ conversationId, revision: turns.length + 1,
        status: 'ACTIVE', turns, nextCursor: null, ...(storedConsent ? { consent: storedConsent } : {}) });
      if (path.startsWith(`/api/learning-companion/conversations/${conversationId}/turns/`)) {
        const turnId = path.split('/').at(-1);
        return ok(turns.find((turn) => turn.turnId === turnId) ?? { turnId, status: 'NOT_FOUND' });
      }
      return route.continue();
    }

    if (method === 'POST' && path === '/api/agent-workspace/drafts/companion') {
      const body = request.postDataJSON() as { content: Record<string, unknown> };
      draftContent = body.content;
      draftRevision++;
      return ok({ id: draftId, mode: 'COMPANION', revision: draftRevision, content: draftContent,
        expiresAt: new Date(Date.now() + 60_000).toISOString() });
    }
    if (method === 'DELETE' && path === '/api/agent-workspace/drafts/companion') {
      draftContent = null;
      return ok(null);
    }
    if (method === 'POST' && path === '/api/learning-companion/conversations') {
      conversationCreates++;
      const body = request.postDataJSON() as { consent: typeof sharedConsent };
      submittedConsent = body.consent;
      storedConsent = {
        termsVersion: body.consent.termsVersion,
        profileVersion: body.consent.profileVersion,
        scope: body.consent.scope,
        operatorConsent: { termsVersion: body.consent.operatorConsent.termsVersion, profileVersion: body.consent.operatorConsent.profileVersion },
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      };
      return ok({ conversationId, revision: 1 }, 201);
    }
    if (method === 'POST' && path === `/api/learning-companion/conversations/${conversationId}/turns`) {
      turnPosts++;
      const turnId = randomUUID();
      const body = request.postDataJSON() as Record<string, unknown>;
      const decision = { kind: 'PREPARE_ROADMAP', goal: 'Create a SQL learning roadmap.', destination: { kind: 'CREATE' } };
      turns.push({ turnId, sequence: turns.length + 1, status: 'COMPLETED', revision: 1, createdAt: new Date().toISOString(),
        inputText: String(body.text ?? body.message ?? 'Synthetic question'), actionDecision: decision, result: {
          blocks: [{ text: 'Synthetic answer. A roadmap can be prepared for review.', evidence: 'GENERAL', citationRefs: [] }],
          groundingStatus: 'GENERAL', supportingSources: [], relatedResources: [], actionDecision: decision,
        } });
      return ok({ conversationId, turnId, revision: turns.length + 1 }, 202);
    }
    if (method === 'POST' && path === `/api/learning-companion/conversations/${conversationId}/actions/roadmap`) {
      roadmapPosts++;
      roadmapRequest = request.postDataJSON() as Record<string, unknown>;
      return ok({ conversationId, turnId: randomUUID(), revision: turns.length + 1 }, 202);
    }
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      unexpectedMutations.push(`${method} ${path}`);
      return route.abort();
    }
    return route.continue();
  });

  await page.goto(`${origin}/my-roadmaps/operator`);
  const composer = page.locator('#workspace-composer');
  await expect(composer).toBeVisible();
  await composer.fill('Explain SQL joins.');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  const consentDialog = page.getByRole('dialog');
  await expect(consentDialog.getByRole('heading', { name: 'Đồng ý sử dụng NexEdu AI', exact: true })).toBeVisible();
  await expect(consentDialog).toContainText('NexEdu AI sử dụng câu hỏi và thông tin học tập bạn cho phép chia sẻ để hỗ trợ học tập. AI có thể mắc lỗi. Bạn có thể xem và quản lý dữ liệu đã lưu.');
  const consentButton = consentDialog.getByRole('button', { name: 'Đồng ý và tiếp tục', exact: true });
  await expect(consentButton).toBeEnabled();
  await consentButton.click();
  await expect.poll(() => conversationCreates).toBe(1);
  expect(submittedConsent).toMatchObject(sharedConsent);
  expect(storedConsent).toMatchObject({
    termsVersion, profileVersion, scope: COMPANION_SHARED_CONSENT_SCOPE,
    operatorConsent: { termsVersion: operatorConsent.termsVersion, profileVersion: operatorConsent.profileVersion },
  });
  await expect.poll(() => turnPosts).toBe(1);

  await page.goto(`${origin}/my-roadmaps/operator?conversation=${conversationId}`);
  await page.reload();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Đồng ý sử dụng NexEdu AI', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Chuẩn bị bản xem trước', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Chuẩn bị bản xem trước', exact: true }).click();
  const roadmapDialog = page.getByRole('dialog');
  await expect(roadmapDialog).toContainText('Chuẩn bị đề xuất My Roadmap');
  await roadmapDialog.locator('input[type="checkbox"]').check();
  await roadmapDialog.getByRole('button', { name: 'Tiếp tục', exact: true }).click();
  await expect.poll(() => roadmapPosts).toBe(1);
  expect(roadmapRequest).toMatchObject({ operatorConsent });
  expect(conversationCreates).toBe(1);
  expect(unexpectedMutations).toEqual([]);
});

test('synthetic optimistic turn retry looks up the original and preserves the next draft and source', async ({ page }) => {
  test.skip(!process.env.E2E_STUDENT_FREE_EMAIL || !process.env.E2E_PASSWORD, 'Requires configured development learner credentials.');
  test.setTimeout(90_000);
  const conversationId = randomUUID();
  const turnId = randomUUID();
  const draftId = randomUUID();
  const termsVersion = 'synthetic-companion-terms-v1';
  const profileVersion = 'synthetic-companion-profile-v1';
  const contextRef = { kind: 'PUBLIC_ROADMAP' as const, id: 'roadmap.sql' };
  const consent = { termsVersion, profileVersion, scope: COMPANION_SHARED_CONSENT_SCOPE,
    operatorConsent: { termsVersion: 'synthetic-operator-terms-v1', profileVersion: 'synthetic-operator-profile-v1' },
    expiresAt: new Date(Date.now() + 60_000).toISOString() };
  const capabilities = {
    enabled: true, mode: 'READ_ONLY', reason: 'READY', developmentPreview: false, termsVersion, profileVersion,
    features: { history: true, actions: true, context: true, practice: false, images: false, memory: false }, bounds: COMPANION_BOUNDS,
  };
  const operatorCapabilities = { enabled: true, allowApply: false, providerEnabled: true, provider: 'GEMINI', model: 'synthetic-model',
    profileVersion: 'synthetic-operator-profile-v1', policyVersion: 'synthetic-policy-v1', manifestVersion: 'synthetic-manifest-v1',
    termsVersion: 'synthetic-operator-terms-v1', disclosure: 'Synthetic Operator terms.', executionMode: 'OPERATOR',
    bounds: { skills: 3, calls: 4, tools: 8, activeMs: 60_000 } };
  const context = { ref: contextRef, title: 'Synthetic SQL source', scope: 'Published NexEdu metadata',
    freshness: { contentHash: 'a'.repeat(64) }, readable: true as const, providerDisposition: 'ELIGIBLE' as const,
    omittedFields: [], sourceSummary: [{ id: 'synthetic-sql', kind: 'ROADMAP' as const, locator: 'synthetic' }] };
  let draftRevision = 1;
  let draftContent: Record<string, unknown> = { mode: 'COMPANION', text: '', contextRefs: [contextRef], conversationId };
  let admissionStarted!: () => void;
  let releaseAdmission!: () => void;
  const admissionStartedPromise = new Promise<void>((resolve) => { admissionStarted = resolve; });
  const admissionGate = new Promise<void>((resolve) => { releaseAdmission = resolve; });
  let turnPosts = 0;
  let originalTurnLookups = 0;
  const lookedUpRequestIds: string[] = [];
  const syntheticRequests: string[] = [];
  let lookupStarted!: () => void;
  const lookupStartedPromise = new Promise<void>((resolve) => { lookupStarted = resolve; });
  const submitted: Record<string, unknown>[] = [];
  const unexpectedMutations: string[] = [];
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!);
  page.on('request', (request) => syntheticRequests.push(`${request.method()} ${new URL(request.url()).pathname}`));
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    const ok = (data: unknown, status = 200) => route.fulfill({ status, json: {
      success: status < 400, code: status, message: 'Synthetic browser fixture.', data, trace_id: 'synthetic-optimistic-retry',
    } });
    if (method === 'GET') {
      if (path === '/api/learning-companion/capabilities') return ok(capabilities);
      if (path === '/api/learning-operator/capabilities') return ok(operatorCapabilities);
      if (path === '/api/agent-workspace/drafts/companion') return ok({ id: draftId, mode: 'COMPANION',
        revision: draftRevision, content: draftContent, expiresAt: new Date(Date.now() + 60_000).toISOString() });
      if (path === `/api/learning-companion/conversations/${conversationId}`) return ok({ conversationId, revision: 2,
        status: 'ACTIVE', turns: [], nextCursor: null, consent });
      if (path === `/api/learning-companion/conversations/${conversationId}/turns`) {
        originalTurnLookups++;
        lookedUpRequestIds.push(new URL(request.url()).searchParams.get('requestId') ?? '');
        lookupStarted();
        return ok({ reason: 'LOOKUP_UNAVAILABLE' }, 503);
      }
      if (path === '/api/learning-companion/conversations') return ok({ items: [{ id: conversationId, title: 'Synthetic conversation',
        createdAt: new Date().toISOString(), lastActivity: new Date().toISOString(), status: 'ACTIVE', turnCount: turnPosts }], nextCursor: null });
      return route.continue();
    }
    if (method === 'POST' && path === '/api/agent-workspace/drafts/companion') {
      const body = request.postDataJSON() as { content: Record<string, unknown> };
      draftContent = body.content;
      draftRevision++;
      return ok({ id: draftId, mode: 'COMPANION', revision: draftRevision, content: draftContent,
        expiresAt: new Date(Date.now() + 60_000).toISOString() });
    }
    if (method === 'POST' && path === '/api/learning-companion/contexts/resolve') {
      const body = request.postDataJSON() as { refs: typeof contextRef[] };
      return ok({ contexts: body.refs.map((ref) => ({ ...context, ref })), rejected: [] });
    }
    if (method === 'POST' && path === `/api/learning-companion/conversations/${conversationId}/turns`) {
      turnPosts++;
      submitted.push(request.postDataJSON() as Record<string, unknown>);
      admissionStarted();
      await admissionGate;
      return ok({ reason: 'PROVIDER_DISABLED' }, 503);
    }
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      unexpectedMutations.push(`${method} ${path}`);
      return route.abort();
    }
    return route.continue();
  });

  await page.goto(`${origin}/my-roadmaps/operator?conversation=${conversationId}`);
  await expect.poll(() => syntheticRequests.filter((entry) => entry === 'POST /api/learning-companion/contexts/resolve').length).toBe(1);
  const composer = page.locator('#workspace-composer');
  await expect(composer).toBeVisible();
  await expect(page.getByRole('group', { name: 'Nguồn học đã chọn (1/5)' })).toContainText('Synthetic SQL source');
  await composer.fill('Explain SQL joins.');
  const clickSend = page.getByRole('button', { name: 'Gửi', exact: true }).click();
  await admissionStartedPromise;
  await expect(page.getByRole('article', { name: 'Tin nhắn đang gửi' }).getByText('Explain SQL joins.', { exact: true })).toBeVisible();
  const inlineLoading = page.getByRole('status').filter({ hasText: 'NexEdu AI đang trả lời...' });
  await expect(inlineLoading).toHaveCount(1);
  releaseAdmission();
  await clickSend;
  const retryRow = page.getByRole('group', { name: 'Trạng thái câu trả lời' });
  await expect(retryRow).toContainText('Chưa nhận được phản hồi.');
  await expect(retryRow.getByRole('button', { name: 'Thử lại', exact: true })).toBeVisible();
  expect(submitted[0]).toMatchObject({ contextRefs: [contextRef] });

  const nextDraft = 'Keep the saved context for my next question.';
  await composer.fill(nextDraft);
  await expect(composer).toHaveValue(nextDraft);
  const originalLookupCount = originalTurnLookups;
  await retryRow.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await lookupStartedPromise;
  await expect.poll(() => originalTurnLookups).toBeGreaterThan(originalLookupCount);
  expect(lookedUpRequestIds).toContain(submitted[0]?.requestId);
  await expect(composer).toHaveValue(nextDraft);
  await expect(page.getByRole('group', { name: 'Nguồn học đã chọn (1/5)' })).toContainText('Synthetic SQL source');
  expect(draftContent).toMatchObject({ text: nextDraft, contextRefs: [contextRef] });
  expect(turnPosts).toBe(1);
  expect(unexpectedMutations).toEqual([]);
});

for (const outcome of ['success', 'unavailable', 'clarification-option', 'clarification-text'] as const) {
test(`synthetic response loading and ${outcome} states stay inline at desktop and narrow widths`, async ({ page }) => {
  test.skip(!process.env.E2E_STUDENT_FREE_EMAIL || !process.env.E2E_PASSWORD, 'Requires configured development learner credentials.');
  test.setTimeout(90_000);
  const conversationId = randomUUID();
  const termsVersion = 'synthetic-companion-terms-v1';
  const profileVersion = 'synthetic-companion-profile-v1';
  const consent = {
    termsVersion,
    profileVersion,
    scope: COMPANION_SHARED_CONSENT_SCOPE,
    operatorConsent: { termsVersion: 'synthetic-operator-terms-v1', profileVersion: 'synthetic-operator-profile-v1' },
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  };
  const capabilities = {
    enabled: true, mode: 'READ_ONLY', reason: 'READY', developmentPreview: false, termsVersion, profileVersion,
    features: { history: true, actions: true, context: true, practice: false, images: false, memory: false }, bounds: COMPANION_BOUNDS,
  };
  const operatorCapabilities = {
    enabled: true, allowApply: false, providerEnabled: true, provider: 'GEMINI', model: 'synthetic-model',
    profileVersion: 'synthetic-operator-profile-v1', policyVersion: 'synthetic-policy-v1', manifestVersion: 'synthetic-manifest-v1',
    termsVersion: 'synthetic-operator-terms-v1', disclosure: 'Synthetic Operator terms.', executionMode: 'OPERATOR',
    bounds: { skills: 3, calls: 4, tools: 8, activeMs: 60_000 },
  };
  const turns: Record<string, unknown>[] = [];
  const questionTurnId = randomUUID();
  const optionId = randomUUID();
  const replies: unknown[] = [];
  const isCard = outcome.startsWith('clarification-');
  if (isCard) turns.push({ turnId: questionTurnId, sequence: 1, status: 'COMPLETED', revision: 1,
    createdAt: new Date().toISOString(), inputText: 'Hãy phân tích giúp mình.', clarification: {
      rootTurnId: questionTurnId, questionTurnId, revision: 1, field: 'TOPIC', status: 'OPEN',
      question: 'Bạn muốn phân tích chủ đề nào?', expiresAt: new Date(Date.now() + 300_000).toISOString(),
      options: outcome === 'clarification-option' ? [{ id: optionId, label: 'Redis TTL' }] : [],
    } });
  const beforeReply = structuredClone(turns);
  let staleReads = outcome === 'clarification-text' ? 3 : 0;
  const unexpectedMutations: string[] = [];
  let turnPosts = 0;
  let draftRevision = 0;
  let draftContent: Record<string, unknown> | null = null;
  const draftId = randomUUID();
  let admissionStarted!: () => void;
  let releaseAdmission!: () => void;
  const admissionStartedPromise = new Promise<void>((resolve) => { admissionStarted = resolve; });
  const admissionGate = new Promise<void>((resolve) => { releaseAdmission = resolve; });

  await page.setViewportSize({ width: 1440, height: 900 });
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const method = request.method();
    const ok = (data: unknown, status = 200) => route.fulfill({ status, json: {
      success: status < 400, code: status, message: 'Synthetic browser fixture.', data, trace_id: 'synthetic-inline-state',
    } });

    if (method === 'GET') {
      if (path === '/api/learning-companion/capabilities') return ok(capabilities);
      if (path === '/api/learning-operator/capabilities') return ok(operatorCapabilities);
      if (path === '/api/agent-workspace/drafts/companion') return ok(draftContent ? {
        id: draftId, mode: 'COMPANION', revision: draftRevision, content: draftContent,
        expiresAt: new Date(Date.now() + 60_000).toISOString(),
      } : null);
      if (path === '/api/agent-workspace/drafts/operator') return ok(null);
      if (path === '/api/learning-companion/conversations') return ok({ items: [{ id: conversationId,
        title: 'Synthetic conversation', createdAt: new Date().toISOString(), lastActivity: new Date().toISOString(),
        status: 'ACTIVE', turnCount: turns.length }], nextCursor: null });
      if (path === `/api/learning-companion/conversations/${conversationId}` && turnPosts && staleReads > 0) {
        staleReads--;
        return ok({ conversationId, revision: 2, status: 'ACTIVE', turns: beforeReply, nextCursor: null, consent });
      }
      if (path === `/api/learning-companion/conversations/${conversationId}`) return ok({ conversationId,
        revision: turns.length + 1, status: 'ACTIVE', turns, nextCursor: null, consent });
      if (path.startsWith(`/api/learning-companion/conversations/${conversationId}/turns/`)) {
        const turnId = path.split('/').at(-1);
        return ok(turns.find((turn) => turn.turnId === turnId) ?? { turnId, status: 'NOT_FOUND' });
      }
      return route.continue();
    }

    if (method === 'POST' && path === '/api/agent-workspace/drafts/companion') {
      const body = request.postDataJSON() as { content: Record<string, unknown> };
      draftContent = body.content;
      draftRevision++;
      return ok({ id: draftId, mode: 'COMPANION', revision: draftRevision, content: draftContent,
        expiresAt: new Date(Date.now() + 60_000).toISOString() });
    }
    if (method === 'DELETE' && path === '/api/agent-workspace/drafts/companion') {
      draftContent = null;
      return ok(null);
    }
    if (method === 'POST' && path === `/api/learning-companion/conversations/${conversationId}/turns`) {
      turnPosts++;
      if (isCard) {
        replies.push(request.postDataJSON());
        const responseTurnId = randomUUID();
        Object.assign(turns[0]!.clarification as object, { status: 'RESOLVED', responseTurnId });
        turns.push({ turnId: responseTurnId, sequence: 2, status: 'COMPLETED', revision: 1, createdAt: new Date().toISOString(),
          result: { blocks: [{ text: 'Đã phân tích chủ đề.', evidence: 'GENERAL', citationRefs: [] }],
            groundingStatus: 'GENERAL', supportingSources: [], relatedResources: [] } });
        return ok({ conversationId, turnId: responseTurnId, revision: 3 }, 202);
      }
      if (turnPosts === 1) {
        const turnId = randomUUID();
        const body = request.postDataJSON() as { text?: string; message?: string };
        const completedTurn = { turnId, sequence: 1, status: 'COMPLETED', revision: 1, createdAt: new Date().toISOString(),
          inputText: body.text ?? body.message ?? 'Synthetic question', result: {
            blocks: [{ text: 'Synthetic completed answer.', evidence: 'GENERAL', citationRefs: [] }],
            groundingStatus: 'GENERAL', supportingSources: [], relatedResources: [],
          } };
        admissionStarted();
        await admissionGate;
        if (outcome === 'unavailable') return ok({ reason: 'PROVIDER_DISABLED' }, 503);
        turns.push(completedTurn);
        return ok({ conversationId, turnId, revision: 2 }, 202);
      }
      return ok({ reason: 'PROVIDER_DISABLED' }, 503);
    }
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
      unexpectedMutations.push(`${method} ${path}`);
      return route.abort();
    }
    return route.continue();
  });

  await page.goto(`${origin}/my-roadmaps/operator?conversation=${conversationId}`);
  const composer = page.locator('#workspace-composer');
  await expect(composer).toBeVisible();
  await composer.focus();
  await expect(composer).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1440);
  const initialMainText = await page.locator('main').innerText();
  expect(initialMainText).not.toMatch(/SAFE_OFF|INFERENCE_READY|CREATE_READY|OPENROUTER_HOLD|readyz|health/iu);
  await expect(page.getByText('NexEdu AI đang trả lời...', { exact: true })).toHaveCount(0);
  if (isCard) {
    const field = page.getByRole('textbox', { name: 'Câu trả lời của bạn' });
    await field.fill('Cơ sở dữ liệu');
    await field.dispatchEvent('keydown', { key: 'Enter', isComposing: true });
    await field.press('Shift+Enter');
    await field.pressSequentially('PostgreSQL');
    const draft = await field.inputValue();
    expect(draft).toContain('\n');
    await page.reload();
    await expect(field).toHaveValue(draft);
    await composer.fill('Soạn riêng');
    expect(replies).toEqual([]);
    const option = page.getByRole('button', { name: 'Redis TTL', exact: true });
    const suggested = outcome === 'clarification-option';
    await expect(option).toHaveCount(suggested ? 1 : 0);
    if (suggested) await option.click();
    else await field.press('Enter');
    await expect(field).toHaveCount(0);
    expect(replies).toEqual([expect.objectContaining({ clarificationReply: {
      rootTurnId: questionTurnId, questionTurnId, revision: 1,
      answer: suggested ? { kind: 'OPTION', optionId } : { kind: 'TEXT', text: draft },
    } })]);
    await expect(composer).toHaveValue('Soạn riêng');
    await expect(page.getByRole('region', { name: 'Làm rõ yêu cầu' }).getByText('Đã hoàn tất')).toBeVisible({ timeout: 10_000 });
    expect(replies).toHaveLength(1);
    expect(unexpectedMutations).toEqual([]);
    return;
  }
  await composer.fill('Explain SQL joins.');
  const firstSend = page.getByRole('button', { name: 'Gửi', exact: true }).click();
  await admissionStartedPromise;
  await firstSend;

  const loadingStatus = page.getByRole('status').filter({ hasText: 'NexEdu AI đang trả lời...' });
  await expect(loadingStatus).toHaveCount(1);
  await expect(loadingStatus).toHaveText('NexEdu AI đang trả lời...');
  const spinner = loadingStatus.locator('svg.animate-spin');
  await expect(spinner).toHaveCount(1);
  await expect(page.locator('main svg.animate-spin')).toHaveCount(1);
  expect((await spinner.boundingBox())?.width).toBeLessThanOrEqual(24);
  const loadingStyle = await loadingStatus.evaluate((node) => {
    const style = getComputedStyle(node);
    return { background: style.backgroundColor, borderWidth: style.borderTopWidth, shadow: style.boxShadow };
  });
  expect(loadingStyle).toEqual({ background: 'rgba(0, 0, 0, 0)', borderWidth: '0px', shadow: 'none' });
  await expect(page.getByRole('alert').filter({ hasText: /\S/u })).toHaveCount(0);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(composer).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const loadingBox = await loadingStatus.boundingBox();
  expect(loadingBox?.width).toBeLessThan(390);
  releaseAdmission();
  await expect(loadingStatus).toHaveCount(0);
  if (outcome === 'success') {
    await expect(page.getByText('Synthetic completed answer.', { exact: true })).toBeVisible();
  } else {
    const reply = page.getByRole('group', { name: 'Trạng thái câu trả lời' });
    await expect(reply).toContainText('Chưa nhận được phản hồi.');
    await expect(reply.getByRole('button', { name: 'Thử lại', exact: true })).toBeVisible();
    await expect(page.getByText(/PROVIDER_DISABLED|stack trace/)).toHaveCount(0);
  }
  await composer.focus();
  await expect(composer).toBeFocused();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(turnPosts).toBe(1);
  expect(unexpectedMutations).toEqual([]);
});
}

test('Post-PO UI/UX: mobile menu dialog focus restore, responsive viewports, legacy drawer error/retry, archive, and Admin', async ({ page }) => {
  test.skip(!process.env.E2E_STUDENT_FREE_EMAIL || !process.env.E2E_ADMIN_EMAIL || !process.env.E2E_PASSWORD, 'Requires configured development learner and admin credentials.');
  test.setTimeout(150_000);

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  let expectingNetworkAbort = false;
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const text = msg.text();
      if (expectingNetworkAbort && (text.includes('Failed to load resource') || text.includes('net::ERR_FAILED'))) {
        return;
      }
      consoleErrors.push(text);
    }
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  // 1. Learner /ai across desktop, tablet, and mobile viewports
  await page.setViewportSize({ width: 1280, height: 800 });
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');
  await expect(page.getByRole('heading', { name: 'NexEdu AI', exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('Hỏi đáp, ôn tập & lộ trình').first()).toBeVisible();

  for (const vp of [
    { width: 1280, height: 800 },
    { width: 768, height: 1024 },
    { width: 375, height: 812 },
    { width: 320, height: 740 },
  ]) {
    await page.setViewportSize(vp);
    await expect(page.locator('#workspace-composer')).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width);
  }

  // 2. Desktop persistent button -> Hồ sơ AI dialog -> Escape restores focus to trigger
  await page.setViewportSize({ width: 1280, height: 800 });
  const desktopProfileBtn = page.getByTestId('workspace-preferences-trigger');
  await desktopProfileBtn.focus();
  await desktopProfileBtn.click();
  const profileDialog = page.getByRole('dialog', { name: 'Hồ sơ AI' });
  await expect(profileDialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(profileDialog).toHaveCount(0);
  await expect(desktopProfileBtn).toBeFocused();

  // 3. Mobile 375x812 assistant menu -> Hồ sơ AI & Sửa My Roadmap -> Escape restores focus to trigger
  await page.setViewportSize({ width: 375, height: 812 });
  const moreActionsBtn = page.getByTestId('workspace-more-actions');
  await moreActionsBtn.click();
  await page.getByRole('menuitem', { name: 'Hồ sơ AI' }).click();
  await expect(profileDialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(profileDialog).toHaveCount(0);
  await expect(moreActionsBtn).toBeFocused();

  await moreActionsBtn.click();
  await page.getByRole('menuitem', { name: 'Sửa My Roadmap' }).click();
  const editDialog = page.getByRole('dialog', { name: 'Chỉnh sửa My Roadmap hiện có' });
  await expect(editDialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(editDialog).toHaveCount(0);
  await expect(moreActionsBtn).toBeFocused();

  // 4. Active legacy drawer fault & retry + real Analyst artifact readback & citation links
  expectingNetworkAbort = true;
  let abortLegacyRead = true;
  await page.route('**/api/learning-research/tasks*', async (route) => {
    if (abortLegacyRead && route.request().method() === 'GET') {
      return route.abort('failed');
    }
    return route.continue();
  });
  await page.getByTestId('workspace-research-activity-trigger').click();
  const drawer = page.getByTestId('research-activity-drawer');
  await expect(drawer).toBeVisible();
  await drawer.getByRole('button', { name: 'Làm mới trạng thái nghiên cứu', exact: true }).click();
  const drawerAlert = drawer.getByRole('region', { name: 'Nghiên cứu cũ đang xử lý' }).getByRole('alert');
  await expect(drawerAlert).toContainText('Chưa thể làm mới trạng thái.');
  abortLegacyRead = false;
  await drawerAlert.getByRole('button', { name: 'Thử lại', exact: true }).click();
  await expect(drawerAlert).toHaveCount(0, { timeout: 15_000 });
  await page.keyboard.press('Escape');
  await expect(drawer).toHaveCount(0);
  await page.unroute('**/api/learning-research/tasks*');

  // 5. Real Analyst artifact readback + GET fault/retry + citation links (queried from unified tasks)
  const tasksRes = await page.request.get('/api/learning-companion/tasks');
  expect(tasksRes.ok()).toBe(true);
  const tasksPayload = (await tasksRes.json()).data as { items?: Array<{ kind?: string; status?: string; conversationId?: string; artifactId?: string; openTarget?: { kind?: string; conversationId?: string; artifactId?: string } }> };
  const analystTask = tasksPayload.items?.find((item) =>
    item.status === 'COMPLETED' && (
      (item.openTarget?.kind === 'ARTIFACT' && item.openTarget.conversationId && item.openTarget.artifactId)
      || (item.conversationId && item.artifactId)
    ));
  const analystConvId = analystTask?.openTarget?.conversationId ?? analystTask?.conversationId ?? '';
  const analystArtifactId = analystTask?.openTarget?.artifactId ?? analystTask?.artifactId ?? '';
  expect(analystConvId).toBeTruthy();
  expect(analystArtifactId).toBeTruthy();
  let failArtifactOnce = true;
  await page.route(`**/api/learning-companion/conversations/${analystConvId}/artifacts/${analystArtifactId}*`, async (route) => {
    if (failArtifactOnce && route.request().method() === 'GET') {
      failArtifactOnce = false;
      return route.abort('failed');
    }
    return route.continue();
  });
  await page.goto(`${origin}/ai?conversation=${analystConvId}&artifact=${analystArtifactId}`, { waitUntil: 'domcontentloaded' });
  const focusRegion = page.getByRole('region', { name: 'Kết quả học tập' });
  const focusRetryBtn = focusRegion.getByRole('button', { name: 'Kiểm tra lại', exact: true });
  await expect(focusRetryBtn).toBeVisible({ timeout: 15_000 });
  await focusRetryBtn.click();
  const sourcesSection = focusRegion.getByRole('region', { name: 'Nguồn đã dùng' }).or(page.getByRole('region', { name: 'Nguồn đã dùng' }));
  await expect(sourcesSection).toBeVisible({ timeout: 20_000 });
  expect(await sourcesSection.locator('a').count()).toBeGreaterThan(0);
  await page.unroute(`**/api/learning-companion/conversations/${analystConvId}/artifacts/${analystArtifactId}*`);
  expectingNetworkAbort = false;

  // 6. Legacy /research archive readback at desktop + mobile
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto(`${origin}/research`, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('main')).toBeVisible({ timeout: 15_000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(1280);
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  // 7. Admin /admin/ai check across desktop and mobile, then return session to Learner
  await login(page, process.env.E2E_ADMIN_EMAIL!, '/admin/ai');
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(page.getByText('Trạng thái AI', { exact: true })).toBeVisible({ timeout: 20_000 });
  await expect(page.getByText('NexEdu AI · 7 ngày gần đây')).toBeVisible();
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  // Return browser to Learner
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');

  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});

test('Post-PO LIVE verification (1/2): MIXED Coach per-question provenance + distinct NEXT', async ({ page }) => {
  test.skip(process.env.E2E_POST_PO_LIVE !== 'true', 'Requires E2E_POST_PO_LIVE=true to run bounded LIVE verification.');
  test.setTimeout(300_000);

  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.goto(`${origin}/ai`, { waitUntil: 'domcontentloaded' });
  const capRes = await aiRequest(page, '/api/learning-companion/capabilities');
  expect(capRes.status()).toBe(200);
  const cap = (await capRes.json()).data;
  const unifiedTerms = cap.unifiedConsentProfile?.termsVersion ?? cap.termsVersion;
  const unifiedProfile = cap.unifiedConsentProfile?.profileVersion ?? cap.profileVersion;

  // 1. Fresh conversation for MIXED Coach per-question provenance + distinct NEXT
  const coachConvRes = await aiRequest(page, '/api/learning-companion/conversations', 'POST', {
    requestId: randomUUID(),
    engineVersion: 'UNIFIED_V1',
    workflowMode: 'CHAT',
    consent: { accepted: true, termsVersion: unifiedTerms, profileVersion: unifiedProfile },
  });
  expect(coachConvRes.status()).toBe(201);
  const coachConv = (await coachConvRes.json()).data;

  const startCoachRes = await aiRequest(page, `/api/learning-companion/conversations/${coachConv.conversationId}/sessions`, 'POST', {
    schemaVersion: 2,
    requestId: randomUUID(),
    expectedRevision: coachConv.revision,
    goal: 'Docker và spaced repetition',
    depth: 'STANDARD',
  });
  expect(startCoachRes.status()).toBe(202);
  let sessionView = (await startCoachRes.json()).data;
  const sessionId = sessionView.id;
  await expect.poll(async () => {
    const r = await aiRequest(page, `/api/learning-companion/conversations/${coachConv.conversationId}/sessions/${sessionId}`);
    sessionView = (await r.json()).data;
    return sessionView.pendingTurnId ? 'PENDING' : sessionView.stage;
  }, { timeout: 90_000, intervals: [1_000, 2_000, 3_000] }).toBe('QUESTION');

  expect(sessionView.sessionVersion).toBe(2);
  expect(sessionView.evidenceMode).toBe('MIXED');
  expect(sessionView.agenda.some((a: any) => a.evidenceMode === 'CATALOG')).toBe(true);
  expect(sessionView.agenda.some((a: any) => a.evidenceMode === 'GENERAL')).toBe(true);
  const q1Id = sessionView.question.id;
  const q1Prompt = sessionView.question.prompt;

  // Answer Q1 -> FEEDBACK
  const respRes = await aiRequest(page, `/api/learning-companion/conversations/${coachConv.conversationId}/sessions/${sessionId}/responses`, 'POST', {
    schemaVersion: 1,
    requestId: randomUUID(),
    expectedRevision: sessionView.revision,
    response: 'Docker đóng gói ứng dụng và thư viện phụ thuộc vào container cô lập để chạy nhất quán giữa các môi trường.',
  });
  expect(respRes.status()).toBe(202);
  await expect.poll(async () => {
    const r = await aiRequest(page, `/api/learning-companion/conversations/${coachConv.conversationId}/sessions/${sessionId}`);
    sessionView = (await r.json()).data;
    return sessionView.pendingTurnId ? 'PENDING' : sessionView.stage;
  }, { timeout: 90_000, intervals: [1_000, 2_000, 3_000] }).toBe('FEEDBACK');

  // NEXT -> Q2 must have distinct ID and distinct prompt!
  const nextRes = await aiRequest(page, `/api/learning-companion/conversations/${coachConv.conversationId}/sessions/${sessionId}/next`, 'POST', {
    schemaVersion: 2,
    requestId: randomUUID(),
    expectedRevision: sessionView.revision,
    questionId: q1Id,
  });
  expect(nextRes.status()).toBe(202);
  await expect.poll(async () => {
    const r = await aiRequest(page, `/api/learning-companion/conversations/${coachConv.conversationId}/sessions/${sessionId}`);
    sessionView = (await r.json()).data;
    return sessionView.pendingTurnId ? 'PENDING' : sessionView.stage;
  }, { timeout: 90_000, intervals: [1_000, 2_000, 3_000] }).toBe('QUESTION');

  expect(sessionView.currentQuestionIndex).toBe(2);
  expect(sessionView.question.id).not.toBe(q1Id);
  expect(sessionView.question.prompt.trim()).not.toBe(q1Prompt.trim());

  const q2Id = sessionView.question.id;
  const q2Prompt = String(sessionView.question.prompt ?? '');

  // FINISH -> COMPLETED / SUMMARY
  const finishRes = await aiRequest(page, `/api/learning-companion/conversations/${coachConv.conversationId}/sessions/${sessionId}/finish`, 'POST', {
    schemaVersion: 2,
    requestId: randomUUID(),
    expectedRevision: sessionView.revision,
    questionId: q2Id,
  });
  expect(finishRes.status()).toBe(202);
  await expect.poll(async () => {
    const r = await aiRequest(page, `/api/learning-companion/conversations/${coachConv.conversationId}/sessions/${sessionId}`);
    sessionView = (await r.json()).data;
    return sessionView.pendingTurnId ? 'PENDING' : sessionView.status;
  }, { timeout: 90_000, intervals: [1_000, 2_000, 3_000] }).toBe('COMPLETED');
  expect(sessionView.stage).toBe('SUMMARY');

  const coachConvDetailRes = await aiRequest(page, `/api/learning-companion/conversations/${coachConv.conversationId}`);
  const coachTurns = (await coachConvDetailRes.json()).data?.turns ?? [];
  const studyTurns = coachTurns.map((t: any) => ({
    turnId: t.turnId,
    kind: t.studySession?.stage ?? t.status,
    supportingSourcesCount: t.result?.supportingSources?.length ?? 0,
    supportingSourceTitles: (t.result?.supportingSources ?? []).map((s: any) => s.title),
  }));

  console.log(JSON.stringify({
    evidence: 'POST_PO_MIXED_COACH_NEXT_PASS',
    conversationId: coachConv.conversationId,
    sessionId,
    evidenceMode: sessionView.evidenceMode,
    agendaModes: sessionView.agenda.map((a: any) => ({ index: a.index, topic: a.topic, evidenceMode: a.evidenceMode })),
    q1Id,
    q2Id,
    q1Prompt: q1Prompt.slice(0, 120),
    q2Prompt: q2Prompt.slice(0, 120),
    studyTurns,
  }));
});

test('Post-PO LIVE verification (2/2): large 32-item Selected Source overview and final items', async ({ page }) => {
  test.skip(process.env.E2E_POST_PO_LIVE !== 'true', 'Requires E2E_POST_PO_LIVE=true to run bounded LIVE verification.');
  test.setTimeout(180_000);

  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.goto(`${origin}/ai`, { waitUntil: 'domcontentloaded' });
  const capRes = await aiRequest(page, '/api/learning-companion/capabilities');
  expect(capRes.status()).toBe(200);
  const cap = (await capRes.json()).data;
  const unifiedTerms = cap.unifiedConsentProfile?.termsVersion ?? cap.termsVersion;
  const unifiedProfile = cap.unifiedConsentProfile?.profileVersion ?? cap.profileVersion;

  const targetRef = { kind: 'PUBLIC_ROADMAP' as const, id: 'roadmap.backend' };
  const resolveRes = await aiRequest(page, '/api/learning-companion/contexts/resolve', 'POST', { refs: [targetRef] });
  expect(resolveRes.status()).toBe(200);
  const resolved = (await resolveRes.json()).data;
  expect(resolved.contexts?.length).toBe(1);
  const contentHash = resolved.contexts[0].freshness.contentHash;

  const selConvRes = await aiRequest(page, '/api/learning-companion/conversations', 'POST', {
    requestId: randomUUID(),
    engineVersion: 'UNIFIED_V1',
    workflowMode: 'CHAT',
    consent: { accepted: true, termsVersion: unifiedTerms, profileVersion: unifiedProfile },
  });
  expect(selConvRes.status()).toBe(201);
  const selConv = (await selConvRes.json()).data;

  const selTurnRes = await aiRequest(page, `/api/learning-companion/conversations/${selConv.conversationId}/turns`, 'POST', {
    requestId: randomUUID(),
    expectedRevision: selConv.revision,
    text: 'Hãy tóm tắt tổng quan lộ trình Backend này (bao gồm đủ các giai đoạn) và cho biết các mục cuối cùng về vận hành / triển khai nói về gì?',
    contextRefs: [targetRef],
    contextSnapshot: [{ ref: targetRef, contentHash }],
  });
  expect(selTurnRes.status()).toBe(202);
  const selTurnId = (await selTurnRes.json()).data.turnId;
  let selTurn: any;
  await expect.poll(async () => {
    const r = await aiRequest(page, `/api/learning-companion/conversations/${selConv.conversationId}/turns/${selTurnId}`);
    selTurn = (await r.json()).data;
    return selTurn?.status;
  }, { timeout: 120_000, intervals: [1_000, 2_000, 4_000] }).toMatch(/^(COMPLETED|FAILED|UNKNOWN|CANCELLED)$/u);

  expect(selTurn.status).toBe('COMPLETED');
  expect(selTurn.result?.blocks?.length).toBeGreaterThan(0);
  expect(selTurn.result?.supportingSources?.length ?? 0).toBeGreaterThan(0);
  await page.goto(`${origin}/ai?conversation=${selConv.conversationId}`, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('article').first()).toBeVisible({ timeout: 20_000 });
  const mainBody = await page.locator('main').innerText();
  expect(mainBody).not.toMatch(/\b(SAFE_OFF|PROVIDER_RESPONSE_INVALID|SOURCE_CHANGED)\b/);

  console.log(JSON.stringify({
    evidence: 'POST_PO_LARGE_SELECTED_SOURCE_PASS',
    conversationId: selConv.conversationId,
    turnId: selTurnId,
    answerOrigin: selTurn.answerOrigin,
    groundingStatus: selTurn.result?.groundingStatus,
    supportingSources: (selTurn.result?.supportingSources ?? []).map((s: any) => ({ title: s.title, href: s.href })),
    answerPreview: JSON.stringify(selTurn.result?.blocks ?? []).slice(0, 600),
  }));
});

test('Final Refinement LIVE E2E: Q&A -> Multi-Agent -> Coach -> Roadmap Create/Preview/Save -> Profile -> Admin', async ({ page, browser }) => {
  test.skip(process.env.E2E_FINAL_REFINEMENT_LIVE !== 'true', 'Requires E2E_FINAL_REFINEMENT_LIVE=true.');
  test.setTimeout(420_000);

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.setViewportSize({ width: 1280, height: 800 });
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');
  await expect(page.locator('#workspace-composer')).toBeEditable({ timeout: 25_000 });

  // Verify Operator allowApply === true on runtime
  const opCap = (await (await aiRequest(page, '/api/learning-operator/capabilities')).json()).data;
  expect(opCap).toMatchObject({ enabled: true, allowApply: true });

  // 1. AI Profile V2 + Source Picker stability (no reload/flicker)
  await page.getByRole('button', { name: 'Mở Hồ sơ AI' }).click();
  const profileDialog = page.getByRole('dialog', { name: 'Hồ sơ AI' });
  await expect(profileDialog).toBeVisible();
  await profileDialog.getByRole('button', { name: 'Đóng' }).first().click();
  await expect(profileDialog).toBeHidden();
  // Reopen Hồ sơ AI to confirm zero loading flicker on second open
  await page.getByRole('button', { name: 'Mở Hồ sơ AI' }).click();
  await expect(profileDialog).toBeVisible();
  await expect(profileDialog.getByText('Đang tải Hồ sơ AI…')).toHaveCount(0);
  await profileDialog.getByRole('button', { name: 'Đóng' }).first().click();
  await expect(profileDialog).toBeHidden();
  console.log('E2E_STEP_1_PROFILE_OK');

  await page.getByRole('button', { name: 'Chọn nguồn học' }).click();
  const srcDialog = page.getByRole('dialog', { name: 'Nguồn cho câu hỏi' });
  await expect(srcDialog).toBeVisible();
  await srcDialog.getByRole('button', { name: 'Hoàn tất' }).click();
  await expect(srcDialog).toBeHidden();
  console.log('E2E_STEP_1B_SOURCE_PICKER_OK');

  // Capture DOM identity to prove zero full-workspace remount on first message
  await page.evaluate(() => {
    (window as any).__sidebarNode = document.querySelector('aside');
    (window as any).__composerNode = document.querySelector('#workspace-composer');
  });

  // 2. Normal Q&A -> direct ANSWER (no fake Multi-Agent activity)
  await page.locator('#workspace-composer').fill('HTTP GET và POST khác nhau điểm chính nào? Giải thích ngắn gọn.');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  const consentDlg = page.getByRole('dialog', { name: /Đồng ý sử dụng NexEdu AI|Bắt đầu trò chuyện/ });
  if (await consentDlg.isVisible({ timeout: 4_000 }).catch(() => false)) {
    await consentDlg.getByRole('button', { name: /Đồng ý và tiếp tục/ }).click();
  }
  await expect(page.locator('article').filter({ hasText: 'HTTP GET và POST' }).locator('p, li').nth(1)).toBeVisible({ timeout: 60_000 });
  const domStable = await page.evaluate(() => ({
    sameSidebar: (window as any).__sidebarNode === document.querySelector('aside'),
    sameComposer: (window as any).__composerNode === document.querySelector('#workspace-composer'),
  }));
  expect(domStable).toEqual({ sameSidebar: true, sameComposer: true });
  const qaConvId = new URL(page.url()).searchParams.get('conversation');
  expect(qaConvId).toBeTruthy();
  console.log('E2E_STEP_2_QA_OK', { qaConvId });

  // 3. Combined Analysis + Practice -> Knowledge Analyst -> Study Coach handoff
  await page.locator('#workspace-composer').fill(
    'Hãy phân tích chuyên sâu về PostgreSQL Indexing (B-tree vs GIN) và mở phiên ôn tập ngắn cho mình sau khi phân tích xong.',
  );
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();

  // Expect inline Multi-Agent activity card to appear
  const activityRegion = page.locator('[aria-label="Hoạt động phối hợp Multi-Agent"]');
  await expect(activityRegion).toBeVisible({ timeout: 60_000 });
  console.log('E2E_STEP_3A_MULTI_AGENT_VISIBLE_OK');

  // While running/handing off, verify parallel Q&A still works
  await expect(page.locator('#workspace-composer')).toBeEditable({ timeout: 30_000 });
  await page.locator('#workspace-composer').fill('Trong khi chờ, cho mình hỏi RESTful nghĩa là gì một câu ngắn?');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  await expect(page.locator('article').filter({ hasText: 'RESTful nghĩa là gì' })).toBeVisible({ timeout: 60_000 });
  console.log('E2E_STEP_3B_PARALLEL_QA_OK');

  // Wait for Study Coach CTA on the Multi-Agent card or manual fallback
  const openCoachBtn = page.getByRole('button', { name: /Mở phiên ôn tập/ }).first();
  await expect(openCoachBtn).toBeVisible({ timeout: 120_000 });
  await expect(openCoachBtn).toBeEnabled({ timeout: 90_000 });
  await openCoachBtn.click();
  console.log('E2E_STEP_3C_HANDOFF_COACH_OPEN_OK');

  // 4. Study Coach E2E: No panel blanking, MCQ choices if present, explain, NEXT, SUMMARY, reload restore
  const coachSection = page.locator('[aria-labelledby="unified-workspace-focus-title"]');
  await expect(coachSection).toBeVisible({ timeout: 20_000 });
  await expect(coachSection.getByRole('heading', { level: 3 })).toBeVisible({ timeout: 20_000 });

  // Watch for any flash of "Đang tải nội dung…" during answer submission
  await page.evaluate(() => {
    (window as any).__sawLoadingFlash = false;
    const sec = document.querySelector('[aria-labelledby="unified-workspace-focus-title"]');
    if (sec) {
      const obs = new MutationObserver(() => {
        if (sec.textContent?.includes('Đang tải nội dung…')) (window as any).__sawLoadingFlash = true;
      });
      obs.observe(sec, { childList: true, subtree: true, characterData: true });
    }
  });

  const choiceGroup = coachSection.getByRole('group', { name: 'Các lựa chọn trắc nghiệm' });
  if (await choiceGroup.isVisible().catch(() => false)) {
    await choiceGroup.getByRole('button').first().click();
  } else {
    await coachSection.locator('#study-session-response').fill('B-tree phù hợp truy vấn so sánh bằng và khoảng, còn GIN phù hợp dữ liệu mảng hoặc JSONB.');
  }
  await coachSection.getByRole('button', { name: 'Gửi câu trả lời' }).click();
  await expect(coachSection.getByText('Nhận xét từ Study Coach')).toBeVisible({ timeout: 60_000 });
  expect(await page.evaluate(() => Boolean((window as any).__sawLoadingFlash))).toBe(false);

  // Trigger AI Answer Analysis / Explanation
  const explainBtn = coachSection.getByRole('button', { name: /Phân tích & giải thích đáp án/ });
  if (await explainBtn.isVisible().catch(() => false)) {
    await explainBtn.click();
    await expect(coachSection.locator('p').filter({ hasText: 'Phân tích & giải thích đáp án' }).first()).toBeVisible({ timeout: 60_000 });
  }

  // Advance NEXT
  const nextBtn = coachSection.getByRole('button', { name: /Tiếp câu khác|Hoàn thành & Tổng kết/ });
  await expect(nextBtn).toBeVisible({ timeout: 15_000 });
  await nextBtn.click();
  await expect(coachSection.getByText(/Câu 2\/|Tổng kết phiên ôn tập/)).toBeVisible({ timeout: 60_000 });

  // Finish to SUMMARY if still ACTIVE
  const finishBtn = coachSection.getByRole('button', { name: /Kết thúc & Tổng kết/ });
  if (await finishBtn.isVisible().catch(() => false)) {
    await finishBtn.click();
  }
  await expect(coachSection.getByText('Tổng kết phiên ôn tập')).toBeVisible({ timeout: 60_000 });

  // Reload and assert session summary restores
  const coachSessionUrl = page.url();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('[aria-labelledby="unified-workspace-focus-title"]').getByText('Tổng kết phiên ôn tập')).toBeVisible({ timeout: 25_000 });
  console.log('E2E_STEP_4_COACH_SUMMARY_RELOAD_OK', { coachSessionUrl });

  // 5. Native Roadmap: Natural request -> Auto-Preview (or Clarification) -> Confirm & Save -> My Roadmap redirect
  await page.goto(`${origin}/ai`, { waitUntil: 'domcontentloaded' });
  await expect(page.locator('#workspace-composer')).toBeEditable({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Tạo & Sửa lộ trình', exact: true }).click();
  await page.locator('#workspace-composer').fill('Tạo lộ trình học Backend với Java, Spring Boot và SQL trong 6 tuần, bạn tự chọn các mục phù hợp nhất trong catalog.');
  await page.getByRole('button', { name: /^(?:Gửi|Tạo bản xem trước)$/u }).click();
  if (await consentDlg.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await consentDlg.getByRole('button', { name: /Đồng ý và tiếp tục/ }).click();
  }

  // If AI asks clarification, answer via inline Clarification Card directly
  const confirmRoadmapBtn = page.getByRole('button', { name: 'Xác nhận và lưu lộ trình', exact: true });
  await expect.poll(async () => {
    if (await confirmRoadmapBtn.isVisible().catch(() => false)) return 'PREVIEW';
    const clarifyCard = page.getByRole('region', { name: 'Cần làm rõ thông tin lộ trình' });
    if (await clarifyCard.isVisible().catch(() => false)) {
      const autoSuggestBtn = clarifyCard.getByRole('button', { name: 'Tự đề xuất hợp lý' });
      if (await autoSuggestBtn.isEnabled().catch(() => false)) {
        await autoSuggestBtn.click();
      }
      return 'CLARIFIED';
    }
    const taskClarify = page.getByRole('region', { name: 'Bổ sung thông tin lộ trình' });
    if (await taskClarify.isVisible().catch(() => false)) {
      const autoBtn = taskClarify.getByRole('button', { name: 'Tự đề xuất hợp lý' });
      if (await autoBtn.isEnabled().catch(() => false)) {
        await autoBtn.click();
      }
      return 'TASK_CLARIFIED';
    }
    return 'WAITING';
  }, { timeout: 150_000, intervals: [2_000, 3_000] }).toBe('PREVIEW');

  await expect(confirmRoadmapBtn).toBeEnabled({ timeout: 20_000 });
  await confirmRoadmapBtn.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Xác nhận và lưu lộ trình' }).click();

  // Wait for automatic redirect to /my-roadmaps/{planId}
  await page.waitForURL((u) => /^\/my-roadmaps\/[^/]+$/u.test(new URL(u).pathname), { timeout: 90_000 });
  const savedPlanUrl = page.url();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('main')).toBeVisible({ timeout: 20_000 });
  console.log('E2E_STEP_5_ROADMAP_SAVED_OK', { savedPlanUrl });

  // 6. Task drawer & mobile responsiveness
  await page.goto(`${origin}/ai?view=tasks`, { waitUntil: 'domcontentloaded' });
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.locator('#workspace-composer')).toBeVisible({ timeout: 20_000 });
  const mobileWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(mobileWidth).toBeLessThanOrEqual(375);
  console.log('E2E_STEP_6_MOBILE_OK', { mobileWidth });

  // 7. Admin /admin/ai sanity check in isolated context (desktop + mobile)
  const adminContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const adminPage = await adminContext.newPage();
  const adminConsoleErrors: string[] = [];
  adminPage.on('console', (msg) => {
    if (msg.type() === 'error') adminConsoleErrors.push(msg.text());
  });
  await login(adminPage, process.env.E2E_ADMIN_EMAIL!, '/admin/ai');
  await expect(adminPage.locator('main')).toBeVisible({ timeout: 25_000 });
  await adminPage.setViewportSize({ width: 375, height: 812 });
  expect(await adminPage.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  expect(adminConsoleErrors).toEqual([]);
  await adminContext.close();
  console.log('E2E_STEP_7_ADMIN_OK');

  // Return browser session check logs
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  console.log(JSON.stringify({
    evidence: 'FINAL_REFINEMENT_LIVE_E2E_PASS',
    qaConvId,
    coachSessionUrl,
    savedPlanUrl,
    mobileWidth,
  }));
});

test('Final Refinement LIVE E2E — Part 2: Roadmap Create/Preview/Save -> Mobile -> Admin', async ({ page, browser }) => {
  test.skip(process.env.E2E_FINAL_REFINEMENT_LIVE !== 'true', 'Requires E2E_FINAL_REFINEMENT_LIVE=true.');
  test.setTimeout(300_000);

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.setViewportSize({ width: 1280, height: 800 });
  await login(page, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');
  await expect(page.locator('#workspace-composer')).toBeEditable({ timeout: 25_000 });
  const origin = new URL(page.url()).origin;

  const opCap = (await (await aiRequest(page, '/api/learning-operator/capabilities')).json()).data;
  expect(opCap).toMatchObject({ enabled: true, allowApply: true });

  // 5. Native Roadmap: Natural request -> Auto-Preview (or Clarification) -> Confirm & Save -> My Roadmap redirect
  await page.getByRole('button', { name: 'Tạo & Sửa lộ trình', exact: true }).click();
  await page.locator('#workspace-composer').fill('Tạo lộ trình học Backend với Java, Spring Boot và SQL trong 6 tuần, bạn tự chọn các mục phù hợp nhất trong catalog.');
  await page.getByRole('button', { name: /^(?:Gửi|Tạo bản xem trước)$/u }).click();
  const consentDlg = page.getByRole('dialog', { name: /Đồng ý sử dụng NexEdu AI|Bắt đầu trò chuyện/ });
  if (await consentDlg.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await consentDlg.getByRole('button', { name: /Đồng ý và tiếp tục/ }).click();
  }

  const confirmRoadmapBtn = page.getByRole('button', { name: 'Xác nhận và lưu lộ trình', exact: true });
  await expect.poll(async () => {
    if (await confirmRoadmapBtn.isVisible().catch(() => false)) return 'PREVIEW';
    const clarifyCard = page.getByRole('region', { name: 'Cần làm rõ thông tin lộ trình' });
    if (await clarifyCard.isVisible().catch(() => false)) {
      const autoSuggestBtn = clarifyCard.getByRole('button', { name: 'Tự đề xuất hợp lý' });
      if (await autoSuggestBtn.isEnabled().catch(() => false)) {
        await autoSuggestBtn.click();
      }
      return 'CLARIFIED';
    }
    const taskClarify = page.getByRole('region', { name: 'Bổ sung thông tin lộ trình' });
    if (await taskClarify.isVisible().catch(() => false)) {
      const autoBtn = taskClarify.getByRole('button', { name: 'Tự đề xuất hợp lý' });
      if (await autoBtn.isEnabled().catch(() => false)) {
        await autoBtn.click();
      }
      return 'TASK_CLARIFIED';
    }
    return 'WAITING';
  }, { timeout: 150_000, intervals: [2_000, 3_000] }).toBe('PREVIEW');

  await expect(confirmRoadmapBtn).toBeEnabled({ timeout: 20_000 });
  await confirmRoadmapBtn.click();
  await page.getByRole('dialog').getByRole('button', { name: 'Xác nhận và lưu lộ trình' }).click();

  await page.waitForURL((u) => /^\/my-roadmaps\/[^/]+$/u.test(new URL(u).pathname), { timeout: 90_000 });
  const savedPlanUrl = page.url();
  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('main')).toBeVisible({ timeout: 20_000 });
  console.log('E2E_STEP_5_ROADMAP_SAVED_OK', { savedPlanUrl });

  // 6. Task drawer & mobile responsiveness
  await page.goto(`${origin}/ai?view=tasks`, { waitUntil: 'domcontentloaded' });
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.locator('#workspace-composer')).toBeVisible({ timeout: 20_000 });
  const mobileWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(mobileWidth).toBeLessThanOrEqual(375);
  console.log('E2E_STEP_6_MOBILE_OK', { mobileWidth });

  // 7. Admin /admin/ai sanity check in isolated context (desktop + mobile)
  const adminContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const adminPage = await adminContext.newPage();
  const adminConsoleErrors: string[] = [];
  adminPage.on('console', (msg) => {
    if (msg.type() === 'error') adminConsoleErrors.push(msg.text());
  });
  await login(adminPage, process.env.E2E_ADMIN_EMAIL!, '/admin/ai');
  await expect(adminPage.locator('main')).toBeVisible({ timeout: 25_000 });
  await adminPage.setViewportSize({ width: 375, height: 812 });
  expect(await adminPage.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);
  expect(adminConsoleErrors).toEqual([]);
  await adminContext.close();
  console.log('E2E_STEP_7_ADMIN_OK');

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  console.log(JSON.stringify({
    evidence: 'FINAL_REFINEMENT_LIVE_E2E_PART2_PASS',
    savedPlanUrl,
    mobileWidth,
  }));
});

test('Admin binhdev: /my-roadmaps/operator redirects to /ai and Knowledge Analyst runs with parallel Q&A', async ({ page }) => {
  test.skip(process.env.E2E_FINAL_REFINEMENT_LIVE !== 'true', 'Requires E2E_FINAL_REFINEMENT_LIVE=true.');
  test.setTimeout(240_000);

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.setViewportSize({ width: 1280, height: 800 });
  await login(page, process.env.E2E_ADMIN_EMAIL!, '/my-roadmaps/operator');
  await page.waitForURL((u) => new URL(u).pathname === '/ai', { timeout: 25_000 });
  await expect(page.locator('#workspace-composer')).toBeEditable({ timeout: 25_000 });

  await page.locator('#workspace-composer').fill('Phân tích chuyên sâu và so sánh Node.js với Spring Boot để phát triển Backend.');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  const consentDlg = page.getByRole('dialog', { name: /Đồng ý sử dụng NexEdu AI|Bắt đầu trò chuyện/ });
  if (await consentDlg.isVisible({ timeout: 4_000 }).catch(() => false)) {
    await consentDlg.getByRole('button', { name: /Đồng ý và tiếp tục/ }).click();
  }

  const activityCard = page.getByRole('region', { name: 'Hoạt động phối hợp Multi-Agent' }).first();
  await expect(activityCard).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText('Trợ lý AI hiện đang bận. Vui lòng thử lại sau.')).toHaveCount(0);

  await expect(page.locator('#workspace-composer')).toBeEditable({ timeout: 30_000 });
  await page.locator('#workspace-composer').fill('REST API là gì một câu ngắn?');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  await expect(page.locator('article').filter({ hasText: 'REST API là gì' }).getByRole('heading', { level: 2 })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText('Trợ lý AI hiện đang bận. Vui lòng thử lại sau.')).toHaveCount(0);

  const viewAnalysisBtn = page.getByRole('button', { name: /Xem kết quả|Xem bản phân tích/ }).first();
  await expect(viewAnalysisBtn).toBeVisible({ timeout: 120_000 });
  await expect(viewAnalysisBtn).toBeEnabled({ timeout: 60_000 });
  await viewAnalysisBtn.click();

  const focusSection = page.locator('[aria-labelledby="unified-workspace-focus-title"]');
  await expect(focusSection).toBeVisible({ timeout: 25_000 });
  await expect(focusSection.getByRole('heading', { level: 3 })).toBeVisible({ timeout: 25_000 });
  const focusUrl = page.url();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  console.log(JSON.stringify({
    evidence: 'BINHDEV_ADMIN_MULTI_AGENT_LIVE_PASS',
    redirectedPath: '/ai',
    focusUrl,
  }));
});

test('Final Phase LIVE: First-message stability, Batch Quiz (binhdev auto + manual), CPM accounting & Learner Handoff + Roadmap', async ({ page, browser }) => {
  test.skip(process.env.E2E_BATCH_STUDY_LIVE !== 'true', 'Requires E2E_BATCH_STUDY_LIVE=true.');
  test.setTimeout(480_000);

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  await page.setViewportSize({ width: 1280, height: 800 });
  await login(page, process.env.E2E_ADMIN_EMAIL!, '/ai');
  await expect(page.locator('#workspace-composer')).toBeEditable({ timeout: 25_000 });

  // 1. First-message UI stability on new conversation (Q&A)
  await page.evaluate(() => {
    (window as any).__sawMsg = false;
    (window as any).__flashWelcomeCount = 0;
    (window as any).__flashWelcomeLog = [];
    (window as any).__flashCapsCount = 0;
    (window as any).__observeFirstSend = false;
    const obs = new MutationObserver(() => {
      if (!(window as any).__observeFirstSend) return;
      const articles = document.querySelectorAll('main article').length;
      const mainClone = document.querySelector('main')?.cloneNode(true) as HTMLElement | undefined;
      mainClone?.querySelector('aside')?.remove();
      const chatPaneText = mainClone?.textContent || '';
      if (articles > 0) {
        (window as any).__sawMsg = true;
      }
      if ((window as any).__sawMsg && chatPaneText.includes('Hôm nay bạn muốn học hay lập lộ trình nào?')) {
        (window as any).__flashWelcomeCount += 1;
        (window as any).__flashWelcomeLog.push({ t: Math.round(performance.now()), articles, url: location.search, head: chatPaneText.slice(0, 120) });
      }
      if (chatPaneText.includes('Đang kiểm tra trạng thái trợ lý...')) (window as any).__flashCapsCount += 1;
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  });

  await page.locator('#workspace-composer').fill('REST API là gì một câu ngắn?');
  await page.evaluate(() => { (window as any).__observeFirstSend = true; });
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  const consentDlg = page.getByRole('dialog', { name: /Đồng ý sử dụng NexEdu AI|Bắt đầu trò chuyện/ });
  if (await consentDlg.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await consentDlg.getByRole('button', { name: /Đồng ý và tiếp tục/ }).click();
  }
  await expect(page.locator('article').filter({ hasText: 'REST API là gì' }).getByRole('heading', { level: 2 })).toBeVisible({ timeout: 60_000 });
  const firstSendStats = await page.evaluate(() => {
    (window as any).__observeFirstSend = false;
    return {
      sawMsg: (window as any).__sawMsg,
      welcomeFlash: (window as any).__flashWelcomeCount,
      welcomeLog: (window as any).__flashWelcomeLog,
      capsFlash: (window as any).__flashCapsCount,
    };
  });
  console.log('BATCH_LIVE_STEP1_QA_STABILITY_DEBUG', JSON.stringify(firstSendStats));
  expect(firstSendStats.sawMsg).toBe(true);
  expect(firstSendStats.welcomeFlash).toBe(0);
  expect(firstSendStats.capsFlash).toBe(0);

  // 2. Automatic Study Coach activation -> Batch MCQ Quiz on binhdev
  await page.locator('#workspace-composer').fill('Hãy tạo bài ôn tập 3 câu trắc nghiệm về PostgreSQL B-Tree Index với Study Coach, mỗi lần một câu.');
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  const openAutoCoachBtn = page.getByRole('button', { name: /Mở phiên ôn tập/ }).first();
  await expect(openAutoCoachBtn).toBeVisible({ timeout: 120_000 });
  await expect(openAutoCoachBtn).toBeEnabled({ timeout: 90_000 });
  await openAutoCoachBtn.click();

  const focusSection = page.locator('[aria-labelledby="unified-workspace-focus-title"]');
  await expect(focusSection).toBeVisible({ timeout: 25_000 });
  await expect(focusSection.getByRole('heading', { level: 3 })).toBeVisible({ timeout: 90_000 });

  const autoUrl = new URL(page.url());
  const autoConvId = autoUrl.searchParams.get('conversation')!;
  const autoSessionId = autoUrl.searchParams.get('session')!;
  expect(autoConvId).toBeTruthy();
  expect(autoSessionId).toBeTruthy();

  // Assert hidden-answer invariant on GET /sessions/:id before any choice click
  const preAnswerRes = await aiRequest(page, `/api/learning-companion/conversations/${autoConvId}/sessions/${autoSessionId}`);
  expect(preAnswerRes.status()).toBe(200);
  const preAnswerJson = (await preAnswerRes.json()).data;
  expect(preAnswerJson.quizMode).toBe('BATCH_MCQ_V1');
  expect(preAnswerJson.questionTarget).toBe(3);
  expect(preAnswerJson.quizItems).toBeUndefined();
  expect(preAnswerJson.currentAnswer).toBeUndefined();
  expect(preAnswerJson.explanation).toBeUndefined();

  // Monitor panel for any loading flash during deterministic answer/next/finish
  await page.evaluate(() => {
    (window as any).__sawPanelLoading = false;
    (window as any).__sawAiSpinner = false;
    const sec = document.querySelector('[aria-labelledby="unified-workspace-focus-title"]');
    if (sec) {
      const obs = new MutationObserver(() => {
        const t = sec.textContent || '';
        if (t.includes('Đang tải nội dung…')) (window as any).__sawPanelLoading = true;
        if (t.includes('Đang xử lý yêu cầu…') || t.includes('Đang khởi tạo bộ câu hỏi')) (window as any).__sawAiSpinner = true;
      });
      obs.observe(sec, { childList: true, subtree: true, characterData: true });
    }
  });

  // Verify no textarea/extra Submit button; click Choice A directly -> instant grading
  await expect(focusSection.locator('#study-session-response')).toHaveCount(0);
  const q1Choices = focusSection.getByRole('group', { name: 'Các lựa chọn trắc nghiệm' }).getByRole('button');
  await expect(q1Choices).toHaveCount(4);
  const respondPromise = page.waitForResponse((res) =>
    res.request().method() === 'POST'
    && res.url().includes(`/sessions/${autoSessionId}/responses`),
  );
  await q1Choices.first().click();
  const respondRes = await respondPromise;
  expect(respondRes.status()).toBe(202);
  const respondData = (await respondRes.json()).data;
  expect(respondData.stage).toBe('REVEALED');
  expect(respondData.pendingTurnId).toBeUndefined();
  expect(respondData.currentAnswer).toBeDefined();
  await expect(focusSection.getByText('Kết quả chấm nhanh')).toBeVisible({ timeout: 10_000 });
  await expect(focusSection.getByText('Giải thích ngắn')).toBeVisible({ timeout: 10_000 });

  // Click "Câu tiếp theo" -> instant Q2 without provider call
  const nextPromise = page.waitForResponse((res) =>
    res.request().method() === 'POST'
    && res.url().includes(`/sessions/${autoSessionId}/next`),
  );
  await focusSection.getByRole('button', { name: 'Câu tiếp theo', exact: true }).click();
  const nextRes = await nextPromise;
  expect(nextRes.status()).toBe(202);
  const nextData = (await nextRes.json()).data;
  expect(nextData.currentQuestionIndex).toBe(2);
  expect(nextData.pendingTurnId).toBeUndefined();
  await expect(focusSection.getByText(new RegExp(`Câu 2/${preAnswerJson.questionTarget}`))).toBeVisible({ timeout: 10_000 });

  // Answer Q2 directly
  const q2Choices = focusSection.getByRole('group', { name: 'Các lựa chọn trắc nghiệm' }).getByRole('button');
  await q2Choices.nth(1).click();
  await expect(focusSection.getByText('Kết quả chấm nhanh')).toBeVisible({ timeout: 10_000 });

  const quizFlashStats = await page.evaluate(() => ({
    panelLoading: (window as any).__sawPanelLoading,
    aiSpinner: (window as any).__sawAiSpinner,
  }));
  expect(quizFlashStats.panelLoading).toBe(false);
  expect(quizFlashStats.aiSpinner).toBe(false);

  // Opt-in "Phân tích thêm bằng AI"
  await focusSection.getByRole('button', { name: 'Phân tích thêm bằng AI', exact: true }).click();
  await expect(focusSection.getByText('Phân tích chuyên sâu từ AI')).toBeVisible({ timeout: 90_000 });
  await expect(focusSection.getByText('Giải thích ngắn')).toBeVisible();

  // Finish deterministically -> Summary -> Reload persistence
  const finishPromise = page.waitForResponse((res) =>
    res.request().method() === 'POST'
    && res.url().includes(`/sessions/${autoSessionId}/finish`),
  );
  await focusSection.getByRole('button', { name: 'Kết thúc & Tổng kết', exact: true }).click();
  const finishRes = await finishPromise;
  expect(finishRes.status()).toBe(202);
  const finishData = (await finishRes.json()).data;
  expect(finishData.status).toBe('COMPLETED');
  expect(finishData.pendingTurnId).toBeUndefined();
  await expect(focusSection.getByText('Tổng kết phiên ôn tập')).toBeVisible({ timeout: 10_000 });
  await expect(focusSection.getByText('Hướng cải thiện tiếp theo:')).toBeVisible();

  await page.reload({ waitUntil: 'domcontentloaded' });
  await expect(page.locator('[aria-labelledby="unified-workspace-focus-title"]').getByText('Tổng kết phiên ôn tập')).toBeVisible({ timeout: 25_000 });
  console.log('BATCH_LIVE_STEP2_BINHDEV_AUTO_OK', { autoConvId, autoSessionId, target: preAnswerJson.questionTarget });

  // 3. Manual Study Coach shortcut on binhdev (SIMPLE = 5 questions)
  await page.getByRole('button', { name: 'Bắt đầu phiên ôn tập', exact: true }).click();
  const studyDialog = page.getByRole('dialog', { name: 'Bắt đầu phiên ôn tập' });
  await studyDialog.locator('#unified-study-goal').fill('HTTP status codes 200, 401, 403 và 404');
  await studyDialog.locator('#unified-study-depth').selectOption('SIMPLE');
  await studyDialog.getByRole('button', { name: 'Bắt đầu ôn tập', exact: true }).click();

  await expect(focusSection.getByRole('heading', { level: 3 })).toBeVisible({ timeout: 90_000 });
  await expect(focusSection.getByText('Câu 1/5')).toBeVisible({ timeout: 10_000 });
  const manualUrl = new URL(page.url());
  const manualSessionId = manualUrl.searchParams.get('session')!;
  await focusSection.getByRole('group', { name: 'Các lựa chọn trắc nghiệm' }).getByRole('button').first().click();
  await expect(focusSection.getByText('Kết quả chấm nhanh')).toBeVisible({ timeout: 10_000 });
  await focusSection.getByRole('button', { name: 'Kết thúc & Tổng kết', exact: true }).click();
  await expect(focusSection.getByText('Tổng kết phiên ôn tập')).toBeVisible({ timeout: 10_000 });
  console.log('BATCH_LIVE_STEP3_BINHDEV_MANUAL_OK', { manualSessionId });

  // 4. Learner context: First-message Roadmap stability + Analyst -> Coach Handoff Batch Quiz + Native Roadmap Save
  const learnerContext = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const learnerPage = await learnerContext.newPage();
  const learnerConsoleErrors: string[] = [];
  learnerPage.on('console', (msg) => {
    if (msg.type() === 'error') learnerConsoleErrors.push(msg.text());
  });
  await login(learnerPage, process.env.E2E_STUDENT_FREE_EMAIL!, '/ai');
  await expect(learnerPage.locator('#workspace-composer')).toBeEditable({ timeout: 25_000 });

  // Combined Analyst -> Study Coach handoff with Batch Quiz
  await learnerPage.locator('#workspace-composer').fill('Phân tích chuyên sâu về Redis cache và Database indexing rồi tạo một phiên ôn tập cho tôi.');
  await learnerPage.getByRole('button', { name: 'Gửi', exact: true }).click();
  const learnerConsent = learnerPage.getByRole('dialog', { name: /Đồng ý sử dụng NexEdu AI|Bắt đầu trò chuyện/ });
  if (await learnerConsent.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await learnerConsent.getByRole('button', { name: /Đồng ý và tiếp tục/ }).click();
  }
  const handoffCoachBtn = learnerPage.getByRole('button', { name: /Mở phiên ôn tập/ }).first();
  await expect(handoffCoachBtn).toBeVisible({ timeout: 150_000 });
  await expect(handoffCoachBtn).toBeEnabled({ timeout: 90_000 });
  await handoffCoachBtn.click();
  const learnerFocus = learnerPage.locator('[aria-labelledby="unified-workspace-focus-title"]');
  await expect(learnerFocus.getByRole('heading', { level: 3 })).toBeVisible({ timeout: 30_000 });
  await learnerFocus.getByRole('group', { name: 'Các lựa chọn trắc nghiệm' }).getByRole('button').first().click();
  await expect(learnerFocus.getByText('Kết quả chấm nhanh')).toBeVisible({ timeout: 10_000 });
  await learnerFocus.getByRole('button', { name: 'Kết thúc & Tổng kết', exact: true }).click();
  await expect(learnerFocus.getByText('Tổng kết phiên ôn tập')).toBeVisible({ timeout: 10_000 });
  const handoffUrl = new URL(learnerPage.url());
  const handoffSessionId = handoffUrl.searchParams.get('session')!;
  console.log('BATCH_LIVE_STEP4A_LEARNER_HANDOFF_OK', { handoffSessionId });

  // First-message Roadmap UI stability + Native Roadmap Create/Save regression check
  await learnerPage.goto(`${origin}/ai`, { waitUntil: 'domcontentloaded' });
  await expect(learnerPage.locator('#workspace-composer')).toBeEditable({ timeout: 25_000 });
  await learnerPage.getByRole('button', { name: 'Tạo & Sửa lộ trình', exact: true }).click();
  await expect(learnerPage.getByTestId('roadmap-workflow-strip')).toBeVisible({ timeout: 10_000 });

  await learnerPage.evaluate(() => {
    (window as any).__sawRmMsg = false;
    (window as any).__rmWelcomeFlash = 0;
    (window as any).__rmStripMissing = 0;
    (window as any).__rmStripMissingLog = [];
    (window as any).__observeRm = false;
    const obs = new MutationObserver(() => {
      if (!(window as any).__observeRm) return;
      const mainClone = document.querySelector('main')?.cloneNode(true) as HTMLElement | undefined;
      mainClone?.querySelector('aside')?.remove();
      const chatPaneText = mainClone?.textContent || '';
      if (document.querySelectorAll('main article').length > 0 && chatPaneText.includes('Tạo lộ trình học SQL cơ bản')) {
        (window as any).__sawRmMsg = true;
      }
      if ((window as any).__sawRmMsg && chatPaneText.includes('Hôm nay bạn muốn học hay lập lộ trình nào?')) {
        (window as any).__rmWelcomeFlash += 1;
      }
      const inInteractivePhase = chatPaneText.includes('Xác nhận và lưu lộ trình')
        || Boolean(document.querySelector('[aria-label="Cần làm rõ thông tin lộ trình"]'));
      if (!inInteractivePhase && !document.querySelector('[data-testid="roadmap-workflow-strip"]')) {
        (window as any).__rmStripMissing += 1;
        (window as any).__rmStripMissingLog.push({ url: location.search, head: chatPaneText.slice(0, 160) });
      }
    });
    obs.observe(document.body, { childList: true, subtree: true, characterData: true });
  });

  await learnerPage.locator('#workspace-composer').fill('Tạo lộ trình học SQL cơ bản trong 4 tuần, bạn tự chọn các mục phù hợp nhất trong catalog.');
  await learnerPage.evaluate(() => { (window as any).__observeRm = true; });
  await learnerPage.getByRole('button', { name: /^(?:Gửi|Tạo bản xem trước)$/u }).click();
  const rmConsent = learnerPage.getByRole('dialog', { name: /Đồng ý sử dụng NexEdu AI|Bắt đầu trò chuyện/ });
  if (await rmConsent.isVisible({ timeout: 3_000 }).catch(() => false)) {
    await rmConsent.getByRole('button', { name: /Đồng ý và tiếp tục/ }).click();
  }

  const confirmRoadmapBtn = learnerPage.getByRole('button', { name: 'Xác nhận và lưu lộ trình', exact: true });
  await expect.poll(async () => {
    if (await confirmRoadmapBtn.isVisible().catch(() => false)) return 'PREVIEW';
    const clarifyCard = learnerPage.getByRole('region', { name: 'Cần làm rõ thông tin lộ trình' });
    if (await clarifyCard.isVisible().catch(() => false)) {
      const autoBtn = clarifyCard.getByRole('button', { name: 'Tự đề xuất hợp lý' });
      if (await autoBtn.isEnabled().catch(() => false)) await autoBtn.click();
      return 'CLARIFIED';
    }
    return 'WAITING';
  }, { timeout: 150_000, intervals: [2_000, 3_000] }).toBe('PREVIEW');

  const rmStability = await learnerPage.evaluate(() => {
    (window as any).__observeRm = false;
    return {
      welcomeFlash: (window as any).__rmWelcomeFlash,
      stripMissing: (window as any).__rmStripMissing,
      stripMissingLog: (window as any).__rmStripMissingLog,
    };
  });
  console.log('BATCH_LIVE_STEP4B_RM_STABILITY', JSON.stringify(rmStability));
  expect(rmStability.welcomeFlash).toBe(0);
  expect(rmStability.stripMissing).toBe(0);

  await confirmRoadmapBtn.click();
  await learnerPage.getByRole('dialog').getByRole('button', { name: 'Xác nhận và lưu lộ trình' }).click();
  await learnerPage.waitForURL((u) => /^\/my-roadmaps\/[^/]+$/u.test(new URL(u).pathname), { timeout: 90_000 });
  const savedPlanUrl = learnerPage.url();
  expect(learnerConsoleErrors).toEqual([]);
  await learnerContext.close();

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
  console.log(JSON.stringify({
    evidence: 'FINAL_PHASE_BATCH_QUIZ_LIVE_PASS',
    autoConvId,
    autoSessionId,
    manualSessionId,
    handoffSessionId,
    savedPlanUrl,
    rmStability,
  }));
});
