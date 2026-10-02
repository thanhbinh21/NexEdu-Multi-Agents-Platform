import { test, expect, type Page } from '@playwright/test';

const creatorEmail = process.env.P2_ACCEPTANCE_CREATOR_EMAIL || 'p2-creator@nexedu.test';
const password = process.env.NEXEDU_P2_TEST_PASSWORD || '12345678';
const packKey = 'P2_CREATOR_PUBLIC_HTTP_RETRY';
const packTitle = 'Xử lý an toàn khi request bị timeout';
const packDescription = 'Cách phân biệt lỗi kết nối với kết quả nghiệp vụ chưa rõ, rồi quyết định có nên thử lại request hay không.';
const unitTitle = 'Timeout cho biết kết quả chưa rõ, không chứng minh thất bại';
const unitSummary = 'Timeout xác nhận client chưa nhận được phản hồi, chưa chứng minh máy chủ chưa xử lý yêu cầu. Khi kết quả chưa rõ, tra cứu trạng thái theo operation ID; chỉ gửi lại thao tác ghi khi máy chủ bảo đảm idempotency.';
const updatedSentence = 'chỉ gửi lại thao tác ghi khi máy chủ bảo đảm idempotency.';

async function login(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Email').fill(creatorEmail);
  await page.getByLabel('Mật khẩu').fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await page.waitForURL((url: URL) => url.pathname.startsWith('/instructor'), { timeout: 60_000 });
}

test('Creator updates a Course-free public contribution through a new immutable version', async ({ page }) => {
  test.setTimeout(180_000);
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];
  page.on('console', (message) => { if (message.type() === 'error') consoleErrors.push(message.text()); });
  page.on('pageerror', (error) => pageErrors.push(error.message));

  await login(page);
  await page.goto('/instructor/learning-packs');

  const drafts = page.getByRole('button', { name: /v\d+ · Bản nháp/ });
  const latestPublished = page.getByRole('button', { name: /v\d+ · Đã publish/ }).first();
  await expect.poll(async () => (await drafts.count()) + (await page.getByRole('button', { name: /v\d+ · Đã publish/ }).count()), { timeout: 30_000 })
    .toBeGreaterThan(0);
  const openingDraft = await drafts.count() > 0;
  if (openingDraft) {
    await drafts.first().click();
  } else {
    await latestPublished.click();
  }

  const summary = page.getByPlaceholder('Giải thích ý chính và điều người đọc sẽ hiểu.');
  await expect(summary).toBeVisible();
  const currentSummary = await summary.inputValue();
  if (!openingDraft && currentSummary.includes(updatedSentence)) {
    await page.goto(`/learning-packs/${encodeURIComponent(packKey)}`);
    await expect(page.getByRole('heading', { name: packTitle })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Các phần kiến thức' }).getByText(updatedSentence)).toBeVisible();
  } else {
    if (!openingDraft) {
      const resumeDraft = page.getByRole('button', { name: /Mở bản nháp v\d+/ });
      if (await resumeDraft.count() > 0) {
        await resumeDraft.click();
      } else {
        await page.getByRole('button', { name: 'Tạo version mới' }).click();
        await expect(page.getByText(/Nội dung đã được sao chép/)).toBeVisible();
      }
    }

    await page.getByLabel('Tiêu đề').fill(packTitle);
    await page.getByLabel('Mô tả').fill(packDescription);
    await page.getByPlaceholder('Ví dụ: Khi nào nên thử lại request?').fill(unitTitle);
    await summary.fill(unitSummary);
    await page.getByPlaceholder('Mô hình tư duy giúp người đọc hiểu chủ đề.').fill('Timeout để lại kết quả chưa rõ; tra cứu trạng thái trước và chỉ retry thao tác an toàn.');
    await page.getByPlaceholder('Mỗi dòng một ví dụ').fill('Lặp lại GET để tải trạng thái mới.\nPOST dùng idempotency key rồi kiểm tra giao dịch trước khi gửi lại.');
    await page.getByPlaceholder('Mỗi dòng một trường hợp không áp dụng').fill('Không gửi lại lệnh tạo đơn nếu hệ thống không chống tạo trùng.');
    await page.getByPlaceholder('Mỗi dòng một hiểu lầm').fill('Mất kết nối ở phía client không chứng minh request chưa tới server.');
    await page.getByPlaceholder('Mỗi dòng một đánh đổi').fill('Tra cứu thêm một bước nhưng tránh tạo tác dụng phụ hai lần.');
    await page.getByPlaceholder('Mỗi dòng một câu hỏi/cách kiểm tra').fill('Request có idempotent không?\nCó thể tra cứu trạng thái theo operation ID không?');
    await page.getByLabel('Tên nguồn').fill('RFC 9110: HTTP Semantics');
    await page.getByLabel('URI nguồn').fill('https://developer.mozilla.org/en-US/docs/Web/HTTP/Methods');
    await page.getByLabel('Version nguồn').fill('HTTP method semantics reviewed 2026-09-27');
    await page.getByRole('button', { name: /Tạo & lưu draft|Lưu draft/ }).click();
    await expect(page.getByText(/Đã (tạo version mới|lưu draft)/)).toBeVisible();
    await expect(page).toHaveURL(/versionId=/);

    await page.reload();
    await expect(summary).toHaveValue(unitSummary);
    await page.getByRole('button', { name: 'Xem trước public' }).click();
    await expect(page.locator('article').getByText(updatedSentence)).toBeVisible();
    await page.getByRole('button', { name: 'Preflight' }).click();
    await expect(page.getByText('Preflight: Sẵn sàng xuất bản')).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText(/không phát sinh mastery hoặc assessment evidence/i)).toBeVisible();
    await page.getByRole('button', { name: 'Xuất bản' }).click();
    await expect(page.getByText(/Đã publish goal pack/)).toBeVisible({ timeout: 30_000 });

    await page.goto(`/learning-packs/${encodeURIComponent(packKey)}`);
    await expect(page.getByRole('heading', { name: packTitle })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Các phần kiến thức' }).getByText(updatedSentence)).toBeVisible();
  }

  await page.setViewportSize({ width: 390, height: 844 });
  const dimensions = await page.evaluate(() => ({ viewport: window.innerWidth, document: document.documentElement.scrollWidth }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport + 1);
  expect(pageErrors).toEqual([]);
  expect(consoleErrors).toEqual([]);
});
