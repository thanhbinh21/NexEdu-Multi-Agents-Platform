import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import pg from 'pg';

const gateway = process.env.E2E_GATEWAY_URL || 'http://localhost:8000';
async function authenticate(request: APIRequestContext, email: string) {
  const response = await request.post(`${gateway}/auth/login`, { data: { email, password: process.env.E2E_PASSWORD } });
  expect(response.status()).toBe(200);
  const identity = (await response.json()).data;
  return { headers: { Authorization: `Bearer ${identity.accessToken}` }, id: identity.user.id };
}
async function login(page: Page, email: string, destination: string) {
  await page.goto(`/login?returnTo=${encodeURIComponent(destination)}`);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(url => url.pathname !== '/login');
  await page.goto(destination);
}
async function courseDb() {
  const { resolveDevelopmentTarget, verifyDevelopmentTarget } = await new Function('url', 'return import(url)')(
    pathToFileURL(resolve('scripts/lib/development-targets.mjs')).href,
  );
  const target = resolveDevelopmentTarget('course', { includeGenericOverrides: false });
  await verifyDevelopmentTarget(target);
  const db = new pg.Client({ connectionString: target.connectionString });
  await db.connect();
  return db;
}
function contribution(key: string, graphRevision: number) {
  const sources = [{ uri: 'https://www.rfc-editor.org/rfc/rfc9110.html', title: 'HTTP Semantics', version: 'RFC 9110',
    reviewedAt: new Date().toISOString(), useBasis: 'REFERENCE_LINK_ONLY', attribution: 'IETF; external reference link only.' }];
  return {
    key, title: `Technical canonical supplement ${key}`, description: 'Agent-generated development fixture, not human editorial validation.',
    goalId: 'TECHNOLOGY_UPDATE', targetClaims: [], requirements: [], prerequisites: [], sourceReferences: sources,
    contributionMetadata: { schemaVersion: 1, author: { kind: 'CREATOR' }, scopeSummary: 'Optional technical example supplement.',
      rights: { basis: 'ORIGINAL_CREATOR_CONTENT', evidenceReference: 'Original development fixture.', hostingGranted: true,
        retainPublishedVersions: true, maintenanceAllowed: false, terms: 'Technical regression content; clean up only this generated fixture.' },
      relations: [
        { kind: 'ALTERNATIVE_EXPLANATION', knowledgeTarget: { nodeId: 'unit.sql', nodeKind: 'UNIT', graphRevision },
          rationale: 'A development example mapped to the exact published canonical Unit.' },
        { kind: 'CORRECTION_PROPOSAL', knowledgeTarget: { nodeId: 'unit.sql', nodeKind: 'UNIT', graphRevision },
          rationale: 'Technical correction proposal for review; acceptance never edits canonical content.' },
      ] },
    units: [{ key: 'TECHNICAL_EXAMPLE', title: 'Optional technical example', order: 0, conceptKey: 'technical-canonical-supplement',
      summary: 'Development fixture for optional knowledge resource integration.', mentalModel: 'Canonical knowledge remains independent from optional Creator explanations.',
      examples: ['Read the canonical Unit first.'], counterexamples: ['Do not replace canonical knowledge with a supplement.'],
      misconceptions: ['Reading a supplement does not establish mastery.'], tradeoffs: ['Optional resources can become unavailable.'],
      verificationCues: ['Check exact relation review and canonical availability.'], assessmentBlueprint: { claims: [], rubric: [] },
      sourceReferences: sources, freshnessAt: new Date().toISOString(), estimatedMinutes: 5 }],
  };
}

