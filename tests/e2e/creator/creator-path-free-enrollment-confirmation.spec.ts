import { expect, test, type Page } from '@playwright/test';
import { creatorScenario } from '../helpers/creator-scenario';
import type { CreatorLearningPathPublicDto } from '@lms/types';
import { getCreatorPathListedPrice } from '../../../apps/web-client/src/lib/creator/creator-path-pricing';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });
const readerTimeout = 30_000;

// Existing published Development fixtures remain valid; new private library Content
// cannot be published through the retired standalone Content publishing flow.
async function publishedPath(scenario: Awaited<ReturnType<typeof creatorScenario>>, paid: boolean) {
  const paths: CreatorLearningPathPublicDto[] = await scenario.ok(undefined, '/course/api/creator-learning-paths?limit=100');
  const path = paths.find(candidate => {
    const price = getCreatorPathListedPrice(candidate);
    return (paid ? price !== null && price > 0 : price === 0)
      && candidate.stages.some(stage => stage.entries.some(entry => entry.kind === 'CONTENT'
        && entry.access === 'FREE' && entry.availability === 'AVAILABLE' && entry.courseVersionId));
  });
  expect(path, 'a published Development path with available free Content is required').toBeTruthy();
  const entry = path!.stages.flatMap(stage => stage.entries).find(item => item.kind === 'CONTENT' && item.access === 'FREE' && item.availability === 'AVAILABLE')!;
  return { path: path!, entry };
}

test('Learner opens free Content in a paid Creator Path without confirming or registering the path', async ({ page }) => {
  test.setTimeout(240_000);
  const scenario = await creatorScenario();
  const learner = await scenario.actor('LEARNER');
  let readerPage: Page | null = null;
  try {
    const { path, entry } = await publishedPath(scenario, true);
    const freeContent = { id: entry.contentId!, activeVersionId: entry.courseVersionId };
    const paidContent = path.stages.flatMap(stage => stage.entries).find(item => item.kind === 'CONTENT' && item.access === 'PAID')!;
    const entryId = entry.id;
    const manifestPath = `/learning/api/creator-paths/${path.id}/manifest`;
    const ordersBefore = await scenario.ok(learner.token, '/payment/api/orders/my');
    expect((await scenario.call(learner.token, `/learning/api/courses/${freeContent.id}/enroll`, 'POST', {})).response.status()).toBe(410);
    expect((await scenario.call(learner.token, `/learning/api/courses/${freeContent.id}/enroll`, 'POST', {
      creatorPathId: path.id, expectedCourseVersionId: path.id,
    })).response.status()).toBe(403);
    expect((await scenario.call(learner.token, `/learning/api/courses/${paidContent.contentId}/enroll`, 'POST', {
      creatorPathId: path.id, expectedCourseVersionId: paidContent.courseVersionId,
    })).response.status()).toBe(403);
    await scenario.signIn(page, learner.email, `/creator-paths/${path.slug}`);
    await page.locator(`#creator-path-entry-${entryId}`).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect.poll(() => page.context().pages().length).toBe(2);
    readerPage = page.context().pages().find(candidate => candidate !== page)!;
    await expect(readerPage).toHaveURL(/creatorPathPreview=1/, { timeout: readerTimeout });
    await expect(readerPage.getByRole('heading', { name: entry.title, exact: true }).first()).toBeVisible({ timeout: readerTimeout });
    expect((await scenario.call(learner.token, manifestPath)).response.status()).toBe(404);
    const status = await scenario.ok(learner.token, `/learning/api/courses/${freeContent.id}/enrollment-status`);
    expect(status.enrolled).toBe(true);
    expect(status.courseVersionId).toBe(freeContent.activeVersionId);
    const paidStatus = await scenario.ok(learner.token, `/learning/api/courses/${paidContent.contentId}/enrollment-status`);
    expect(paidStatus.enrolled).toBe(false);
    expect((await scenario.call(learner.token, `/learning/api/learn/${paidContent.contentId}`)).response.status()).toBe(403);
    const ordersAfter = await scenario.ok(learner.token, '/payment/api/orders/my');
    expect(ordersAfter.map((order: { id: string }) => order.id).sort())
      .toEqual(ordersBefore.map((order: { id: string }) => order.id).sort());
    await page.setViewportSize({ width: 390, height: 844 });
    await page.reload();
    await page.getByRole('button', { name: 'Danh sách theo phần', exact: true }).click();
    const popup = page.waitForEvent('popup');
    await page.locator(`#creator-path-entry-${entryId}`).click();
    await readerPage.close();
    readerPage = await popup;
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(readerPage).toHaveURL(/creatorPathPreview=1/, { timeout: readerTimeout });
    expect((await scenario.call(learner.token, manifestPath)).response.status()).toBe(404);
  } finally {
    await readerPage?.close().catch(() => undefined);
    await scenario.cleanup();
  }
});

