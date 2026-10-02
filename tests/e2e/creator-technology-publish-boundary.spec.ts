import { expect, test, type Page } from '@playwright/test';

const creatorEmail = process.env.P2_ACCEPTANCE_CREATOR_EMAIL || 'p2-creator@nexedu.test';
const password = process.env.NEXEDU_P2_TEST_PASSWORD || '12345678';
const apiBase = process.env.KONG_BASE_URL || 'http://localhost:8000';
const packTitle = 'Xử lý an toàn khi request bị timeout';

async function login(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(creatorEmail);
  await page.getByLabel('Mật khẩu').fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForURL((url: URL) => url.pathname.startsWith('/instructor'), { timeout: 60_000 });
}

async function accessToken(page: Page) {
  const cookie = (await page.context().cookies()).find((item) => item.name === 'accessToken');
  expect(cookie?.value).toBeTruthy();
  return cookie!.value;
}

async function ownerGet(page: Page, path: string) {
  return page.request.get(`${apiBase}${path}`, {
    headers: { Authorization: `Bearer ${await accessToken(page)}` },
  });
}

test('published technology contribution rejects readiness-bypassing edits and keeps the serving item', async ({ page }) => {
  test.setTimeout(180_000);
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await login(page);
  const title = 'RFC 9110 explains safe HTTP retries';
  const initialOwner = await ownerGet(page, '/course/api/technology-opportunities/mine');
  expect(initialOwner.status()).toBe(200);
  const initialOwnerBody = await initialOwner.json();
  let publishedItem = (initialOwnerBody.data as Array<{ id: string; slug: string; title: string; status: string; learningUnitIds: string[] }>)
    .find((item) => item.title === title && item.status === 'PUBLISHED' && item.learningUnitIds.length > 0);
  let slug: string;
  let unitId: string;

  if (publishedItem) {
    slug = publishedItem.slug;
    unitId = publishedItem.learningUnitIds[0];
  } else {
    await page.goto('/instructor/technology');
    slug = `p2-http-idempotency-${Date.now()}`;
    const sourceUrl = 'https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2';
    const pack = page.getByLabel('Goal pack đã publish');
    const unit = page.getByLabel('Learning unit');
    await expect.poll(async () => pack.locator('option').count(), { timeout: 30_000 }).toBeGreaterThan(1);
    const packOption = pack.locator('option').filter({ hasText: packTitle }).first();
    await expect(packOption).toHaveCount(1);
    const packId = await packOption.getAttribute('value');
    expect(packId).toBeTruthy();
    await pack.selectOption(packId!);
    await expect.poll(async () => unit.locator('option').count(), { timeout: 20_000 }).toBeGreaterThan(1);
    const selectedUnitId = await unit.locator('option').nth(1).getAttribute('value');
    expect(selectedUnitId).toBeTruthy();
    unitId = selectedUnitId!;
    await unit.selectOption(unitId);

    await page.getByLabel('Slug').fill(slug);
    await page.getByLabel('Tiêu đề').fill(title);
    await page.getByLabel('Tên nguồn').fill('RFC 9110: HTTP Semantics');
    await page.getByLabel('URL nguồn').fill(sourceUrl);
    await page.getByLabel('Technology keys (phân tách bằng dấu phẩy)').fill('http, retry');
    await page.getByLabel('Tóm tắt').fill('RFC 9110 defines idempotent methods and explains when clients can safely repeat requests.');
    await page.getByLabel('Tác động').fill('Understanding idempotence helps clients retry after a communication failure without duplicating intended effects.');
    await page.getByLabel('Đối tượng bị ảnh hưởng').fill('Backend engineers building HTTP clients.');
    await page.getByLabel('Nên hiểu gì tiếp theo').fill('Distinguish an unknown timeout outcome from evidence that the server did not process the request.');

    await page.getByRole('button', { name: /Lưu và publish/ }).click();
    await expect(page.locator('p[role="status"]')).toHaveText('Đã publish learning opportunity.', { timeout: 30_000 });
  }

  const guestResponse = await page.request.get(`${apiBase}/course/api/technology-opportunities/${slug}`);
  expect(guestResponse.status()).toBe(200);
  const guestBody = await guestResponse.json();
  expect(guestBody.data).toMatchObject({ slug, title, learningUnitIds: [unitId] });

  const ownerResponse = await ownerGet(page, '/course/api/technology-opportunities/mine');
  expect(ownerResponse.status()).toBe(200);
  const ownerBody = await ownerResponse.json();
  publishedItem = (ownerBody.data as Array<{ id: string; slug: string; status: string; learningUnitIds: string[] }>).find((item) => item.slug === slug);
  expect(publishedItem).toMatchObject({ status: 'PUBLISHED', learningUnitIds: [unitId] });

  await page.goto('/instructor/technology');
  const savedItem = page.getByLabel('Bản nháp của bạn');
  await expect(savedItem).toBeVisible();
  await savedItem.selectOption({ label: `${title} · PUBLISHED` });
  const unit = page.getByLabel('Learning unit');
  await expect(unit).toHaveValue(unitId, { timeout: 20_000 });
  await unit.selectOption('');
  await page.getByRole('button', { name: 'Lưu bản nháp' }).click();
  await expect(page.locator('p[role="status"]')).toContainText('Learning opportunity phai lien ket it nhat mot learning unit da publish', { timeout: 20_000 });

  const ownerAfter = await ownerGet(page, '/course/api/technology-opportunities/mine');
  expect(ownerAfter.status()).toBe(200);
  const ownerAfterBody = await ownerAfter.json();
  expect((ownerAfterBody.data as Array<{ id: string; slug: string; status: string; learningUnitIds: string[] }>).find((item) => item.id === publishedItem!.id))
    .toMatchObject({ slug, status: 'PUBLISHED', learningUnitIds: [unitId] });
  const guestAfter = await page.request.get(`${apiBase}/course/api/technology-opportunities/${slug}`);
  expect(guestAfter.status()).toBe(200);
  expect((await guestAfter.json()).data).toMatchObject({ slug, title, learningUnitIds: [unitId] });

  const updatedImpact = 'After a timeout, inspect the operation result before deciding whether to retry.';
  await unit.selectOption(unitId);
  await page.getByLabel('Tác động').fill(updatedImpact);
  await page.getByRole('button', { name: 'Lưu bản nháp' }).click();
  await expect(page.locator('p[role="status"]')).toHaveText('Đã cập nhật opportunity đang public.', { timeout: 20_000 });
  const updatedOwner = await ownerGet(page, '/course/api/technology-opportunities/mine');
  expect(updatedOwner.status()).toBe(200);
  expect((await updatedOwner.json()).data.find((item: { id: string }) => item.id === publishedItem!.id))
    .toMatchObject({ status: 'PUBLISHED', learningUnitIds: [unitId], impactSummary: updatedImpact });
  const updatedGuest = await page.request.get(`${apiBase}/course/api/technology-opportunities/${slug}`);
  expect(updatedGuest.status()).toBe(200);
  expect((await updatedGuest.json()).data).toMatchObject({ slug, title, learningUnitIds: [unitId], impactSummary: updatedImpact });

  await page.goto(`/technology/${slug}`);
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await expect(page.getByText(updatedImpact)).toBeVisible();
  await page.goto('/instructor/technology');
  await page.setViewportSize({ width: 390, height: 844 });
  const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
