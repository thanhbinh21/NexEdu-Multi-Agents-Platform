import { test, expect, type Page } from '@playwright/test';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const origin = process.env.E2E_BASE_URL || 'http://localhost:3000';
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

test('Research composer retains failed admissions and uses one idempotency key for safe retry', async ({ page }) => {
  await login(page);
  await page.goto('/research');
  await page.getByLabel('Bạn muốn nghiên cứu điều gì?').fill('Kiểm tra giữ yêu cầu khi mất kết nối');
  await page.getByRole('checkbox').check();
  const ids: string[] = [];
  await page.route('**/api/learning-research/tasks', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    ids.push(route.request().postDataJSON().requestId);
    await route.abort('failed');
  });
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.getByRole('button', { name: 'Bắt đầu nghiên cứu', exact: true }).click();
    await expect.poll(() => ids.length).toBe(attempt + 1);
    await expect(page.getByRole('alert').filter({ hasText: 'Không thể gửi yêu cầu nghiên cứu công nghệ.' })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Bắt đầu nghiên cứu', exact: true })).toBeVisible();
  }
  expect(ids).toHaveLength(2);
  expect(ids[0]).toBe(ids[1]);
  await expect(page.getByLabel('Bạn muốn nghiên cứu điều gì?')).toHaveValue('Kiểm tra giữ yêu cầu khi mất kết nối');
  await page.getByRole('button', { name: 'Thêm nguồn', exact: true }).click();
  await page.getByLabel('URL tham khảo', { exact: true }).fill('http://invalid.example');
  await page.getByRole('button', { name: 'Thêm', exact: true }).click();
  await expect(page.getByLabel('URL tham khảo', { exact: true })).toBeFocused();
  await expect(page.getByLabel('URL tham khảo', { exact: true })).toHaveAttribute('aria-invalid', 'true');
});

const demoGoal = 'Tôi muốn xây dựng ứng dụng web quản lý và đặt lịch khám nha khoa. Hãy nghiên cứu và so sánh kiến trúc, frontend, backend, cơ sở dữ liệu, xác thực, hosting và triển khai. Đề xuất stack, MVP, các đánh đổi, rủi ro, nguồn và kỹ năng cần học. Chỉ dùng dữ liệu giả định, ưu tiên phương án free-tier dễ triển khai.';
const demoFollowUp = 'Dựa trên kết quả nghiên cứu vừa rồi, nếu chỉ còn một người và hai tuần, hãy thu hẹp MVP nha khoa. Nêu việc cần giữ, việc hoãn và đánh đổi dựa trên Blueprint.';
const demoConstraints = { teamSize: '2 sinh viên', skillLevel: 'MIXED', timeline: '6 tuần', budget: 'Free tier, 0 VND' };

async function acceptResearchConsent(page: Page) {
  await page.getByRole('button', { name: /Xem điều khoản và chọn đồng ý|Xem hoặc đổi lựa chọn/ }).click();
  const consentDialog = page.getByRole('dialog', { name: 'Đồng ý xử lý dữ liệu nghiên cứu?' });
  await consentDialog.getByRole('checkbox').first().check();
  await consentDialog.getByRole('button', { name: 'Lưu lựa chọn' }).click();
}

async function fillDemoResearch(page: Page) {
  await page.getByRole('button', { name: 'Nghiên cứu công nghệ' }).click();
  const panel = page.getByRole('region', { name: 'Tư vấn Nghiên cứu Ứng dụng & Công nghệ' });
  await panel.getByRole('textbox', { name: /Mục tiêu nghiên cứu/i }).fill(demoGoal);
  await panel.getByLabel(/Quy mô đội ngũ/i).fill(demoConstraints.teamSize);
  await panel.getByLabel(/Trình độ/i).selectOption(demoConstraints.skillLevel);
  await panel.getByLabel(/Thời gian MVP/i).fill(demoConstraints.timeline);
  await panel.getByLabel(/Ngân sách/i).fill(demoConstraints.budget);
  await acceptResearchConsent(page);
  return panel;
}

