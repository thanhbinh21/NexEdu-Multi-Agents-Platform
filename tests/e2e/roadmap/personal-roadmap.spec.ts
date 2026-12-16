import { randomUUID } from 'node:crypto';
import { test, expect as baseExpect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import pg from 'pg';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { PersonalRoadmapView } from '../../../packages/types/src/personal-roadmap';

const plans = new Set<string>();
const api = '/api/my-roadmaps';
const origin = process.env.E2E_BASE_URL || 'http://localhost:3000';
const expect = baseExpect.configure({ timeout: 30_000 });
test.setTimeout(180_000);
// Preserve Kong's normal 100/minute learning-route budget during the browser suite.
test.beforeEach(async () => { await new Promise(resolve => setTimeout(resolve, 12_000)); });

async function login(page: Page, path = '/my-roadmaps') {
  await page.goto(`/login?returnTo=${encodeURIComponent(path)}`);
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(url => url.pathname === path.split('?')[0], { waitUntil: 'domcontentloaded', timeout: 30_000 });
}
async function read(page: Page, id: string): Promise<PersonalRoadmapView> {
  const response = await page.request.get(`${api}/${id}`);
  expect(response.status()).toBe(200);
  return (await response.json()).data;
}

test('checks the exact approved SQL clone in the native My Roadmap UI', async ({ page }) => {
  const expiresAt = Date.parse(process.env.E2E_EXACT_SQL_CLONE_EXPIRES_AT ?? '');
  test.skip(!Number.isFinite(expiresAt), 'Requires a separate approved SQL CLONE grant.');
  expect(expiresAt - Date.now()).toBeGreaterThan(0);
  expect(expiresAt - Date.now()).toBeLessThanOrEqual(30 * 60_000);
  const title = `Agent 1 M06 SQL clone ${randomUUID()}`;
  await login(page, '/my-roadmaps/new?source=roadmap.sql');
  const previewResponse = page.waitForResponse(response => new URL(response.url()).pathname === `${api}/preview`
    && response.request().method() === 'POST');
  await page.getByRole('button', { name: 'Xem nội dung', exact: true }).click();
  const preview = await previewResponse;
  expect(preview.status()).toBe(200);
  const { data } = await preview.json();
  expect(data).toMatchObject({ mode: 'CLONE', sourceRoadmapId: 'roadmap.sql', proposalId: expect.any(String),
    sourceFingerprint: expect.stringMatching(/^[a-f0-9]{64}$/u) });
  const titleInput = page.getByLabel('Tên lộ trình của bạn', { exact: true });
  await titleInput.fill(title);
  let scopedBody: Record<string, unknown> | undefined;
  await page.route('**/api/my-roadmaps', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    const body = route.request().postDataJSON() as Record<string, unknown>;
    if (scopedBody || Date.now() >= expiresAt || body.mode !== 'CLONE' || body.sourceRoadmapId !== 'roadmap.sql'
      || body.proposalId !== data.proposalId || body.sourceFingerprint !== data.sourceFingerprint || body.title !== title
      || route.request().headers()['x-expected-user-id'] !== 'nexedu-canonical-student-free') {
      return route.abort('blockedbyclient');
    }
    scopedBody = body;
    await route.continue();
  });
  const createResponse = page.waitForResponse(response => new URL(response.url()).pathname === api
    && response.request().method() === 'POST');
  await page.getByRole('button', { name: /^(Tạo thêm một bản cá nhân|Theo dõi roadmap này)$/u }).click();
  await page.getByRole('dialog', { name: 'Thêm vào Lộ trình của tôi?' }).getByRole('button', { name: 'Xác nhận theo dõi' }).click();
  const create = await createResponse;
  expect(create.status()).toBe(201);
  const ack = (await create.json()).data;
  expect(ack).toMatchObject({ planId: expect.any(String), revision: 1, replayed: false });
  expect(await read(page, ack.planId)).toMatchObject({ id: ack.planId, title, sourceRoadmapId: 'roadmap.sql', revision: 1 });
  const replay = await page.request.post(api, { headers: { Origin: origin, 'x-expected-user-id': 'nexedu-canonical-student-free' }, data: scopedBody });
  expect(replay.status()).toBe(200);
  expect((await replay.json()).data).toMatchObject({ planId: ack.planId, revision: 1, replayed: true });
  console.log(JSON.stringify({ event: 'NATIVE_SQL_CLONE_READBACK', commandId: ack.commandId, planId: ack.planId, proposalId: data.proposalId }));
});
async function blank(page: Page, title = `R4 development ${randomUUID()}`) {
  const response = await page.request.post(api, { headers: { Origin: origin }, data: { mode: 'BLANK', title, commandId: randomUUID() } });
  expect(response.status()).toBe(201);
  const id = (await response.json()).data.planId as string;
  plans.add(id);
  return read(page, id);
}
async function privateFixture(page: Page, size: number) {
  const plan = await blank(page);
  for (let order = 0; order < size; order++) {
    const id = randomUUID();
    plan.document.privateItems.push({ id, title: `R4 private ${order}`, description: `Development content ${order}` });
    plan.document.placements.push({ id: `private.${id}`, ref: { kind: 'PRIVATE', privateItemId: id }, groupId: plan.document.groups[0].id, importance: 'REQUIRED', context: `R4 private ${order}`, order });
  }
  const response = await page.request.put(`${api}/${plan.id}`, { headers: { Origin: origin }, data: { commandId: randomUUID(), expectedRevision: plan.revision, title: plan.title, document: plan.document } });
  expect(response.status()).toBe(200);
  return read(page, plan.id);
}
async function save(page: Page) {
  const response = page.waitForResponse(r => r.url().includes('/api/my-roadmaps/') && r.request().method() === 'PUT' && !r.url().endsWith('/progress'));
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
  await page.getByRole('dialog', { name: 'Lưu thay đổi lộ trình?' }).getByRole('button', { name: 'Xác nhận lưu' }).click();
  expect((await response).status()).toBe(200);
  await expect(page.getByRole('button', { name: 'Lưu thay đổi', exact: true })).toBeDisabled();
}
async function chooseSoftOption(page: Page, trigger: ReturnType<Page['locator']>, optionName: string) {
  await trigger.click();
  await page.getByRole('option', { name: optionName, exact: true }).click();
}
async function accessibility(page: Page) {
  const result = await new AxeBuilder({ page }).include('main').analyze();
  expect(result.violations.filter(v => v.impact === 'critical' || v.impact === 'serious').map(v => ({ id: v.id, nodes: v.nodes.map(n => ({ target: n.target, reason: n.failureSummary })) }))).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
}

