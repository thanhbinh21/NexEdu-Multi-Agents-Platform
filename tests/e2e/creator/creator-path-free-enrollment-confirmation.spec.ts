import { expect, test, type Page } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { creatorScenario } from '../helpers/creator-scenario';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('Learner confirms free Creator Path enrollment before opening its Content reader', async ({ page }) => {
  test.setTimeout(240_000);
  const scenario = await creatorScenario();
  const learner = await scenario.actor('LEARNER');
  let readerPage: Page | null = null;

  try {
    const freeContent = await scenario.article('CONTENT', true, 'free enrollment confirmation');
    const entryId = randomUUID();
    const path = await scenario.ok(scenario.creator.token, '/course/api/creator/learning-paths', 'POST', {
      commandId: randomUUID(),
      expectedRevision: 0,
      document: {
        schemaVersion: 2,
        learningMode: 'FREE',
        title: `${scenario.marker} free enrollment confirmation`,
        description: 'Development scenario for confirming a free Content enrollment.',
        goal: 'Open the free Content only after learner confirmation.',
        targetAudience: 'Development learners verifying Creator Path access.',
        prerequisites: [],
        estimatedHours: 0.1,
        stages: [{
          id: randomUUID(),
          title: 'Free Content',
          entries: [{ id: entryId, kind: 'CONTENT', contentId: freeContent.id, context: 'Confirm before opening this free article.' }],
        }],
      },
    }, 201);
    scenario.paths.push(path.id);

    const ownerPath = await scenario.ok(scenario.creator.token, `/course/api/creator/learning-paths/${path.id}`);
    await scenario.ok(scenario.creator.token, `/course/api/creator/learning-paths/${path.id}/publish`, 'POST', {
      commandId: randomUUID(), expectedRevision: ownerPath.draftRevision, expectedFingerprint: ownerPath.draftFingerprint,
    });
    const publicPath = await scenario.ok(undefined, `/course/api/creator-learning-paths/${ownerPath.slug}`);
    const manifestPath = `/learning/api/creator-paths/${path.id}/manifest`;
    const initialManifest = await scenario.call(learner.token, manifestPath);
    expect(initialManifest.response.status(), 'a new learner has no Creator Path manifest').toBe(404);
    const enrollmentsBefore = await scenario.ok(learner.token, '/learning/api/my-enrollments');
    const ordersBefore = await scenario.ok(learner.token, '/payment/api/orders/my');

    await scenario.signIn(page, learner.email, `/creator-paths/${publicPath.slug}`);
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
    await expect(readerPage).toHaveURL(new RegExp(`/learn/${freeContent.id}/lesson/`));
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