test('Scoped dental demo · prepare conversation only', async ({ page }) => {
  test.skip(process.env.NEXEDU_DENTAL_DEMO_PHASE !== 'PREPARE', 'explicit preparation only');
  test.setTimeout(120_000);
  await login(page);
  await page.getByRole('button', { name: 'Hội thoại mới', exact: true }).click();
  await page.route(/\/api\/learning-companion\/conversations\/[^/]+\/research$/, async route => {
    if (route.request().method() === 'POST') await route.abort();
    else await route.continue();
  });
  const panel = await fillDemoResearch(page);
  const [response] = await Promise.all([
    page.waitForResponse(r => new URL(r.url()).pathname === '/api/learning-companion/conversations' && r.request().method() === 'POST'),
    panel.getByRole('button', { name: 'Bắt đầu nghiên cứu' }).click(),
  ]);
  expect(response.ok()).toBe(true);
  const { data } = await response.json();
  expect(data?.conversationId).toMatch(/^[0-9a-f-]{36}$/i);
  const dir = resolve(process.env.NEXEDU_DENTAL_EVIDENCE_DIR!);
  await mkdir(dir, { recursive: true });
  await writeFile(resolve(dir, 'conversation.json'), JSON.stringify({ conversationId: data.conversationId,
    profileVersion: data.profileVersion, termsVersion: data.termsVersion }, null, 2), { flag: 'wx' });
});

test('Scoped dental demo · Gemini Primary and exact Agent 1 follow-up', async ({ page, context }) => {
  test.skip(process.env.NEXEDU_DENTAL_DEMO_PHASE !== 'LIVE', 'explicit finite LIVE grant required');
  test.setTimeout(300_000);
  const grant = JSON.parse(process.env.NEXEDU_AGENT_RESEARCH_DEMO_GRANT_JSON!);
  expect(new Date(grant.expiresAt).getTime()).toBeGreaterThan(Date.now() + 180_000);
  const dir = resolve(process.env.NEXEDU_DENTAL_EVIDENCE_DIR!);
  const base = `/api/learning-companion/conversations/${grant.conversationId}`;
  let researchSubmitted = false, followUpSubmitted = false;
  await page.route('**/api/learning-companion/conversations/**', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    const path = new URL(route.request().url()).pathname;
    const body = route.request().postDataJSON();
    if (!researchSubmitted && path === `${base}/research`) {
      expect({ ...body, requestId: null }).toEqual({ requestId: null, goal: demoGoal, language: 'vi', seeds: [],
        researchMode: 'APP_BLUEPRINT', constraints: demoConstraints,
        consent: { accepted: true, termsVersion: grant.research.termsVersion, profileVersion: grant.research.profileVersion } });
      researchSubmitted = true;
      return route.continue({ postData: { ...body, requestId: grant.researchRequestId } });
    }
    if (!followUpSubmitted && path === `${base}/turns` && body.text === demoFollowUp) {
      expect(body.contextRefs ?? []).toEqual([]);
      followUpSubmitted = true;
      return route.continue({ postData: { ...body, requestId: grant.followUpRequestId } });
    }
    return route.abort();
  });
  await login(page);
  await page.goto(new URL(`/my-roadmaps/operator?conversation=${grant.conversationId}`, origin).toString());
  await page.setViewportSize({ width: 1440, height: 1080 });
  const panel = await fillDemoResearch(page);
  await panel.screenshot({ path: resolve(dir, '01-research-input.png') });
  const [post] = await Promise.all([
    page.waitForResponse(r => new URL(r.url()).pathname === `${base}/research` && r.request().method() === 'POST'),
    panel.getByRole('button', { name: 'Bắt đầu nghiên cứu' }).click(),
  ]);
  expect(post.status()).toBe(202);
  const accepted = (await post.json()).data;
  await writeFile(resolve(dir, 'accepted.json'), JSON.stringify({ taskId: accepted.id, conversationId: grant.conversationId }), { flag: 'wx' });
  const taskResponse = await page.waitForResponse(async r => {
    if (new URL(r.url()).pathname !== `${base}/research/${accepted.id}` || !r.ok()) return false;
    const { data } = await r.json();
    return ['COMPLETED','PARTIAL','FAILED','EXPIRED','CANCELLED'].includes(data?.status) && data.handoffStatus !== 'PENDING';
  }, { timeout: 200_000 });
  const { data: task } = await taskResponse.json();
  await writeFile(resolve(dir, 'research-result.json'), JSON.stringify(task, null, 2), { flag: 'wx' });
  const terminalLabel: Record<string, string> = { COMPLETED: 'Đã hoàn thành', PARTIAL: 'Hoàn thành một phần',
    FAILED: 'Chưa hoàn tất', EXPIRED: 'Hết thời gian', CANCELLED: 'Đã dừng' };
  if (task.status !== 'COMPLETED') await panel.getByText(terminalLabel[task.status], { exact: true }).first().waitFor();
  await page.screenshot({ path: resolve(dir, '02-research-result.png'), fullPage: true });
  expect(task).toMatchObject({ status: 'COMPLETED', handoffStatus: 'JOINED', result: { blueprint: expect.any(Object) } });
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  await panel.getByRole('button', { name: /Sao chép Blueprint \(Markdown\)/i }).click();
  const markdown = await page.evaluate(() => navigator.clipboard.readText());
  await writeFile(resolve(dir, 'blueprint.md'), markdown, { flag: 'wx' });
  for (const [name, title] of [
    ['03-architecture-stack', /Tech Stack đề xuất & Trade-offs/i],
    ['04-mvp-trade-offs', /MVP Roadmap|Lộ trình MVP/i],
    ['05-evidence-citations', /Nguồn tham khảo \(/i],
  ] as const) {
    const section = panel.getByText(title).first();
    if (await section.count()) {
      await section.scrollIntoViewIfNeeded();
      await page.screenshot({ path: resolve(dir, `${name}.png`) });
    }
  }
  const chat = page.getByRole('textbox', { name: 'Câu hỏi hoặc lệnh cho trợ lý AI' });
  await chat.fill(demoFollowUp);
  const [follow] = await Promise.all([
    page.waitForResponse(r => new URL(r.url()).pathname === `${base}/turns` && r.request().method() === 'POST'),
    page.getByRole('button', { name: 'Gửi', exact: true }).click(),
  ]);
  expect(follow.ok()).toBe(true);
  const followId = (await follow.json()).data?.turn?.turnId;
  expect(followId).toBeTruthy();
  const followResponse = await page.waitForResponse(async r => {
    if (new URL(r.url()).pathname !== `${base}/turns/${followId}` || !r.ok()) return false;
    const { data } = await r.json();
    return ['COMPLETED','PARTIAL','FAILED','CANCELLED'].includes(data?.turn?.status ?? data?.status);
  }, { timeout: 95_000 });
  const { data: answer } = await followResponse.json();
  await writeFile(resolve(dir, 'agent-1-follow-up.json'), JSON.stringify(answer, null, 2), { flag: 'wx' });
  await page.getByText(demoFollowUp, { exact: true }).first().scrollIntoViewIfNeeded();
  await page.screenshot({ path: resolve(dir, '06-agent-1-follow-up.png'), fullPage: true });
  const turn = answer?.turn ?? answer;
  expect(turn.status).toBe('COMPLETED');
  expect(turn.researchUse).toEqual(expect.arrayContaining([expect.objectContaining({
    childTaskId: accepted.id, usedFindingIds: expect.arrayContaining([expect.any(String)]),
  })]));
});

