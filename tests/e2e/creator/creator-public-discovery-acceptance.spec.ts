import { expect as baseExpect, test, type Response } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });
const expect = baseExpect.configure({ timeout: 30_000 });

const uniqueQuery = () => `public-discovery-${Date.now()}`;

async function expectNoHorizontalOverflow(page: import('@playwright/test').Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
}

async function samplePublicPage(page: import('@playwright/test').Page, route: string, response: Response | null) {
  const bodyBytes = response ? (await response.body()).byteLength : null;
  const sample = await page.evaluate(() => ({
    domNodes: document.querySelectorAll('*').length,
    navigationMs: Math.round(performance.getEntriesByType('navigation')[0]?.duration ?? 0),
    resourceTransferBytes: performance.getEntriesByType('resource')
      .reduce((total, entry) => total + ('transferSize' in entry ? entry.transferSize : 0), 0),
  }));
  console.log('[public-ui-sample]', JSON.stringify({ route, status: response?.status() ?? null, htmlBytes: bodyBytes, ...sample }));
}

test('Creator directory and path search preserve URL state and recover through browser history', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.setViewportSize({ width: 390, height: 844 });
  await samplePublicPage(page, '/creators', await page.goto('/creators'));
  await expect(page.getByRole('heading', { name: /Creator/ }).first()).toBeVisible();
  const brokenDirectoryAvatars = await page.evaluate(() =>
    Array.from(document.querySelectorAll('section[aria-label="Kết quả Creator"] img'))
      .filter((img) => {
        const el = img as HTMLImageElement;
        return !el.complete || el.naturalWidth === 0 || (el.getAttribute('src') ?? '').startsWith('http://localhost:3000/demo/clean-content/');
      })
      .map((img) => img.getAttribute('src')),
  );
  expect(brokenDirectoryAvatars).toEqual([]);
  const directorySearch = page.getByRole('searchbox', { name: 'Tìm tên, chuyên môn hoặc lĩnh vực' });
  await directorySearch.fill(uniqueQuery());
  await page.getByRole('button', { name: 'Tìm kiếm' }).click();
  await expect(page).toHaveURL(/\/creators\?q=public-discovery-\d+$/);
  await expectNoHorizontalOverflow(page);
  await page.reload();
  await expect(directorySearch).toHaveValue(/public-discovery-\d+/);

  const removedCatalogResponse = await page.goto('/creator-content');
  await samplePublicPage(page, '/creator-content', removedCatalogResponse);
  expect(removedCatalogResponse?.status()).toBe(404);

  await samplePublicPage(page, '/creator-paths', await page.goto('/creator-paths'));
  await expect(page.getByRole('heading', { name: 'Lộ trình dành cho mục tiêu của bạn', exact: true })).toBeVisible();
  await page.locator('#creator-path-catalog summary').click();
  await expect(page.getByRole('group', { name: 'Mức giá' })).toBeVisible();
  const catalogResponse = await page.request.get(`${process.env.GATEWAY_URL || 'http://localhost:8000'}/course/api/creator-learning-paths/paginated?view=cards&page=1&limit=6`);
  expect(catalogResponse.status()).toBe(200);
  const catalog = (await catalogResponse.json()).data;
  expect(catalog.items.length, 'The existing Development catalog must exercise populated cards as well as empty search').toBeGreaterThan(0);
  for (const item of catalog.items.slice(0, 6)) {
    await expect(page.locator('#creator-path-catalog').getByRole('heading', { name: item.title, exact: true })).toBeVisible();
  }
  const pathSearch = page.getByRole('textbox', { name: 'Tìm kiếm lộ trình Creator' });
  const pathQuery = uniqueQuery();
  await pathSearch.fill(pathQuery);
  await pathSearch.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/creator-paths\\?q=${pathQuery}`));
  await expect(pathSearch).toHaveValue(pathQuery);
  await page.goBack();
  await expect(page).toHaveURL(/\/creator-paths(?:\?|$)/);
  await page.reload();
  await expectNoHorizontalOverflow(page);
  const pathsA11y = await new AxeBuilder({ page }).analyze();
  expect(pathsA11y.violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')).toEqual([]);

  await page.setViewportSize({ width: 820, height: 1000 });
  await expectNoHorizontalOverflow(page);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expectNoHorizontalOverflow(page);
  await page.setViewportSize({ width: 720, height: 1000 });
  await expectNoHorizontalOverflow(page);
  expect(errors).toEqual([]);
});

test('published Creator profile shows its public path total and only its latest public paths', async ({ page }) => {
  const creatorSlug = 'ngo-minh-tam';
  const gatewayUrl = process.env.GATEWAY_URL || 'http://localhost:8000';
  const profileApiResponse = await page.request.get(`${gatewayUrl}/course/api/instructors/${creatorSlug}`);
  expect(profileApiResponse.status()).toBe(200);
  const profilePayload = await profileApiResponse.json() as {
    data?: { profile?: { instructorId?: string } };
  };
  const creatorId = profilePayload.data?.profile?.instructorId;
  expect(creatorId, 'The public profile API must expose its creator identity for path filtering').toBeTruthy();

  const params = new URLSearchParams({ view: 'cards', page: '1', limit: '3', creatorId: creatorId!, sortBy: 'newest' });
  const pathsApiResponse = await page.request.get(`${gatewayUrl}/course/api/creator-learning-paths/paginated?${params}`);
  expect(pathsApiResponse.status()).toBe(200);
  const pathsPayload = await pathsApiResponse.json() as {
    data?: { items?: Array<{ slug: string; title: string }>; total?: number };
  };
  const publicPaths = pathsPayload.data;
  expect(publicPaths?.total).toBeGreaterThan(0);
  expect(publicPaths?.items?.length).toBeGreaterThan(0);

  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await samplePublicPage(page, `/creators/${creatorSlug}`, await page.goto(`/creators/${creatorSlug}`));
  await expect(page.getByRole('heading', { name: 'Lộ trình nổi bật', exact: true })).toBeVisible();

  const stats = page.getByLabel('Số liệu hồ sơ Creator');
  await expect(stats).toContainText(publicPaths!.total!.toLocaleString('vi-VN'));
  await expect(stats).toContainText('Lộ trình công khai');
  expect(await stats.textContent()).not.toMatch(/bài học|học viên/i);

  const featuredPaths = page.locator('#creator-featured-paths');
  const cardLinks = featuredPaths.locator('a[aria-label="Xem chi tiết & giá"], a[aria-label="Xem lộ trình"]');
  const expectedItems = publicPaths!.items!.slice(0, 3);
  await expect(cardLinks).toHaveCount(expectedItems.length);
  await expect(featuredPaths.getByRole('heading', { level: 3 })).toHaveCount(expectedItems.length);
  expect(await cardLinks.evaluateAll((links) => links.map((link) => link.getAttribute('href')))).toEqual(
    expectedItems.map((item) => `/creator-paths/${encodeURIComponent(item.slug)}`),
  );
  for (const item of expectedItems) {
    await expect(featuredPaths.getByRole('heading', { level: 3, name: item.title, exact: true })).toBeVisible();
  }
  await expect(page.getByRole('link', { name: /Xem tất cả lộ trình/ })).toHaveAttribute(
    'href',
    `/creator-paths?creatorId=${creatorId}`,
  );
  await expectNoHorizontalOverflow(page);

  const profileA11y = await new AxeBuilder({ page }).analyze();
  expect(profileA11y.violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')).toEqual([]);
  for (const width of [320, 768, 1024, 1440]) {
    await page.setViewportSize({ width, height: 1000 });
    await expectNoHorizontalOverflow(page);
  }
  expect(errors).toEqual([]);
});

test('public navigation links and default Creator disclosure stay keyboard accessible', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/creators/ngo-minh-tam');
  const publicNavigation = page.getByRole('navigation', { name: 'Điều hướng chính', exact: true });
  const contentLink = publicNavigation.getByRole('link', { name: 'Nội dung Creator', exact: true });
  await contentLink.focus();
  await expect(contentLink).toBeFocused();
  await contentLink.press('Enter');
  await expect(page).toHaveURL(/\/creator-paths(?:\?|$)/);

  await page.goto('/community');
  const trigger = page.getByRole('button', { name: 'Creator', exact: true });
  const menu = page.getByRole('navigation', { name: 'Khám phá Creator' });

  await trigger.hover();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');
  await expect(menu).toBeHidden();
  await trigger.focus();
  await expect(trigger).toHaveAttribute('aria-expanded', 'false');

  await trigger.press('Enter');
  await expect(trigger).toHaveAttribute('aria-expanded', 'true');
  await expect(menu.getByRole('link', { name: 'Danh sách Creator' })).toBeVisible();
  await trigger.click();
  await expect(menu).toBeHidden();

  await trigger.press('ArrowDown');
  await expect(menu).toBeVisible();
  await expect(menu.getByRole('link', { name: 'Nội dung Creator' })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(menu).toBeHidden();
  await expect(trigger).toBeFocused();

  await trigger.click();
  await page.locator('main').click({ position: { x: 12, y: 12 } });
  await expect(menu).toBeHidden();

  await page.setViewportSize({ width: 390, height: 844 });
  const mobileMenuButton = page.getByRole('button', { name: 'Mở menu điều hướng' });
  await mobileMenuButton.click();
  const mobileNavigation = page.getByRole('navigation', { name: 'Điều hướng chính trên thiết bị nhỏ' });
  await expect(mobileNavigation.getByRole('link', { name: 'Nội dung Creator' })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  await mobileNavigation.getByRole('link', { name: 'Nội dung Creator' }).click();
  await expect(page).toHaveURL(/\/creator-paths(?:\?|$)/);
  await expect(mobileNavigation).toBeHidden();
});

test('Group 01 public lists and linked details pass serious and critical accessibility checks', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  for (const route of [
    '/', '/roadmaps', '/creator-paths', '/creators', '/creators/ngo-minh-tam',
    '/creator-paths/python-nen-tang-qua-12-video-va-bai-tap-thuc-hanh-dba5a42a',
    '/roadmaps/backend', '/roadmaps/sql', '/roadmaps/backend/items/programming-foundations',
    '/about', '/support', '/contribute', '/privacy', '/terms', '/careers',
  ]) {
    await page.goto(route);
    await expect(page.locator('h1').first(), route).toBeVisible();
    const axe = await new AxeBuilder({ page }).analyze();
    expect(axe.violations.filter(({ impact }) => impact === 'serious' || impact === 'critical'), route).toEqual([]);
    await expectNoHorizontalOverflow(page);
  }
});

test('Path mobile footer stays readable and the purchase action remains reachable', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/creator-paths/python-nen-tang-qua-12-video-va-bai-tap-thuc-hanh-dba5a42a');
  await expect(page.getByRole('heading', { name: 'Python nền tảng qua 12 video và bài tập thực hành', exact: true })).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const purchaseBar = page.locator('main div.fixed').filter({ hasText: 'Trọn lộ trình' });
  const action = purchaseBar.getByRole('button', { name: 'Ghi danh miễn phí', exact: true });
  await action.click({ trial: true });
  const footerText = await page.locator('footer').getByText('Tri thức cốt lõi mở · Lộ trình minh bạch', { exact: true }).boundingBox();
  const barBounds = await purchaseBar.boundingBox();
  expect(footerText!.y + footerText!.height).toBeLessThanOrEqual(barBounds!.y);
});

test('Creator Content isolates learner enrollment status across accounts and logout', async ({ page }) => {
  test.setTimeout(120_000);
  const studentEmail = process.env.E2E_STUDENT_FREE_EMAIL;
  const creatorEmail = process.env.E2E_INSTRUCTOR_EMAIL;
  const password = process.env.E2E_PASSWORD;
  expect(studentEmail && creatorEmail && password, 'Development E2E identities must be configured').toBeTruthy();

  await page.setViewportSize({ width: 1440, height: 1000 });
  // Sign in as Learner 1 and verify real owner enrollment status on /creator-paths
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(studentEmail!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(/\/dashboard(?:\/|$)/);

  await page.goto('/creator-paths');
  await expect(page.getByRole('heading', { name: 'Lộ trình dành cho mục tiêu của bạn', exact: true })).toBeVisible();
  await expect.poll(async () => {
    const text = await page.locator('#creator-path-catalog').innerText();
    return /Đã ghi danh \d+\/\d+ nội dung|Miễn phí · chưa ghi danh|Chưa ghi danh|Xem chi tiết để kiểm tra quyền học/.test(text);
  }).toBe(true);
  await expect(page.locator('#creator-path-catalog')).not.toContainText('Đã mua lộ trình');
  await expect(page.locator('#creator-path-catalog')).not.toContainText('0/0');

  // Verify clicking detail link opens the detail page normally without bypassing access control
  await page.locator('#creator-path-catalog a[href^="/creator-paths/"]').first().click();
  await expect(page).toHaveURL(/\/creator-paths\/.+/);

  // Logout and verify /creator-paths does not retain learner enrollment badges
  await page.getByRole('button', { name: 'Mở menu tài khoản' }).click();
  await page.getByRole('button', { name: 'Đăng xuất' }).click();
  await page.waitForURL(/\/login/);

  await page.goto('/creator-paths');
  await expect(page.locator('#creator-path-catalog')).not.toContainText('Đã ghi danh');
  await expect(page.locator('#creator-path-catalog')).not.toContainText('Chưa ghi danh');

  // Sign in as second actor (Creator) and verify role navigation + fresh enrollment lookup
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(creatorEmail!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(/\/creator\/studio(?:\/|$)/);

  await page.goto('/creator-paths');
  await expect(page.getByRole('link', { name: 'Creator Studio' })).toBeVisible();
  await expect.poll(async () => {
    const text = await page.locator('#creator-path-catalog').innerText();
    return /Đã ghi danh \d+\/\d+ nội dung|Miễn phí · chưa ghi danh|Chưa ghi danh|Xem chi tiết để kiểm tra quyền học/.test(text);
  }).toBe(true);
});