test.afterAll(async () => {
  if (!plans.size) return;
  // Playwright transpiles specs to CJS; retain native ESM loading for the existing resolver.
  const { resolveAndVerifyDevelopmentTargets } = await new Function('specifier', 'return import(specifier)')(pathToFileURL(path.resolve('scripts/lib/development-targets.mjs')).href);
  const [target] = await resolveAndVerifyDevelopmentTargets(['learning']);
  const db = new pg.Client({ connectionString: target.connectionString });
  await db.connect();
  try {
    await db.query('BEGIN');
    await db.query('DELETE FROM personal_roadmap_commands WHERE plan_id = ANY($1::text[])', [[...plans]]);
    await db.query('DELETE FROM personal_roadmaps WHERE id = ANY($1::text[])', [[...plans]]);
    await db.query('COMMIT');
  } catch (error) { await db.query('ROLLBACK'); throw error; }
  finally { await db.end(); }
});

test('R4 guest login return is private and mobile accessible @a11y', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/my-roadmaps/new');
  await expect(page.getByRole('heading', { name: 'Cần đăng nhập' })).toBeVisible();
  await expect(page.locator('main').getByRole('link', { name: 'Đăng nhập', exact: true })).toHaveAttribute('href', '/login?returnTo=%2Fmy-roadmaps%2Fnew');
  await accessibility(page);
});