test('Scoped dental demo · read existing terminal task without dispatch', async ({ page }) => {
  test.skip(process.env.NEXEDU_DENTAL_DEMO_PHASE !== 'READBACK', 'requires an existing terminal task');
  test.setTimeout(100_000);
  const { readFile } = await import('node:fs/promises');
  const dir = resolve(process.env.NEXEDU_DENTAL_EVIDENCE_DIR!);
  const { conversationId, taskId } = JSON.parse(await readFile(resolve(dir, 'accepted.json'), 'utf8'));
  await login(page);
  await page.route('**/api/learning-companion/conversations/**', route =>
    route.request().method() === 'GET' ? route.continue() : route.abort());
  const listResponse = page.waitForResponse(r =>
    new URL(r.url()).pathname === `/api/learning-companion/conversations/${conversationId}/research`, { timeout: 30_000 });
  await page.goto(new URL(`/my-roadmaps/operator?conversation=${conversationId}`, origin).toString());
  await page.setViewportSize({ width: 1440, height: 1080 });
  const response = await page.request.get(`/api/learning-companion/conversations/${conversationId}/research/${taskId}`);
  expect(response.ok()).toBe(true);
  const { data: task } = await response.json();
  expect(task).toMatchObject({ id: taskId, status: 'EXPIRED', handoffStatus: 'REJECTED' });
  await writeFile(resolve(dir, 'research-result.json'), JSON.stringify(task, null, 2), { flag: 'wx' });
  const list = await listResponse;
  expect(list.ok()).toBe(true);
  expect((await list.json()).data?.items).toEqual(expect.arrayContaining([expect.objectContaining({ id: taskId, status: 'EXPIRED' })]));
  await page.getByRole('button', { name: 'Nghiên cứu công nghệ' }).click();
  const panel = page.getByRole('region', { name: 'Tư vấn Nghiên cứu Ứng dụng & Công nghệ' });
  await expect(panel.getByText('Hết thời gian', { exact: true }).first()).toBeVisible({ timeout: 15_000 });
  await panel.screenshot({ path: resolve(dir, '02-research-expired.png') });
});

