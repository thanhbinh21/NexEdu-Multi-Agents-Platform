import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { readFileSync } from 'node:fs';

// Run with E2E_SKIP_SEED=true. These journeys never reset or reseed history.
test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('A11/A18 legacy Q&A, certificate and enrollment pins remain readable', async ({ request }) => {
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  const login = await request.post(`${gateway}/auth/login`, { data: {
    email: process.env.E2E_STUDENT_FREE_EMAIL, password: process.env.E2E_PASSWORD,
  } });
  expect(login.status()).toBe(200);
  const headers = { Authorization: `Bearer ${(await login.json()).data.accessToken}` };
  const question = await request.get(`${gateway}/learning/api/qa/nexedu-canonical-question-open`, { headers });
  expect(question.status()).toBe(200);
  expect((await question.json()).data.id).toBe('nexedu-canonical-question-open');
  const certificates = await request.get(`${gateway}/learning/api/certificates`, { headers });
  expect(certificates.status()).toBe(200);
  const rows = (await certificates.json()).data;
  expect(rows.find((row: any) => row.certificateNumber === 'CERT-2026-15F01356').status).toBe('ISSUED');
  expect(rows.find((row: any) => row.certificateNumber === 'CERT-2026-498FD26C').status).toBe('REVOKED');
  const enrolled = await request.get(`${gateway}/learning/api/my-enrollments`, { headers });
  expect(enrolled.status()).toBe(200);
  expect((await enrolled.json()).data.some((row: any) => row.courseVersionId)).toBe(true);
});

