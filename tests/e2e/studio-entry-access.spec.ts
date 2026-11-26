import { expect, test, type Page } from '@playwright/test';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

const studentEmail = process.env.E2E_STUDENT_FREE_EMAIL || 'learner@nexedu.test';
const password = process.env.E2E_PASSWORD!;

async function loginAsStudent(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(studentEmail);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL('**/dashboard', { timeout: 60_000 });
}

test('Student stays outside /studio and redirects to learning dashboard', async ({ page }) => {
  await loginAsStudent(page);
  await page.goto('/studio');

  await expect(page).toHaveURL(/\/dashboard$/);
});

test('guest instructor route redirects to canonical Creator Studio path in the login return intent', async ({ page }) => {
  const destination = '/instructor/courses/00000000-0000-4000-8000-000000000001?step=2';
  const canonicalDestination = '/creator/studio/courses/00000000-0000-4000-8000-000000000001?step=2';
  await page.goto(destination);

  await expect(page).toHaveURL((url) => url.pathname === '/login' && url.searchParams.get('returnTo') === canonicalDestination);
});

test('guest admin route redirects to canonical Admin applications path in the login return intent', async ({ page }) => {
  const destination = '/admin/instructor-requests';
  const canonicalDestination = '/admin/creator-applications';
  await page.goto(destination);

  await expect(page).toHaveURL((url) => url.pathname === '/login' && url.searchParams.get('returnTo') === canonicalDestination);
});

test('Student remains outside the Instructor workspace', async ({ page }) => {
  await loginAsStudent(page);
  await page.goto('/instructor/courses?status=draft&view=mine');

  await expect(page).toHaveURL(/\/dashboard$/);
});