async function login(page: Page) {
  await page.goto(new URL('/login?returnTo=%2Fmy-roadmaps%2Foperator', origin).toString());
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.locator('input[type="password"]').fill(process.env.E2E_PASSWORD!);
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL((url) => url.pathname === '/my-roadmaps/operator', { timeout: 30_000 });
}

test('Learner notifications and Research consent remain usable without starting research', async ({ page }) => {
  await login(page);
  await page.goto('/my-roadmaps/intelligence');
  await page.getByTestId('career-source-cv').waitFor();
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 840 });
    await page.getByRole('button', { name: /^Thông báo(?:,|$)/ }).click();
    const notifications = page.getByRole('dialog', { name: 'Thông báo', exact: true });
    await expect(notifications.getByRole('link', { name: 'Xem tất cả thông báo' })).toBeVisible();
    const bounds = await notifications.boundingBox();
    expect(bounds).not.toBeNull();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(width + 1);
    await notifications.getByRole('button', { name: 'Đóng', exact: true }).click();
  }

  let starts = 0;
  await page.route(/\/api\/(?:learning-research\/tasks|learning-companion\/conversations\/[^/]+\/research)$/, async (route) => {
    if (route.request().method() !== 'POST') return route.continue();
    starts += 1;
    await route.abort();
  });
  await page.goto('/research');
  const open = page.getByRole('button', { name: 'Xem điều khoản và chọn đồng ý' });
  const start = page.getByRole('button', { name: 'Bắt đầu nghiên cứu', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Đồng ý xử lý dữ liệu nghiên cứu?' });
  await expect(open).toBeVisible({ timeout: 20_000 });
  await expect(start).toBeDisabled();

  await open.click();
  await dialog.getByRole('checkbox', { name: /Đồng ý xử lý mục tiêu nghiên cứu/ }).check();
  await dialog.getByRole('checkbox', { name: /Cho phép dịch vụ dự phòng/ }).check();
  await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(start).toBeDisabled();
  expect(starts).toBe(0);

  await acceptResearchConsent(page);
  await expect(page.getByRole('button', { name: 'Xem hoặc đổi lựa chọn' })).toBeVisible();
  expect(starts).toBe(0);
});

