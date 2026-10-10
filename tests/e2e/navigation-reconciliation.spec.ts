import { expect, test, type Page } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { resolveDevelopmentIdentities } from '../../scripts/lib/development-identities.cjs';

const baseURL = process.env.E2E_BASE_URL || 'http://localhost:3000';
const password = process.env.E2E_PASSWORD!;

async function preserveDevelopmentProjectionHistory() {
  const { resolveDevelopmentTarget, verifyDevelopmentTarget } = await new Function('url', 'return import(url)')(
    pathToFileURL(resolve('scripts/lib/development-targets.mjs')).href,
  );
  const target = resolveDevelopmentTarget('learning', { includeGenericOverrides: false });
  await verifyDevelopmentTarget(target);
  const db = new pg.Client({ connectionString: target.connectionString });
  await db.connect();
  const userId = resolveDevelopmentIdentities().find(actor => actor.role === 'STUDENT')!.id;
  let started: string | null = null;
  const read = () => db.query<{ id: string; goal_plan_id: string; created_after_start: boolean | null; record: string }>(
    'SELECT id,goal_plan_id,(created_at >= $2::timestamp) AS created_after_start,to_jsonb(t)::text AS record FROM knowledge_state_projections t WHERE user_id=$1 ORDER BY id', [userId, started],
  );
  try {
    const before = (await read()).rows;
    const original = new Map(before.map(row => [row.id, row.record]));
    const plans = new Set(before.map(row => row.goal_plan_id));
    started = (await db.query('SELECT clock_timestamp()::timestamp(6)::text AS started')).rows[0].started as string;
    return async () => {
      try {
        await db.query('BEGIN');
        await db.query('LOCK TABLE knowledge_state_projections IN SHARE ROW EXCLUSIVE MODE');
        const current = (await read()).rows;
        for (const [id, record] of original) expect(current.find(row => row.id === id)?.record, 'Historical projection must remain unchanged').toBe(record);
        // Reading legacy current state can append a new daily projection. Remove
        // only this development actor's new rows for its pre-existing plans.
        const added = current.filter(row => !original.has(row.id));
        expect(added.every(row => plans.has(row.goal_plan_id) && row.created_after_start === true)).toBe(true);
        if (added.length) {
          const removed = await db.query('DELETE FROM knowledge_state_projections WHERE user_id=$1 AND id=ANY($2::text[]) AND created_at >= $3::timestamp RETURNING id', [userId, added.map(row => row.id), started]);
          expect(removed.rowCount).toBe(added.length);
        }
        expect((await read()).rows.map(row => row.record)).toEqual(before.map(row => row.record));
        await db.query('COMMIT');
      } catch (error) {
        await db.query('ROLLBACK');
        throw error;
      } finally { await db.end(); }
    };
  } catch (error) { await db.end(); throw error; }
}

async function login(page: Page, email: string, destination: RegExp) {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForURL(destination, { timeout: 60_000 });
}

