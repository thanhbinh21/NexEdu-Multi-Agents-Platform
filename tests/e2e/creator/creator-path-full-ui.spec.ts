import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { creatorScenario } from '../helpers/creator-scenario';
import type { CreatorLearningPathOwnerDto } from '@lms/types';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('Creator combines four distinct Courses into one reviewed path without changing Course versions or access', async ({ page, browser }) => {
  test.setTimeout(360_000);
  const s = await creatorScenario();
  const adminContext = await browser.newContext();
  const guestContext = await browser.newContext();
  try {
    const courses = [];
    for (const suffix of ['JavaScript', 'TypeScript', 'REST API', 'Database']) {
      courses.push(await s.article('COURSE', true, suffix));
    }
    await s.courseBudget(50);
    await s.signIn(page, s.creator.email, '/creator/studio/learning-paths');
    await page.getByRole('button', { name: 'Tạo lộ trình', exact: true }).click();
    await page.waitForURL(/\/creator\/studio\/learning-paths\/[^/?]+$/);
    const pathId = new URL(page.url()).pathname.split('/').at(-1)!;
    s.paths.push(pathId);
    const read = async () => await s.ok(s.creator.token, `/course/api/creator/learning-paths/${pathId}`) as CreatorLearningPathOwnerDto;
    const courseIds = (path: CreatorLearningPathOwnerDto) => path.document.stages.flatMap(stage => stage.entries.map(entry => {
      expect(entry.kind).toBe('COURSE');
      return entry.kind === 'COURSE' ? entry.courseId : null;
    }));
    const title = `${s.marker} multiple Courses`;
    await page.getByLabel('Tên lộ trình', { exact: true }).fill(title);
    await page.getByLabel('Mô tả', { exact: true }).fill('Four independent Courses combined into optional learning stages.');
    await page.getByRole('textbox', { name: 'Mục tiêu', exact: true }).fill('Connect language foundations with an API and database project.');
    for (let stage = 0; stage < 2; stage++) {
      await page.getByRole('button', { name: 'Thêm chặng', exact: true }).click();
      await page.getByLabel(`Tên chặng ${stage + 1}`, { exact: true }).fill(stage ? 'API and database' : 'Language foundations');
      for (let entry = 0; entry < 2; entry++) await page.getByRole('button', { name: 'Thêm nội dung', exact: true }).nth(stage).click();
    }
    for (let index = 0; index < courses.length; index++) {
      await page.getByRole('combobox', { name: /^Loại nội dung/ }).nth(index).selectOption(`COURSE:${courses[index].id}`);
      await page.getByLabel(/^Vì sao nội dung này hữu ích\?/).nth(index).fill(`Apply Course ${index + 1} in the combined project.`);
    }
    await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Đã lưu bản nháp.' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('textbox', { name: 'Tên lộ trình', exact: true })).toHaveValue(title);
    expect(courseIds(await read())).toEqual(courses.map(course => course.id));

    await page.getByRole('button', { name: 'Chuyển mục 1 xuống trong chặng 1', exact: true }).click();
    await page.getByRole('button', { name: 'Chuyển chặng 1 xuống', exact: true }).click();
    await page.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect(page.getByRole('status').filter({ hasText: 'Đã lưu bản nháp.' })).toBeVisible();
    const expected = [courses[2], courses[3], courses[1], courses[0]];
    expect(courseIds(await read())).toEqual(expected.map(course => course.id));
    await page.getByRole('button', { name: 'Gửi Admin duyệt', exact: true }).click();
    await expect.poll(async () => (await read()).status).toBe('SUBMITTED');
    const admin = await adminContext.newPage();
    await s.signIn(admin, process.env.E2E_ADMIN_EMAIL!, '/admin/creator-learning-paths');
    const card = admin.locator('section[aria-label="Lộ trình chờ xét duyệt"] > div').filter({ hasText: title });
    await expect(card.getByText('Course tham chiếu', { exact: true })).toHaveCount(4);
    await card.getByLabel('Nhận xét có ý nghĩa cho Creator').fill('Technical review: all four Course references, order and independent access checked.');
    await card.getByRole('button', { name: 'Duyệt', exact: true }).click();
    await expect.poll(async () => (await read()).status).toBe('APPROVED');
    await page.reload();
    await page.getByRole('button', { name: 'Xuất bản bản đã duyệt', exact: true }).click();
    await expect.poll(async () => (await read()).status).toBe('PUBLISHED');
    const published = await read();
    const guest = await guestContext.newPage();
    await guest.goto('/courses');
    const pathResults = guest.getByRole('region', { name: 'Lộ trình Creator', exact: true });
    await expect(pathResults.getByRole('heading', { name: title, exact: true })).toBeVisible();
    const search = guest.getByRole('searchbox', { name: 'Tìm kiếm nội dung Creator' });
    await search.fill(title);
    await search.press('Enter');
    await expect(guest).toHaveURL(new RegExp(`q=${encodeURIComponent(title).replace(/%20/g, '\\+')}`));
    await expect(pathResults.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await pathResults.getByRole('link', { name: 'Xem lộ trình', exact: true }).click();
    await expect(guest.getByRole('heading', { name: title, exact: true })).toBeVisible();
    const links = guest.locator('a[href*="/courses/"]');
    await expect(links).toHaveCount(4);
    for (let index = 0; index < expected.length; index++) {
      await expect(links.nth(index)).toHaveAttribute('href', new RegExp(`/courses/${expected[index].slug}\\?returnTo=`));
      const current = await s.readCourse(expected[index].id);
      expect(current.activeVersionId).toBe(expected[index].activeVersionId);
      expect(Number(current.price)).toBe(Number(expected[index].price));
    }
    const learner = await s.actor('LEARNER');
    expect(await s.ok(learner.token, '/learning/api/my-enrollments')).toEqual([]);
    await s.ok(learner.token, `/course/api/creator-learning-paths/${published.slug}`);
    expect(await s.ok(learner.token, '/learning/api/my-enrollments')).toEqual([]);
    for (const course of courses) {
      expect((await s.call(learner.token, `/learning/api/learn/${course.id}`)).response.status()).toBe(403);
    }
    await s.ok(learner.token, `/learning/api/courses/${courses[0].id}/enroll`, 'POST', {}, 201);
    expect(await s.ok(learner.token, '/learning/api/my-enrollments')).toHaveLength(1);
    const enrolled = await s.ok(learner.token, `/learning/api/learn/${courses[0].id}`);
    expect(enrolled.course.courseVersionId).toBe(courses[0].activeVersionId);
    for (const course of courses.slice(1)) {
      expect((await s.call(learner.token, `/learning/api/learn/${course.id}`)).response.status()).toBe(403);
    }
    await guest.setViewportSize({ width: 390, height: 844 });
    expect(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally {
    await adminContext.close();
    await guestContext.close();
    await s.cleanup();
  }
});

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
    await s.courseBudget(65);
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
    await expect(page.getByRole('button', { name: 'Xuất bản bản đã duyệt', exact: true })).toBeVisible();
    const publishActionUrl = `**/creator/studio/learning-paths/${pathId}`;
    await page.route(publishActionUrl, route => route.request().method() === 'POST' ? route.abort('failed') : route.continue());
    await page.getByRole('button', { name: 'Xuất bản bản đã duyệt', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Không thể kết nối để xuất bản.' })).toBeVisible();
    expect((await read()).status).toBe('APPROVED');
    await page.unroute(publishActionUrl);
    await page.getByRole('button', { name: 'Xuất bản bản đã duyệt', exact: true }).click();
    await expect.poll(async () => (await read()).status).toBe('PUBLISHED');
    const published = await read();
    const guest = await guestContext.newPage();
    await guest.goto('/creator-paths');
    await guest.getByLabel('Tìm lộ trình Creator').fill(title);
    for (let search = 0; search < 2; search++) {
      await guest.getByRole('button', { name: 'Tìm kiếm', exact: true }).click();
      await expect(guest.getByRole('heading', { name: title, exact: true })).toBeVisible();
    }
    const detailActionUrl = `**/creator-paths/${published.slug}`;
    await guest.route(detailActionUrl, route => route.request().method() === 'POST' ? route.abort('failed') : route.continue());
    await guest.goto(`/creator-paths/${published.slug}`);
    await expect(guest.getByRole('button', { name: 'Thử lại', exact: true })).toBeVisible();
    await guest.unroute(detailActionUrl);
    await guest.getByRole('button', { name: 'Thử lại', exact: true }).click();
    await expect(guest.getByRole('heading', { name: title, exact: true })).toBeVisible();
    await expect(guest.locator(`a[href*="/courses/${course.slug}"]`)).toBeVisible();
    await expect(guest.locator(`a[href*="/courses/${skill.slug}"]`)).toBeVisible();
    await expect(guest.locator('a[href="https://developer.mozilla.org/en-US/docs/Web/HTTP"]')).toBeVisible();
    await guest.setViewportSize({ width: 390, height: 844 });
    expect(await guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await s.readCourse(course.id)).activeVersionId).toBe(course.activeVersionId);
    expect((await s.readCourse(skill.id)).activeVersionId).toBe(skill.activeVersionId);
    await page.route(publishActionUrl, route => route.request().method() === 'POST' ? route.abort('failed') : route.continue());
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Ẩn lộ trình', exact: true }).click();
    await expect(page.getByRole('alert').filter({ hasText: 'Không thể kết nối để ẩn lộ trình.' })).toBeVisible();
    expect((await read()).status).toBe('PUBLISHED');
    await page.unroute(publishActionUrl);
    page.once('dialog', dialog => dialog.accept());
    await page.getByRole('button', { name: 'Ẩn lộ trình', exact: true }).click();
    await expect.poll(async () => (await read()).status).toBe('ARCHIVED');
    expect((await s.call(undefined, `/course/api/creator-learning-paths/${published.slug}`)).response.status()).toBe(404);
    await guest.goto(`/courses?q=${encodeURIComponent(title)}`);
    await expect(guest.getByRole('region', { name: 'Lộ trình Creator', exact: true }).getByText('Chưa có lộ trình phù hợp', { exact: true })).toBeVisible();
    expect((await s.readCourse(course.id)).activeVersionId).toBe(course.activeVersionId);
    expect((await s.readCourse(skill.id)).activeVersionId).toBe(skill.activeVersionId);
  } finally {
    await page.unrouteAll({ behavior: 'ignoreErrors' });
    await adminContext.close();
    await guestContext.close();
    await s.cleanup();
  }
});
