import { test, expect, type Page, type APIRequestContext } from '@playwright/test';
import { randomUUID } from 'node:crypto';

const gateway = process.env.E2E_GATEWAY_URL || 'http://localhost:8000';
async function login(page: Page, email: string, destination: string) {
  await page.goto(`/login?returnTo=${encodeURIComponent(destination)}`);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(url => url.pathname !== '/login');
  await page.goto(destination);
}

test('Fresh Admin Unit reaches Learner; correction and withdrawal preserve pinned learning and review history', async ({ page, browser, request }) => {
  test.setTimeout(240_000);
  expect(process.env.E2E_SKIP_SEED).toBe('true');
  const key = randomUUID().replaceAll('-', '').slice(0, 16);
  const id = `unit.workflow-${key}`;
  const title = `Technical lifecycle ${key}`;
  const beforeText = `Technical original explanation ${key}. Development fixture only.`;
  const afterText = `Technical corrected explanation ${key}. Development fixture only.`;
  const studentContext = await browser.newContext({ baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000' });
  const studentPage = await studentContext.newPage();
  page.setDefaultTimeout(30_000);
  studentPage.setDefaultTimeout(30_000);
  async function authenticate(email: string) {
    const response = await request.post(`${gateway}/auth/login`, { data: { email, password: process.env.E2E_PASSWORD } });
    expect(response.status()).toBe(200);
    return { Authorization: `Bearer ${(await response.json()).data.accessToken}` };
  }
  const adminHeaders = await authenticate(process.env.E2E_ADMIN_EMAIL!);
  const reviewerHeaders = await authenticate('knowledge-reviewer@nexedu.test');
  const studentHeaders = await authenticate(process.env.E2E_STUDENT_FREE_EMAIL!);
  async function api(client: APIRequestContext, path: string, method = 'GET', data?: unknown, headers?: Record<string, string>) {
    const response = await client.fetch(`${gateway}${path}`, { method, headers, ...(data === undefined ? {} : { data }) });
    expect(response.ok(), `${method} ${path}: HTTP ${response.status()}`).toBe(true);
    return (await response.json()).data;
  }
  const state = () => api(request, '/course/api/admin/knowledge/state', 'GET', undefined, adminHeaders);
  async function approve() {
    const graph = await state();
    await api(request, '/course/api/admin/knowledge/review', 'POST', {
      expectedGraphRevision: graph.revision, decision: 'APPROVED',
      note: 'Independent development account verifies bounded technical lifecycle; no human validation claim.',
    }, reviewerHeaders);
  }
  async function publishInBrowser() {
    await approve();
    await page.reload();
    await page.getByRole('button', { name: 'Publish kiến thức', exact: true }).click();
    await expect(page.getByText('Đã publish graph.', { exact: true })).toBeVisible({ timeout: 30_000 });
  }
  let pathId: string | undefined;
  let created = false;
  const baseline = await api(request, '/course/api/public/knowledge/nodes');
  const sql = await api(request, '/course/api/public/knowledge/nodes/unit.sql');
  const document = {
    id, kind: 'UNIT', title, summary: 'Bounded development workflow fixture; archive after technical acceptance.',
    domains: ['development'], technologies: [], language: 'en', competency: ['Verify editorial and learner handoff'],
    content: structuredClone(sql.content),
  };
  document.content.coreIdeas[0].explanation = beforeText;
  try {
    await login(page, process.env.E2E_ADMIN_EMAIL!, '/admin/knowledge');
    await page.getByLabel('ID', { exact: true }).fill(id);
    await page.getByLabel('Cấp', { exact: true }).selectOption('UNIT');
    await page.getByText('JSON nâng cao (tùy chọn)', { exact: true }).click();
    await page.getByLabel('JSON nâng cao', { exact: true }).fill(JSON.stringify(document));
    await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect(page.getByText('Đã tạo bản nháp kiến thức.', { exact: true })).toBeVisible({ timeout: 30_000 });
    created = true;
    expect((await request.get(`${gateway}/course/api/public/knowledge/nodes/${id}`)).status()).toBe(404);
    await publishInBrowser();
    const published = await api(request, `/course/api/public/knowledge/nodes/${id}`);
    await login(studentPage, process.env.E2E_STUDENT_FREE_EMAIL!, `/knowledge?kind=UNIT&q=${key}`);
    await expect(studentPage.getByText(title, { exact: true })).toBeVisible({ timeout: 30_000 });
    await studentPage.locator(`a[href="/knowledge/${id}"]`).click();
    await expect(studentPage.getByText(beforeText, { exact: true })).toBeVisible();
    await studentPage.getByRole('link', { name: 'Tạo lộ trình từ đây', exact: true }).click();
    await studentPage.getByLabel('Tên lộ trình', { exact: true }).fill(title);
    await expect(studentPage.getByLabel('Điểm bắt đầu', { exact: true })).toHaveValue(id);
    await studentPage.getByRole('region', { name: 'Bắt đầu từ Knowledge Graph', exact: true }).getByRole('button', { name: 'Xem trước', exact: true }).click();
    await expect(studentPage.getByRole('button', { name: 'Tạo từ điểm bắt đầu', exact: true })).toBeEnabled();
    await studentPage.getByRole('button', { name: 'Tạo từ điểm bắt đầu', exact: true }).click();
    await studentPage.waitForURL(url => /\/dashboard\/knowledge-paths\/[^/]+$/.test(url.pathname));
    pathId = new URL(studentPage.url()).pathname.split('/').at(-1)!;
    await expect(studentPage.getByText(beforeText, { exact: true })).toBeVisible();
    await studentPage.getByRole('link', { name: 'Ôn tập Unit này', exact: true }).click();
    await studentPage.waitForURL(url => url.pathname === `/dashboard/knowledge-paths/${pathId}/review`);
    await expect(studentPage.getByRole('heading', { name: 'Ôn tập trong lộ trình', exact: true })).toBeVisible();
    await studentPage.getByRole('radio', { name: 'COUNT(*) counts rows; COUNT(column) skips NULL values.', exact: true }).check();
    await studentPage.getByRole('button', { name: 'Gửi câu trả lời', exact: true }).click();
    await expect(studentPage.getByText('Đã lưu lượt tự kiểm tra. Kết quả này không tạo mastery.', { exact: true })).toBeVisible();
    const pathRoute = `/learning/api/knowledge-learning-paths/${pathId}`;
    const reviewsBefore = await api(request, `${pathRoute}/reviews`, 'GET', undefined, studentHeaders);
    expect(reviewsBefore).toHaveLength(1);
    expect(reviewsBefore[0]).toMatchObject({ graphRevision: published.graphRevision, affectsMastery: false });
    const pathBefore = await api(request, pathRoute, 'GET', undefined, studentHeaders);
    await page.getByRole('button', { name: new RegExp(title) }).click();
    // Use the same structured editor with an exact revision; public serving stays on the prior publication.
    await page.getByText('JSON nâng cao (tùy chọn)', { exact: true }).click();
    const corrected = structuredClone(document);
    corrected.content.coreIdeas[0].explanation = afterText;
    await page.getByLabel('JSON nâng cao', { exact: true }).fill(JSON.stringify(corrected));
    await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect(page.getByText('Đã lưu bản nháp kiến thức.', { exact: true })).toBeVisible({ timeout: 30_000 });
    expect((await api(request, `/course/api/public/knowledge/nodes/${id}`)).content.coreIdeas[0].explanation).toBe(beforeText);
    await publishInBrowser();
    await studentPage.goto(`/knowledge/${id}`);
    await expect(studentPage.getByText(afterText, { exact: true })).toBeVisible();
    await studentPage.goto(`/dashboard/knowledge-paths/${pathId}`);
    await expect(studentPage.getByText(beforeText, { exact: true })).toBeVisible();
    await expect(studentPage.getByText(afterText, { exact: true })).toHaveCount(0);
    const pathAfter = await api(request, pathRoute, 'GET', undefined, studentHeaders);
    expect(pathAfter.graphRevision).toBe(pathBefore.graphRevision);
    expect(pathAfter.items).toEqual(pathBefore.items);
    expect(await api(request, `${pathRoute}/reviews`, 'GET', undefined, studentHeaders)).toEqual(reviewsBefore);
    await page.getByRole('button', { name: new RegExp(title) }).click();
    await page.getByRole('button', { name: 'Lưu trữ node', exact: true }).click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Lý do lưu trữ', { exact: true }).fill('Bounded technical fixture completed; preserve publications and learner history.');
    await dialog.getByRole('button', { name: 'Lưu trữ node', exact: true }).click();
    await expect(page.getByText('Đã lưu trữ node.', { exact: true })).toBeVisible({ timeout: 30_000 });
    expect((await request.get(`${gateway}/course/api/public/knowledge/nodes/${id}`)).status()).toBe(404);
    await studentPage.reload();
    await expect(studentPage.getByText(beforeText, { exact: true })).toBeVisible();
    expect(await api(request, `${pathRoute}/reviews`, 'GET', undefined, studentHeaders)).toEqual(reviewsBefore);
  } finally {
    const cleanupErrors: unknown[] = [];
    try {
      // Creation may commit before navigation exposes the ID. Reconcile only
      // this learner's uniquely named fixture instead of leaving an active path.
      const fixtureIds = new Set<string>(pathId ? [pathId] : []);
      try {
        const paths = await api(request, '/learning/api/knowledge-learning-paths', 'GET', undefined, studentHeaders);
        for (const path of paths.filter((path: { id: string; title: string }) => path.id === pathId || path.title === title)) fixtureIds.add(path.id);
      } catch (error) {
        // A known ID still permits exact-owner cleanup if listing is unavailable.
        if (!pathId) throw error;
      }
      for (const fixtureId of fixtureIds) {
        const path = await api(request, `/learning/api/knowledge-learning-paths/${fixtureId}`, 'GET', undefined, studentHeaders);
        if (path.status === 'ACTIVE') await api(request, `/learning/api/knowledge-learning-paths/${fixtureId}/archive`, 'POST', { expectedRevision: path.revision }, studentHeaders);
      }
    } catch (error) { cleanupErrors.push(error); }
    try {
      const rows = await api(request, '/course/api/admin/knowledge/nodes', 'GET', undefined, adminHeaders);
      const fixture = rows.find((row: { id: string }) => row.id === id);
      if (fixture) {
        created = true;
        if (fixture.status !== 'ARCHIVED') await api(request, `/course/api/admin/knowledge/nodes/${id}/archive`, 'POST', {
          expectedGraphRevision: (await state()).revision, reason: 'Cleanup exact generated technical lifecycle fixture only.',
        }, adminHeaders);
      }
      if (created) {
        await approve();
        await api(request, '/course/api/admin/knowledge/publish', 'POST', { expectedGraphRevision: (await state()).revision }, adminHeaders);
        const restored = await api(request, '/course/api/public/knowledge/nodes');
        expect(restored.nodes.map((node: { id: string }) => node.id)).toEqual(baseline.nodes.map((node: { id: string }) => node.id));
      }
    } catch (error) { cleanupErrors.push(error); }
    try { await studentContext.close(); } catch (error) { cleanupErrors.push(error); }
    if (cleanupErrors.length) throw new AggregateError(cleanupErrors, 'Technical fixture cleanup failed after attempting both owners and browser closure');
  }
});