test('Canonical contribution uses exact target review, remains claimless, publishes and withdraws independently of core knowledge', async ({ request, page, browser }) => {
  test.setTimeout(180_000);
  expect(process.env.E2E_SKIP_SEED).toBe('true');
  const creator = await authenticate(request, process.env.E2E_INSTRUCTOR_EMAIL!);
  const student = await authenticate(request, process.env.E2E_STUDENT_FREE_EMAIL!);
  const adminContext = await browser.newContext({ baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000' });
  const graph = await request.get(`${gateway}/course/api/public/knowledge/nodes`);
  expect(graph.status()).toBe(200);
  const graphRevision = (await graph.json()).data.graphRevision;
  const key = `CORE_WORKFLOW_${randomUUID().replaceAll('-', '').toUpperCase()}`;
  const input = contribution(key, graphRevision);
  const db = await courseDb();
  let versionId: string | undefined;
  const versionUrl = () => `${gateway}/course/api/creator/goal-pack-versions/${versionId}`;
  async function read() {
    const response = await request.get(versionUrl(), { headers: creator.headers });
    expect(response.status()).toBe(200);
    return (await response.json()).data;
  }
  try {
    const created = await request.post(`${gateway}/course/api/creator/goal-packs`, { headers: creator.headers, data: input });
    expect(created.status()).toBe(201);
    versionId = (await created.json()).data.id;
    await login(page, process.env.E2E_INSTRUCTOR_EMAIL!, `/instructor/learning-packs?versionId=${versionId}`);
    const target = page.getByLabel('Knowledge Module hoặc Unit của quan hệ 1', { exact: true });
    await expect(target).toBeEnabled({ timeout: 30_000 });
    await expect(target).toHaveValue('unit.sql');
    await target.selectOption('module.relational-data');
    await target.selectOption('unit.sql');
    const beforeUiSave = (await read()).updatedAt;
    await page.getByRole('button', { name: 'Lưu draft', exact: true }).click();
    await expect.poll(async () => (await read()).updatedAt).not.toBe(beforeUiSave);
    await expect.poll(async () => (await read()).contributionMetadata.relations[0].knowledgeTarget).toEqual({ nodeId: 'unit.sql', nodeKind: 'UNIT', graphRevision });
    await expect(page.getByRole('button', { name: 'Lưu draft', exact: true })).toBeEnabled();
    expect((await request.post(`${gateway}/course/api/admin/contribution-pack-versions/${versionId}/review`, {
      headers: student.headers, data: { expectedUpdatedAt: (await read()).updatedAt, note: 'Unauthorized development review', relationDecisions: [] },
    })).status()).toBe(403);
    const unreviewed = await read();
    expect((await request.post(`${gateway}/course/api/goal-pack-versions/${versionId}/publish`, {
      headers: creator.headers, data: { expectedUpdatedAt: unreviewed.updatedAt },
    })).status()).toBe(409);
    const adminPage = await adminContext.newPage();
    await login(adminPage, process.env.E2E_ADMIN_EMAIL!, '/admin/knowledge');
    await adminPage.getByRole('button', { name: `Mở đánh giá ${input.title} phiên bản 1`, exact: true }).click();
    await expect(adminPage.getByLabel('Quyết định liên kết 1', { exact: true })).toBeEnabled({ timeout: 30_000 });
    await expect(adminPage.getByText(`UNIT · unit.sql · Knowledge revision r${graphRevision}`, { exact: true })).toHaveCount(2);
    await adminPage.getByText('Chi tiết nội dung Unit', { exact: true }).click();
    await adminPage.getByText('Cách hiểu cốt lõi', { exact: true }).click();
    await expect(adminPage.getByText(/Canonical knowledge remains independent from optional Creator explanations/)).toBeVisible();
    await expect(adminPage.getByText(input.description, { exact: false })).toBeVisible();
    await expect(adminPage.getByText('Platform được bảo trì nội dung:', { exact: true }).locator('..')).toContainText('Không được phép');
    const reviewNote = adminPage.getByLabel('Ghi chú đánh giá', { exact: true });
    await reviewNote.fill('Retain in-progress technical review across refresh.');
    const reloadInbox = adminPage.getByRole('button', { name: 'Tải lại hộp thư đóng góp Creator', exact: true });
    await reloadInbox.click();
    await expect(adminPage.getByText('Đã tải lại danh sách và revision draft hiện tại.', { exact: true })).toBeVisible();
    await expect(reviewNote).toHaveValue('Retain in-progress technical review across refresh.');
    let failedDetail = false;
    await adminPage.route('**/admin/knowledge**', async route => {
      if (!failedDetail && route.request().method() === 'POST' && route.request().postData()?.includes(versionId!)) {
        failedDetail = true;
        await route.abort('failed');
      } else await route.continue();
    });
    await reloadInbox.click();
    await expect.poll(() => failedDetail).toBe(true);
    await expect(reviewNote).toBeEnabled({ timeout: 30_000 });
    await expect(reviewNote).toHaveValue('Retain in-progress technical review across refresh.');
    await reloadInbox.click();
    await expect(adminPage.getByText('Đã tải lại danh sách và revision draft hiện tại.', { exact: true })).toBeVisible();
    const refreshedDraft = await read();
    const revisedDescription = `${input.description} Revised during technical review.`;
    const revised = await request.put(versionUrl(), { headers: creator.headers, data: {
      ...input, description: revisedDescription, expectedUpdatedAt: refreshedDraft.updatedAt,
    } });
    expect(revised.status()).toBe(200);
    await reloadInbox.click();
    await expect(adminPage.getByText('Draft đã đổi revision. Hãy đọc lại nội dung và nhập quyết định cho revision mới.', { exact: true })).toBeVisible();
    await expect(reviewNote).toHaveValue('');
    await expect(adminPage.getByText(revisedDescription, { exact: false })).toBeVisible();
    await adminPage.getByLabel('Quyết định liên kết 1', { exact: true }).selectOption('ACCEPTED');
    await adminPage.getByLabel('Ghi chú liên kết 1', { exact: true }).fill('Technical exact relation review only.');
    await adminPage.getByLabel('Quyết định liên kết 2', { exact: true }).selectOption('ACCEPTED');
    await adminPage.getByLabel('Ghi chú liên kết 2', { exact: true }).fill('Review proposal only; canonical correction remains a separate editorial operation.');
    await adminPage.getByLabel('Ghi chú đánh giá', { exact: true }).fill('Agent-generated technical review; human validation pending.');
    await adminPage.getByRole('button', { name: 'Lưu đánh giá biên tập', exact: true }).click();
    await expect.poll(async () => (await read()).updatedAt).not.toBe(unreviewed.updatedAt);
    const reviewed = await read();
    expect(reviewed.status).toBe('DRAFT');
    await page.reload();
    await expect(page.getByRole('button', { name: 'Preflight', exact: true })).toBeEnabled({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Preflight', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Xuất bản', exact: true })).toBeEnabled({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Xuất bản', exact: true }).click();
    await expect.poll(async () => (await read()).status).toBe('PUBLISHED');
    await page.goto('/knowledge/unit.sql');
    const supplement = page.getByRole('link', { name: input.title, exact: true });
    await expect(supplement).toBeVisible();
    await expect(supplement).toHaveCount(1);
    const url = new URL((await supplement.getAttribute('href'))!, 'http://localhost:3000');
    expect(url.searchParams.get('versionId')).toBe(versionId);
    expect(url.searchParams.get('returnTo')).toBe('/knowledge/unit.sql');
    await expect(page.getByText(`Liên kết được duyệt theo Knowledge revision r${graphRevision}.`, { exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Kiến thức trọng tâm', exact: true })).toBeVisible();
    const current = await read();
    const withdrawn = await request.post(`${versionUrl()}/withdraw`, { headers: creator.headers, data: {
      expectedUpdatedAt: current.updatedAt, reason: 'Technical fixture completed; withdraw optional supplement.', commandId: `${key}-withdraw`,
    } });
    expect(withdrawn.status()).toBe(200);
    await page.reload();
    await expect(page.getByRole('link', { name: input.title, exact: true })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: 'Kiến thức trọng tâm', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Câu hỏi ôn tập', exact: true })).toBeVisible();
    const after = await request.get(`${gateway}/course/api/public/knowledge/nodes`);
    expect((await after.json()).data.graphRevision).toBe(graphRevision);
  } finally {
    // Delete only the unique task-generated pack; no historical fixture is selected.
    await db.query('DELETE FROM goal_learning_packs WHERE key = $1 AND owner_id = $2', [key, creator.id]);
    await db.end();
    await adminContext.close();
  }
});
