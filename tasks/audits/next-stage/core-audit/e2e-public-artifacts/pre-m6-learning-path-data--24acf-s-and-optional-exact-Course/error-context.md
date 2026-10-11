# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: pre-m6-learning-path-data.spec.ts >> Java path exposes usable knowledge, free quiz, sources and optional exact Course
- Location: tests\e2e\pre-m6-learning-path-data.spec.ts:7:5

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: "/learning-packs/java-backend-with-spring?catalogVersion=2"
Received: "/learning-packs/java-backend-with-spring?catalogVersion=2&mode=INTERVIEW&role=java-backend"
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - button "Open Next.js Dev Tools" [ref=e7] [cursor=pointer]
  - alert [ref=e11]: NEXT Edu | Lộ trình học công nghệ
  - status "Thông báo"
```

# Test source

```ts
  1  | import { readFileSync } from 'node:fs';
  2  | import { test, expect } from '@playwright/test';
  3  | import AxeBuilder from '@axe-core/playwright';
  4  | 
  5  | test.use({ trace: 'off', video: 'off', screenshot: 'off' });
  6  | 
  7  | test('Java path exposes usable knowledge, free quiz, sources and optional exact Course', async ({ page, request }) => {
  8  |   test.setTimeout(120_000);
  9  |   const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  10 |   const response = await request.get(`${gateway}/course/api/public/learning-paths`);
  11 |   expect(response.status()).toBe(200);
  12 |   const paths = (await response.json()).data;
  13 |   expect(paths.length).toBeGreaterThanOrEqual(10);
  14 |   for (const path of paths) expect(path.version.sections.some((section: any) => section.modules.some((module: any) => module.canStart))).toBe(true);
  15 |   const path = paths.find((item: any) => item.key === 'java-backend-with-spring');
  16 |   expect(path).toBeDefined();
  17 |   const modules = path.version.sections.flatMap((section: any) => section.modules);
  18 |   expect(modules).toHaveLength(9);
  19 |   expect(modules.every((module: any) => module.canStart)).toBe(true);
  20 |   const origin = `/learning-packs/${path.key}?catalogVersion=${path.version.version}`;
  21 |   await page.goto(origin);
  22 |   await expect(page.getByRole('heading', { level: 1 })).toHaveText('Java Backend với Spring');
  23 |   await expect(page.getByText('Kiến thức nền miễn phí.', { exact: false })).toBeVisible();
  24 |   const firstUnit = modules[0].references[0];
  25 |   await page.getByRole('link', { name: `Mở phần học ${firstUnit.unitTitle}`, exact: true }).click();
  26 |   await expect(page.getByRole('heading', { name: 'Tự kiểm tra và nhận lời giải', exact: true })).toBeVisible();
  27 |   await expect(page.locator('a[href^="https://docs.oracle.com/"]').first()).toBeVisible();
  28 |   const quiz = page.locator('fieldset').first();
  29 |   await quiz.getByRole('radio').first().check();
  30 |   await page.getByRole('button', { name: 'Kiểm tra đáp án', exact: true }).first().click();
  31 |   await expect(page.getByText('Đáp án:', { exact: true }).first()).toBeVisible();
  32 |   const learner = JSON.parse(readFileSync('scripts/fixtures/pre-m6-demo-manifest.json', 'utf8')).identities['tuan-anh'];
  33 |   await page.getByRole('link', { name: 'Đăng nhập để lưu lượt tự kiểm tra', exact: true }).click();
  34 |   await page.waitForURL((url) => url.pathname === '/login', { timeout: 10_000 });
  35 |   const continuation = new URL(page.url()).searchParams.get('returnTo')!;
  36 |   const unitContinuation = new URL(continuation, 'http://localhost');
  37 |   expect(unitContinuation.pathname).toBe(`/learn/unit/${firstUnit.unitId}`);
> 38 |   expect(unitContinuation.searchParams.get('returnTo')).toBe(origin);
     |                                                         ^ Error: expect(received).toBe(expected) // Object.is equality
  39 |   await page.getByLabel('Email', { exact: true }).fill(learner.email);
  40 |   await page.getByLabel('Mật khẩu', { exact: true }).fill(process.env.E2E_PASSWORD!);
  41 |   await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  42 |   await page.waitForURL(url => url.pathname === `/learn/unit/${firstUnit.unitId}`, { timeout: 60_000 });
  43 |   expect(new URL(page.url()).searchParams.get('returnTo')).toBe(origin);
  44 |   await page.reload();
  45 |   await expect(page.getByRole('heading', { name: 'Tự kiểm tra và nhận lời giải', exact: true })).toBeVisible({ timeout: 30_000 });
  46 |   await page.goto(origin);
  47 |   const optional = modules.flatMap((module: any) => module.optionalCourses).find((course: any) => course.availability === 'AVAILABLE' && course.access === 'FREE');
  48 |   expect(optional).toBeDefined();
  49 |   const courseLink = page.locator(`a[href*="resourceVersionId=${optional.courseVersionId}"]`).first();
  50 |   await courseLink.click();
  51 |   await page.waitForURL((url) => url.searchParams.get('resourceVersionId') === optional.courseVersionId, { timeout: 10_000 });
  52 |   expect(new URL(page.url()).searchParams.get('resourceVersionId')).toBe(optional.courseVersionId);
  53 |   await expect(page.locator('main')).toBeVisible();
  54 |   const scan = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
  55 |   expect(scan.violations.filter(item => item.impact === 'critical' || item.impact === 'serious').map(item => item.id)).toEqual([]);
  56 | });
  57 | 
```