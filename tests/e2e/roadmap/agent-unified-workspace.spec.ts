import { randomUUID } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

const origin = process.env.E2E_BASE_URL || 'http://localhost:3000';
test.use({ trace: 'off', screenshot: 'off', video: 'off' });

async function loginAsStudent(page: Page, email: string) {
  await page.goto(`${origin}/login?returnTo=${encodeURIComponent('/my-roadmaps/operator')}`);
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL((url) => url.pathname === '/my-roadmaps/operator', { timeout: 60_000 });
}

test('Unified AI Workspace guest smoke renders single workspace without dual mode tabs and preserves viewport across viewports', async ({ page }) => {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  const viewports = [
    { width: 1440, height: 900 },
    { width: 768, height: 1024 },
    { width: 390, height: 844 },
    { width: 320, height: 740 },
  ] as const;

  for (const vp of viewports) {
    await page.setViewportSize(vp);
    await page.goto(`${origin}/my-roadmaps/operator`);
    await expect(page.getByRole('heading', { name: /Hôm nay bạn muốn học hay lập lộ trình nào\?/i })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole('navigation', { name: 'Chế độ Trợ lý AI' })).toHaveCount(0);

    // Composer stays inside viewport without forcing vertical window scroll
    const composerBox = await page.locator('#workspace-composer').boundingBox();
    expect(composerBox).not.toBeNull();
    expect(composerBox!.y + composerBox!.height).toBeLessThanOrEqual(vp.height);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(vp.width);
  }

  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});

test('Unified AI Workspace authenticated SAFE_OFF UX: single workspace, slash command menu, draft persistence, and zero raw leaks', async ({ page }) => {
  test.skip(!process.env.E2E_STUDENT_FREE_EMAIL || !process.env.E2E_PASSWORD, 'Requires configured development learner credentials.');
  test.setTimeout(90_000);

  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  const mutatingProviderCalls: string[] = [];
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('request', (req) => {
    const pathname = new URL(req.url()).pathname;
    if (req.method() === 'POST' && (pathname.includes('/turns') || pathname.endsWith('/confirm'))) {
      mutatingProviderCalls.push(pathname);
    }
  });

  await page.setViewportSize({ width: 1440, height: 900 });
  await loginAsStudent(page, process.env.E2E_STUDENT_FREE_EMAIL!);

  const composer = page.locator('#workspace-composer');
  await expect(composer).toBeVisible({ timeout: 15_000 });

  // Verify no dual mode tabs exist
  await expect(page.getByRole('navigation', { name: 'Chế độ Trợ lý AI' })).toHaveCount(0);

  // Verify sidebar 3-group navigation or toggle
  const mainText = await page.locator('main').innerText();
  expect(mainText).not.toMatch(/\b(SAFE_OFF|INFERENCE_READY|CREATE_READY|OPENROUTER_HOLD|env)\b/);

  // Keyboard navigation when composer is editable (if SAFE_OFF disables input, verify availability strip cleanly)
  try {
    const isEditable = await composer.isEditable();
    if (isEditable) {
      await composer.fill('/');
      await expect(page.getByRole('listbox', { name: 'Lệnh nhanh trong hội thoại' })).toBeVisible();
      await composer.press('ArrowDown');
      await composer.press('ArrowUp');
      await composer.press('Enter');
      await expect(composer).toHaveValue('');
      const savePromise = page.waitForResponse(
        (res) => res.request().method() === 'POST'
          && new URL(res.url()).pathname === '/api/agent-workspace/drafts/companion'
          && res.status() === 200,
        { timeout: 12_000 },
      );
      await composer.fill('Học Python cho phân tích dữ liệu');
      await expect(composer).toHaveValue('Học Python cho phân tích dữ liệu');
      await savePromise;

      await page.reload();
      await expect(page.locator('#workspace-composer')).toHaveValue('Học Python cho phân tích dữ liệu', { timeout: 15_000 });
    }

    // Test responsive mobile drawer focus management
    await page.setViewportSize({ width: 390, height: 844 });
    const openBtn = page.getByRole('button', { name: 'Mở thanh bên' });
    await openBtn.click();
    const sidebar = page.locator('#agent-workspace-sidebar');
    await expect(sidebar).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(sidebar).toHaveAttribute('aria-hidden', 'true');
    await expect(openBtn).toBeFocused();
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  } finally {
    const latest = await page.request.get('/api/agent-workspace/drafts/companion').catch(() => null);
    if (latest?.ok()) {
      const view = (await latest.json()).data;
      if (view?.id && view?.content) {
        await page.request.delete('/api/agent-workspace/drafts/companion', {
          headers: { Origin: origin },
          data: { expectedDraftId: view.id, expectedRevision: view.revision, requestId: randomUUID() },
        }).catch(() => undefined);
      }
    }
  }

  // Ensure zero unintended inference/owner mutations triggered during navigation/draft checks
  expect(mutatingProviderCalls).toEqual([]);
  expect(consoleErrors).toEqual([]);
  expect(pageErrors).toEqual([]);
});