test('canonical Knowledge stays primary across public, learner, and Admin navigation', async ({ page, browser }) => {
  test.setTimeout(180_000);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Khám phá kiến thức nền', exact: true })).toBeVisible();
  const publicNav = page.getByRole('navigation', { name: 'Điều hướng chính', exact: true });
  await expect(publicNav.getByRole('link', { name: 'Kiến thức', exact: true })).toHaveAttribute('href', '/knowledge');
  await expect(publicNav.locator('a[href="/learning-packs"]')).toHaveCount(0);
  await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Kiến thức nền', exact: true }))
    .toHaveAttribute('href', '/knowledge');
  await expect(page.getByRole('link', { name: 'Khám phá kiến thức nền', exact: true }))
    .toHaveAttribute('href', '/knowledge');

  await page.goto('/search?q=SQL&kind=UNIT');
  await expect(page.getByLabel('Bạn muốn học gì?', { exact: false })).toHaveValue('SQL');
  await expect(page.getByRole('combobox', { name: 'Loại nội dung', exact: true })).toHaveValue('UNIT');
  await expect(page.getByRole('combobox', { name: 'Loại nội dung', exact: true }).locator('option[value="UNIT"]'))
    .toHaveText('Học phần của lộ trình theo mục tiêu');
  await expect(page.getByRole('link', { name: 'Tìm trong kiến thức nền', exact: true }))
    .toHaveAttribute('href', '/knowledge?q=SQL');
  await expect(page.getByRole('heading', { name: 'Kiến thức nền NexEdu', exact: true })).toBeVisible();
  const knowledgeResultLink = page.locator('a[href^="/knowledge/"][href*="returnTo"]').first();
  await expect(knowledgeResultLink).toBeVisible();
  const knowledgeResultHref = await knowledgeResultLink.getAttribute('href');
  const searchReturnTo = new URL(new URL(knowledgeResultHref!, baseURL).searchParams.get('returnTo')!, baseURL);
  expect(searchReturnTo.pathname).toBe('/search');
  expect(searchReturnTo.searchParams.get('q')).toBe('SQL');
  expect(searchReturnTo.searchParams.get('kind')).toBe('UNIT');

  await page.goto(knowledgeResultHref!);
  const backToSearch = page.getByRole('link', { name: 'Quay lại kết quả tìm kiếm', exact: true });
  await expect(backToSearch).toBeVisible();
  const returnedSearchUrl = new URL((await backToSearch.getAttribute('href'))!, baseURL);
  expect(returnedSearchUrl.pathname).toBe('/search');
  expect(returnedSearchUrl.searchParams.get('q')).toBe('SQL');
  expect(returnedSearchUrl.searchParams.get('kind')).toBe('UNIT');
  await backToSearch.click();
  await expect(page).toHaveURL(/\/search\?/);
  await expect(page.getByLabel('Bạn muốn học gì?', { exact: false })).toHaveValue('SQL');
  await expect(page.getByRole('combobox', { name: 'Loại nội dung', exact: true })).toHaveValue('UNIT');

  const studentContext = await browser.newContext({ baseURL });
  const studentPage = await studentContext.newPage();
  let cleanupProjections: (() => Promise<void>) | undefined;
  try {
    cleanupProjections = await preserveDevelopmentProjectionHistory();
    await login(studentPage, process.env.E2E_STUDENT_FREE_EMAIL!, /\/dashboard(?:\/|$)/);
    await studentPage.goto('/dashboard/overview');
    await expect(studentPage.getByRole('heading', { name: /Xin chào,/ })).toBeVisible();
    await expect(studentPage.getByRole('heading', { name: 'Lộ trình kiến thức đang học', exact: true })).toBeVisible();
    await expect(studentPage.getByRole('link', { name: 'Quản lý lộ trình của tôi', exact: true }))
      .toHaveAttribute('href', '/dashboard/knowledge-paths');
    await expect(studentPage.getByRole('heading', { name: 'Hành trình theo mục tiêu đã lưu', exact: true })).toBeVisible();
    const learnerNav = studentPage.getByRole('navigation', { name: 'Điều hướng dashboard', exact: true });
    await expect(learnerNav.getByRole('link', { name: /^Kiến thức nền Học và ôn tập/ })).toHaveAttribute('href', '/knowledge');
    await expect(learnerNav.locator('a[href="/learning-packs"]')).toHaveCount(0);
  } finally {
    try { await studentContext.close(); }
    finally { await cleanupProjections?.(); }
  }

  const adminContext = await browser.newContext({ baseURL });
  const adminPage = await adminContext.newPage();
  try {
    await login(adminPage, process.env.E2E_ADMIN_EMAIL!, /\/admin(?:\/|$)/);
    const adminNav = adminPage.getByRole('navigation', { name: 'Điều hướng quản trị', exact: true });
    await expect(adminNav.getByText('Tri thức chuẩn', { exact: true })).toBeVisible();
    await expect(adminNav.getByText('Bảo trì mục tiêu đã có', { exact: true })).toBeVisible();
    await expect(adminNav.locator('a[href="/admin/knowledge"]')).toHaveCount(1);
    await expect(adminNav.locator('a[href="/admin/knowledge/mappings"]')).toHaveCount(0);
    await expect(adminNav.getByRole('link', { name: /Learning foundation/ })).toHaveAttribute('href', '/admin/learning-foundation');
    await expect(adminNav.getByRole('link', { name: /Learning path catalog/ })).toHaveAttribute('href', '/admin/learning-path-catalog');
    await adminNav.getByRole('link', { name: /^Kiến thức chuẩn Quản lý nội dung/ }).click();
    await expect(adminPage).toHaveURL(/\/admin\/knowledge$/);
    await expect(adminPage.getByRole('heading', { name: 'Quản lý tri thức chuẩn', exact: true })).toBeVisible();
    await expect(adminPage.getByRole('button', { name: 'Tải lại mapping', exact: true })).toBeVisible();
  } finally {
    await adminContext.close();
  }
});