test('R4 canonical preview does not create; lost successful follow response retries one exact command', async ({ page }) => {
  const catalog = (await (await page.request.get('http://localhost:8000/course/api/public/roadmaps')).json()).data.dataset;
  const source = catalog.roadmaps.find((roadmap: { slug: string }) => roadmap.slug === 'backend');
  expect(source).toBeTruthy();
  await login(page, `/my-roadmaps/new?source=${source.id}`);
  await expect(page.getByRole('combobox', { name: 'Roadmap chuẩn', exact: true })).toContainText(source.title);
  const beforePreview = (await (await page.request.get(`${api}?pageSize=50`)).json()).data;
  const preview = page.waitForResponse(r => r.url().endsWith(`${api}/preview`) && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Xem nội dung', exact: true }).click();
  expect((await preview).status()).toBe(200);
  await expect(page.getByText(`${source.title} · ${source.placements.length} mục học`, { exact: true })).toBeVisible();
  const afterPreview = (await (await page.request.get(`${api}?pageSize=50`)).json()).data;
  const beforeIds = new Set(beforePreview.entries.map((entry: { id: string }) => entry.id));
  expect(new Set(afterPreview.entries.map((entry: { id: string }) => entry.id))).toEqual(beforeIds);
  const bodies: string[] = [];
  let committedId: string | undefined;
  await page.route('**/api/my-roadmaps', async route => {
    if (route.request().method() !== 'POST') { await route.continue(); return; }
    bodies.push(route.request().postData()!);
    const response = await route.fetch();
    expect(response.status()).toBe(201);
    committedId = (await response.json()).data.planId;
    plans.add(committedId!);
    await route.abort();
  }, { times: 1 });
  await page.getByRole('button', { name: /^(Theo dõi roadmap này|Tạo thêm một bản cá nhân)$/ }).click();
  await page.getByRole('dialog', { name: 'Thêm vào Lộ trình của tôi?' }).getByRole('button', { name: 'Xác nhận theo dõi' }).click();
  await expect(page.getByRole('button', { name: 'Thử lại cùng yêu cầu đang chờ', exact: true })).toBeVisible();
  const originalCookies = await page.context().cookies();
  const originalToken = originalCookies.find(cookie => cookie.name === 'accessToken')!.value;
  const originalUser = await page.evaluate(() => {
    const main = document.querySelector('main')!;
    let fiber = (main as unknown as Record<string, any>)[Object.keys(main).find(key => key.startsWith('__reactFiber$'))!];
    while (fiber) { const store = fiber.memoizedProps?.value?.store ?? fiber.memoizedProps?.store; if (store?.getState?.().auth) return store.getState().auth.user; fiber = fiber.return; }
    throw new Error('Existing application store not found');
  });
  const otherResponse = await page.request.post('http://localhost:8000/auth/login', { data: { email: process.env.E2E_INSTRUCTOR_EMAIL, password: process.env.E2E_PASSWORD } });
  expect(otherResponse.status()).toBe(200);
  const other = (await otherResponse.json()).data;
  async function switchActor(user: any, accessToken: string) {
    await page.context().addCookies([{ name: 'accessToken', value: accessToken, url: origin }]);
    expect(await page.evaluate(({ user, accessToken }) => {
      const main = document.querySelector('main')!;
      let fiber = (main as unknown as Record<string, any>)[Object.keys(main).find(key => key.startsWith('__reactFiber$'))!];
      while (fiber) { const store = fiber.memoizedProps?.value?.store ?? fiber.memoizedProps?.store; if (store?.getState?.().auth) { store.dispatch({ type: 'auth/setUser', payload: { user, accessToken } }); return true; } fiber = fiber.return; }
      return false;
    }, { user, accessToken })).toBe(true);
  }
  await switchActor(other.user, other.accessToken);
  await expect(page.getByRole('button', { name: 'Thử lại cùng yêu cầu đang chờ', exact: true })).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Xem nội dung', exact: true })).toBeVisible();
  const foreignRead = await page.request.get(`${api}/${committedId}`);
  expect(foreignRead.status()).toBe(404);
  await switchActor(originalUser, originalToken);
  await expect(page.getByRole('button', { name: 'Thử lại cùng yêu cầu tạo', exact: true })).toBeVisible();
  const retry = page.waitForRequest(r => r.url().endsWith(api) && r.method() === 'POST');
  await page.getByRole('button', { name: 'Thử lại cùng yêu cầu tạo', exact: true }).click();
  await page.getByRole('dialog', { name: 'Kiểm tra yêu cầu đang chờ?' }).getByRole('button', { name: 'Gửi lại yêu cầu' }).click();
  expect((await retry).postData()).toBe(bodies[0]);
  await page.waitForURL(url => url.pathname === `/my-roadmaps/${committedId}`);
  const after = (await (await page.request.get(`${api}?pageSize=50`)).json()).data;
  expect(after.entries.filter((entry: { id: string }) => entry.id === committedId)).toHaveLength(1);
  expect(beforeIds.has(committedId!)).toBe(false);
  const followed = await read(page, committedId!);
  expect(followed.title.startsWith(source.title)).toBe(true);
  const collisionSuffix = followed.title.slice(source.title.length);
  expect(collisionSuffix === '' || /^ \([1-9]\d*\)$/.test(collisionSuffix)).toBe(true);
  expect(followed.summary.percent).toBeNull();
});

test('R4 editor preserves private stable IDs across keyboard reorder, Undo, reader and archive restore', async ({ page }) => {
  await login(page);
  const plan = await privateFixture(page, 2);
  await page.goto(`/my-roadmaps/${plan.id}?edit=1`);
  const customize = page.getByRole('button', { name: 'Tùy chỉnh lộ trình', exact: true });
  if (await customize.isVisible()) await customize.click();
  await expect(page.locator('[data-personal-graph-placement]')).toHaveCount(2);
  const order = () => page.locator('[data-personal-graph-placement]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-personal-graph-placement')));
  const originalOrder = await order();
  const move = page.getByRole('button', { name: 'Chuyển R4 private 1 lên', exact: true });
  await move.focus();
  await page.keyboard.press('Enter');
  await expect.poll(order).not.toEqual(originalOrder);
  await expect(page.getByRole('button', { name: 'Hoàn tác', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: 'Hoàn tác', exact: true }).click();
  await expect.poll(order).toEqual(originalOrder);
  await page.getByRole('button', { name: 'Tùy chỉnh R4 private 0', exact: true }).click();
  await page.getByRole('button', { name: 'Sửa nội dung riêng tư', exact: true }).click();
  await page.getByLabel('Tên', { exact: true }).fill('R4 edited private');
  await page.getByRole('button', { name: 'Áp dụng vào bản nháp', exact: true }).click();
  await page.getByRole('button', { name: 'Đóng', exact: true }).click();
  await save(page);
  const current = await read(page, plan.id);
  expect(current.document.placements.map(p => p.id)).toEqual(plan.document.placements.map(p => p.id));
  expect(current.document.privateItems[0].id).toBe(plan.document.privateItems[0].id);
  expect(current.document.privateItems[0].title).toBe('R4 edited private');
  await page.goto(`/my-roadmaps/${plan.id}/items/${encodeURIComponent(current.document.placements[0].id)}`);
  await page.getByRole('textbox', { name: 'Ghi chú cá nhân', exact: true }).fill('R4 development note');
  await chooseSoftOption(page, page.getByRole('combobox', { name: 'Trạng thái', exact: true }), 'Đã hoàn thành');
  const progress = page.waitForResponse(r => r.url().endsWith('/progress') && r.request().method() === 'PUT');
  await page.getByRole('button', { name: 'Lưu tiến độ', exact: true }).click();
  expect((await progress).status()).toBe(200);
  await page.reload();
  await expect(page.getByRole('textbox', { name: 'Ghi chú cá nhân', exact: true })).toHaveValue('R4 development note');
  await expect(page.getByRole('combobox', { name: 'Trạng thái', exact: true })).toContainText('Đã hoàn thành');
  await page.getByRole('link', { name: 'Về lộ trình', exact: true }).click();
  await page.waitForURL(url => url.pathname === `/my-roadmaps/${plan.id}` && url.searchParams.get('edit') !== '1');
  await page.getByRole('link', { name: 'Tùy chỉnh lộ trình', exact: true }).click();
  await page.waitForURL(url => url.pathname === `/my-roadmaps/${plan.id}` && url.searchParams.get('edit') === '1');
  await page.getByRole('button', { name: 'Lưu trữ', exact: true }).click();
  await page.getByRole('dialog', { name: 'Lưu trữ lộ trình?' }).getByRole('button', { name: 'Xác nhận lưu trữ' }).click();
  await page.waitForURL(url => url.pathname === '/my-roadmaps');
  await page.getByRole('button', { name: 'Đã lưu trữ', exact: true }).click();
  const card = page.getByRole('article', { name: plan.title, exact: true });
  await card.getByRole('button', { name: 'Khôi phục', exact: true }).click();
  await page.getByRole('dialog', { name: 'Khôi phục lộ trình?' }).getByRole('button', { name: 'Xác nhận khôi phục' }).click();
  await expect.poll(async () => (await read(page, plan.id)).status).toBe('ACTIVE');
  expect((await read(page, plan.id)).progress.notes?.[current.document.placements[0].id]).toBe('R4 development note');
});

