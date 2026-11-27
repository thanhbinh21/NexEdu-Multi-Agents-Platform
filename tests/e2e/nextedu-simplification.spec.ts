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
    await expect(page).toHaveTitle(/NEXEDU/);
    await expect(page.getByRole('heading', { name: 'Học theo lộ trình NEXEDU', exact: true })).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Học kinh nghiệm thực tế từ Creator', exact: true })).toBeVisible();
    const headings = await page.locator('main h1, main h2').allTextContents();
    expect(headings.indexOf('Lộ trình học theo chủ đề')).toBeLessThan(headings.indexOf('Học kinh nghiệm thực tế từ Creator'));
    expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
    const scan = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(scan.violations.filter(item => item.impact === 'critical' || item.impact === 'serious').map(item => item.id)).toEqual([]);
  }
});