test('A01/A19 public Home presents learning before Creator on narrow screens', async ({ page }) => {
  test.setTimeout(90_000);
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/', { waitUntil: 'domcontentloaded' });
    await expect(page).toHaveTitle(/NEXT Edu/);
    await expect(page.getByRole('heading', { name: 'Học theo lộ trình NEXT Edu', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Học kinh nghiệm thực tế từ Creator', exact: true })).toBeVisible();
    const headings = await page.locator('main h1, main h2').allTextContents();
    expect(headings.indexOf('Lộ trình học theo chủ đề')).toBeLessThan(headings.indexOf('Học kinh nghiệm thực tế từ Creator'));
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    const scan = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(scan.violations.filter(item => item.impact === 'critical' || item.impact === 'serious').map(item => item.id)).toEqual([]);
  }
});

test('A07/A08/A15/A19 published modules, interview filters and retry remain usable', async ({ page, request }) => {
  test.setTimeout(120_000);
  const manifest = JSON.parse(readFileSync('scripts/fixtures/nextedu-simplification-local.json', 'utf8'));
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  const interview = manifest.catalogs.interview;
  const response = await request.get(`${gateway}/course/api/public/learning-paths/${interview.key}?version=${interview.version}`);
  expect(response.status()).toBe(200);
  const path = (await response.json()).data;
  expect(path.version.id).toBe(interview.versionId);
  expect(path.version.selection).toMatchObject({ mode: 'INTERVIEW', roleKey: 'java-backend' });
  const refs = path.version.sections.flatMap((section: any) => section.modules).flatMap((module: any) => module.references);
  const unitId = refs.find((ref: any) => Object.values(manifest.javaPack.unitIds).includes(ref.unitId)).unitId;
  const unitResponse = await request.get(`${gateway}/course/api/public/learning-units/${unitId}`);
  expect(unitResponse.status()).toBe(200);
  const unit = (await unitResponse.json()).data;
  expect(unit.studyGuide.coreIdeas.length).toBeGreaterThanOrEqual(4);
  expect(unit.studyGuide.coreIdeas.length).toBeLessThanOrEqual(7);
  expect(unit.practiceItems.length).toBeGreaterThanOrEqual(5);
  expect(unit.practiceItems.length).toBeLessThanOrEqual(10);
  expect(unit.sourceReferences.every((source: any) => source.owner && source.version && source.locator)).toBe(true);
  await page.goto(`/learning-packs/${interview.key}?catalogVersion=${interview.version}&mode=INTERVIEW&role=java-backend`);
  await page.locator(`a[href^="/learn/unit/${unitId}"]`).first().click();
  await page.waitForURL(url => url.pathname === `/learn/unit/${unitId}`);
  expect(new URL(new URL(page.url()).searchParams.get('returnTo')!, 'http://localhost').searchParams.get('role')).toBe('java-backend');
  await expect(page.getByRole('heading', { name: 'Ý chính cần nhớ', exact: true })).toBeVisible();
  const quiz = page.locator('fieldset').first();
  await quiz.getByRole('radio').first().check();
  await page.getByRole('button', { name: 'Kiểm tra đáp án', exact: true }).first().click();
  await expect(page.getByText('Đáp án:', { exact: true }).first()).toBeVisible();
  const outbound: string[] = [];
  page.on('request', req => { if (/openai|anthropic|generate|rag/i.test(req.url())) outbound.push(req.url()); });
  await page.getByRole('button', { name: 'Sao chép prompt 1', exact: true }).click();
  await expect(page.locator('main [role="status"]').filter({ hasText: /sao chép/i }).last()).toBeVisible();
  expect(outbound).toEqual([]);
  await page.goto('/search?q=Java%20backend&mode=INTERVIEW&role=java-backend');
  await expect(page.getByLabel('Vai trò phỏng vấn')).toHaveValue('java-backend');
  await expect(page.getByRole('heading', { name: 'Lộ trình và mô-đun', exact: true })).toBeVisible();
  await expect(page.locator(`a[href*="${interview.key}"]`).first()).toBeVisible();
  await page.goto('/learning-packs/not-a-published-path?catalogVersion=999&mode=KNOWLEDGE&topic=java');
  await expect(page.getByRole('button', { name: /thử lại|tải lại/i }).first()).toBeVisible();
});

test('A02/A07 guest module retains mode, topic and version through login and history navigation', async ({ page }) => {
  test.setTimeout(90_000);
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  const result = await page.request.get(`${gateway}/course/api/public/learning-paths/java-foundations`);
  expect(result.status()).toBe(200);
  const path = (await result.json()).data;
  const reference = path.version.sections.flatMap((section: any) => section.modules).flatMap((module: any) => module.references)[0];
  expect(reference?.unitId).toBeTruthy();
  const focus = 'Ôn API/Auth và retry';
  const context = `/learning-packs/java-foundations?catalogVersion=${path.version.version}&mode=KNOWLEDGE&topic=java&focus=${encodeURIComponent(focus)}`;
  const unitHref = `/learn/unit/${reference.unitId}?returnTo=${encodeURIComponent(context)}`;
  await page.goto(unitHref);
  await expect(page.getByRole('heading', { name: 'Prompt để tự học sâu với ChatGPT', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Nguồn để học sâu', exact: true })).toBeVisible();
  const loginLink = page.locator('main a[href^="/login?"]').first();
  const loginHref = await loginLink.getAttribute('href');
  const unitIntent = new URL(loginHref!, 'http://localhost').searchParams.get('returnTo');
  expect(new URL(unitIntent!, 'http://localhost').searchParams.get('returnTo')).toBe(context);
  await loginLink.click();
  await page.getByLabel('Email', { exact: true }).fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL(url => url.pathname === `/learn/unit/${reference.unitId}`, { timeout: 60_000 });
  expect(new URL(page.url()).searchParams.get('returnTo')).toBe(context);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Nguồn để học sâu', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Quay lại nội dung trước', exact: true }).click();
  await page.waitForURL(url => url.pathname === '/learning-packs/java-foundations');
  expect(new URL(page.url()).searchParams.get('mode')).toBe('KNOWLEDGE');
  expect(new URL(page.url()).searchParams.get('topic')).toBe('java');
  expect(new URL(page.url()).searchParams.get('focus')).toBe(focus);
  await page.goBack();
  await expect(page.getByRole('heading', { name: 'Nguồn để học sâu', exact: true })).toBeVisible();
  expect(new URL(page.url()).searchParams.get('returnTo')).toBe(context);
  await page.goForward();
  await page.waitForURL(url => url.pathname === '/learning-packs/java-foundations');
  expect(new URL(page.url()).searchParams.get('catalogVersion')).toBe(String(path.version.version));
});
