import { expect, test } from '@playwright/test';
import { creatorScenario } from '../helpers/creator-scenario';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('Creator confirms a source-quality 16:9 crop before changing the draft thumbnail', async ({ page }) => {
  test.setTimeout(180_000);
  const s = await creatorScenario();
  try {
    const categories = await s.ok(s.creator.token, '/course/api/categories');
    const course = await s.ok(s.creator.token, '/course/api/courses', 'POST', {
      title: `${s.marker} thumbnail editing`, description: 'Synthetic development course for thumbnail crop acceptance.',
      price: 0, creatorResourceKind: 'COURSE', categoryId: categories[0].id,
    }, 201);
    s.courses.push(course.id);
    await s.signIn(page, s.creator.email, `/creator/studio/courses/${course.id}?step=2`);
    const fixture = async (width: number, height: number) => {
      const png = await page.evaluate(({ width, height }) => {
        const canvas = document.createElement('canvas'); canvas.width = width; canvas.height = height;
        const context = canvas.getContext('2d')!;
        context.fillStyle = '#87cefa'; context.fillRect(0, 0, width, height);
        context.fillStyle = '#8b0000'; context.fillRect(0, 0, width, Math.ceil(height / 5));
        return canvas.toDataURL('image/png').split(',')[1];
      }, { width, height });
      return { name: 'development-thumbnail.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') };
    };
    await page.getByLabel('Upload ảnh bìa', { exact: true }).setInputFiles(await fixture(32, 32));
    await expect(page.getByRole('dialog')).toContainText('Vùng cắt quá nhỏ');
    await expect(page.getByRole('button', { name: 'Dùng ảnh này', exact: true })).toBeDisabled();
    await page.getByRole('button', { name: 'Hủy', exact: true }).click();
    expect((await s.readCourse(course.id)).thumbnail).toBeNull();

    await page.getByLabel('Upload ảnh bìa', { exact: true }).setInputFiles(await fixture(720, 1280));
    await page.getByLabel('Vị trí dọc', { exact: true }).fill('0');
    expect(await page.locator('canvas').evaluate(c => Array.from(c.getContext('2d')!.getImageData(5, 5, 1, 1).data))).toEqual([139, 0, 0, 255]);
    expect((await s.readCourse(course.id)).thumbnail).toBeNull();
    await page.getByRole('button', { name: 'Dùng ảnh này', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeHidden();
    await page.reload();
    await expect.poll(() => page.locator('img[alt=thumbnail]').evaluate(img => ({ width: img.naturalWidth, height: img.naturalHeight }))).toEqual({ width: 1280, height: 720 });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally {
    await s.cleanup();
  }
});
