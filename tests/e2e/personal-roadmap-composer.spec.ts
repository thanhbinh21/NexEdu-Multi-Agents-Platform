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
  await page.getByLabel('Tên lộ trình', { exact: true }).fill(title);
  await page.getByRole('button', { name: 'Xem trước', exact: true }).click();
  await expect(page.locator('main')).toContainText('0 vị trí học');
  await page.getByRole('button', { name: 'Xác nhận tạo riêng tư', exact: true }).click();
  await page.waitForURL(/\/my-roadmaps\/[0-9a-f-]+$/i);
  const planId = page.url().split('/').at(-1)!;
  plans.add(planId);

  const items = page.locator('#personal-item-search').locator('xpath=ancestor::section').locator('ul > li');
  await expect(items).toHaveCount(30, { timeout: 30_000 });
  const firstTitle = (await items.nth(0).locator('p').first().innerText()).trim();
  const secondTitle = (await items.nth(1).locator('p').first().innerText()).trim();
  await items.nth(0).getByRole('button', { name: 'Thêm', exact: true }).click();
  await items.nth(1).getByRole('button', { name: 'Thêm', exact: true }).click();
  await expect(page.getByText(firstTitle, { exact: true }).first()).toBeVisible();

  await page.getByLabel('Tên nhóm mới', { exact: true }).fill('Nhánh thực hành');
  await page.getByLabel('Nhóm cha', { exact: true }).selectOption({ label: 'Chưa phân nhóm' });
  await page.getByRole('button', { name: 'Thêm nhóm', exact: true }).click();
  const firstPlacement = page.locator('li').filter({ hasText: firstTitle }).first();
  await firstPlacement.getByLabel('Nhóm', { exact: true }).selectOption({ label: 'Nhánh thực hành' });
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

  const move = page.getByRole('button', { name: `Di chuyển ${secondTitle} lên`, exact: true });
  await move.focus();
  await page.keyboard.press('Enter');
  await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).focus();
  const saveResponse = page.waitForResponse(request => request.url().includes('/api/my-roadmaps/') && request.request().method() === 'PUT' && !request.url().endsWith('/progress'));
  await page.keyboard.press('Enter');
  expect((await saveResponse).status()).toBe(200);
  await expect(page.getByRole('button', { name: 'Lưu thay đổi', exact: true })).toBeDisabled();
  const persisted = await savedPlan(page, planId);
  expect(persisted.title).toBe(title);
  expect(persisted.document.placements).toHaveLength(2);
  expect(persisted.document.placements.every(placement => placement.ref.kind === 'CANONICAL')).toBe(true);
  expect(persisted.document.relations).toMatchObject([{ type: 'RECOMMENDED_BEFORE' }]);
  expect(persisted.document.choiceSets).toHaveLength(1);
  expect(persisted.document.branches.map(branch => branch.title)).toEqual(['Thực hành nền tảng', 'Thực hành ứng dụng']);

  await page.getByRole('button', { name: 'Sơ đồ', exact: true }).click();
  const axe = await new AxeBuilder({ page }).include('main').analyze();
  expect(axe.violations.filter(issue => issue.impact === 'critical' || issue.impact === 'serious').map(issue => issue.id)).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
