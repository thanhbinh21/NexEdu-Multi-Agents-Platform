import { expect, test } from '@playwright/test';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('old Course detail returns to Creator Paths without showing the retired product page', async ({ page }) => {
  await page.goto('/courses/clean-nodejs-rest-api');
  await expect(page).toHaveURL(/\/creator-paths(?:\?|$)/, { timeout: 30_000 });
  await expect(page.getByText('Giáo trình khóa học', { exact: true })).toHaveCount(0);
  await expect(page.getByText('Thảo luận khóa học', { exact: true })).toHaveCount(0);
  await page.goto('/courses/clean-nodejs-rest-api/resources/old-version?lessonId=old-lesson');
  await expect(page).toHaveURL(/\/creator-paths(?:\?|$)/, { timeout: 30_000 });
});
