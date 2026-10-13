import { expect, test } from '@playwright/test';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('unauthenticated profile links preserve the selected tab through login', async ({ page }) => {
  await page.goto('/profile?tab=security');

  await expect(page).toHaveURL(/\/login\?returnTo=%2Fprofile%3Ftab%3Dsecurity$/);
  await expect(page.getByRole('heading', { name: /trở lại với hành trình/i })).toBeVisible();
});
