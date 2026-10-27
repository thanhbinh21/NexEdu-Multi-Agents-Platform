import { expect, test } from '@playwright/test';
import { creatorScenario } from '../helpers/creator-scenario';

test('UI price and content changes publish a new version while an enrolled learner retains the original pin', async ({ page }) => {
  test.setTimeout(360_000);
  page.setDefaultTimeout(20_000);
  const s = await creatorScenario();
  try {
    // Publish V1 through the normal owner as setup; edit and publish V2 in Studio UI.
    const course = await s.article('COURSE');
    const learner = await s.actor('LEARNER');
    await s.ok(learner.token, `/learning/api/courses/${course.id}/enroll`, 'POST', {}, 201);
    const pinned = await s.ok(learner.token, `/learning/api/learn/${course.id}`);
    expect(pinned.course.courseVersionId).toBe(course.activeVersionId);
    const originalText = pinned.chapters[0].lessons[0].content;
    await s.courseBudget(55);
    await s.signIn(page, s.creator.email, `/creator/studio/courses/${course.id}?step=2`);
    await page.getByRole('button', { name: 'Trả phí', exact: true }).click();
    await page.getByPlaceholder('Giá (VND)').fill('65000');
    await page.getByRole('button', { name: 'Lưu chi tiết', exact: true }).click();
    await expect.poll(async () => Number((await s.readCourse(course.id)).draftPrice)).toBe(65000);
    expect(Number((await s.ok(undefined, `/course/api/courses/${course.slug}`)).price)).toBe(0);
    expect((await s.readCourse(course.id)).activeVersionId).toBe(course.activeVersionId);
    await s.courseBudget();
    await page.goto(`/creator/studio/courses/${course.id}?step=4`);
    const updatedText = 'Updated version: preserve the operation identifier across a bounded retry and check its final status before sending another logical write.';
    await page.getByPlaceholder('Nhập nội dung/mô tả (không bắt buộc)').fill(updatedText);
    await page.getByRole('button', { name: 'Lưu mô tả', exact: true }).click();
    await expect(page.getByRole('main').getByText(/Đã lưu mô tả cho/)).toBeVisible();
    expect((await s.ok(learner.token, `/learning/api/learn/${course.id}`)).chapters[0].lessons[0].content).toBe(originalText);
    await s.courseBudget(50);
    await page.goto(`/creator/studio/courses/${course.id}?step=5`);
    await expect(page.locator('#has-direct-support')).toBeChecked();
    await expect(page.locator('#has-direct-support')).toBeDisabled();
    await page.locator('#support-terms-summary').fill('Questions about the published HTTP lesson and bounded retry examples.');
    // The existing paid Course readiness contract also requires published assessment evidence.
    const assessmentTitle = `${s.marker} HTTP knowledge check`;
    const assessment = page.getByRole('region', { name: 'Assessment authoring' });
    await assessment.getByLabel('Tên bài đánh giá', { exact: true }).fill(assessmentTitle);
    await assessment.getByLabel('Nội dung câu 1', { exact: true }).fill('Which identifier should a safe retry preserve?');
    for (const [key, text] of Object.entries({ A: 'The original operation identifier.', B: 'A new identifier on every attempt.', C: 'No identifier.', D: 'The name of a different operation.' })) {
      await assessment.getByLabel(`Lựa chọn ${key} câu 1`, { exact: true }).fill(text);
    }
    await assessment.getByLabel('A là đáp án đúng', { exact: true }).check();
    await assessment.getByRole('button', { name: 'Lưu bản nháp', exact: true }).click();
    await expect(assessment.getByRole('status').filter({ hasText: 'Đã lưu bản nháp đánh giá.' })).toBeVisible();
    await assessment.getByRole('button', { name: 'Publish assessment', exact: true }).click();
    const mapping = page.getByRole('region', { name: 'Liên kết kết quả học tập' });
    await mapping.getByRole('checkbox', { name: new RegExp(assessmentTitle) }).check();
    await mapping.getByRole('checkbox', { name: 'Q1', exact: true }).check();
    await page.getByRole('button', { name: 'Lưu bản nháp cam kết và mapping', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Lưu bản nháp cam kết và mapping', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'Kiểm tra readiness theo Publisher', exact: true }).click();
    await expect(page.getByText('Publisher xác nhận đã sẵn sàng', { exact: true })).toBeVisible({ timeout: 20_000 }).catch(async error => {
      throw new Error(`V2 readiness did not pass: ${(await page.getByRole('alert').allTextContents()).join(' | ')}`, { cause: error });
    });
    await page.getByRole('button', { name: /Xuất bản (khóa học|phiên bản mới)/ }).click();
    await page.getByRole('button', { name: 'Xuất bản ngay', exact: true }).click();
    await expect.poll(async () => (await s.readCourse(course.id)).activeVersionId).not.toBe(course.activeVersionId);
    const offer = await s.ok(undefined, `/course/api/courses/${course.slug}`);
    expect(Number(offer.price)).toBe(65000);
    const retained = await s.ok(learner.token, `/learning/api/learn/${course.id}`);
    expect(retained.course.courseVersionId).toBe(course.activeVersionId);
    expect(retained.chapters[0].lessons[0].content).toBe(originalText);
    const outsider = await s.actor('LEARNER');
    expect((await s.call(outsider.token, `/learning/api/courses/${course.id}/enroll`, 'POST', {})).response.status()).toBe(402);
    expect((await s.call(outsider.token, `/learning/api/learn/${course.id}`)).response.status()).toBe(403);
    await page.goto(`/instructor/courses/${course.id}?step=2`);
    await expect(page).toHaveURL(new RegExp(`/creator/studio/courses/${course.id}\\?step=2$`));
  } finally { await s.cleanup(); }
});
