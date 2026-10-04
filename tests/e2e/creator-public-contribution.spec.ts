import { test, expect, type Page } from '@playwright/test';

const creatorEmail = process.env.E2E_INSTRUCTOR_EMAIL!;
const password = process.env.E2E_PASSWORD!;
const packTitle = 'E2E S2 · Private idempotency contribution draft';
const packDescription = 'Private technical draft for validating Creator contribution metadata persistence.';
const scopeSummary = 'Explains retry-safe writes and idempotency boundaries; it makes no mastery or assessment-evidence claim.';
const validRightsTerms = 'Private draft only. Rights are unverified and publication consent has not been granted.';
const invalidRightsTerms = 'x'.repeat(4001);

async function login(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(creatorEmail);
  await page.getByLabel('Mật khẩu').fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForURL((url: URL) => url.pathname.startsWith('/instructor'), { timeout: 60_000 });
}

test('Creator saves private contribution metadata, reloads it, and retains edits after API validation fails', async ({ page }) => {
  test.setTimeout(180_000);
  const actionBodies: string[] = [];
  await login(page);
  await page.goto('/instructor/learning-packs');
  await expect(page.getByText('Nội dung của bạn')).toBeVisible();
  page.on('request', (request) => {
    if (request.method() === 'POST' && request.headers()['next-action']) {
      actionBodies.push(request.postData() ?? '');
    }
  });

  const matchingTitles = page.getByText(packTitle, { exact: true });
  let openedDraft = false;
  for (let index = 0; index < await matchingTitles.count(); index += 1) {
    const packCard = matchingTitles.nth(index).locator('xpath=..');
    const draftButton = packCard.getByRole('button', { name: /Bản nháp/ });
    if (await draftButton.count() > 0) {
      await draftButton.first().click();
      openedDraft = true;
      break;
    }
  }
  if (!openedDraft) await page.getByRole('button', { name: /Draft mới/ }).click();

  await expect(page.getByLabel('Phạm vi đóng góp')).toBeVisible();
  await page.getByLabel('Mục tiêu học phù hợp nhất').selectOption('TECHNOLOGY_UPDATE');
  await page.getByLabel('Tiêu đề').fill(packTitle);
  await page.getByLabel('Mô tả').fill(packDescription);
  await page.getByLabel('Phạm vi đóng góp').fill(scopeSummary);
  await page.getByRole('combobox', { name: 'Cơ sở', exact: true }).selectOption('UNKNOWN');
  await page.getByLabel('Tham chiếu bằng chứng quyền (không chứa bí mật)').fill('');
  await page.getByLabel('Điều khoản hoặc giới hạn quyền dùng').fill(validRightsTerms);

  const consentLabels = [
    'Cho phép NexEdu lưu trữ và đăng nội dung này.',
    'Cho phép lưu các version đã xuất bản.',
    'Cho phép bảo trì hoặc sửa lỗi nội dung.',
  ];
  for (const label of consentLabels) await expect(page.getByLabel(label)).not.toBeChecked();

  await page.getByRole('button', { name: /Tạo & lưu draft|Lưu draft/ }).click();
  await expect(page.getByText(/Đã (lưu draft|tạo version mới)/)).toBeVisible({ timeout: 30_000 });
  await expect(page).toHaveURL(/versionId=/);

  const saveActionBody = actionBodies.find((body) => body.includes(scopeSummary));
  expect(saveActionBody).toBeDefined();
  expect(saveActionBody).toContain('CREATOR');
  expect(saveActionBody).not.toMatch(/authorId|displayName/);

  await page.reload();
  await expect(page.getByLabel('Phạm vi đóng góp')).toHaveValue(scopeSummary, { timeout: 30_000 });
  await expect(page.getByRole('combobox', { name: 'Cơ sở', exact: true })).toHaveValue('UNKNOWN');
  await expect(page.getByLabel('Điều khoản hoặc giới hạn quyền dùng')).toHaveValue(validRightsTerms);
  for (const label of consentLabels) await expect(page.getByLabel(label)).not.toBeChecked();
  await expect(page.getByText(/Tác giả: Creator/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Gỡ metadata' })).toHaveCount(0);

  await page.getByLabel('Phạm vi đóng góp').fill(`${scopeSummary} Retained after validation failure.`);
  await page.getByLabel('Điều khoản hoặc giới hạn quyền dùng').fill(invalidRightsTerms);
  await page.getByRole('button', { name: 'Lưu draft' }).click();
  await expect(page.locator('p.text-sm.font-semibold.text-destructive').last()).toContainText(/4000/);
  await expect(page.getByLabel('Phạm vi đóng góp')).toHaveValue(`${scopeSummary} Retained after validation failure.`);
  await expect(page.getByLabel('Điều khoản hoặc giới hạn quyền dùng')).toHaveValue(invalidRightsTerms);
  for (const label of consentLabels) await expect(page.getByLabel(label)).not.toBeChecked();

  await page.getByLabel('Điều khoản hoặc giới hạn quyền dùng').fill(validRightsTerms);
  await page.getByRole('button', { name: 'Lưu draft' }).click();
  await expect(page.getByText(/Đã lưu draft/)).toBeVisible({ timeout: 30_000 });
  await page.reload();
  await expect(page.getByLabel('Phạm vi đóng góp')).toHaveValue(`${scopeSummary} Retained after validation failure.`, { timeout: 30_000 });
  await expect(page.getByLabel('Điều khoản hoặc giới hạn quyền dùng')).toHaveValue(validRightsTerms);
  for (const label of consentLabels) await expect(page.getByLabel(label)).not.toBeChecked();
  await expect(page.getByRole('button', { name: 'Xuất bản' })).toBeDisabled();

  // The UI-disabled action must also be denied at the owner API. These probes
  // keep the technical draft private and never provide editorial approval.
  const versionId = new URL(page.url()).searchParams.get('versionId');
  expect(versionId).toBeTruthy();
  const cookie = (await page.context().cookies()).find((item) => item.name === 'accessToken');
  expect(cookie?.value).toBeTruthy();
  const ownerUrl = `${process.env.KONG_BASE_URL || 'http://localhost:8000'}/course/api/creator/goal-pack-versions/${versionId}`;
  const headers = { Authorization: `Bearer ${cookie!.value}` };
  const beforeResponse = await page.request.get(ownerUrl, { headers });
  expect(beforeResponse.status()).toBe(200);
  const before = (await beforeResponse.json()).data;
  expect(before.status).toBe('DRAFT');
  const publishUrl = `${process.env.KONG_BASE_URL || 'http://localhost:8000'}/course/api/goal-pack-versions/${versionId}/publish`;
  const stale = await page.request.post(publishUrl, { headers, data: { expectedUpdatedAt: '2000-01-01T00:00:00.000Z' } });
  expect(stale.status()).toBe(409);
  const held = await page.request.post(publishUrl, { headers, data: { expectedUpdatedAt: before.updatedAt } });
  expect(held.status()).toBe(400);
  const afterResponse = await page.request.get(ownerUrl, { headers });
  expect(afterResponse.status()).toBe(200);
  expect((await afterResponse.json()).data).toEqual(before);
});
