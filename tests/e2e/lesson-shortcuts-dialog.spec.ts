import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test, type Page } from '@playwright/test';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

const studentEmail = process.env.E2E_STUDENT_FREE_EMAIL || 'learner@nexedu.test';
const password = process.env.E2E_PASSWORD!;
const receiptPath = resolve(process.cwd(), 'tmp/uat-development-demo/receipt.json');
const receipt = existsSync(receiptPath)
  ? JSON.parse(readFileSync(receiptPath, 'utf8')) as { freeCourse?: { courseId?: string; phase?: string } }
  : null;

async function loginAsFreeStudent(page: Page) {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(studentEmail);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL('**/dashboard', { timeout: 60_000 });
}

test('lesson shortcuts dialog traps focus and restores it when closed', async ({ page }) => {
  test.skip(!receipt?.freeCourse?.courseId, 'Pinned Free development-course receipt is unavailable.');
  const courseId = receipt!.freeCourse!.courseId!;
  expect(receipt!.freeCourse!.phase).toBe('PUBLISHED');
  await loginAsFreeStudent(page);

  // The course entry route resolves the pinned lesson through getLearnDataAction.
  await page.goto(`/learn/${courseId}`);
  await page.waitForURL(new RegExp(`/learn/${courseId}/lesson/[^/?]+`), { timeout: 60_000 });

  const trigger = page.getByRole('button', { name: 'Mở hướng dẫn phím tắt' });
  await expect(trigger).toBeVisible();
  await trigger.click();

  const dialog = page.getByRole('dialog', { name: 'Phím tắt' });
  const close = page.getByRole('button', { name: 'Đóng hướng dẫn phím tắt' });
  await expect(dialog).toBeVisible();
  await expect(close).toBeFocused();

  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(close).toBeFocused();

  await page.keyboard.press('?');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();

  await page.keyboard.press('?');
  await expect(dialog).toBeVisible();
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(trigger).toBeFocused();
});
