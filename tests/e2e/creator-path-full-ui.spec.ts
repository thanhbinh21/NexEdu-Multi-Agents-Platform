import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { creatorScenario } from './helpers/creator-scenario';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('Creator builds a complete path with Course, Skill, canonical Item and external content; recovers, reviews and publishes', async ({ page, browser }) => {
  test.setTimeout(360_000);
  page.setDefaultTimeout(20_000);
  const s = await creatorScenario();
  const adminContext = await browser.newContext();
  const guestContext = await browser.newContext();
  let pathId = '';
  try {
    // These published article resources are setup through owners. All path authoring below uses UI.
    const course = await s.article('COURSE');
    const skill = await s.article('SKILL');
    await s.signIn(page, s.creator.email, '/creator/studio/learning-paths');
    await page.getByRole('button', { name: 'Tạo lộ trình', exact: true }).click();
    await page.waitForURL(/\/creator\/studio\/learning-paths\/[^/?]+$/);
    pathId = new URL(page.url()).pathname.split('/').at(-1)!;
    s.paths.push(pathId);
    const endpoint = `/course/api/creator/learning-paths/${pathId}`;
    const read = () => s.ok(s.creator.token, endpoint);
    const title = `${s.marker} complete HTTP path`;
    await page.getByLabel('Tên lộ trình', { exact: true }).fill(title);
    await page.getByLabel('Mô tả', { exact: true }).fill('A complete development path combining foundational reading, a Skill, a Course and free documentation.');
    await page.getByLabel(/^Mục tiêu/).fill('Design a safe HTTP retry strategy and apply it in a small backend project.');
    await page.getByLabel('Đối tượng phù hợp').fill('Beginning backend developers');
    await page.getByLabel('Ước lượng thời gian (giờ)').fill('2');
    await page.getByLabel('Kiến thức đầu vào').fill('Basic JavaScript, HTTP requests');
    for (let stage = 0; stage < 2; stage++) {
      await page.getByRole('button', { name: 'Thêm chặng', exact: true }).click();
      await page.getByLabel(`Tên chặng ${stage + 1}`, { exact: true }).fill(stage ? 'Apply safe retries' : 'Build the foundation');
      await page.getByPlaceholder('Mô tả ngắn nội dung của chặng.', { exact: true }).nth(stage).fill(stage ? 'Use the full Course and reference material.' : 'Read canonical knowledge and practice a focused Skill.');
      for (let entry = 0; entry < 2; entry++) await page.getByRole('button', { name: 'Thêm nội dung', exact: true }).nth(stage).click();
    }
    const selectors = page.getByRole('combobox', { name: /^Loại nội dung/ });
    await selectors.nth(0).selectOption(`COURSE:${skill.id}`);
    const itemValue = await selectors.nth(1).locator('option[value^="SYSTEM_ITEM:"]').first().getAttribute('value');
    expect(itemValue, 'normal development catalog must expose a published canonical Item').toBeTruthy();
    await selectors.nth(1).selectOption(itemValue!);
    await selectors.nth(2).selectOption(`COURSE:${course.id}`);
    await selectors.nth(3).selectOption('EXTERNAL_FREE');
    await page.getByLabel('Tên tài liệu', { exact: true }).fill('MDN HTTP reference');
    await page.getByLabel('Địa chỉ HTTPS').fill('https://developer.mozilla.org/en-US/docs/Web/HTTP');
    for (let entry = 0; entry < 4; entry++) await page.getByLabel(/^Vì sao nội dung này hữu ích\?/).nth(entry).fill(`Development learning step ${entry + 1}: connect the referenced content to safe HTTP retries.`);
    await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Đã lưu bản nháp.' })).toBeVisible();
    await page.reload();
    await expect(page.getByLabel('Tên lộ trình', { exact: true })).toHaveValue(title);
    const saved = await read();
    expect(saved.document.stages).toHaveLength(2);
    expect(saved.document.stages.flatMap((stage: any) => stage.entries).map((entry: any) => entry.kind)).toEqual(['COURSE', 'SYSTEM_ITEM', 'COURSE', 'EXTERNAL_FREE']);

    await test.step('network failure preserves input and retries the same save', async () => {
      await page.getByLabel(/^Mục tiêu/).fill('Local goal retained during a network failure.');
      const actionUrl = `**/creator/studio/learning-paths/${pathId}`;
      await page.route(actionUrl, route => route.request().method() === 'POST' ? route.abort('failed') : route.continue());
      await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
      await expect(page.getByRole('button', { name: 'Thử lưu lại', exact: true })).toBeVisible();
      await expect(page.getByLabel(/^Mục tiêu/)).toHaveValue('Local goal retained during a network failure.');
      expect((await read()).draftRevision).toBe(saved.draftRevision);
      await page.unroute(actionUrl);
      await page.getByRole('button', { name: 'Thử lưu lại', exact: true }).click();
      await expect.poll(async () => (await read()).document.goal).toBe('Local goal retained during a network failure.');
    });

    await test.step('CAS conflict keeps local input until the server revision is explicitly loaded', async () => {
      const current = await read();
      await s.ok(s.creator.token, `${endpoint}/draft-save`, 'POST', {
        commandId: randomUUID(), expectedRevision: current.draftRevision,
        document: { ...current.document, description: 'Concurrent server edit retained for comparison.' },
      });
      await page.getByLabel('Tên lộ trình', { exact: true }).fill(`${title} local stale edit`);
      await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
      await expect(page.getByText('Có bản mới hơn trên máy chủ', { exact: true })).toBeVisible();
      await expect(page.getByLabel('Tên lộ trình', { exact: true })).toHaveValue(`${title} local stale edit`);
      await page.getByText('Xem bản máy chủ', { exact: true }).click();
      await expect(page.locator('pre')).toContainText('Concurrent server edit retained for comparison.');
      await page.getByRole('button', { name: /Nạp revision .* vào biểu mẫu/ }).click();
      await expect(page.getByLabel('Tên lộ trình', { exact: true })).toHaveValue(title);
    });

    await page.getByRole('button', { name: 'Gửi Admin duyệt', exact: true }).click();
    await expect.poll(async () => (await read()).status).toBe('SUBMITTED');
    const submitted = await read();
    expect((await s.call(undefined, `/course/api/creator-learning-paths/${submitted.slug}`)).response.status()).toBe(404);
    expect((await s.call(s.creator.token, `/course/api/admin/creator-learning-paths/${pathId}/review`, 'POST', {})).response.status()).toBe(403);
    const adminPage = await adminContext.newPage();
    await s.signIn(adminPage, process.env.E2E_ADMIN_EMAIL!, '/admin/creator-learning-paths');
    const review = adminPage.locator('section[aria-label="Lộ trình chờ xét duyệt"] > div').filter({ hasText: title });
    await review.getByLabel('Nhận xét có ý nghĩa cho Creator').fill('Independent technical review: references, sequence and scope checked.');
    await review.getByRole('button', { name: 'Duyệt', exact: true }).click();
    await expect.poll(async () => (await read()).status).toBe('APPROVED');
    await page.reload();
    await page.getByRole('button', { name: 'Xuất bản bản đã duyệt', exact: true }).click();
    await expect.poll(async () => (await read()).status).toBe('PUBLISHED');
    const published = await read();
    const guest = await guestContext.newPage();
    await guest.goto(`/creator-paths/${published.slug}`);
    await expect(guest.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await expect(guest.locator(`a[href*="/courses/${course.slug}"]`)).toBeVisible();
    await expect(guest.locator(`a[href*="/courses/${skill.slug}"]`)).toBeVisible();
    await expect(guest.locator('a[href="https://developer.mozilla.org/en-US/docs/Web/HTTP"]')).toBeVisible();
    await guest.setViewportSize({ width: 390, height: 844 });
    expect(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await s.readCourse(course.id)).activeVersionId).toBe(course.activeVersionId);
    expect((await s.readCourse(skill.id)).activeVersionId).toBe(skill.activeVersionId);
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Ẩn lộ trình', exact: true }).click();
    await expect.poll(async () => (await read()).status).toBe('ARCHIVED');
    expect((await s.call(undefined, `/course/api/creator-learning-paths/${published.slug}`)).response.status()).toBe(404);
    expect((await s.readCourse(course.id)).activeVersionId).toBe(course.activeVersionId);
    expect((await s.readCourse(skill.id)).activeVersionId).toBe(skill.activeVersionId);
  } finally {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await adminContext.close();
    await guestContext.close();
    await s.cleanup();
  }
});
