import { expect, request, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('Creator publishes a Skill, a Course and a Course with a Skill snapshot to the guest catalog', async ({ page, browser }) => {
  test.setTimeout(360_000);
  page.setDefaultTimeout(25_000);
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  const client = await request.newContext({ timeout: 25_000 });
  const marker = `Demo Creator ${randomUUID().slice(0, 8)}`;
  const email = `catalog-creator-${randomUUID()}@nexedu.test`;
  const resources: Array<{ id: string; title: string; slug: string; kind: string }> = [];
  const sessions: string[] = [];
  const browserErrors: string[] = [];
  page.on('pageerror', error => browserErrors.push(error.message));
  let admin: string | undefined;
  let owner: string | undefined;
  let userId: string | undefined;
  let succeeded = false;

  async function call(auth: string | undefined, path: string, method = 'GET', data?: unknown) {
    for (let attempt = 0; ; attempt++) {
      const response = await client.fetch(`${gateway}${path}`, {
        method, headers: auth ? { Authorization: `Bearer ${auth}` } : {},
        ...(data === undefined ? {} : { data }),
      });
      if (response.status() !== 429 || attempt >= 2) return response;
      const seconds = Number(response.headers()['retry-after'] || response.headers()['ratelimit-reset'] || 60);
      await page.waitForTimeout((Math.min(60, Math.max(1, seconds)) + 1) * 1000);
    }
  }
  async function ok(auth: string | undefined, path: string, method = 'GET', data?: unknown, status = 200) {
    const response = await call(auth, path, method, data);
    const body = await response.json();
    expect(response.status(), `${path}: ${body.message}`).toBe(status);
    expect(body.success).toBe(true);
    expect(body.trace_id).toBeTruthy();
    return body.data;
  }
  const read = (id: string) => ok(owner, `/course/api/instructor/courses/${id}`);
  async function respectGatewayBudget() {
    const response = await call(owner, '/course/api/categories');
    const remaining = Number(response.headers()['x-ratelimit-remaining-minute'] || response.headers()['ratelimit-remaining'] || 0);
    if (remaining < 35) {
      const seconds = Number(response.headers()['ratelimit-reset'] || 60);
      await page.waitForTimeout((Math.min(60, Math.max(1, seconds)) + 1) * 1000);
    }
  }
  async function saveButton(name: string) {
    const button = page.getByRole('button', { name, exact: true });
    await button.click();
    await expect(button).toBeEnabled();
    await page.waitForLoadState('networkidle');
  }
  try {
    admin = (await ok(undefined, '/auth/login', 'POST', {
      email: process.env.E2E_ADMIN_EMAIL, password: process.env.E2E_PASSWORD,
    })).accessToken;
    sessions.push(admin!);
    const registered = await createDevelopmentSession({
      accountType: 'CREATOR', email, password: process.env.E2E_PASSWORD, name: 'Creator Demo Catalog',
    }, gateway);
    userId = registered.user.id;
    owner = registered.accessToken;
    sessions.push(owner!);
    expect(registered.user.role).toBe('CREATOR');
    const application = await ok(owner, '/auth/creator/application', 'POST', {
      fullName: 'Creator Demo Catalog', phone: '0900000000', expertise: 'Web development', experienceYears: 2,
      bio: 'Development account for the explicitly authorized public catalog acceptance journey. Sample lessons are technical demonstrations.',
      professionalEvidence: [{ kind: 'PROJECT', url: 'https://example.test/catalog-demo', description: 'Development acceptance scenario, not human validation.' }],
    }, 201);
    await ok(admin, `/auth/admin/creator/applications/${application.request?.id || application.id}/approve`, 'PUT', {});
    expect((await ok(owner, '/auth/creator/application/me')).eligibility).toMatchObject({
      eligible: true, credentialStatus: 'ACTIVE', role: 'CREATOR',
    });
    const categories = await ok(owner, '/course/api/categories');
    expect(categories.length).toBeGreaterThan(0);
    const categoryId = categories.find((item: { name: string }) => /typescript|backend|web/i.test(item.name))?.id || categories[0].id;

    await page.goto('/login?returnTo=%2Fcreator%2Fstudio%2Fskills');
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL(url => url.pathname === '/creator/apply' || url.pathname.startsWith('/creator/studio'));
    if (new URL(page.url()).pathname === '/creator/apply') {
      await page.getByRole('button', { name: 'Vào Creator Studio', exact: true }).click();
      await page.waitForURL(url => url.pathname.startsWith('/creator/studio'));
    }

    const samples = [
      {
        kind: 'SKILL', topic: 'Skill HTTP căn bản', lesson: 'Phân biệt GET và POST',
        outcome: 'Phân biệt mục đích của GET và POST trong một API.',
        content: 'GET dùng để đọc tài nguyên, ví dụ GET /books. POST dùng để tạo tài nguyên hoặc gửi một lệnh, ví dụ POST /books với dữ liệu JSON. Không dùng GET để thay đổi dữ liệu. Hãy thử viết một request GET để liệt kê sách và một request POST để tạo sách mới. So sánh URL, method và request body của hai request. Đây là bài học văn bản mẫu dùng cho kiểm thử development.',
      },
      {
        kind: 'COURSE', topic: 'Khóa học Git nhập môn', lesson: 'Tạo commit đầu tiên',
        outcome: 'Mô tả quy trình tạo commit đầu tiên trong Git.',
        content: 'Trong một thư mục thử nghiệm, chạy git init để khởi tạo repository. Tạo README.md, sau đó dùng git status để xem trạng thái. Chạy git add README.md để đưa tệp vào staging, rồi git commit -m "Add README" để lưu snapshot. Dùng git log --oneline kiểm tra commit. Không thêm mật khẩu hoặc tệp .env vào repository. Đây là nội dung mẫu development, không thay đổi repository của người học.',
      },
      {
        kind: 'COURSE', topic: 'Khóa học Backend ghép Skill HTTP', lesson: 'Thiết kế endpoint cho danh sách sách',
        outcome: 'Kết hợp HTTP methods và thiết kế endpoint cho một API sách.',
        content: 'Thiết kế GET /books để trả về danh sách sách dưới dạng JSON và POST /books để tạo sách. Kiểm tra title có nội dung trước khi chấp nhận request. Trả về 201 khi tạo thành công và 400 nếu dữ liệu đầu vào không hợp lệ. Kết hợp bài học HTTP được ghép trong khóa học để giải thích vì sao hai endpoint có method khác nhau. Đây là bài thực hành văn bản mẫu development.',
      },
    ];

    for (const [index, sample] of samples.entries()) {
      await test.step(`Create and publish ${sample.topic}`, async () => {
        await respectGatewayBudget();
        const title = `${marker} · ${sample.topic}`;
        const description = `Nội dung mẫu development: ${sample.topic}. Miễn phí, tự học, phục vụ nghiệm thu tạo và xuất bản Creator.`;
        const base = sample.kind === 'SKILL' ? '/creator/studio/skills' : '/creator/studio/courses';
        await page.goto(`${base}/create`);
        if (sample.kind === 'SKILL') {
          await page.locator('#creator-skill-title').fill(title);
          await page.locator('#creator-skill-summary').fill(description);
          await page.getByRole('button', { name: 'Tạo Skill và mở Studio', exact: true }).click();
        } else {
          await page.getByRole('radio', { name: 'Khóa học nhiều bài', exact: true }).check();
          await page.locator('#creator-topic').fill(title);
          await page.locator('#creator-summary').fill(description);
          await page.getByRole('button', { name: 'Tạo khóa học nhiều bài', exact: true }).click();
        }
        await page.waitForURL(url => url.pathname.startsWith(`${base}/`) && !url.pathname.endsWith('/create'));
        const id = new URL(page.url()).pathname.split('/').at(-1)!;
        const initial = await read(id);
        resources.push({ id, title, slug: initial.slug, kind: sample.kind });
        expect(initial.creatorResourceKind).toBe(sample.kind);
        expect((await call(undefined, `/course/api/courses/${initial.slug}`)).status()).toBe(404);
        await page.locator('#course-category').selectOption(categoryId);
        await page.locator('#course-language').selectOption('vi');
        await saveButton('Lưu thông tin cơ bản');
        await page.goto(`${base}/${id}?step=2`);
        await page.locator('#course-thumbnail-url').fill('http://localhost:3000/nexedu-logo.svg');
        await saveButton('Lưu chi tiết');
        await page.goto(`${base}/${id}?step=3`);
        if (index === 2) {
          await page.getByRole('combobox', { name: 'Chọn Skill để ghép vào Course' }).selectOption(resources[0].id);
          await page.getByRole('button', { name: 'Thêm snapshot', exact: true }).click();
          await expect(page.getByRole('list', { name: 'Skill đã ghép trong Course' })).toContainText(resources[0].title);
          await expect(page.getByRole('button', { name: 'Đã dùng đúng bản này', exact: true })).toBeDisabled();
        }
        await page.getByPlaceholder('Tên chương (hệ thống tự đánh số Chương 1, 2...)').fill('Nội dung mẫu thực hành');
        await page.getByRole('button', { name: 'Thêm chương', exact: true }).click();
        await expect(page.getByText('Nội dung mẫu thực hành', { exact: true })).toBeVisible();
        const lessonInput = page.getByPlaceholder('Tên bài học mới').last();
        await lessonInput.fill(sample.lesson);
        await page.getByRole('button', { name: 'Thêm bài', exact: true }).last().click();
        await expect(page.getByText(sample.lesson, { exact: true })).toBeVisible();
        await page.goto(`${base}/${id}?step=4`);
        const content = page.getByPlaceholder('Nhập nội dung/mô tả (không bắt buộc)').last();
        await content.fill(sample.content);
        await page.getByRole('button', { name: 'Lưu mô tả', exact: true }).last().click();
        await expect(page.getByRole('main').getByText(`Đã lưu mô tả cho "${sample.lesson}".`, { exact: true })).toBeVisible();
        await respectGatewayBudget();
        await page.goto(`${base}/${id}?step=5`);
        await page.locator('#course-outcomes').fill(sample.outcome);
        await page.locator('#target-learners').fill('Người mới bắt đầu học phát triển web.');
        await page.locator('#course-workload').fill('Khoảng 20 phút đọc và 10 phút thực hành tự chọn.');
        await page.locator('#guided-learning-minutes').fill('20');
        await page.locator('#optional-practice-minutes').fill('10');
        await page.locator('#completion-summary').fill('Đọc toàn bộ bài học và tự xác nhận đã hoàn thành; không cấp bằng chứng đánh giá năng lực.');
        await page.locator('#accessibility-summary').fill('Bài học văn bản có thể đọc bằng trình đọc màn hình.');
        await page.locator('#instructor-relevance-statement').fill('Tài khoản development dùng để kiểm thử kỹ thuật, không phải minh chứng chuyên môn từ người thật.');
        await page.getByRole('checkbox', { name: sample.lesson, exact: true }).check();
        if (index === 2) await page.getByRole('checkbox', { name: samples[0].lesson, exact: true }).check();
        await saveButton('Lưu bản nháp cam kết và mapping');
        await page.getByRole('button', { name: 'Kiểm tra readiness theo Publisher', exact: true }).click();
        await expect(page.getByText('Publisher xác nhận đã sẵn sàng', { exact: true })).toBeVisible();
        await page.getByRole('button', { name: sample.kind === 'SKILL' ? 'Xuất bản Skill' : 'Xuất bản khóa học', exact: true }).click();
        await page.getByRole('button', { name: 'Xuất bản ngay', exact: true }).click();
        await expect(page.getByText('Đang công khai', { exact: true })).toBeVisible();
        const published = await read(id);
        expect(published.status).toBe('PUBLISHED');
        expect(published.activeVersionId).toBeTruthy();
        expect(Number(published.price)).toBe(0);
        console.log(`Published ${sample.kind}: ${title}`);
        if (index === 2) {
          const skill = await read(resources[0].id);
          const composition = published.creatorComposition || published.authoringDraft?.creatorComposition;
          expect(composition.imports).toHaveLength(1);
          expect(composition.imports[0]).toMatchObject({ sourceSkillId: skill.id, sourceVersionId: skill.activeVersionId });
          expect(composition.imports[0].targetLessonKeys).toHaveLength(1);
          const curriculum = await ok(owner, `/course/api/courses/${id}/curriculum`);
          expect(curriculum.chapters.flatMap((chapter: { lessons: Array<{ content: string }> }) => chapter.lessons).map((lesson: { content: string }) => lesson.content)).toContain(samples[0].content);
        }
      });
    }

    const guest = await browser.newContext({ baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000' });
    try {
      const catalog = await guest.newPage();
      catalog.on('pageerror', error => browserErrors.push(error.message));
      expect(await guest.cookies()).toHaveLength(0);
      await catalog.goto(`/courses?q=${encodeURIComponent(marker)}`);
      for (const resource of resources) {
        await expect(catalog.locator(`a[href^="/courses/${resource.slug}"]`).first()).toContainText(resource.title);
        const publicResponse = await call(undefined, `/course/api/courses/${resource.slug}`);
        expect(publicResponse.status()).toBe(200);
        expect((await publicResponse.json()).success).toBe(true);
      }
      for (const [index, resource] of resources.entries()) {
        await catalog.goto(`/courses/${resource.slug}`);
        await expect(catalog.getByRole('heading', { name: resource.title, exact: true })).toBeVisible();
        await expect(catalog.getByText(samples[index].lesson, { exact: true }).first()).toBeVisible();
        if (index === 2) await expect(catalog.getByText(samples[0].lesson, { exact: true }).first()).toBeVisible();
      }
      await catalog.setViewportSize({ width: 390, height: 844 });
      await catalog.goto(`/courses?q=${encodeURIComponent(marker)}`);
      for (const resource of resources) await expect(catalog.locator(`a[href^="/courses/${resource.slug}"]`).first()).toBeVisible();
      expect(await catalog.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      expect((await guest.cookies()).some(cookie => cookie.name === 'accessToken')).toBe(false);
    } finally { await guest.close(); }
    expect((await ok(owner, '/auth/creator/application/me')).eligibility).toMatchObject({ role: 'CREATOR', credentialStatus: 'ACTIVE' });
    expect(browserErrors).toEqual([]);
    succeeded = true;
    if (process.env.E2E_KEEP_CREATOR_DEMOS === 'true') console.log(JSON.stringify({ catalog: `/courses?q=${encodeURIComponent(marker)}`, resources: resources.map(resource => ({ title: resource.title, url: `/courses/${resource.slug}` })) }));
  } finally {
    // Successful demos remain public only for an explicitly requested acceptance run.
    if (!succeeded || process.env.E2E_KEEP_CREATOR_DEMOS !== 'true') {
      if (admin) for (const resource of resources) expect.soft((await call(admin, `/course/api/admin/courses/${resource.id}/status`, 'PATCH', {
        status: 'ARCHIVED', reason: 'Clean up task-owned public catalog acceptance scenario.', commandId: randomUUID(),
      })).status()).toBe(200);
      if (admin && userId) expect.soft((await call(admin, `/auth/admin/users/${userId}/status`, 'PATCH', {
        status: 'BANNED', reason: 'Disable task-owned catalog acceptance identity.', commandId: randomUUID(), idempotencyKey: randomUUID(),
      })).status()).toBe(200);
    }
    for (const token of sessions) await call(token, '/auth/logout', 'POST');
    await client.dispose();
  }
});
import { createDevelopmentSession } from '../../../scripts/lib/development-identities.cjs';