test('Phase 3 REAL LIVE: Deep Research Agent (G4/G5) end-to-end via Web, citations, reload, and cancel', async ({ page }) => {
  test.setTimeout(240_000);

  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    console.log('[BROWSER_CONSOLE]', msg.type(), msg.text());
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => console.log('[BROWSER_PAGEERROR]', err.message));
  page.on('request', (req) => {
    if (req.url().includes('research')) console.log('[BROWSER_REQ]', req.method(), req.url());
  });

  await login(page);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20_000 });
  await page.waitForLoadState('networkidle');

  // Start a clean conversation so prior workspace tasks/contexts do not interfere
  await page.getByRole('button', { name: 'Hội thoại mới', exact: true }).click();
  await expect(page.getByText(/Đang chờ bạn đặt câu hỏi|Hỏi đáp kiến thức/i).first()).toBeVisible({ timeout: 10_000 }).catch(() => {});

  // 1. Open Deep Research panel
  const researchBtn = page.getByRole('button', { name: 'Nghiên cứu công nghệ' });
  await expect(researchBtn).toBeVisible({ timeout: 20_000 });
  await researchBtn.click();

  const panel = page.getByRole('region', { name: 'Tư vấn Nghiên cứu Ứng dụng & Công nghệ' });
  await expect(panel).toBeVisible();

  // 2. Select comparison mode and submit real research goal with approved PostgreSQL 16 documentation seed
  await panel.getByRole('button', { name: 'So sánh công nghệ' }).click();
  await panel.getByRole('textbox', { name: /Mục tiêu nghiên cứu/i }).fill(
    'Kiểm tra xem PostgreSQL 16 có hỗ trợ logical replication từ standby server hay không theo tài liệu chính thức.',
  );
  await panel.getByLabel(/Ràng buộc phiên bản/i).fill('16');
  await panel.getByLabel(/URL gợi ý 1/i).fill('https://www.postgresql.org/docs/16/release-16.html');
  await acceptResearchConsent(page);
  const startBtn = panel.getByRole('button', { name: 'Bắt đầu nghiên cứu' });
  await expect(startBtn).toBeEnabled();
  const [postRes] = await Promise.all([
    page.waitForResponse((res) => res.url().includes('/research') && res.request().method() === 'POST', { timeout: 15_000 }),
    startBtn.click(),
  ]);
  expect(postRes.status()).toBe(202);

  // 3. Wait for real pipeline completion and Agent 2 -> Agent 1 handoff (JOIN_RESEARCH)
  await expect(panel.getByText('Đã bàn giao cho Agent 1')).toBeVisible({ timeout: 150_000 });
  await expect(panel.getByText('Kết luận chính')).toBeVisible();

  // Verify real vetted citation link from PostgreSQL docs
  const citationLink = panel.locator('a[href^="https://www.postgresql.org/"]').first();
  await expect(citationLink).toBeVisible();
  await expect(citationLink).toHaveAttribute('target', '_blank');
  await expect(citationLink).toHaveAttribute('rel', /noopener/);

  // 4. Verify Agent 1 follow-up turn consumes Agent 2 findings in the same conversation
  const followUpText = 'Dựa trên kết quả nghiên cứu vừa rồi về PostgreSQL 16, hãy tóm tắt ngắn gọn tham số hoặc lưu ý quan trọng nhất cho tôi.';
  await page.getByRole('textbox', { name: 'Câu hỏi hoặc lệnh cho trợ lý AI' }).fill(followUpText);
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  const followUpArticle = page.locator('article').filter({ has: page.getByText(followUpText, { exact: true }) });
  await expect(followUpArticle).toContainText(/wal_level|logical|standby|PostgreSQL 16/i, { timeout: 60_000 });

  // 5. Verify reload persistence for both Research panel and Agent 1 handoff timeline
  await page.reload();
  await expect(page.locator('article').filter({ hasText: 'PostgreSQL 16' }).first()).toBeVisible({ timeout: 20_000 });
  await page.getByRole('button', { name: 'Nghiên cứu công nghệ' }).click();
  const reloadedPanel = page.getByRole('region', { name: 'Tư vấn Nghiên cứu Ứng dụng & Công nghệ' });
  await expect(reloadedPanel.locator('a[href^="https://www.postgresql.org/"]').first()).toBeVisible({ timeout: 20_000 });

  // 6. Verify cancel flow on a new research task and wait until terminal before ending Test 1
  await reloadedPanel.getByRole('button', { name: 'So sánh công nghệ' }).click();
  await reloadedPanel.getByRole('textbox', { name: /Mục tiêu nghiên cứu/i }).fill(
    'So sánh WCAG 2.2 Focus Appearance theo tài liệu W3C chính thức.',
  );
  await reloadedPanel.getByLabel(/URL gợi ý 1/i).fill('https://www.w3.org/TR/WCAG22/');
  await acceptResearchConsent(page);
  await Promise.all([
    page.waitForResponse((res) => res.url().includes('/research') && res.request().method() === 'POST', { timeout: 15_000 }),
    reloadedPanel.getByRole('button', { name: 'Bắt đầu nghiên cứu' }).click(),
  ]);

  const cancelBtn = reloadedPanel.getByRole('button', { name: 'Dừng nghiên cứu' });
  await expect(cancelBtn).toBeVisible({ timeout: 15_000 });
  const cancelResponse = page.waitForResponse((res) => res.url().includes('/cancel') && res.request().method() === 'POST', { timeout: 15_000 });
  await cancelBtn.click();
  await reloadedPanel.getByRole('dialog').getByRole('button', { name: 'Xác nhận dừng nghiên cứu' }).click();
  const cancelRes = await cancelResponse;
  expect(cancelRes.ok()).toBe(true);
  await expect(reloadedPanel.getByText('Đã dừng', { exact: true }).first()).toBeVisible({ timeout: 15_000 });

  // Zero raw backend/provider errors leaked to browser console
  expect(consoleErrors.filter((e) => /stack|prisma|sql|apikey|secret/i.test(e))).toEqual([]);
});