test('R4 CAS conflict retains draft and explicitly reapplies intent onto the latest base', async ({ page }) => {
  await login(page);
  const plan = await blank(page);
  await page.goto(`/my-roadmaps/${plan.id}?edit=1`);
  const advancedSummary = page.getByText(/Tùy chỉnh nâng cao: (?:tên, )?các phần và quan hệ/);
  if (await advancedSummary.isVisible()) await advancedSummary.click();
  await page.getByLabel('Tên lộ trình', { exact: true }).fill('R4 local intent');
  const remote = await page.request.put(`${api}/${plan.id}`, { headers: { Origin: origin }, data: { commandId: randomUUID(), expectedRevision: plan.revision, title: 'R4 remote title', document: plan.document } });
  expect(remote.status()).toBe(200);
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
  await page.getByRole('dialog', { name: 'Lưu thay đổi lộ trình?' }).getByRole('button', { name: 'Xác nhận lưu' }).click();
  await expect(page.getByRole('button', { name: 'Dùng phiên bản mới và áp dụng phần đã chọn', exact: true })).toBeVisible();
  await expect(page.getByLabel('Tên lộ trình', { exact: true })).toHaveValue('R4 local intent');
  await page.getByRole('button', { name: 'Dùng phiên bản mới và áp dụng phần đã chọn', exact: true }).click();
  await save(page);
  expect((await read(page, plan.id)).title).toBe('R4 local intent');
});

