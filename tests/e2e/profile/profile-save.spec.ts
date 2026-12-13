import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { creatorScenario } from '../helpers/creator-scenario';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('Learner avatar and Creator public profile persist after reload', async ({ page }) => {
  test.setTimeout(240_000);
  const scenario = await creatorScenario();
  try {
    await scenario.signIn(page, scenario.creator.email, '/creator/studio/profile');
    const displayName = 'Profile Save ' + randomUUID().slice(0, 8);
    const slug = 'profile-save-' + randomUUID().slice(0, 8);
    await page.locator('#creator-display-name').fill(displayName);
    await page.getByLabel('Slug hồ sơ').fill(slug);
    await page.getByLabel('Mô tả chuyên môn').fill('Profile save regression');
    await page.getByLabel('Tiểu sử').fill('Creator profile persisted from Development UI.');
    const save = page.getByRole('button', { name: 'Lưu hồ sơ', exact: true });
    const website = page.locator('#creator-social-website');
    await website.fill('ftp://example.test');
    await save.click();
    await expect(website).toHaveAttribute('aria-invalid', 'true');
    await expect(page.locator('#creator-social-website-error')).toBeVisible();
    await website.fill('');
    await expect(page.locator('#creator-display-name')).toHaveValue(displayName);
    await save.click();
    await expect(page.getByText('Đã lưu hồ sơ Creator.', { exact: true })).toBeVisible({ timeout: 20_000 });
    expect(await scenario.ok(scenario.creator.token, '/course/api/instructors/profile')).toMatchObject({ displayName, slug });
    await page.reload();
    await expect(page.locator('#creator-display-name')).toHaveValue(displayName);
    await expect(page.getByLabel('Slug hồ sơ')).toHaveValue(slug);
    await expect(page.getByLabel('Mô tả chuyên môn')).toHaveValue('Profile save regression');

    const learner = await scenario.actor('LEARNER');
    await scenario.openLearnerPage(page, learner, '/profile');
    const avatar = page.getByRole('group', { name: 'Ảnh đại diện' }).getByRole('img');
    await expect(avatar).toHaveAttribute('src', '/images/default-avatar.svg');
    await page.locator('input[aria-label="Chọn ảnh đại diện"]').setInputFiles({
      name: 'profile-avatar.png',
      mimeType: 'image/png',
      buffer: readFileSync('tests/fixtures/media/http-request-cover.png'),
    });
    await expect(page.getByText('Ảnh đại diện đã được cập nhật.', { exact: true })).toBeVisible({ timeout: 60_000 });
    await expect(avatar).not.toHaveAttribute('src', '/images/default-avatar.svg');
    const uploadedAvatarUrl = await avatar.getAttribute('src');
    expect(uploadedAvatarUrl).toBeTruthy();
    await page.reload();
    await expect(avatar).toHaveAttribute('src', uploadedAvatarUrl!, { timeout: 20_000 });

    const remove = page.getByRole('button', { name: 'Xóa', exact: true });
    await remove.click();
    await expect(page.getByText('Ảnh đại diện đã được xóa.', { exact: true })).toBeVisible({ timeout: 30_000 });
    await page.reload();
    await expect(avatar).toHaveAttribute('src', '/images/default-avatar.svg');
    await expect(remove).toBeDisabled();
  } finally {
    await scenario.cleanup();
  }
});
