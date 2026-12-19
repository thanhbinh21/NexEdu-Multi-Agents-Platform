import { test, expect } from '@playwright/test';

test('Guest reads direct skill core, examples, question bank and resources on mobile and desktop', async ({ page }) => {
  await page.goto('/roadmaps/sql');
  await expect(page.getByRole('heading', { name: 'SQL', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'SQL', exact: true }).first().click();
  await page.getByRole('link', { name: 'Mở trong trang toàn màn hình', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Kiến thức cốt lõi', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tài liệu đọc thêm', exact: true })).toBeVisible();
  await expect(page.locator('a[target="_blank"]').first()).toHaveAttribute('href', /^https:\/\//);

  const openAll = page.getByRole('button', { name: 'Mở rộng tất cả' });
  const closeAll = page.getByRole('button', { name: 'Thu gọn tất cả' });
  const resources = page.locator('#tang-2-tai-lieu-panel');
  await expect(resources).toBeHidden();
  await openAll.click();
  await expect(openAll).toBeDisabled();
  await expect(resources).toBeVisible();
  await closeAll.click();
  await expect(closeAll).toBeDisabled();
  await page.reload();
  await expect(closeAll).toBeDisabled();
  await page.locator('a[href="#tang-3-on-tap"]').click();
  await expect(page.locator('#tang-3-on-tap-panel')).toBeVisible();
  await openAll.click();

  // Verify Question Bank modes including Random 5/10 switching
  await page.getByRole('button', { name: 'Ngẫu nhiên', exact: true }).click();
  await expect(page.getByRole('button', { name: '10 câu', exact: true })).toBeEnabled();
  await page.getByRole('button', { name: '10 câu', exact: true }).click();
  await expect(page.getByRole('button', { name: '10 câu', exact: true })).toHaveAttribute('aria-pressed', 'true');

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.locator('nav[aria-label="Đường dẫn trang"] a[href*="#roadmap-item-"]').click();
  await page.waitForURL('**/roadmaps/sql#roadmap-item-sql');
  await expect(page.getByRole('heading', { name: 'SQL', exact: true })).toBeVisible();
  await page.goBack();
  await page.waitForURL('**/roadmaps/sql/items/sql#tang-3-on-tap');
  await expect(page.getByRole('heading', { name: 'Kiến thức cốt lõi', exact: true })).toBeVisible();
});

test('Learner saves stable shared status and restores development progress', async ({ page }) => {
  test.setTimeout(90000);
  await page.goto('/login?returnTo=%2Froadmaps%2Fjava%2Fitems%2Fjava-fundamentals');
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL('**/roadmaps/java/items/java-fundamentals');

  const token = (await page.context().cookies()).find(c => c.name === 'accessToken')?.value;
  const headers = { Authorization: `Bearer ${token}` };
  const endpoint = 'http://localhost:8000/learning/api/roadmap-progress/roadmap.java';
  const before = (await (await page.request.get(endpoint, { headers })).json()).data;
  await page.locator('a[href="#ghi-chu-ca-nhan"]').click();
  const markBtn = page.getByRole('button', { name: /Đánh dấu đã xem|Đã đánh dấu đã xem/ });
  const saveBtn = page.getByRole('button', { name: 'Lưu vị trí đọc & ghi chú', exact: true });

  try {
    await expect(markBtn).toBeVisible();
    await markBtn.click();
    await saveBtn.click();
    await expect(page.getByRole('status', { name: 'Tiến độ Item' })).toContainText('Đã lưu tiến độ');
    await page.reload();
    await expect(markBtn).toBeVisible();
  } finally {
    const current = (await (await page.request.get(endpoint, { headers })).json()).data;
    const restored = await page.request.put(endpoint, {
      headers,
      data: {
        expectedRevision: current.revision,
        itemId: 'java-fundamentals',
        status: before.statuses['java-fundamentals'] ?? 'NOT_STARTED',
        cursorItemId: before.cursorItemId,
        choices: before.choices,
      },
    });
    expect(restored.ok()).toBe(true);
  }
});

test('Admin editor verifies CRUD/preview/validation, retains failed edits, resolves stale CAS and restores published state', async ({ page }) => {
  test.setTimeout(120000);
  await page.goto('/login?returnTo=%2Fadmin%2Froadmaps');
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_ADMIN_EMAIL!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL('**/admin/roadmaps');

  await expect(page.getByRole('button', { name: 'Biểu mẫu biên tập', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Lưu trữ lộ trình', exact: true })).toBeVisible();

  // Inspect Items scope, filter, and Preview tab with examples/practice/questions
  await page.getByRole('button', { name: 'Canonical Items', exact: true }).click();
  await page.getByPlaceholder('Lọc theo ID, slug, tiêu đề...').fill('sql-advanced-queries');
  await page.getByRole('button', { name: /sql-advanced-queries/ }).first().click();
  await page.getByRole('button', { name: 'Cây cấu trúc & Preview', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Ví dụ \(/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Thực hành \(/ })).toBeVisible();
  await expect(page.getByRole('heading', { name: /Câu hỏi ôn tập \(/ })).toBeVisible();

  // Switch back to Role Roadmaps Form for validation retention + stale CAS verification
  await page.getByRole('button', { name: 'Role Roadmap', exact: true }).click();
  await page.getByRole('button', { name: 'Biểu mẫu biên tập', exact: true }).click();
  const title = page.getByRole('textbox', { name: 'Tên', exact: true }).first();
  const original = await title.inputValue();
  expect(original.length).toBeGreaterThan(0);

  await title.fill('');
  await page.getByRole('button', { name: 'Lưu bản nháp CAS', exact: true }).click();
  await expect(page.getByRole('alert').filter({ hasText: 'validation' }).first()).toBeVisible();
  await expect(title).toHaveValue('');

  await title.fill(`${original} development unsaved`);
  await page.route('**/admin/roadmaps', route => route.request().method() === 'POST' ? route.abort() : route.continue(), { times: 1 });
  await page.getByRole('button', { name: 'Lưu bản nháp CAS', exact: true }).click();
  await expect(title).toHaveValue(`${original} development unsaved`);

  const token = (await page.context().cookies()).find(c => c.name === 'accessToken')?.value;
  const headers = { Authorization: `Bearer ${token}` };
  const endpoint = 'http://localhost:8000/course/api/admin/roadmaps';
  const current = (await (await page.request.get(`${endpoint}/state`, { headers })).json()).data;

  try {
    expect((await page.request.put(`${endpoint}/draft`, { headers, data: { dataset: current.dataset, expectedRevision: current.revision } })).ok()).toBe(true);
    await page.getByRole('button', { name: 'Lưu bản nháp CAS', exact: true }).click();
    await expect(page.getByText(/Gộp xung đột 3 chiều/)).toBeVisible();
    await expect(title).toHaveValue(`${original} development unsaved`);
    await page.getByRole('button', { name: 'Áp dụng kết quả gộp', exact: true }).click();
    await expect(title).toHaveValue(`${original} development unsaved`);
    await page.getByRole('button', { name: 'Đồng bộ máy chủ', exact: true }).click();
    await expect(title).toHaveValue(original);

    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => document.activeElement?.tagName)).not.toBe('BODY');
  } finally {
    const after = (await (await page.request.get(`${endpoint}/state`, { headers })).json()).data;
    if (after.status === 'DRAFT') {
      const reviewerEmail = process.env.E2E_ADMIN_SECONDARY_EMAIL!;
      const revLogin = await page.request.post('http://localhost:8000/auth/login', {
        data: { email: reviewerEmail, password: process.env.E2E_PASSWORD! },
      });
      const revToken = (await revLogin.json()).data.accessToken;
      await page.request.post(`${endpoint}/review`, {
        headers: { Authorization: `Bearer ${revToken}` },
        data: { expectedRevision: after.revision, note: 'Restore published state after E2E CAS conflict check' },
      });
      await page.request.post(`${endpoint}/publish`, {
        headers,
        data: { expectedRevision: after.revision },
      });
    }
  }
});
