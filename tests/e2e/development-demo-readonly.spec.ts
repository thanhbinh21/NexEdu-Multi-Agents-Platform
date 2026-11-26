import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

const receiptPath = resolve(process.cwd(), 'tmp/uat-development-demo/receipt.json');
const hasReceipt = existsSync(receiptPath);
const studentEmail = process.env.E2E_STUDENT_FREE_EMAIL || 'learner@nexedu.test';
const password = process.env.E2E_PASSWORD!;

type DemoReceipt = {
  freeCourse: { courseId: string; slug: string; lessonId: string; phase: string; versionId: string };
  myRoadmap: { planId: string; title: string; phase: string };
  premiumCourse: { courseId: string; slug: string; lessonId: string; phase: string; versionId: string };
};

function readReceipt(): DemoReceipt {
  return JSON.parse(readFileSync(receiptPath, 'utf8')) as DemoReceipt;
}

async function loginAsFreeStudent(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(studentEmail);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL('**/dashboard', { timeout: 60_000 });
}

test('development learner profile shows the signed-in identity and avatar', async ({ page }) => {
  test.setTimeout(90_000);
  test.skip(!hasReceipt, 'Development demo receipt is unavailable.');
  const receipt = readReceipt();
  await loginAsFreeStudent(page);
  await page.goto(`/courses/${receipt.freeCourse.slug}`);

  const accountName = await page.getByRole('button', { name: 'Mở menu tài khoản' }).textContent();
  expect(accountName?.trim()).toBeTruthy();
  const navbarAvatar = page.getByRole('button', { name: 'Mở menu tài khoản' }).locator('img');
  await expect(navbarAvatar).toHaveAttribute('src', /\/demo\/avatars\/learner\.svg$/);
  await expect.poll(() => navbarAvatar.evaluate((image) => {
    const element = image as HTMLImageElement;
    return element.complete && element.naturalWidth > 0;
  })).toBe(true);
  await page.goto('/profile');

  const accountNameField = page.getByLabel('Họ và tên', { exact: true });
  await expect(accountNameField).toHaveValue(accountName!.trim());
  const profileAvatar = page.getByRole('main').getByRole('img', { name: accountName!.trim(), exact: true });
  await expect(profileAvatar).toBeVisible();
  await expect.poll(() => profileAvatar.evaluate((image) => {
    const element = image as HTMLImageElement;
    return element.complete && element.naturalWidth > 0;
  })).toBe(true);
});

test('development learner opens the saved My Roadmap', async ({ page }) => {
  test.setTimeout(90_000);
  test.skip(!hasReceipt, 'Development demo receipt is unavailable.');
  const receipt = readReceipt();
  expect(receipt.myRoadmap.phase).toBe('CREATED');
  await loginAsFreeStudent(page);
  await page.goto(`/my-roadmaps/${receipt.myRoadmap.planId}`);

  await expect(page.getByRole('heading', { name: receipt.myRoadmap.title, exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Tùy chỉnh lộ trình', exact: true }).click();
  await expect(page).toHaveURL(new RegExp(`/my-roadmaps/${receipt.myRoadmap.planId}\\?edit=1$`));
  await expect(page.getByLabel('Tên lộ trình', { exact: true })).toHaveValue(receipt.myRoadmap.title);
  await expect(page.getByRole('main')).toContainText(receipt.myRoadmap.title);
});

test('enrolled learner opens the Free reading lesson without changing progress', async ({ page }) => {
  test.setTimeout(90_000);
  test.skip(!hasReceipt, 'Development demo receipt is unavailable.');
  const receipt = readReceipt();
  expect(receipt.freeCourse.phase).toBe('PUBLISHED');
  await loginAsFreeStudent(page);
  await page.goto(`/courses/${receipt.freeCourse.slug}`);

  await expect(page.getByText('Đã ghi danh', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Vào học ngay', exact: true }).click();
  await page.waitForURL(`**/learn/${receipt.freeCourse.courseId}/lesson/${receipt.freeCourse.lessonId}`, { timeout: 60_000 });
  await expect(page.getByRole('main').getByText(/Mỗi request bắt đầu từ một ý định/)).toBeVisible();
  await expect(page.getByRole('button', { name: /^(Xong|Đã xong)$/ })).toBeVisible();

  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    await expect(page.getByRole('main').getByText(/Mỗi request bắt đầu từ một ý định/)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const scan = await new AxeBuilder({ page }).include('main').withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
    expect(scan.violations.filter((item) => item.impact === 'critical' || item.impact === 'serious').map((item) => item.id)).toEqual([]);
  }
});

test('Premium course stays gated for Guest and the Free development learner', async ({ page }) => {
  test.skip(!hasReceipt, 'Development demo receipt is unavailable.');
  test.setTimeout(150_000);
  const receipt = readReceipt();
  expect(receipt.premiumCourse.phase).toBe('PUBLISHED');
  const protectedLesson = `/learn/${receipt.premiumCourse.courseId}/lesson/${receipt.premiumCourse.lessonId}`;

  await page.goto(`/courses/${receipt.premiumCourse.slug}`);
  await expect(page.getByRole('button', { name: /Mua khóa học.*149\.000đ/ })).toBeVisible();
  await expect(page.locator('svg.lucide-lock')).toHaveCount(1);
  await page.goto(protectedLesson);
  await page.waitForURL((url) => url.pathname === '/login', { timeout: 60_000 });
  expect(new URL(page.url()).searchParams.get('returnTo')).toBe(protectedLesson);

  await page.getByLabel('Email', { exact: true }).fill(studentEmail);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL((url) => url.pathname === protectedLesson, { timeout: 60_000 });
  await expect(page.getByText(/Xem giá và trạng thái đơn tại trang khóa học/)).toBeVisible();
  await expect(page.getByRole('link', { name: 'Xem giá và tiếp tục thanh toán', exact: true })).toBeVisible();
});