test('R4 progress conflict and failed refresh retain intent for explicit reapply', async ({ page }) => {
  await login(page);
  const plan = await privateFixture(page, 1);
  const placementId = plan.document.placements[0].id;
  await page.goto(`/my-roadmaps/${plan.id}/items/${encodeURIComponent(placementId)}`);
  const note = page.getByRole('textbox', { name: 'Ghi chú cá nhân', exact: true });
  await note.fill('R4 local note survives failed conflict refresh');
  const remote = await page.request.put(`${api}/${plan.id}/progress`, { headers: { Origin: origin }, data: {
    commandId: randomUUID(), expectedPlanRevision: plan.revision, expectedProgressRevision: plan.progress.progressRevision,
    placementContext: { placementId, note: 'R4 remote note' },
  } });
  expect(remote.status()).toBe(200);
  await page.route(`**/api/my-roadmaps/${plan.id}**`, async route => {
    if (route.request().method() === 'GET') await route.abort(); else await route.continue();
  });
  const conflict = page.waitForResponse(r => r.url().endsWith('/progress') && r.request().method() === 'PUT');
  await page.getByRole('button', { name: 'Lưu tiến độ', exact: true }).click();
  expect((await conflict).status()).toBe(409);
  await expect(note).toHaveValue('R4 local note survives failed conflict refresh');
  await expect(page.getByRole('button', { name: 'Tải tiến độ mới nhất', exact: true })).toBeVisible();
  await page.unroute(`**/api/my-roadmaps/${plan.id}**`);
  await page.getByRole('button', { name: 'Tải tiến độ mới nhất', exact: true }).click();
  await expect(page.locator('main').getByRole('alert').filter({ hasText: 'Đã tải trạng thái mới' })).toBeVisible();
  await expect(note).toHaveValue('R4 local note survives failed conflict refresh');
  await expect(page.getByRole('button', { name: 'Lưu tiến độ', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Áp dụng lại thay đổi của tôi', exact: true }).click();
  const reapplied = page.waitForResponse(r => r.url().endsWith('/progress') && r.request().method() === 'PUT');
  await page.getByRole('button', { name: 'Lưu tiến độ', exact: true }).click();
  expect((await reapplied).status()).toBe(200);
  expect((await read(page, plan.id)).progress.notes?.[placementId]).toBe('R4 local note survives failed conflict refresh');
});

test('R4 canonical clone reuses exact Items and adds a topic from another template', async ({ page }) => {
  const catalog = (await (await page.request.get('http://localhost:8000/course/api/public/roadmaps')).json()).data.dataset;
  const source = catalog.roadmaps.find((roadmap: { slug: string }) => roadmap.slug === 'backend');
  const sourceItems = new Set(source.placements.map((placement: { itemId: string }) => placement.itemId));
  const extra = catalog.items.find((item: { id: string; content?: { coreIdeas?: { title: string }[] } }) =>
    !sourceItems.has(item.id) && Boolean(item.content?.coreIdeas?.length));
  expect(extra).toBeTruthy();
  await login(page, `/my-roadmaps/new?source=${source.id}`);
  const preview = page.waitForResponse(r => r.url().endsWith(`${api}/preview`) && r.request().method() === 'POST');
  await page.getByRole('button', { name: 'Xem nội dung', exact: true }).click();
  expect((await preview).status()).toBe(200);
  const creation = page.waitForResponse(r => r.url().endsWith(api) && r.request().method() === 'POST');
  await page.getByRole('button', { name: /^(Theo dõi roadmap này|Tạo thêm một bản cá nhân)$/ }).click();
  await page.getByRole('dialog', { name: 'Thêm vào Lộ trình của tôi?' }).getByRole('button', { name: 'Xác nhận theo dõi' }).click();
  const created = await creation; expect(created.status()).toBe(201);
  const id = (await created.json()).data.planId as string; plans.add(id);
  await page.waitForURL(url => url.pathname === `/my-roadmaps/${id}`);
  const cloned = await read(page, id);
  expect(cloned.document.privateItems).toEqual([]);
  expect(new Set(cloned.document.placements.map(p => p.ref.kind === 'CANONICAL' ? p.ref.itemId : 'PRIVATE'))).toEqual(sourceItems);
  await page.goto(`/my-roadmaps/${id}?edit=1`);
  await page.getByRole('button', { name: 'Thêm mục vào phần này', exact: true }).first().click();
  const picker = page.getByRole('dialog', { name: 'Thêm mục', exact: true });
  await picker.getByRole('textbox', { name: 'Tìm chủ đề chuẩn', exact: true }).fill(extra.title);
  const pickerRow = picker.getByRole('listitem').filter({ has: page.getByText(extra.title, { exact: true }) });
  await pickerRow.getByRole('checkbox', { name: extra.title, exact: true }).check();
  await picker.getByRole('button', { name: 'Thêm 1 mục', exact: true }).click();
  await save(page);
  const current = await read(page, id);
  expect(current.document.placements.find(p => p.ref.kind === 'CANONICAL' && p.ref.itemId === extra.id)?.id).toBe(`canonical.${extra.id}`);
  await page.goto(`/my-roadmaps/${id}/items/${encodeURIComponent(`canonical.${extra.id}`)}`);
  await expect(page.getByRole('heading', { name: extra.title, exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: extra.content!.coreIdeas![0].title, exact: true })).toBeVisible();
});

test('R4 groups, relations and branch intent survive save, conflict refresh and resume', async ({ page }) => {
  await login(page);
  const plan = await privateFixture(page, 2);
  await page.goto(`/my-roadmaps/${plan.id}?edit=1`);
  await page.getByText(/Tùy chỉnh nâng cao: (?:tên, )?các phần và quan hệ/).click();
  await page.getByRole('textbox', { name: 'Tên nhóm mới', exact: true }).fill('R4 secondary group');
  await page.getByRole('button', { name: 'Thêm nhóm', exact: true }).click();
  await page.getByRole('button', { name: 'Tùy chỉnh R4 private 1', exact: true }).click();
  const nodeDialog = page.getByRole('dialog');
  await expect(nodeDialog).toBeVisible();
  await expect(nodeDialog.locator('#personal-node-group')).toBeVisible();
  await chooseSoftOption(page, nodeDialog.locator('#personal-node-group'), 'R4 secondary group');
  await nodeDialog.getByRole('button', { name: 'Đóng', exact: true }).click();
  await chooseSoftOption(page, page.getByRole('combobox', { name: 'Mục cần học trước', exact: true }), plan.document.placements[0].context || 'R4 private 0');
  await chooseSoftOption(page, page.getByRole('combobox', { name: 'Mục tiếp theo', exact: true }), plan.document.placements[1].context || 'R4 private 1');
  await page.getByRole('button', { name: 'Thêm quan hệ', exact: true }).click();
  await page.locator('#personal-choice-title').fill('R4 alternatives');
  await chooseSoftOption(page, page.getByRole('combobox', { name: 'Nhánh thứ nhất', exact: true }), plan.document.placements[0].context || 'R4 private 0');
  await chooseSoftOption(page, page.getByRole('combobox', { name: 'Nhánh thứ hai', exact: true }), plan.document.placements[1].context || 'R4 private 1');
  await page.getByRole('button', { name: 'Tạo hai nhánh từ mục đã chọn', exact: true }).click();
  await save(page);
  const current = await read(page, plan.id);
  expect(current.document.groups).toHaveLength(2); expect(current.document.relations).toHaveLength(1);
  expect(current.document.placements.find(p => p.id === plan.document.placements[1].id)?.groupId).toBe(current.document.groups.find(group => group.title === 'R4 secondary group')?.id);
  const choice = current.document.choiceSets[0];
  const remote = await page.request.put(`${api}/${plan.id}/progress`, { headers: { Origin: origin }, data: {
    commandId: randomUUID(), expectedPlanRevision: current.revision, expectedProgressRevision: current.progress.progressRevision,
    choiceChanges: { [choice.id]: choice.candidates[0].id },
  } });
  expect(remote.status()).toBe(200);
  await page.route(`**/api/my-roadmaps/${plan.id}**`, route => route.request().method() === 'GET' ? route.abort() : route.continue());
  const conflicted = page.waitForResponse(r => r.url().endsWith('/progress') && r.request().method() === 'PUT');
  const selector = page.getByRole('combobox', { name: 'Chọn nhánh', exact: true });
  await chooseSoftOption(page, selector, 'Nhánh B');
  expect((await conflicted).status()).toBe(409);
  await expect(selector).toContainText('Nhánh B');
  await page.unroute(`**/api/my-roadmaps/${plan.id}**`);
  await page.getByRole('button', { name: 'Tải tiến độ lựa chọn mới nhất', exact: true }).click();
  const reapplied = page.waitForResponse(r => r.url().endsWith('/progress') && r.request().method() === 'PUT');
  await page.getByRole('button', { name: 'Áp dụng lại lựa chọn trên tiến độ mới', exact: true }).click();
  expect((await reapplied).status()).toBe(200);
  await page.reload();
  await expect(selector).toContainText('Nhánh B');
  await expect(page.getByRole('link', { name: 'Tiếp tục học', exact: true })).toHaveAttribute('href', `/my-roadmaps/${plan.id}/items/${encodeURIComponent(plan.document.placements[1].id)}`);
});

for (const size of [50, 200]) test(`R4 ${size} private placements survive graph/list/Item at mobile and desktop @a11y`, async ({ page }) => {
  await login(page);
  const plan = await privateFixture(page, size);
  const started = performance.now();
  await page.goto(`/my-roadmaps/${plan.id}?edit=1`);
  await expect(page.getByRole('heading', { name: plan.title, level: 1, exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Sơ đồ', exact: true }).click();
  await expect(page.locator('[data-personal-graph-placement]')).toHaveCount(size);
  console.info(JSON.stringify({ scope: 'R4 development browser', size, renderMs: Math.round(performance.now() - started) }));
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await accessibility(page);
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.getByRole('button', { name: new RegExp(`^R4 private ${size - 1}\\. .+\\. Mở mục đã lưu\\.$`) }).click();
  await expect(page.getByRole('heading', { name: `R4 private ${size - 1}`, exact: true })).toBeVisible();
  await accessibility(page);
  await page.getByRole('link', { name: 'Về lộ trình', exact: true }).click();
  await expect(page.getByRole('heading', { name: plan.title, level: 1, exact: true })).toBeVisible();
});
