
import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });
const cases = {
  C01: 'Nghiên cứu chuyên sâu và so sánh NestJS với Spring Boot trong việc xây dựng hệ thống microservices cho nền tảng học tập trực tuyến. Phân tích kiến trúc, hiệu năng, khả năng mở rộng và hệ sinh thái. Đưa ra khuyến nghị dựa trên tài liệu chính thức và các nguồn đáng tin cậy.',
  C02: 'Hãy đối chiếu tài liệu chính thức và so sánh Kafka với RabbitMQ cho kiến trúc hướng sự kiện trong Node.js và TypeScript, tập trung vào phát lại sự kiện và phân phối công việc cho worker. Tôi nên chọn gì và thử thế nào?',
  C03: 'nestjs hay springboot cho team TS ít người? đối chiếu tài liệu chính thức về giao tiếp giữa dịch vụ và đề xuất một pilot.',
  C04: 'Đối chiếu tài liệu PostgreSQL 16 và 17 để chọn có nên nâng cấp cho ứng dụng đang dùng replication. Nêu hai khác biệt thực dụng và cách kiểm tra trước triển khai.',
  C05: 'Đối chiếu tài liệu NestJS về Kafka transport. Giải thích cách xử lý request/reply và đề xuất cách thử.',
  C06: 'Spring Boot có luôn nhanh hơn NestJS không? Hãy kiểm tra tài liệu chính thức và nêu cần đo gì trước khi quyết định.',
  C07: 'Khi nào nên dùng AsyncLocalStorage để truyền request context trong Node.js thay vì truyền thủ công qua tham số? Hãy đối chiếu tài liệu chính thức và cho biết nên thử thế nào.',
  C08: 'Kafka là gì? Trả lời ngắn gọn.',
  C09: 'So sánh công nghệ cho dự án của em.',
  C10: 'Tôi muốn đối chiếu tài liệu chính thức để chọn Kafka hay RabbitMQ cho hệ thống cần phân phối công việc.',
  F01: 'Đối chiếu tài liệu NestJS Kafka transport và giải thích một điều cần lưu ý khi cấu hình client.',
  F02: 'Đối chiếu tài liệu PostgreSQL về transaction và tư vấn một trường hợp nên dùng rollback.',
  F03: 'Đối chiếu tài liệu Node.js về event loop và tư vấn khi nào nên kiểm tra tác vụ blocking.',
} as const;
const concurrent = {
  C01: 'Giải thích ngắn gọn sự khác biệt giữa Transactional Outbox và Saga Pattern.',
  C02: 'Giải thích ngắn gọn idempotency key trong REST API là gì?',
  F01: 'Giải thích ngắn gọn idempotency key trong REST API là gì?',
  F02: 'Giải thích ngắn gọn sự khác biệt giữa Transactional Outbox và Saga Pattern.',
} as const;

