import { test, expect } from '@playwright/test';

const creatorEmail = process.env.E2E_INSTRUCTOR_EMAIL || 'creator@nexedu.test';
const password = process.env.E2E_PASSWORD;

test('Creator can open both evidence file pickers and select files without submitting', async ({ page }) => {
  test.skip(!password, 'E2E_PASSWORD is required for the reusable development Creator identity.');
  test.setTimeout(90_000);

  await page.goto('/login?returnTo=%2Fcreator%2Fapply');
  await page.getByLabel('Email').fill(creatorEmail);
  await page.getByLabel('Mật khẩu').fill(password!);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page).not.toHaveURL(/\/login/, { timeout: 60_000 });

  await page.goto('/creator/apply');
  const editEvidenceButton = page.getByRole('button', { name: 'Cập nhật bằng chứng chuyên môn' });
  if (await editEvidenceButton.isVisible().catch(() => false)) await editEvidenceButton.click();

  const pickers = [
    { button: 'Chọn Tệp CV', filename: 'creator-cv-check.pdf' },
    { button: 'Chọn Tệp chứng chỉ chuyên môn', filename: 'creator-certificate-check.pdf' },
  ];

  for (const picker of pickers) {
    const fileChooserPromise = page.waitForEvent('filechooser');
    await page.getByRole('button', { name: picker.button, exact: true }).click();
    const fileChooser = await fileChooserPromise;
    await fileChooser.setFiles({
      name: picker.filename,
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n%%EOF\n'),
    });
    await expect(page.getByRole('status').filter({ hasText: picker.filename })).toBeVisible();
  }

  await expect(page.getByRole('button', { name: 'Gửi hồ sơ Creator' })).toBeVisible();
});
