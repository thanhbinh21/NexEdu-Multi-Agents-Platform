import { randomUUID } from 'node:crypto';
import { test, expect as baseExpect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import pg from 'pg';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { PersonalRoadmapView } from '../../packages/types/src/personal-roadmap';

const api = '/api/my-roadmaps';
const origin = process.env.E2E_BASE_URL || 'http://localhost:3000';
const plans = new Set<string>();
const expect = baseExpect.configure({ timeout: 30_000 });
test.setTimeout(150_000);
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
  await page.getByLabel('Nhóm cha', { exact: true }).selectOption(initial.document.groups[0].id);
  await page.getByRole('button', { name: 'Thêm nhóm', exact: true }).click();

  await page.getByRole('button', { name: `Tùy chỉnh ${thirdTitle}`, exact: true }).click();
  const nodeDialog = page.getByRole('dialog');
  await expect(nodeDialog).toBeVisible();
  await expect(nodeDialog.locator('#personal-node-group')).toBeVisible();
  await nodeDialog.locator('#personal-node-group').selectOption({ label: 'Nhánh thực hành' });
  await nodeDialog.getByRole('button', { name: 'Đóng', exact: true }).click();

  const order = () => page.locator('[data-personal-graph-placement]').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-personal-graph-placement')));
  const originalOrder = await order();
  const move = page.getByRole('button', { name: `Kéo để sắp xếp ${secondTitle}`, exact: true });
  await move.focus();
  await page.keyboard.press('Space');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Space');
  await expect.poll(order).not.toEqual(originalOrder);

  await page.getByRole('combobox', { name: 'Mục cần học trước', exact: true }).selectOption({ label: firstTitle });
  await page.getByRole('combobox', { name: 'Mục tiếp theo', exact: true }).selectOption({ label: secondTitle });
  await page.getByRole('combobox', { name: 'Loại quan hệ', exact: true }).selectOption('RECOMMENDED_BEFORE');
  await page.getByRole('button', { name: 'Thêm quan hệ', exact: true }).click();

  await page.getByLabel('Tên lựa chọn', { exact: true }).fill('Chọn hướng thực hành');
  await page.getByRole('combobox', { name: 'Nhánh thứ nhất', exact: true }).selectOption({ label: firstTitle });
  await page.getByRole('combobox', { name: 'Nhánh thứ hai', exact: true }).selectOption({ label: secondTitle });
  await page.getByLabel('Tên nhánh thứ nhất', { exact: true }).fill('Thực hành nền tảng');
  await page.getByLabel('Tên nhánh thứ hai', { exact: true }).fill('Thực hành ứng dụng');
  await page.getByRole('button', { name: 'Tạo hai nhánh từ mục đã chọn', exact: true }).click();

  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).focus();
  const saveResponse = page.waitForResponse(request => request.url().includes('/api/my-roadmaps/') && request.request().method() === 'PUT' && !request.url().endsWith('/progress'));
  await page.keyboard.press('Enter');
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
