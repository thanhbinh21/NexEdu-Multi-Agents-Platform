import { expect, test } from '@playwright/test';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

const studentEmail = process.env.E2E_STUDENT_FREE_EMAIL || 'learner@nexedu.test';
const password = process.env.E2E_PASSWORD!;

test.describe('before hydration', () => {
  test.use({ javaScriptEnabled: false });

  test('waits to enable login credentials until the form can receive input', async ({ page }) => {
    await page.goto('/login', { waitUntil: 'domcontentloaded' });
    await expect(page.getByLabel('Email', { exact: true })).toBeDisabled();
    await expect(page.getByLabel('Mật khẩu', { exact: true })).toBeDisabled();
  });
});

test('authenticated profile refresh waits for session restore before redirecting', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(studentEmail);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL('**/dashboard', { timeout: 60_000 });

  await page.goto('/profile?tab=security');
  await expect(page).toHaveURL(/\/profile\?tab=security$/);
  await expect(page.getByRole('button', { name: 'Bảo mật & Phiên', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('button', { name: 'Đổi mật khẩu', exact: true })).toBeVisible();

  let continueRestore!: () => void;
  const restoreGate = new Promise<void>((resolve) => {
    continueRestore = resolve;
  });
  let restoreRequestCount = 0;

  await page.route('**/*', async (route) => {
    const request = route.request();
    if (request.method() === 'POST' && request.headers()['next-action']) {
      restoreRequestCount += 1;
      await restoreGate;
    }
    await route.continue();
  });

  try {
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect.poll(() => restoreRequestCount).toBe(1);
    await expect(page).toHaveURL(/\/profile\?tab=security$/);
  } finally {
    continueRestore();
  }

  await expect(page).toHaveURL(/\/profile\?tab=security$/);
  await expect(page.getByRole('button', { name: 'Bảo mật & Phiên', exact: true })).toHaveAttribute('aria-current', 'page');
  await expect(page.getByRole('button', { name: 'Đổi mật khẩu', exact: true })).toBeVisible({ timeout: 15_000 });
});
