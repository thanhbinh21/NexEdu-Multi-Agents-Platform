import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';

// These journeys exercise stable development identities without editing business data.
test.use({ trace: 'off', video: 'off', screenshot: 'off' });

const actors = {
  creator: {
    email: process.env.E2E_INSTRUCTOR_EMAIL || 'creator@nexedu.test',
    path: '/creator/studio/courses',
    sidebar: 'Điều hướng Creator Studio',
    otherSidebar: 'Điều hướng quản trị',
  },
  admin: {
    email: process.env.E2E_ADMIN_EMAIL || 'admin@nexedu.test',
    path: '/admin/courses',
    sidebar: 'Điều hướng quản trị',
    otherSidebar: 'Điều hướng Creator Studio',
  },
} as const;

async function login(page: Page, actor: { email: string; path: string; sidebar: string; otherSidebar: string }) {
  await page.goto(`/login?returnTo=${encodeURIComponent(actor.path)}`);
  await page.getByLabel('Email', { exact: true }).fill(actor.email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(url => url.pathname === actor.path, { timeout: 60_000 });
  await expect(page.getByRole('complementary', { name: actor.sidebar, exact: true })).toBeVisible();
  await expect(page.getByRole('complementary', { name: actor.otherSidebar, exact: true })).toHaveCount(0);
}

async function logoutFromProfile(page: Page, email: string) {
  await page.goto('/profile?tab=personal');
  await expect(page.getByLabel('Email đăng nhập', { exact: true })).toHaveValue(email);
  await page.getByRole('button', { name: 'Đăng xuất tài khoản', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/login');
  const cookieNames = (await page.context().cookies()).map(cookie => cookie.name);
  expect(cookieNames).not.toContain('accessToken');
  expect(cookieNames).not.toContain('refreshToken');
}

test.afterEach(async ({ page }) => {
  const token = (await page.context().cookies()).find(cookie => cookie.name === 'accessToken')?.value;
  if (token) {
    await page.request.post(`${process.env.GATEWAY_URL || 'http://localhost:8000'}/auth/logout`, {
      headers: { Authorization: `Bearer ${token}` },
    }).catch(() => undefined);
  }
});

test('Creator navbar logout reaches login, keeps the workspace closed, and allows a fresh login', async ({ page }) => {
  test.setTimeout(90_000);
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  const studioActor = { ...actors.creator, path: '/creator/studio' };

  await page.goto('/');
  await login(page, studioActor);
  const closeLoginNotice = page.getByRole('button', { name: 'Đóng thông báo', exact: true }).first();
  if (await closeLoginNotice.isVisible().catch(() => false)) {
    await closeLoginNotice.click();
    await expect(closeLoginNotice).toBeHidden();
  }
  await page.getByRole('button', { name: 'Mở menu tài khoản', exact: true }).click();
  await page.getByRole('button', { name: 'Đăng xuất', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/login', { timeout: 10_000 });
  await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible();
  const cookieNames = (await page.context().cookies()).map(cookie => cookie.name);
  expect(cookieNames).not.toContain('accessToken');
  expect(cookieNames).not.toContain('refreshToken');

  await page.goBack();
  await page.waitForURL(url => url.pathname === '/');
  await expect(page.getByRole('complementary', { name: studioActor.sidebar, exact: true })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('complementary', { name: studioActor.sidebar, exact: true })).toHaveCount(0);
  await page.goto(studioActor.path);
  await page.waitForURL(url => url.pathname === '/login');
  expect(new URL(page.url()).searchParams.get('returnTo')).toBe(studioActor.path);

  await login(page, studioActor);
  await expect(page.getByRole('complementary', { name: studioActor.sidebar, exact: true })).toBeVisible();
  expect(pageErrors).toEqual([]);
});

for (const [role, actor] of Object.entries(actors)) {
  test(`${role} login rejects empty fields, malformed email and a wrong password without creating a session`, async ({ page }) => {
    await page.goto('/login');
    const email = page.getByLabel('Email', { exact: true });
    const password = page.getByLabel('Mật khẩu', { exact: true });
    const submit = page.getByRole('button', { name: 'Đăng nhập', exact: true });
    await submit.click();
    await expect(email).toHaveAttribute('aria-invalid', 'true');
    await expect(password).toHaveAttribute('aria-invalid', 'true');
    await expect(page.getByText('Email không hợp lệ.', { exact: true })).toBeVisible();
    await expect(page.getByText('Nhập mật khẩu.', { exact: true })).toBeVisible();
    await email.fill('invalid-address');
    await password.fill(randomUUID());
    await submit.click();
    expect(await email.evaluate(element => (element as HTMLInputElement).validity.typeMismatch)).toBe(true);
    await email.fill(actor.email);
    await submit.click();
    await expect(page.getByRole('alert').filter({ hasText: 'Tài khoản hoặc mật khẩu không chính xác.' })).toBeVisible();
    expect(new URL(page.url()).pathname).toBe('/login');
    const cookieNames = (await page.context().cookies()).map(cookie => cookie.name);
    expect(cookieNames).not.toContain('accessToken');
    expect(cookieNames).not.toContain('refreshToken');
  });

  test(`${role} logout clears the session and Back or reload cannot reopen the workspace`, async ({ page }) => {
    test.setTimeout(90_000);
    const pageErrors: string[] = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await login(page, actor);
    await logoutFromProfile(page, actor.email);
    await page.goBack();
    await page.waitForURL(url => url.pathname === '/login');
    await page.reload();
    await expect(page.getByRole('button', { name: 'Đăng nhập', exact: true })).toBeVisible();
    await page.goto(actor.path);
    await page.waitForURL(url => url.pathname === '/login');
    await expect(page.getByRole('complementary', { name: actor.sidebar, exact: true })).toHaveCount(0);
    const target = new URL(page.url()).searchParams.get('returnTo');
    expect(target).toBe(actor.path);
    expect(pageErrors).toEqual([]);
  });
}

test('one browser switches Creator to Admin and back without retaining the previous identity', async ({ page }) => {
  test.setTimeout(120_000);
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  for (const actor of [actors.creator, actors.admin, actors.creator]) {
    await login(page, actor);
    await page.reload();
    await expect(page.getByRole('complementary', { name: actor.sidebar, exact: true })).toBeVisible();
    await logoutFromProfile(page, actor.email);
  }
  expect(pageErrors).toEqual([]);
});

test('Admin settings and its legacy alias expose the same read-only Auth configuration', async ({ page }) => {
  test.setTimeout(90_000);
  await login(page, actors.admin);
  const token = (await page.context().cookies()).find(cookie => cookie.name === 'accessToken')!.value;
  const response = await page.request.get(`${process.env.GATEWAY_URL || 'http://localhost:8000'}/auth/admin/system-configs`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(response.status()).toBe(200);
  for (const path of ['/admin/settings', '/admin/system-config', '/admin/settings']) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: 'Trạng thái cấu hình', exact: true })).toBeVisible();
    await expect(page.getByText('Cấu hình Auth có thể chỉnh tại đây', { exact: true })).toBeVisible();
    await expect(page.getByText('Danh sách IP admin', { exact: true })).toBeVisible();
    await expect(page.getByText('Email nhận cảnh báo admin', { exact: true })).toBeVisible();
  }
  await expect(page.getByText('Trạng thái AI', { exact: true })).toBeVisible();
  await expect(page.getByText('Hệ thống thực thi AI:', { exact: false })).toBeVisible();
  await expect(page.getByText('Dung lượng runtime', { exact: true }).first()).toBeVisible();
});

test('Creator legacy pages retain Pack retirement guidance and existing review or mapping entry points', async ({ page }) => {
  test.setTimeout(120_000);
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await login(page, actors.creator);
  await page.goto('/instructor/learning-packs');
  await expect(page.getByRole('heading', { name: 'Legacy Creator content', exact: true })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'New Pack authoring is retired.' })).toBeVisible();
  await page.goto('/instructor/knowledge-mappings');
  await expect(page.getByRole('heading', { name: 'Liên kết tài nguyên với kiến thức', exact: true })).toBeVisible();
  await page.goto('/instructor/reviews');
  await expect(page.getByRole('heading', { name: 'Đánh giá bài thực hành', exact: true })).toBeVisible();
  expect(pageErrors).toEqual([]);
});