test('Learner confirms free Creator Path enrollment before opening its Content reader', async ({ page }) => {
  test.setTimeout(240_000);
  const scenario = await creatorScenario();
  const learner = await scenario.actor('LEARNER');
  let readerPage: Page | null = null;

  try {
    const { path, entry } = await publishedPath(scenario, false);
    const freeContent = { id: entry.contentId!, activeVersionId: entry.courseVersionId };
    const entryId = entry.id;
    const manifestPath = `/learning/api/creator-paths/${path.id}/manifest`;
    const initialManifest = await scenario.call(learner.token, manifestPath);
    expect(initialManifest.response.status(), 'a new learner has no Creator Path manifest').toBe(404);
    const enrollmentsBefore = await scenario.ok(learner.token, '/learning/api/my-enrollments');
    const ordersBefore = await scenario.ok(learner.token, '/payment/api/orders/my');

    await scenario.signIn(page, learner.email, `/creator-paths/${path.slug}`);
    const popupPages: Page[] = [];
    const onPopupPage = (openedPage: Page) => popupPages.push(openedPage);
    page.context().on('page', onPopupPage);

    await page.getByRole('button', { name: 'Ghi danh miễn phí', exact: true }).click();
    let dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Bạn có muốn ghi danh miễn phí lộ trình này không?', { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(popupPages).toHaveLength(0);
    expect((await scenario.call(learner.token, manifestPath)).response.status()).toBe(404);
    const enrollmentsAfterPathCancel = await scenario.ok(learner.token, '/learning/api/my-enrollments');
    expect(enrollmentsAfterPathCancel.filter((enrollment: { id: string }) => enrollment.id === freeContent.id)).toHaveLength(0);
    const ordersAfterPathCancel = await scenario.ok(learner.token, '/payment/api/orders/my');
    expect(ordersAfterPathCancel.map((order: { id: string }) => order.id).sort())
      .toEqual(ordersBefore.map((order: { id: string }) => order.id).sort());

    const entryButton = page.locator(`#creator-path-entry-${entryId}`);
    await expect(entryButton).toHaveText(/Học miễn phí/);
    await entryButton.click();

    dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.getByText('Bạn có muốn ghi danh miễn phí khóa này không?', { exact: true })).toBeVisible();
    await dialog.getByRole('button', { name: 'Hủy', exact: true }).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    expect(popupPages).toHaveLength(0);
    expect((await scenario.call(learner.token, manifestPath)).response.status()).toBe(404);
    const enrollmentsAfterCancel = await scenario.ok(learner.token, '/learning/api/my-enrollments');
    expect(enrollmentsAfterCancel.filter((enrollment: { id: string }) => enrollment.id === freeContent.id)).toHaveLength(0);

    await entryButton.click();
    dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    const popup = page.waitForEvent('popup');
    await dialog.getByRole('button', { name: 'Ghi danh miễn phí', exact: true }).click();
    readerPage = await popup;
    await expect(readerPage).toHaveURL(new RegExp(`/learn/${freeContent.id}/lesson/`), { timeout: readerTimeout });
    await expect(page.getByRole('dialog')).toHaveCount(0);

    const manifest = await scenario.ok(learner.token, manifestPath);
    expect(manifest.manifest.entries).toEqual(expect.arrayContaining([
      expect.objectContaining({ contentId: freeContent.id, learnedCourseVersionId: freeContent.activeVersionId }),
    ]));
    expect(manifest.entitledContentIds).toContain(freeContent.id);
    const enrollmentsAfterConfirm = await scenario.ok(learner.token, '/learning/api/my-enrollments');
    expect(enrollmentsAfterConfirm.filter((enrollment: { id: string }) => enrollment.id === freeContent.id)).toHaveLength(1);
    const learning = await scenario.ok(learner.token, `/learning/api/learn/${freeContent.id}`);
    expect(learning.course.courseVersionId).toBe(freeContent.activeVersionId);
    const ordersAfter = await scenario.ok(learner.token, '/payment/api/orders/my');
    expect(ordersAfter.map((order: { id: string }) => order.id).sort())
      .toEqual(ordersBefore.map((order: { id: string }) => order.id).sort());
    expect(enrollmentsBefore.filter((enrollment: { id: string }) => enrollment.id === freeContent.id)).toHaveLength(0);
  } finally {
    await readerPage?.close().catch(() => undefined);
    await scenario.cleanup();
  }
});
