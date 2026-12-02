import { expect, test } from '@playwright/test';
import type { CreatorLearningPathOwnerDto } from '@lms/types';
import { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } from '../../../scripts/lib/development-identities.cjs';

loadDevelopmentIdentityEnv();

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
const webOrigin = new URL(process.env.E2E_BASE_URL || 'http://localhost:3000');
const ownerListApi = new URL('/course/api/creator/learning-paths', gateway).toString();

type OwnerListEnvelope = {
  success: boolean;
  data: CreatorLearningPathOwnerDto[] | null;
};

type PathGroup = 'published' | 'draft-archived' | 'hidden';

function groupFor(path: CreatorLearningPathOwnerDto): PathGroup {
  if (path.moderationStatus === 'HIDDEN') return 'hidden';
  if (path.archivedAt || path.status !== 'PUBLISHED') return 'draft-archived';
  return 'published';
}

function stripVietnameseDiacritics(value: string): string {
  return value.replace(/đ/g, 'd').replace(/Đ/g, 'D').normalize('NFD').replace(/\p{M}/gu, '');
}

test('Creator owner list matches live API data across search, filters, sorting, and responsive layouts', async ({ page, request }, testInfo) => {
  test.setTimeout(180_000);

  const creator = resolveDevelopmentIdentities().find(({ id }) => id === 'nexedu-canonical-creator');
  expect(creator, 'canonical Development Creator identity must be configured').toBeTruthy();

  const loginResponse = await request.post(new URL('/auth/login', gateway).toString(), {
    data: { email: creator!.email, password: creator!.password, rememberMe: false },
  });
  expect(loginResponse.status()).toBe(200);
  const login = await loginResponse.json();
  expect(login.success).toBe(true);
  expect(login.data?.user?.role).toBe('CREATOR');
  const accessToken = login.data?.accessToken as string | undefined;
  const creatorId = login.data?.user?.id as string | undefined;
  expect(accessToken).toBeTruthy();
  expect(creatorId).toBeTruthy();

  await page.context().addCookies([{
    name: 'accessToken',
    value: accessToken!,
    url: webOrigin.origin,
    httpOnly: true,
    secure: webOrigin.protocol === 'https:',
    sameSite: 'Lax',
  }]);

  const apiResponse = await request.get(ownerListApi, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  expect(apiResponse.status()).toBe(200);
  const envelope = await apiResponse.json() as OwnerListEnvelope;
  expect(envelope.success).toBe(true);
  expect(Array.isArray(envelope.data)).toBe(true);
  const paths = envelope.data ?? [];
  expect(paths.length).toBeGreaterThan(0);
  expect(paths.every((path) => path.creatorId === creatorId)).toBe(true);

  const visiblePublished = paths.filter((path) => groupFor(path) === 'published');
  const draftArchived = paths.filter((path) => groupFor(path) === 'draft-archived');
  const hidden = paths.filter((path) => groupFor(path) === 'hidden');
  expect(visiblePublished.length + draftArchived.length + hidden.length).toBe(paths.length);

  await page.setViewportSize({ width: 1366, height: 900 });
  await page.goto('/creator/studio/learning-paths');
  await expect(page.getByRole('heading', { name: 'Lộ trình của tôi', exact: true })).toBeVisible();

  const stats = page.getByRole('region', { name: 'Thống kê lộ trình' });
  const list = page.getByRole('region', { name: 'Danh sách lộ trình của tôi' });
  const cards = () => list.getByRole('article');
  const search = page.getByRole('searchbox', { name: 'Tìm lộ trình' });
  const statusFilter = page.getByRole('combobox', { name: 'Lọc trạng thái' });
  const sortControl = page.getByRole('combobox', { name: 'Sắp xếp lộ trình' });
  await expect(stats).toBeVisible();
  await expect(list).toBeVisible();
  await expect(search).toBeVisible();
  await expect(statusFilter).toBeVisible();
  await expect(sortControl).toBeVisible();

  async function visiblePathIds(): Promise<string[]> {
    const articles = await cards().all();
    const ids: string[] = [];
    for (const article of articles) {
      const link = article.getByRole('link', { name: 'Mở', exact: true });
      const href = await link.getAttribute('href');
      expect(href).toBeTruthy();
      const pathId = decodeURIComponent(new URL(href!, webOrigin).pathname.split('/').at(-1)!);
      ids.push(pathId);
    }
    return ids;
  }

  async function expectVisiblePaths(expected: CreatorLearningPathOwnerDto[]): Promise<void> {
    await expect(cards()).toHaveCount(expected.length);
    if (expected.length === 0) {
      await expect(list.getByRole('heading', { name: 'Không tìm thấy lộ trình phù hợp', exact: true })).toBeVisible();
      return;
    }

    const expectedIds = expected.map(({ id }) => id).sort();
    const articles = await cards().all();
    const actualIds: string[] = [];
    for (const article of articles) {
      const link = article.getByRole('link', { name: 'Mở', exact: true });
      const href = await link.getAttribute('href');
      expect(href).toBeTruthy();
      const pathId = decodeURIComponent(new URL(href!, webOrigin).pathname.split('/').at(-1)!);
      actualIds.push(pathId);
      const path = paths.find((item) => item.id === pathId);
      expect(path, 'each visible card must belong to the live owner API list').toBeTruthy();
      await expect(article).toHaveAccessibleName(path!.document.title);
      expect(await article.getAttribute('aria-labelledby')).toBeTruthy();
      await expect(article.getByRole('heading', { level: 2, name: path!.document.title, exact: true })).toBeVisible();
      await expect(link).toHaveAttribute('href', `/creator/studio/learning-paths/${encodeURIComponent(pathId)}`);
    }
    expect(actualIds.sort()).toEqual(expectedIds);
  }

  async function expectCardBoundsWithinViewport(): Promise<void> {
    const bounds = await cards().evaluateAll((articles) => articles.map((article) => {
      const rect = article.getBoundingClientRect();
      return { left: rect.left, right: rect.right, viewport: window.innerWidth };
    }));
    expect(bounds.length).toBe(paths.length);
    expect(bounds.every(({ left, right, viewport }) => left >= -1 && right <= viewport + 1)).toBe(true);
  }

  await expectVisiblePaths(paths);
  const statsToAssert: Array<[string, number]> = [
    ['Tổng lộ trình', paths.length],
    ['Đã xuất bản', visiblePublished.length],
    ['Nháp & đã lưu trữ', draftArchived.length],
    ['Admin đã ẩn', hidden.length],
  ];
  for (const [label, count] of statsToAssert) {
    await expect(stats.getByText(label, { exact: true }).locator('..')).toContainText(String(count));
  }

  await expect.poll(async () => {
    const values = await page.evaluate(() => ({
      root: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
      viewport: window.innerWidth,
    }));
    return Math.max(values.root, values.body) <= values.viewport;
  }).toBe(true);

  const firstArticle = cards().first();
  const initialGridColumns = await firstArticle.evaluate((article) =>
    getComputedStyle(article.parentElement!).gridTemplateColumns.trim().split(/\s+/u).length,
  );
  expect(initialGridColumns).toBe(2);
  await expectCardBoundsWithinViewport();

  const accentedPath = paths.find((path) => stripVietnameseDiacritics(path.document.title) !== path.document.title);
  if (accentedPath) {
    await search.fill(stripVietnameseDiacritics(accentedPath.document.title));
    await expect(cards().getByRole('heading', { name: accentedPath.document.title, exact: true })).toBeVisible();
  }

  await search.fill('nexedu-owner-list-no-match-9f3d4a');
  await expect(cards()).toHaveCount(0);
  await expect(list.getByRole('heading', { name: 'Không tìm thấy lộ trình phù hợp', exact: true })).toBeVisible();
  await list.getByRole('button', { name: 'Xóa bộ lọc', exact: true }).click();
  await expectVisiblePaths(paths);

  async function chooseOption(control: typeof statusFilter, optionName: string): Promise<void> {
    await control.click();
    await page.getByRole('option', { name: optionName, exact: true }).click();
  }

  await chooseOption(statusFilter, 'Đã xuất bản');
  await expectVisiblePaths(visiblePublished);
  await chooseOption(statusFilter, 'Nháp & đã lưu trữ');
  await expectVisiblePaths(draftArchived);
  await chooseOption(statusFilter, 'Admin đã ẩn');
  await expectVisiblePaths(hidden);
  await chooseOption(statusFilter, 'Tất cả trạng thái');
  await expectVisiblePaths(paths);

  await chooseOption(sortControl, 'Cập nhật mới nhất');
  const displayedIds = await visiblePathIds();
  const displayedDates = displayedIds.map((id) => Date.parse(paths.find((path) => path.id === id)!.updatedAt));
  let previousDate = Number.POSITIVE_INFINITY;
  let sawInvalidDate = false;
  for (const date of displayedDates) {
    if (!Number.isFinite(date)) {
      sawInvalidDate = true;
      continue;
    }
    expect(sawInvalidDate, 'invalid API update dates sort after valid dates').toBe(false);
    expect(date).toBeLessThanOrEqual(previousDate);
    previousDate = date;
  }

  const desktopScreenshot = testInfo.outputPath('creator-path-owner-list-desktop.png');
  await page.screenshot({ path: desktopScreenshot, fullPage: true });
  await testInfo.attach('Creator Path owner list desktop', { path: desktopScreenshot, contentType: 'image/png' });

  await page.setViewportSize({ width: 768, height: 900 });
  await expect.poll(async () => firstArticle.evaluate((article) =>
    getComputedStyle(article.parentElement!).gridTemplateColumns.trim().split(/\s+/u).length,
  )).toBe(1);
  await expect.poll(async () => {
    const values = await page.evaluate(() => ({ root: document.documentElement.scrollWidth, body: document.body.scrollWidth, viewport: window.innerWidth }));
    return Math.max(values.root, values.body) <= values.viewport;
  }).toBe(true);
  await expectCardBoundsWithinViewport();

  await page.setViewportSize({ width: 375, height: 812 });
  await expect.poll(async () => firstArticle.evaluate((article) =>
    getComputedStyle(article.parentElement!).gridTemplateColumns.trim().split(/\s+/u).length,
  )).toBe(1);
  await expect.poll(async () => {
    const values = await page.evaluate(() => ({ root: document.documentElement.scrollWidth, body: document.body.scrollWidth, viewport: window.innerWidth }));
    return Math.max(values.root, values.body) <= values.viewport;
  }).toBe(true);
  await expectCardBoundsWithinViewport();

  const menuButton = page.getByRole('button', { name: 'Mở menu Creator Studio', exact: true });
  await expect(menuButton).toBeVisible();
  await menuButton.click();
  const mobileNavigation = page.getByRole('dialog', { name: 'Điều hướng Creator Studio' });
  await expect(mobileNavigation.getByRole('link', { name: 'Lộ trình Creator', exact: true })).toBeVisible();
  await mobileNavigation.getByRole('button', { name: 'Đóng menu Creator Studio', exact: true }).click();

  const mobileScreenshot = testInfo.outputPath('creator-path-owner-list-mobile.png');
  await page.screenshot({ path: mobileScreenshot, fullPage: true });
  await testInfo.attach('Creator Path owner list mobile', { path: mobileScreenshot, contentType: 'image/png' });
  console.log('Creator Path owner-list screenshots:', desktopScreenshot, mobileScreenshot);
});
