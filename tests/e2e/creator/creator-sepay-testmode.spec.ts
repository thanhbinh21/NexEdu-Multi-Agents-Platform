import { randomUUID } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { creatorScenario } from '../helpers/creator-scenario';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

// The browser operator sends actual SePay Test Mode simulations while this test polls owners.
test('SePay Test Mode completes Content and partially owned Path through the real owners', async ({ page }) => {
  test.skip(process.env.E2E_SEPAY_PROVIDER_TEST !== 'true', 'Requires the separately authorized Test Mode browser operator.');
  test.setTimeout(900_000);
  const scenario = await creatorScenario();
  const learner = await scenario.actor('LEARNER');
  const evidenceDirectory = resolve('.superpowers/sdd/creator-provider');
  await mkdir(evidenceDirectory, { recursive: true });
  const orders: Array<{ id: string; amount: number; productType: string }> = [];
  let verified = false;
  try {
    const categories = await scenario.ok(scenario.creator.token, '/course/api/categories');
    const thumbnail = `${process.env.E2E_BASE_URL || 'http://localhost:3000'}/nexedu-logo.svg`;
    async function content(price: number) {
      const title = `${scenario.marker} SePay ${price}`;
      const description = 'Technical Development fixture for a provider Test Mode payment; no real funds.';
      const created = await scenario.ok(scenario.creator.token, '/course/api/courses', 'POST', {
        title, description, price, categoryId: categories[0].id, creatorResourceKind: 'CONTENT', contentFormat: 'ARTICLE', idempotencyKey: randomUUID(),
      }, 201);
      scenario.courses.push(created.id);
      const curriculum = await scenario.ok(scenario.creator.token, `/course/api/courses/${created.id}/curriculum`);
      const lesson = curriculum.chapters.flatMap((section: any) => section.lessons)[0];
      const promise = { outcomes: [], targetLearners: ['Development verification'], prerequisites: [], workload: 'Five minutes', language: 'en', completionSummary: 'Read the technical article.' };
      const policy = { completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: [] };
      const current = await scenario.readCourse(created.id);
      await scenario.ok(scenario.creator.token, `/course/api/instructor/courses/${created.id}/draft-save`, 'POST', {
        commandId: randomUUID(), expectedRevision: current.draftRevision,
        metadata: { title, description, thumbnail, price, level: 'BEGINNER', categoryId: categories[0].id },
        authoringDraft: { creatorContentFormat: 'ARTICLE', promise, completionPolicy: policy, creatorContentDocument: {
          title, description, priceVnd: price, lesson: { stableLessonKey: `lesson:${lesson.id}`, title, format: 'ARTICLE', source: { kind: 'TEXT', body: 'A signed provider callback confirms this simulated payment. Durable owner receipts and immutable versions grant the learner access and attribute Creator earnings exactly once.' } }, practice: [],
        } },
      });
      const input = { thumbnail, promise, ...policy };
      const readiness = await scenario.ok(scenario.creator.token, `/course/api/instructor/courses/${created.id}/publish-preflight`, 'POST', input);
      expect(readiness.ready).toBe(true);
      await scenario.ok(scenario.creator.token, `/course/api/courses/${created.id}/publish`, 'POST', {
        ...input, expectedSourceFingerprint: readiness.sourceFingerprint, expectedDraftRevision: readiness.draftRevision,
      });
      return scenario.readCourse(created.id);
    }
    await scenario.courseBudget(65);
    const first = await content(1000);
    const second = await content(2000);
    const document = {
      schemaVersion: 2, title: `${scenario.marker} SePay Path`, description: 'A Test Mode path that reuses owned Content without charging twice.',
      goal: 'Verify pinned access after the signed provider callback.', targetAudience: 'Development verification', prerequisites: [], estimatedHours: 0.2,
      stages: [{ id: randomUUID(), title: 'Articles', entries: [first, second].map(item => ({ id: randomUUID(), kind: 'CONTENT', contentId: item.id, context: 'Read this pinned article.' })) }],
    };
    const path = await scenario.ok(scenario.creator.token, '/course/api/creator/learning-paths', 'POST', { commandId: randomUUID(), expectedRevision: 0, document }, 201);
    scenario.paths.push(path.id);
    const draft = await scenario.ok(scenario.creator.token, `/course/api/creator/learning-paths/${path.id}`);
    await scenario.ok(scenario.creator.token, `/course/api/creator/learning-paths/${path.id}/publish`, 'POST', { commandId: randomUUID(), expectedRevision: draft.draftRevision, expectedFingerprint: draft.draftFingerprint });
    const unowned = await scenario.ok(learner.token, `/payment/api/creator-paths/${path.id}/quote`);
    expect(unowned.amount).toBe(3000);

    async function verifyProviderOrder(result: any, productType: string, expectedAmount: number) {
      const orderId = result.orderId || result.id;
      expect(orderId).toBeTruthy();
      const detail = await scenario.ok(learner.token, `/payment/api/orders/${orderId}`);
      expect(detail.status).toBe('PENDING');
      expect(detail.amount).toBe(expectedAmount);
      expect(result.paymentInfo.environment).toBe('test');
      orders.push({ id: orderId, amount: expectedAmount, productType });
      await writeFile(resolve(evidenceDirectory, 'pending.json'), JSON.stringify({
        run: scenario.marker, orderId, productType, amount: expectedAmount,
        paymentCode: result.paymentInfo.paymentCode, qrCodeUrl: result.paymentInfo.qrCodeUrl,
      }, null, 2), { encoding: 'utf8', mode: 0o600 });
      console.info('Awaiting authorized SePay Test Mode simulation', { orderId, productType, amount: expectedAmount });
      await expect.poll(async () => (await scenario.ok(learner.token, `/payment/api/orders/${orderId}`)).status,
        { timeout: 600_000, intervals: [3000, 5000, 10_000], message: 'Actual SePay signed callback must complete the order' }).toBe('COMPLETED');
      const earnings = await scenario.ok(scenario.creator.token, '/payment/api/instructor/earnings');
      const attributed = earnings.filter((entry: any) => entry.orderId === orderId);
      expect(attributed).toHaveLength(1);
      expect(attributed[0].grossAmount).toBe(expectedAmount);
      expect(attributed[0].netAmount + attributed[0].platformFee).toBe(expectedAmount);
      return detail;
    }

    const purchased = await scenario.ok(learner.token, '/payment/api/orders', 'POST', { courseId: first.id, expectedCourseVersionId: first.activeVersionId, expectedPriceVnd: 1000 }, 201);
    await verifyProviderOrder(purchased, 'COURSE', 1000);
    await expect.poll(async () => (await scenario.ok(learner.token, '/learning/api/my-enrollments')).some((item: any) => item.id === first.id), { timeout: 60_000 }).toBe(true);
    const partial = await scenario.ok(learner.token, `/payment/api/creator-paths/${path.id}/quote`);
    expect(partial.amount).toBe(2000);
    expect(partial.contents.find((line: any) => line.contentId === first.id).chargedAmountVnd).toBe(0);
    const bundle = await scenario.ok(learner.token, `/payment/api/creator-paths/${path.id}/orders`, 'POST', { quoteId: partial.quoteId }, 201);
    await verifyProviderOrder(bundle, 'CREATOR_PATH', 2000);
    await expect.poll(async () => {
      const enrollments = await scenario.ok(learner.token, '/learning/api/my-enrollments');
      return [first.id, second.id].every(id => enrollments.some((item: any) => item.id === id));
    }, { timeout: 60_000 }).toBe(true);
    const allOwned = await scenario.ok(learner.token, `/payment/api/creator-paths/${path.id}/quote`);
    expect(allOwned.amount).toBe(0);
    const enrollments = await scenario.ok(learner.token, '/learning/api/my-enrollments');
    expect(enrollments.filter((item: any) => item.id === first.id)).toHaveLength(1);
    await scenario.signIn(page, learner.email, `/creator-paths/${draft.slug}`);
    await expect(page.locator('main')).toBeVisible();
    await writeFile(resolve(evidenceDirectory, 'completed.json'), JSON.stringify({ run: scenario.marker, creatorId: scenario.creator.id, learnerId: learner.id, contentIds: [first.id, second.id], pathId: path.id, orders, completedAt: new Date().toISOString() }, null, 2), 'utf8');
    verified = true;
  } finally {
    // Keep unresolved provider fixtures available for original-operation recovery.
    if (verified || orders.length === 0) await scenario.cleanup();
    else await writeFile(resolve(evidenceDirectory, 'unresolved.json'), JSON.stringify({ run: scenario.marker, creatorId: scenario.creator.id, learnerId: learner.id, orders, contentIds: scenario.courses, pathIds: scenario.paths }, null, 2), 'utf8');
  }
});
