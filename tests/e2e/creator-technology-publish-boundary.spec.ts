import { expect, test, type Page } from '@playwright/test';

const apiBase = process.env.KONG_BASE_URL || 'http://localhost:8000';
const slug = 'm4-http-content-external-reference';
const title = 'RFC 9110: tham khảo HTTP message content';

async function ownerGet(page: Page, path: string) {
  const cookie = (await page.context().cookies()).find((item) => item.name === 'accessToken');
  expect(cookie?.value).toBeTruthy();
  return page.request.get(`${apiBase}${path}`, { headers: { Authorization: `Bearer ${cookie!.value}` } });
}

test('Tech News publishes without knowledge mapping and remains an independent reference', async ({ page }) => {
  test.setTimeout(180_000);
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  await page.goto('/login');
  await page.getByLabel('Email').fill(process.env.E2E_INSTRUCTOR_EMAIL!);
  await page.getByLabel('Mật khẩu').fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForURL((url: URL) => url.pathname.startsWith('/instructor'), { timeout: 60_000 });

  const initial = await ownerGet(page, '/course/api/technology-opportunities/mine');
  expect(initial.status()).toBe(200);
  const existing = (await initial.json()).data.find((item: { slug: string }) => item.slug === slug);
  await page.goto('/instructor/technology');
  await expect(page.getByText('Tham chiếu kiến thức là tùy chọn', { exact: false })).toBeVisible();
  if (existing?.status !== 'PUBLISHED') {
    if (existing) await page.getByLabel('Bản nháp của bạn').selectOption(existing.id);
    await page.getByLabel('Slug', { exact: true }).fill(slug);
    await page.getByLabel('Tiêu đề', { exact: true }).fill(title);
    await page.getByLabel('Tên nguồn', { exact: true }).fill('RFC 9110: HTTP Semantics');
    await page.getByLabel('URL nguồn', { exact: true }).fill('https://www.rfc-editor.org/rfc/rfc9110.html#section-6.4');
    await page.getByLabel('Technology keys (phân tách bằng dấu phẩy)').fill('http');
    await page.getByLabel('Tóm tắt', { exact: true }).fill('Nguồn tham khảo bên ngoài: RFC 9110 section 6.4 mô tả HTTP message content. Mở nguồn gốc để đọc đầy đủ; đây không phải bài Foundation hoặc bước bắt buộc của Goal.');
    await page.getByLabel('Tác động', { exact: true }).fill('Giúp người đọc tự khám phá semantics của HTTP message content từ nguồn gốc.');
    await page.getByLabel('Đối tượng bị ảnh hưởng').fill('Người xây dựng HTTP client và server.');
    await page.getByLabel('Chủ đề để tự khám phá thêm').fill('HTTP message content; tham khảo tùy chọn ngoài Goal.');
    await expect(page.getByLabel('Pack tham khảo (tùy chọn)')).toHaveValue('');
    await expect(page.getByLabel('Unit tham khảo (tùy chọn)')).toHaveValue('');
    await page.getByRole('button', { name: 'Lưu và publish' }).click();
    await expect(page.locator('p[role="status"]')).toHaveText('Đã publish nguồn tham khảo Tech News.', { timeout: 30_000 });
  }

  const guest = await page.request.get(`${apiBase}/course/api/technology-opportunities/${slug}`);
  expect(guest.status()).toBe(200);
  expect((await guest.json()).data).toMatchObject({ slug, title, learningUnitIds: [], goalKeys: [], conceptKeys: [] });
  await page.goto(`/technology/${slug}`);
  await expect(page.getByRole('heading', { name: title })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Tham khảo miễn phí, ngoài Goal' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Tự tìm kiến thức liên quan' })).toHaveAttribute('href', '/learning-packs');
  await expect(page.getByRole('heading', { name: /Học tiếp từ/ })).toHaveCount(0);
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
  expect(pageErrors).toEqual([]);
});
