import { test, expect } from '@playwright/test';

test('Guest explores role and direct skill roadmaps and reads reused free content', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('link', { name: 'Role-based', exact: true }).first().click();
  await page.getByRole('link', { name: 'Lập trình viên Backend', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Lập trình viên Backend', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'SQL', exact: true }).first().click();
  await expect(page.getByRole('heading', { name: 'Nội dung cốt lõi', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tài nguyên miễn phí', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Nội dung bổ sung từ Creator', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: /PostgreSQL/ }).first()).toHaveAttribute('href', /^https:\/\//);
  await page.goto('/roadmaps?kind=SKILL_BASED');
  await page.getByRole('link', { name: 'Java', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Java', exact: true })).toBeVisible();
  await expect(page.getByRole('link', { name: 'SQL', exact: true }).first()).toBeVisible();
});

test('Learner persists shared item progress and returns to continue the roadmap', async ({ page }) => {
  test.setTimeout(90_000);
  let releaseParentRead!: () => void;
  let parentReadStarted!: () => void;
  const heldParentRead = new Promise<void>(resolve => { releaseParentRead = resolve; });
  const parentReadObserved = new Promise<void>(resolve => { parentReadStarted = resolve; });
  await page.route('**/api/roadmap-progress/roadmap.backend?*', async route => {
    parentReadStarted();
    const response = await route.fetch();
    await heldParentRead;
    // Deliver the obsolete parent read only after navigation to the Item.
    await route.fulfill({ response }).catch(() => undefined);
  }, { times: 1 });
  await page.goto('/login?returnTo=%2Froadmaps%2Fbackend');
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/roadmaps/backend');
  const cookies = await page.context().cookies();
  const token = cookies.find(cookie => cookie.name === 'accessToken')?.value;
  expect(token).toBeTruthy();
  const headers = { Authorization: `Bearer ${token}` };
  const beforeResponse = await page.request.get('http://localhost:8000/learning/api/roadmap-progress/roadmap.backend', { headers });
  expect(beforeResponse.ok()).toBe(true);
  const before = (await beforeResponse.json()).data;
  try {
    await parentReadObserved;
    await page.getByRole('link', { name: 'SQL', exact: true }).first().click();
    await expect(page.getByRole('heading', { name: 'Nội dung cốt lõi', exact: true })).toBeVisible();
    releaseParentRead();
    await page.getByRole('combobox', { name: 'Tiến độ học', exact: true }).selectOption('LEARNING');
    await page.getByRole('button', { name: 'Lưu tiến độ', exact: true }).click();
    await expect(page.getByRole('status', { name: 'Tiến độ Item' })).toContainText('Đã lưu tiến độ');
    await page.getByRole('link', { name: 'Quay lại roadmap', exact: true }).click();
    await expect(page.getByText('SQL · Đang học', { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByText('SQL · Đang học', { exact: true })).toBeVisible();
    await page.goto(`/roadmaps/java?catalogRevision=${before.catalogRevision}`);
    await expect(page.getByText('SQL · Đang học', { exact: true })).toBeVisible();
  } finally {
    releaseParentRead();
    const currentResponse = await page.request.get(`http://localhost:8000/learning/api/roadmap-progress/roadmap.backend?catalogRevision=${before.catalogRevision}`, { headers });
    expect(currentResponse.ok()).toBe(true);
    const current = (await currentResponse.json()).data;
    const restored = await page.request.put('http://localhost:8000/learning/api/roadmap-progress/roadmap.backend', { headers, data: { catalogRevision: before.catalogRevision, expectedRevision: current.revision, itemId: 'sql', status: before.statuses.sql ?? 'NOT_STARTED', cursorItemId: before.cursorItemId, choices: before.choices } });
    expect(restored.ok()).toBe(true);
  }
});

test('Admin edits canonical data, retains invalid input and restores the reviewed development corpus', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/login?returnTo=%2Fadmin%2Froadmaps');
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_ADMIN_EMAIL!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/admin/roadmaps');
  const token = (await page.context().cookies()).find(cookie => cookie.name === 'accessToken')?.value;
  expect(token).toBeTruthy();
  const headers = { Authorization: `Bearer ${token}` };
  const stateUrl = 'http://localhost:8000/course/api/admin/roadmaps/state';
  const baselineResponse = await page.request.get(stateUrl, { headers });
  expect(baselineResponse.ok()).toBe(true);
  const baseline = (await baselineResponse.json()).data;
  let changed = false;
  try {
    const editor = page.getByRole('textbox', { name: 'Dữ liệu bản ghi', exact: true });
    const originalRow = JSON.parse(await editor.inputValue());
    await editor.fill('{');
    await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect(editor).toHaveValue('{');
    await expect(page.getByRole('button', { name: 'Xuất bản', exact: true })).toBeDisabled();
    const revisedRow = { ...originalRow, description: `${originalRow.description} Ghi chú kiểm chứng biên tập trong development.` };
    await editor.fill(JSON.stringify(revisedRow, null, 2));
    changed = true;
    await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Đã lưu bản nháp' })).toBeVisible();
    const currentResponse = await page.request.get(stateUrl, { headers });
    const current = (await currentResponse.json()).data;
    expect(current.dataset.roadmaps.find((r: {id:string}) => r.id === revisedRow.id).description).toBe(revisedRow.description);
    expect(current.publishedRevision).toBe(baseline.publishedRevision);
    await page.getByRole('combobox', { name: 'Loại dữ liệu', exact: true }).selectOption('items');
    expect(JSON.parse(await editor.inputValue()).content.coreIdeas.length).toBeGreaterThan(0);
    await page.getByRole('combobox', { name: 'Loại dữ liệu', exact: true }).selectOption('resources');
    expect(JSON.parse(await editor.inputValue()).supports).toBeTruthy();
    await expect(page.getByText('Lịch sử xuất bản', { exact: true })).toBeVisible();
  } finally {
    if (changed) {
      const current = (await (await page.request.get(stateUrl, { headers })).json()).data;
      const restored = await page.request.put('http://localhost:8000/course/api/admin/roadmaps/draft', { headers, data: { dataset: baseline.dataset, expectedRevision: current.revision } });
      expect(restored.ok()).toBe(true);
      const revision = (await restored.json()).data.revision;
      const login = await page.request.post('http://localhost:8000/auth/login', { data: { email: 'knowledge-reviewer@nexedu.test', password: process.env.E2E_PASSWORD } });
      expect(login.ok()).toBe(true);
      const reviewHeaders = { Authorization: `Bearer ${(await login.json()).data.accessToken}` };
      const review = await page.request.post('http://localhost:8000/course/api/admin/roadmaps/review', { headers: reviewHeaders, data: { expectedRevision: revision, note: 'Khôi phục corpus đã kiểm duyệt sau fixture biên tập development.' } });
      expect(review.ok()).toBe(true);
      expect((await page.request.post('http://localhost:8000/course/api/admin/roadmaps/publish', { headers, data: { expectedRevision: revision } })).ok()).toBe(true);
    }
  }
});