for (const alias of [
  { path: '/instructor/certificates', destination: '/creator/studio/courses' },
  { path: '/instructor/communities', destination: '/support?topic=community' },
]) {
  test(`Creator alias ${alias.path} reaches its supported destination without a client exception`, async ({ page }) => {
    test.setTimeout(45_000);
    const pageErrors: string[] = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await login(page, actors.creator);
    await page.goto(alias.path);
    try {
      await page.waitForURL(url => `${url.pathname}${url.search}` === alias.destination, { timeout: 10_000 });
    } catch {
      throw new Error(`Alias stayed at ${new URL(page.url()).pathname}; client errors: ${JSON.stringify(pageErrors)}`);
    }
    expect(pageErrors).toEqual([]);
    if (alias.destination.startsWith('/support')) {
      await expect(page.getByRole('heading', { name: 'Trung tâm trợ giúp NEXEDU', exact: true })).toBeVisible();
    } else {
      await expect(page.getByRole('complementary', { name: actors.creator.sidebar, exact: true })).toBeVisible();
    }
  });
}

test('Admin dashboard reports unavailable statistics and offers recovery', async ({ page }) => {
  test.setTimeout(60_000);
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await login(page, actors.admin);
  await page.goto('/admin');
  await expect(page.getByRole('heading', { name: 'Tổng quan hệ thống', exact: true })).toBeVisible();
  await expect(page.locator('main').getByText('Đang tải', { exact: true })).toHaveCount(0, { timeout: 20_000 });
  await page.locator('main a[href="/admin/support"]').first().click();
  await page.waitForURL(url => url.pathname === '/admin/support');
  let interruptions = 0;
  await page.route('**/admin', async route => {
    if (route.request().method() === 'POST' && route.request().headers()['next-action']) {
      interruptions += 1;
      await route.abort('failed');
    } else {
      await route.continue();
    }
  });
  // Keep the hydrated session mounted so interrupted actions belong to statistics,
  // rather than the auth restoration action of a fresh document load.
  await page.getByRole('navigation', { name: 'Điều hướng quản trị', exact: true })
    .getByRole('link', { name: /Bảng điều khiển/ }).click();
  await expect(page.getByRole('heading', { name: 'Tổng quan hệ thống', exact: true })).toBeVisible();
  await expect.poll(() => interruptions).toBeGreaterThan(0);
  try {
    await expect(page.locator('main').getByRole('alert'), 'Statistics transport failure needs a visible error instead of indefinite loading').toBeVisible({ timeout: 10_000 });
  } catch {
    throw new Error(`Statistics actions interrupted: ${interruptions}; no recovery UI; loading markers: ${await page.locator('main').getByText('Đang tải', { exact: true }).count()}; client errors: ${JSON.stringify(pageErrors)}`);
  }
  await expect(page.locator('main').getByRole('button', { name: /Thử lại|Tải lại/ })).toBeVisible();
});
