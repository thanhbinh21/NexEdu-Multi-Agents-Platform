import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { creatorScenario } from '../helpers/creator-scenario';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

test('shared Content advances both pinned paths but only completed paths issue certificates', async ({ page, request }) => {
  test.setTimeout(300_000);
  const s = await creatorScenario();
  try {
    const learner = await s.actor('LEARNER');
    const peer = await s.actor('LEARNER');
    const shared = await s.article('CONTENT', false, 'Shared');
    const first = await s.article('CONTENT', false, 'First');
    const second = await s.article('CONTENT', false, 'Second');
    async function register(name: string, last: string) {
      const title = s.marker + ' ' + name;
      const draft = await s.ok(s.creator.token, '/course/api/creator/learning-paths', 'POST', {
        commandId: randomUUID(), expectedRevision: 0,
        document: { schemaVersion: 2, pricingModel: 'PATH_FIXED', priceVnd: 0, title,
          description: 'Learn reliable requests and safe retries.', goal: '', targetAudience: '', prerequisites: [], estimatedHours: null,
          stages: [{ id: randomUUID(), title: 'Requests', entries: [shared.id, last].map(contentId => ({
            id: randomUUID(), kind: 'CONTENT', contentId, context: 'Apply safe retries.',
          })) }] },
      }, 201);
      s.paths.push(draft.id);
      await s.ok(s.creator.token, '/course/api/creator/learning-paths/' + draft.id + '/publish', 'POST', {
        commandId: randomUUID(), expectedRevision: draft.draftRevision, expectedFingerprint: draft.draftFingerprint,
      });
      const route = '/learning/api/creator-paths/' + draft.id;
      const manifest = await s.ok(learner.token, route + '/register', 'POST', { requestKey: randomUUID() }, 201);
      return { title, route, creatorPathId: draft.id, creatorPathRevision: manifest.pathRevision };
    }
    const a = await register('Path A', first.id);
    const b = await register('Path B', second.id);
    async function finish(content: { id: string }, path: typeof a) {
      const { creatorPathId, creatorPathRevision } = path;
      const learn = await s.ok(learner.token, '/learning/api/learn/' + content.id + '?creatorPathId=' + creatorPathId + '&creatorPathRevision=' + creatorPathRevision);
      const result = await s.ok(learner.token, '/learning/api/lessons/' + learn.chapters[0].lessons[0].id + '/complete', 'POST', {
        courseId: content.id, acknowledged: true, creatorPathId, creatorPathRevision,
      });
      expect(result).toMatchObject({ courseCompleted: false, certificate: null });
    }
    const notices = async () => (await s.ok(learner.token, '/notification/api/my')).items
      .filter((n: { type: string }) => ['COURSE_COMPLETED', 'CERTIFICATE_ISSUED'].includes(n.type));
    const list = () => s.ok(learner.token, '/learning/api/certificates');
    await finish(shared, a);
    for (const path of [a, b]) {
      expect((await s.ok(learner.token, path.route + '/manifest')).completedContentIds).toEqual([shared.id]);
    }
    expect(await list()).toEqual([]);
    expect(await notices()).toEqual([]);
    await finish(first, a);
    await expect.poll(notices, { timeout: 45_000 }).toHaveLength(1);
    const [cert] = await list();
    expect(cert).toMatchObject({ certificateType: 'CREATOR_PATH', creatorPathId: a.creatorPathId, courseTitle: a.title, status: 'ISSUED', authorName: s.marker });
    expect(await notices()).toMatchObject([{ type: 'CERTIFICATE_ISSUED', channel: 'IN_APP', metadata: { certificateNumber: cert.certificateNumber } }]);
    await finish(first, a);
    await finish(second, b);
    await expect.poll(notices, { timeout: 45_000 }).toHaveLength(2);
    expect((await list()).map((item: { courseTitle: string }) => item.courseTitle).sort()).toEqual([a.title, b.title]);
    expect((await notices()).every((item: { type: string }) => item.type === 'CERTIFICATE_ISSUED')).toBe(true);
    const number = cert.certificateNumber;
    expect(await s.ok(learner.token, '/learning/api/certificates/' + number)).toMatchObject({ certificateNumber: number });
    expect((await s.call(peer.token, '/learning/api/certificates/' + number)).response.status()).toBe(403);
    const proof = await s.ok(undefined, '/learning/public/certificates/' + number + '/verify');
    expect(proof).toMatchObject({ valid: true, courseTitle: a.title, authorName: s.marker });
    expect(proof).not.toHaveProperty('userId');
    await s.openLearnerPage(page, learner, '/dashboard/certificates');
    await page.getByRole('link', { name: 'Xem chứng chỉ ' + a.title, exact: true }).click();
    await expect(page).toHaveURL(new RegExp('/certificates/' + number + '$'), { timeout: 45_000 });
    await expect(page.getByText(a.title, { exact: true }).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.locator('.certificate-sheet__details')).toContainText(s.marker);
    expect((await request.get('/certificates/' + number)).status()).toBe(200);
    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  } finally {
    await s.cleanup();
  }
});
