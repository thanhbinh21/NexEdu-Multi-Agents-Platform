import { test, expect as baseExpect } from '@playwright/test';
const expect = baseExpect.configure({ timeout: 30000 });

test('R2 guest graph, drawer and browser history preserve exploration', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/roadmaps/backend');
  await expect(page.getByRole('button', { name: 'Sơ đồ', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'HTTP và API', exact: true }).first().click();
  const drawer = page.getByRole('dialog');
  await expect(drawer).toBeVisible();
  await expect(drawer.getByRole('heading', { name: 'Nội dung cốt lõi', exact: true })).toBeVisible();
  await expect(drawer.getByRole('heading', { name: 'Tài nguyên miễn phí tuyển chọn', exact: true })).toBeVisible();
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
  await page.getByRole('button', { name: 'Theo phần', exact: true }).click();
  await expect(page).toHaveURL(/view=sections/);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('R2 all offered routes and alternatives resolve every public Item', async ({ page, request }) => {
  test.setTimeout(300000);
  const catalog = (await (await request.get('http://localhost:8000/course/api/public/roadmaps')).json()).data.dataset;
  const verifiedItems = new Set<string>();
  for (const { slug } of catalog.roadmaps) {
    // Keep the whole-catalog crawl within Kong's normal 100 requests/minute;
    // each page also requests its catalog/detail through the gateway.
    await new Promise(resolve => setTimeout(resolve, 3_000));
    const response = await request.get(`http://localhost:8000/course/api/public/roadmaps/${slug}`);
    expect(response.ok()).toBe(true);
    const { data } = await response.json();
    await page.goto(`/roadmaps/${slug}`);
    await expect(page.getByRole('heading', { name: data.roadmap.title, exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Sơ đồ', exact: true })).toBeVisible();
    await expect(page.locator('svg [data-relation-id]')).toHaveCount(data.roadmap.relations.length);
    for (const placement of data.roadmap.placements) {
      await expect(page.locator(`[data-placement-id="${placement.id}"] a[data-item-link]`)).toHaveAttribute('href', `/roadmaps/${slug}/items/${placement.itemId}`);
      if (verifiedItems.has(placement.itemId)) continue;
      verifiedItems.add(placement.itemId);
      await new Promise(resolve => setTimeout(resolve, 900));
      const item = await request.get(`http://localhost:8000/course/api/public/roadmap-items/${placement.itemId}`);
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
  await expect(dialog.getByRole('heading', { name: 'Nội dung cốt lõi', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: 'Chủ đề tiếp', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'Danh tính phiên và quyền trên API', exact: true })).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Nội dung cốt lõi', exact: true })).toBeVisible();
  await dialog.getByRole('link', { name: 'Mở trang đầy đủ', exact: true }).click();
  await expect(page).toHaveURL(/view=sections/);
  await page.getByRole('link', { name: 'Quay lại roadmap', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Theo phần', exact: true })).toHaveAttribute('aria-pressed', 'true');
});

test('R2 discovery is public, deterministic and preserves query filters', async ({ page }) => {
  await page.goto('/roadmaps');
  await expect(page.getByRole('heading', { name: 'Role-based', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Skill-based', exact: true })).toBeVisible();
  await page.getByLabel('Bạn muốn học gì?', { exact: true }).fill('http');
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  await expect(page).toHaveURL(/q=http/);
  await expect(page.getByRole('heading', { name: 'Chủ đề kiến thức', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Skill-based · Kỹ năng', exact: true }).click();
  await expect(page).toHaveURL(/q=http.*kind=SKILL_BASED/);
  await expect(page.getByLabel('Bạn muốn học gì?', { exact: true })).toHaveValue('http');
  await page.getByLabel('Bạn muốn học gì?', { exact: true }).fill('development-no-match-999');
  await page.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Chưa có nội dung phù hợp' })).toBeVisible();
  await page.getByRole('link', { name: 'Xóa bộ lọc', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Role-based', exact: true })).toBeVisible();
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
    await dialog.getByRole('button', { name: 'Chủ đề tiếp', exact: true }).click();
    await expect(dialog.getByRole('heading', { name: 'Danh tính phiên và quyền trên API', exact: true })).toBeVisible();
    release();
    await expect(dialog.getByRole('heading', { name: 'Nội dung cốt lõi', exact: true })).toBeVisible();
    await expect(dialog.getByRole('heading', { name: 'HTTP và API', exact: true })).toHaveCount(0);
    await expect(dialog).toContainText('authentication');
  } finally { release(); }
});

test('R2 changed reading journeys meet serious/critical accessibility checks @a11y', async ({ page }) => {
  const { default: AxeBuilder } = await import('@axe-core/playwright');
  test.setTimeout(90000);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/roadmaps');
  await expect(page.getByRole('heading', { name: 'Skill-based', exact: true })).toBeVisible();
  expect((await new AxeBuilder({ page }).include('main').analyze()).violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  await page.goto('/roadmaps/java?view=sections');
  await expect(page.getByRole('link', { name: 'Nền tảng Java', exact: true }).first()).toBeVisible();
  expect((await new AxeBuilder({ page }).include('main').analyze()).violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  await page.getByRole('link', { name: 'Nền tảng Java', exact: true }).first().click();
  await expect(page.getByRole('dialog').getByRole('heading', { name: 'Tài nguyên miễn phí tuyển chọn', exact: true })).toBeVisible();
  expect((await new AxeBuilder({ page }).include('[role="dialog"]').analyze()).violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
  await page.keyboard.press('Escape');
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.getByRole('button', { name: 'Sơ đồ', exact: true }).click();
  expect((await new AxeBuilder({ page }).include('main').analyze()).violations.filter(v => v.impact === 'serious' || v.impact === 'critical')).toEqual([]);
});


test('R2 account choice made during loading remains explicitly saveable', async ({ page }) => {
  test.setTimeout(180000);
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
  await expect(page.getByRole('heading', { level: 1 })).toContainText('Định hướng sự nghiệp với lộ trình chuẩn hóa');
  await expect(page.getByRole('heading', { name: 'Hành trình 4 bước chinh phục mục tiêu công nghệ' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Bắt đầu từ vai trò nghề nghiệp hoặc kỹ năng mục tiêu' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Học kinh nghiệm thực tế từ các chuyên gia' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Học tập thực chất, không ngộ nhận' })).toBeVisible();

  // Mobile viewport responsiveness check
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

  // Forgot password flow
  await page.goto('/forgot-password');
  await expect(page.getByRole('heading', { name: 'Quên Mật Khẩu' })).toBeVisible();
  await expect(page.getByLabel('Địa chỉ Email')).toBeVisible();

  // Reset password flow
  await page.goto('/reset-password');
  await expect(page.getByRole('heading', { name: 'Đặt Lại Mật Khẩu' })).toBeVisible();
});


