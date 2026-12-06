import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { creatorScenario } from '../helpers/creator-scenario';

test('sequential Path completion reveals next Content immediately and after reload', async ({ page }) => {
  test.setTimeout(180_000);
  const scenario = await creatorScenario();
  const learner = await scenario.actor('LEARNER');
  try {
    const first = await scenario.article('CONTENT', false, 'sequential first');
    const second = await scenario.article('CONTENT', false, 'sequential next');
    const created = await scenario.ok(scenario.creator.token, '/course/api/creator/learning-paths', 'POST', {
      commandId: randomUUID(), expectedRevision: 0,
      document: { schemaVersion: 2, pricingModel: 'PATH_FIXED', priceVnd: 0, learningMode: 'SEQUENTIAL',
        title: `${scenario.marker} sequential reader`, description: '', goal: '', targetAudience: '',
        prerequisites: [], estimatedHours: null,
        stages: [{ id: randomUUID(), title: 'Study in order', entries: [first, second].map(content => ({
          id: randomUUID(), kind: 'CONTENT', contentId: content.id, context: 'Learn in order.',
        })) }],
      },
    }, 201);
    scenario.paths.push(created.id);
    const draft = await scenario.ok(scenario.creator.token, `/course/api/creator/learning-paths/${created.id}`);
    await scenario.ok(scenario.creator.token, `/course/api/creator/learning-paths/${created.id}/publish`, 'POST', {
      commandId: randomUUID(), expectedRevision: draft.draftRevision, expectedFingerprint: draft.draftFingerprint,
    });
    await scenario.ok(learner.token, `/learning/api/creator-paths/${created.id}/register`, 'POST', { requestKey: randomUUID() }, 201);
    const manifest = await scenario.ok(learner.token, `/learning/api/creator-paths/${created.id}/manifest`);
    const learned = await scenario.ok(learner.token, `/learning/api/learn/${first.id}?creatorPathId=${created.id}&creatorPathRevision=${manifest.pathRevision}`);
    const lesson = learned.chapters[0].lessons[0];
    const query = new URLSearchParams({ creatorVersionId: learned.course.courseVersionId,
      creatorPathId: created.id, creatorPathRevision: String(manifest.pathRevision),
      returnTo: `/creator-paths/${created.slug}` });
    await scenario.openLearnerPage(page, learner, `/learn/${first.id}/lesson/${lesson.id}?${query}`);
    await expect(page.getByRole('button', { name: 'Xong', exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(page.locator('[data-nav="next"]')).toHaveCount(0);
    await page.getByRole('button', { name: 'Xong', exact: true }).click();
    await expect(page.locator('[data-nav="next"]')).toBeVisible({ timeout: 20_000 });
    await page.reload();
    await expect(page.locator('[data-nav="next"]')).toBeVisible();
    await page.locator('[data-nav="next"]').click();
    await expect(page).toHaveURL(new RegExp(`/learn/${second.id}/lesson/`));
    await expect(page.locator('[data-nav="prev"]')).toBeVisible();
  } finally {
    await scenario.cleanup();
  }
});
