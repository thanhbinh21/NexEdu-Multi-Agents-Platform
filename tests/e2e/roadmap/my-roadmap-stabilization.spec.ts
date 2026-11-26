import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import AxeBuilder from '@axe-core/playwright';
import { test, expect as baseExpect, type Page } from '@playwright/test';
import type { PersonalRoadmapView, RoadmapDataset } from '@lms/types';

// Each journey owns its account so completion never rewrites reusable learner history.
let actorId: string | undefined;
const expect = baseExpect.configure({ timeout: 30_000 });
test.setTimeout(180_000);
const origin = process.env.E2E_BASE_URL || 'http://localhost:3000';
async function read(page: Page, id: string): Promise<PersonalRoadmapView> {
  const response = await page.request.get(`/api/my-roadmaps/${id}`);
  expect(response.status()).toBe(200);
  return (await response.json()).data;
}
async function saveStatus(page: Page, status: 'LEARNING' | 'COMPLETED') {
  await page.getByRole('combobox', { name: 'Trạng thái', exact: true }).click();
  await page.getByRole('option', { name: status === 'LEARNING' ? 'Đang học' : 'Đã hoàn thành', exact: true }).click();
  const saved = page.waitForResponse(r => r.url().endsWith('/progress') && r.request().method() === 'PUT');
  await page.getByRole('button', { name: 'Lưu tiến độ', exact: true }).click();
  const result = await saved;
  expect(result.status()).toBe(200);
  const planId = new URL(result.url()).pathname.split('/').at(-2)!;
  const { cursorPlacementId } = result.request().postDataJSON();
  await expect.poll(async () => (await read(page, planId)).progress.statuses?.[cursorPlacementId]).toBe(status);
}
async function accessibility(page: Page) {
  const result = await new AxeBuilder({ page }).include('main').analyze();
  expect(result.violations.filter(v => ['critical', 'serious'].includes(v.impact ?? '')).map(v => ({ id: v.id, targets: v.nodes.map(n => n.target) }))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}
test.beforeEach(async ({ page }) => {
  const email = `stabilization-${randomUUID()}@nexedu.test`;
  const password = `Development!${randomUUID()}`;
  const session = await createDevelopmentSession({ email, password, name: 'Roadmap technical acceptance' });
  actorId = session.user.id;
  await page.goto('/login?returnTo=%2Fmy-roadmaps');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(u => u.pathname === '/my-roadmaps', { waitUntil: 'domcontentloaded' });
});
test.afterEach(async () => {
  if (!actorId) return;
  if (process.env.E2E_PRESERVE_CAREER_FIXTURES === 'true') { actorId = undefined; return; }
  const { resolveAndVerifyDevelopmentTargets } = await new Function('specifier', 'return import(specifier)')(pathToFileURL(path.resolve('scripts/lib/development-targets.mjs')).href);
  const targets = await resolveAndVerifyDevelopmentTargets(['learning', 'auth'], { includeGenericOverrides: false });
  for (const service of ['learning', 'auth']) {
    const db = new pg.Client({ connectionString: targets.find((t: { service: string }) => t.service === service).connectionString });
    await db.connect();
    try {
      await db.query('BEGIN');
      if (service === 'learning') {
        await db.query('DELETE FROM skill_support_requests WHERE owner_id = $1', [actorId]);
        await db.query('DELETE FROM personal_roadmap_commands WHERE owner_id = $1', [actorId]);
        await db.query('DELETE FROM personal_roadmaps WHERE owner_id = $1', [actorId]);
        await db.query('DELETE FROM roadmap_item_progress WHERE user_id = $1', [actorId]);
        await db.query('DELETE FROM roadmap_progress_states WHERE user_id = $1', [actorId]);
        await db.query('DELETE FROM roadmap_cursors WHERE user_id = $1', [actorId]);
      } else {
        await db.query('DELETE FROM refresh_tokens WHERE user_id = $1', [actorId]);
        await db.query('DELETE FROM users WHERE id = $1', [actorId]);
      }
      await db.query('COMMIT');
    } catch (error) { await db.query('ROLLBACK'); throw error; }
    finally { await db.end(); }
  }
  actorId = undefined;
});

test('A Follow canonical → learn → review → resume → complete survives reload @a11y', async ({ page }) => {
  const response = await page.request.get('http://localhost:8000/course/api/public/roadmaps');
  const dataset: RoadmapDataset = (await response.json()).data.dataset;
  const source = dataset.roadmaps.find(r => r.slug === 'typescript')!;
  expect(source.placements.length).toBeGreaterThan(0);
  await page.goto(`/my-roadmaps/new?source=${source.id}`);
  await page.getByRole('button', { name: 'Xem nội dung', exact: true }).click();
  const created = page.waitForResponse(r => r.url().endsWith('/api/my-roadmaps') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Theo dõi roadmap này', exact: true }).click();
  await page.getByRole('dialog', { name: 'Thêm vào Lộ trình của tôi?' }).getByRole('button', { name: 'Xác nhận theo dõi' }).click();
  const creation = await created;
  expect(creation.status()).toBe(201);
  const id = (await creation.json()).data.planId;
  await page.waitForURL(u => u.pathname === `/my-roadmaps/${id}`, { waitUntil: 'domcontentloaded' });
  const initial = await read(page, id);
  expect(initial.document.placements.map(p => p.ref)).toEqual(source.placements.map(p => ({ kind: 'CANONICAL', itemId: p.itemId })));
  const first = initial.document.placements[0];
  await page.goto(`/my-roadmaps/${id}/items/${encodeURIComponent(first.id)}`);
  await saveStatus(page, 'LEARNING');
  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Trạng thái', exact: true })).toHaveText('Đang học');
  await page.getByRole('link', { name: 'Ôn câu hỏi Node này', exact: true }).click();
  await page.getByRole('button', { name: 'Mở đáp án', exact: true }).click();
  await expect(page.locator('#review-answer')).toBeVisible();
  await page.getByRole('button', { name: 'Tiếp tục học', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Tiếp tục học', exact: true })).toHaveAttribute('href', `/my-roadmaps/${id}/items/${encodeURIComponent(first.id)}`);
  for (const placement of initial.document.placements) {
    await page.goto(`/my-roadmaps/${id}/items/${encodeURIComponent(placement.id)}`);
    await saveStatus(page, 'COMPLETED');
  }
  await page.goto(`/my-roadmaps/${id}`);
  await expect(page.getByText('Đã hoàn thành toàn bộ lộ trình', { exact: true })).toBeVisible();
  const completed = await read(page, id);
  expect(completed.summary.percent).toBe(100);
  expect(completed.document.placements.every(p => completed.progress.statuses?.[p.id] === 'COMPLETED')).toBe(true);
  await page.reload();
  await expect(page.getByText('Đã hoàn thành toàn bộ lộ trình', { exact: true })).toBeVisible();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await accessibility(page);
  }
  const unchanged = (await (await page.request.get('http://localhost:8000/course/api/public/roadmaps')).json()).data.dataset;
  expect(unchanged).toEqual(dataset);
});

test('B support resolution relinks once, preserves learner context and recovers a lost ACK @a11y', async ({ page, browser }) => {
  const catalog = (await (await page.request.get('http://localhost:8000/course/api/public/roadmaps')).json()).data.dataset;
  const label = `Development Docker goal ${randomUUID()}`;
  const created = await page.request.post('/api/my-roadmaps', { headers: { Origin: origin }, data: { commandId: randomUUID(), mode: 'BLANK', title: label } });
  expect(created.status()).toBe(201);
  const id = (await created.json()).data.planId;
  const initial = await read(page, id);
  const privateId = randomUUID(), oldPlacementId = `private.${privateId}`;
  initial.document.privateItems.push({ id: privateId, title: label, description: '', purpose: 'UNSUPPORTED_SKILL' });
  initial.document.placements.push({ id: oldPlacementId, ref: { kind: 'PRIVATE', privateItemId: privateId }, groupId: initial.document.groups[0].id, order: 0, importance: 'REQUIRED', context: 'Development learner goal' });
  expect((await page.request.put(`/api/my-roadmaps/${id}`, { headers: { Origin: origin }, data: { commandId: randomUUID(), expectedRevision: initial.revision, title: initial.title, document: initial.document } })).status()).toBe(200);
  const before = await read(page, id);
  expect((await page.request.put(`/api/my-roadmaps/${id}/progress`, { headers: { Origin: origin }, data: { commandId: randomUUID(), expectedPlanRevision: before.revision, expectedProgressRevision: before.progress.progressRevision, cursorPlacementId: oldPlacementId, placementContext: { placementId: oldPlacementId, note: 'Keep this learner note', skipped: true } } })).status()).toBe(200);
  await page.goto(`/my-roadmaps/${id}/items/${oldPlacementId}`);
  const request = page.waitForResponse(r => r.url().endsWith('/api/skill-support-requests') && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Gửi yêu cầu bổ sung nội dung', exact: true }).click();
  await page.getByRole('dialog', { name: 'Gửi yêu cầu bổ sung?' }).getByRole('button', { name: 'Gửi yêu cầu' }).click();
  const requested = await request;
  expect(requested.status()).toBe(201);
  const requestId = (await requested.json()).data.id;
  await expect(page.getByText('Yêu cầu đang chờ duyệt', { exact: true })).toBeVisible();
  const adminContext = await browser.newContext();
  try {
    const admin = await adminContext.newPage();
    await admin.goto('/login?returnTo=%2Fadmin');
    await admin.getByLabel('Email', { exact: true }).fill(process.env.E2E_ADMIN_EMAIL!);
    await admin.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await admin.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await admin.waitForURL(u => u.pathname === '/admin');
    await admin.goto('/admin/skill-support-requests');
    await admin.getByRole('textbox', { name: 'Tìm yêu cầu', exact: true }).fill(requestId);
    await admin.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
    await admin.getByRole('button', { name: label, exact: true }).click();
    await admin.getByLabel('Trạng thái xử lý', { exact: true }).click();
    await admin.getByRole('option', { name: 'Đã có nội dung', exact: true }).click();
    await expect(admin.getByRole('button', { name: 'Lưu xử lý', exact: true })).toBeDisabled();
    await admin.getByLabel('Tìm Item', { exact: true }).fill('Docker');
    await admin.getByRole('checkbox', { name: 'Docker', exact: true }).check();
    const triage = admin.waitForResponse(r => r.url().endsWith(`/api/admin/skill-support-requests/${requestId}`) && r.request().method() === 'PATCH');
    await admin.getByRole('button', { name: 'Lưu xử lý', exact: true }).click();
    expect((await triage).status()).toBe(200);
    await expect(admin.getByRole('status').filter({ hasText: 'Đã lưu xử lý' })).toBeVisible();
    await accessibility(admin);
  } finally { await adminContext.close(); }
  await page.reload();
  await expect(page.getByText('Đã có nội dung chuẩn', { exact: true })).toBeVisible();
  const bodies: unknown[] = [];
  let committed = false;
  await page.route(`**/api/my-roadmaps/${id}`, async route => {
    if (route.request().method() !== 'PUT') return route.continue();
    bodies.push(route.request().postDataJSON());
    if (committed) return route.continue();
    const response = await route.fetch();
    expect(response.status()).toBe(200);
    committed = true;
    await route.abort('failed');
  });
  await page.getByRole('button', { name: 'Liên kết với Node này', exact: true }).click();
  const confirmation = page.getByRole('dialog', { name: 'Liên kết mục học công khai?' });
  await expect(confirmation.getByText('Sau khi liên kết, số mục bắt buộc sẽ đổi từ 0 thành 1.', { exact: true })).toBeVisible();
  expect(bodies).toHaveLength(0);
  await confirmation.getByRole('button', { name: 'Xác nhận và liên kết', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Thử lại đúng yêu cầu', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Thử lại đúng yêu cầu', exact: true }).click();
  await page.waitForURL(u => u.pathname === `/my-roadmaps/${id}/items/canonical.docker`);
  expect(bodies).toHaveLength(2);
  expect(bodies[1]).toEqual(bodies[0]);
  const linked = await read(page, id);
  expect(linked.document.placements).toHaveLength(1);
  expect(linked.document.placements[0]).toMatchObject({ id: 'canonical.docker', importance: 'REQUIRED', origin: { roadmapId: expect.any(String) } });
  expect(linked.document.privateItems).toEqual(initial.document.privateItems);
  expect(linked.progress.notes['canonical.docker']).toContain('Keep this learner note');
  expect(linked.progress.notes['canonical.docker']).toContain('[Ghi chú bối cảnh]: Development learner goal');
  expect(linked.progress.skippedPlacementIds).toContain('canonical.docker');
  expect(linked.progress.cursorPlacementId).toBe('canonical.docker');
  expect(linked.progress.statuses['canonical.docker']).toBe('NOT_STARTED');
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Kiến thức cốt lõi', exact: true })).toBeVisible();
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await accessibility(page);
  }
  expect((await (await page.request.get('http://localhost:8000/course/api/public/roadmaps')).json()).data.dataset).toEqual(catalog);
});

test('B aggregate JD skills preserve shared progress, private notes, resume and completion @a11y', async ({ page }) => {
  const dataset: RoadmapDataset = (await (await page.request.get('http://localhost:8000/course/api/public/roadmaps')).json()).data.dataset;
  const dockerSource = dataset.roadmaps.find(roadmap => roadmap.id === 'roadmap.docker')!;
  const baselinePreviewResponse = await page.request.post('/api/my-roadmaps/preview', { headers: { Origin: origin }, data: { mode: 'CLONE', sourceRoadmapId: dockerSource.id } });
  expect(baselinePreviewResponse.status()).toBe(200);
  const baselinePreview = (await baselinePreviewResponse.json()).data;
  const baselineCreate = await page.request.post('/api/my-roadmaps', { headers: { Origin: origin }, data: {
    commandId: randomUUID(), title: 'Docker baseline for shared progress', mode: 'CLONE', sourceRoadmapId: dockerSource.id, sourceFingerprint: baselinePreview.sourceFingerprint, proposalId: baselinePreview.proposalId,
  } });
  expect(baselineCreate.status()).toBe(201);
  const baselineId = (await baselineCreate.json()).data.planId;
  const baseline = await read(page, baselineId);
  expect((await page.request.put('/api/my-roadmaps/' + baselineId + '/progress', { headers: { Origin: origin }, data: {
    commandId: randomUUID(), expectedPlanRevision: baseline.revision, expectedProgressRevision: baseline.progress.progressRevision,
    statusChange: { placementId: 'canonical.docker', status: 'REVIEWED' }, placementContext: { placementId: 'canonical.docker', note: 'Baseline plan private note' },
  } })).status()).toBe(200);

  await page.goto('/my-roadmaps/intelligence');
  await page.getByTestId('career-source-jd').fill('Required: TypeScript. Nice to have: Docker and Elixir.');
  await page.getByLabel('Đồng ý gửi nội dung để phân tích', { exact: true }).check();
  await page.getByTestId('career-analyze').click();
  await expect(page.getByRole('heading', { name: 'Rà soát kỹ năng', exact: true })).toBeVisible();
  await page.getByTestId('career-select-all').click();
  const previewPromise = page.waitForResponse(response => response.url().endsWith('/api/my-roadmaps/preview') && response.request().method() === 'POST');
  await page.getByTestId('career-match').click();
  const previewEnvelope = await previewPromise;
  expect(previewEnvelope.status()).toBe(200);
  const preview = (await previewEnvelope.json()).data;
  const expectedItems = new Set(['typescript-fundamentals', 'docker']);
  expect(new Set(preview.skillComposition.canonicalItems.map((item: { itemId: string }) => item.itemId))).toEqual(expectedItems);
  expect(preview.skillComposition.outcomes.find((outcome: { label: string }) => outcome.label === 'Elixir')).toMatchObject({ status: 'UNSUPPORTED', itemIds: [] });
  expect(preview.document.privateItems).toEqual([expect.objectContaining({ purpose: 'UNSUPPORTED_SKILL', title: 'Elixir' })]);
  const create = page.waitForResponse(response => response.url().endsWith('/api/my-roadmaps') && response.request().method() === 'POST');
  await page.getByTestId('career-create-my-roadmap').click();
  await page.getByRole('dialog', { name: 'Lưu lộ trình cá nhân?' }).getByRole('button', { name: 'Xác nhận lưu' }).click();
  const created = await create;
  expect(created.status()).toBe(201);
  const id = (await created.json()).data.planId;
  await page.waitForURL(url => url.pathname === '/my-roadmaps/' + id, { waitUntil: 'domcontentloaded' });
  const composed = await read(page, id);
  expect(composed.revision).toBe(1);
  expect(composed.sourceRoadmapId).toBeNull();
  expect(new Set(composed.document.placements.flatMap(placement => placement.ref.kind === 'CANONICAL' ? [placement.ref.itemId] : []))).toEqual(expectedItems);
  expect(composed.document.privateItems).toEqual(preview.document.privateItems);
  const docker = composed.document.placements.find(placement => placement.ref.kind === 'CANONICAL' && placement.ref.itemId === 'docker');
  expect(docker).toMatchObject({ importance: 'OPTIONAL', origin: { roadmapId: dockerSource.id } });
  expect(composed.progress.statuses?.['canonical.docker']).toBe('REVIEWED');
  expect(composed.progress.notes?.['canonical.docker']).toBeUndefined();
  await page.reload();
  expect((await read(page, id)).document).toEqual(composed.document);
  await page.goto(`/my-roadmaps/${id}/items/${encodeURIComponent(docker!.id)}`);
  await saveStatus(page, 'LEARNING');
  expect((await read(page, baselineId)).progress.statuses?.['canonical.docker']).toBe('LEARNING');
  expect((await read(page, baselineId)).progress.notes?.['canonical.docker']).toBe('Baseline plan private note');
  await page.getByRole('link', { name: 'Ôn câu hỏi Node này', exact: true }).click();
  await page.getByRole('button', { name: 'Mở đáp án', exact: true }).click();
  await expect(page.locator('#review-answer')).toBeVisible();
  await page.getByRole('button', { name: 'Tiếp tục học', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Tiếp tục học', exact: true })).toHaveAttribute('href', `/my-roadmaps/${id}/items/${encodeURIComponent(docker!.id)}`);
  for (const placement of composed.document.placements.filter(p => p.ref.kind === 'CANONICAL')) {
    await page.goto(`/my-roadmaps/${id}/items/${encodeURIComponent(placement.id)}`);
    await saveStatus(page, 'COMPLETED');
  }
  await page.goto(`/my-roadmaps/${id}`);
  await expect(page.getByText('Đã hoàn thành toàn bộ lộ trình', { exact: true })).toBeVisible();
  expect((await read(page, id)).summary.percent).toBe(100);
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await accessibility(page);
  }
  expect((await (await page.request.get('http://localhost:8000/course/api/public/roadmaps')).json()).data.dataset).toEqual(dataset);
});
import { createDevelopmentSession } from '../../../scripts/lib/development-identities.cjs';