test('Phase 3 REAL LIVE: App Technology Blueprint mode with constraints, Catalog links, Copy Markdown, and Agent 1 follow-up', async ({ page }) => {
  test.setTimeout(240_000);

  const consoleErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  await login(page);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 20_000 });
  await page.waitForLoadState('networkidle');

  await page.getByRole('button', { name: 'Hội thoại mới', exact: true }).click();
  const researchBtn = page.getByRole('button', { name: 'Nghiên cứu công nghệ' });
  await expect(researchBtn).toBeVisible({ timeout: 20_000 });
  await researchBtn.click();

  const panel = page.getByRole('region', { name: 'Tư vấn Nghiên cứu Ứng dụng & Công nghệ' });
  await expect(panel).toBeVisible();
  await expect(panel.getByRole('button', { name: 'Tư vấn xây App (Blueprint)' })).toHaveAttribute('aria-pressed', 'true');

  await panel.getByRole('textbox', { name: /Mục tiêu nghiên cứu/i }).fill(
    'Nhóm 2 sinh viên làm web đặt lịch phòng khám nha khoa trong 6 tuần, ngân sách 0đ Free Tier, cần đăng nhập an toàn theo OWASP và lưu lịch hẹn ACID trên PostgreSQL 16.',
  );
  await panel.getByLabel(/Quy mô đội ngũ/i).fill('2 sinh viên');
  await panel.getByLabel(/Trình độ/i).selectOption('BEGINNER');
  await panel.getByLabel(/Thời gian MVP/i).fill('6 tuần');
  await panel.getByLabel(/Ngân sách/i).fill('0đ Free Tier');
  await panel.getByLabel(/Ràng buộc phiên bản/i).fill('16');
  await acceptResearchConsent(page);

  const startBtn = panel.getByRole('button', { name: 'Bắt đầu nghiên cứu' });
  const [postRes] = await Promise.all([
    page.waitForResponse((res) => res.url().includes('/research') && res.request().method() === 'POST', { timeout: 15_000 }),
    startBtn.click(),
  ]);
  expect(postRes.status()).toBe(202);

  await expect(panel.getByText('Đã bàn giao cho Agent 1')).toBeVisible({ timeout: 150_000 });
  await expect(panel.getByText('Kết luận chính')).toBeVisible();
  await expect(panel.getByRole('button', { name: /Sao chép Blueprint \(Markdown\)/i })).toBeVisible();

  // Expect structured AppTechnologyBlueprint sections when blueprint is generated
  await expect(panel.getByText(/Kiến trúc đề xuất:/i)).toBeVisible({ timeout: 10_000 });
  await expect(panel.getByText(/Tech Stack đề xuất & Trade-offs/i)).toBeVisible();
  await expect(panel.getByText(/Kỹ năng cần học & Liên kết Catalog NexEdu/i)).toBeVisible();

  // Verify Agent 1 follow-up answers constraint change based on the handed-off blueprint
  const followUpText = 'Nếu nhóm chỉ còn 1 người và thời gian rút xuống 2 tuần, tôi nên cắt giảm phần nào trong Blueprint vừa rồi?';
  await page.getByRole('textbox', { name: 'Câu hỏi hoặc lệnh cho trợ lý AI' }).fill(followUpText);
  await page.getByRole('button', { name: 'Gửi', exact: true }).click();
  const followUpArticle = page.locator('article').filter({ has: page.getByText(followUpText, { exact: true }) });
  await expect(followUpArticle).toContainText(/MVP|cắt giảm|ưu tiên|PostgreSQL|Module|Monolith/i, { timeout: 60_000 });

  expect(consoleErrors.filter((e) => /stack|prisma|sql|apikey|secret/i.test(e))).toEqual([]);
});
