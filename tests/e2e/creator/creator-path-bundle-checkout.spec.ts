import { createHmac, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, request, test } from '@playwright/test';
import { creatorScenario } from '../helpers/creator-scenario';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

function readPaymentDevelopmentConfig() {
  const envPath = path.resolve(process.cwd(), 'services/payment-service/.env');
  if (!existsSync(envPath)) return null;
  const values = new Map<string, string>();
  for (const line of readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const separator = trimmed.indexOf('=');
    const key = trimmed.slice(0, separator).trim();
    const raw = trimmed.slice(separator + 1).trim();
    values.set(key, raw.replace(/^(['"])(.*)\1$/, '$2'));
  }
  const get = (key: string) => process.env[key]?.trim() || values.get(key);
  const accountNumber = get('SEPAY_ACCOUNT_NUMBER');
  const webhookSecret = get('SEPAY_TEST_WEBHOOK_SECRET');
  if (get('NODE_ENV') !== 'development'
    || get('SEPAY_WEBHOOK_MODE') !== 'test'
    || get('PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED') !== 'true'
    || get('PAYMENT_DEVELOPMENT_REFUND_CONFIRM_ENABLED') !== 'true'
    || get('SEPAY_SANDBOX_CONFIRMED') !== 'true'
    || !accountNumber
    || get('SEPAY_SANDBOX_ACCOUNT') !== accountNumber
    || !webhookSecret
    || /^(replace-with|change-this)/i.test(webhookSecret)) return null;
  return { accountNumber, webhookSecret };
}

const paymentConfig = readPaymentDevelopmentConfig();

test('one development Creator Path order unlocks and navigates its unique pinned Content once @finance', async ({ browser }) => {
  test.skip(!paymentConfig, 'Creator Path checkout/refund acceptance requires explicitly confirmed local development sandbox configuration.');
  test.setTimeout(360_000);
  const scenario = await creatorScenario();
  const creator = scenario.creator;
  const learner = await scenario.actor('LEARNER');
  const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
  const checkoutContent: Array<{ id: string; versionId: string }> = [];
  let callbackClient: Awaited<ReturnType<typeof request.newContext>> | null = null;

  try {
    const categories = await scenario.ok(creator.token, '/course/api/categories');
    expect(categories.length).toBeGreaterThan(0);
    const categoryId = categories[0].id as string;
    const thumbnail = `${process.env.E2E_BASE_URL || 'http://localhost:3000'}/nexedu-logo.svg`;

    async function publishPaidArticle(suffix: string, price: number) {
      const title = `${scenario.marker} ${suffix}`;
      const description = `Development-only paid Creator Content used to verify one-time multi-Content path checkout. ${suffix}.`;
      const created = await scenario.ok(creator.token, '/course/api/courses', 'POST', {
        title,
        description,
        price,
        level: 'BEGINNER',
        categoryId,
        creatorResourceKind: 'CONTENT',
        contentFormat: 'ARTICLE',
        idempotencyKey: randomUUID(),
      }, 201);
      scenario.courses.push(created.id);
      const curriculum = await scenario.ok(creator.token, `/course/api/courses/${created.id}/curriculum`);
      const primaryLesson = curriculum.chapters.flatMap((chapter: { lessons: Array<{ id: string }> }) => chapter.lessons)[0];
      expect(primaryLesson, `${suffix} Content must have its single system-managed lesson`).toBeTruthy();

      const document = {
        title,
        description,
        priceVnd: price,
        lesson: {
          stableLessonKey: `lesson:${primaryLesson.id}`,
          title: `${suffix} article`,
          format: 'ARTICLE',
          source: {
            kind: 'TEXT',
          body: `This ${suffix} development article explains the one-time access boundary for a Creator Path. The purchase pins this exact Content version and grants access through the order source.`,
          },
        },
        practice: [],
      };
      const promise = {
        outcomes: [],
        targetLearners: ['Development learner scenario'],
        prerequisites: [],
        workload: 'Five minutes of reading',
        guidedLearningMinutes: 5,
        optionalPracticeMinutes: null,
        language: 'en',
        completionSummary: 'Read the paid Content article.',
        accessibilitySummary: 'Text article with a single primary reading source.',
      };
      const current = await scenario.readCourse(created.id);
      await scenario.ok(creator.token, `/course/api/instructor/courses/${created.id}/draft-save`, 'POST', {
        commandId: randomUUID(),
        expectedRevision: current.draftRevision,
        metadata: { title, description, thumbnail, price, level: 'BEGINNER', categoryId },
        authoringDraft: {
          creatorContentFormat: 'ARTICLE',
          creatorContentDocument: document,
          promise,
          completionPolicy: { completionMode: 'CONTENT_ONLY', requiredAssessmentKeys: [], outcomeMappings: [] },
        },
      });

      const publishInput = {
        completionMode: 'CONTENT_ONLY',
        requiredAssessmentKeys: [],
        outcomeMappings: [],
        thumbnail,
        promise,
      };
      const preflight = await scenario.ok(creator.token, `/course/api/instructor/courses/${created.id}/publish-preflight`, 'POST', publishInput);
      expect(preflight.ready, `${suffix} Content must pass Course owner readiness`).toBe(true);
      expect(preflight.blockers).toEqual([]);
      await scenario.ok(creator.token, `/course/api/courses/${created.id}/publish`, 'POST', {
        ...publishInput,
        expectedSourceFingerprint: preflight.sourceFingerprint,
      });
      const published = await scenario.readCourse(created.id);
      expect(published.status).toBe('PUBLISHED');
      expect(published.activeVersionId).toBeTruthy();
      return { id: created.id as string, versionId: published.activeVersionId as string };
    }

    checkoutContent.push(await publishPaidArticle('Bundle first Content', 1_000));
    checkoutContent.push(await publishPaidArticle('Bundle second Content', 2_000));

    const pathTitle = `${scenario.marker} multi-Content checkout`;
    const pathDocument = {
      schemaVersion: 2,
      title: pathTitle,
      description: 'Development scenario for a single order that grants multiple Creator Content entitlements.',
      goal: 'Read both Content articles with one purchase.',
      targetAudience: 'Development learners verifying Creator Path checkout.',
      prerequisites: [],
      estimatedHours: 0.2,
      stages: [{
        id: randomUUID(),
        title: 'Paid Content',
        entries: [
          { id: randomUUID(), kind: 'CONTENT', contentId: checkoutContent[0].id, context: 'First paid article in the bundle.' },
          { id: randomUUID(), kind: 'CONTENT', contentId: checkoutContent[1].id, context: 'Second paid article in the bundle.' },
          { id: randomUUID(), kind: 'CONTENT', contentId: checkoutContent[1].id, context: 'Repeated reference must not create a second purchase line.' },
        ],
      }],
    };
    const path = await scenario.ok(creator.token, '/course/api/creator/learning-paths', 'POST', {
      commandId: randomUUID(),
      expectedRevision: 0,
      document: pathDocument,
    }, 201);
    scenario.paths.push(path.id);

    const readPath = () => scenario.ok(creator.token, `/course/api/creator/learning-paths/${path.id}`);
    let ownerPath = await readPath();
    await scenario.ok(creator.token, `/course/api/creator/learning-paths/${path.id}/submit`, 'POST', {
      commandId: randomUUID(), expectedRevision: ownerPath.draftRevision,
    });
    ownerPath = await readPath();
    const submission = ownerPath.latestSubmission;
    expect(submission?.status).toBe('SUBMITTED');
    await scenario.ok(scenario.admin, `/course/api/admin/creator-learning-paths/${path.id}/review`, 'POST', {
      commandId: randomUUID(),
      submissionId: submission.id,
      expectedRevision: submission.revision,
      expectedFingerprint: submission.fingerprint,
      decision: 'APPROVE',
      reason: 'Synthetic development review: Content ownership, order and duplicate reference are technically consistent.',
    });
    ownerPath = await readPath();
    expect(ownerPath.status).toBe('APPROVED');
    await scenario.ok(creator.token, `/course/api/creator/learning-paths/${path.id}/publish`, 'POST', {
      commandId: randomUUID(),
      expectedRevision: ownerPath.latestSubmission.draftRevision,
      submissionId: ownerPath.latestSubmission.id,
      expectedFingerprint: ownerPath.latestSubmission.fingerprint,
    });
    ownerPath = await readPath();
    expect(ownerPath.status).toBe('PUBLISHED');
    const pathSlug = ownerPath.slug as string;

    const quote = await scenario.ok(learner.token, `/payment/api/creator-paths/${path.id}/quote`);
    expect(quote.amount).toBe(3_000);
    expect(quote.contents).toHaveLength(2);
    expect(quote.contents.map((line: { contentId: string }) => line.contentId).sort())
      .toEqual(checkoutContent.map((content) => content.id).sort());
    expect(quote.contents.map((line: { chargedAmountVnd: number }) => line.chargedAmountVnd).sort((a: number, b: number) => a - b))
      .toEqual([1_000, 2_000]);

    const orderPath = `/payment/api/creator-paths/${path.id}/orders`;
    const concurrentAttempts = await Promise.all([
      scenario.call(learner.token, orderPath, 'POST', { quoteId: quote.quoteId }),
      scenario.call(learner.token, orderPath, 'POST', { quoteId: quote.quoteId }),
    ]);
    const createdAttempt = concurrentAttempts.find((attempt) => attempt.response.status() === 201);
    expect(createdAttempt?.body.success, 'one concurrent request creates the Path order').toBe(true);
    const createdOrder = createdAttempt!.body.data;
    const otherAttempt = concurrentAttempts.find((attempt) => attempt !== createdAttempt)!;
    expect([200, 409]).toContain(otherAttempt.response.status());
    if (otherAttempt.response.status() === 200) {
      expect(otherAttempt.body.data.orderId).toBe(createdOrder.orderId);
    } else {
      expect(otherAttempt.body.data.quote?.quoteId).toBeTruthy();
      const retriedOrder = await scenario.ok(learner.token, orderPath, 'POST', {
        quoteId: otherAttempt.body.data.quote.quoteId,
      }, 200);
      expect(retriedOrder.orderId).toBe(createdOrder.orderId);
    }
    const pathOrders = await scenario.ok(learner.token, '/payment/api/orders/my');
    expect(pathOrders.filter((order: { productType: string; creatorPathId: string }) =>
      order.productType === 'CREATOR_PATH' && order.creatorPathId === path.id)).toHaveLength(1);
    expect(createdOrder.amount).toBe(3_000);
    expect(createdOrder.productType).toBe('CREATOR_PATH');
    expect(createdOrder.paymentInfo).toMatchObject({
      environment: 'test',
      paymentCode: expect.any(String),
      amount: 3_000,
      qrCodeUrl: null,
      accountNumber: null,
      bankName: null,
      accountName: null,
    });
    const orderId = createdOrder.orderId as string;
    const orderBeforePayment = await scenario.ok(learner.token, `/payment/api/orders/${orderId}`);
    expect(orderBeforePayment.status).toBe('PENDING');
    expect(orderBeforePayment.lines).toHaveLength(2);
    expect(orderBeforePayment.lines.map((line: { courseVersionId: string }) => line.courseVersionId).sort())
      .toEqual(checkoutContent.map((content) => content.versionId).sort());

    const orderContext = await browser.newContext({ baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000' });
    try {
      const orderPage = await orderContext.newPage();
      await scenario.signIn(orderPage, learner.email, '/dashboard/orders');
      await expect(orderPage.getByRole('heading', { name: 'Lịch sử đơn hàng', exact: true })).toBeVisible();
      await expect(orderPage.getByText(pathTitle, { exact: true })).toBeVisible();
      await orderPage.getByRole('link', { name: 'Tiếp tục lộ trình', exact: true }).click();
      await expect(orderPage).toHaveURL(new RegExp(`/creator-paths/${pathSlug}`));
      await expect(orderPage.getByRole('heading', { name: 'Mua trọn lộ trình một lần', exact: true })).toBeVisible();
      await expect(orderPage.getByText('Tổng giá niêm yết', { exact: true })).toBeVisible();
      await expect(orderPage.getByLabel('Mua trọn lộ trình một lần').getByText('3.000đ', { exact: true })).toBeVisible();
      await orderPage.getByRole('button', { name: 'Mua trọn lộ trình một lần', exact: true }).click();
      await expect(orderPage.getByRole('dialog').getByText('3.000đ', { exact: true })).toBeVisible();
      await orderPage.getByRole('button', { name: 'Tạo đơn và thanh toán một lần', exact: true }).click();
      await expect(orderPage.getByRole('dialog').getByText(createdOrder.paymentInfo.paymentCode, { exact: true })).toBeVisible();
      await expect(orderPage.getByRole('dialog').getByText('Thanh toán kiểm thử · Không chuyển tiền thật', { exact: true })).toBeVisible();
      await expect(orderPage.getByRole('dialog').locator('img')).toHaveCount(0);
      const afterPendingRetry = await scenario.ok(learner.token, '/payment/api/orders/my');
      expect(afterPendingRetry.filter((order: { productType: string; creatorPathId: string }) =>
        order.productType === 'CREATOR_PATH' && order.creatorPathId === path.id)).toHaveLength(1);
    } finally {
      await orderContext.close();
    }

    const callbackPayload = {
      id: `DEV-${randomUUID()}`,
      accountNumber: paymentConfig!.accountNumber,
      code: createdOrder.paymentInfo.paymentCode,
      transferType: 'in',
      transferAmount: createdOrder.amount,
      transactionDate: new Date().toISOString(),
      referenceCode: 'synthetic-development-event',
    };
    const rawBody = JSON.stringify(callbackPayload);
    const timestamp = String(Math.floor(Date.now() / 1_000));
    const signature = `sha256=${createHmac('sha256', paymentConfig!.webhookSecret)
      .update(`${timestamp}.${rawBody}`).digest('hex')}`;
    callbackClient = await request.newContext({ timeout: 30_000 });
    const sendSyntheticSandboxCallback = async () => callbackClient!.post(`${gateway}/payment/api/sepay/webhook`, {
      data: rawBody,
      headers: {
        'content-type': 'application/json',
        'x-sepay-timestamp': timestamp,
        'x-sepay-signature': signature,
        'x-trace-id': randomUUID(),
      },
    });
    const firstCallback = await sendSyntheticSandboxCallback();
    if (firstCallback.status() !== 200) throw new Error(`Synthetic development webhook was rejected (${firstCallback.status()}).`);
    expect(await firstCallback.json()).toEqual({ success: true });
    const duplicateCallback = await sendSyntheticSandboxCallback();
    if (duplicateCallback.status() !== 200) throw new Error(`Duplicate development webhook was rejected (${duplicateCallback.status()}).`);
    expect(await duplicateCallback.json()).toEqual({ success: true });

    await expect.poll(async () => {
      const order = await scenario.ok(learner.token, `/payment/api/orders/${orderId}`);
      return order.status;
    }, { timeout: 60_000 }).toBe('COMPLETED');

    await expect.poll(async () => {
      const enrollments = await scenario.ok(learner.token, '/learning/api/my-enrollments');
      return enrollments.filter((entry: { id: string }) => checkoutContent.some((content) => content.id === entry.id)).length;
    }, { timeout: 60_000 }).toBe(2);

    const manifest = await scenario.ok(learner.token, `/learning/api/creator-paths/${path.id}/manifest`);
    expect(manifest.sourceOrderId).toBe(orderId);
    expect(manifest.manifest.entries).toHaveLength(2);
    expect(manifest.manifest.entries.map((entry: { contentId: string }) => entry.contentId).sort())
      .toEqual(checkoutContent.map((content) => content.id).sort());
    expect(manifest.manifest.entries.map((entry: { requestedCourseVersionId: string }) => entry.requestedCourseVersionId).sort())
      .toEqual(checkoutContent.map((content) => content.versionId).sort());
    expect(manifest.manifest.entries.map((entry: { learnedCourseVersionId: string }) => entry.learnedCourseVersionId).sort())
      .toEqual(checkoutContent.map((content) => content.versionId).sort());

    for (const content of checkoutContent) {
      const learning = await scenario.ok(learner.token, `/learning/api/learn/${content.id}`);
      expect(learning.course.courseVersionId).toBe(content.versionId);
    }

    const publicPath = await scenario.ok(learner.token, `/course/api/creator-learning-paths/${pathSlug}`);
    const baseURL = process.env.E2E_BASE_URL || 'http://localhost:3000';
    const readerContext = await browser.newContext({ baseURL });
    const readerErrors: string[] = [];
    try {
      const reader = await readerContext.newPage();
      reader.on('pageerror', (error) => readerErrors.push(error.message));
      await scenario.signIn(reader, learner.email, `/creator-paths/${publicPath.slug}?view=sections`);
      await expect(reader.getByRole('heading', { name: pathTitle })).toBeVisible();
      const [learningPage] = await Promise.all([
        reader.waitForEvent('popup'),
        reader.locator('[id^="creator-path-entry-"]').first().click(),
      ]);
      learningPage.on('pageerror', (error) => readerErrors.push(error.message));
      await expect(learningPage).toHaveURL(new RegExp(`/learn/${checkoutContent[0].id}/lesson/`));
      await expect(reader).toHaveURL(new RegExp(`/creator-paths/${publicPath.slug}`));
      const firstReaderUrl = learningPage.url();

      // Exercise consecutive in-reader transitions before any explicit reload or return to the Path.
      await learningPage.locator('[data-nav="next"]').click();
      await expect(learningPage).toHaveURL(new RegExp(`/learn/${checkoutContent[1].id}/lesson/`));
      await expect(learningPage.locator('[data-nav="prev"]')).toBeVisible();
      await learningPage.locator('[data-nav="prev"]').click();
      await expect(learningPage).toHaveURL(new RegExp(`/learn/${checkoutContent[0].id}/lesson/`));
      await learningPage.locator('[data-nav="next"]').click();
      await expect(learningPage).toHaveURL(new RegExp(`/learn/${checkoutContent[1].id}/lesson/`));
      await expect(learningPage.getByText(/This Bundle second Content development article explains/)).toBeVisible({ timeout: 15_000 });
      expect(learningPage.url()).not.toBe(firstReaderUrl);
      expect(readerErrors).toEqual([]);

      await learningPage.goto('/dashboard/creator-paths');
      await expect(learningPage.getByRole('heading', { name: 'Lộ trình Creator của tôi' })).toBeVisible();
      const continueFirstContent = learningPage.locator(`a[href^="/learn/${checkoutContent[0].id}/lesson/"]`).first();
      await expect(continueFirstContent).toBeVisible();
      await continueFirstContent.click();
      await expect(learningPage).toHaveURL(new RegExp(`/learn/${checkoutContent[0].id}/lesson/`));
      await expect(learningPage.getByText(/This Bundle first Content development article explains/)).toBeVisible({ timeout: 15_000 });
      await learningPage.close();
    } finally {
      await readerContext.close();
    }

    await expect.poll(async () => {
      const earnings = await scenario.ok(creator.token, '/payment/api/instructor/earnings');
      return earnings.filter((earning: { orderId: string }) => earning.orderId === orderId).length;
    }, { timeout: 60_000 }).toBe(1);

    const purchasedPathRevision = manifest.manifest.pathRevision;
    const addedContent = await publishPaidArticle('Added after Path purchase', 500);
    const pathDraft = await readPath();
    const amendedDocument = structuredClone(pathDocument);
    amendedDocument.stages[0].entries.push({
      id: randomUUID(), kind: 'CONTENT', contentId: addedContent.id,
      context: 'Added after the learner purchased the previous Path revision.',
    });
    const savedAmendment = await scenario.ok(creator.token, `/course/api/creator/learning-paths/${path.id}/draft-save`, 'POST', {
      commandId: randomUUID(), expectedRevision: pathDraft.draftRevision, document: amendedDocument,
    });
    const amendedSubmissionPath = await scenario.ok(creator.token, `/course/api/creator/learning-paths/${path.id}/submit`, 'POST', {
      commandId: randomUUID(), expectedRevision: savedAmendment.draftRevision,
    });
    const amendedSubmission = (await readPath()).latestSubmission;
    expect(amendedSubmission.id).toBe(amendedSubmissionPath.submissionId);
    await scenario.ok(scenario.admin, `/course/api/admin/creator-learning-paths/${path.id}/review`, 'POST', {
      commandId: randomUUID(),
      submissionId: amendedSubmission.id,
      expectedRevision: amendedSubmission.revision,
      expectedFingerprint: amendedSubmission.fingerprint,
      decision: 'APPROVE',
      reason: 'Synthetic development review: the added Content is valid in a new Path revision.',
    });
    const approvedAmendment = await readPath();
    await scenario.ok(creator.token, `/course/api/creator/learning-paths/${path.id}/publish`, 'POST', {
      commandId: randomUUID(),
      expectedRevision: approvedAmendment.latestSubmission.draftRevision,
      submissionId: approvedAmendment.latestSubmission.id,
      expectedFingerprint: approvedAmendment.latestSubmission.fingerprint,
    });

    const pinnedManifest = await scenario.ok(learner.token, `/learning/api/creator-paths/${path.id}/manifest`);
    expect(pinnedManifest.manifest.pathRevision).toBe(purchasedPathRevision);
    expect(pinnedManifest.manifest.entries).toHaveLength(2);
    expect(pinnedManifest.manifest.entries.some((entry: { contentId: string }) => entry.contentId === addedContent.id)).toBe(false);
    expect((await scenario.call(learner.token, `/learning/api/learn/${addedContent.id}`)).response.status()).toBe(403);
    const addedContentQuote = await scenario.ok(learner.token, `/payment/api/creator-paths/${path.id}/quote`);
    expect(addedContentQuote.amount).toBe(500);
    expect(addedContentQuote.contents).toHaveLength(3);
    expect(addedContentQuote.contents.find((line: { contentId: string }) => line.contentId === addedContent.id))
      .toMatchObject({ accessAtQuote: 'NEW', chargedAmountVnd: 500 });

    const freeSharedContent = await publishPaidArticle('Free shared-Path Content', 0);
    const secondPathTitle = `${scenario.marker} shared Content free registration`;
    const secondPath = await scenario.ok(creator.token, '/course/api/creator/learning-paths', 'POST', {
      commandId: randomUUID(), expectedRevision: 0,
      document: {
        schemaVersion: 2,
        title: secondPathTitle,
        description: 'A second Path shares one already-owned Content without adding another enrollment.',
        goal: 'Verify shared Content access and register one free Content.',
        targetAudience: 'Development learners verifying shared Path entitlements.',
        prerequisites: [],
        estimatedHours: 0.1,
        stages: [{
          id: randomUUID(), title: 'Shared and free Content', entries: [
            { id: randomUUID(), kind: 'CONTENT', contentId: checkoutContent[0].id, context: 'Already purchased from the first Path.' },
            { id: randomUUID(), kind: 'CONTENT', contentId: freeSharedContent.id, context: 'Free Content added by this second Path.' },
          ],
        }],
      },
    }, 201);
    scenario.paths.push(secondPath.id);
    let secondOwnerPath = await scenario.ok(creator.token, `/course/api/creator/learning-paths/${secondPath.id}`);
    await scenario.ok(creator.token, `/course/api/creator/learning-paths/${secondPath.id}/submit`, 'POST', {
      commandId: randomUUID(), expectedRevision: secondOwnerPath.draftRevision,
    });
    secondOwnerPath = await scenario.ok(creator.token, `/course/api/creator/learning-paths/${secondPath.id}`);
    const secondSubmission = secondOwnerPath.latestSubmission;
    await scenario.ok(scenario.admin, `/course/api/admin/creator-learning-paths/${secondPath.id}/review`, 'POST', {
      commandId: randomUUID(),
      submissionId: secondSubmission.id,
      expectedRevision: secondSubmission.revision,
      expectedFingerprint: secondSubmission.fingerprint,
      decision: 'APPROVE',
      reason: 'Synthetic development review: shared Content ownership and free registration are valid.',
    });
    secondOwnerPath = await scenario.ok(creator.token, `/course/api/creator/learning-paths/${secondPath.id}`);
    await scenario.ok(creator.token, `/course/api/creator/learning-paths/${secondPath.id}/publish`, 'POST', {
      commandId: randomUUID(),
      expectedRevision: secondOwnerPath.latestSubmission.draftRevision,
      submissionId: secondOwnerPath.latestSubmission.id,
      expectedFingerprint: secondOwnerPath.latestSubmission.fingerprint,
    });

    const orderHistoryBeforeFreeRegistration = await scenario.ok(learner.token, '/payment/api/orders/my');
    const enrollmentBeforeFreeRegistration = await scenario.ok(learner.token, '/learning/api/my-enrollments');
    expect(enrollmentBeforeFreeRegistration.filter((entry: { id: string }) => entry.id === checkoutContent[0].id)).toHaveLength(1);
    await scenario.ok(learner.token, `/learning/api/creator-paths/${secondPath.id}/register`, 'POST', { requestKey: randomUUID() }, 201);
    const sharedPathManifest = await scenario.ok(learner.token, `/learning/api/creator-paths/${secondPath.id}/manifest`);
    expect(sharedPathManifest.sourceOrderId).toBeNull();
    expect(sharedPathManifest.manifest.entries.map((entry: { contentId: string }) => entry.contentId).sort())
      .toEqual([checkoutContent[0].id, freeSharedContent.id].sort());
    const enrollmentAfterFreeRegistration = await scenario.ok(learner.token, '/learning/api/my-enrollments');
    expect(enrollmentAfterFreeRegistration.filter((entry: { id: string }) => entry.id === checkoutContent[0].id)).toHaveLength(1);
    expect(enrollmentAfterFreeRegistration.filter((entry: { id: string }) => entry.id === freeSharedContent.id)).toHaveLength(1);
    expect(await scenario.ok(learner.token, '/payment/api/orders/my')).toHaveLength(orderHistoryBeforeFreeRegistration.length);

    const refund = await scenario.ok(scenario.admin, `/payment/api/admin/orders/${orderId}/refund`, 'POST', {
      refundReason: 'Synthetic development acceptance refund; no provider operation is performed.',
    });
    expect(refund.status).toBe('EXECUTION_PENDING');
    const settlementReference = `DEV-UNVERIFIED-${randomUUID()}`;
    const refundConfirmation = await scenario.call(scenario.admin, `/payment/api/admin/refunds/${refund.id}/confirm`, 'POST', { settlementReference });
    expect(refundConfirmation.response.status()).toBe(200);
    expect(refundConfirmation.body.message).toContain('provider settlement remains unverified');
    expect(refundConfirmation.body.data).toMatchObject({ id: refund.id, status: 'CONFIRMED' });
    const duplicateRefundConfirmation = await scenario.call(scenario.admin, `/payment/api/admin/refunds/${refund.id}/confirm`, 'POST', { settlementReference });
    expect(duplicateRefundConfirmation.response.status()).toBe(200);
    expect(duplicateRefundConfirmation.body.message).toContain('already recorded');

    await expect.poll(async () => (await scenario.ok(learner.token, `/payment/api/orders/${orderId}`)).status, { timeout: 60_000 }).toBe('REFUNDED');
    for (const content of checkoutContent) {
      await expect.poll(async () => (await scenario.call(learner.token, `/learning/api/learn/${content.id}`)).response.status(), { timeout: 60_000 }).toBe(403);
    }
    await expect.poll(async () => (await scenario.call(learner.token, `/learning/api/learn/${freeSharedContent.id}`)).response.status(), { timeout: 60_000 }).toBe(200);
    const refundedEarnings = await scenario.ok(creator.token, '/payment/api/instructor/earnings');
    expect(refundedEarnings.find((earning: { orderId: string }) => earning.orderId === orderId)).toMatchObject({ status: 'REFUNDED' });
  } finally {
    await callbackClient?.dispose();
    await scenario.cleanup();
  }
});
