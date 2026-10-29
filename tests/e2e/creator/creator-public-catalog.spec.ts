import { expect, test } from '@playwright/test';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('Public Creator catalog lists only paths, while old Course and Skill detail links remain available', async ({ page }) => {
  const query = `path-only-${Date.now()}`;
  const pageErrors: string[] = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  await page.goto(`/courses?q=${encodeURIComponent(query)}&returnTo=%2Fdashboard`);

  await expect(page).toHaveURL(new RegExp(`/creator-paths\\?q=${query}&returnTo=%2Fdashboard$`));
  await expect(page.getByRole('heading', { name: 'Lộ trình Creator', exact: true })).toBeVisible();
  await expect(page.getByRole('searchbox', { name: 'Tìm kiếm lộ trình Creator' })).toHaveValue(query);
  await expect(page.getByRole('heading', { name: 'Chưa có lộ trình phù hợp', exact: true })).toBeVisible();
  await expect(page.locator('main a[href^="/courses/"]')).toHaveCount(0);
  const catalogText = await page.locator('main').innerText();
  expect(catalogText).not.toContain('Khóa học và Skill');
  expect(catalogText).not.toContain('Tất cả danh mục');
  await expect(page.getByRole('link', { name: 'Lộ trình Creator', exact: true }).first()).toHaveAttribute('href', '/creator-paths');

  const search = page.getByRole('searchbox', { name: 'Tìm kiếm lộ trình Creator' });
  await search.fill(`new-query-${Date.now()}`);
  await expect(page).toHaveURL(/\/creator-paths\?q=new-query-\d+&returnTo=%2Fdashboard$/);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  const response = await page.request.get(`${gateway}/course/api/courses?limit=50`);
  expect(response.status()).toBe(200);
  const envelope = await response.json();
  expect(envelope.success).toBe(true);
  const resources = envelope.data.courses as Array<{ slug: string; title: string; creatorResourceKind?: string }>;
  const legacyCourse = resources.find(
    course => course.creatorResourceKind !== 'CONTENT' && course.creatorResourceKind !== 'SKILL',
  );
  const legacySkill = resources.find(course => course.creatorResourceKind === 'SKILL');
  expect(legacyCourse?.slug).toBeTruthy();
  expect(legacySkill?.slug).toBeTruthy();

  await page.goto(`/courses/${encodeURIComponent(legacyCourse!.slug)}`);
  await expect(page.getByRole('heading', { name: legacyCourse!.title, exact: true })).toBeVisible();
  await page.goto(`/courses/${encodeURIComponent(legacySkill!.slug)}`);
  await expect(page.getByRole('heading', { name: legacySkill!.title, exact: true })).toBeVisible();
  expect(pageErrors).toEqual([]);
});
