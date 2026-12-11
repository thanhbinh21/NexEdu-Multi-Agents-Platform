import { expect, test } from '@playwright/test';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('removed Creator course catalog URL returns 404', async ({ page }) => {
  const response = await page.goto('/creator-content', { waitUntil: 'domcontentloaded' });

  expect(response?.status()).toBe(404);
});

test('legacy Courses URL redirects to the Creator Paths catalog with its query state', async ({ page }) => {
  test.setTimeout(120_000);
  const query = new URLSearchParams({
    q: 'SQL',
    creatorId: 'creator-1',
    price: 'free',
    sortBy: 'price_asc',
    page: '2',
    returnTo: '/dashboard?tab=learning',
  });

  await page.goto(`/courses?${query.toString()}`, { waitUntil: 'domcontentloaded' });
  await page.waitForURL((url) => url.pathname === '/creator-paths');

  const url = new URL(page.url());
  expect(url.search).toBe(`?${query.toString()}`);
  await expect(page.getByRole('heading', { name: 'Lộ trình của Creator này', exact: true })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Tìm kiếm lộ trình Creator' })).toHaveValue('SQL');
});
