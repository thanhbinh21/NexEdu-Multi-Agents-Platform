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

test('Student sees Creator application guidance and a Roadmap route, not a blocked draft link', async ({ page }) => {
  await loginAsStudent(page);
  await page.goto('/studio');

  await expect(page.getByRole('link', { name: 'Khám phá Roadmap' })).toHaveAttribute('href', '/roadmaps');
  await expect(page.getByRole('link', { name: /Gửi hồ sơ Creator/ })).toHaveAttribute('href', '/creator/apply');
  await expect(page.getByText(/Sau khi được duyệt.*gửi nội dung để Admin xét duyệt; Admin quyết định.*xuất bản/i)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Mở draft' })).toHaveCount(0);
});

test('guest instructor route keeps its path and query in the login return intent', async ({ page }) => {
  const destination = '/instructor/courses/00000000-0000-4000-8000-000000000001?step=2';
  await page.goto(destination);

  await expect(page).toHaveURL((url) => url.pathname === '/login' && url.searchParams.get('returnTo') === destination);
});

test('guest admin route keeps its supported path in the login return intent', async ({ page }) => {
  const destination = '/admin/instructor-requests';
  await page.goto(destination);

  await expect(page).toHaveURL((url) => url.pathname === '/login' && url.searchParams.get('returnTo') === destination);
});

test('Student remains outside the Instructor workspace', async ({ page }) => {
  await loginAsStudent(page);
  await page.goto('/instructor/courses?status=draft&view=mine');

  await expect(page).toHaveURL(/\/dashboard$/);
});
