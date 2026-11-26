import { randomUUID } from 'node:crypto';
import { test, expect as baseExpect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import pg from 'pg';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { PersonalRoadmapView } from '../../../packages/types/src/personal-roadmap';

const api = '/api/my-roadmaps';
const origin = process.env.E2E_BASE_URL || 'http://localhost:3000';
const plans = new Set<string>();
const expect = baseExpect.configure({ timeout: 30_000 });
test.setTimeout(150_000);

test('removed canonical Item restores its historical Resource selection after save, reload and re-add', async ({ page }) => {
  const email = `resource-retention-${randomUUID()}@nexedu.test`;
  const password = `Development!${randomUUID()}`;
  const session = await createDevelopmentSession({ email, password, name: 'Resource retention technical fixture' });
  const actorId = session.user.id as string;
  const { resolveAndVerifyDevelopmentTargets } = await new Function('specifier', 'return import(specifier)')(pathToFileURL(path.resolve('scripts/lib/development-targets.mjs')).href);
  const targets = await resolveAndVerifyDevelopmentTargets(['learning', 'auth'], { includeGenericOverrides: false });
  const learningDb = new pg.Client({ connectionString: targets.find((target: { service: string }) => target.service === 'learning').connectionString });
  await learningDb.connect();
  try {
    await page.goto('/login?returnTo=%2Fmy-roadmaps');
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/my-roadmaps');
    const skills = [{ id: 'graphql', label: 'GraphQL', priority: 'MUST', catalogRef: { kind: 'ROADMAP', id: 'roadmap.graphql' } }];
    const previewResponse = await page.request.post(`${api}/preview`, { headers: { Origin: origin }, data: { mode: 'SKILLS', skills } });
    expect(previewResponse.status()).toBe(200);
    const preview = (await previewResponse.json()).data;
    const created = await page.request.post(api, { headers: { Origin: origin }, data: { commandId: randomUUID(), mode: 'SKILLS', skills, sourceFingerprint: preview.sourceFingerprint, title: `Resource history ${randomUUID()}` } });
    expect(created.status()).toBe(201);
    const planId = (await created.json()).data.planId as string;
    const initial = await savedPlan(page, planId);
    const placement = initial.document.placements[0];
    expect(placement.ref.kind).toBe('CANONICAL');
    const catalog = (await (await page.request.get('http://localhost:8000/course/api/public/roadmaps')).json()).data.dataset;
    const itemTitle = catalog.items.find((item: { id: string }) => placement.ref.kind === 'CANONICAL' && item.id === placement.ref.itemId).title as string;
    const selection = { id: randomUUID(), placementId: placement.id, resourceId: `historical.${randomUUID()}`, courseId: randomUUID(), selector: { kind: 'RESOURCE', courseVersionId: randomUUID(), resourceKey: 'historical-development-reference' } };
    // A withdrawn historical selection belongs only to this new fixture plan; no public catalog is changed.
    const injected = await learningDb.query('UPDATE personal_roadmaps SET document = jsonb_set(document, \'{resourceSelections}\', $1::jsonb), revision = revision + 1 WHERE id = $2 AND owner_id = $3 AND revision = $4 RETURNING id', [JSON.stringify([selection]), planId, actorId, initial.revision]);
    expect(injected.rowCount).toBe(1);
    const seeded = await savedPlan(page, planId);
    const progress = await page.request.put(`${api}/${planId}/progress`, { headers: { Origin: origin }, data: { commandId: randomUUID(), expectedPlanRevision: seeded.revision, expectedProgressRevision: seeded.progress.progressRevision, statusChange: { placementId: placement.id, status: 'REVIEWED' }, cursorPlacementId: placement.id, placementContext: { placementId: placement.id, note: 'Retain this owner-only note' } } });
    expect(progress.status()).toBe(200);
    await page.goto(`/my-roadmaps/${planId}?edit=1`);
    const card = page.locator(`[data-personal-graph-placement="${placement.id}"]`);
    await card.getByRole('button', { name: /^Bỏ .+ khỏi lộ trình$/ }).click();
    const removing = page.waitForResponse(response => response.url().endsWith(`${api}/${planId}`) && response.request().method() === 'PUT');
    await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
    await page.getByRole('dialog', { name: 'Lưu thay đổi lộ trình?' }).getByRole('button', { name: 'Xác nhận lưu' }).click();
    const removedAck = await removing;
    expect(removedAck.status()).toBe(200);
    expect((await removedAck.json()).data).not.toHaveProperty('privateData');
    await expect(page.getByRole('button', { name: 'Lưu thay đổi', exact: true })).toBeDisabled();
    await page.reload();
    const removed = await savedPlan(page, planId);
    expect(removed.document.placements.some(item => item.id === placement.id)).toBe(false);
    expect(removed.document.resourceSelections ?? []).not.toContainEqual(selection);
    await page.getByRole('button', { name: 'Thêm mục vào phần này', exact: true }).first().click();
    const picker = page.getByRole('dialog', { name: 'Thêm vào lộ trình', exact: true });
    await picker.getByLabel('Tìm chủ đề chuẩn', { exact: true }).fill(itemTitle);
    await picker.locator('li').filter({ hasText: itemTitle }).getByRole('button', { name: 'Thêm', exact: true }).click();
    await page.keyboard.press('Escape');
    const restoring = page.waitForResponse(response => response.url().endsWith(`${api}/${planId}`) && response.request().method() === 'PUT');
    await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
    await page.getByRole('dialog', { name: 'Lưu thay đổi lộ trình?' }).getByRole('button', { name: 'Xác nhận lưu' }).click();
    const restoredAck = await restoring;
    expect(restoredAck.status()).toBe(200);
    expect((await restoredAck.json()).data).not.toHaveProperty('privateData');
    await expect(page.getByRole('button', { name: 'Lưu thay đổi', exact: true })).toBeDisabled();
    await expect(page.getByRole('status').filter({ hasText: 'Đã khôi phục 1 lựa chọn tài nguyên đã lưu cho mục vừa thêm lại.' })).toBeVisible();
    await page.reload();
    const restored = await savedPlan(page, planId);
    expect(restored.document.skillSources).toEqual(initial.document.skillSources);
    expect(restored.document.resourceSelections).toContainEqual(selection);
    expect(restored.progress.statuses[placement.id]).toBe('REVIEWED');
    expect(restored.progress.notes[placement.id]).toContain('Retain this owner-only note');
    const otherPlacements = restored.document.placements.filter(item => item.id !== placement.id);
    for (const [index, status] of ['COMPLETED', 'LEARNING'].entries()) {
      const current = await savedPlan(page, planId);
      const changed = await page.request.put(`${api}/${planId}/progress`, { headers: { Origin: origin }, data: { commandId: randomUUID(), expectedPlanRevision: current.revision, expectedProgressRevision: current.progress.progressRevision, statusChange: { placementId: otherPlacements[index].id, status } } });
      expect(changed.status()).toBe(200);
    }
    await page.goto(`/my-roadmaps/${planId}?view=graph`);
    const reviewedNode = page.locator(`[data-placement-id="${placement.id}"]`);
    await expect(reviewedNode).toContainText('Đã ôn tập');
    await expect(reviewedNode).not.toContainText('Đã hoàn thành');
    await expect(page.locator(`[data-placement-id="${otherPlacements[0].id}"]`)).toContainText('Đã hoàn thành');
    await expect(page.locator(`[data-placement-id="${otherPlacements[1].id}"]`)).toContainText('Đang học');
    await expect(page.locator(`[data-placement-id="${otherPlacements[2].id}"]`)).toContainText('Chưa bắt đầu');
    expect((await savedPlan(page, planId)).summary.percent).toBeLessThan(100);
    const foreign = await page.context().browser()!.newContext();
    try { expect((await foreign.request.get(`${origin}${api}/${planId}`)).status()).toBe(401); }
    finally { await foreign.close(); }
  } finally {
    try {
      await learningDb.query('BEGIN');
      await learningDb.query('DELETE FROM personal_roadmap_commands WHERE owner_id = $1', [actorId]);
      await learningDb.query('DELETE FROM personal_roadmaps WHERE owner_id = $1', [actorId]);
      await learningDb.query('DELETE FROM roadmap_item_progress WHERE user_id = $1', [actorId]);
      await learningDb.query('DELETE FROM roadmap_progress_states WHERE user_id = $1', [actorId]);
      await learningDb.query('DELETE FROM roadmap_cursors WHERE user_id = $1', [actorId]);
      await learningDb.query('COMMIT');
    } catch (error) { await learningDb.query('ROLLBACK'); throw error; }
    finally {
      await learningDb.end();
      const authDb = new pg.Client({ connectionString: targets.find((target: { service: string }) => target.service === 'auth').connectionString });
      await authDb.connect();
      try { await authDb.query('DELETE FROM refresh_tokens WHERE user_id = $1', [actorId]); await authDb.query('DELETE FROM users WHERE id = $1', [actorId]); }
      finally { await authDb.end(); }
    }
  }
});
// Preserve Kong's normal 100/minute learning-route budget during the browser suite.
test.beforeEach(async () => { await new Promise(resolve => setTimeout(resolve, 12_000)); });

async function login(page: Page) {
  await page.goto('/login?returnTo=%2Fmy-roadmaps%2Fnew');
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/my-roadmaps/new');
}

async function savedPlan(page: Page, id: string): Promise<PersonalRoadmapView> {
  const response = await page.request.get(`${api}/${id}`);
  expect(response.status()).toBe(200);
  return (await response.json()).data;
}

test.afterAll(async () => {
  if (!plans.size) return;
  const { resolveAndVerifyDevelopmentTargets } = await new Function('specifier', 'return import(specifier)')(pathToFileURL(path.resolve('scripts/lib/development-targets.mjs')).href);
  const [target] = await resolveAndVerifyDevelopmentTargets(['learning'], { includeGenericOverrides: false });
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

async function chooseSoftOption(page: Page, trigger: ReturnType<Page['locator']>, optionName: string) {
  await trigger.click();
  await page.getByRole('option', { name: optionName, exact: true }).click();
}

test('composer reuses canonical Items and edits groups, relations and choices from keyboard controls', async ({ page }) => {
  await login(page);
  const title = `R4 composer ${randomUUID()}`;
  const created = await page.request.post(api, { headers: { Origin: origin }, data: { commandId: randomUUID(), mode: 'BLANK', title } });
  expect(created.status()).toBe(201);
  const planId = (await created.json()).data.planId as string;
  plans.add(planId);
  const initial = await savedPlan(page, planId);
  await page.goto(`/my-roadmaps/${planId}?edit=1`);
  await expect(page.getByRole('heading', { name: title, level: 1, exact: true })).toBeVisible();

  async function addCanonicalItem(index: number) {
    await page.getByRole('button', { name: index === 0 ? 'Thêm mục đầu tiên' : 'Thêm mục vào phần này', exact: true }).first().click();
    const picker = page.getByRole('dialog');
    const items = picker.getByRole('listitem');
    await expect(items).toHaveCount(30, { timeout: 30_000 });
    const title = (await items.nth(index).locator('p').first().innerText()).trim();
    await items.nth(index).getByRole('button', { name: 'Thêm', exact: true }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Đóng', exact: true }).click();
    return title;
  }

  const firstTitle = await addCanonicalItem(0);
  const secondTitle = await addCanonicalItem(1);
  const thirdTitle = await addCanonicalItem(2);

  await page.getByText(/Tùy chỉnh nâng cao: (?:tên, )?các phần và quan hệ/, { exact: false }).click();
  await page.getByLabel('Tên nhóm mới', { exact: true }).fill('Nhánh thực hành');
  await chooseSoftOption(page, page.getByRole('combobox', { name: 'Nhóm cha', exact: true }), initial.document.groups[0].title);
  await page.getByRole('button', { name: 'Thêm nhóm', exact: true }).click();

  await page.getByRole('button', { name: `Tùy chỉnh ${thirdTitle}`, exact: true }).click();
  const nodeDialog = page.getByRole('dialog');
  await expect(nodeDialog).toBeVisible();
  await expect(nodeDialog.locator('#personal-node-group')).toBeVisible();
  await chooseSoftOption(page, nodeDialog.locator('#personal-node-group'), 'Nhánh thực hành');
  await nodeDialog.getByRole('button', { name: 'Đóng', exact: true }).click();

  const order = () => page.locator('[data-personal-graph-placement]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-personal-graph-placement')));
  const originalOrder = await order();
  const move = page.getByRole('button', { name: `Kéo để sắp xếp ${secondTitle}`, exact: true });
  await move.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Space');
  await expect.poll(order).not.toEqual(originalOrder);

  await chooseSoftOption(page, page.getByRole('combobox', { name: 'Mục cần học trước', exact: true }), firstTitle);
  await chooseSoftOption(page, page.getByRole('combobox', { name: 'Mục tiếp theo', exact: true }), secondTitle);
  await chooseSoftOption(page, page.getByRole('combobox', { name: 'Loại quan hệ', exact: true }), 'Khuyến nghị trước');
  await page.getByRole('button', { name: 'Thêm quan hệ', exact: true }).click();

  await page.getByLabel('Tên lựa chọn', { exact: true }).fill('Chọn hướng thực hành');
  await chooseSoftOption(page, page.getByRole('combobox', { name: 'Nhánh thứ nhất', exact: true }), firstTitle);
  await chooseSoftOption(page, page.getByRole('combobox', { name: 'Nhánh thứ hai', exact: true }), secondTitle);
  await page.getByLabel('Tên nhánh thứ nhất', { exact: true }).fill('Thực hành nền tảng');
  await page.getByLabel('Tên nhánh thứ hai', { exact: true }).fill('Thực hành ứng dụng');
  await page.getByRole('button', { name: 'Tạo hai nhánh từ mục đã chọn', exact: true }).click();

  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).focus();
  const saveResponse = page.waitForResponse(request => request.url().includes('/api/my-roadmaps/') && request.request().method() === 'PUT' && !request.url().endsWith('/progress'));
  await page.keyboard.press('Enter');
  await page.getByRole('dialog', { name: 'Lưu thay đổi lộ trình?' }).getByRole('button', { name: 'Xác nhận lưu' }).press('Enter');
  expect((await saveResponse).status()).toBe(200);
  await expect(page.getByRole('button', { name: 'Lưu thay đổi', exact: true })).toBeDisabled();
  const persisted = await savedPlan(page, planId);
  expect(persisted.title).toBe(title);
  expect(persisted.document.placements).toHaveLength(3);
  expect(persisted.document.placements.every(placement => placement.ref.kind === 'CANONICAL')).toBe(true);
  expect(persisted.document.groups.find(group => group.title === 'Nhánh thực hành')?.parentId).toBe(initial.document.groups[0].id);
  expect(persisted.document.relations).toMatchObject([{ type: 'RECOMMENDED_BEFORE' }]);
  expect(persisted.document.choiceSets).toHaveLength(1);
  expect(persisted.document.branches.map(branch => branch.title)).toEqual(['Thực hành nền tảng', 'Thực hành ứng dụng']);

  await page.getByRole('button', { name: 'Sơ đồ', exact: true }).click();
  const axe = await new AxeBuilder({ page }).include('main').analyze();
  expect(axe.violations.filter(issue => issue.impact === 'critical' || issue.impact === 'serious').map(issue => issue.id)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
import { createDevelopmentSession } from '../../../scripts/lib/development-identities.cjs';
