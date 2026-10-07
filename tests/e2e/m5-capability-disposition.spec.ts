import fs from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

// Normal regression path. Credentials are read locally; no login-field artifacts.
process.env.PLAYWRIGHT_NO_COPY_PROMPT = '1';
test.use({ trace: 'off', screenshot: 'off', video: 'off' });
test.describe.configure({ retries: 0 });
const fixturePath = 'scripts/fixtures/m5-v7-runtime-fixture.json';
const fixture = fs.existsSync(fixturePath) ? JSON.parse(fs.readFileSync(fixturePath, 'utf8')) : null;
const enabled = process.env.M5_COMPLETION_ACCEPTANCE === 'true';
async function login(page: Page, persona: 'CREATOR' | 'LEARNER') {
  const email = process.env[persona === 'CREATOR' ? 'E2E_INSTRUCTOR_EMAIL' : 'E2E_STUDENT_FREE_EMAIL'];
  const password = process.env.E2E_PASSWORD;
  if (!email || !password) throw Error('DEVELOPMENT_IDENTITY_MISSING');
  const response = await page.request.post('http://localhost:8000/auth/login', { data: { email, password } });
  expect(response.status()).toBe(200);
  const payload = await response.json();
  await page.context().addCookies([
    { name: 'accessToken', value: payload.data.accessToken, url: 'http://localhost:3000', httpOnly: true, sameSite: 'Lax' },
    { name: 'refreshToken', value: payload.data.refreshToken, url: 'http://localhost:3000', httpOnly: true, sameSite: 'Lax' },
  ]);
}

test('Creator selected rewrite requires consent and explicit review/apply', async ({ page }) => {
  test.skip(true, 'Historical bounded attempt rejected; selected rewrite serving SAFE-OFF. Never replay provider qualification.');
  test.setTimeout(120_000);
  const ledger = process.env.M5_ACCEPTANCE_LEDGER || 'scripts/fixtures/m5-v7-ui-corrective-runtime.jsonl';
  if (!/^scripts\/fixtures\/m5-v7-[a-z-]+\.jsonl$/.test(ledger)) throw Error('INVALID_TASK_LEDGER');
  await login(page, 'CREATOR');
  await page.goto(`/instructor/learning-packs?versionId=${fixture.versionId}`);
  await expect(page.getByRole('heading', { name: 'Hỗ trợ biên soạn từ nguồn đã duyệt' })).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Tải excerpt đã duyệt', exact: true }).click();
  await expect(page.getByText('Trường đã được Admin review: Summary', { exact: true }).first()).toBeVisible();
  const generate = page.getByRole('button', { name: 'Tạo đề xuất viết lại', exact: true });
  await expect(generate).toBeDisabled();
  await page.locator('label[for="draft-assistance-selected-field-consent"]').first().click();
  await expect(page.locator('#draft-assistance-selected-field-consent')).toBeChecked();
  await expect(generate).toBeEnabled();
  const claim = fs.openSync(ledger + '.generation-claimed', 'wx'); fs.closeSync(claim);
  const started = Date.now();
  await generate.click();
  const review = page.locator('#draft-assistance-summary-after');
  await expect(review).toBeVisible({ timeout: 45_000 });
  const proposed = await review.inputValue();
  expect(proposed.trim().length).toBeGreaterThan(0);
  await expect(page.getByText('So sánh và rà soát proposal · PROPOSED', { exact: true })).toBeVisible();
  const edited = proposed.replace(/\.$/, '') + '.';
  await review.fill(edited);
  await page.getByRole('button', { name: 'Apply to DRAFT', exact: true }).click();
  await expect(page.getByText('So sánh và rà soát proposal · APPLIED', { exact: true })).toBeVisible({ timeout: 30_000 });
  fs.appendFileSync(ledger, JSON.stringify({ observedAt: new Date().toISOString(), classification: 'TECHNICAL_DEVELOPMENT_EVIDENCE', persona: 'Creator', versionId: fixture.versionId, unitId: fixture.unitId, proposed, edited, elapsedMs: Date.now() - started, explicitConsent: true, reviewEditApply: true, publishCalled: false, humanReviewTime: 'NOT_MEASURED' }) + '\n');
});

test('Creator AI SAFE-OFF retains manual authoring', async ({ page }) => {
  test.skip(!enabled || !fixture, 'Requires owned development fixture.');
  await login(page, 'CREATOR');
  await page.goto(`/instructor/learning-packs?versionId=${fixture.versionId}`);
  await expect(page.getByText(/Tính năng hỗ trợ đang tắt/)).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('button', { name: 'Tạo đề xuất viết lại', exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Hỗ trợ biên soạn từ nguồn đã duyệt' })).toBeVisible();
});

test('Learner rejected AI retains exact Unit manual reading', async ({ page }) => {
  test.skip(!enabled || !fixture, 'Requires owned development fixture.');
  await login(page, 'LEARNER');
  await page.goto(`/learn/unit/${fixture.learnerUnitId}`);
  await expect(page.getByRole('heading', { name: 'HTTP request and response', exact: true })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText(/Trả lời AI kèm trích dẫn hiện chưa khả dụng/).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tạo câu trả lời có trích dẫn', exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: /Mental model|Mô hình tư duy/ })).toBeVisible();
});


