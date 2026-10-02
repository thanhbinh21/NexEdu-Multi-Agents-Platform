import { test, expect, type Browser, type Page } from '@playwright/test';

const creatorEmail = process.env.P2_ACCEPTANCE_CREATOR_EMAIL || 'p2-creator@nexedu.test';
const adminEmail = process.env.P2_ACCEPTANCE_ADMIN_EMAIL || 'p2-admin@nexedu.test';
const password = process.env.NEXEDU_P2_TEST_PASSWORD || '12345678';
const creatorName = 'NexEdu Plan 2 Creator';

async function login(page: Page, email: string, destination: RegExp) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Mật khẩu').fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForURL(destination, { timeout: 60_000 });
}

async function addConsoleChecks(page: Page, consoleErrors: string[], pageErrors: string[]) {
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('pageerror', (error) => pageErrors.push(error.message));
}

test('Creator evidence update remains separate from publish eligibility and receives an Admin review', async ({ browser }: { browser: Browser }) => {
  test.setTimeout(180_000);
  const creatorContext = await browser.newContext();
  const adminContext = await browser.newContext();
  const creatorPage = await creatorContext.newPage();
  const adminPage = await adminContext.newPage();
  const creatorConsoleErrors: string[] = [];
  const creatorPageErrors: string[] = [];
  const adminConsoleErrors: string[] = [];
  const adminPageErrors: string[] = [];
  await addConsoleChecks(creatorPage, creatorConsoleErrors, creatorPageErrors);
  await addConsoleChecks(adminPage, adminConsoleErrors, adminPageErrors);

  try {
    await login(creatorPage, creatorEmail, /\/instructor/);
    await creatorPage.goto('/creator/apply');
    await expect(creatorPage.getByText('Bằng chứng chuyên môn mới đã được review.')).toBeVisible();
    await creatorPage.getByRole('button', { name: 'Cập nhật bằng chứng chuyên môn' }).click();
    await expect(creatorPage.getByText(/Bản cập nhật sẽ được Admin review riêng/)).toBeVisible();

    const website = creatorPage.getByLabel('Website cá nhân');
    const currentWebsite = await website.inputValue();
    const nextWebsite = currentWebsite.endsWith('/p2-ui-a')
      ? 'https://creator-proof.invalid/p2-ui-b'
      : 'https://creator-proof.invalid/p2-ui-a';
    await website.fill(nextWebsite);
    await creatorPage.getByRole('button', { name: 'Gửi bằng chứng cập nhật để review' }).click();
    await expect(creatorPage.getByText(/Bản cập nhật chuyên môn đang được review/)).toBeVisible({ timeout: 30_000 });

    await login(adminPage, adminEmail, /\/admin/);
    await adminPage.goto('/admin/instructor-requests');
    const pendingRow = adminPage.getByRole('row').filter({ hasText: creatorName }).filter({ hasText: 'Cập nhật bằng chứng' }).first();
    await expect(pendingRow).toBeVisible({ timeout: 30_000 });
    await pendingRow.getByRole('button', { name: 'Chi tiết' }).click();
    await expect(adminPage.getByRole('heading', { name: creatorName })).toBeVisible();
    await expect(adminPage.getByText('Bản cập nhật chuyên môn được review riêng; trạng thái này không thay đổi eligibility đã có.')).toBeVisible();
    await adminPage.getByRole('button', { name: 'Duyệt', exact: true }).click();
    await expect(adminPage.getByRole('heading', { name: 'Duyệt cập nhật bằng chứng' })).toBeVisible();
    await adminPage.getByRole('button', { name: 'Duyệt cập nhật' }).click();
    await expect(adminPage.getByText('Đã duyệt bằng chứng')).toBeVisible({ timeout: 30_000 });

    await creatorPage.reload();
    await expect(creatorPage.getByText('Bằng chứng chuyên môn mới đã được review.')).toBeVisible({ timeout: 30_000 });
    await expect(creatorPage.getByRole('button', { name: 'Cập nhật bằng chứng chuyên môn' })).toBeVisible();
    await creatorPage.setViewportSize({ width: 390, height: 844 });
    const dimensions = await creatorPage.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
    expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
    expect(creatorConsoleErrors).toEqual([]);
    expect(creatorPageErrors).toEqual([]);
    expect(adminConsoleErrors).toEqual([]);
    expect(adminPageErrors).toEqual([]);
  } finally {
    await creatorContext.close();
    await adminContext.close();
  }
});
