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

test('Creator directory, content and path search preserve URL state and recover through browser history', async ({ page }) => {
  test.setTimeout(120_000);
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));

  await page.setViewportSize({ width: 390, height: 844 });
  await samplePublicPage(page, '/creators', await page.goto('/creators'));
  await expect(page.getByRole('heading', { name: /Creator/ }).first()).toBeVisible();
  const directorySearch = page.getByRole('searchbox', { name: 'Tìm Creator' });
  await directorySearch.fill(uniqueQuery());
  await page.getByRole('button', { name: 'Áp dụng' }).click();
  await expect(page).toHaveURL(/\/creators\?q=public-discovery-\d+&sortBy=newest&page=1$/);
  await expectNoHorizontalOverflow(page);
  await page.reload();
  await expect(directorySearch).toHaveValue(/public-discovery-\d+/);

  await samplePublicPage(page, '/creator-content', await page.goto('/creator-content'));
  await expect(page.getByRole('heading', { name: 'Nội dung Creator', exact: true })).toBeVisible();
  const contentSearch = page.getByRole('textbox', { name: 'Tìm Content' });
  const contentQuery = uniqueQuery();
  await contentSearch.fill(contentQuery);
  await contentSearch.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/creator-content\\?q=${contentQuery}`));
  await expect(page.getByRole('heading', { name: 'Không tìm thấy Content phù hợp', exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  const contentA11y = await new AxeBuilder({ page }).analyze();
  expect(contentA11y.violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')).toEqual([]);

  await samplePublicPage(page, '/creator-paths', await page.goto('/creator-paths'));
  await expect(page.getByRole('heading', { name: 'Lộ trình dành cho mục tiêu của bạn', exact: true })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Lọc lộ trình theo giá' })).toBeVisible();
  const catalogResponse = await page.request.get(`${process.env.GATEWAY_URL || 'http://localhost:8000'}/course/api/creator-learning-paths/paginated?view=cards&page=1&limit=12`);
  expect(catalogResponse.status()).toBe(200);
  const catalog = (await catalogResponse.json()).data;
  expect(catalog.items.length, 'The existing Development catalog must exercise populated cards as well as empty search').toBeGreaterThan(0);
  for (const item of catalog.items) {
    await expect(page.locator('#creator-path-catalog').getByRole('heading', { name: item.title, exact: true })).toBeVisible();
  }
  const pathSearch = page.getByRole('textbox', { name: 'Tìm kiếm lộ trình Creator' });
  const pathQuery = uniqueQuery();
  await pathSearch.fill(pathQuery);
  await pathSearch.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/creator-paths\\?q=${pathQuery}`));
  await expect(pathSearch).toHaveValue(pathQuery);
  const pathSort = page.getByLabel('Sắp xếp lộ trình Creator');
  await pathSort.selectOption('title');
  await expect(page).toHaveURL(new RegExp(`/creator-paths\\?q=${pathQuery}&sortBy=title`));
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

test('published Creator profile exposes separate public content and path sections', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await samplePublicPage(page, '/creators', await page.goto('/creators'));
  const profileLink = page.locator('a[href^="/creators/"]').first();
  await expect(profileLink).toBeVisible();
  const profileHref = await profileLink.getAttribute('href');
  await profileLink.click();
  await expect(page).toHaveURL(/\/creators\/[^/?]+$/);
  const profileResponse = await page.goto(profileHref!);
  await samplePublicPage(page, '/creators/:slug', profileResponse);
  await expect(page.getByRole('heading', { name: 'Content đã xuất bản', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Lộ trình nổi bật', exact: true })).toBeVisible();
  await expectNoHorizontalOverflow(page);
  const profileA11y = await new AxeBuilder({ page }).analyze();
  expect(profileA11y.violations.filter(({ impact }) => impact === 'serious' || impact === 'critical')).toEqual([]);
  await page.setViewportSize({ width: 820, height: 1000 });
  await expectNoHorizontalOverflow(page);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await expectNoHorizontalOverflow(page);
});
