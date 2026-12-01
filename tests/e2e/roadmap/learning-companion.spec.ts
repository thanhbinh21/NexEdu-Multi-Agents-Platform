import { test, expect, type APIResponse, type Locator, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { COMPANION_BOUNDS, companionCapabilitiesSchema, companionTurnViewSchema, selectComposedActionResultV1Schema,
  selectComposedActionV1Schema } from '../../../packages/types/src/learning-companion';

const scripted = process.env.E2E_COMPANION_SCRIPTED === 'true';
const live = process.env.E2E_COMPANION_LIVE === 'true';
const origin = process.env.E2E_BASE_URL || 'http://localhost:3000';
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

test('Phase 2 functional grant verifies Companion continuity, Catalog comparison and Operator preview', async ({ page }) => {
  const mode = process.env.E2E_PHASE2_FUNCTIONAL_MODE;
  test.skip(!['RIGHTS', 'READBACK', 'UNKNOWN_READBACK', 'LIVE_COMPANION', 'LIVE_OPERATOR', 'OPERATOR_DRAFT', 'OPERATIONAL_COMPANION', 'OPERATIONAL_OPERATOR'].includes(mode ?? ''), 'Requires the guarded Development stack and approved authority for LIVE.');
  test.setTimeout(720_000);
  const actorId = 'nexedu-canonical-student-free';
  const roadmapIds = ['roadmap.sql', 'roadmap.postgresql'];
  const headers = { Origin: origin, 'x-expected-user-id': actorId };
  await login(page);
  await page.goto('about:blank');
  const api = async (path: string, status: number, data?: unknown) => {
    const response = data === undefined ? await page.request.get(`/api/${path}`, { headers })
      : await page.request.post(`/api/${path}`, { headers, data });
    if (response.status() !== status) throw new Error(`${path} returned HTTP ${response.status()}`);
    return (await response.json()).data;
  };
  const context = await api('learning-companion/contexts/resolve', 200, {
    refs: roadmapIds.map(id => ({ kind: 'SKILL_ROADMAP', id })),
  });
  expect(context.rejected).toEqual([]);
  expect(context.contexts).toHaveLength(2);
  for (const id of roadmapIds) expect(context.contexts).toContainEqual(expect.objectContaining({
    ref: { kind: 'SKILL_ROADMAP', id }, readable: true, providerDisposition: 'ELIGIBLE',
  }));
  if (mode === 'RIGHTS') return;

  const verifyRenderedTurn = async (conversationId: string, text: string, responseText: string) => {
    const prefix = responseText.split(/\\n|\n/u)[0].replace(/[#*`]/gu, '').trim().slice(0, 24);
    expect(prefix.length).toBeGreaterThan(0);
    await page.goto(`/my-roadmaps/operator?conversation=${conversationId}`);
    const prompt = page.getByText(text, { exact: true });
    const answer = page.locator('article').filter({ has: prompt });
    await expect(answer).toContainText(prefix);
    await page.reload();
    await expect(answer).toContainText(prefix);
  };
  const sqlQuestion = 'Dựa vào lộ trình SQL đã đính kèm, giải thích sự khác nhau giữa SELECT và JOIN. Nêu ví dụ ngắn.';
  const compareQuestion = 'So sánh chính xác hai Skill SQL và PostgreSQL trong Catalog NexEdu. Nêu phần chung, phần riêng và tôi nên học lộ trình nào trước. Dẫn nguồn cho cả hai.';
  if (mode === 'READBACK' || mode === 'UNKNOWN_READBACK') {
    const { conversationId, turnId } = JSON.parse(process.env.E2E_PHASE2_READBACK_IDS ?? 'null');
    const turnPath = `learning-companion/conversations/${conversationId}/turns/${turnId}`;
    const turn = companionTurnViewSchema.parse(await api(turnPath, 200));
    if (mode === 'UNKNOWN_READBACK') {
      expect(turn).toMatchObject({ status: 'UNKNOWN', reason: 'UNKNOWN_OUTCOME' });
      expect(turn.result).toBeUndefined();
      const conversationPath = `learning-companion/conversations/${conversationId}`;
      expect((await api(conversationPath, 200)).turns).toContainEqual(expect.objectContaining({ turnId, status: 'UNKNOWN' }));
      await page.goto(`/my-roadmaps/operator?conversation=${conversationId}`);
      const notice = page.getByRole('status').filter({ hasText: /Hệ thống không tự gửi lại lượt này/iu });
      await expect(notice).toBeVisible();
      await page.reload();
      await expect(notice).toBeVisible();
      expect((await api(turnPath, 200)).status).toBe('UNKNOWN');
      return;
    }
    expect(turn).toMatchObject({ status: 'COMPLETED', answerOrigin: 'GEMINI', result: { groundingStatus: 'GROUNDED' } });
    expect(turn.result?.supportingSources).toContainEqual(expect.objectContaining({ sourceId: roadmapIds[0] }));
    await verifyRenderedTurn(conversationId, sqlQuestion, turn.result!.blocks[0].text);
    expect((await api(turnPath, 200)).result).toEqual(turn.result);
    return;
  }

  const editOperatorDraft = async (taskId: string) => {
    expect(taskId).toMatch(/^[a-f0-9-]{36}$/u);
    const taskPath = `learning-operator/tasks/${taskId}`;
    const preview = await api(taskPath, 200);
    expect(preview.status).toBe('WAITING_CONFIRMATION');
    expect(preview.proposal?.skillRoadmapIds).toContain('roadmap.sql');
    expect(preview.outcome?.planId).toBeUndefined();
    await page.goto(`/my-roadmaps/operator?view=tasks&task=${taskId}`);
    const editor = page.locator('summary').filter({ hasText: 'Chỉnh sửa tên và danh sách Skill' });
    await editor.click({ timeout: 25_000 });
    const titleInput = page.getByRole('textbox', { name: 'Tên lộ trình', exact: true });
    await expect(titleInput).toHaveValue(preview.proposal.title);
    await expect(page.getByRole('button', { name: 'Xác nhận và lưu lộ trình', exact: true })).toBeDisabled();
    const title = `SQL cơ bản · kiểm tra ${taskId.slice(0, 8)}`;
    await titleInput.fill(title);
    const submitted = page.waitForResponse(r => r.url().endsWith(`/api/${taskPath}/proposal`) && r.request().method() === 'POST');
    await page.getByRole('button', { name: 'Cập nhật bản xem trước', exact: true }).click();
    expect((await submitted).status()).toBe(202);
    await expect.poll(async () => (await api(taskPath, 200)).proposal?.title, { timeout: 100_000 }).toBe(title);
    const edited = await api(taskPath, 200);
    expect(edited.status).toBe('WAITING_CONFIRMATION');
    expect(edited.proposal).toMatchObject({ title, skillRoadmapIds: preview.proposal.skillRoadmapIds });
    expect(edited.proposal.revision).toBeGreaterThan(preview.proposal.revision);
    await page.reload();
    await editor.click({ timeout: 25_000 });
    await expect(titleInput).toHaveValue(title);
    expect((await api(taskPath, 200)).proposal).toEqual(edited.proposal);
    const { operationId, revision: proposalRevision, recipeHash, effectiveHash } = edited.proposal;
    console.log(JSON.stringify({ event: 'PHASE2_OWNER_PROPOSAL', taskId, taskRevision: edited.revision,
      operationId, proposalRevision, recipeHash, effectiveHash }));
  };
  if (mode === 'OPERATOR_DRAFT') {
    await editOperatorDraft(process.env.E2E_EXACT_PHASE2_DRAFT_TASK ?? '');
    return;
  }

  const operational = mode === 'OPERATIONAL_COMPANION' || mode === 'OPERATIONAL_OPERATOR';
  const verifyBackupRoute = operational && process.env.E2E_PHASE2_OPERATIONAL_FAILOVER === 'true';
  const grant = JSON.parse((operational ? process.env.E2E_PHASE2_OPERATIONAL_PROFILE : process.env.NEXEDU_AGENT_BROWSER_LIVE_JSON) ?? 'null');
  if (operational) {
    expect(grant).toMatchObject({ mode: 'CREATE_AUTHORIZED', allowedActors: [actorId], expiresAt: null });
    expect(grant.caps).toBeUndefined();
    expect(await api('learning-operator/capabilities', 200)).toMatchObject({ allowApply: true, createAuthorized: true,
      profileVersion: grant.operational.operator.profileVersion, termsVersion: grant.operational.operator.termsVersion });
  } else {
    expect(grant).toMatchObject({ actorId, scope: mode === 'LIVE_COMPANION' ? 'COMPANION_ONLY' : 'OPERATOR_ONLY',
      publicRoadmapIds: roadmapIds, maxCount: 6, maxGenerate: 6, maxInputTokens: 72_000, maxOutputTokens: 18_000, maxUsdMicros: 100 });
  }
  const deadline = operational ? Infinity : Date.parse(grant.expiresAt);
  expect(Date.now()).toBeLessThan(deadline);
  const consent = (profile: { profileVersion: string; termsVersion: string }) => ({ accepted: true,
    profileVersion: profile.profileVersion, termsVersion: profile.termsVersion });
  if (mode === 'LIVE_COMPANION' || mode === 'OPERATIONAL_COMPANION') {
    const companion = await api('learning-companion/capabilities', 200);
    const companionRoute = operational ? grant.operational.companion : grant.companion;
    expect(companion).toMatchObject({ enabled: true, profileVersion: companionRoute.profileVersion, termsVersion: companionRoute.termsVersion });
    if (verifyBackupRoute) expect(companion.backupConsentProfile).toMatchObject({
      profileVersion: expect.stringMatching(/^agent-openrouter-public-dev-v1@[a-f0-9]{32}$/u),
      termsVersion: 'agent-openrouter-public-zdr-20261117-v1',
    });
    const resumedConversation = operational ? process.env.E2E_PHASE2_OPERATIONAL_CONTINUE_ID : undefined;
    const { conversationId } = resumedConversation ? { conversationId: resumedConversation }
      : await api('learning-companion/conversations', 201, { requestId: randomUUID(), consent: consent(companion) });
    const path = `learning-companion/conversations/${conversationId}`;
    console.log(JSON.stringify({ event: 'PHASE2_CONVERSATION', conversationId }));
    const followUp = { text: 'Dựa trên so sánh vừa rồi, giải thích vì sao nên học SQL trước PostgreSQL. Dẫn nguồn từ cả hai lộ trình.', sources: roadmapIds };
    const items = resumedConversation ? [{ text: 'Tiếp theo phần SQL vừa trao đổi, giải thích JOIN bằng một ví dụ ngắn và dẫn nguồn Catalog SQL.', sources: [roadmapIds[0]] }] : [
      { text: compareQuestion, sources: roadmapIds },
      followUp,
    ];
    if (resumedConversation) expect((await api(path, 200)).turns).toContainEqual(expect.objectContaining({ status: 'COMPLETED' }));
    for (const [index, item] of items.entries()) {
      expect(Date.now()).toBeLessThan(deadline);
      const current = await api(path, 200);
      const selected = context.contexts.filter((entry: { ref: { id: string } }) => item.sources.includes(entry.ref.id));
      const { turnId } = await api(`${path}/turns`, 202, { requestId: randomUUID(), expectedRevision: current.revision,
        text: item.text, contextRefs: selected.map((entry: { ref: unknown }) => entry.ref),
        ...(verifyBackupRoute ? { backupConsent: consent(companion.backupConsentProfile) } : {}),
        contextSnapshot: selected.map((entry: { ref: unknown; freshness: object }) => ({ ref: entry.ref, ...entry.freshness })) });
      console.log(JSON.stringify({ event: 'PHASE2_TURN_ACCEPTED', index, turnId }));
      let turn: ReturnType<typeof companionTurnViewSchema.parse> | undefined;
      await expect.poll(async () => {
        turn = companionTurnViewSchema.parse(await api(`${path}/turns/${turnId}`, 200));
        return turn.status;
      }, { timeout: 130_000, intervals: [800, 1500, 2500] }).not.toMatch(/^(ACCEPTED|QUEUED|RUNNING)$/u);
      console.log(JSON.stringify({ event: 'PHASE2_TURN_RESULT', index, turnId, status: turn?.status, reason: turn?.reason,
        origin: turn?.answerOrigin, grounding: turn?.result?.groundingStatus }));
      expect(turn).toMatchObject({ status: 'COMPLETED', result: { groundingStatus: 'GROUNDED' },
        answerOrigin: verifyBackupRoute ? expect.stringMatching(/^(GEMINI|OPENROUTER)$/u) : 'GEMINI' });
      if (turn?.answerOrigin === 'OPENROUTER') expect(turn.harness?.inferenceRecovery).toEqual({ mode: 'BACKUP', state: 'COMPLETED' });
      for (const id of item.sources) expect(turn?.result?.supportingSources).toContainEqual(expect.objectContaining({ sourceId: id }));
      await verifyRenderedTurn(conversationId, item.text, turn!.result!.blocks[0].text);
      expect((await api(`${path}/turns/${turnId}`, 200)).result).toEqual(turn!.result);
    }
    return;
  }

  const operator = await api('learning-operator/capabilities', 200);
  const operatorRoute = operational ? grant.operational.operator : grant.operator;
  expect(operator).toMatchObject({ providerEnabled: true, allowApply: operational, profileVersion: operatorRoute.profileVersion, termsVersion: operatorRoute.termsVersion });
  if (verifyBackupRoute) expect(operator.backupConsentProfile).toMatchObject({
    profileVersion: expect.stringMatching(/^agent-openrouter-public-dev-v1@[a-f0-9]{32}$/u),
    termsVersion: 'agent-openrouter-public-zdr-20261117-v1',
  });
  const operationalPreview = operational ? process.env.E2E_EXACT_PHASE2_OPERATIONAL_PREVIEW : undefined;
  if (operationalPreview) {
    const preview = await api(`learning-operator/tasks/${operationalPreview}`, 200);
    expect(preview.status).toBe('CANCELLED');
    expect(preview.outcome?.planId).toBeUndefined();
    return;
  }
  expect(Date.now()).toBeLessThan(deadline);
  const { taskId } = await api('learning-operator/tasks', 202, { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS',
    goal: 'Tôi chưa biết nên học SQL cơ bản hay phần quản trị PostgreSQL trước. Hãy hỏi tôi để làm rõ rồi mới chuẩn bị bản xem trước.', consent: consent(operator),
    ...(verifyBackupRoute ? { backupConsent: consent(operator.backupConsentProfile) } : {}) });
  console.log(JSON.stringify({ event: 'PHASE2_OPERATOR_ACCEPTED', taskId }));
  const taskPath = `learning-operator/tasks/${taskId}`;
  let task: { status: string; revision: number; proposal?: { skillRoadmapIds: string[] }; outcome?: { planId?: string } };
  const waitForTask = async () => {
    await expect.poll(async () => {
      task = await api(taskPath, 200);
      return task.status;
    }, { timeout: 130_000, intervals: [800, 1500, 2500] }).not.toMatch(/^(ACCEPTED|QUEUED|RUNNING)$/u);
    console.log(JSON.stringify({ event: 'PHASE2_OPERATOR_STATE', taskId, status: task!.status, revision: task!.revision }));
    return task!;
  };
  const clarification = await waitForTask();
  expect(clarification.status).toBe('WAITING_INPUT');
  await api(`${taskPath}/input`, 202, { requestId: randomUUID(), expectedTaskRevision: clarification.revision,
    answer: 'Tôi mới bắt đầu và muốn học truy vấn SQL trước khi học quản trị. Hãy chuẩn bị bản xem trước dựa trên Skill SQL.' });
  const preview = await waitForTask();
  expect(preview.status).toBe('WAITING_CONFIRMATION');
  if (operational) {
    expect(preview.proposal?.skillRoadmapIds).toContain('roadmap.sql');
    expect(preview.outcome?.planId).toBeUndefined();
    await page.goto(`/my-roadmaps/operator?view=tasks&task=${taskId}`);
    await expect(page.getByRole('button', { name: 'Xác nhận và lưu lộ trình', exact: true })).toBeEnabled({ timeout: 25_000 });
    await page.getByRole('button', { name: 'Hủy đề xuất', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Dừng tác vụ' }).click();
    await expect.poll(async () => (await api(taskPath, 200)).status, { timeout: 25_000 }).toBe('CANCELLED');
    return;
  }
  await editOperatorDraft(taskId);
});

test('D1 finite final LIVE verifies ordinal grounding and context removal', async ({ page }) => {
  test.skip(process.env.E2E_AGENT1_D1 !== 'true', 'Requires the separately approved D1 envelope.');
  test.setTimeout(480_000);
  const manifest = JSON.parse(process.env.NEXEDU_AGENT_BROWSER_LIVE_JSON ?? 'null');
  expect(manifest).toMatchObject({ scope: 'COMPANION_ONLY', maxCount: 4, maxGenerate: 4,
    maxInputTokens: 48_000, maxOutputTokens: 12_000, maxUsdMicros: 100 });
  expect(manifest.operator).toBeUndefined();
  expect(Date.now()).toBeLessThan(Date.parse(manifest.expiresAt));
  const directory = process.env.E2E_AGENT1_EVIDENCE_DIR!;
  expect(directory).toBeTruthy();
  const save = (name: string, value: unknown) => writeFileSync(join(directory, name + '.json'), JSON.stringify(value, null, 2), { flag: 'wx' });
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await login(page);
  const headers = { Origin: origin, 'x-expected-user-id': manifest.actorId };
  const get = async (endpoint: string) => {
    const response = await page.request.get('/api/learning-companion/' + endpoint, { headers });
    expect(response.status()).toBe(200);
    return (await response.json()).data;
  };
  const post = async (endpoint: string, data: unknown, status: number) => {
    const response = await page.request.post('/api/learning-companion/' + endpoint, { headers, data });
    expect(response.status()).toBe(status);
    return (await response.json()).data;
  };
  const capabilities = await get('capabilities');
  expect(capabilities).toMatchObject({ enabled: true, profileVersion: manifest.companion.profileVersion,
    termsVersion: manifest.companion.termsVersion, features: { actions: false } });
  const contexts: Record<string, any> = {};
  for (const id of manifest.publicRoadmapIds) {
    const resolved = await post('contexts/resolve', { refs: [{ kind: 'SKILL_ROADMAP', id }] }, 200);
    expect(resolved.rejected).toEqual([]);
    expect(resolved.contexts).toHaveLength(1);
    const context = resolved.contexts[0];
    expect(context).toMatchObject({ readable: true, providerDisposition: 'ELIGIBLE' });
    contexts[id] = { contextRefs: [context.ref], contextSnapshot: [{ ref: context.ref, ...context.freshness }] };
    save('rights-' + id, resolved);
  }
  const created = await post('conversations', { requestId: randomUUID(), consent: {
    accepted: true, profileVersion: capabilities.profileVersion, termsVersion: capabilities.termsVersion } }, 201);
  save('conversation-created', created);
  const conversationId = created.conversationId;
  const cases = [
    { text: 'Dựa trên lộ trình SQL đã đính kèm, trả lời đúng hai phần rõ ràng: Phần 1 — SELECT và lọc dữ liệu; Phần 2 — JOIN và ghép bảng. Nêu vị trí học và một ví dụ ngắn cho mỗi phần, chỉ gắn trích dẫn khi nguồn hỗ trợ.', source: 'roadmap.sql' },
    { text: 'Giải thích phần thứ hai.', source: 'roadmap.sql' },
    { text: 'Theo lộ trình Python đã đính kèm, nên học List và Dictionary ở đâu? Giải thích ngắn gọn.', source: 'roadmap.python' },
    { text: 'HTTP là gì? Giải thích ngắn gọn bằng kiến thức chung.', source: undefined },
  ];
  const results: any[] = [];
  for (const [index, item] of cases.entries()) {
    expect(Date.now()).toBeLessThan(Date.parse(manifest.expiresAt));
    const before = await get('conversations/' + conversationId);
    const submittedAt = Date.now();
    const admission = { requestId: randomUUID(), expectedRevision: before.revision, text: item.text,
      ...(item.source ? contexts[item.source] : {}) };
    save('admission-' + index, admission);
    const ack = await post(`conversations/${conversationId}/turns`, admission, 202);
    save('ack-' + index, { ...ack, submittedAt, ackMs: Date.now() - submittedAt });
    let turn: any;
    const deadline = Math.min(Date.now() + 110_000, Date.parse(manifest.expiresAt));
    do {
      turn = await get(`conversations/${conversationId}/turns/${ack.turnId}`);
      if (!['ACCEPTED', 'QUEUED', 'RUNNING'].includes(turn.status)) break;
      await page.waitForTimeout(750);
    } while (Date.now() < deadline);
    save('turn-' + index, { ...turn, observedElapsedMs: Date.now() - submittedAt });
    expect(turn.status).toBe('COMPLETED');
    expect(turn.answerOrigin).toBe('GEMINI');
    const result = turn.result;
    const answer = result.blocks.map((block: any) => block.text).join('\n');
    expect(answer.trim().length).toBeGreaterThan(20);
    if (item.source) {
      expect(result.groundingStatus).toBe('GROUNDED');
      expect(result.supportingSources.length).toBeGreaterThan(0);
      expect(result.supportingSources.every((source: any) => source.sourceId === item.source)).toBe(true);
      const refs = result.supportingSources.flatMap((source: any) => source.citationRefs);
      expect(result.blocks.flatMap((block: any) => block.citationRefs).every((ref: string) => refs.includes(ref))).toBe(true);
      if (index === 0) { expect(answer).toMatch(/phần\s*1/iu); expect(answer).toMatch(/phần\s*2/iu); }
      if (index === 1) expect(answer).toMatch(/JOIN|ghép bảng|kết hợp.*bảng|kết nối.*bảng/iu);
    } else {
      expect(result.groundingStatus).toBe('GENERAL');
      expect(result.supportingSources).toEqual([]);
      expect(result.blocks.flatMap((block: any) => block.citationRefs)).toEqual([]);
      expect(answer).not.toMatch(/Python|\bSQL\b|\bJOIN\b|Dictionary/iu);
    }
    results.push(turn);
    await page.goto(`${origin}/my-roadmaps/operator?conversation=${conversationId}`);
    await expect(page.getByText(item.text, { exact: true })).toBeVisible();
    save('ui-' + index, { text: await page.locator('article').last().innerText(), pageErrors: [...pageErrors] });
    await expect(page.locator('article').last()).toContainText(answer.split(/\\n|\n/u)[0].replace(/[#*`]/gu, '').trim().slice(0, 35));
    console.log(JSON.stringify({ event: 'D1_TURN', index, conversationId, turnId: turn.turnId,
      status: turn.status, grounding: result.groundingStatus, elapsedMs: Date.now() - submittedAt }));
  }
  await page.reload();
  const readback = await get('conversations/' + conversationId);
  save('history-readback', readback);
  for (const turn of results) expect(readback.turns.find((row: any) => row.turnId === turn.turnId)?.result).toEqual(turn.result);
  expect(pageErrors).toEqual([]);
  save('completed', { conversationId, turns: results.map(row => row.turnId), pageErrors });
});

test('final stopped-envelope readback preserves actual answers and UNKNOWN without inference', async ({ page }) => {
  test.skip(process.env.E2E_AGENT1_FINAL_READBACK !== 'true', 'Read-only verification after D1/D2 stop.');
  test.setTimeout(120_000);
  const directory = process.env.E2E_AGENT1_EVIDENCE_DIR!;
  const fixtures = JSON.parse(process.env.E2E_AGENT1_READBACK_FIXTURES!);
  const submissions: string[] = [];
  page.on('request', request => {
    if (request.method() === 'POST' && /\/learning-companion\/conversations(?:\/[^/]+\/turns)?$/u.test(new URL(request.url()).pathname)) submissions.push(request.url());
  });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  for (const fixture of fixtures) {
    await page.context().clearCookies();
    process.env.E2E_STUDENT_FREE_EMAIL = fixture.email;
    await login(page);
    const response = await page.request.get('/api/learning-companion/conversations/' + fixture.conversationId,
      { headers: { Origin: origin, 'x-expected-user-id': fixture.actorId } });
    expect(response.status()).toBe(200);
    const history = (await response.json()).data;
    expect(history.turns).toHaveLength(1);
    expect(history.turns[0]).toMatchObject({ turnId: fixture.turnId, status: fixture.status });
    writeFileSync(join(directory, fixture.lane + '-authenticated-history.json'), JSON.stringify(history, null, 2), { flag: 'wx' });
    await page.goto(`${origin}/my-roadmaps/operator?conversation=${fixture.conversationId}`);
    const article = page.locator('article').last();
    await expect(article).toBeVisible();
    if (fixture.lane === 'd1') {
      const answer = history.turns[0].result.blocks[0].text;
      await expect(article).toContainText(answer.split(/\\n|\n/u)[0].replace(/[#*`]/gu, '').trim().slice(0, 35));
      await expect(article).toContainText('Phần 2 — JOIN và ghép bảng');
      await expect(article.getByRole('link', { name: /SQL/u })).toHaveAttribute('href', '/roadmaps/sql');
      expect(await article.innerText()).not.toMatch(/\[[a-f0-9]{8}-[a-f0-9-]{27}\]/iu);
    } else {
      expect(history.turns[0].result).toBeUndefined();
      await expect(article).toContainText(/Chưa xác định|chưa xác định|chưa xác nhận/iu);
    }
    await page.reload();
    await expect(page.locator('article').last()).toBeVisible();
    writeFileSync(join(directory, fixture.lane + '-ui-readback.json'), JSON.stringify({ text: await page.locator('article').last().innerText(), errors }, null, 2), { flag: 'wx' });
  }
  expect(submissions).toEqual([]);
  expect(errors).toEqual([]);
});

test('opens the authorized browser LIVE composers without spending inference allowance', async ({ page }) => {
  test.skip(process.env.E2E_AGENT_BROWSER_LIVE_PREFLIGHT !== 'true', 'Requires an active browser LIVE session.');
  await login(page);
  const existing = process.env.E2E_AGENT_BROWSER_LIVE_READBACK_CONVERSATION;
  let mutations = 0;
  page.on('request', request => {
    if (request.method() === 'POST' && /\/api\/(?:learning-companion\/conversations(?:\/[^/]+\/turns)?|learning-operator\/tasks)$/u
      .test(new URL(request.url()).pathname)) mutations++;
  });
  if (existing) {
    await page.goto(`${origin}/my-roadmaps/operator?conversation=${encodeURIComponent(existing)}`);
    await expect(page.getByText('Dựa trên lộ trình đó, nên học JOIN ở phần nào và vì sao?', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText('Dựa trên lộ trình đó, nên học JOIN ở phần nào và vì sao?', { exact: true })).toBeVisible();
  }
  await page.goto(`${origin}/my-roadmaps/operator`);
  const capabilities = await page.request.get('/api/learning-companion/capabilities');
  expect(capabilities.status()).toBe(200);
  expect(companionCapabilitiesSchema.parse((await capabilities.json()).data)).toMatchObject({ enabled: true, features: { actions: false } });
  await page.getByRole('textbox', { name: 'Câu hỏi về công nghệ' }).fill('INNER JOIN khác LEFT JOIN thế nào?');
  await expect(page.getByRole('button', { name: 'Gửi', exact: true })).toBeEnabled();
  await page.goto(`${origin}/my-roadmaps/operator?view=tasks`);
  const operator = await page.request.get('/api/learning-operator/capabilities');
  expect(operator.status()).toBe(200);
  expect((await operator.json()).data).toMatchObject({ enabled: true, allowApply: false, supportedKinds: ['GOAL_TO_SKILLS'] });
  await page.locator('#operator-composer').fill('Tôi muốn học SQL để phân tích dữ liệu bán hàng.');
  await page.getByRole('checkbox').check();
  await expect(page.getByRole('button', { name: 'Gửi tin nhắn', exact: true })).toBeEnabled();
  expect(mutations).toBe(0);
});

test('qualification CHECK admits and reads back one exact Companion turn through the authenticated UI session', async ({ page }) => {
  test.skip(process.env.E2E_QUALIFICATION_CHECK !== 'true', 'Explicit bounded CHECK manifest; provider dispatch is disabled.');
  test.setTimeout(90_000);
  const manifest = JSON.parse(process.env.NEXEDU_AI_QUALIFICATION_MANIFEST_JSON ?? 'null');
  expect(manifest).toMatchObject({ version: 1, mode: 'CHECK' });
  expect(typeof manifest.actorId).toBe('string');
  expect(manifest.actorId.length).toBeGreaterThan(0);
  expect(manifest.requestIds.conversationCreate).toMatch(/^[0-9a-f-]{36}$/i);
  expect(manifest.requestIds.companion.length).toBeGreaterThanOrEqual(1);
  expect(manifest.requestIds.companion[0]).toMatch(/^[0-9a-f-]{36}$/i);

  await login(page);
  await page.context().setExtraHTTPHeaders({ origin });
  const apiHeaders = { Origin: origin, 'x-expected-user-id': manifest.actorId };
  const capabilitiesResponse = await page.request.get('/api/learning-companion/capabilities', { headers: apiHeaders });
  expect(capabilitiesResponse.ok()).toBe(true);
  const capabilities = companionCapabilitiesSchema.parse((await capabilitiesResponse.json()).data);
  expect(capabilities.enabled).toBe(true);

  const created = await page.request.post('/api/learning-companion/conversations', { headers: apiHeaders, data: {
    requestId: manifest.requestIds.conversationCreate,
    consent: { accepted: true, termsVersion: capabilities.termsVersion, profileVersion: capabilities.profileVersion },
  } });
  expect(created.status()).toBe(201);
  const conversationId = (await created.json()).data.conversationId as string;
  expect(conversationId).toMatch(/^[0-9a-f-]{36}$/i);
  if (manifest.resources?.conversationId) expect(conversationId).toBe(manifest.resources.conversationId);

  const beforeTurn = await page.request.get(`/api/learning-companion/conversations/${conversationId}`, { headers: apiHeaders });
  expect(beforeTurn.status()).toBe(200);
  const beforeData = (await beforeTurn.json()).data;
  const admitted = await page.request.post(`/api/learning-companion/conversations/${conversationId}/turns`, { headers: apiHeaders, data: {
    requestId: manifest.requestIds.companion[0], expectedRevision: beforeData.revision,
    text: 'Explain SQL INNER JOIN and LEFT JOIN with a small example.',
  } });
  expect(admitted.status()).toBe(202);
  const turnId = (await admitted.json()).data.turnId as string;
  expect(turnId).toMatch(/^[0-9a-f-]{36}$/i);
  if (manifest.resources?.turnIds?.[0]) expect(turnId).toBe(manifest.resources.turnIds[0]);

  const [conversationReadback, turnReadback] = await Promise.all([
    page.request.get(`/api/learning-companion/conversations/${conversationId}`, { headers: apiHeaders }),
    page.request.get(`/api/learning-companion/conversations/${conversationId}/turns/${turnId}`, { headers: apiHeaders }),
  ]);
  expect(conversationReadback.status()).toBe(200);
  expect((await conversationReadback.json()).data.conversationId).toBe(conversationId);
  expect(turnReadback.status()).toBe(200);
  const turn = (await turnReadback.json()).data;
  expect(turn.turnId).toBe(turnId);
  const [foreignConversation, history, actorMismatch] = await Promise.all([
    page.request.get(`/api/learning-companion/conversations/${randomUUID()}`, { headers: apiHeaders }),
    page.request.get('/api/learning-companion/conversations', { headers: apiHeaders }),
    page.request.get(`/api/learning-companion/conversations/${conversationId}`, { headers: { Origin: origin,
      'x-expected-user-id': 'other-qualification-actor' } }),
  ]);
  expect(foreignConversation.status()).toBe(403);
  expect(history.status()).toBe(403);
  expect(actorMismatch.status()).toBe(409);
  console.log(JSON.stringify({ gate: 'companion-qualification-check', conversationId, turnId, turnStatus: turn.status,
    providerDispatchAuthorized: false }));
});

test('fresh Copilot entry waits for an explicit held-draft selection', async ({ page }) => {
  await login(page);
  const conversationId = randomUUID();
  const text = 'Bản nháp SQL chưa gửi';
  await page.route('**/api/agent-workspace/drafts/**', route => {
    const mode = new URL(route.request().url()).pathname.endsWith('/companion') ? 'COMPANION' : 'OPERATOR';
    if (route.request().method() !== 'GET') return route.abort();
    const data = mode === 'COMPANION' ? { id: randomUUID(), mode, revision: 1,
      content: { mode, text, conversationId }, expiresAt: new Date(Date.now() + 60_000).toISOString() } : null;
    return route.fulfill({ json: { success: true, code: 200, message: 'Synthetic draft', data, trace_id: 'fresh-entry' } });
  });
  await page.route('**/api/learning-companion/**', route => {
    if (route.request().method() !== 'GET') return route.abort();
    if (!new URL(route.request().url()).pathname.endsWith(conversationId)) return route.continue();
    return route.fulfill({ json: { success: true, code: 200, message: 'Synthetic conversation', trace_id: 'fresh-entry',
      data: { conversationId, revision: 1, status: 'ACTIVE', turns: [], nextCursor: null } } });
  });
  await page.goto('/my-roadmaps/operator');
  const openDraft = page.getByRole('button', { name: 'Mở bản nháp hỏi đáp' });
  await expect(openDraft).toBeVisible();
  const composer = page.getByRole('textbox', { name: 'Câu hỏi hoặc lệnh cho trợ lý AI' });
  await expect(composer).toHaveValue('');
  expect(new URL(page.url()).searchParams.has('conversation')).toBe(false);
  await openDraft.click();
  await expect(composer).toHaveValue(text);
  await expect(page).toHaveURL(new RegExp(`conversation=${conversationId}`));
});

test('restored Companion consent still requires a separate Operator decision and backup opt-in', async ({ page }) => {
  await login(page);
  const id = randomUUID();
  const termsVersion = 'synthetic-chat-terms';
  const profileVersion = 'synthetic-chat-profile';
  const writes: { path: string; body: Record<string, unknown> }[] = [];
  const draftId = randomUUID();
  let draftRevision = 0;
  await page.route('**/api/agent-workspace/drafts/**', route => {
    const content = route.request().method() === 'POST' ? route.request().postDataJSON().content : undefined;
    const data = content ? { id: draftId, mode: content.mode, revision: ++draftRevision, content,
      expiresAt: new Date(Date.now() + 60_000).toISOString() } : null;
    return route.fulfill({ json: { success: true, code: 200, message: 'Synthetic draft', data, trace_id: 'consent-test' } });
  });
  await page.route('**/api/learning-companion/**', async route => {
    const path = new URL(route.request().url()).pathname;
    if (route.request().method() !== 'GET') {
      writes.push({ path, body: route.request().postDataJSON() });
      return route.abort();
    }
    const data = path.endsWith('/capabilities') ? {
      enabled: true, mode: 'READ_ONLY', reason: 'READY', developmentPreview: false, termsVersion, profileVersion,
      features: { history: true, actions: true, context: false, practice: false, images: false, memory: false }, bounds: COMPANION_BOUNDS,
    } : path.endsWith('/conversations') ? { items: [], nextCursor: null } : {
      conversationId: id, revision: 1, status: 'ACTIVE', turns: [], nextCursor: null,
      consent: { termsVersion, profileVersion, expiresAt: new Date(Date.now() + 60_000).toISOString() },
    };
    return route.fulfill({ json: { success: true, code: 200, message: 'Synthetic consent', data, trace_id: 'consent-test' } });
  });
  await page.route('**/api/learning-operator/capabilities', route => route.fulfill({
    json: { success: true, code: 200, message: 'Synthetic consent', trace_id: 'consent-test', data: {
      enabled: true, allowApply: false, providerEnabled: true, provider: 'groq', model: 'openai/gpt-oss-120b',
      profileVersion: 'operator-profile', policyVersion: 'operator-policy', manifestVersion: 'operator-manifest',
      termsVersion: 'operator-terms', disclosure: 'Điều khoản Operator của fixture.', executionMode: 'OPERATOR',
      bounds: { skills: 3, calls: 4, tools: 8, activeMs: 60_000 },
      backupConsentProfile: { provider: 'deepseek', profileVersion: `backup-profile@${'a'.repeat(32)}`, termsVersion: 'backup-terms',
        disclosure: 'Điều khoản dự phòng của fixture.' },
    } },
  }));
  await page.goto(`/my-roadmaps/operator?conversation=${id}`);
  await page.getByRole('button', { name: 'Tạo & Sửa lộ trình', exact: true }).click();
  await page.getByRole('textbox', { name: 'Mục tiêu lập lộ trình học' }).fill('Tạo lộ trình SQL cho người mới');
  await page.getByRole('button', { name: 'Tạo bản xem trước', exact: true }).click();
  const consent = page.getByRole('dialog');
  await expect(consent.getByRole('heading', { name: 'Dùng AI để đề xuất lộ trình?' })).toBeVisible();
  await expect(consent.getByText('Điều khoản Operator của fixture.')).toBeVisible();
  await expect(consent.getByRole('checkbox', { name: /Dùng dịch vụ dự phòng/ })).not.toBeChecked();
  expect(writes).toEqual([]);
  await consent.getByRole('button', { name: 'Đồng ý và tiếp tục' }).click();
  await expect.poll(() => writes.length).toBe(1);
  expect(writes[0]?.path).toBe(`/api/learning-companion/conversations/${id}/actions/roadmap`);
  expect(writes[0]?.body).toMatchObject({ operatorConsent: { profileVersion: 'operator-profile', termsVersion: 'operator-terms', accepted: true } });
  expect(writes[0]?.body).not.toHaveProperty('backupConsent');
});

test('mixed context history distinguishes export eligibility from actual AI dispatch', async ({ page }) => {
  await login(page);
  const conversationId = randomUUID();
  const unexpectedWrites: string[] = [];
  let contextRestoreReads = 0;
  const capabilities = { enabled: true, mode: 'READ_ONLY', reason: 'READY', developmentPreview: false,
    termsVersion: 'synthetic', profileVersion: 'synthetic',
    features: { history: true, actions: false, context: true, practice: false, images: false, memory: false }, bounds: COMPANION_BOUNDS };
  const turn = { turnId: randomUUID(), sequence: 1, revision: 1, status: 'COMPLETED', createdAt: new Date().toISOString(),
    result: { groundingStatus: 'GENERAL', blocks: [{ text: 'Ngữ cảnh được kiểm tra trong NexEdu.', evidence: 'GENERAL', citationRefs: [] }], supportingSources: [], relatedResources: [] },
    contextSummary: [
      { ref: { kind: 'MY_ROADMAP', id: randomUUID() }, title: 'Private fixture', providerDisposition: 'LOCAL_ONLY' },
      { ref: { kind: 'SKILL_ROADMAP', id: 'skill.sql' }, title: 'SQL fixture', providerDisposition: 'ELIGIBLE' },
    ] };
  const backupTurn = { ...turn, turnId: randomUUID(), sequence: 2, answerOrigin: 'OPENROUTER',
    contextSummary: [turn.contextSummary[1]],
    harness: { version: 1, runId: randomUUID(), phase: 'CHAT', state: 'COMPLETED', availability: 'AVAILABLE',
      dispatchCertainty: 'UNKNOWN', resultStatus: 'ANSWER', inferenceRecovery: { mode: 'BACKUP', state: 'COMPLETED' } } };
  await page.route('**/api/learning-companion/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    // Context restoration is an authorized read over POST, not an inference or Owner mutation.
    if (request.method() === 'POST' && path.endsWith('/contexts/resolve')) {
      contextRestoreReads++;
      const refs = request.postDataJSON().refs;
      expect(refs).toEqual([{ kind: 'SKILL_ROADMAP', id: 'skill.sql' }]);
      return route.fulfill({ json: { success: true, code: 200, message: 'Synthetic context read',
        data: { contexts: [{ ref: refs[0], title: 'SQL fixture', scope: 'Published SQL metadata',
          freshness: { contentHash: 'a'.repeat(64) }, readable: true, providerDisposition: 'ELIGIBLE',
          omittedFields: [], sourceSummary: [] }], rejected: [] }, trace_id: 'mixed-context' } });
    }
    if (request.method() !== 'GET') { unexpectedWrites.push(`${request.method()} ${path}`); return route.abort(); }
    const data = path.endsWith('/capabilities') ? capabilities : path.endsWith('/conversations')
      ? { items: [], nextCursor: null } : { conversationId, revision: 1, status: 'ACTIVE', turns: [turn, backupTurn], nextCursor: null };
    return route.fulfill({ json: { success: true, code: 200, message: 'Synthetic UI projection', data, trace_id: 'mixed-context' } });
  });
  await page.goto(`/my-roadmaps/operator?conversation=${conversationId}`);
  await expect(page.getByText('Private fixture (Chỉ dùng trong NexEdu) · SQL fixture (Có thể dùng với AI)', { exact: true })).toBeVisible();
  await expect(page.getByText('Đã kết nối AI', { exact: false })).toHaveCount(0);
  await expect(page.locator('article').nth(0).getByText('NexEdu · Ngữ cảnh cục bộ', { exact: true })).toBeVisible();
  await expect(page.locator('article').nth(1).getByRole('heading', { name: 'Trợ lý học tập NexEdu' })).toBeVisible();
  await expect(page.getByText('Nội dung AI được tạo bằng dịch vụ dự phòng.', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator('article').nth(1).getByText('SQL fixture (Có thể dùng với AI)', { exact: true })).toBeVisible();
  await expect(page.getByText('Nội dung AI được tạo bằng dịch vụ dự phòng.', { exact: true })).toBeVisible();
  await expect.poll(() => contextRestoreReads).toBeGreaterThanOrEqual(2);
  expect(unexpectedWrites).toEqual([]);
});

test('Companion citation formatting hides raw UUIDs while keeping citation links and UNKNOWN status label across desktop and mobile', async ({ page }) => {
  const pageErrors: string[] = [];
  page.on('pageerror', err => pageErrors.push(err.message));
  await page.setViewportSize({ width: 1280, height: 800 });
  await login(page);
  const conversationId = randomUUID();
  const citationUuid = 'd993a3a7-8a04-4ccd-8ccb-bd13e5b78c84';
  const capabilities = { enabled: true, mode: 'READ_ONLY', reason: 'READY', developmentPreview: false,
    termsVersion: 'synthetic', profileVersion: 'synthetic',
    features: { history: true, actions: false, context: true, practice: false, images: false, memory: false }, bounds: COMPANION_BOUNDS };
  const turn = {
    turnId: randomUUID(), sequence: 1, revision: 1, status: 'COMPLETED', createdAt: new Date().toISOString(),
    answerOrigin: 'OPENROUTER',
    result: {
      groundingStatus: 'GROUNDED',
      blocks: [{
        text: `Bạn nên bắt đầu với mệnh đề SELECT [${citationUuid}] trước khi học JOIN.`,
        evidence: 'GROUNDED',
        citationRefs: [citationUuid],
      }],
      supportingSources: [{
        kind: 'ROADMAP', sourceId: 'roadmap.sql', title: 'SQL Cơ bản', href: '/roadmaps/sql', citationRefs: [citationUuid],
      }],
      relatedResources: [],
    },
  };
  await page.route('**/api/learning-companion/**', async route => {
    const request = route.request();
    const pathname = new URL(request.url()).pathname;
    if (request.method() !== 'GET') return route.abort();
    const data = pathname.endsWith('/capabilities') ? capabilities
      : pathname.endsWith('/conversations') ? { items: [], nextCursor: null }
      : { conversationId, revision: 1, status: 'ACTIVE', turns: [turn], nextCursor: null };
    return route.fulfill({ json: { success: true, code: 200, message: 'Synthetic citation readback', data, trace_id: 'tl-004' } });
  });
  await page.route('**/api/learning-operator/tasks**', async route => {
    if (new URL(route.request().url()).searchParams.get('active') === 'true') {
      const now = new Date().toISOString();
      const expiresAt = new Date(Date.now() + 3_600_000).toISOString();
      return route.fulfill({ json: { success: true, code: 200, message: 'Synthetic unknown task',
        data: { items: [{ taskId: randomUUID(), kind: 'GOAL_TO_SKILLS', status: 'UNKNOWN', revision: 1,
          acceptedAt: now, updatedAt: now, expiresAt }] },
        trace_id: 'tl-011' } });
    }
    return route.continue();
  });

  await page.goto(`/my-roadmaps/operator?conversation=${conversationId}`);
  await expect(page.getByText('Bạn nên bắt đầu với mệnh đề SELECT trước khi học JOIN.', { exact: false })).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('main')).not.toContainText(citationUuid);
  await expect(page.getByRole('link', { name: 'Nguồn hỗ trợ 1' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'SQL Cơ bản' })).toHaveAttribute('href', '/roadmaps/sql');
  await page.keyboard.press('Tab');
  expect(await page.evaluate(() => document.activeElement?.tagName ?? '')).not.toBe('BODY');

  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.locator('main')).not.toContainText(citationUuid);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(375);

  await page.goto('/my-roadmaps/operator');
  await page.getByRole('button', { name: 'Mở thanh bên' }).click();
  await expect(page.getByRole('region', { name: 'Lộ trình đang làm' })
    .getByRole('button', { name: 'Lập lộ trình học Chưa xác định được kết quả' })).toBeVisible({ timeout: 15_000 });
  expect(pageErrors).toEqual([]);
});

test('Companion UI recovery matrix uses synthetic responses without provider calls', async ({ page }) => {
  test.skip(process.env.E2E_COMPANION_UI_MATRIX !== 'true', 'Explicit UI-only transport simulation; no Gemini evidence.');
  test.setTimeout(90_000);
  const unexpectedApiMutations: string[] = [];
  await page.route('**/api/**', async route => {
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(route.request().method())) {
      unexpectedApiMutations.push(`${route.request().method()} ${new URL(route.request().url()).pathname}`);
      await route.abort();
      return;
    }
    await route.continue();
  });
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
    features: { history: true, actions: true, context: true, practice: false, images: true, memory: false },
    imagePolicy: { enabled: true, termsVersion: 'synthetic-image-terms-v1', profileVersion: 'synthetic-image-profile-v1',
      maxImages: 1, maxBytes: 5_242_880, maxPixels: 20_000_000, maxDimension: 8192, payloadTtlSeconds: 86_400 },
    bounds: COMPANION_BOUNDS });
  const conversationId = '39e2733a-2641-48e7-a5d3-4c1309354fe3';
  const otherConversationId = '39e2733a-2641-48e7-a5d3-4c1309354fe4';
  const turnId = '1dd93098-b7f3-43a0-8aca-55bdb94551ae';
  const actionTurnId = '1dd93098-b7f3-43a0-8aca-55bdb94552ae';
  const taskId = '1dd93098-b7f3-43a0-8aca-55bdb94553ae';
  let turns: unknown[] = [];
  let conversationRevision = 1;
  let turnPosts = 0;
  let deletePosts = 0;
  let deleteFailures = 0;
  const deletePaths: string[] = [];
  const deletedConversations = new Set<string>();
  const actionRequests: Record<string, unknown>[] = [];
  let confirmPosts = 0;
  let contextResolvePosts = 0;
  let attachmentAllocations = 0;
  let attachmentUploads = 0;
  let attachmentCompletions = 0;
  let contextResolveMode: 'public' | 'owned' | 'failure' = 'failure';
  let quota = true;
  const attachmentId = '39e2733a-2641-48e7-a5d3-4c1309354fe5';
  const unexpectedOperatorMutations: string[] = [];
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
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(route.request().method())) {
      if (route.request().method() === 'POST' && /\/confirm$/.test(path)) confirmPosts++;
      unexpectedOperatorMutations.push(`${route.request().method()} ${path}`);
      await route.abort();
      return;
    }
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
    if (request.method() === 'POST' && path.endsWith('/contexts/resolve')) {
      contextResolvePosts++;
      if (contextResolveMode === 'failure') {
        status = 503;
        message = 'private context diagnostic';
        data = null;
      } else {
        const ref = (request.postDataJSON() as { refs: Record<string, unknown>[] }).refs[0]!;
        const owned = contextResolveMode === 'owned';
        data = { contexts: [{ ref, title: owned ? 'Synthetic private roadmap' : 'Synthetic public roadmap',
          scope: owned ? '2 canonical items' : 'Published NexEdu metadata',
          freshness: { contentHash: 'a'.repeat(64), ...(owned ? { roadmapRevision: 2 } : {}) }, readable: true,
          providerDisposition: owned ? 'LOCAL_ONLY' : 'ELIGIBLE', omittedFields: ['notes', 'progress'],
          sourceSummary: [{ id: 'synthetic-source', kind: owned ? 'ROADMAP' : 'ROADMAP', locator: 'synthetic' }] }], rejected: [] };
      }
    }
    if (request.method() === 'POST' && /\/conversations\/[^/]+\/attachments$/.test(path)) {
      attachmentAllocations++;
      data = { attachmentId, status: 'ALLOCATED', uploadPath: `/api/learning-companion/conversations/${conversationId}/attachments/${attachmentId}/upload`, expiresAt: new Date(Date.now() + 60_000).toISOString() };
    }
    if (request.method() === 'PUT' && /\/attachments\/[^/]+\/upload$/.test(path)) {
      attachmentUploads++;
      status = 503;
      message = 'private upload diagnostic';
      data = null;
    }
    if (request.method() === 'POST' && /\/attachments\/[^/]+\/complete$/.test(path)) attachmentCompletions++;
    if (request.method() === 'GET' && path.endsWith('/conversations')) data = { items: [
      { id: conversationId, title: 'Synthetic history', createdAt: new Date().toISOString(), lastActivity: new Date().toISOString(), status: 'ACTIVE', turnCount: turns.length },
      { id: otherConversationId, title: 'Other synthetic history', createdAt: new Date().toISOString(), lastActivity: new Date().toISOString(), status: 'ACTIVE', turnCount: 0 },
    ].filter(item => !deletedConversations.has(item.id)), nextCursor: null };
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
    if (request.method() === 'DELETE') {
      deletePosts++;
      deletePaths.push(path);
      if (deleteFailures > 0) { deleteFailures--; status = 503; message = 'internal delete diagnostic'; data = null; }
      else { const deletedId = path.split('/').at(-1)!; deletedConversations.add(deletedId); data = { conversationId: deletedId, revision: 3, status: 'DELETED', turns: [], nextCursor: null }; }
    }
    const allowedMutation = request.method() === 'POST' && (path.endsWith('/conversations') || path.endsWith('/contexts/resolve')
      || /\/conversations\/[^/]+\/turns$/.test(path) || /\/conversations\/[^/]+\/actions\/roadmap$/.test(path)
      || /\/conversations\/[^/]+\/attachments$/.test(path) || /\/attachments\/[^/]+\/complete$/.test(path))
      || request.method() === 'PUT' && /\/attachments\/[^/]+\/upload$/.test(path)
      || request.method() === 'DELETE' && /\/conversations\/[^/]+$/.test(path);
    if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method()) && !allowedMutation) {
      unexpectedApiMutations.push(`${request.method()} ${path}`);
      await route.abort();
      return;
    }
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
  const quotaAlert = page.getByRole('alert').filter({ hasText: 'AI tạm thời chưa khả dụng.' });
  await expect(quotaAlert).toContainText('Bản nháp được giữ');
  await expect(quotaAlert).not.toContainText('PROVIDER_QUOTA_EXCEEDED');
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
  const unknownActionAlert = page.getByRole('alert').filter({ hasText: 'Chưa xác định được kết quả chuẩn bị.' });
  await expect(unknownActionAlert).toContainText('Hãy khôi phục cùng yêu cầu.');
  await expect(unknownActionAlert).not.toContainText('UNKNOWN_OUTCOME');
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
  const openSidebar = page.getByRole('button', { name: 'Mở thanh bên', exact: true });
  await openSidebar.click();
  const sidebar = page.locator('#companion-history-sidebar');
  await expect(sidebar).toBeVisible();
  await page.getByRole('button', { name: 'Đóng thanh bên', exact: true }).click();
  await expect(sidebar).toHaveAttribute('aria-hidden', 'true');
  await expect(sidebar).toHaveAttribute('inert', '');
  await expect(page.getByRole('button', { name: 'Mở thanh bên', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  expect(await sidebar.evaluate(element => element.contains(document.activeElement))).toBe(false);
  await page.keyboard.press('Shift+Tab');
  expect(await sidebar.evaluate(element => element.contains(document.activeElement))).toBe(false);
  await page.getByRole('button', { name: 'Mở thanh bên', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(sidebar).toHaveAttribute('aria-hidden', 'true');
  await expect(page.getByRole('button', { name: 'Mở thanh bên', exact: true })).toBeFocused();
  await page.setViewportSize({ width: 1280, height: 780 });
  await page.getByRole('button', { name: 'Mở thanh bên', exact: true }).click();
  await expect(sidebar).toBeVisible();
  await page.getByRole('button', { name: 'Đóng thanh bên', exact: true }).click();
  await expect(sidebar).toBeHidden();
  await page.getByRole('button', { name: 'Mở thanh bên', exact: true }).click();
  await expect(sidebar).toBeVisible();
  await page.setViewportSize({ width: 360, height: 780 });
  await page.getByRole('button', { name: 'Đóng thanh bên', exact: true }).click();

  await page.getByRole('button', { name: 'Mở thanh bên', exact: true }).click();
  await page.locator('#companion-question').fill('Keep this active draft');
  const settledArticleCount = await page.locator('article').count();
  expect(settledArticleCount).toBeGreaterThan(0);
  await page.getByRole('button', { name: 'Xóa hội thoại Other synthetic history', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  deleteFailures = 1;
  await page.getByRole('button', { name: 'Xóa hội thoại', exact: true }).click();
  await expect(page.getByRole('dialog').getByRole('alert')).toContainText('Không thể xác nhận thao tác.');
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Xóa hội thoại Other synthetic history', exact: true })).toBeVisible();
  await expect(page.locator('article')).toHaveCount(settledArticleCount);
  expect(deletePaths.at(-1)).toBe(`/api/learning-companion/conversations/${otherConversationId}`);
  await page.getByRole('button', { name: 'Hủy', exact: true }).click();
  expect(deletePosts).toBe(1);

  await page.getByRole('button', { name: 'Xóa hội thoại Other synthetic history', exact: true }).click();
  await page.getByRole('button', { name: 'Xóa hội thoại', exact: true }).click();
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.locator('article')).toHaveCount(settledArticleCount);
  await expect(page.locator('#companion-question')).toHaveValue('Keep this active draft');
  expect(deletePaths.at(-1)).toBe(`/api/learning-companion/conversations/${otherConversationId}`);

  await page.getByRole('button', { name: 'Đóng thanh bên', exact: true }).click();
  await page.getByRole('button', { name: 'Xóa hội thoại hiện tại', exact: true }).click();
  await page.getByRole('button', { name: 'Xóa hội thoại', exact: true }).click();
  await expect(page.locator('article')).toHaveCount(0);
  expect(deletePosts).toBe(3);
  expect(deletePaths.at(-1)).toBe(`/api/learning-companion/conversations/${conversationId}`);
  expect(turnPosts).toBe(2);
  contextResolveMode = 'public';
  await page.goto(new URL(`/my-roadmaps/operator?conversation=${conversationId}&contextKind=PUBLIC_ROADMAP&id=roadmap.python`, origin).toString());
  await expect(page.getByRole('button', { name: 'Xem trước nguồn đã chọn', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Xem trước nguồn đã chọn', exact: true }).click();
  await expect(page.getByText('Dữ liệu lộ trình chuẩn trên NexEdu.', { exact: false })).toBeVisible();
  await expect(page.getByText('Không đưa vào ngữ cảnh: ghi chú cá nhân, tiến độ học.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Dùng lựa chọn này', exact: true }).click();
  const publicContext = page.getByRole('status').filter({ hasText: 'Synthetic public roadmap' });
  await expect(publicContext).toContainText('Đã chọn ngữ cảnh cho câu hỏi tiếp theo. Nội dung chưa được gửi tới AI.');
  await publicContext.getByRole('button', { name: 'Bỏ Synthetic public roadmap' }).click();

  contextResolveMode = 'owned';
  await page.goto(new URL(`/my-roadmaps/operator?conversation=${conversationId}&contextKind=MY_ROADMAP&id=39e2733a-2641-48e7-a5d3-4c1309354fe6`, origin).toString());
  await page.getByRole('button', { name: 'Xem trước nguồn đã chọn', exact: true }).click();
  await expect(page.getByText('Lộ trình cá nhân gồm 2 môn học; thông tin riêng tư được bảo vệ.', { exact: false })).toBeVisible();
  await expect(page.getByText('Không đưa vào ngữ cảnh: ghi chú cá nhân, tiến độ học.', { exact: false })).toBeVisible();
  await page.getByRole('button', { name: 'Dùng lựa chọn này', exact: true }).click();
  const ownedContext = page.getByRole('status').filter({ hasText: 'Synthetic private roadmap' });
  await expect(ownedContext).toContainText('Chỉ dùng trong NexEdu; chưa gửi nội dung nguồn cho AI.');
  await ownedContext.getByRole('button', { name: 'Bỏ Synthetic private roadmap' }).click();

  contextResolveMode = 'failure';
  await page.goto(new URL(`/my-roadmaps/operator?conversation=${conversationId}&contextKind=ITEM&id=item.java`, origin).toString());
  await expect(page.getByRole('button', { name: 'Xem trước nguồn đã chọn', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Xem trước nguồn đã chọn', exact: true }).click();
  const contextError = page.getByRole('alert').filter({ hasText: 'Không thể kiểm tra ngữ cảnh. Hãy thử lại hoặc chọn nguồn NexEdu khác.' });
  await expect(contextError).toBeVisible();
  await expect(contextError).not.toContainText('private context diagnostic');
  expect(contextResolvePosts).toBe(3);

  await page.goto(new URL(`/my-roadmaps/operator?conversation=${conversationId}`, origin).toString());
  await expect(page.getByRole('button', { name: 'Đính kèm ảnh', exact: true })).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles({ name: 'synthetic.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/Fz8AAAAASUVORK5CYII=', 'base64') });
  await page.getByLabel('Tôi đồng ý gửi ảnh này và câu hỏi cho nhà cung cấp AI để phân tích mã nguồn, lỗi hoặc sơ đồ. Ảnh và nội dung suy ra được lưu tối đa 24 giờ; đồng ý này riêng với đồng ý trò chuyện.').check();
  await composer.fill('Giải thích sơ đồ này');
  const previousTurnPosts = turnPosts;
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  await page.getByRole('button', { name: 'Đồng ý và tiếp tục', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'Tải ảnh lên chưa hoàn tất. Bản nháp được giữ; hãy kiểm tra trạng thái ảnh trước khi thử lại.' })).toBeVisible();
  await expect(page.getByText('synthetic.png', { exact: true })).toBeVisible();
  await expect(composer).toHaveValue('Giải thích sơ đồ này');
  expect(attachmentAllocations).toBe(1);
  expect(attachmentUploads).toBe(1);
  expect(attachmentCompletions).toBe(0);
  expect(turnPosts).toBe(previousTurnPosts);
  expect(unexpectedApiMutations).toEqual([]);
  expect(unexpectedOperatorMutations).toEqual([]);
  console.log(JSON.stringify({ evidence: 'SYNTHETIC_UI_NO_PROVIDER', consent: true, ime: true, quotaDraft: true,
    timeoutUnknown: true, refreshNoRedispatch: true, escapedCode: true, roadmapRecoveryAfterReload: true,
    exactRequestBinding: true, legacyTaskBinding: true, noConfirmBeforePreview: confirmPosts === 0, mobile: true, deletion: true,
    publicAndOwnedContextSelectionRemoval: true, contextFailureRecovery: true,
    attachmentUploadFailureRecovery: true, noUnexpectedMutations: true }));
});

test('source picker stages five owned sources and commits removable composer chips', async ({ page }) => {
  test.skip(process.env.E2E_COMPANION_UI_MATRIX !== 'true', 'UI-only transport fixture; no provider or Owner writes.');
  test.setTimeout(90_000);
  await login(page);

  const actorId = 'nexedu-canonical-student-free';
  const selected = Array.from({ length: 6 }, (_, index) => ({ id: randomUUID(), title: `Source fixture ${index + 1}` }));
  const capabilities = companionCapabilitiesSchema.parse({ enabled: true, mode: 'READ_ONLY', reason: 'READY', developmentPreview: false,
    termsVersion: 'source-picker-terms-v1', profileVersion: 'source-picker-profile-v1',
    features: { history: true, actions: false, context: true, practice: false, images: false, memory: false },
    bounds: COMPANION_BOUNDS });
  let contextResolvePosts = 0;
  const unexpectedWrites: string[] = [];
  await page.route('**/api/learning-companion/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    let data: unknown;
    if (request.method() === 'GET' && path.endsWith('/capabilities')) data = capabilities;
    else if (request.method() === 'GET' && path.endsWith('/conversations')) data = { items: [], nextCursor: null };
    else if (request.method() === 'POST' && path.endsWith('/contexts/resolve')) {
      contextResolvePosts++;
      const refs = (request.postDataJSON() as { refs: Array<{ kind: string; id: string }> }).refs;
      data = { contexts: refs.map(ref => ({ ref, title: selected.find(item => item.id === ref.id)?.title ?? 'Unknown fixture',
        scope: 'Private roadmap metadata', freshness: { contentHash: 'a'.repeat(64), roadmapRevision: 1 }, readable: true,
        providerDisposition: 'LOCAL_ONLY', omittedFields: [], sourceSummary: [] })), rejected: [] };
    } else if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method())) {
      unexpectedWrites.push(`${request.method()} ${path}`);
      await route.abort();
      return;
    } else {
      await route.continue();
      return;
    }
    await route.fulfill({ json: { success: true, code: 200, message: 'Synthetic UI fixture', data, trace_id: '' } });
  });
  await page.route('**/api/my-roadmaps?*', async route => {
    if (route.request().method() !== 'GET') {
      unexpectedWrites.push(`${route.request().method()} /api/my-roadmaps`);
      await route.abort();
      return;
    }
    await route.fulfill({ json: { success: true, code: 200, message: 'Synthetic owned roadmaps', data: {
      entries: selected.map(({ id, title }) => ({ id, title, status: 'ACTIVE', sourceRoadmapId: null,
        revision: 1, createdAt: new Date(0).toISOString(), updatedAt: new Date(0).toISOString(), archivedAt: null })),
      total: selected.length, page: 1, pageSize: 50,
    }, trace_id: '' } });
  });

  await page.goto('/my-roadmaps/operator');
  const openPicker = page.getByRole('button', { name: /Nguồn \(0\/5\)/u });
  await expect(openPicker).toBeVisible({ timeout: 15_000 });
  await openPicker.click();
  const dialog = page.getByRole('dialog', { name: 'Nguồn cho câu hỏi' });
  await dialog.getByRole('tab', { name: 'My Roadmap của tôi' }).click();
  for (const source of selected.slice(0, 5)) {
    await dialog.getByRole('button', { name: source.title, exact: true }).click();
    await expect(dialog.locator('p').filter({ hasText: source.title })).toBeVisible();
    await dialog.getByRole('button', { name: 'Thêm nguồn', exact: true }).click();
  }
  await expect(dialog.getByRole('button', { name: selected[5]!.title, exact: true })).toBeDisabled();
  await expect(page.getByRole('group', { name: 'Nguồn học đã chọn (0/5)' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Hoàn tất', exact: true }).click();

  const chips = page.getByRole('group', { name: 'Nguồn học đã chọn (5/5)' });
  await expect(chips).toBeVisible();
  await expect(chips.getByRole('status')).toHaveCount(5);
  await expect(chips).toContainText(selected[0]!.title);
  await chips.getByRole('button', { name: `Bỏ ${selected[0]!.title}`, exact: true }).click();
  const fourChips = page.getByRole('group', { name: 'Nguồn học đã chọn (4/5)' });
  await expect(fourChips.getByRole('status')).toHaveCount(4);
  expect(contextResolvePosts).toBe(5);
  expect(unexpectedWrites).toEqual([]);
});

test('A1 scripted CLONE turn uses real Owner preview, confirmation, readback recovery and archive', async ({ page }) => {
  test.skip(process.env.E2E_A1_CLONE_OWNER !== 'true', 'Real Development Owner flow; scripted Companion decision; no provider generation.');
  test.setTimeout(180_000);
  const conversationId = randomUUID(), turnId = randomUUID();
  const title = `A1 clone ${randomUUID().slice(0, 8)}`;
  const rawMarker = 'synthetic-backend-diagnostic-marker';
  let proposalId: string | undefined, planId: string | undefined, commandId: string | undefined;
  let previewHttpStatus: number | undefined, previewApiCode: number | undefined;
  let cloneCreateHttpStatus: number | undefined, cloneCreateApiCode: number | undefined;
  let recoveredProposalHttpStatus: number | undefined, recoveredProposalApiCode: number | undefined;
  let recoveredProposalStatus: string | undefined, recoveredProposalReceiptStatus: string | undefined;
  let proposalByTurnStatus: number | undefined, proposalCancelStatus: number | undefined, archiveHttpStatus: number | undefined;
  let previewRequestCount = 0, previewRequestMode: string | undefined;
  let cloneCreatePosts = 0, cloneReadbackAttempts = 0, cloneReadbackFailures = 0, failReadbackOnce = true, directProviderRequests = 0, rawDisclosure = false, archivedByOwnerLifecycle = false;
  page.on('request', request => {
    if (/generativelanguage|aiplatform\.googleapis\.com/i.test(request.url())) directProviderRequests++;
    const requestUrl = new URL(request.url());
    if (request.method() === 'POST' && requestUrl.pathname === '/api/my-roadmaps/preview') previewRequestCount++;
  });
  page.on('console', message => { if (message.text().includes(rawMarker)) rawDisclosure = true; });
  await login(page);
  const capabilities = await page.request.get('/api/learning-companion/capabilities');
  expect(capabilities.status()).toBe(200);
  expect((await capabilities.json()).data.enabled).toBe(true);
  const decision = { kind: 'PREPARE_ROADMAP',
    destination: { kind: 'CLONE', sourceRoadmapId: 'roadmap.backend' } } as const;
  const turn = companionTurnViewSchema.parse({ turnId, sequence: 1, status: 'COMPLETED', revision: 1,
    createdAt: new Date().toISOString(), inputText: 'Tạo bản sao lộ trình Backend', actionDecision: decision,
    result: { blocks: [{ text: 'Bạn có thể kiểm tra bản xem trước trước khi xác nhận.', evidence: 'GENERAL', citationRefs: [] }],
      groundingStatus: 'GENERAL', supportingSources: [], relatedResources: [], actionDecision: decision } });
  await page.route('**/api/learning-companion/conversations/**', async route => {
    const requestUrl = new URL(route.request().url());
    if (route.request().method() !== 'GET' || requestUrl.pathname !== `/api/learning-companion/conversations/${conversationId}`) return route.continue();
    await route.fulfill({ json: { success: true, code: 200, message: 'Conversation loaded', data: {
      conversationId, revision: 1, status: 'ACTIVE', turns: [turn], nextCursor: null,
    }, trace_id: '' } });
  });
  await page.route(/\/api\/my-roadmaps(?:\/|$)/, async route => {
    const request = route.request(), requestUrl = new URL(request.url()), path = requestUrl.pathname;
    if (request.method() === 'POST' && path === '/api/my-roadmaps/preview' && request.postDataJSON()?.mode === 'CLONE') {
      const response = await route.fetch();
      previewHttpStatus = response.status();
      const envelope = await response.json().catch(() => null);
      previewApiCode = typeof envelope?.code === 'number' ? envelope.code : undefined;
      if (response.ok()) proposalId = envelope?.data?.proposalId;
      await route.fulfill({ response });
      return;
    }
    if (request.method() === 'POST' && path === '/api/my-roadmaps' && request.postDataJSON()?.mode === 'CLONE') {
      cloneCreatePosts++;
      const body = request.postDataJSON();
      commandId = body.commandId;
      expect(body).toMatchObject({ commandId: turnId, title, mode: 'CLONE', sourceRoadmapId: 'roadmap.backend' });
      const response = await route.fetch();
      cloneCreateHttpStatus = response.status();
      const envelope = await response.json().catch(() => null);
      cloneCreateApiCode = typeof envelope?.code === 'number' ? envelope.code : undefined;
      if (response.ok()) planId = envelope?.data?.planId;
      await route.fulfill({ response });
      return;
    }
    if (request.method() === 'GET' && planId && path === `/api/my-roadmaps/${planId}`) {
      cloneReadbackAttempts++;
      if (failReadbackOnce) {
        failReadbackOnce = false;
        cloneReadbackFailures++;
        await route.fulfill({ status: 503, json: { success: false, code: 503, message: rawMarker, data: null, trace_id: 'a1-clone-readback' } });
        return;
      }
    }
    await route.continue();
  });

  try {
    await page.goto(`${origin}/my-roadmaps/operator?conversation=${conversationId}`);
    const previewButton = page.getByRole('button', { name: 'Chuẩn bị bản xem trước', exact: true });
    await expect(previewButton).toBeEnabled();
    const previewResponsePromise = page.waitForResponse(response => {
      const request = response.request();
      return request.method() === 'POST' && new URL(response.url()).pathname === '/api/my-roadmaps/preview';
    }, { timeout: 30_000 });
    await previewButton.click();
    const previewResponse = await previewResponsePromise;
    previewHttpStatus = previewResponse.status();
    const previewEnvelope = await previewResponse.json().catch(() => null);
    previewApiCode = typeof previewEnvelope?.code === 'number' ? previewEnvelope.code : undefined;
    const previewMode = previewResponse.request().postDataJSON()?.mode;
    previewRequestMode = typeof previewMode === 'string' ? previewMode : undefined;
    if (!proposalId && previewResponse.ok()) proposalId = previewEnvelope?.data?.proposalId;
    const preview = page.getByRole('region', { name: 'Bản xem trước sao chép My Roadmap' });
    await expect(preview).toBeVisible();
    expect(previewRequestCount).toBe(1);
    expect(previewRequestMode).toBe('CLONE');
    expect(previewHttpStatus).toBe(200);
    expect(previewApiCode).toBe(200);
    const titleInput = preview.getByLabel('Tên My Roadmap');
    await expect(titleInput).toHaveCount(1, { timeout: 15_000 });
    await titleInput.fill(title);
    const beforeConfirm = await page.request.get(`/api/my-roadmaps?status=ACTIVE&page=1&pageSize=50&search=${encodeURIComponent(title)}`);
    expect(beforeConfirm.status()).toBe(200);
    expect((await beforeConfirm.json()).data.total).toBe(0);

    const cloneCreateResponsePromise = page.waitForResponse(response => response.request().method() === 'POST'
      && new URL(response.url()).pathname === '/api/my-roadmaps', { timeout: 30_000 });
    await preview.getByRole('button', { name: 'Xác nhận sao chép vào My Roadmap', exact: true }).click();
    await page.getByRole('dialog', { name: 'Lưu bản sao lộ trình?' }).getByRole('button', { name: 'Xác nhận lưu' }).click();
    const cloneCreateResponse = await cloneCreateResponsePromise;
    cloneCreateHttpStatus = cloneCreateResponse.status();
    const cloneCreateEnvelope = await cloneCreateResponse.json().catch(() => null);
    cloneCreateApiCode = typeof cloneCreateEnvelope?.code === 'number' ? cloneCreateEnvelope.code : undefined;
    if (cloneCreateResponse.ok()) planId = cloneCreateEnvelope?.data?.planId;
    expect(cloneCreateHttpStatus).toBe(201);
    expect(cloneCreateApiCode).toBe(201);
    await expect(page.getByText('Chưa xác minh được kết quả sao chép. Hãy kiểm tra lại cùng yêu cầu; hệ thống giữ nguyên mã lệnh.', { exact: true })).toBeVisible({ timeout: 30_000 });
    expect(planId).toBeTruthy();
    expect(proposalId).toBeTruthy();
    expect(cloneCreatePosts).toBe(1);
    expect(cloneReadbackAttempts).toBe(1);
    await expect(page.getByRole('region', { name: 'Đã xác minh bản sao trong My Roadmap.' })).toHaveCount(0);
    await expect(page.locator('body')).not.toContainText(rawMarker);
    expect(rawDisclosure).toBe(false);

    const recoveredProposalResponsePromise = page.waitForResponse(response => {
      const request = response.request(), path = new URL(response.url()).pathname;
      return request.method() === 'GET' && (path === `/api/my-roadmaps/proposals/${proposalId}`
        || path === `/api/my-roadmaps/proposals/by-turn/${turnId}`);
    }, { timeout: 15_000 });
    await page.reload();
    const recoveredProposalResponse = await recoveredProposalResponsePromise;
    recoveredProposalHttpStatus = recoveredProposalResponse.status();
    const recoveredProposalEnvelope = await recoveredProposalResponse.json().catch(() => null);
    recoveredProposalApiCode = typeof recoveredProposalEnvelope?.code === 'number' ? recoveredProposalEnvelope.code : undefined;
    recoveredProposalStatus = recoveredProposalEnvelope?.data?.status;
    recoveredProposalReceiptStatus = recoveredProposalEnvelope?.data?.receipt?.status;
    expect(recoveredProposalHttpStatus).toBe(200);
    expect(recoveredProposalApiCode).toBe(200);
    expect(recoveredProposalEnvelope?.data).toMatchObject({ proposalId, originatingTurnId: turnId, status: 'CONFIRMED',
      receipt: { status: 'COMMITTED', ack: { planId, commandId: turnId } } });
    const receipt = page.getByRole('region', { name: 'Đã xác minh bản sao trong My Roadmap.' });
    await expect(receipt).toBeVisible({ timeout: 30_000 });
    await expect(receipt).toContainText(title);
    expect(cloneReadbackAttempts).toBe(2);
    expect(cloneCreatePosts).toBe(1);
    expect(commandId).toBe(turnId);
    const ownerReadback = await page.request.get(`/api/my-roadmaps/${planId}`);
    expect(ownerReadback.status()).toBe(200);
    expect((await ownerReadback.json()).data).toMatchObject({ id: planId, title, sourceRoadmapId: 'roadmap.backend', status: 'ACTIVE' });
    expect(directProviderRequests).toBe(0);
  } finally {
    if (!proposalId) {
      const byTurn = await page.request.get(`/api/my-roadmaps/proposals/by-turn/${encodeURIComponent(turnId)}`);
      proposalByTurnStatus = byTurn.status();
      if (byTurn.ok()) {
        const proposal = (await byTurn.json()).data;
        proposalId = proposal?.proposalId;
        if (proposal?.status === 'CONFIRMED' && proposal.planId) planId = proposal.planId;
      }
    }
    if (proposalId && !planId) {
      const proposal = await page.request.get(`/api/my-roadmaps/proposals/${proposalId}`);
      if (proposal.ok()) {
        const state = (await proposal.json()).data;
        if (state.status === 'READY') {
          const cancelled = await page.request.post(`/api/my-roadmaps/proposals/${proposalId}/cancel`, {
            headers: { Origin: origin }, data: { requestId: randomUUID() },
          });
          proposalCancelStatus = cancelled.status();
          expect(cancelled.status()).toBe(200);
        } else if (state.status === 'CONFIRMED' && state.planId) planId = state.planId;
      }
    }
    if (planId) {
      const current = await page.request.get(`/api/my-roadmaps/${planId}`);
      if (current.ok()) {
        const roadmap = (await current.json()).data;
        if (roadmap.status === 'ACTIVE') {
          const archived = await page.request.post(`/api/my-roadmaps/${planId}/archive`, {
            headers: { Origin: origin }, data: { commandId: randomUUID(), expectedRevision: roadmap.revision },
          });
          archiveHttpStatus = archived.status();
          expect(archived.status()).toBe(200);
          archivedByOwnerLifecycle = true;
        } else archivedByOwnerLifecycle = roadmap.status === 'ARCHIVED';
      } else archiveHttpStatus = current.status();
    }
    expect(directProviderRequests).toBe(0);
    expect(rawDisclosure).toBe(false);
    console.log(JSON.stringify({ evidence: 'A1_CLONE_REAL_OWNER_UI', scriptedDecision: true, providerCalls: 0,
      turnId, proposalId, planId, previewHttpStatus, previewApiCode, cloneCreateHttpStatus, cloneCreateApiCode,
      recoveredProposalHttpStatus, recoveredProposalApiCode, recoveredProposalStatus, recoveredProposalReceiptStatus,
      exactConfirmation: cloneCreatePosts === 1 && cloneCreateHttpStatus === 201 && !!planId,
      previewRequestCount, previewRequestMode, readbackFailures: cloneReadbackFailures, readbackAttempts: cloneReadbackAttempts,
      reloadRecoveredOriginalCommand: commandId === turnId, archivedByOwnerLifecycle,
      proposalByTurnStatus, proposalCancelStatus, archiveHttpStatus }));
  }
});

async function login(page: Page) {
  await page.goto(new URL('/login?returnTo=%2Fmy-roadmaps%2Foperator', origin).toString());
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.locator('input[type="password"]').fill(process.env.E2E_PASSWORD!);
  await page.locator('button[type="submit"]').click();
  try {
    await expect(page).toHaveURL(url => url.pathname === '/my-roadmaps/operator', { timeout: 30_000 });
  } catch {
    const alerts = await page.locator('[role="alert"]').allTextContents().catch(() => []);
    const alertText = alerts.join(' ').toLowerCase();
    const failureClass = alertText.includes('invalid email or password') || alertText.includes('không chính xác') ? 'INVALID_CREDENTIALS'
      : alertText.includes('too many authentication requests') ? 'RATE_LIMITED'
        : alertText.includes('authentication is temporarily unavailable') || alertText.includes('route not found') ? 'AUTH_UNAVAILABLE'
          : alertText.includes('same-origin') ? 'SAME_ORIGIN_REJECTED'
            : alerts.length ? 'UNCLASSIFIED_LOGIN_ERROR' : 'NO_LOGIN_ALERT';
    const hasSessionCookie = (await page.context().cookies(origin)).some(cookie => cookie.name === 'accessToken');
    throw new Error(`Login did not reach Operator; session=${hasSessionCookie}; failureClass=${failureClass}`);
  }
}

async function findOwnedRoadmap(page: Page, title: string) {
  for (const status of ['ACTIVE', 'ARCHIVED']) {
    const response = await page.request.get(`/api/my-roadmaps?status=${status}&page=1&pageSize=50&search=${encodeURIComponent(title)}`);
    if (!response.ok()) throw new Error(`Roadmap fixture lookup failed: ${response.status()}`);
    const data = (await response.json()).data;
    if (!Array.isArray(data?.entries) || !Number.isSafeInteger(data.total) || data.total !== data.entries.length) {
      throw new Error('Roadmap fixture lookup was incomplete');
    }
    const entries = data.entries as Array<{ id: string; title: string; status: string; revision: number }>;
    const match = entries.find((entry: { title: string }) => entry.title === title);
    if (match) return match as { id: string; title: string; status: string; revision: number };
  }
}

test('G1 native append preserves confirmation, replay, cancellation and owner readback on the real runtime', async ({ page }) => {
  test.skip(process.env.E2E_G1_OWNER !== 'true', 'Explicit development Owner acceptance; no provider generation.');
  test.setTimeout(150_000);
  await login(page);
  await page.context().setExtraHTTPHeaders({ origin });
  const capability = (await (await page.request.get('/api/learning-operator/capabilities')).json()).data;
  expect(capability.enabled).toBe(true);
  const reusePlanId = process.env.E2E_G1_OWNER_PLAN_ID;
  const created = reusePlanId ? undefined : await page.request.post('/api/my-roadmaps', { data: {
    commandId: randomUUID(), title: `G1 development Backend ${randomUUID().slice(0, 8)}`, mode: 'BLANK',
  } });
  if (created) expect(created.status()).toBe(201);
  const planId = reusePlanId ?? (await created!.json()).data.planId;
  if (reusePlanId) {
    const previous = (await (await page.request.get(`/api/my-roadmaps/${planId}`)).json()).data;
    expect(previous.title).toMatch(/^G1 development Backend /u);
    expect(previous.status).toBe('ARCHIVED');
    const restored = await page.request.post(`/api/my-roadmaps/${planId}/restore`, { data: {
      commandId: randomUUID(), expectedRevision: previous.revision,
    } });
    expect(restored.status()).toBe(200);
  }
  const taskIds: string[] = [];
  const getPlan = async () => (await (await page.request.get(`/api/my-roadmaps/${planId}`)).json()).data;
  const getTask = async (id: string) => (await (await page.request.get(`/api/learning-operator/tasks/${id}`)).json()).data;
  const start = async (revision: number, skillRoadmapId: string) => {
    const body = { requestId: randomUUID(), kind: 'GOAL_TO_SKILLS', goal: `Thêm ${skillRoadmapId} vào roadmap Backend của tôi`,
      consent: { accepted: true, termsVersion: capability.termsVersion, profileVersion: capability.profileVersion },
      append: { planId, expectedRevision: revision, skillRoadmapId } };
    const response = await page.request.post('/api/learning-operator/tasks', { data: body });
    if (response.status() !== 202) {
      const failure = await response.json();
      console.log(JSON.stringify({ evidence: 'ADMISSION_REJECTION', status: response.status(),
        reason: failure.data?.reason, traceId: failure.trace_id, planId }));
    }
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

test('G1 stale roadmap revision rejects Owner confirmation without applying the prepared append', async ({ page }) => {
  test.skip(process.env.E2E_G1_STALE_REVISION !== 'true', 'Real Owner stale-revision acceptance; no provider generation.');
  test.setTimeout(120_000);
  await login(page);
  await page.context().setExtraHTTPHeaders({ origin });
  const title = `G1 stale revision ${randomUUID().slice(0, 8)}`;
  const requestId = randomUUID();
  let planId: string | undefined;
  let taskId: string | undefined;
  let taskInput: Record<string, unknown> | undefined;
  try {
    const capabilityResponse = await page.request.get('/api/learning-operator/capabilities');
    expect(capabilityResponse.status()).toBe(200);
    const capability = (await capabilityResponse.json()).data;
    expect(capability.enabled).toBe(true);
    const created = await page.request.post('/api/my-roadmaps', { data: {
      commandId: randomUUID(), title, mode: 'BLANK',
    } });
    expect(created.status()).toBe(201);
    planId = (await created.json()).data.planId as string;
    const before = (await (await page.request.get(`/api/my-roadmaps/${planId}`)).json()).data;
    const input = { requestId, kind: 'GOAL_TO_SKILLS', goal: 'Thêm Docker vào roadmap Backend của tôi',
      consent: { accepted: true, termsVersion: capability.termsVersion, profileVersion: capability.profileVersion },
      append: { planId, expectedRevision: before.revision, skillRoadmapId: 'roadmap.docker' } };
    taskInput = input;
    const accepted = await page.request.post('/api/learning-operator/tasks', { data: input });
    expect(accepted.status()).toBe(202);
    taskId = (await accepted.json()).data.taskId as string;
    const getTask = async () => (await (await page.request.get(`/api/learning-operator/tasks/${taskId}`)).json()).data;
    await expect.poll(async () => (await getTask()).status, { timeout: 30_000 }).toBe('WAITING_CONFIRMATION');
    const prepared = await getTask();
    const proposal = prepared.proposal;
    expect(proposal.append).toMatchObject({ planId, skillRoadmapId: 'roadmap.docker' });

    const archived = await page.request.post(`/api/my-roadmaps/${planId}/archive`, { data: {
      commandId: randomUUID(), expectedRevision: before.revision,
    } });
    expect(archived.status()).toBe(200);
    const archivedPlan = (await (await page.request.get(`/api/my-roadmaps/${planId}`)).json()).data;
    const restored = await page.request.post(`/api/my-roadmaps/${planId}/restore`, { data: {
      commandId: randomUUID(), expectedRevision: archivedPlan.revision,
    } });
    expect(restored.status()).toBe(200);
    const current = (await (await page.request.get(`/api/my-roadmaps/${planId}`)).json()).data;
    expect(current.status).toBe('ACTIVE');
    expect(current.revision).toBeGreaterThan(before.revision);
    expect(current.document).toEqual(before.document);

    const rejection = await page.request.post(`/api/learning-operator/tasks/${taskId}/confirm`, { data: {
      requestId: randomUUID(), expectedTaskRevision: prepared.revision, operationId: proposal.operationId,
      proposalRevision: proposal.revision, recipeHash: proposal.recipeHash, effectiveHash: proposal.effectiveHash,
    } });
    expect(rejection.status()).toBe(409);
    const failure = await rejection.json();
    expect(failure).toMatchObject({ success: false, code: 409 });
    expect(failure.message).not.toContain('STALE_PROPOSAL');
    const after = (await (await page.request.get(`/api/my-roadmaps/${planId}`)).json()).data;
    expect(after).toMatchObject({ status: 'ACTIVE', revision: current.revision, document: before.document });
    const retained = await getTask();
    expect(retained).toMatchObject({ status: 'WAITING_CONFIRMATION', proposal: {
      operationId: proposal.operationId, revision: proposal.revision,
    } });

    const cancelled = await page.request.post(`/api/learning-operator/tasks/${taskId}/cancel`, { data: {
      requestId: randomUUID(), expectedTaskRevision: retained.revision,
    } });
    expect(cancelled.status()).toBe(202);
    await expect.poll(async () => (await getTask()).status, { timeout: 30_000 }).toBe('CANCELLED');
    console.log(JSON.stringify({ evidence: 'REAL_WEB_KONG_OWNER_STALE_REVISION_NO_EFFECT',
      taskId, planId, preparedRevision: before.revision, currentRevision: current.revision, outcome: 'CONFLICT_NO_WRITE' }));
  } finally {
    const cleanupFailures: Array<{ resource: string; id: string; status?: number }> = [];
    let taskStatus = taskInput ? 'UNKNOWN' : 'ABSENT_VERIFIED';
    let taskCleanupSafe = !taskInput;
    let planStatus = 'UNKNOWN';
    let planLookup = 'NOT_NEEDED';
    const recordFailure = (resource: string, id: string, status?: number) => cleanupFailures.push({ resource, id, status });

    if (!planId) {
      try {
        const ownedPlan = await findOwnedRoadmap(page, title);
        planId = ownedPlan?.id;
        planStatus = ownedPlan?.status ?? 'ABSENT_VERIFIED';
        planLookup = ownedPlan ? 'RECOVERED_BY_TITLE' : 'ABSENCE_VERIFIED';
      } catch {
        planLookup = 'FAILED';
        recordFailure('plan-lookup', title);
      }
    }

    if (!taskId && taskInput) {
      try {
        const replay = await page.request.post('/api/learning-operator/tasks', { data: taskInput });
        if (replay.status() === 202) {
          const body = (await replay.json()).data;
          if (typeof body?.taskId === 'string') taskId = body.taskId;
          else recordFailure('task-replay', requestId, replay.status());
        } else recordFailure('task-replay', requestId, replay.status());
      } catch {
        recordFailure('task-replay', requestId);
      }
    }

    if (taskId) {
      try {
        const read = await page.request.get(`/api/learning-operator/tasks/${taskId}`);
        if (read.status() === 404) {
          taskStatus = 'ABSENT_VERIFIED';
          taskCleanupSafe = true;
        } else if (!read.ok()) {
          taskStatus = `READ_FAILED_${read.status()}`;
          recordFailure('task-readback', taskId, read.status());
        } else {
          let task = (await read.json()).data;
          taskStatus = task?.status ?? 'UNKNOWN';
          if (['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(taskStatus)) {
            const cancelled = await page.request.post(`/api/learning-operator/tasks/${taskId}/cancel`, { data: {
              requestId: randomUUID(), expectedTaskRevision: task.revision,
            } });
            if (cancelled.status() !== 202) recordFailure('task-cancel', taskId, cancelled.status());
            else {
              const deadline = Date.now() + 30_000;
              while (Date.now() < deadline) {
                const latest = await page.request.get(`/api/learning-operator/tasks/${taskId}`);
                if (!latest.ok()) {
                  recordFailure('task-readback', taskId, latest.status());
                  break;
                }
                task = (await latest.json()).data;
                taskStatus = task?.status ?? 'UNKNOWN';
                if (taskStatus === 'CANCELLED' || !['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(taskStatus)) break;
                await page.waitForTimeout(500);
              }
              if (taskStatus !== 'CANCELLED') recordFailure('task-cancel-confirmation', taskId);
            }
          }
          taskCleanupSafe = taskStatus === 'CANCELLED';
        }
      } catch {
        taskStatus = 'READ_OR_CANCEL_FAILED';
        recordFailure('task-cleanup', taskId);
      }
    }

    if (planId) {
      try {
        const read = await page.request.get(`/api/my-roadmaps/${planId}`);
        if (!read.ok()) {
          planStatus = `READ_FAILED_${read.status()}`;
          recordFailure('plan-readback', planId, read.status());
        } else {
          const plan = (await read.json()).data;
          planStatus = plan?.status ?? 'UNKNOWN';
          if (!taskCleanupSafe) planStatus = `RETAINED_${planStatus}_TASK_UNCERTAIN`;
          else if (planStatus === 'ACTIVE') {
            const archived = await page.request.post(`/api/my-roadmaps/${planId}/archive`, { data: {
              commandId: randomUUID(), expectedRevision: plan.revision,
            } });
            if (archived.status() !== 200) recordFailure('plan-archive', planId, archived.status());
            else {
              const archivedRead = await page.request.get(`/api/my-roadmaps/${planId}`);
              if (!archivedRead.ok()) recordFailure('plan-readback-after-archive', planId, archivedRead.status());
              else {
                planStatus = (await archivedRead.json()).data?.status ?? 'UNKNOWN';
                if (planStatus !== 'ARCHIVED') recordFailure('plan-archive-confirmation', planId);
              }
            }
          }
        }
      } catch {
        recordFailure('plan-cleanup', planId);
      }
    } else if (planLookup === 'NOT_NEEDED') planStatus = 'ABSENT_VERIFIED';

    console.log(JSON.stringify({ evidence: 'G1_STALE_REVISION_FIXTURE_CLEANUP', taskId: taskId ?? null,
      taskStatus, planId: planId ?? null, planStatus, planLookup, failures: cleanupFailures }));
    expect(cleanupFailures).toEqual([]);
  }
});

test('G1 fixed-workload baseline and candidate use the approved 5+30 route sample', async ({ page }) => {
  const phase = process.env.E2E_G1_PERF_PHASE;
  test.skip(phase !== 'baseline' && phase !== 'candidate', 'Run once with baseline and once with candidate; no provider calls.');
  const expectedState = process.env.E2E_G1_PERF_AVAILABILITY;
  if (expectedState !== 'SAFE_OFF' && expectedState !== 'INFERENCE_READY') {
    throw new Error('Set E2E_G1_PERF_AVAILABILITY to SAFE_OFF or INFERENCE_READY.');
  }
  test.setTimeout(360_000);
  await login(page);
  await page.goto('about:blank');
  await page.context().setExtraHTTPHeaders({ origin });
  const runId = randomUUID();
  const title = `G1 performance ${runId.slice(0, 8)}`;
  let planId: string | undefined;
  const originatingTurnId = randomUUID();
  const proposalIds = new Set<string>();
  const results: Array<{ route: string; p50Ms: number; p95Ms: number; p99Ms: number; failures: number; timeouts: number }> = [];
  let capabilityProfile: { state: string; reason?: string; version: string | null } | undefined;
  try {
    const created = await page.request.post('/api/my-roadmaps', { data: {
      commandId: randomUUID(), title, mode: 'BLANK',
    } });
    expect(created.status()).toBe(201);
    planId = (await created.json()).data.planId as string;
    const workloads = [
      { name: 'capabilities_get', request: () => page.request.get('/api/learning-companion/capabilities') },
      { name: 'owner_detail_get', request: () => page.request.get(`/api/my-roadmaps/${planId}`) },
      { name: 'native_preview', request: () => page.request.post('/api/my-roadmaps/preview', { data: {
        mode: 'CLONE', sourceRoadmapId: 'roadmap.data-engineer', selectedChoices: {}, originatingTurnId,
      } }) },
    ];
    for (const workload of workloads) {
      const call = async () => {
        const startedAt = performance.now();
        let response: APIResponse;
        try { response = await workload.request(); }
        catch { throw new Error(`G1 performance request timed out: ${workload.name}`); }
        expect(response.status(), `${workload.name} status`).toBe(200);
        if (workload.name === 'native_preview') proposalIds.add((await response.json()).data.proposalId as string);
        const duration = performance.now() - startedAt;
        if (workload.name === 'capabilities_get') {
          const capability = companionCapabilitiesSchema.parse((await response.json()).data);
          expect(capability.developmentPreview).toBe(false);
          expect(capability.availabilityState).toBe(expectedState);
          expect(capability.enabled).toBe(expectedState === 'INFERENCE_READY');
          const observed = { state: expectedState, reason: capability.availabilityReason, version: capability.profileVersion };
          capabilityProfile ??= observed;
          expect(observed).toEqual(capabilityProfile);
        }
        await page.waitForTimeout(700);
        return duration;
      };
      for (let i = 0; i < 5; i += 1) await call();
      const samples: number[] = [];
      for (let i = 0; i < 30; i += 1) samples.push(await call());
      const sorted = [...samples].sort((a, b) => a - b);
      const percentile = (value: number) => sorted[Math.ceil(value * sorted.length) - 1]!;
      results.push({ route: workload.name, p50Ms: percentile(0.50), p95Ms: percentile(0.95), p99Ms: percentile(0.99), failures: 0, timeouts: 0 });
    }
    console.log(JSON.stringify({ evidence: 'G1_FIXED_WORKLOAD', phase, runId, capabilityProfile, samplesPerRoute: 30, warmupsPerRoute: 5, results }));
  } finally {
    const cleanupFailures: Array<{ resource: string; id: string; status?: number }> = [];
    const afterRateWindow = () => page.waitForTimeout(60_000 - (Date.now() % 60_000) + 250);
    let planLookup = 'NOT_NEEDED';
    try {
      let proposal = await page.request.get(`/api/my-roadmaps/proposals/by-turn/${originatingTurnId}`);
      if (proposal.status() === 429) {
        await afterRateWindow();
        proposal = await page.request.get(`/api/my-roadmaps/proposals/by-turn/${originatingTurnId}`);
      }
      if (proposal.ok()) {
        const proposalId = (await proposal.json()).data?.proposalId;
        if (typeof proposalId === 'string') proposalIds.add(proposalId);
      } else if (proposal.status() !== 404) cleanupFailures.push({ resource: 'proposal-readback', id: originatingTurnId, status: proposal.status() });
    } catch { cleanupFailures.push({ resource: 'proposal-readback', id: originatingTurnId }); }
    for (const proposalId of proposalIds) {
      try {
        const body = { requestId: randomUUID() };
        let cancelled = await page.request.post(`/api/my-roadmaps/proposals/${proposalId}/cancel`, { data: body });
        if (cancelled.status() === 429) {
          await afterRateWindow();
          cancelled = await page.request.post(`/api/my-roadmaps/proposals/${proposalId}/cancel`, { data: body });
        }
        if (cancelled.status() !== 200) cleanupFailures.push({ resource: 'proposal', id: proposalId, status: cancelled.status() });
      } catch { cleanupFailures.push({ resource: 'proposal', id: proposalId }); }
    }
    try {
      if (!planId) {
        planId = (await findOwnedRoadmap(page, title))?.id;
        planLookup = planId ? 'RECOVERED_BY_TITLE' : 'ABSENCE_VERIFIED';
      }
      if (planId) {
        const currentResponse = await page.request.get(`/api/my-roadmaps/${planId}`);
        if (!currentResponse.ok()) cleanupFailures.push({ resource: 'plan-readback', id: planId, status: currentResponse.status() });
        else {
          const current = (await currentResponse.json()).data;
          if (current.status === 'ACTIVE') {
            const body = { commandId: randomUUID(), expectedRevision: current.revision };
            let archived = await page.request.post(`/api/my-roadmaps/${planId}/archive`, { data: body });
            if (archived.status() === 429) {
              await afterRateWindow();
              const latest = (await (await page.request.get(`/api/my-roadmaps/${planId}`)).json()).data;
              archived = await page.request.post(`/api/my-roadmaps/${planId}/archive`, { data: { ...body, expectedRevision: latest.revision } });
            }
            if (archived.status() !== 200) cleanupFailures.push({ resource: 'plan', id: planId, status: archived.status() });
          }
        }
      }
    } catch { cleanupFailures.push({ resource: 'plan', id: planId ?? title }); }
    console.log(JSON.stringify({ evidence: 'G1_PERF_FIXTURE_CLEANUP', runId, planId: planId ?? null, planLookup,
      proposalIds: [...proposalIds], failures: cleanupFailures }));
    expect(cleanupFailures).toEqual([]);
  }
});

test('G1 manual roadmap remains usable while the AI service is unavailable', async ({ page }) => {
  test.skip(process.env.E2E_G1_MANUAL_DURING_AI_OUTAGE !== 'true', 'Run only with the AI service stopped and non-AI owners available.');
  test.setTimeout(180_000);
  await login(page);
  await page.context().setExtraHTTPHeaders({ origin });
  const capabilities = await page.request.get('/api/learning-companion/capabilities');
  expect(capabilities.status()).toBe(503);
  expect(await capabilities.json()).toMatchObject({ success: false, code: 503 });
  const title = `G1 manual during AI outage ${randomUUID().slice(0, 8)}`;
  let planId: string | undefined;
  try {
    const created = await page.request.post('/api/my-roadmaps', { data: { commandId: randomUUID(), title, mode: 'BLANK' } });
    expect(created.status()).toBe(201);
    planId = (await created.json()).data.planId as string;
    const read = await page.request.get(`/api/my-roadmaps/${planId}`);
    expect(read.status()).toBe(200);
    expect(await read.json()).toMatchObject({ success: true, data: { id: planId, title, status: 'ACTIVE' } });
    await page.goto('/my-roadmaps');
    await expect(page.getByRole('heading', { name: 'Lộ trình của tôi', exact: true })).toBeVisible();
    await expect(page.getByText(title, { exact: true })).toBeVisible();
  } finally {
    const cleanupFailures: Array<{ resource: string; id: string; status?: number }> = [];
    let planLookup = 'NOT_NEEDED';
    try {
      if (!planId) {
        planId = (await findOwnedRoadmap(page, title))?.id;
        planLookup = planId ? 'RECOVERED_BY_TITLE' : 'ABSENCE_VERIFIED';
      }
      if (planId) {
        const current = await page.request.get(`/api/my-roadmaps/${planId}`);
        if (!current.ok()) cleanupFailures.push({ resource: 'plan-readback', id: planId, status: current.status() });
        else {
          const roadmap = (await current.json()).data;
          if (roadmap.status === 'ACTIVE') {
            const archived = await page.request.post(`/api/my-roadmaps/${planId}/archive`, { data: {
              commandId: randomUUID(), expectedRevision: roadmap.revision,
            } });
            if (archived.status() !== 200) cleanupFailures.push({ resource: 'plan-archive', id: planId, status: archived.status() });
          }
        }
      }
    } catch { cleanupFailures.push({ resource: 'plan-cleanup', id: planId ?? title }); }
    console.log(JSON.stringify({ evidence: 'G1_MANUAL_OUTAGE_FIXTURE_CLEANUP', planId: planId ?? null, planLookup, failures: cleanupFailures }));
    expect(cleanupFailures).toEqual([]);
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

test('A2 live Gemini discovers and grounds an exact public Skill', async ({ page }) => {
  test.skip(process.env.E2E_A2_READ_LIVE !== 'true', 'One bounded real-provider READ; never resend a failed or UNKNOWN turn.');
  test.setTimeout(180_000);
  await login(page);
  await page.context().setExtraHTTPHeaders({ origin });
  const capabilities = (await (await page.request.get('/api/learning-companion/capabilities')).json()).data;
  expect(capabilities.enabled).toBe(true);
  const conversation = await page.request.post('/api/learning-companion/conversations', { data: {
    requestId: randomUUID(), consent: { accepted: true, termsVersion: capabilities.termsVersion, profileVersion: capabilities.profileVersion },
  } });
  expect(conversation.status()).toBe(201);
  const conversationId = (await conversation.json()).data.conversationId as string;
  let completed = false;
  try {
    const current = (await (await page.request.get(`/api/learning-companion/conversations/${conversationId}`)).json()).data;
    const requestId = randomUUID();
    const admitted = await page.request.post(`/api/learning-companion/conversations/${conversationId}/turns`, { data: {
      requestId, expectedRevision: current.revision,
      text: 'Tìm chính xác Skill Java trong catalog NexEdu và cho biết các chủ đề chính trong lộ trình.',
    } });
    expect(admitted.status()).toBe(202);
    const admittedBody = await admitted.json();
    const turnId = admittedBody.data.turnId as string;
    const duplicate = await page.request.post(`/api/learning-companion/conversations/${conversationId}/turns`, { data: {
      requestId,
      expectedRevision: current.revision,
      text: 'Tìm chính xác Skill Java trong catalog NexEdu và cho biết các chủ đề chính trong lộ trình.',
    } });
    expect(duplicate.status()).toBe(202);
    expect((await duplicate.json()).data.turnId).toBe(turnId);
    let turn: ReturnType<typeof companionTurnViewSchema.parse>;
    await expect.poll(async () => {
      const response = await page.request.get(`/api/learning-companion/conversations/${conversationId}/turns/${turnId}`);
      expect(response.status()).toBe(200);
      turn = companionTurnViewSchema.parse((await response.json()).data);
      return ['QUEUED', 'RUNNING'].includes(turn.status) ? 'PENDING' : turn.status;
    }, { timeout: 100_000, intervals: [500, 1000, 2000] }).not.toBe('PENDING');
    console.log(JSON.stringify({ scenario: 'A2_PUBLIC_SKILL_JAVA', turnId, status: turn!.status, reason: turn!.reason,
      origin: turn!.answerOrigin, grounding: turn!.result?.groundingStatus,
      readRefs: turn!.result?.readView?.candidates.map(candidate => candidate.id),
      citations: turn!.result?.supportingSources.flatMap(source => source.citationRefs).length }));
    expect(turn!.status).toBe('COMPLETED');
    completed = true;
    expect(turn!.answerOrigin).toBe('GEMINI');
    expect(turn!.result?.readView?.candidates).toContainEqual(expect.objectContaining({ id: 'roadmap.java', kind: 'SKILL_BASED' }));
    expect(turn!.result?.groundingStatus).toBe('GROUNDED');
    const citationRefs = turn!.result!.blocks.flatMap(block => block.citationRefs);
    expect(new Set(citationRefs)).toEqual(new Set(turn!.result!.supportingSources.flatMap(source => source.citationRefs)));
    await page.goto(`/my-roadmaps/operator?conversation=${conversationId}`);
    await expect(page.locator('article')).toHaveCount(1);
    await expect(page.locator('article').first()).toContainText('Java');
  } finally {
    if (completed) expect((await page.request.delete(`/api/learning-companion/conversations/${conversationId}`)).status()).toBe(200);
    else console.log(JSON.stringify({ preservedConversation: conversationId, reason: 'turn did not complete; inspect without replay' }));
  }
});

test('A2 live Gemini covers owner reads, ambiguity and compare within the remaining live envelope', async ({ page }) => {
  test.skip(process.env.E2E_A2_READ_LIVE_REMAINDER !== 'true', 'Five fresh bounded READ cases; stop on the first failed or UNKNOWN turn.');
  const liveCase = process.env.E2E_A2_READ_CASE;
  expect(['AMBIGUITY', 'OWNED_DOCKER', 'PUBLIC_BACKEND', 'PUBLIC_COMPARE', 'OWNED_COMPARE']).toContain(liveCase);
  test.setTimeout(480_000);
  await login(page);
  await page.context().setExtraHTTPHeaders({ origin });
  const capabilities = (await (await page.request.get('/api/learning-companion/capabilities')).json()).data;
  expect(capabilities.enabled).toBe(true);
  const fixtures: Array<{ id: string; title: string }> = [];
  const conversations: Array<{ id: string; completed: boolean }> = [];
  let accepted = false;

  const clone = async (sourceRoadmapId: string, title: string) => {
    const previewResponse = await page.request.post('/api/my-roadmaps/preview', { data: { mode: 'CLONE', sourceRoadmapId } });
    expect(previewResponse.status()).toBe(200);
    const preview = (await previewResponse.json()).data;
    const created = await page.request.post('/api/my-roadmaps', { data: {
      commandId: randomUUID(), title, mode: 'CLONE', sourceRoadmapId,
      sourceFingerprint: preview.sourceFingerprint, proposalId: preview.proposalId,
    } });
    expect(created.status()).toBe(201);
    const { planId } = (await created.json()).data;
    fixtures.push({ id: planId, title });
    return { id: planId as string, title };
  };

  const run = async (scenario: string, text: string, expectedCandidateIds: string[], grounding = true) => {
    const conversationResponse = await page.request.post('/api/learning-companion/conversations', { data: {
      requestId: randomUUID(), consent: { accepted: true, termsVersion: capabilities.termsVersion, profileVersion: capabilities.profileVersion },
    } });
    expect(conversationResponse.status()).toBe(201);
    const { conversationId } = (await conversationResponse.json()).data;
    const conversation = { id: conversationId as string, completed: false };
    conversations.push(conversation);
    const current = (await (await page.request.get(`/api/learning-companion/conversations/${conversationId}`)).json()).data;
    const admission = await page.request.post(`/api/learning-companion/conversations/${conversationId}/turns`, { data: {
      requestId: randomUUID(), expectedRevision: current.revision, text,
    } });
    expect(admission.status()).toBe(202);
    const { turnId } = (await admission.json()).data;
    let turn: ReturnType<typeof companionTurnViewSchema.parse>;
    await expect.poll(async () => {
      const response = await page.request.get(`/api/learning-companion/conversations/${conversationId}/turns/${turnId}`);
      expect(response.status()).toBe(200);
      turn = companionTurnViewSchema.parse((await response.json()).data);
      return ['QUEUED', 'RUNNING'].includes(turn.status) ? 'PENDING' : turn.status;
    }, { timeout: 100_000, intervals: [500, 1000, 2000] }).not.toBe('PENDING');
    if (turn!.status !== 'COMPLETED') {
      console.log(JSON.stringify({ scenario, turnId, status: turn!.status, reason: turn!.reason,
        preservedConversation: conversationId, noReplay: true }));
      throw new Error(`${scenario} did not complete; preserve the request and stop the live envelope.`);
    }
    expect(turn!.result?.actionDecision?.kind).not.toBe('PREPARE_ROADMAP');
    const candidates = turn!.result?.readView?.candidates.map(candidate => candidate.id) ?? [];
    for (const id of expectedCandidateIds) expect(candidates, `${scenario} exact candidate`).toContain(id);
    expect(turn!.answerOrigin).toBe('GEMINI');
    if (grounding) {
      expect(turn!.result?.groundingStatus, `${scenario} grounded result`).toBe('GROUNDED');
      const citations = turn!.result!.blocks.flatMap(block => block.citationRefs);
      expect(citations.length).toBeGreaterThan(0);
      expect(new Set(citations)).toEqual(new Set(turn!.result!.supportingSources.flatMap(source => source.citationRefs)));
    }
    console.log(JSON.stringify({ scenario, turnId, status: turn!.status, origin: turn!.answerOrigin,
      grounding: turn!.result?.groundingStatus, candidateIds: candidates }));
    await page.goto(`/my-roadmaps/operator?conversation=${conversationId}`);
    await expect(page.locator('article')).toHaveCount(1);
    await expect(page.locator('article').first()).toBeVisible();
    await page.reload();
    await expect(page.locator('article')).toHaveCount(1);
    const reloaded = await page.request.get(`/api/learning-companion/conversations/${conversationId}/turns/${turnId}`);
    expect(reloaded.status()).toBe(200);
    const reloadedTurn = companionTurnViewSchema.parse((await reloaded.json()).data);
    expect(reloadedTurn.status).toBe('COMPLETED');
    expect(reloadedTurn.result).toEqual(turn!.result);
    conversation.completed = true;
    return turn!;
  };

  try {
    const suffix = randomUUID().slice(0, 8);
    const docker = await clone('roadmap.docker', `A2 live Docker ${suffix}`);
    const dockerCopy = await clone('roadmap.docker', `A2 live Docker copy ${suffix}`);
    const java = await clone('roadmap.java', `A2 live Java ${suffix}`);
    const baselines = new Map<string, { revision: number; document: unknown }>();
    for (const fixture of fixtures) {
      const response = await page.request.get(`/api/my-roadmaps/${fixture.id}`);
      expect(response.status()).toBe(200);
      const plan = (await response.json()).data;
      expect(plan.title).toBe(fixture.title);
      expect(plan.status).toBe('ACTIVE');
      baselines.set(fixture.id, { revision: plan.revision, document: plan.document });
    }

    if (liveCase === 'AMBIGUITY') {
      const ambiguous = await run('A2_OWNED_AMBIGUOUS_DOCKER',
        'Mở roadmap Docker cá nhân của tôi.', [docker.id, dockerCopy.id], false);
      const ambiguousText = ambiguous.result?.blocks.map(block => block.text).join('\n') ?? '';
      expect(ambiguous.result?.groundingStatus).toBe('GENERAL');
      expect(ambiguousText).toContain(docker.title);
      expect(ambiguousText).toContain(dockerCopy.title);
      }

    if (liveCase === 'OWNED_DOCKER') {
      const owned = await run('A2_OWNED_DOCKER_EXACT',
        `Mở chính xác roadmap cá nhân có tên ${docker.title} và nêu các nội dung cốt lõi.`, [docker.id]);
      expect(owned.result?.supportingSources.some(source => 'sourceId' in source && source.sourceId === docker.id)).toBe(true);
      }

    if (liveCase === 'PUBLIC_BACKEND') {
      await run('A2_PUBLIC_EXACT_BACKEND',
        'Mở chính xác roadmap công khai Backend (roadmap.backend) và tóm tắt các mục chính.', ['roadmap.backend']);
      }

    if (liveCase === 'PUBLIC_COMPARE') {
      const publicCompare = await run('A2_PUBLIC_COMPARE_JAVA_BACKEND',
        'So sánh Skill Java công khai với roadmap Backend công khai, gồm trọng tâm và thứ tự học.', ['roadmap.java', 'roadmap.backend']);
      const publicSources = publicCompare.result?.supportingSources.map(source => 'sourceId' in source ? source.sourceId : source.itemId) ?? [];
      expect(publicSources.some(id => id === 'roadmap.java' || id === 'roadmap.backend')).toBe(true);
      }

    if (liveCase === 'OWNED_COMPARE') {
      const ownerCompare = await run('A2_OWNED_COMPARE_DOCKER_JAVA',
        `So sánh hai roadmap cá nhân ${docker.title} và ${java.title}, nêu điểm giống và khác.`, [docker.id, java.id]);
      const ownerSources = ownerCompare.result?.supportingSources.filter(source => 'sourceId' in source && source.kind === 'MY_ROADMAP')
        .map(source => source.sourceId) ?? [];
      expect(new Set(ownerSources)).toEqual(new Set([docker.id, java.id]));
      }

    for (const fixture of fixtures) {
      const response = await page.request.get(`/api/my-roadmaps/${fixture.id}`);
      expect(response.status()).toBe(200);
      const after = (await response.json()).data;
      const baseline = baselines.get(fixture.id)!;
      expect(after.revision).toBe(baseline.revision);
      expect(after.document).toEqual(baseline.document);
    }
    accepted = true;
  } finally {
    for (const conversation of conversations) {
      if (conversation.completed && accepted) {
        expect((await page.request.delete(`/api/learning-companion/conversations/${conversation.id}`)).status()).toBe(200);
      } else {
        console.log(JSON.stringify({ preservedConversation: conversation.id, reason: 'turn did not complete; inspect without replay' }));
      }
    }
    for (const fixture of fixtures) {
      const response = await page.request.get(`/api/my-roadmaps/${fixture.id}`);
      expect.soft(response.status(), `cleanup read ${fixture.id}`).toBe(200);
      if (response.status() !== 200) {
        console.log(JSON.stringify({ cleanupPlanId: fixture.id, http: response.status(), cleanup: 'NOT_VERIFIED' }));
        continue;
      }
      const current = (await response.json()).data;
      if (current.status === 'ACTIVE') {
        const archived = await page.request.post(`/api/my-roadmaps/${fixture.id}/archive`, { data: {
          commandId: randomUUID(), expectedRevision: current.revision,
        } });
        expect(archived.status()).toBe(200);
      }
      const verified = await page.request.get(`/api/my-roadmaps/${fixture.id}`);
      expect(verified.status()).toBe(200);
      const archivedPlan = (await verified.json()).data;
      expect(archivedPlan.status).toBe('ARCHIVED');
      console.log(JSON.stringify({ scenario: liveCase, cleanupPlanId: fixture.id, status: archivedPlan.status, revision: archivedPlan.revision }));
    }
  }
});

type CreateCleanupTask = {
  status?: unknown;
  revision?: number;
  currentOperationId?: unknown;
  proposal?: { operationStatus?: unknown; operationId?: unknown; revision?: number; title?: unknown } | null;
  outcome?: { kind?: unknown; reason?: unknown; planId?: unknown } | null;
  harness?: { state?: unknown; availability?: unknown; dispatchCertainty?: unknown; resultStatus?: unknown } | null;
};

function canCancelCreateTask(task: CreateCleanupTask | null | undefined): boolean {
  if (!task || (task.currentOperationId !== undefined && task.currentOperationId !== null)) return false;
  if (task.status === 'UNKNOWN' || task.status === 'PARTIAL'
    || task.outcome?.kind === 'UNKNOWN' || task.outcome?.reason === 'UNKNOWN_OUTCOME'
    || task.harness?.state === 'UNKNOWN' || task.harness?.availability === 'UNKNOWN'
    || task.harness?.dispatchCertainty === 'UNKNOWN' || task.harness?.resultStatus === 'UNKNOWN'
    || task.outcome) return false;
  if (task.status === 'WAITING_INPUT') return !task.proposal;
  return task.status === 'WAITING_CONFIRMATION' && task.proposal?.operationStatus === 'DRAFT';
}

function canArchiveOwnedCreatePlan(input: {
  task?: (CreateCleanupTask & Record<string, any>) | null;
  plan?: { id?: unknown; title?: unknown; status?: unknown; revision?: unknown } | null;
  planId?: string;
  operationId?: string;
  title?: string;
  ownerReadbackVerified: boolean;
  archiveAttempted: boolean;
}): boolean {
  const { task, plan, planId, operationId, title } = input;
  return Boolean(input.ownerReadbackVerified && !input.archiveAttempted && task && plan && planId && operationId && title
    && task.status === 'COMPLETED' && task.outcome?.kind === 'COMPLETE' && task.outcome?.planId === planId
    && task.harness?.resultStatus === 'OWNER_VERIFIED' && task.proposal?.operationId === operationId
    && task.proposal?.title === title && plan.id === planId && plan.title === title && plan.status === 'ACTIVE'
    && Number.isSafeInteger(plan.revision));
}

test('A1 CREATE cleanup cancels only a test-owned unconfirmed task', () => {
  expect(canCancelCreateTask({ status: 'WAITING_INPUT' })).toBe(true);
  expect(canCancelCreateTask({ status: 'WAITING_CONFIRMATION', proposal: { operationStatus: 'DRAFT' } })).toBe(true);
  expect(canCancelCreateTask({ status: 'WAITING_CONFIRMATION', proposal: { operationStatus: 'UNKNOWN' } })).toBe(false);
  expect(canCancelCreateTask({ status: 'WAITING_INPUT', currentOperationId: 'operation-1' })).toBe(false);
  expect(canCancelCreateTask({ status: 'WAITING_CONFIRMATION', proposal: { operationStatus: 'DRAFT' }, harness: { state: 'UNKNOWN' } })).toBe(false);
  expect(canCancelCreateTask({ status: 'WAITING_CONFIRMATION', proposal: { operationStatus: 'DRAFT' }, harness: { dispatchCertainty: 'UNKNOWN' } })).toBe(false);
  expect(canCancelCreateTask({ status: 'UNKNOWN' })).toBe(false);
  expect(canCancelCreateTask({ status: 'PARTIAL', outcome: { reason: 'UNKNOWN_OUTCOME' } })).toBe(false);
  const ownerVerifiedTask = { status: 'COMPLETED', outcome: { kind: 'COMPLETE', planId: 'plan-1' },
    harness: { resultStatus: 'OWNER_VERIFIED' }, proposal: { operationId: 'operation-1', title: 'run title' } };
  const activePlan = { id: 'plan-1', title: 'run title', status: 'ACTIVE', revision: 2 };
  expect(canArchiveOwnedCreatePlan({ task: ownerVerifiedTask, plan: activePlan, planId: 'plan-1',
    operationId: 'operation-1', title: 'run title', ownerReadbackVerified: true, archiveAttempted: false })).toBe(true);
  expect(canArchiveOwnedCreatePlan({ task: ownerVerifiedTask, plan: { ...activePlan, id: 'other-plan' }, planId: 'plan-1',
    operationId: 'operation-1', title: 'run title', ownerReadbackVerified: true, archiveAttempted: false })).toBe(false);
  expect(canArchiveOwnedCreatePlan({ task: ownerVerifiedTask, plan: activePlan, planId: 'plan-1',
    operationId: 'operation-1', title: 'run title', ownerReadbackVerified: false, archiveAttempted: false })).toBe(false);
  expect(canArchiveOwnedCreatePlan({ task: ownerVerifiedTask, plan: activePlan, planId: 'plan-1',
    operationId: 'operation-1', title: 'run title', ownerReadbackVerified: true, archiveAttempted: true })).toBe(false);
});

test(process.env.E2E_A3_CREATE_LIVE === 'true'
  ? 'A3 verified CREATE through approved provider'
  : 'A0 fresh Gemini goal creates one owner-confirmed roadmap with readback', async ({ page }) => {
  test.skip(process.env.E2E_A0_CREATE_LIVE !== 'true' && process.env.E2E_A3_CREATE_LIVE !== 'true',
    'One explicitly authorized fresh CREATE run; never retry an UNKNOWN request.');
  test.setTimeout(360_000);
  const goal = 'Tạo lộ trình Kho Dữ liệu (Data Warehousing) từ mô hình dữ liệu đến ETL và SQL, dựa trên Skill công khai phù hợp. Chỉ chuẩn bị bản xem trước, chưa lưu.';
  let conversationId: string | undefined;
  let taskId: string | undefined;
  let planId: string | undefined;
  let expectedPlanTitle: string | undefined;
  let expectedOperationId: string | undefined;
  let ownerPlanReadbackVerified = false;
  let archiveCommandId: string | undefined;
  let archiveAttempted = false;
  let committed = false;
  let task: any;
  await login(page);
  await page.context().setExtraHTTPHeaders({ origin });
  const companionCapabilities = (await (await page.request.get('/api/learning-companion/capabilities')).json()).data;
  const operatorCapabilities = (await (await page.request.get('/api/learning-operator/capabilities')).json()).data;
  expect(companionCapabilities).toMatchObject({ enabled: true, mode: 'READ_ONLY', developmentPreview: false });
  expect(companionCapabilities.termsVersion).toMatch(/\S/u);
  expect(companionCapabilities.profileVersion).toMatch(/\S/u);
  expect(operatorCapabilities).toMatchObject({ enabled: true, providerEnabled: true, allowApply: true,
    provider: 'gemini', model: 'gemini-3.5-flash-lite', termsVersion: 'gemini-terms-v1',
    policyVersion: 'part2-development-fixture-v1', executionMode: 'OPERATOR' });
  const learningPreflight = await page.request.get('/api/my-roadmaps?page=1&pageSize=1');
  expect(learningPreflight.status()).toBe(200);
  expect(Array.isArray((await learningPreflight.json()).data.entries)).toBe(true);
  const coursePreflight = await page.request.get('http://localhost:8000/course/api/public/roadmaps');
  expect(coursePreflight.status()).toBe(200);
  expect(Array.isArray((await coursePreflight.json()).data.dataset.roadmaps)).toBe(true);
  console.log(JSON.stringify({ evidence: 'A1_CREATE_READ_DEPENDENCY_PREFLIGHT', auth: 'READY', learning: 'READY', course: 'READY' }));
  let companionConsentBound = false;
  await page.route('**/api/learning-companion/conversations', async route => {
    const request = route.request();
    if (request.method() === 'POST') {
      const body = request.postDataJSON() as { consent?: { accepted: boolean; termsVersion: string; profileVersion: string } };
      expect(body.consent).toEqual({ accepted: true, termsVersion: companionCapabilities.termsVersion,
        profileVersion: companionCapabilities.profileVersion });
      companionConsentBound = true;
    }
    await route.continue();
  });
  console.log(JSON.stringify({ evidence: 'A1_FRESH_CREATE_PROFILE_LOADED', model: operatorCapabilities.model,
    profileVersion: operatorCapabilities.profileVersion, termsVersion: operatorCapabilities.termsVersion,
    companionProfileVersion: companionCapabilities.profileVersion, companionTermsVersion: companionCapabilities.termsVersion }));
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
    await expect(consent).toContainText('dịch vụ AI bên ngoài');
    await page.getByRole('button', { name: 'Đồng ý và tiếp tục', exact: true }).click();
    const admitted = await admission;
    expect(companionConsentBound).toBe(true);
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
    const createGoal = decision && 'goal' in decision ? decision.goal : undefined;
    if (!decision || decision.kind !== 'PREPARE_ROADMAP' || decision.destination.kind !== 'CREATE' || typeof createGoal !== 'string') {
      throw new Error('Fresh intent did not produce a CREATE preparation decision.');
    }
    const intentArticle = page.locator('article').filter({ hasText: goal }).last();
    await intentArticle.getByRole('button', { name: 'Chuẩn bị bản xem trước', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Mục tiêu học tập của bạn:').fill(createGoal);
    await dialog.locator('input[type="checkbox"]').nth(0).check();
    await dialog.locator('input[type="checkbox"]').nth(1).check();
    const actionAdmission = page.waitForResponse(response => response.url().endsWith(`/api/learning-companion/conversations/${conversationId}/actions/roadmap`)
      && response.request().method() === 'POST');
    await dialog.getByRole('button', { name: 'Bắt đầu chuẩn bị', exact: true }).click();
    const action = await actionAdmission;
    expect(action.status()).toBe(202);
    const actionBody = action.request().postDataJSON() as { requestId: string; goal: string;
      operatorConsent: { accepted: boolean; profileVersion: string; termsVersion: string } };
    expect(actionBody.operatorConsent).toEqual({ accepted: true, profileVersion: operatorCapabilities.profileVersion,
      termsVersion: operatorCapabilities.termsVersion });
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
    await expect.poll(async () => { task = await getTask(); return terminal.includes(task.status) ? task.status : 'PENDING'; },
      { timeout: 150_000, intervals: [300, 600, 1000] }).not.toBe('PENDING');
    if (task.status === 'WAITING_INPUT' && task.counters.decisions < 7) {
      const clarification = 'Ưu tiên Skill Kho Dữ liệu công khai và các mục liên quan đến mô hình dữ liệu, ETL và SQL trong catalog.';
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
    if (process.env.E2E_A3_CREATE_LIVE === 'true') {
      expect(task.pendingAction).toMatchObject({ version: 1, lane: 'OPERATOR', operation: 'CREATE', taskId });
    }
    expect(task.counters.tools).toBeLessThanOrEqual(12);
    expect(task.proposal).toMatchObject({ operationStatus: 'DRAFT' });
    expect(task.proposal.skillRoadmapIds.length).toBeGreaterThan(0);
    expectedPlanTitle = task.proposal.title;
    expectedOperationId = task.proposal.operationId;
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
    const proposalTitle = expectedPlanTitle!;
    const beforeConfirm = await page.request.get(`/api/my-roadmaps?status=ACTIVE&pageSize=50&search=${encodeURIComponent(proposalTitle)}`);
    expect(beforeConfirm.status()).toBe(200);
    expect(((await beforeConfirm.json()).data.entries as unknown[])).toHaveLength(0);
    await expect(page.getByRole('button', { name: 'Xác nhận và lưu lộ trình', exact: true })).toBeEnabled();
    const confirmation = page.waitForResponse(response => response.url().endsWith(`/api/learning-operator/tasks/${taskId}/confirm`)
      && response.request().method() === 'POST');
    await page.getByRole('button', { name: 'Xác nhận và lưu lộ trình', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: /Xác nhận/ }).click();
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
    expect(task.harness).toMatchObject({ resultStatus: 'OWNER_VERIFIED' });
    planId = task.outcome.planId;
    expect(planId).toMatch(/^[0-9a-f-]{36}$/iu);
    const ownerReadback = await page.request.get(`/api/my-roadmaps/${encodeURIComponent(planId!)}`);
    expect(ownerReadback.status()).toBe(200);
    const ownerPlan = (await ownerReadback.json()).data;
    ownerPlanReadbackVerified = ownerPlan?.id === planId && ownerPlan?.status === 'ACTIVE' && ownerPlan?.title === expectedPlanTitle;
    expect(ownerPlan).toMatchObject({ id: planId, status: 'ACTIVE', title: proposalTitle });
    expect(ownerPlanReadbackVerified).toBe(true);
    const committedSearch = await page.request.get(`/api/my-roadmaps?status=ACTIVE&pageSize=50&search=${encodeURIComponent(proposalTitle)}`);
    expect(((await committedSearch.json()).data.entries as { id: string }[]).filter(row => row.id === planId)).toHaveLength(1);
    await page.reload();
    const reloadedTask = await getTask();
    expect(reloadedTask).toMatchObject({ status: 'COMPLETED', outcome: { kind: 'COMPLETE', planId } });
    expect(reloadedTask.harness).toMatchObject({ resultStatus: 'OWNER_VERIFIED' });
    if (process.env.E2E_A3_CREATE_LIVE === 'true') {
      expect(reloadedTask.pendingAction).toMatchObject({ version: 1, lane: 'OPERATOR', operation: 'CREATE', taskId });
      expect(reloadedTask.pendingAction.verification).toBeDefined();
    }
    const reloadedPlan = await page.request.get(`/api/my-roadmaps/${encodeURIComponent(planId!)}`);
    expect((await reloadedPlan.json()).data).toMatchObject({ id: planId, status: 'ACTIVE', title: proposalTitle });
    console.log(JSON.stringify({ evidence: 'A1_FRESH_CREATE_LIVE', model: operatorCapabilities.model,
      profileVersion: operatorCapabilities.profileVersion, termsVersion: operatorCapabilities.termsVersion,
      turnRequestId, conversationId, intentTurnId: accepted.turnId,
      actionRequestId: actionBody.requestId, taskId, decisionCount: task.counters.decisions, toolCount: task.counters.tools,
      status: task.status, outcome: task.outcome.kind, planId, revision: task.outcome.currentRevision,
      reservedUsdMicros: task.budget.reservedUsdMicros, actualUsdMicros: task.budget.actualUsdMicros }));
    archiveCommandId = randomUUID();
    archiveAttempted = true;
    const archived = await page.request.post(`/api/my-roadmaps/${encodeURIComponent(planId!)}/archive`, { headers: { Origin: origin }, data: {
      commandId: archiveCommandId, expectedRevision: task.outcome.currentRevision,
    } });
    expect(archived.status()).toBe(200);
    expect((await (await page.request.get(`/api/my-roadmaps/${encodeURIComponent(planId!)}`)).json()).data.status).toBe('ARCHIVED');
    committed = true;
  } finally {
    if (taskId) {
      let current: CreateCleanupTask & Record<string, any> | undefined;
      let taskRead = 'UNAVAILABLE';
      try {
        const response = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
        if (response.ok()) {
          current = (await response.json()).data;
          taskRead = 'READ';
        } else taskRead = `HTTP_${response.status()}`;
      } catch {
        taskRead = 'ERROR';
      }
      console.log(JSON.stringify({ evidence: 'A1_CREATE_PRE_CLEANUP', taskId, taskRead,
        status: current?.status, revision: current?.revision, decisions: current?.counters?.decisions,
        tools: current?.counters?.tools, operationId: current?.proposal?.operationId,
        proposalRevision: current?.proposal?.revision, operationStatus: current?.proposal?.operationStatus,
        outcomeKind: current?.outcome?.kind, resultStatus: current?.harness?.resultStatus,
        planId, cleanup: committed ? 'NOT_REQUIRED' : canCancelCreateTask(current) ? 'CANCEL_SAFE_UNCONFIRMED' : 'SKIP_UNSAFE_OR_UNKNOWN' }));
      if (!committed && canCancelCreateTask(current)) {
        let cancelStatus: number | string = 'ERROR';
        try {
          const cancel = await page.request.post(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}/cancel`, { data: {
            requestId: randomUUID(), expectedTaskRevision: current.revision,
          } });
          cancelStatus = cancel.status();
        } catch { /* Keep the pre-cleanup snapshot and exact task ID for diagnosis. */ }
        let afterStatus: unknown;
        try {
          const after = await page.request.get(`/api/learning-operator/tasks/${encodeURIComponent(taskId)}`);
          if (after.ok()) afterStatus = (await after.json()).data?.status;
        } catch { /* Do not retry a possibly accepted cancellation. */ }
        console.log(JSON.stringify({ evidence: 'A1_CREATE_CLEANUP_RESULT', taskId, action: 'CANCEL', cancelStatus, afterStatus }));
      }
      const taskOwnerReceiptMatches = current?.status === 'COMPLETED' && current?.outcome?.kind === 'COMPLETE'
        && current?.outcome?.planId === planId && current?.harness?.resultStatus === 'OWNER_VERIFIED'
        && current?.proposal?.operationId === expectedOperationId && current?.proposal?.title === expectedPlanTitle;
      if (!committed && planId) {
        let plan: any;
        let planRead = 'UNAVAILABLE';
        try {
          const response = await page.request.get(`/api/my-roadmaps/${encodeURIComponent(planId)}`);
          if (response.ok()) {
            plan = (await response.json()).data;
            planRead = 'READ';
          } else planRead = `HTTP_${response.status()}`;
        } catch {
          planRead = 'ERROR';
        }
        const exactPlanIdentityMatches = ownerPlanReadbackVerified && taskOwnerReceiptMatches
          && planRead === 'READ' && plan?.id === planId && plan?.title === expectedPlanTitle;
        let archiveCleanup = plan?.status === 'ARCHIVED' && exactPlanIdentityMatches ? 'ALREADY_ARCHIVED'
          : plan?.status === 'ACTIVE' && exactPlanIdentityMatches ? 'NO_MUTATION' : 'SKIP_OWNERSHIP_NOT_VERIFIED';
        const canArchive = canArchiveOwnedCreatePlan({ task: current, plan, planId, operationId: expectedOperationId,
          title: expectedPlanTitle, ownerReadbackVerified: ownerPlanReadbackVerified, archiveAttempted });
        if (canArchive) {
          archiveCommandId = randomUUID();
          archiveAttempted = true;
          try {
            const response = await page.request.post(`/api/my-roadmaps/${encodeURIComponent(planId)}/archive`, { headers: { Origin: origin }, data: {
              commandId: archiveCommandId, expectedRevision: plan.revision,
            } });
            archiveCleanup = `ARCHIVE_HTTP_${response.status()}`;
          } catch {
            archiveCleanup = 'ARCHIVE_OUTCOME_UNKNOWN';
          }
        } else if (plan?.status === 'ACTIVE' && exactPlanIdentityMatches && archiveAttempted) archiveCleanup = 'SKIP_PRIOR_ARCHIVE_ATTEMPT';
        else if (plan?.status === 'ACTIVE' && exactPlanIdentityMatches && !Number.isSafeInteger(plan.revision)) archiveCleanup = 'SKIP_INVALID_REVISION';
        let planAfterStatus: unknown;
        if (archiveCleanup.startsWith('ARCHIVE_HTTP_200')) {
          try {
            const after = await page.request.get(`/api/my-roadmaps/${encodeURIComponent(planId)}`);
            if (after.ok()) planAfterStatus = (await after.json()).data?.status;
          } catch { /* The exact plan ID and archive response remain in the cleanup record. */ }
        }
        console.log(JSON.stringify({ evidence: 'A1_CREATE_PLAN_CLEANUP_RESULT', taskId, planId, planRead,
          planStatus: plan?.status, planRevision: plan?.revision, titleMatches: plan?.title === expectedPlanTitle,
          taskOwnerReceiptMatches, action: archiveCleanup, planAfterStatus }));
      }
    }
  }
});

test('Companion safe-off keeps manual learning available and sends no turn', async ({ page }) => {
  test.skip(scripted || live, 'This check requires the default disabled development process.');
  let mutations = 0;
  page.on('request', request => { if (request.url().includes('/api/learning-companion/conversations') && request.method() !== 'GET') mutations++; });
  await login(page);
  const capabilities = await page.request.get('/api/learning-companion/capabilities');
  expect(capabilities.status()).toBe(200);
  expect((await capabilities.json()).data).toMatchObject({ availabilityState: 'SAFE_OFF', enabled: false });
  await expect(page.locator('#workspace-composer')).toBeVisible();
  const send = page.getByRole('button', { name: 'Gửi', exact: true });
  await expect(send).toBeDisabled();
  await expect(send).toHaveAttribute('aria-describedby', 'agent-composer-status');
  await expect(page.getByRole('link', { name: 'Khám phá catalog Skill', exact: true })).toHaveAttribute('href', '/roadmaps');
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
    await expect(consent).toContainText('NexEdu dùng câu hỏi và mục tiêu học tập');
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
  await expect(selected).toContainText('Chỉ dùng trong NexEdu; chưa gửi nội dung nguồn cho AI.');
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

test('authenticated read-only context resolution separates public and owned ITEM sources', async ({ page }) => {
  test.setTimeout(90_000);
  await login(page);
  let conversationPosts = 0;
  let turnPosts = 0;
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (path.endsWith('/api/learning-companion/conversations') && request.method() === 'POST') conversationPosts++;
    if (/\/api\/learning-companion\/conversations\/[^/]+\/turns$/u.test(path) && request.method() === 'POST') turnPosts++;
  });

  const catalogResponse = await page.request.get('http://localhost:8000/course/api/public/roadmaps');
  expect(catalogResponse.status()).toBe(200);
  const catalog = (await catalogResponse.json()).data.dataset;
  const publicRoadmap = catalog.roadmaps.find((roadmap: { status: string; placements: unknown[] }) =>
    ['PREVIEW', 'SUPPORTED'].includes(roadmap.status) && roadmap.placements.length > 0);
  expect(publicRoadmap).toBeTruthy();
  const publicItemId = publicRoadmap.placements[0].itemId as string;
  const headers = { Origin: origin };
  const publicResolve = await page.request.post('/api/learning-companion/contexts/resolve', {
    headers, data: { refs: [{ kind: 'ITEM', id: publicItemId }] },
  });
  expect(publicResolve.status()).toBe(200);
  const publicContext = (await publicResolve.json()).data;
  expect(publicContext).toMatchObject({ rejected: [], contexts: [{ ref: { kind: 'ITEM', id: publicItemId }, providerDisposition: 'ELIGIBLE' }] });

  const roadmapList = await page.request.get('/api/my-roadmaps?status=ACTIVE&page=1&pageSize=50', { headers });
  expect(roadmapList.status()).toBe(200);
  const entries = (await roadmapList.json()).data.entries as Array<{ id: string }>;
  let ownedRef: { kind: 'ITEM'; id: string; roadmapId: string } | undefined;
  for (const entry of entries) {
    const detailResponse = await page.request.get(`/api/my-roadmaps/${encodeURIComponent(entry.id)}`, { headers });
    expect(detailResponse.status()).toBe(200);
    const detail = (await detailResponse.json()).data;
    const placement = detail.document?.placements?.find((row: any) => row.ref?.kind === 'CANONICAL'
      && typeof row.ref.itemId === 'string');
    if (placement) {
      ownedRef = { kind: 'ITEM', id: placement.ref.itemId, roadmapId: entry.id };
      break;
    }
  }
  if (!ownedRef) {
    test.skip(true, 'read-only owner check needs an existing ACTIVE Student roadmap with a canonical item');
    return;
  }
  const ownedResolve = await page.request.post('/api/learning-companion/contexts/resolve', { headers, data: { refs: [ownedRef] } });
  expect(ownedResolve.status()).toBe(200);
  const ownedContext = (await ownedResolve.json()).data;
  expect(ownedContext).toMatchObject({ rejected: [], contexts: [{ ref: ownedRef, providerDisposition: 'LOCAL_ONLY' }] });
  expect(ownedContext.contexts[0]).not.toHaveProperty('passages');
  expect(conversationPosts).toBe(0);
  expect(turnPosts).toBe(0);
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
  const agentV1 = process.env.E2E_AGENT_V1_COMPANION === 'true';
  const followUpConversation = agentV1 ? process.env.E2E_AGENT_V1_FOLLOWUP_CONVERSATION : undefined;
  const cases = followUpConversation ? allCases.filter(scenario => scenario.id === 'FOLLOW_UP')
    : agentV1 ? allCases.filter(scenario => ['SQL', 'FOLLOW_UP'].includes(scenario.id))
    : process.env.E2E_COMPANION_LIVE_REMAINING === 'true'
    ? allCases.filter(scenario => ['SQL', 'FOLLOW_UP', 'NO_SOURCE', 'CODE'].includes(scenario.id)) : allCases;
  let needsConsent = true;
  try {
    await login(page);
    const capabilityResponse = await page.request.get('/api/learning-companion/capabilities');
    const capability = (await capabilityResponse.json()).data;
    expect(capability).toMatchObject({ enabled: true, mode: 'READ_ONLY', developmentPreview: false });
    if (followUpConversation) {
      expect(followUpConversation).toMatch(/^[0-9a-f-]{36}$/iu);
      await page.goto(`/my-roadmaps/operator?conversation=${encodeURIComponent(followUpConversation)}`);
      await expect(page.locator('article').first()).toContainText('UNION');
    }
    await expect(page.getByText('Bản minh họa development:', { exact: false })).toHaveCount(0);
    const composer = page.getByRole('textbox', { name: 'Câu hỏi về công nghệ' });
    for (const [index, scenario] of cases.entries()) {
      await composer.fill(scenario.text);
      const admitted = page.waitForResponse(response => /\/api\/learning-companion\/conversations\/[^/]+\/turns$/.test(new URL(response.url()).pathname) && response.request().method() === 'POST');
      await page.getByRole('button', { name: 'Gửi', exact: true }).click();
      if (needsConsent) {
        const consent = page.getByRole('dialog', { name: 'Bắt đầu trò chuyện với NexEdu AI' });
        await expect(consent).toContainText('dịch vụ AI bên ngoài');
        await page.getByRole('button', { name: 'Đồng ý và tiếp tục', exact: true }).click();
        needsConsent = false;
      }
      const ack = await admitted;
      expect(ack.status(), `${scenario.id}: admission must succeed without changing quota`).toBe(202);
      const accepted = (await ack.json()).data;
      conversationId = accepted.conversationId;
      if (followUpConversation) expect(conversationId).toBe(followUpConversation);
      let turn: ReturnType<typeof companionTurnViewSchema.parse> | undefined;
      const started = Date.now();
      await expect.poll(async () => {
        const response = await page.request.get(`/api/learning-companion/conversations/${conversationId}/turns/${accepted.turnId}`);
        expect(response.status()).toBe(200);
        turn = companionTurnViewSchema.parse((await response.json()).data);
        return ['QUEUED', 'RUNNING'].includes(turn.status) ? 'PENDING' : turn.status;
      }, { timeout: 90_000, intervals: [500, 1000, 2000] }).not.toBe('PENDING');
      console.log(JSON.stringify({ scenario: scenario.id, turnId: accepted.turnId, status: turn?.status, reason: turn?.reason,
        origin: turn?.answerOrigin, grounding: turn?.result?.groundingStatus, supporting: turn?.result?.supportingSources.length,
        related: turn?.result?.relatedResources.length, observedMs: Date.now() - started }));
      expect(turn?.status, `${scenario.id}: terminal failures are recorded, never automatically resent`).toBe('COMPLETED');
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
      await expect(page.locator('article').last().getByText('NexEdu AI', { exact: true })).toBeVisible();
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
    if (conversationId && !agentV1) {
      const response = await page.request.delete(`/api/learning-companion/conversations/${conversationId}`, { headers: { Origin: origin } }).catch(() => undefined);
      console.log(JSON.stringify({ cleanupConversation: conversationId, deleted: response?.ok() ?? false }));
    }
    if (conversationId && agentV1) console.log(JSON.stringify({ agentV1Conversation: conversationId }));
  }
});





const a5Operations = ['REMOVE_PLACEMENTS', 'RENAME_TITLE', 'REORDER_PLACEMENTS'] as const;
for (const operation of a5Operations) {
  test(`A5 approved ${operation} exact owner scope`, async ({ page }) => {
    test.skip(process.env.E2E_A5_OWNER !== 'true', 'Explicit guarded Development edit acceptance; zero provider decisions.');
    test.setTimeout(180_000);
    await login(page);
    await page.context().setExtraHTTPHeaders({ origin });
    const runId = randomUUID().slice(0, 8);
    const assisted = operation === 'RENAME_TITLE' && process.env.E2E_A5_ASSISTED_RENAME === 'true';
    const plans: string[] = [];
    let taskId: string | undefined;
    const readPlan = async (id: string) => {
      const response = await page.request.get(`/api/my-roadmaps/${id}`);
      expect(response.status()).toBe(200);
      return (await response.json()).data;
    };
    const readTask = async () => {
      const response = await page.request.get(`/api/learning-operator/tasks/${taskId}`);
      expect(response.status()).toBe(200);
      return (await response.json()).data;
    };
    try {
      const catalogResponse = await page.request.get('http://localhost:8000/course/api/public/roadmaps');
      expect(catalogResponse.status()).toBe(200);
      const catalog = (await catalogResponse.json()).data.dataset;
      const docker = catalog.items.find((item: { id: string }) => item.id === 'docker');
      const dockerCompose = catalog.items.find((item: { id: string }) => item.id === 'docker-compose-orchestration');
      const other = catalog.items.find((item: { id: string }) => item.id !== docker?.id && item.id !== dockerCompose?.id);
      expect(docker && dockerCompose && other).toBeTruthy();
      for (const suffix of ['Java Backend', 'untouched sibling']) {
        const created = await page.request.post('/api/my-roadmaps', { data: {
          commandId: randomUUID(), title: `A5 development ${runId} ${suffix}`, mode: 'BLANK',
        } });
        expect(created.status()).toBe(201);
        plans.push((await created.json()).data.planId);
        const plan = await readPlan(plans.at(-1)!);
        const document = structuredClone(plan.document);
        document.placements = [docker, dockerCompose, other].map((item, order) => ({
          id: `canonical.${item.id}`, ref: { kind: 'CANONICAL', itemId: item.id },
          groupId: document.groups[0].id, order, importance: 'REQUIRED', context: '',
        }));
        const saved = await page.request.put(`/api/my-roadmaps/${plan.id}`, { data: {
          commandId: randomUUID(), expectedRevision: plan.revision, title: plan.title, document,
        } });
        expect(saved.status()).toBe(200);
      }
      const before = await readPlan(plans[0]!);
      const sibling = await readPlan(plans[1]!);
      const progressBefore = (await (await page.request.get(`/api/my-roadmaps/${before.id}/progress`)).json()).data;
      expect(progressBefore.progressRevision).toEqual(expect.any(Number));
      await page.goto('/my-roadmaps/operator?view=tasks');
      await page.getByRole('button', { name: 'Chỉnh sửa My Roadmap', exact: true }).click();
      await page.locator('#operator-edit-plan').selectOption(before.id);
      await page.locator('#operator-edit-mode').selectOption(operation);
      if (assisted) {
        await page.locator('#operator-edit-assisted').check();
        await page.locator('#operator-edit-goal').fill(`Đổi tên My Roadmap đã chọn thành chính xác "A5 development ${runId} renamed". Chỉ chuẩn bị đề xuất đổi tên, giữ nguyên mọi mục và chờ tôi xác nhận.`);
      }
      if (operation === 'REMOVE_PLACEMENTS') {
        await page.getByRole('group', { name: 'Chọn chính xác mục cần xóa (tối đa 20)' })
          .getByRole('checkbox', { name: /^Docker ·/u }).check();
      } else if (operation === 'RENAME_TITLE' && !assisted) {
        await page.getByLabel('Tên My Roadmap mới', { exact: true }).fill(`A5 development ${runId} renamed`);
      } else if (operation === 'REORDER_PLACEMENTS') {
        await page.getByRole('list', { name: 'Thứ tự mục trong nhóm' }).getByRole('button', { name: / xuống$/u }).first().click();
      }
      await page.getByRole('checkbox', { name: assisted
        ? /Tôi đồng ý dùng mô tả và tên mục trong My Roadmap đã chọn/u
        : /Tôi đồng ý với điều khoản hiện hành và xác nhận thao tác/u }).check();
      const admissionResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/api/learning-operator/tasks'
        && response.request().method() === 'POST');
      await page.getByRole('button', { name: assisted ? 'Nhờ trợ lý chuẩn bị xem trước' : 'Chuẩn bị bản xem trước', exact: true }).click();
      const admission = await admissionResponse;
      expect(admission.status()).toBe(202);
      taskId = (await admission.json()).data.taskId;
      console.log(JSON.stringify({ evidence: 'A5_ADMITTED', operation, assisted, taskId, planIds: plans }));
      await expect.poll(async () => (await readTask()).status, { timeout: assisted ? 90_000 : 30_000 }).not.toMatch(/QUEUED|RUNNING/u);
      const prepared = await readTask();
      expect(prepared.status).toBe('WAITING_CONFIRMATION');
      expect(prepared.proposal.edit).toMatchObject({ planId: before.id, revision: before.revision, operation: { kind: operation } });
      expect((await readPlan(before.id)).revision).toBe(before.revision);
      const labels = {
        REMOVE_PLACEMENTS: 'Xác nhận xóa mục khỏi My Roadmap',
        RENAME_TITLE: 'Xác nhận đổi tên My Roadmap',
        REORDER_PLACEMENTS: 'Xác nhận sắp xếp lại mục',
      };
      await expect(page.getByRole('button', { name: labels[operation], exact: true })).toBeVisible({ timeout: 15_000 });
      await expect(page.getByRole('button', { name: labels[operation], exact: true })).toBeEnabled({ timeout: 10_000 });
      const confirmationResponse = page.waitForResponse(response => new URL(response.url()).pathname === `/api/learning-operator/tasks/${taskId}/confirm`
        && response.request().method() === 'POST');
      await page.getByRole('button', { name: labels[operation], exact: true }).click();
      const confirmation = await confirmationResponse;
      expect(confirmation.status()).toBe(202);
      const confirmationBody = confirmation.request().postDataJSON();
      expect(confirmationBody).toMatchObject({ operationId: prepared.proposal.operationId, proposalRevision: prepared.proposal.revision,
        recipeHash: prepared.proposal.recipeHash, effectiveHash: prepared.proposal.effectiveHash });
      await expect.poll(async () => (await readTask()).status, { timeout: 30_000 }).toBe('COMPLETED');
      const completed = await readTask();
      expect(completed.outcome).toMatchObject({ kind: 'COMPLETE', planId: before.id });
      if (assisted) expect(completed.counters.decisions).toBeGreaterThan(0);
      else expect(completed.counters.decisions).toBe(0);
      await expect(page.getByText('Đã cập nhật và kiểm tra My Roadmap.', { exact: true })).toBeVisible();
      const after = await readPlan(before.id);
      expect(after.revision).toBe(before.revision + 1);
      if (operation === 'REMOVE_PLACEMENTS') {
        expect(after.document.placements.map((row: { id: string }) => row.id)).toEqual(['canonical.docker-compose-orchestration', `canonical.${other.id}`]);
      } else if (operation === 'RENAME_TITLE') {
        expect(after.title).toBe(`A5 development ${runId} renamed`);
        expect(after.document).toEqual(before.document);
      } else {
        expect([...after.document.placements].sort((a, b) => a.order - b.order).map(row => row.id))
          .toEqual(['canonical.docker-compose-orchestration', 'canonical.docker', `canonical.${other.id}`]);
      }
      expect(await readPlan(sibling.id)).toEqual(sibling);
      const progressAfter = (await (await page.request.get(`/api/my-roadmaps/${before.id}/progress`)).json()).data;
      expect(progressAfter.progressRevision).toBe(progressBefore.progressRevision);
      expect((await page.request.post(`/api/learning-operator/tasks/${taskId}/confirm`, { data: confirmationBody })).status()).toBe(202);
      expect((await readPlan(before.id)).revision).toBe(after.revision);
      await page.reload();
      expect((await readTask()).outcome.kind).toBe('COMPLETE');
      console.log(JSON.stringify({ evidence: assisted ? 'A5_WEB_KONG_GEMINI_OWNER' : 'A5_WEB_KONG_AI_OWNER_NO_PROVIDER', operation, taskId, planId: before.id,
        revision: after.revision, decisions: completed.counters.decisions }));
    } finally {
      test.setTimeout(test.info().timeout + 30_000);
      let safeToArchive = true;
      if (taskId) {
        const current = await readTask();
        if (['QUEUED', 'RUNNING', 'WAITING_INPUT', 'WAITING_CONFIRMATION'].includes(current.status)) {
          const cancelled = await page.request.post(`/api/learning-operator/tasks/${taskId}/cancel`, { data: {
            requestId: randomUUID(), expectedTaskRevision: current.revision,
          } });
          expect(cancelled.status()).toBe(202);
        } else if (['UNKNOWN', 'APPLIED_UNVERIFIED', 'INTEGRITY_FAILURE'].includes(current.outcome?.kind)
          || ['APPLY_QUEUED', 'VERIFYING', 'UNKNOWN', 'PARTIAL', 'FAILED'].includes(current.status)) {
          safeToArchive = false;
          console.log(JSON.stringify({ evidence: 'A5_UNCERTAIN_FIXTURE_RETAINED', taskId, planIds: plans }));
        }
      }
      if (safeToArchive) for (const id of plans) {
        const current = await readPlan(id);
        expect(current.title).toContain(`A5 development ${runId}`);
        if (current.status === 'ACTIVE') expect((await page.request.post(`/api/my-roadmaps/${id}/archive`, { data: {
          commandId: randomUUID(), expectedRevision: current.revision,
        } })).status()).toBe(200);
      }
    }
  });
}

test('A5 edit form hides prior account data on a synthetic identity conflict', async ({ page }) => {
  test.skip(process.env.E2E_A5_UI_AUTH !== 'true', 'UI-only synthetic identity transport; no provider or Owner mutation evidence.');
  test.setTimeout(90_000);
  const planId = '55555555-5555-4555-8555-555555555555';
  let listReads = 0;
  let detailReads = 0;
  await page.route('**/api/learning-operator/capabilities', route => route.fulfill({ json: { success: true, code: 200, message: 'Synthetic UI capability',
    data: { enabled: true, allowApply: true, providerEnabled: true, provider: 'GEMINI', model: 'synthetic',
      profileVersion: 'synthetic-v1', policyVersion: 'synthetic-v1', termsVersion: 'synthetic-v1', disclosure: null,
      executionMode: 'development', bounds: { skills: 3, calls: 8, tools: 12, activeMs: 120000 } }, trace_id: '' } }));
  await page.route('**/api/my-roadmaps**', route => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/api/my-roadmaps') listReads++; else detailReads++;
    return path === '/api/my-roadmaps' ? route.fulfill({ json: { success: true, code: 200, message: 'Synthetic UI list', data: {
      entries: [{ id: planId, title: 'Synthetic prior-account roadmap', status: 'ACTIVE', revision: 1 }],
      page: 1, pageSize: 50, total: 1,
    }, trace_id: '' } }) : route.fulfill({ status: 409, json: {
      success: false, code: 409, message: 'Phiên đăng nhập đã thay đổi.', data: null, trace_id: '',
    } });
  });
  await login(page);
  await page.goto('/my-roadmaps/operator?view=tasks');
  await page.getByRole('button', { name: 'Chỉnh sửa My Roadmap', exact: true }).click();
  const plans = page.locator('#operator-edit-plan');
  await expect(plans).toContainText('Synthetic prior-account roadmap').catch(async () => {
    throw new Error(JSON.stringify({ listReads, detailReads, form: await page.getByText('Chuẩn bị thao tác trên My Roadmap', { exact: true }).count(),
      listError: await page.getByText('Không tải được danh sách My Roadmap. Hãy thử tải lại.', { exact: true }).count() }));
  });
  await plans.selectOption(planId);
  await expect(page.getByRole('heading', { name: 'Phiên đăng nhập đã thay đổi', exact: true })).toBeVisible();
  await expect(page.getByText('Synthetic prior-account roadmap', { exact: false })).toHaveCount(0);
});

test('A4 READ discovery and comparison select Data Engineering into a confirmed native CLONE', async ({ page }) => {
  test.skip(process.env.E2E_A4_COMPOSED_CLONE !== 'true', 'Authorized bounded Development journey only; set E2E_A4_RETAIN_CONVERSATION=true for post-run review; never replay UNKNOWN requests.');
  test.setTimeout(240_000);
  const evidencePrefix = join(process.cwd(), 'docs', 'ai-agent', 'evidence', 'agent-v1-final', `2026-11-06-a4-${randomUUID().slice(0, 8)}`);
  const evidenceFiles: string[] = [];
  const capture = async (stage: string, target: Locator) => {
    const path = `${evidencePrefix}-${stage}.png`;
    await target.screenshot({ path });
    evidenceFiles.push(path);
  };
  let selectedOriginTurnId: string | undefined;
  let planId: string | undefined;
  let proposalId: string | undefined;
  let title: string | undefined;
  let cloneVerified = false;
  let cloneArchived = false;
  const readTurnIds: string[] = [];
  let completedRead: ReturnType<typeof companionTurnViewSchema.parse> | undefined;
  let turnPosts = 0;
  let selectionPosts = 0;
  let previewPosts = 0;
  let ownerCommits = 0;
  const traceIds: string[] = [];
  page.on('request', request => {
    const path = new URL(request.url()).pathname;
    if (request.method() === 'POST' && /\/conversations\/[^/]+\/turns$/.test(path)) turnPosts++;
    if (request.method() === 'POST' && /\/conversations\/[^/]+\/actions\/roadmap$/.test(path)) selectionPosts++;
    if (request.method() === 'POST' && path === '/api/my-roadmaps/preview') previewPosts++;
    if (request.method() === 'POST' && path === '/api/my-roadmaps') ownerCommits++;
  });
  await login(page);
  await page.context().setExtraHTTPHeaders({ origin });
  const capabilitiesResponse = await page.request.get('/api/learning-companion/capabilities');
  expect(capabilitiesResponse.status()).toBe(200);
  const capabilities = (await capabilitiesResponse.json()).data;
  expect(capabilities).toMatchObject({ enabled: true, mode: 'READ_ONLY', developmentPreview: false });
  const conversationResponse = await page.request.post('/api/learning-companion/conversations', { data: {
    requestId: randomUUID(), consent: { accepted: true, termsVersion: capabilities.termsVersion, profileVersion: capabilities.profileVersion },
  } });
  expect(conversationResponse.status()).toBe(201);
  const conversationEnvelope = await conversationResponse.json() as { data: { conversationId: string }; trace_id: string };
  const conversationId = conversationEnvelope.data.conversationId;
  if (conversationEnvelope.trace_id) traceIds.push(conversationEnvelope.trace_id);
  const restartAckFile = process.env.E2E_A4_RESTART_ACK_FILE;
  console.log(JSON.stringify({ evidence: 'A4_CONVERSATION_CREATED', conversationId }));
  let discoveryTurn: ReturnType<typeof companionTurnViewSchema.parse> | undefined;
  let comparisonTurn: ReturnType<typeof companionTurnViewSchema.parse> | undefined;
  try {
    if (restartAckFile) expect(existsSync(restartAckFile)).toBe(false);
    await page.goto(new URL(`/my-roadmaps/operator?conversation=${conversationId}`, origin).toString());
    const composer = page.locator('#companion-question');
    await expect(composer).toBeVisible({ timeout: 15_000 });
    await expect(composer).toBeEnabled({ timeout: 15_000 });

    let needsReadConsent = true;
    const submitRead = async (text: string) => {
      await composer.fill(text);
      const admissionPromise = page.waitForResponse(response => response.request().method() === 'POST'
        && new URL(response.url()).pathname === `/api/learning-companion/conversations/${conversationId}/turns`, { timeout: 30_000 });
      await page.getByRole('button', { name: 'Gửi', exact: true }).click();
      if (needsReadConsent) {
        await expect(page.getByRole('dialog', { name: 'Bắt đầu trò chuyện với NexEdu AI' })).toBeVisible();
        await page.getByRole('button', { name: 'Đồng ý và tiếp tục', exact: true }).click();
        needsReadConsent = false;
      }
      const admission = await admissionPromise;
      expect(admission.status()).toBe(202);
      const admissionEnvelope = await admission.json();
      if (admissionEnvelope.trace_id) traceIds.push(admissionEnvelope.trace_id);
      const accepted = admissionEnvelope.data as { turnId: string };
      readTurnIds.push(accepted.turnId);
      console.log(JSON.stringify({ evidence: 'A4_READ_ADMITTED', conversationId, turnId: accepted.turnId,
        traceId: admissionEnvelope.trace_id, readNumber: readTurnIds.length, noReplay: true }));
      let result: ReturnType<typeof companionTurnViewSchema.parse> | undefined;
      await expect.poll(async () => {
        const response = await page.request.get(`/api/learning-companion/conversations/${conversationId}/turns/${accepted.turnId}`);
        expect(response.status()).toBe(200);
        result = companionTurnViewSchema.parse((await response.json()).data);
        return ['QUEUED', 'RUNNING'].includes(result.status) ? 'PENDING' : result.status;
      }, { timeout: 90_000, intervals: [500, 1000, 2000] }).not.toBe('PENDING');
      if (result!.status !== 'COMPLETED') {
        completedRead = result;
        console.log(JSON.stringify({ evidence: 'A4_READ_PRESERVED', conversationId, turnId: accepted.turnId,
          status: result!.status, reason: result!.reason, noReplay: true }));
        throw new Error('The A4 READ turn did not complete; preserve it and do not resend the provider request.');
      }
      completedRead = result;
      return result!;
    };
    const assertGroundedNarrative = (turn: ReturnType<typeof companionTurnViewSchema.parse>) => {
      const narrative = turn.result?.modelNarrative;
      expect(narrative?.targetRefs.map(ref => `${ref.kind}:${ref.id}`).sort()).toEqual([
        'PUBLIC_ROADMAP:roadmap.data-engineer', 'PUBLIC_ROADMAP:roadmap.python',
      ]);
      expect(narrative?.blocks.length).toBeGreaterThan(0);
      for (const block of narrative?.blocks ?? []) {
        expect(block.evidence).toBe('GROUNDED');
        expect(block.text.trim()).not.toBe('');
        expect(block.citationRefs.length).toBeGreaterThan(0);
        expect(block.citationRefs.every(ref => turn.result?.supportingSources.some(source => source.citationRefs.includes(ref)))).toBe(true);
      }
    };

    const discoveryPrompt = 'Tìm trong danh mục NexEdu hai lộ trình “Python” và “Kỹ sư Dữ liệu”. Cho tôi biết phạm vi của từng lộ trình; chưa chọn hoặc sao chép gì.';
    discoveryTurn = await submitRead(discoveryPrompt);
    selectedOriginTurnId = discoveryTurn.turnId;
    assertGroundedNarrative(discoveryTurn);
    expect(discoveryTurn.answerPurpose).toBe('CATALOG_LOOKUP');
    expect(discoveryTurn.answerOrigin).toBe('GEMINI');
    expect(discoveryTurn.result?.groundingStatus).toBe('GROUNDED');
    expect(discoveryTurn.result?.readView?.searchCapability).toBe('search_public_roadmaps');
    expect(discoveryTurn.result?.readView?.candidates.filter(candidate => ['roadmap.python', 'roadmap.data-engineer'].includes(candidate.id))
      .map(candidate => candidate.id).sort()).toEqual(['roadmap.data-engineer', 'roadmap.python']);
    const pythonSource = discoveryTurn.result?.readView?.candidates.find(candidate => candidate.id === 'roadmap.python');
    const dataEngineerSource = discoveryTurn.result?.readView?.candidates.find(candidate => candidate.id === 'roadmap.data-engineer');
    expect(pythonSource).toMatchObject({ type: 'PUBLIC_ROADMAP', title: 'Python', kind: 'SKILL_BASED' });
    expect(dataEngineerSource).toMatchObject({ type: 'PUBLIC_ROADMAP', title: 'Kỹ sư Dữ liệu', kind: 'ROLE_BASED' });
    expect(pythonSource?.status).toBe('PREVIEW');
    expect(dataEngineerSource?.status).toBe('PREVIEW');
    expect(discoveryTurn.composition).toMatchObject({ status: 'WAITING_INPUT', id: discoveryTurn.turnId });
    const discoveryArticle = page.locator('article').filter({ hasText: discoveryPrompt }).last();
    await expect(discoveryArticle.getByRole('region', { name: 'Phần AI tổng hợp từ nguồn đã đọc' }))
      .toContainText(discoveryTurn.result!.modelNarrative!.blocks[0]!.text);
    await expect(discoveryArticle.getByText('Thông tin tra cứu từ NexEdu', { exact: true })).toBeVisible();
    const discoverySources = discoveryArticle.getByRole('region', { name: 'Nguồn đã đọc' });
    await expect(discoverySources).toContainText('Python');
    await expect(discoverySources).toContainText('Kỹ sư Dữ liệu');
    await expect(discoverySources).not.toContainText('Bản xem trước');
    await expect(discoverySources).toContainText('Công khai');
    const pythonRoadmapLink = discoverySources.getByRole('link', { name: 'Mở lộ trình Python (tab mới)', exact: true });
    const dataEngineerRoadmapLink = discoverySources.getByRole('link', { name: 'Mở lộ trình Kỹ sư Dữ liệu (tab mới)', exact: true });
    await expect(pythonRoadmapLink).toHaveAttribute('href', '/roadmaps/python');
    await expect(dataEngineerRoadmapLink).toHaveAttribute('href', '/roadmaps/data-engineer');
    await expect(pythonRoadmapLink).toHaveAttribute('target', '_blank');
    if (discoveryTurn.result?.readView?.complete) await expect(discoverySources.getByRole('status')).toHaveCount(0);
    else await expect(discoverySources.getByRole('status')).toContainText('một phần danh sách');
    await capture('read', discoveryArticle);

    const comparisonPrompt = 'So sánh hai lộ trình vừa tìm về nội dung, thứ tự học và phần nền tảng chung. Tôi mới bắt đầu và muốn theo hướng kỹ sư dữ liệu; chưa sao chép.';
    comparisonTurn = await submitRead(comparisonPrompt);
    assertGroundedNarrative(comparisonTurn);
    expect(comparisonTurn.answerOrigin).toBe('GEMINI');
    expect(comparisonTurn.result?.groundingStatus).toBe('GROUNDED');
    expect(comparisonTurn.compositionRef?.turnId).toBe(discoveryTurn.turnId);
    expect(comparisonTurn.compositionRef!.revision).toBeGreaterThanOrEqual(discoveryTurn.composition!.revision);
    expect(comparisonTurn.result?.readView?.candidates.filter(candidate => ['roadmap.python', 'roadmap.data-engineer'].includes(candidate.id))
      .map(candidate => candidate.id).sort()).toEqual(['roadmap.data-engineer', 'roadmap.python']);
    const comparisonArticle = page.locator('article').filter({ hasText: comparisonPrompt }).last();
    await expect(comparisonArticle.getByRole('region', { name: 'Phần AI tổng hợp từ nguồn đã đọc' }))
      .toContainText(comparisonTurn.result!.modelNarrative!.blocks[0]!.text);
    const comparisonSources = comparisonArticle.getByRole('region', { name: 'Nguồn đã đọc' });
    await expect(comparisonSources).toContainText('Python');
    await expect(comparisonSources).toContainText('Kỹ sư Dữ liệu');
    await expect(comparisonSources.getByRole('link', { name: 'Mở lộ trình Python (tab mới)', exact: true })).toBeVisible();
    await expect(comparisonSources.getByRole('link', { name: 'Mở lộ trình Kỹ sư Dữ liệu (tab mới)', exact: true })).toBeVisible();
    expect(readTurnIds).toHaveLength(2);
    await expect(page.getByRole('button', { name: 'Sao chép lộ trình: Kỹ sư Dữ liệu', exact: true })).toBeVisible();
    await capture('compare', comparisonArticle);

    if (restartAckFile) {
      console.log(JSON.stringify({ evidence: 'A4_RESTART_READY', conversationId, turnIds: readTurnIds,
        compositionRef: comparisonTurn.compositionRef, readTurnPosts: turnPosts, selectionPosts, previewPosts }));
      await expect.poll(() => existsSync(restartAckFile), { timeout: 60_000, intervals: [250, 500, 1000] }).toBe(true);
      await page.reload();
      await expect(composer).toBeVisible({ timeout: 20_000 });
      expect(turnPosts).toBe(2);
      expect(selectionPosts).toBe(0);
      expect(previewPosts).toBe(0);
      const afterRestart = await page.request.get(`/api/learning-companion/conversations/${conversationId}`);
      expect(afterRestart.status()).toBe(200);
      const restartedTurns = (await afterRestart.json()).data.turns as Array<{ turnId: string; status: string }>;
      expect(restartedTurns.map(turn => turn.turnId)).toEqual(readTurnIds);
      expect(restartedTurns.every(turn => turn.status === 'COMPLETED')).toBe(true);
      await expect(page.getByRole('button', { name: 'Sao chép lộ trình: Kỹ sư Dữ liệu', exact: true })).toBeVisible();
    }

    const originResponse = await page.request.get(`/api/learning-companion/conversations/${conversationId}/turns/${discoveryTurn.turnId}`);
    expect(originResponse.status()).toBe(200);
    const originAfterComparison = companionTurnViewSchema.parse((await originResponse.json()).data);
    expect(comparisonTurn.compositionRef!.revision).toBe(originAfterComparison.composition!.revision);
    const selectionResponsePromise = page.waitForResponse(response => response.request().method() === 'POST'
      && new URL(response.url()).pathname === `/api/learning-companion/conversations/${conversationId}/actions/roadmap`);
    const previewResponsePromise = page.waitForResponse(response => response.request().method() === 'POST'
      && new URL(response.url()).pathname === '/api/my-roadmaps/preview');
    await page.getByRole('button', { name: 'Sao chép lộ trình: Kỹ sư Dữ liệu', exact: true }).click();
    const selectionResponse = await selectionResponsePromise;
    expect(selectionResponse.status()).toBe(200);
    const selection = selectComposedActionV1Schema.parse(selectionResponse.request().postDataJSON());
    expect(selection).toMatchObject({ action: 'SELECT_COMPOSED_ACTION', operation: 'CLONE',
      expectedRevision: expect.any(Number), selection: { originTurnId: discoveryTurn.turnId,
        expectedTurnRevision: originAfterComparison.revision, compositionRevision: originAfterComparison.composition!.revision,
        displayedSetFingerprint: originAfterComparison.composition!.displayedSetFingerprint,
        ref: { kind: 'PUBLIC_ROADMAP', id: 'roadmap.data-engineer' } } });
    const selected = selectComposedActionResultV1Schema.parse((await selectionResponse.json()).data);
    expect(selected.action).toMatchObject({ lane: 'NATIVE_CLONE', originatingTurnId: discoveryTurn.turnId,
      sourceRoadmapId: 'roadmap.data-engineer' });
    expect(selectionPosts).toBe(1);
    const previewResponse = await previewResponsePromise;
    expect(previewResponse.status()).toBe(200);
    const preview = (await previewResponse.json()).data;
    expect(preview).toMatchObject({ mode: 'CLONE', sourceRoadmapId: 'roadmap.data-engineer' });
    expect(preview.sourceFingerprint).toMatch(/^[a-f0-9]{64}$/u);
    proposalId = preview.proposalId;
    expect(previewPosts).toBe(1);
    const proposalByTurn = await page.request.get(`/api/my-roadmaps/proposals/by-turn/${discoveryTurn.turnId}`);
    expect(proposalByTurn.status()).toBe(200);
    expect((await proposalByTurn.json()).data).toMatchObject({ proposalId, originatingTurnId: discoveryTurn.turnId,
      sourceRoadmapId: 'roadmap.data-engineer', sourceFingerprint: preview.sourceFingerprint, status: 'READY' });

    const titleInput = page.locator(`#clone-title-${discoveryTurn.turnId}`);
    await expect(titleInput).toBeVisible({ timeout: 20_000 });
    await page.reload();
    await expect(composer).toBeVisible({ timeout: 20_000 });
    const restoredTitleInput = page.locator(`#clone-title-${discoveryTurn.turnId}`);
    if (!(await restoredTitleInput.isVisible().catch(() => false))) {
      const check = page.getByRole('button', { name: 'Kiểm tra lại trạng thái', exact: true });
      await expect(check).toBeVisible({ timeout: 20_000 });
      await check.click();
    }
    await expect(restoredTitleInput).toBeVisible({ timeout: 20_000 });
    expect(turnPosts).toBe(2);
    expect(selectionPosts).toBe(1);
    expect(previewPosts).toBe(1);
    title = `A4 · Kỹ sư Dữ liệu ${randomUUID().slice(0, 8)}`;
    await restoredTitleInput.fill(title);
    await capture('clone-preview', page.locator('article').filter({ has: restoredTitleInput }).last());
    const beforeConfirm = await page.request.get(`/api/my-roadmaps?status=ACTIVE&page=1&pageSize=50&search=${encodeURIComponent(title)}`);
    expect(beforeConfirm.status()).toBe(200);
    expect((await beforeConfirm.json()).data.total).toBe(0);
    await page.getByRole('button', { name: 'Xác nhận sao chép và My Roadmap', exact: true }).click();
    await expect(page.getByText('Đã xác minh bản sao trong My Roadmap.', { exact: true })).toBeVisible({ timeout: 30_000 });
    expect(ownerCommits).toBe(1);
    const proposalByTurnAfterCommit = await page.request.get(`/api/my-roadmaps/proposals/by-turn/${discoveryTurn.turnId}`);
    expect(proposalByTurnAfterCommit.status()).toBe(200);
    const committedProposal = (await proposalByTurnAfterCommit.json()).data;
    expect(committedProposal).toMatchObject({ proposalId, originatingTurnId: discoveryTurn.turnId,
      sourceRoadmapId: 'roadmap.data-engineer', status: 'CONFIRMED', receipt: { status: 'COMMITTED' } });
    planId = committedProposal.receipt.ack.planId;
    const ownerReadback = await page.request.get(`/api/my-roadmaps/${planId}`);
    expect(ownerReadback.status()).toBe(200);
    expect((await ownerReadback.json()).data).toMatchObject({ id: planId, title, sourceRoadmapId: 'roadmap.data-engineer', status: 'ACTIVE' });
    await capture('owner-receipt', discoveryArticle);

    const mutationCounts = { turnPosts, selectionPosts, previewPosts, ownerCommits };
    await page.reload();
    await expect(composer).toBeVisible({ timeout: 20_000 });
    await expect(page.getByText('Đã xác minh bản sao trong My Roadmap.', { exact: true })).toBeVisible({ timeout: 30_000 });
    expect({ turnPosts, selectionPosts, previewPosts, ownerCommits }).toEqual(mutationCounts);
    const conversationReadback = await page.request.get(`/api/learning-companion/conversations/${conversationId}`);
    expect(conversationReadback.status()).toBe(200);
    const readbackTurns = (await conversationReadback.json()).data.turns as Array<{ turnId: string; status: string }>;
    expect(readbackTurns.map(turn => turn.turnId)).toEqual(readTurnIds);
    expect(readbackTurns.every(turn => turn.status === 'COMPLETED')).toBe(true);
    await capture('conversation-reload', page.locator('article').filter({ hasText: discoveryPrompt }).last());

    await page.goto(new URL(`/my-roadmaps/${planId}`, origin).toString());
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible({ timeout: 20_000 });
    await page.reload();
    await expect(page.getByRole('heading', { name: title, exact: true })).toBeVisible({ timeout: 20_000 });
    const finalOwnerReadback = await page.request.get(`/api/my-roadmaps/${planId}`);
    expect(finalOwnerReadback.status()).toBe(200);
    expect((await finalOwnerReadback.json()).data).toMatchObject({
      id: planId, title, sourceRoadmapId: 'roadmap.data-engineer', status: 'ACTIVE',
    });
    await capture('my-roadmap-readback', page.locator('main'));
    cloneVerified = true;
    console.log(JSON.stringify({ evidence: 'A4_REAL_READ_COMPARE_CHOOSE_NATIVE_CLONE', conversationId,
      turnIds: readTurnIds, selectedOriginTurnId: discoveryTurn.turnId, compositionRef: comparisonTurn.compositionRef,
      sourceRoadmapId: 'roadmap.data-engineer', planId, answerOrigins: [discoveryTurn.answerOrigin, comparisonTurn.answerOrigin],
      selectionPosts, previewPosts, ownerCommits, traceIds, screenshots: evidenceFiles, providerRequestResends: 0,
      conversationRetained: process.env.E2E_A4_RETAIN_CONVERSATION === 'true' }));
  } catch (error) {
    const failureTarget = page.locator('article').last();
    const target = await failureTarget.count().catch(() => 0) ? failureTarget : page.locator('#companion-question');
    if (conversationId && await target.count().catch(() => 0)) {
      await capture('failure', target).catch(() => undefined);
      console.log(JSON.stringify({ evidence: 'A4_FAILURE_SCREENSHOT', conversationId, screenshots: evidenceFiles }));
    }
    throw error;
  } finally {
    if (selectedOriginTurnId && !proposalId) {
      const byTurn = await page.request.get(`/api/my-roadmaps/proposals/by-turn/${selectedOriginTurnId}`).catch(() => undefined);
      if (byTurn?.ok()) {
        const proposal = (await byTurn.json()).data;
        proposalId = proposal?.proposalId;
        if (proposal?.status === 'CONFIRMED' && proposal.receipt?.ack?.planId) planId = proposal.receipt.ack.planId;
      }
    }
    if (proposalId && !planId) {
      const proposal = await page.request.get(`/api/my-roadmaps/proposals/${proposalId}`).catch(() => undefined);
      if (proposal?.ok()) {
        const state = (await proposal.json()).data;
        if (state.status === 'READY') {
          const cancelled = await page.request.post(`/api/my-roadmaps/proposals/${proposalId}/cancel`, { data: { requestId: randomUUID() } }).catch(() => undefined);
          console.log(JSON.stringify({ evidence: 'A4_COMPOSED_CLONE_PREVIEW_CLEANUP', proposalId, cancelled: cancelled?.ok() ?? false }));
        }
      }
    }
    if (planId && cloneVerified) {
      const current = await page.request.get(`/api/my-roadmaps/${planId}`);
      if (current.ok()) {
        const roadmap = (await current.json()).data;
        if (roadmap.status === 'ACTIVE' && roadmap.sourceRoadmapId === 'roadmap.data-engineer' && roadmap.title === title) {
          const archived = await page.request.post(`/api/my-roadmaps/${planId}/archive`, { data: {
            commandId: randomUUID(), expectedRevision: roadmap.revision,
          } });
          expect(archived.status()).toBe(200);
          cloneArchived = true;
        } else cloneVerified = false;
      } else cloneVerified = false;
    } else if (planId) {
      console.log(JSON.stringify({ evidence: 'A4_PLAN_RETAINED_BEFORE_FINAL_READBACK', planId, noCleanup: true }));
    }
    if (conversationId && readTurnIds.length === 0) {
      const current = await page.request.get(`/api/learning-companion/conversations/${conversationId}`).catch(() => undefined);
      if (current?.ok() && (await current.json()).data.turns.length === 0) {
        const removed = await page.request.delete(`/api/learning-companion/conversations/${conversationId}`, { headers: { Origin: origin } });
        console.log(JSON.stringify({ evidence: 'A4_EMPTY_CONVERSATION_CLEANUP', conversationId, deleted: removed.ok() }));
      } else console.log(JSON.stringify({ evidence: 'A4_ADMISSION_UNCERTAIN_RETAINED', conversationId, noReplay: true }));
    } else if (conversationId && discoveryTurn?.status === 'COMPLETED' && comparisonTurn?.status === 'COMPLETED' && cloneArchived
      && process.env.E2E_A4_RETAIN_CONVERSATION !== 'true') {
      const removed = await page.request.delete(`/api/learning-companion/conversations/${conversationId}`, { headers: { Origin: origin } }).catch(() => undefined);
      console.log(JSON.stringify({ evidence: 'A4_COMPOSITION_CLEANUP', conversationId, turnIds: readTurnIds, deleted: removed?.ok() ?? false }));
    } else if (conversationId && discoveryTurn?.status === 'COMPLETED' && comparisonTurn?.status === 'COMPLETED' && cloneArchived) {
      console.log(JSON.stringify({ evidence: 'A4_COMPOSITION_RETAINED_FOR_REVIEW', conversationId, turnIds: readTurnIds, noReplay: true }));
    } else if (conversationId) {
      console.log(JSON.stringify({ evidence: 'A4_COMPOSITION_RETAINED', conversationId, turnIds: readTurnIds,
        reason: completedRead?.status === 'UNKNOWN' ? 'unknown-provider-outcome' : 'unverified-clone', noReplay: true }));
    }
  }
});
