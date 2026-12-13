import { expect, test } from '@playwright/test';

test('homepage illustrates connected learning and opens a Catalog roadmap by keyboard', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  const hero = page.locator('.home-hero');
  const ecosystem = hero.getByRole('figure', { name: 'Hệ sinh thái học tập NexEdu' });
  await expect(ecosystem.getByRole('listitem')).toHaveText([/Lộ trình/, /Kiến thức/, /Creator/, /NexEdu AI/]);
  await expect(hero.getByRole('button')).toHaveCount(0);
  await expect(hero.getByRole('link', { name: 'Khám phá lộ trình' })).toHaveAttribute('href', '/roadmaps');
  await expect(hero.getByRole('link', { name: 'Nội dung từ Creator' })).toHaveAttribute('href', '/creator-paths');
  const filters = page.getByRole('group', { name: 'Phân loại lộ trình' });
  await filters.getByRole('button', { name: /Theo kỹ năng/ }).click();
  await expect(filters.getByRole('button', { name: /Theo kỹ năng/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#kham-pha-lo-trinh article')).toHaveCount(6);
  await expect(page.locator('#kham-pha-lo-trinh article').filter({ hasText: 'Nghề nghiệp' })).toHaveCount(0);
  await expect(page.locator('#kham-pha-lo-trinh').getByRole('link', { name: /Xem toàn bộ/ })).toHaveAttribute('href', '/roadmaps');
  const docker = page.locator('#kham-pha-lo-trinh a[href="/roadmaps/docker"]');
  await docker.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/roadmaps\/docker$/);
  await expect(page.locator('main h1').first()).toBeVisible();
});

test('homepage keeps its primary action visible and reflows without overflow on narrow screens', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const width of [768, 390, 320]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    const hero = page.locator('.home-hero');
    await expect(hero.getByRole('link', { name: 'Khám phá lộ trình', exact: true })).toBeInViewport();
    const ecosystem = hero.getByRole('figure', { name: 'Hệ sinh thái học tập NexEdu' });
    await expect(ecosystem).toBeVisible();
    expect(await ecosystem.evaluate(node => node.getAnimations({ subtree: true }).length)).toBe(0);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('homepage connects its product story to existing AI, personal learning and Creator routes', async ({ page }) => {
  await page.goto('/');
  const ai = page.getByRole('region', { name: 'Một trợ lý AI, đồng hành xuyên suốt hành trình học' });
  await expect(ai.getByRole('link', { name: 'Mở NexEdu AI', exact: true })).toHaveAttribute('href', '/ai');
  await expect(ai.getByRole('link', { name: /Đối chiếu CV/ })).toHaveAttribute('href', '/my-roadmaps/intelligence');
  await expect(page.getByRole('link', { name: 'Khám phá lộ trình cá nhân' })).toHaveAttribute('href', '/my-roadmaps');
  const creators = page.getByRole('region', { name: 'Học cùng các Creator' });
  await expect(creators.getByRole('link', { name: 'Xem tất cả lộ trình', exact: true })).toHaveAttribute('href', '/creator-paths');
  await expect(creators.getByRole('link', { name: 'Xem chi tiết & giá', exact: true })).toHaveCount(6);
  await expect(page.locator('main > section')).toHaveCount(8);
  const headings = await page.locator('main > section').evaluateAll(sections => sections.map(section => section.querySelector('h1,h2')?.textContent));
  expect(headings).toEqual([
    'Làm chủ sự nghiệp công nghệ qua lộ trình chuẩn hóa',
    'Cấu trúc tri thức rõ ràng, không học lan man',
    'Bắt đầu từ vai trò nghề nghiệp hoặc kỹ năng chuyên sâu',
    'Học cùng các Creator',
    'Hành trình học tập theo nhịp của bạn',
    'Một trợ lý AI, đồng hành xuyên suốt hành trình học',
    'Học tập thực chất, tôn trọng người học',
    'Sẵn sàng làm chủ con đường công nghệ của bạn?',
  ]);
  await expect(page.locator('.home-learning-journey > li')).toHaveCount(4);
  const columns = await page.locator('.home-roadmap-collection').evaluate(element => getComputedStyle(element).gridTemplateColumns.split(' ').length);
  expect(columns).toBe(3);
});
