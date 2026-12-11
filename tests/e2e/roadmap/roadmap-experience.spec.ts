import { test, expect as baseExpect } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import type { Page } from '@playwright/test';
import type { PersonalRoadmapView, RoadmapDataset } from '@lms/types';
const expect = baseExpect.configure({ timeout: 30000 });

test('Roadmap quick view opens with the keyboard and restores focus on Escape', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/roadmaps?sort=topics_desc');
  const trigger = page.getByRole('button', { name: /^Xem nhanh / }).first();
  const label = await trigger.getAttribute('aria-label');
  await trigger.focus();
  await trigger.press('Enter');
  const preview = page.getByRole('dialog', { name: label! });
  await expect(preview).toBeVisible();
  await expect(preview.getByRole('button', { name: 'Đóng xem nhanh', exact: true })).toBeFocused();
  const bounds = await preview.boundingBox();
  expect(bounds!.x).toBeGreaterThanOrEqual(0);
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
  await page.keyboard.press('Escape');
  await expect(preview).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('public Item reader fits narrow viewports without clipping its sidebar or heading', async ({ page }) => {
  await page.goto('/roadmaps/backend/items/programming-foundations');
  await expect(page.getByRole('heading', { name: 'Nguyên lý lập trình', exact: true })).toBeVisible();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const bounds = await page.locator('main').evaluate((main) =>
      [...main.querySelectorAll('aside, h1')].map((element) => {
        const rect = element.getBoundingClientRect();
        return { left: rect.left, right: rect.right };
      }),
    );
    expect(bounds.length).toBeGreaterThan(0);
    for (const rect of bounds) {
      expect(rect.left).toBeGreaterThanOrEqual(0);
      expect(rect.right).toBeLessThanOrEqual(width);
    }
  }
});