test('Development Demo Browser qualification', async ({ page, browser }, testInfo) => {
  test.setTimeout(380_000);
  const caseId = process.env.NEXEDU_DEMO_AUTHORIZED_CASE ?? 'PREFLIGHT';
  const origin = 'http://localhost:3000';
  expect(testInfo.project.use.baseURL).toBe(origin);
  expect(process.env.E2E_STUDENT_FREE_EMAIL && process.env.E2E_PASSWORD).toBeTruthy();
  await page.goto('/login?returnTo=%2Fmy-roadmaps%2Foperator', { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.locator('input[type="password"]').fill(process.env.E2E_PASSWORD!);
  await page.locator('button[type="submit"]').click();
  await page.waitForURL(url => url.pathname === '/my-roadmaps/operator', { timeout: 45_000, waitUntil: 'domcontentloaded' });
  const api = async (path: string, status: number, data?: unknown) => {
    const route = '/api/learning-companion/' + path;
    const headers = { Origin: origin, 'x-expected-user-id': 'nexedu-canonical-student-free' };
    let response = data === undefined ? await page.request.get(route, { headers })
      : await page.request.post(route, { headers, data });
    for (let retry = 0; data === undefined && [502,503].includes(response.status()) && retry < 2; retry += 1) {
      await page.waitForTimeout(1000);
      response = await page.request.get(route, { headers });
    }
    if (response.status() !== status) {
      const result = await response.json().catch(() => null);
      throw new Error(route + ' HTTP ' + response.status() + ' code ' + (result?.code ?? 'none'));
    }
    return (await response.json()).data;
  };
  const caps = await api('capabilities', 200);
  const researchCaps = await api('research/capabilities', 200);
  console.log(JSON.stringify({ caseId, availability: caps.availability, capability: caps.capabilityState, companionEnabled: caps.enabled, primary: {
    available: researchCaps.primary?.available, profileVersion: researchCaps.primary?.profileVersion, termsVersion: researchCaps.primary?.termsVersion,
    provider: researchCaps.primary?.provider, reason: researchCaps.primary?.reason,
  } }));
  expect(caps.enabled).toBe(true);
  expect(researchCaps.primary.available).toBe(true);
  if (caseId === 'PREFLIGHT') return;
  expect(Object.hasOwn(cases, caseId)).toBe(true);
  expect(Date.now()).toBeLessThan(Date.parse(process.env.NEXEDU_DEMO_AUTHORIZED_UNTIL ?? ''));
  const resume = process.env.NEXEDU_DEMO_EXISTING_CONVERSATION;
  const { conversationId } = resume ? { conversationId: resume } : await api('conversations', 201, { requestId: randomUUID(),
    consent: { accepted: true, profileVersion: caps.profileVersion, termsVersion: caps.termsVersion } });
  console.log(JSON.stringify({caseId, conversationId}));
  const path = 'conversations/' + conversationId;
  await page.goto('/my-roadmaps/operator?conversation=' + conversationId, { waitUntil: 'domcontentloaded' });
  const send = async (prompt: string) => {
    expect(Date.now()).toBeLessThan(Date.parse(process.env.NEXEDU_DEMO_AUTHORIZED_UNTIL ?? ''));
    if (process.env.NEXEDU_DEMO_UI_SEND === 'true') {
      const composer = page.locator('#workspace-composer');
      await expect(composer).toBeEnabled({ timeout: 30_000 });
      await expect(page.getByRole('status').filter({ hasText: 'Đang tải bản nháp…' })).toBeHidden({ timeout: 30_000 });
      await composer.fill(prompt);
      await expect(composer).toHaveValue(prompt);
      const sendButton = page.getByRole('button', { name: 'Gửi', exact: true });
      await expect(sendButton).toBeEnabled({ timeout: 30_000 });
      const accepted = page.waitForResponse(response => response.url().endsWith('/' + path + '/turns')
        && response.request().method() === 'POST', { timeout: 30_000 });
      await sendButton.click();
      const response = await accepted.catch(async error => {
        console.log(JSON.stringify({caseId, conversationId, dialogs:await page.getByRole('dialog').allTextContents(),
          alerts:await page.getByRole('alert').allTextContents(), currentValue:await composer.inputValue()}));
        throw error;
      });
      expect(response.status()).toBe(202);
      const { turnId } = (await response.json()).data;
      console.log(JSON.stringify({ caseId, conversationId, turnId, input: 'BROWSER_COMPOSER' }));
      return turnId as string;
    }
    const current = await api(path, 200);
    const { turnId } = await api(path + '/turns', 202, { requestId: randomUUID(), expectedRevision: current.revision, text: prompt });
    console.log(JSON.stringify({ caseId, conversationId, turnId }));
    return turnId as string;
  };
  const waitTurn = async (turnId: string) => {
    let turn: any;
    await expect.poll(async () => { turn = await api(path + '/turns/' + turnId, 200); return turn.status; },
      { timeout: 100_000, intervals: [1000, 1500, 3000] }).not.toMatch(/^(ACCEPTED|QUEUED|RUNNING)$/u);
    console.log(JSON.stringify({ caseId, turnId, status: turn.status, reason: turn.reason, blocks:
      turn.result?.blocks?.map((block: {text: string})=>block.text.slice(0,160)) }));
    return turn;
  };
  const turnId = process.env.NEXEDU_DEMO_EXISTING_TURN ?? await send(cases[caseId as keyof typeof cases]);
  expect((await waitTurn(turnId)).status).toBe('COMPLETED');
  if (caseId === 'C08' || caseId === 'C09') {
    expect((await api(path + '/delegations', 200)).items).toHaveLength(0);
    if (caseId === 'C08') {
      expect((await waitTurn(await send('Giờ đổi chủ đề. Event loop trong Node.js có vai trò gì?'))).status).toBe('COMPLETED');
      expect((await api(path + '/delegations', 200)).items).toHaveLength(0);
      return;
    }
    await waitTurn(await send('Em muốn đối chiếu tài liệu chính thức về NestJS và Spring Boot cho một LMS và đề xuất cách chạy pilot.'));
  }
  await page.reload({ waitUntil: 'domcontentloaded' });
  const card = page.getByRole('region', { name: 'Đề xuất nghiên cứu sâu' }).last();
  await expect(card).toBeVisible({timeout: 45_000});
  const checkbox = card.getByRole('checkbox');
  await expect(checkbox).not.toBeChecked();
  const proposals = await api(path + '/delegations', 200);
  const delegation = proposals.items.find((item: { originTurnId: string }) => item.originTurnId === turnId) ?? proposals.items[0];
  expect(delegation).toBeTruthy();
  console.log(JSON.stringify({caseId, delegationId: delegation.delegationId ?? delegation.id, conversationId}));
  if (caseId === 'C09') return;
  if (caseId === 'C10') {
    await card.getByRole('button', { name: 'Bỏ qua', exact: true }).click();
    await expect.poll(async () => (await api(path + '/delegations',200)).items[0]?.state,{timeout:15_000}).toBe('DECLINED');
    expect((await waitTurn(await send('Giải thích ngắn gọn message queue là gì.'))).status).toBe('COMPLETED');
    return;
  }
  expect(Date.now()).toBeLessThan(Date.parse(process.env.NEXEDU_DEMO_AUTHORIZED_UNTIL ?? ''));
  await checkbox.check();
  const accepted = page.waitForResponse(response => response.url().includes('/delegations/') && response.url().endsWith('/accept'));
  await card.getByRole('button', { name: 'Đồng ý nghiên cứu', exact: true }).click();
  const response = await accepted;
  expect(response.ok()).toBe(true);
  const task = (await response.json()).data.task;
  const taskId = task.researchTaskId ?? task.taskId ?? task.id;
  expect(taskId).toBeTruthy();
  console.log(JSON.stringify({caseId, taskId, conversationId}));
  const nextPrompt = concurrent[caseId as keyof typeof concurrent];
  if (nextPrompt) {
    const followUpTurnId = await send(nextPrompt);
    const followUp = await waitTurn(followUpTurnId);
    expect(followUp.status).toBe('COMPLETED');
    if (caseId === 'F02') {
      const text = followUp.result?.blocks?.map((block: {text: string}) => block.text).join(' ') ?? '';
      expect(text).toMatch(/Outbox/iu);
      expect(text).toMatch(/Saga/iu);
      expect((await api(path + '/delegations',200)).items.filter((item: {originTurnId: string}) => item.originTurnId === followUpTurnId)).toHaveLength(0);
      console.log(JSON.stringify({caseId, followUpTurnId, concurrentAnswer:text}));
    }
  }
  let output: any;
  await expect.poll(async () => {
    output = await api(path + '/research/' + taskId, 200);
    return output.status;
  }, {timeout: 255_000, intervals:[1200, 2000, 3000]}).toMatch(/^(COMPLETED|PARTIAL|FAILED|CANCELLED|EXPIRED)$/u);
  console.log(JSON.stringify({caseId, taskId, status:output.status, reason:output.reason, handoffStatus:output.handoffStatus,
    sources:output.result?.sources?.map((entry: {publisherKey:string; url?:string})=>[entry.publisherKey,entry.url]),
    report:output.result?.reportText?.slice(0,14000), summary:output.result?.summary}));
  expect(output.reason ?? '').not.toMatch(/UNKNOWN|UNCERTAIN/u);
  expect(['COMPLETED','PARTIAL']).toContain(output.status);
  const resultLink = page.getByRole('link', { name: 'Mở báo cáo', exact: true }).filter({hasNotText: /PDF/iu}).last();
  await expect(resultLink).toBeVisible({timeout:30_000});
  await resultLink.click();
  await expect(page).toHaveURL(new RegExp(taskId));
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  if (caseId === 'C07') {
    const reportPath = '/api/learning-companion/' + path + '/research/' + taskId;
    const pdf = await page.request.get(reportPath + '/report.pdf');
    expect(pdf.status()).toBe(200);
    expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');
    const isolated = await browser.newContext();
    try {
      expect((await isolated.request.get(origin + reportPath)).status()).toBe(401);
      expect((await isolated.request.get(origin + reportPath + '/report.pdf')).status()).toBe(401);
      const other = await isolated.newPage();
      await other.goto(origin + '/login', { waitUntil: 'domcontentloaded' });
      expect(process.env.E2E_INSTRUCTOR_EMAIL).toBeTruthy();
      await other.getByLabel('Email', { exact: true }).fill(process.env.E2E_INSTRUCTOR_EMAIL!);
      await other.locator('input[type="password"]').fill(process.env.E2E_PASSWORD!);
      await other.locator('button[type="submit"]').click();
      await other.waitForURL(url => url.pathname !== '/login', { timeout: 45_000, waitUntil: 'domcontentloaded' });
      expect((await isolated.request.get(origin + reportPath)).status()).toBe(404);
      expect((await isolated.request.get(origin + reportPath + '/report.pdf')).status()).toBe(404);
      console.log(JSON.stringify({ caseId, taskId, reportPdf: 'PASS', unauthenticated: '401', otherActor: '404' }));
    } finally { await isolated.close(); }
  }
});

