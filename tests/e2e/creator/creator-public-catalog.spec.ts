import { expect, test } from '@playwright/test';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('Public Creator catalog keeps search and return intent on the Course catalog', async ({ page }) => {
  test.setTimeout(120_000);
  const query = `course-only-${Date.now()}`;
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto(`/courses?q=${encodeURIComponent(query)}&returnTo=%2Fdashboard`, { waitUntil: 'domcontentloaded' });

  await page.waitForURL(/\/creator-content\?/);
  expect(new URL(page.url()).searchParams.get('returnTo')).toBe('/dashboard');
  await expect(page.getByRole('heading', { name: 'Khóa học Creator', exact: true })).toBeVisible();
  const search = page.getByRole('searchbox', { name: 'Tìm khóa học' });
  await expect(search).toHaveValue(query);
  await expect(page.getByRole('heading', { name: 'Không tìm thấy khóa học phù hợp', exact: true })).toBeVisible();
  await expect(page.locator('main a[href^="/creator-paths/"]')).toHaveCount(0);

  const queryAfterSearch = `${query}-next`;
  await page.setViewportSize({ width: 390, height: 844 });
  const apply = page.getByRole('button', { name: 'Áp dụng', exact: true });
  const bounds = await apply.boundingBox();
  expect(bounds).not.toBeNull();
  expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(390);
  await search.fill(queryAfterSearch);
  await page.getByLabel('Lọc theo giá').selectOption('free');
  await apply.click();
  await page.waitForURL(new RegExp(`/creator-content\\?.*q=${queryAfterSearch}`));
  const params = new URL(page.url()).searchParams;
  expect(params.get('price')).toBe('free');
  expect(params.get('returnTo')).toBe('/dashboard');
  await page.reload({ waitUntil: 'commit' });
  await expect(search).toHaveValue(queryAfterSearch);
  await page.goBack({ waitUntil: 'commit' });
  await expect(search).toHaveValue(query, { timeout: 30_000 });
  expect(pageErrors).toEqual([]);
});