test('R2 guest graph, drawer and browser history preserve exploration', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/roadmaps/backend');
  await expect(page.getByRole('button', { name: 'Sơ đồ lộ trình (Graph)', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.getByRole('link', { name: 'HTTP và API', exact: true }).first().click();
  const drawer = page.getByRole('dialog');
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole('heading', { name: 'Kiến thức cốt lõi', exact: true })).toBeVisible();
  const resources = drawer.getByRole('region', { name: 'Tầng 2: Tài nguyên học tập' });
  await expect(resources.getByRole('heading', { name: 'Tài liệu đọc thêm', exact: true })).toBeVisible();
  await expect(resources.locator('a[href^="https://"]').first()).toBeVisible();
  await expect(page).toHaveURL(/item=http-api-fundamentals/);
  await page.setViewportSize({ width: 390, height: 844 });
  const readerBounds = await page.locator('#roadmap-reader').boundingBox();
  expect(readerBounds?.x).toBe(0);
  expect(readerBounds?.width).toBe(390);
  const content = page.locator('#roadmap-reader-content');
  await content.hover();
  await page.mouse.wheel(0, 700);
  await expect.poll(() => content.evaluate(element => element.scrollTop)).toBeGreaterThan(0);
  await expect(page.getByRole('button', { name: 'Đóng chủ đề', exact: true })).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(page.getByRole('link', { name: 'HTTP và API', exact: true }).first()).toBeFocused();
  await page.goBack();
  await expect(drawer).toBeVisible();
  await page.goForward();
  await expect(drawer).toBeHidden();
  await page.getByRole('button', { name: 'Danh sách theo phần', exact: true }).click();
  await expect(page).toHaveURL(/view=sections/);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

async function requestGetWithRetry(request: Page['request'], url: string) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const response = await request.get(url);
    if (response.status() !== 429) return response;
    const retryAfter = Number(response.headers()['retry-after'] ?? '10');
    await new Promise(resolve => setTimeout(resolve, Math.max(retryAfter, 5) * 1000));
  }
  return request.get(url);
}

test('R2 all offered routes and alternatives resolve every public Item', async ({ page, request }) => {
  test.setTimeout(600000);
  const catalog = (await (await requestGetWithRetry(request, 'http://localhost:8000/course/api/public/roadmaps')).json()).data.dataset;
  const verifiedItems = new Set<string>();
  for (const { slug } of catalog.roadmaps) {
    // Keep the whole-catalog crawl within Kong's normal 100 requests/minute (~55 req/min).
    await new Promise(resolve => setTimeout(resolve, 2_000));
    const response = await requestGetWithRetry(request, `http://localhost:8000/course/api/public/roadmaps/${slug}`);
    expect(response.ok()).toBe(true);
    const { data } = await response.json();
    await page.goto(`/roadmaps/${slug}`);
    await expect(page.getByRole('heading', { name: data.roadmap.title, exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sơ đồ lộ trình (Graph)', exact: true })).toBeVisible();
    await expect(page.locator('svg [data-relation-id]')).toHaveCount(data.roadmap.relations.length);
    for (const placement of data.roadmap.placements) {
      await expect(page.locator(`[data-placement-id="${placement.id}"] a[data-item-link]`)).toHaveAttribute('href', `/roadmaps/${slug}/items/${placement.itemId}`);
      if (verifiedItems.has(placement.itemId)) continue;
      verifiedItems.add(placement.itemId);
      await new Promise(resolve => setTimeout(resolve, 750));
      const item = await requestGetWithRetry(request, `http://localhost:8000/course/api/public/roadmap-items/${placement.itemId}`);
      expect(item.ok()).toBe(true);
      expect((await item.json()).data.item.id).toBe(placement.itemId);
    }
  }
});


test('R2 drawer retains recovery and ignores obsolete Item responses', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/roadmaps/backend?view=sections');
  await page.route('**/roadmaps/backend**', route => route.request().method() === 'POST' && route.request().postData()?.includes('http-api-fundamentals') ? route.abort() : route.continue());
  await page.getByRole('link', { name: 'HTTP và API', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.getByRole('heading', { name: 'Chưa tải được Item' })).toBeVisible();
  await page.unroute('**/roadmaps/backend**');
  await dialog.getByRole('button', { name: 'Thử tải lại Item' }).click();
  await expect(dialog.getByRole('heading', { name: 'Kiến thức cốt lõi', exact: true })).toBeVisible();
  await dialog.getByRole('navigation', { name: 'Chuyển chủ đề', exact: true }).getByRole('button').last().click();
  await expect(dialog.getByRole('heading', { name: 'Danh tính phiên và quyền trên API', exact: true })).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Kiến thức cốt lõi', exact: true })).toBeVisible();
  await dialog.getByRole('link', { name: 'Mở trong trang toàn màn hình', exact: true }).click();
  await expect(page).toHaveURL(/view=sections/);
  await page.getByRole('link', { name: 'Quay lại roadmap', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Danh sách theo phần', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('R2 discovery is public, deterministic and preserves query filters', async ({ page }) => {
  await page.goto('/roadmaps');
  await expect(page.getByRole('heading', { name: 'Lộ trình nghề nghiệp (Role-based)', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Lộ trình kỹ năng chuyên sâu (Skill-based)', exact: true })).toBeVisible();
  await page.getByLabel('Bạn muốn tìm lộ trình nghề nghiệp hay công nghệ nào?', { exact: true }).fill('http');
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  await expect(page).toHaveURL(/q=http/);
  await expect(page.getByRole('heading', { name: 'Chủ đề kiến thức khớp trực tiếp', exact: true })).toBeVisible();
  await page.getByRole('link', { name: /^Kỹ năng \(Skill-based\)/ }).click();
  await expect(page).toHaveURL(/q=http.*kind=SKILL_BASED/);
  await expect(page.getByLabel('Bạn muốn tìm lộ trình nghề nghiệp hay công nghệ nào?', { exact: true })).toHaveValue('http');
  await page.getByLabel('Bạn muốn tìm lộ trình nghề nghiệp hay công nghệ nào?', { exact: true }).fill('development-no-match-999');
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Không tìm thấy lộ trình phù hợp', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Xóa bộ lọc & xem tất cả', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Lộ trình nghề nghiệp (Role-based)', exact: true })).toBeVisible();
});



test('R2 slow Item response cannot replace the newly selected subject', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/roadmaps/backend');
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  let waiting = false;
  await page.route('**/roadmaps/backend**', async route => {
    if (route.request().method() !== 'POST' || !route.request().postData()?.includes('http-api-fundamentals')) return route.continue();
    const response = await route.fetch();
    waiting = true;
    await held;
    await route.fulfill({ response });
  });
  await page.getByRole('link', { name: 'HTTP và API', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  try {
    await expect.poll(() => waiting).toBe(true);
    await dialog.getByRole('navigation', { name: 'Chuyển chủ đề', exact: true }).getByRole('button').last().click();
    await expect(dialog.getByRole('heading', { name: 'Danh tính phiên và quyền trên API', exact: true })).toBeVisible();
    release();
    await expect(dialog.getByRole('heading', { name: 'Kiến thức cốt lõi', exact: true })).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'HTTP và API', exact: true })).toHaveCount(0);
    await expect(dialog).toContainText('authentication');
  } finally { release(); }
});

test('R2 changed reading journeys meet serious/critical accessibility checks @a11y', async ({ page }) => {
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/roadmaps');
  await expect(page.getByRole('heading', { name: 'Lộ trình kỹ năng chuyên sâu (Skill-based)', exact: true })).toBeVisible();
  expect((await new AxeBuilder({ page }).include('main').analyze()).violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  await page.goto('/roadmaps/java?view=sections');
  await expect(page.getByRole('link', { name: 'Nền tảng Java', exact: true }).first()).toBeVisible();
  expect((await new AxeBuilder({ page }).include('main').analyze()).violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  await page.getByRole('link', { name: 'Nền tảng Java', exact: true }).first().click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Tài liệu đọc thêm', exact: true })).toBeVisible();
  expect((await new AxeBuilder({ page }).include('[role="dialog"]').analyze()).violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('button', { name: 'Sơ đồ lộ trình (Graph)', exact: true }).click();
  expect((await new AxeBuilder({ page }).include('main').analyze()).violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
});


test('R2 account choice made during loading remains explicitly saveable', async ({ page }) => {
  test.setTimeout(180000);
  const catalogResponse = await requestGetWithRetry(page.request, 'http://localhost:8000/course/api/public/roadmaps');
  expect(catalogResponse.status()).toBe(200);
  const roadmaps = (await catalogResponse.json()).data.dataset.roadmaps as Array<{
    id: string; slug: string; choiceSets: Array<{ id: string; candidates: Array<{ id: string }> }>;
  }>;
  const multiChoice = roadmaps.find(roadmap => roadmap.choiceSets.some(choiceSet => choiceSet.candidates.length >= 2));
  test.skip(!multiChoice, 'Requires a public canonical roadmap with >= 2 published choice candidates in catalog.');
  await page.goto('/login?returnTo=%2Froadmaps%2Fjava');
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL('**/roadmaps/java');
  const token = (await page.context().cookies()).find(c => c.name === 'accessToken')?.value;
  const headers = { Authorization: `Bearer ${token}` };
  const endpoint = 'http://localhost:8000/learning/api/roadmap-progress/roadmap.frontend';
  const before = (await (await page.request.get(endpoint, { headers })).json()).data;
  const group = 'frontend.framework-track';
  const choice = before.choices[group] === 'track-vue' ? 'track-react' : 'track-vue';
  let release!: () => void;
  const held = new Promise<void>(resolve => { release = resolve; });
  let waiting = false;
  await page.route('**/api/roadmap-progress/roadmap.frontend', async route => {
    const response = await route.fetch();
    waiting = true;
    await held;
    await route.fulfill({ response });
  });
  try {
    await page.goto('/roadmaps/frontend');
    await expect.poll(() => waiting).toBe(true);
    await page.locator(`input[type="radio"][value="${choice}"]`).check();
    await expect(page.getByRole('status', { name: 'Trạng thái Roadmap', exact: true })).toContainText('chưa lưu vào tiến độ tài khoản');
    release();
    await page.getByRole('button', { name: 'Lưu lựa chọn đang xem', exact: true }).click();
    await expect(page.getByRole('status', { name: 'Trạng thái Roadmap', exact: true })).toContainText('Đã lưu lựa chọn');
    const saved = (await (await page.request.get(endpoint, { headers })).json()).data;
    expect(saved.choices[group]).toBe(choice);
    await page.getByRole('button', { name: 'Bỏ lựa chọn', exact: true }).click();
    await expect(page.getByRole('status', { name: 'Trạng thái Roadmap', exact: true })).toContainText('Đã lưu lựa chọn');
    await expect.poll(async () => (await (await page.request.get(endpoint, { headers })).json()).data.choices[group]).toBeUndefined();
    await page.reload();
    await expect(page.locator(`input[type="radio"][name="${group}"]:checked`)).toHaveCount(0);
    await expect(page.getByRole('region', { name: 'Tiến độ roadmap', exact: true })).toContainText('Chưa chọn');
  } finally {
    release();
    const current = (await (await page.request.get(endpoint, { headers })).json()).data;
    const restored = await page.request.put(endpoint, { headers, data: { expectedRevision: current.revision, choices: before.choices, cursorItemId: before.cursorItemId } });
    expect(restored.ok()).toBe(true);
  }
});

test('Home landing page and authentication recovery flows render correctly', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Làm chủ sự nghiệp công nghệ qua lộ trình chuẩn hóa');
  await expect(page.getByRole('heading', { name: 'Hành trình chuẩn hóa giúp bạn tự chủ năng lực công nghệ' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Bắt đầu từ vai trò nghề nghiệp hoặc kỹ năng chuyên sâu' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Học kinh nghiệm thực chiến cùng các chuyên gia' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Học tập thực chất, tôn trọng người học' })).toBeVisible();

  // Mobile viewport responsiveness check
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // Forgot password flow
  await page.goto('/forgot-password');
  await expect(page.getByRole('heading', { name: 'Quên mật khẩu', exact: true })).toBeVisible();
  await expect(page.getByLabel('Email', { exact: true })).toBeVisible();

  // Reset password flow
  await page.goto('/reset-password');
  await expect(page.getByRole('heading', { name: 'Đặt lại mật khẩu', exact: true })).toBeVisible();
});



const gateway = process.env.E2E_GATEWAY_URL || 'http://localhost:8000';
const ownedActors = new Set<string>();

async function login(page: Page, role: 'student' | 'admin' = 'student', returnTo = '/my-roadmaps') {
  const email = role === 'admin' ? process.env.E2E_ADMIN_EMAIL : process.env.E2E_STUDENT_FREE_EMAIL;
  test.skip(!email || !process.env.E2E_PASSWORD, `Requires the configured development ${role} account.`);
  await page.goto(`/login?returnTo=${encodeURIComponent(returnTo)}`);
  await page.getByLabel('Email', { exact: true }).fill(email!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(url => url.pathname === returnTo.split('?')[0], { waitUntil: 'domcontentloaded', timeout: 30_000 });
}

async function readPlan(page: Page, id: string): Promise<PersonalRoadmapView> {
  const response = await page.request.get(`/api/my-roadmaps/${id}`);
  expect(response.status()).toBe(200);
  const body = await response.json();
  if (!body.data) throw new Error('Personal roadmap response did not contain a plan.');
  return body.data as PersonalRoadmapView;
}

test('public discovery clears only the query, hides draft branches, and numbers placements consistently', async ({ page }) => {
  test.setTimeout(90_000);
  const publicResponse = await requestGetWithRetry(page.request, `${gateway}/course/api/public/roadmaps`);
  expect(publicResponse.status()).toBe(200);
  const dataset = (await publicResponse.json()).data.dataset as RoadmapDataset;
  expect(dataset.roadmaps.length).toBeGreaterThan(0);
  expect(dataset.roadmaps.every(roadmap => ['PREVIEW', 'SUPPORTED'].includes(roadmap.status))).toBe(true);

  await page.goto('/roadmaps?domain=backend&q=redis');
  await page.getByRole('textbox', { name: /Bạn muốn tìm lộ trình nghề nghiệp/ }).waitFor();
  await page.getByRole('link', { name: 'Xóa từ khóa tìm kiếm' }).click();
  await page.waitForURL(url => url.pathname === '/roadmaps' && url.searchParams.get('domain') === 'backend' && !url.searchParams.has('q'));
  await expect(page.getByRole('textbox', { name: /Bạn muốn tìm lộ trình nghề nghiệp/ })).toHaveValue('');
  if ((await page.locator('a[href="/roadmaps/redis"]').count()) === 0) {
    const viewAll = page.getByRole('link', { name: /Xem tất cả/ });
    if ((await viewAll.count()) > 0) await viewAll.first().click();
  }
  await expect(page.locator('a[href="/roadmaps/redis"]').first()).toBeVisible();

  await page.goto('/roadmaps/frontend');
  await expect(page.getByRole('button', { name: 'Chọn theo học', exact: true })).toBeDisabled();
  await expect(page.locator('#roadmap-follow-disabled-reason')).toContainText('nhánh bắt buộc chưa được công bố');
  await expect(page.getByRole('heading', { name: 'Nhánh đang chuẩn bị/chưa công bố' })).toBeVisible();

  await page.goto('/roadmaps/typescript?view=sections');
  const placementNumbers = async () => page.locator('[data-placement-id]').evaluateAll(nodes => Object.fromEntries(
    nodes.map(node => [node.getAttribute('data-placement-id'), node.textContent?.match(/#(\d{2})/)?.[1] ?? null]),
  ));
  const sections = await placementNumbers();
  expect(Object.keys(sections).length).toBeGreaterThan(1);
  expect(Object.values(sections)).toEqual(Object.keys(sections).map((_, index) => String(index + 1).padStart(2, '0')));
  await page.getByRole('button', { name: 'Sơ đồ lộ trình (Graph)' }).click();
  await expect.poll(placementNumbers).toEqual(sections);
});

test('Admin can search references and reuse saved records at 1024px without editing identity', async ({ page }) => {
  test.setTimeout(120_000);
  await login(page, 'admin', '/admin');
  await page.setViewportSize({ width: 1024, height: 900 });
  await page.goto('/admin/roadmaps');
  await expect(page.getByRole('heading', { name: 'Roadmap & Item' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  const collections = page.getByRole('navigation', { name: 'Nhóm dữ liệu biên tập' });
  await collections.getByRole('button', { name: /^Items/ }).click();
  const itemSearch = page.locator('input[placeholder^="Tìm Items"]');
  await expect(itemSearch).toBeVisible();
  expect(await itemSearch.evaluate(element => element.getBoundingClientRect().width)).toBeGreaterThan(180);
  await itemSearch.fill('graphql');
  const itemRow = page.getByRole('button', { name: /GraphQL/i }).first();
  await expect(itemRow).toBeVisible();
  await itemRow.click();
  const savedId = page.getByLabel('Mã bản ghi', { exact: true });
  await expect(savedId).toHaveAttribute('readonly', '');
  expect(await savedId.evaluate(element => element.getBoundingClientRect().width)).toBeGreaterThan(280);
  const sourceRefs = page.getByRole('group', { name: 'Nguồn tham chiếu' }).first();
  const sourceSearch = sourceRefs.getByRole('searchbox', { name: 'Tìm trong nguồn tham chiếu' });
  await expect(sourceSearch).toBeVisible();
  expect(await sourceSearch.evaluate(element => element.getBoundingClientRect().width)).toBeGreaterThan(280);
  await sourceSearch.fill('graphql');
  await expect(sourceRefs.getByRole('status').first()).toContainText('8 kết quả');

  await collections.getByRole('button', { name: /^Roadmaps/ }).click();
  await page.getByPlaceholder('Tìm Roadmaps…').fill('graphql');
  await page.getByRole('button', { name: /GraphQL/i }).first().click();
  await page.getByRole('button', { name: 'Thêm kiến thức có sẵn' }).click();
  const dialog = page.getByRole('dialog', { name: 'Thêm kiến thức có sẵn vào lộ trình' });
  await expect(dialog).toBeVisible();
  await dialog.getByLabel('Tìm kiếm kiến thức').fill('GraphQL');
  await expect(dialog.getByText(/graphql/i).first()).toBeVisible();
  await dialog.getByRole('button', { name: 'Đóng', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Lưu bản nháp' })).toBeDisabled();
});

test.describe('owner-scoped learner workspace journey', () => {
  let actorId: string | undefined;

  test.beforeEach(async ({ page }) => {
    const email = `ecosystem-${randomUUID()}@nexedu.test`;
    const password = `Development!${randomUUID()}`;
    const session = await createDevelopmentSession({ email, password, name: 'Roadmap ecosystem technical acceptance' }, gateway);
    actorId = session.user.id as string;
    ownedActors.add(actorId);
    await page.goto(`/login?returnTo=${encodeURIComponent('/my-roadmaps')}`);
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/my-roadmaps', { waitUntil: 'domcontentloaded' });
  });

  test.afterEach(async () => {
    if (!actorId || !ownedActors.has(actorId)) return;
    const { resolveAndVerifyDevelopmentTargets } = await new Function('specifier', 'return import(specifier)')(pathToFileURL(path.resolve('scripts/lib/development-targets.mjs')).href);
    const targets = await resolveAndVerifyDevelopmentTargets(['learning', 'auth'], { includeGenericOverrides: false });
    for (const service of ['learning', 'auth']) {
      const target = targets.find((entry: { service: string }) => entry.service === service);
      if (!target) throw new Error(`Missing verified ${service} development database target.`);
      const db = new pg.Client({ connectionString: target.connectionString, connectionTimeoutMillis: 15_000 });
      await db.connect();
      try {
        await db.query('BEGIN');
        if (service === 'learning') {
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
    ownedActors.delete(actorId);
    actorId = undefined;
  });

  test('searches, retains canonical learner edits, archives, filters, and restores only this new plan', async ({ page }) => {
    test.setTimeout(180_000);
    const title = `Roadmap final ${randomUUID().slice(0, 8)}`;
    const created = await page.request.post('/api/my-roadmaps', { headers: { Origin: process.env.E2E_BASE_URL || 'http://localhost:3000' }, data: { commandId: randomUUID(), mode: 'BLANK', title } });
    expect(created.status()).toBe(201);
    const planId = (await created.json()).data.planId as string;

    await page.goto(`/my-roadmaps/${planId}?edit=1`);
    await expect(page.getByLabel('Tên lộ trình')).toHaveValue(title);
    await page.getByRole('button', { name: 'Thêm mục đầu tiên' }).click();
    const picker = page.getByRole('dialog', { name: 'Thêm vào lộ trình' });
    await expect(picker).toBeVisible();
    await expect(picker.getByText(/Đang hiển thị 30 trong/)).toBeVisible();
    await picker.getByRole('button', { name: 'Xem thêm 30 chủ đề', exact: true }).focus();
    await page.keyboard.press('Enter');
    await expect(picker.getByText(/Đang hiển thị 60 trong/)).toBeVisible();
    await picker.locator('#personal-item-search').fill('GraphQL');
    const graphqlRow = picker.locator('li').filter({ hasText: /GraphQL/i }).first();
    await expect(graphqlRow).toBeVisible();
    await graphqlRow.getByRole('button', { name: 'Thêm', exact: true }).click();
    await page.keyboard.press('Escape');
    const saving = page.waitForResponse(response => response.url().endsWith(`/api/my-roadmaps/${planId}`) && response.request().method() === 'PUT');
    await page.getByRole('button', { name: 'Lưu thay đổi', exact: true }).click();
    await page.getByRole('dialog', { name: 'Lưu thay đổi lộ trình?' }).getByRole('button', { name: 'Xác nhận lưu' }).click();
    expect((await saving).status()).toBe(200);
    const saved = await readPlan(page, planId);
    expect(saved.title).toBe(title);
    expect(saved.document.placements).toHaveLength(1);
    expect(saved.document.placements[0].ref).toMatchObject({ kind: 'CANONICAL', itemId: expect.stringMatching(/graphql/i) });

    await page.goto('/my-roadmaps');
    await page.getByPlaceholder('Tìm theo tên lộ trình...').fill(title);
    const card = page.getByRole('article', { name: title });
    await expect(card).toBeVisible();
    await card.getByRole('button', { name: 'Đổi tên', exact: true }).click();
    const newTitle = `${title} renamed`;
    await page.getByLabel('Tên lộ trình', { exact: true }).fill(newTitle);
    await page.getByRole('button', { name: 'Lưu tên mới', exact: true }).click();
    await expect(page.getByRole('article', { name: newTitle })).toBeVisible();
    await page.getByPlaceholder('Tìm theo tên lộ trình...').fill('no-such-plan');
    await expect(page.getByText(/Không tìm thấy lộ trình phù hợp/)).toBeVisible();
    await page.getByRole('button', { name: 'Xóa bộ lọc tìm kiếm' }).click();
    const renamed = page.getByRole('article', { name: newTitle });
    await expect(renamed).toBeVisible();
    await renamed.getByRole('button', { name: 'Lưu trữ', exact: true }).click();
    await page.getByRole('dialog', { name: 'Lưu trữ lộ trình?' }).getByRole('button', { name: 'Xác nhận lưu trữ' }).click();
    await page.getByRole('button', { name: 'Đã lưu trữ' }).click();
    const archived = page.getByRole('article', { name: newTitle });
    await expect(archived).toBeVisible();
    await archived.getByRole('button', { name: 'Khôi phục', exact: true }).click();
    await page.getByRole('dialog', { name: 'Khôi phục lộ trình?' }).getByRole('button', { name: 'Xác nhận khôi phục' }).click();
    await page.getByRole('button', { name: 'Đã chọn theo học' }).click();
    await expect(page.getByRole('article', { name: newTitle })).toBeVisible();
    expect((await readPlan(page, planId)).status).toBe('ACTIVE');
  });

  test('searches beyond page one, preserves archived page state, and recovers cross-source title conflicts', async ({ page }) => {
    test.setTimeout(180_000);
    const anchorTitle = `Roadmap fixture ${randomUUID().slice(0, 8)}`;
    const created = await page.request.post('/api/my-roadmaps', { headers: { Origin: process.env.E2E_BASE_URL || 'http://localhost:3000' }, data: { commandId: randomUUID(), mode: 'BLANK', title: anchorTitle } });
    expect(created.status()).toBe(201);
    const anchorId = (await created.json()).data.planId as string;
    const anchor = await readPlan(page, anchorId);
    const searchTarget = `Off page one ${randomUUID().slice(0, 8)}`;
    const targetTime = new Date(Date.now() - 86_400_000);
    const baseTime = Date.now();
    const catalogResponse = await page.request.get(`${gateway}/course/api/public/roadmaps`);
    expect(catalogResponse.status()).toBe(200);
    const catalog = (await catalogResponse.json()).data.dataset as RoadmapDataset;
    const graphqlRoadmap = catalog.roadmaps.find(roadmap => roadmap.id === 'roadmap.graphql');
    const otherSource = catalog.roadmaps.find(roadmap => roadmap.id !== graphqlRoadmap?.id);
    expect(graphqlRoadmap).toBeTruthy();
    expect(otherSource).toBeTruthy();

    const fixtures = [
      ...Array.from({ length: 50 }, (_, index) => ({
        id: randomUUID(), ownerId: actorId!, title: `Page one filler ${index + 1} ${randomUUID().slice(0, 4)}`,
        sourceRoadmapId: null, status: 'ACTIVE', revision: 1, document: anchor.document, learningState: {},
        createdAt: new Date(baseTime + index * 1000), updatedAt: new Date(baseTime + (index + 1) * 1000), archivedAt: null,
      })),
      {
        id: randomUUID(), ownerId: actorId!, title: searchTarget, sourceRoadmapId: null, status: 'ACTIVE', revision: 1,
        document: anchor.document, learningState: {}, createdAt: targetTime, updatedAt: targetTime, archivedAt: null,
      },
      {
        id: randomUUID(), ownerId: actorId!, title: graphqlRoadmap!.title, sourceRoadmapId: otherSource!.id, status: 'ACTIVE', revision: 1,
        document: anchor.document, learningState: {}, createdAt: new Date(baseTime - 1000), updatedAt: new Date(baseTime - 1000), archivedAt: null,
      },
      ...Array.from({ length: 51 }, (_, index) => ({
        id: randomUUID(), ownerId: actorId!, title: `Archived fixture ${index + 1} ${randomUUID().slice(0, 4)}`,
        sourceRoadmapId: null, status: 'ARCHIVED', revision: 1, document: anchor.document, learningState: {},
        createdAt: new Date(baseTime + index * 1000), updatedAt: new Date(baseTime + (index + 1) * 1000), archivedAt: new Date(baseTime + (index + 1) * 1000),
      })),
    ];
    const { resolveAndVerifyDevelopmentTargets } = await new Function('specifier', 'return import(specifier)')(pathToFileURL(path.resolve('scripts/lib/development-targets.mjs')).href);
    const learningTarget = (await resolveAndVerifyDevelopmentTargets(['learning'], { includeGenericOverrides: false })).find((entry: { service: string }) => entry.service === 'learning');
    if (!learningTarget) throw new Error('Missing verified Learning development database target.');
    const db = new pg.Client({ connectionString: learningTarget.connectionString, connectionTimeoutMillis: 15_000 });
    await db.connect();
    try {
      const params: unknown[] = [];
      const values = fixtures.map((fixture, index) => {
        const start = index * 11;
        params.push(fixture.id, fixture.ownerId, fixture.title, fixture.sourceRoadmapId, fixture.status, fixture.revision,
          JSON.stringify(fixture.document), JSON.stringify(fixture.learningState), fixture.createdAt, fixture.updatedAt, fixture.archivedAt);
        return `($${start + 1}, $${start + 2}, $${start + 3}, $${start + 4}, $${start + 5}, $${start + 6}, $${start + 7}::jsonb, $${start + 8}::jsonb, $${start + 9}, $${start + 10}, $${start + 11})`;
      });
      await db.query(`INSERT INTO personal_roadmaps (id, owner_id, title, source_roadmap_id, status, revision, document, learning_state, created_at, updated_at, archived_at) VALUES ${values.join(', ')}`, params);
    } finally { await db.end(); }

    const firstPage = await page.request.get('/api/my-roadmaps?status=ACTIVE&page=1&pageSize=50');
    expect(firstPage.status()).toBe(200);
    expect((await firstPage.json()).data.entries.some((entry: { title: string }) => entry.title === searchTarget)).toBe(false);
    const searched = await page.request.get(`/api/my-roadmaps?status=ACTIVE&page=1&pageSize=50&search=${encodeURIComponent(searchTarget)}`);
    expect(searched.status()).toBe(200);
    expect((await searched.json()).data).toMatchObject({ total: 1, entries: [{ title: searchTarget }] });

    await page.getByPlaceholder('Tìm theo tên lộ trình...').fill(searchTarget);
    await expect(page.getByRole('article', { name: searchTarget })).toBeVisible();
    await page.goto('/my-roadmaps?status=ARCHIVED&page=2');
    await expect(page).toHaveURL(/status=ARCHIVED&page=2/);
    await expect(page.getByRole('navigation', { name: 'Trang lộ trình' })).toContainText('Trang 2 / 2');
    const secondArchivedPage = await page.request.get('/api/my-roadmaps?status=ARCHIVED&page=2&pageSize=50');
    expect(secondArchivedPage.status()).toBe(200);
    expect((await secondArchivedPage.json()).data).toMatchObject({ total: 51, page: 2, entries: [{ status: 'ARCHIVED' }] });

    await page.goto(`/my-roadmaps/new?source=${encodeURIComponent(graphqlRoadmap!.id)}`);
    const previewButton = page.getByRole('button', { name: 'Xem nội dung', exact: true });
    await expect(previewButton).toBeEnabled();
    await previewButton.click();
    const titleField = page.getByLabel('Tên lộ trình của bạn', { exact: true });
    await expect(titleField).toHaveValue(`${graphqlRoadmap!.title} (1)`);
    await titleField.fill(graphqlRoadmap!.title);
    const conflictResponse = page.waitForResponse(response => response.url().endsWith('/api/my-roadmaps') && response.request().method() === 'POST' && response.status() === 409);
    await page.getByRole('button', { name: /Theo dõi roadmap này|Tạo thêm một bản cá nhân/ }).click();
    await page.getByRole('dialog', { name: 'Thêm vào Lộ trình của tôi?' }).getByRole('button', { name: 'Xác nhận theo dõi' }).click();
    const conflict = await conflictResponse;
    const conflictBody = await conflict.json();
    expect(conflictBody.data).toEqual({ suggestedTitle: `${graphqlRoadmap!.title} (1)` });
    await expect(page.getByRole('alert').filter({ hasText: 'Tên My Roadmap đã được dùng' })).toBeVisible();
    await page.getByRole('button', { name: `Dùng tên gợi ý: ${graphqlRoadmap!.title} (1)`, exact: true }).click();
    await expect(titleField).toHaveValue(`${graphqlRoadmap!.title} (1)`);
    const successfulCreate = page.waitForResponse(response => response.url().endsWith('/api/my-roadmaps') && response.request().method() === 'POST' && response.status() === 201);
    await page.getByRole('button', { name: /Theo dõi roadmap này|Tạo thêm một bản cá nhân/ }).click();
    await page.getByRole('dialog', { name: 'Thêm vào Lộ trình của tôi?' }).getByRole('button', { name: 'Xác nhận theo dõi' }).click();
    expect((await successfulCreate).status()).toBe(201);
    await page.waitForURL(url => /^\/my-roadmaps\/[0-9a-f-]{36}$/.test(url.pathname), { waitUntil: 'domcontentloaded' });
    const finalPlan = await readPlan(page, page.url().split('/').at(-1)!);
    expect(finalPlan.title).toBe(`${graphqlRoadmap!.title} (1)`);
    expect(finalPlan.sourceRoadmapId).toBe(graphqlRoadmap!.id);
  });
});

test('career review keeps select-all controls and preserves an explicit Catalog selection', async ({ page }) => {
  test.setTimeout(90_000);
  await login(page, 'student', '/my-roadmaps/intelligence');
  const jdText = 'Required: Docker and Kubernetes. Nice to have: SQL.';
  await page.getByTestId('career-source-jd').fill(jdText);
  await page.locator('input[type="checkbox"][aria-label]').check();

  const analysis = page.waitForResponse(response => response.url().endsWith('/roadmap-intelligence/analyze') && response.request().method() === 'POST');
  await page.getByTestId('career-analyze').click();
  const analysisResponse = await analysis;
  expect(analysisResponse.status()).toBe(200);
  expect(analysisResponse.request().postDataJSON().useAi).toBe(false);
  const requirements = (await analysisResponse.json()).data.requirements as Array<{ id: string; label: string; priority: string; sourceKind: string; sourceText: string; start: number; end: number }>;
  expect(requirements.length).toBeGreaterThan(0);
  for (const requirement of requirements) {
    expect(requirement.sourceKind).toBe('JD');
    expect(requirement.start).toBeGreaterThanOrEqual(0);
    expect(requirement.end).toBeGreaterThan(requirement.start);
    expect(jdText.slice(requirement.start, requirement.end)).toBe(requirement.sourceText);
  }
  expect(requirements.find(requirement => requirement.label.toLowerCase() === 'docker')?.priority).toBe('MUST');
  expect(requirements.find(requirement => requirement.label.toLowerCase() === 'kubernetes')?.priority).toBe('MUST');
  expect(requirements.find(requirement => requirement.label.toLowerCase() === 'sql')?.priority).toBe('NICE');

  await page.getByTestId('career-select-all').click();
  for (const requirement of requirements) await expect(page.getByTestId('career-requirement-' + requirement.id)).toBeChecked();
  await page.getByTestId('career-select-all').uncheck();
  for (const requirement of requirements) await expect(page.getByTestId('career-requirement-' + requirement.id)).not.toBeChecked();

  const catalogSearch = page.getByTestId('career-catalog-search');
  await catalogSearch.fill('UncataloguedQuantumWidget');
  await expect(page.locator('[data-testid^="career-catalog-result-"]')).toHaveCount(0);
  await catalogSearch.fill('GraphQL');
  const graphQlResult = page.getByTestId('career-catalog-result-roadmap.graphql');
  await expect(graphQlResult).toBeVisible();
  await graphQlResult.click();
  await page.locator('section[aria-labelledby="career-catalog-title"] button').filter({ hasText: /Th.m v.o danh s.ch/ }).click();
  await expect(page.getByRole('checkbox', { name: 'Bỏ chọn GraphQL', exact: true })).toBeChecked();

  const reviewSearch = page.getByLabel('Tìm trong kỹ năng đã nhận diện');
  await reviewSearch.fill('Docker');
  await expect(page.getByTestId('career-skill-row')).toHaveCount(1);
  await page.getByTestId('career-select-all').click();
  await reviewSearch.clear();
  await expect(page.getByRole('checkbox', { name: 'Chọn SQL', exact: true })).not.toBeChecked();

  await page.getByRole('button', { name: 'Thêm kỹ năng', exact: true }).click();
  await page.getByLabel('Tên kỹ năng mới').fill('NexEdu Review Fixture');
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await page.getByRole('button', { name: 'Sửa NexEdu Review Fixture', exact: true }).click();
  await page.getByLabel('Sửa tên hoặc hợp nhất kỹ năng').fill('Docker');
  await page.getByRole('button', { name: 'Xác nhận', exact: true }).click();
  await expect(page.getByRole('checkbox', { name: 'Bỏ chọn Docker', exact: true })).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Sửa NexEdu Review Fixture', exact: true })).toHaveCount(0);

  await page.getByTestId('career-select-all').click();
  await page.getByRole('combobox', { name: 'Mục đích cho SQL', exact: true }).click();
  await page.getByRole('option', { name: 'Ôn tập', exact: true }).click();
  await page.getByRole('combobox', { name: 'Ưu tiên học SQL', exact: true }).click();
  await page.getByRole('option', { name: 'Ưu tiên cao', exact: true }).click();
  const previewWait = page.waitForResponse(response => response.url().endsWith('/api/my-roadmaps/preview') && response.request().method() === 'POST');
  await page.getByTestId('career-match').click();
  const previewResponse = await previewWait;
  expect(previewResponse.status()).toBe(200);
  const previewRequest = previewResponse.request().postDataJSON();
  expect(previewRequest.mode).toBe('SKILLS');
  expect(previewRequest.skills).toEqual(expect.arrayContaining([
    expect.objectContaining({ label: 'GraphQL', catalogRef: { kind: 'ROADMAP', id: 'roadmap.graphql' } }),
  ]));
  const reviewedSql = previewRequest.skills.find((skill: { label: string }) => skill.label.toLowerCase() === 'sql');
  expect(reviewedSql).toMatchObject({ label: 'SQL', priority: 'MUST' });
  expect(previewRequest.careerDraft.reviewSkillIds).toContain(reviewedSql.id);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
import { createDevelopmentSession } from '../../../scripts/lib/development-identities.cjs';
