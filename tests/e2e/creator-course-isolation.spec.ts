import { expect, test, request as playwrightRequest } from '@playwright/test';
import { randomUUID } from 'node:crypto';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('eligible Creators cannot read or mutate each others drafts and metadata/pricing stay isolated', async ({ page, browser }) => {
  test.setTimeout(150_000);
  page.setDefaultTimeout(20_000);
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  const client = await playwrightRequest.newContext({ timeout: 20_000 });
  const sessions: string[] = [];
  const courses: string[] = [];
  let otherUserId: string | undefined;
  let admin: string | undefined;
  async function call(auth: string | undefined, path: string, method = 'GET', data?: unknown) {
    return client.fetch(`${gateway}${path}`, { method, headers: auth ? { Authorization: `Bearer ${auth}` } : {}, ...(data === undefined ? {} : { data }) });
  }
  async function ok(auth: string | undefined, path: string, method = 'GET', data?: unknown, status = 200) {
    const response = await call(auth, path, method, data); const body = await response.json();
    expect(response.status(), `${path}: ${body.message}`).toBe(status); return body.data;
  }
  const login = async (email: string) => { const result = await ok(undefined, '/auth/login', 'POST', { email, password: process.env.E2E_PASSWORD }); sessions.push(result.accessToken); return result; };
  const owner = (await login(process.env.E2E_INSTRUCTOR_EMAIL!)).accessToken;
  admin = (await login(process.env.E2E_ADMIN_EMAIL!)).accessToken;
  const otherEmail = `uat-isolation-${randomUUID()}@nexedu.test`;
  try {
    await ok(undefined, '/auth/register', 'POST', { accountType: 'CREATOR', email: otherEmail, password: process.env.E2E_PASSWORD, name: 'Development ownership Creator' }, 201);
    const applicant = await login(otherEmail); otherUserId = applicant.user.id;
    const application = await ok(applicant.accessToken, '/auth/creator/application', 'POST', {
      fullName: 'Development ownership Creator', phone: '0900000000', expertise: 'Software testing', experienceYears: 1,
      bio: 'Technical fixture for checking two independently eligible Creator accounts.',
      professionalEvidence: [{ kind: 'PROJECT', url: 'https://example.test/development-project', description: 'Bounded course ownership fixture.' }],
    }, 201);
    await ok(admin, `/auth/admin/creator/applications/${application.request?.id || application.id}/approve`, 'PUT', {});
    const other = (await login(otherEmail)).accessToken;
    const categories = await ok(owner, '/course/api/categories');
    const create = async (auth: string, title: string) => {
      const course = await ok(auth, '/course/api/courses', 'POST', { title, description: 'Development bounded ownership and metadata test.', price: 0, categoryId: categories[0].id }, 201); courses.push(course.id); return course;
    };
    const first = await create(owner, `UAT isolation owner ${randomUUID()}`);
    const second = await create(other, `UAT isolation other ${randomUUID()}`);
    const read = async () => ok(owner, `/course/api/instructor/courses/${first.id}`);
    for (const path of [`/course/api/instructor/courses/${first.id}`, `/course/api/courses/${first.id}/curriculum`, `/learning/api/instructor/courses/${first.id}/learners`]) {
      const denied = await call(other, path);
      expect([403, 404], path).toContain(denied.status());
      expect((await denied.json()).success).toBe(false);
    }
    expect((await call(other, `/course/api/courses/${first.id}`, 'PUT', { title: 'Cross-owner mutation must be rejected' })).status()).toBe(403);
    expect((await read()).title).toBe(first.title);
    const metadata = { title: `${first.title} updated`, description: 'Updated development metadata remains private and isolated.', level: 'ADVANCED', thumbnail: 'http://localhost:3000/nexedu-logo.svg', categoryId: categories.at(-1).id };
    await ok(owner, `/course/api/courses/${first.id}`, 'PUT', { ...metadata, expectedRevision: (await read()).draftRevision });
    expect(await read()).toMatchObject(metadata);
    expect((await ok(other, `/course/api/instructor/courses/${second.id}`)).title).toBe(second.title);
    expect((await call(owner, `/course/api/courses/${first.id}`, 'PUT', { price: -1, expectedRevision: (await read()).draftRevision })).status()).toBe(400);
    expect(Number((await read()).price)).toBe(0);
    await ok(owner, `/course/api/courses/${first.id}`, 'PUT', { price: 60_000, expectedRevision: (await read()).draftRevision });
    expect(Number((await read()).price)).toBe(60_000);
    await ok(owner, `/course/api/courses/${first.id}`, 'PUT', { price: 0, expectedRevision: (await read()).draftRevision });
    expect(Number((await read()).price)).toBe(0);
    expect((await client.get(`${gateway}/course/api/courses/${first.slug}`)).status()).toBe(404);
    const ownerContext = await browser.newContext({ baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000' });
    ownerContext.setDefaultTimeout(20_000);
    const editor = await ownerContext.newPage();
    const editorErrors: string[] = [];
    editor.on('pageerror', error => editorErrors.push(error.message));
    try {
      await editor.goto('/login?returnTo=%2Finstructor%2Fcourses');
      await editor.getByLabel('Email', { exact: true }).fill(process.env.E2E_INSTRUCTOR_EMAIL!);
      await editor.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
      await editor.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
      await editor.waitForURL(url => url.pathname === '/instructor/courses');
      await editor.goto(`/instructor/courses/${first.id}?step=1`);
      await expect.poll(async () => {
        const retry = editor.getByRole('button', { name: 'Thử tải lại', exact: true });
        if (await retry.isVisible()) await retry.click();
        return editor.locator('#course-title').isEnabled();
      }, { timeout: 20_000 }).toBe(true);
      metadata.title += ' UI';
      metadata.level = 'INTERMEDIATE';
      await editor.locator('#course-title').fill(metadata.title);
      await editor.locator('#course-level').selectOption(metadata.level);
      await editor.locator('#course-category').selectOption(metadata.categoryId);
      await editor.getByRole('button', { name: 'Lưu thông tin cơ bản', exact: true }).click();
      await expect.poll(async () => (await read()).title).toBe(metadata.title);
      await editor.goto(`/instructor/courses/${first.id}?step=2`);
      metadata.description += ' Updated through the real editor.';
      await editor.getByPlaceholder('Nhập mô tả chi tiết về khóa học...').fill(metadata.description);
      await editor.locator('#course-thumbnail-url').fill(metadata.thumbnail);
      await editor.getByRole('button', { name: 'Trả phí', exact: true }).click();
      await editor.getByPlaceholder('Giá (VND)').fill('0');
      await editor.getByRole('button', { name: 'Lưu chi tiết', exact: true }).click();
      await expect(editor.getByRole('alert').filter({ hasText: /giá|Giá/ })).toBeVisible();
      await editor.getByPlaceholder('Giá (VND)').fill('65000');
      await editor.getByRole('button', { name: 'Lưu chi tiết', exact: true }).click();
      await expect.poll(async () => Number((await read()).price)).toBe(65_000);
      await editor.getByRole('button', { name: 'Miễn phí', exact: true }).click();
      await editor.getByRole('button', { name: 'Lưu chi tiết', exact: true }).click();
      await expect.poll(async () => Number((await read()).price)).toBe(0);
      await editor.reload();
      await expect(editor.getByPlaceholder('Nhập mô tả chi tiết về khóa học...')).toHaveValue(metadata.description);
      await expect(editor.locator('#course-thumbnail-url')).toHaveValue(metadata.thumbnail);
      await editor.goto(`/instructor/courses/${first.id}?step=1`);
      await expect(editor.locator('#course-title')).toHaveValue(metadata.title);
      await expect(editor.locator('#course-level')).toHaveValue(metadata.level);
      await expect(editor.locator('#course-category')).toHaveValue(metadata.categoryId);
      expect((await editor.request.get(metadata.thumbnail)).status()).toBe(200);
    } catch (error) {
      throw new Error(`Owner editor regression at ${new URL(editor.url()).pathname}; browser errors: ${editorErrors.join(' | ')}`, { cause: error });
    } finally { await ownerContext.close(); }
    await page.goto('/login?returnTo=%2Finstructor%2Fcourses');
    await page.getByLabel('Email', { exact: true }).fill(otherEmail);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/instructor/courses');
    await page.getByPlaceholder('Tìm khóa học...').fill(second.title);
    await page.getByLabel('Lọc trạng thái khóa học').selectOption('DRAFT');
    await expect(page.getByText(second.title, { exact: true })).toBeVisible();
    await page.getByPlaceholder('Tìm khóa học...').fill(`missing-${randomUUID()}`);
    await expect(page.getByRole('heading', { name: 'Không tìm thấy khóa học phù hợp', exact: true })).toBeVisible();
    await page.getByPlaceholder('Tìm khóa học...').fill('');
    await page.getByLabel('Lọc trạng thái khóa học').selectOption('PUBLISHED');
    await expect(page.getByRole('heading', { name: 'Không tìm thấy khóa học phù hợp', exact: true })).toBeVisible();
    await page.getByLabel('Lọc trạng thái khóa học').selectOption('DRAFT');
    await expect(page.getByText(second.title, { exact: true })).toBeVisible();
    await page.goto(`/instructor/courses/${first.id}`);
    await expect(page.getByText(/Forbidden|Không có quyền|không.*quyền|không tìm thấy/i).first()).toBeVisible();
    expect((await read()).title).toBe(metadata.title);
    test.info().annotations.push({ type: 'fixture', description: `Owned drafts ${first.id}, ${second.id}; eligible second Creator ${otherUserId}; no publication/payment.` });
  } finally {
    if (admin) {
      for (const id of courses) expect((await call(admin, `/course/api/admin/courses/${id}/status`, 'PATCH', { status: 'ARCHIVED', reason: 'Archive task-owned Creator isolation draft.', commandId: randomUUID() })).status()).toBe(200);
      if (otherUserId) expect((await call(admin, `/auth/admin/users/${otherUserId}/status`, 'PATCH', { status: 'BANNED', reason: 'Disable task-owned isolation identity after verification.', commandId: randomUUID(), idempotencyKey: randomUUID() })).status()).toBe(200);
    }
    for (const auth of sessions) await call(auth, '/auth/logout', 'POST');
    await client.dispose();
  }
});
