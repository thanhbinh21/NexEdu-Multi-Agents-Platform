import { randomUUID } from 'node:crypto';
import { expect, test, type Locator } from '@playwright/test';
import { resolveDevelopmentIdentities } from '../../../scripts/lib/development-identities.cjs';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('canonical Creator creates, edits, validates, and reorders Content practices in the 5-step wizard', async ({ page }) => {
  test.setTimeout(300_000);

  const creator = resolveDevelopmentIdentities().find(identity => identity.id === 'nexedu-canonical-creator');
  expect(creator?.email).toBeTruthy();
  expect(process.env.E2E_PASSWORD).toBeTruthy();

  const gateway = process.env.GATEWAY_URL || process.env.KONG_BASE_URL || 'http://localhost:8000';
  const title = `Creator Content editor ${randomUUID()}`;
  const editedTitle = `${title} edited`;
  const description = 'A technical article for checking 5-step Content authoring, practice validation, and persistence.';
  const body = 'Safe retries use a stable idempotency key, inspect the original outcome, and avoid repeating a write when the first result is uncertain.';
  const revisedBody = `${body}\n\nThe final check confirms that the edited article survives a reload.`;
  const fixtureTitles = new Set([title, editedTitle]);
  let courseId: string | undefined;

  async function ownerHeaders() {
    const token = (await page.context().cookies()).find(cookie => cookie.name === 'accessToken')?.value;
    expect(token).toBeTruthy();
    return { Authorization: `Bearer ${token}` };
  }

  async function practiceFields(index: number, name: string) {
    const card = page.locator('#content-practices article').nth(index);
    await card.getByLabel('Tên bài thực hành *', { exact: true }).fill(name);
    await card.getByLabel('Đề bài *', { exact: true }).fill(`${name}: complete the task and explain the result.`);
    await card.getByLabel('Tiêu chí hoàn thành (không bắt buộc)', { exact: true }).fill('Code run');
    return card;
  }

  async function goToStep(stepLabel: string) {
    await page.getByRole('navigation', { name: 'Các bước tạo Content' }).getByRole('button', { name: new RegExp(stepLabel) }).click();
  }

  try {
    const createPath = '/creator/studio/contents/create';
    await page.goto(`/login?returnTo=${encodeURIComponent(createPath)}`, { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Email', { exact: true }).fill(creator!.email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await expect(page).not.toHaveURL(/\/login(?:\?|$)/, { timeout: 30_000 });
    await page.goto(createPath, { waitUntil: 'domcontentloaded' });

    await expect(page.getByRole('heading', { name: 'Tạo Content', exact: true })).toBeVisible();
    await expect(page.getByRole('navigation', { name: 'Các bước tạo Content' }).getByRole('button')).toHaveCount(5);
    await expect(page.getByLabel(/Danh mục/)).toHaveCount(0);

    // Step 1 validation before advancing
    await page.getByRole('button', { name: 'Tiếp theo', exact: true }).click();
    await expect(page.locator('#content-title-error')).toBeVisible();
    await expect(page.locator('#content-description-error')).toBeVisible();
    await expect(page.locator('#content-basics')).toBeVisible();

    await page.locator('#content-title').fill(title);
    await page.locator('#content-description').fill(description);
    await page.getByRole('button', { name: 'Tiếp theo', exact: true }).click();

    // Step 2 validation + ARTICLE text entry
    await expect(page.locator('#content-main')).toBeVisible();
    await page.getByRole('radio', { name: 'Bài đọc', exact: true }).check();
    await page.getByRole('button', { name: 'Tiếp theo', exact: true }).click();
    await expect(page.locator('#content-body-error')).toBeVisible();

    await page.locator('#content-body').fill(body);
    await page.getByRole('button', { name: 'Tiếp theo', exact: true }).click();

    // Step 3 (optional PDF) -> Step 4 (Practices)
    await expect(page.locator('#content-attachments')).toBeVisible();
    await page.getByRole('button', { name: 'Tiếp theo', exact: true }).click();
    await expect(page.locator('#content-practices')).toBeVisible();

    await page.getByRole('button', { name: 'Thêm bài thực hành', exact: true }).click();
    const firstCard = page.locator('#content-practices article').nth(0);
    await expect(firstCard.getByRole('button', { name: /Bài thực hành 1/ })).toBeVisible();
    await firstCard.getByRole('button', { name: 'Lưu bài thực hành', exact: true }).click();
    await expect(firstCard.getByRole('alert').filter({ hasText: 'Tên bài thực hành cần từ 3 đến 200 ký tự.' })).toBeVisible();
    await expect(firstCard.getByRole('button', { name: /Bài thực hành 1/ })).toContainText('Chưa lưu');

    await practiceFields(0, 'Validate bounded retry behavior');
    await firstCard.getByRole('button', { name: 'Lưu bài thực hành', exact: true }).click();
    await expect(firstCard.getByRole('button', { name: /Bài thực hành 1/ })).toContainText('Đã lưu', { timeout: 30_000 });
    await expect(firstCard.getByLabel('Tên bài thực hành *', { exact: true })).toHaveCount(0);

    await page.getByRole('button', { name: 'Thêm bài thực hành', exact: true }).click();
    const secondCard = await practiceFields(1, 'Reconcile an uncertain write');
    await expect(secondCard.getByRole('button', { name: /Bài thực hành 2/ })).toBeVisible();
    await secondCard.getByRole('button', { name: 'Lưu bài thực hành', exact: true }).click();
    await expect(secondCard.getByRole('button', { name: /Bài thực hành 2/ })).toContainText('Đã lưu', { timeout: 30_000 });
    await expect(secondCard.getByLabel('Tên bài thực hành *', { exact: true })).toHaveCount(0);

    await page.locator('#content-practices').getByRole('button', { name: 'Xóa bài thực hành 1', exact: true }).click();
    await expect(page.locator('#content-practices article')).toHaveCount(1);
    await expect(page.locator('#content-practices article').first().getByRole('button', { name: /Bài thực hành 1/ })).toContainText('Đã lưu');

    await page.getByRole('button', { name: 'Thêm bài thực hành', exact: true }).click();
    const pendingCard = await practiceFields(1, 'Inspect a retried request');
    await expect(pendingCard.getByRole('button', { name: /Bài thực hành 2/ })).toBeVisible();
    await pendingCard.getByLabel('Tiêu chí hoàn thành (không bắt buộc)', { exact: true }).clear();
    await page.getByRole('button', { name: 'Lưu hoàn tất', exact: true }).first().click();
    await expect(page.locator('#content-practice-error')).toContainText('Bài thực hành 2 chưa lưu.');
    await expect(page).toHaveURL(/\/creator\/studio\/contents\/[0-9a-f-]{36}\?step=4$/i);

    await pendingCard.getByRole('button', { name: 'Lưu bài thực hành', exact: true }).click();
    await expect(pendingCard.getByRole('button', { name: /Bài thực hành 2/ })).toContainText('Đã lưu', { timeout: 30_000 });

    // Step 5 (Transcript / Script for Article shows N/A notice) & finish
    await page.getByRole('button', { name: 'Tiếp theo', exact: true }).click();
    await expect(page.locator('#content-transcript')).toContainText('chỉ áp dụng cho Content dạng Video');

    await page.getByRole('button', { name: 'Lưu hoàn tất', exact: true }).first().click();
    await expect(page).toHaveURL(/\/creator\/studio\/contents$/, { timeout: 30_000 });
    await expect(page.getByRole('status', { name: 'Thông báo' }).getByText('Đã lưu Content thành công.')).toBeVisible();

    const row = page.getByRole('row').filter({ hasText: title });
    await expect(row).toHaveCount(1);
    const studioHref = await row.getByRole('link', { name: 'Mở Studio', exact: true }).getAttribute('href');
    expect(studioHref).toBeTruthy();
    courseId = new URL(studioHref!, page.url()).pathname.split('/').at(-1);
    expect(courseId).toMatch(/^[0-9a-f-]{36}$/i);

    const headers = await ownerHeaders();
    const savedResponse = await page.request.get(`${gateway}/course/api/instructor/courses/${courseId}`, { headers });
    expect(savedResponse.status()).toBe(200);
    const savedEnvelope = await savedResponse.json();
    expect(savedEnvelope.success).toBe(true);
    expect(savedEnvelope.data).toMatchObject({
      id: courseId,
      title,
      creatorResourceKind: 'CONTENT',
      categoryId: null,
      authoringDraft: { creatorContentFormat: 'ARTICLE' },
    });
    expect(savedEnvelope.data.authoringDraft.creatorContentDocument.practice.map((practice: { title: string }) => practice.title))
      .toEqual(['Reconcile an uncertain write', 'Inspect a retried request']);
    expect(savedEnvelope.data.authoringDraft.creatorContentDocument.practice).toMatchObject([
      { successCriteria: ['Code run'] }, { successCriteria: [] },
    ]);

    await row.getByRole('link', { name: 'Mở Studio', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Biên tập Content', exact: true })).toBeVisible();
    await expect(page.locator('#content-title')).toHaveValue(title);

    await goToStep('Nội dung chính');
    await expect(page.locator('#content-body')).toHaveValue(body);

    await goToStep('Bài thực hành');
    await expect(page.locator('#content-practices article')).toHaveCount(2);
    await expect(page.locator('#content-practices article').nth(0).getByRole('button', { name: /Bài thực hành 1/ })).toContainText('Đã lưu');

    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#content-practices article')).toHaveCount(2);
    await goToStep('Thông tin cơ bản');
    await expect(page.locator('#content-title')).toHaveValue(title);

    await page.locator('#content-title').fill(editedTitle);
    await goToStep('Nội dung chính');
    await expect(page.locator('#content-body')).toHaveValue(body);
    await page.locator('#content-body').fill(revisedBody);

    await page.getByRole('button', { name: 'Lưu hoàn tất', exact: true }).first().click();
    await expect(page).toHaveURL(/\/creator\/studio\/contents$/, { timeout: 30_000 });
    await expect(page.getByRole('status', { name: 'Thông báo' }).getByText('Đã lưu Content thành công.')).toBeVisible();

    const editedRow = page.getByRole('row').filter({ hasText: editedTitle });
    await expect(editedRow).toHaveCount(1);
    await editedRow.getByRole('link', { name: 'Mở Studio', exact: true }).click();
    await expect(page.locator('#content-title')).toHaveValue(editedTitle);
    await expect(page.locator('#content-description')).toHaveValue(description);

    await goToStep('Nội dung chính');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await expect(page.locator('#content-body')).toHaveValue(revisedBody);
    await goToStep('Bài thực hành');
    await expect(page.locator('#content-practices article')).toHaveCount(2);
  } finally {
    const headers = await ownerHeaders().catch(() => undefined);
    if (headers) {
      if (!courseId) {
        const listed = await page.request.get(`${gateway}/course/api/instructor/courses`, { headers });
        if (listed.ok()) {
          const envelope = await listed.json();
          const fixture = (envelope.data as Array<{ id: string; title: string; creatorResourceKind?: string }>)
            .find(item => fixtureTitles.has(item.title) && item.creatorResourceKind === 'CONTENT');
          courseId = fixture?.id;
        }
      }

      if (courseId) {
        const owned = await page.request.get(`${gateway}/course/api/instructor/courses/${courseId}`, { headers });
        if (owned.ok()) {
          const envelope = await owned.json();
          const fixture = envelope.data as { id: string; title: string; creatorResourceKind?: string; status?: string };
          expect(fixture).toMatchObject({ id: courseId, creatorResourceKind: 'CONTENT', status: 'DRAFT' });
          expect(fixtureTitles.has(fixture.title)).toBe(true);
          const removed = await page.request.delete(`${gateway}/course/api/courses/${courseId}`, { headers });
          expect(removed.status()).toBe(200);
          console.info(`[creator-content-editor] cleaned task-owned Content draft ${courseId}`);
        }
      }
    }
  }
});
