import { createHmac, randomUUID } from 'node:crypto';
import { execFile } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { createConsumer, TOPICS } from '../../../packages/kafka-client/src/index';
import { expect, request, test, type BrowserContext, type Page } from '@playwright/test';
import { creatorScenario } from '../helpers/creator-scenario';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });

async function ownerDb(service: string) {
  const { resolveDevelopmentTarget, verifyDevelopmentTarget } = await new Function('url', 'return import(url)')(
    pathToFileURL(path.resolve('scripts/lib/development-targets.mjs')).href,
  );
  const target = resolveDevelopmentTarget(service, { includeGenericOverrides: false });
  await verifyDevelopmentTarget(target);
  const db = new pg.Client({ connectionString: target.connectionString });
  await db.connect();
  return db;
}

function runCourseDatabase(action: 'start' | 'stop'): Promise<void> {
  return new Promise((resolve, reject) => {
    execFile('docker', ['compose', action, 'course-db'], {
      cwd: process.cwd(),
      timeout: 30_000,
      windowsHide: true,
    }, (error) => {
      if (error) reject(new Error(`Could not ${action} the local Course database for retry acceptance.`));
      else resolve();
    });
  });
}

async function courseDatabaseReadyStatus(): Promise<number> {
  try {
    return (await fetch('http://localhost:3002/readyz', { signal: AbortSignal.timeout(2_000) })).status;
  } catch {
    return 0;
  }
}

function kafkaHeaderText(value: Buffer | string | (Buffer | string)[] | undefined): string {
  const first = Array.isArray(value) ? value[0] : value;
  return Buffer.isBuffer(first) ? first.toString('utf8') : typeof first === 'string' ? first : '';
}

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
  let orderContext: BrowserContext | null = null;
  let orderPage: Page | null = null;
  let retryObserver: Awaited<ReturnType<typeof createConsumer>> | null = null;
  let learningDb: Awaited<ReturnType<typeof ownerDb>> | null = null;
  let failedEventId: string | null = null;
  let courseDatabaseNeedsRecovery = false;

  try {
    learningDb = await ownerDb('learning');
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

    await scenario.courseBudget(65);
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
    let orderId = '';
    let paymentCode = '';
    let orderAmount = 0;
    orderContext = await browser.newContext({ baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000' });
    try {
      orderPage = await orderContext.newPage();
      await scenario.signIn(orderPage, learner.email, `/creator-paths/${pathSlug}`);
      await expect(orderPage).toHaveURL(new RegExp(`/creator-paths/${pathSlug}`));
      await expect(orderPage.getByRole('heading', { name: 'Mua trọn lộ trình một lần', exact: true })).toBeVisible();
      await orderPage.getByRole('button', { name: 'Mua trọn lộ trình một lần', exact: true }).click();
      await expect(orderPage.getByRole('dialog').getByText('3.000đ', { exact: true })).toBeVisible();
      const initialOrders = await scenario.ok(learner.token, '/payment/api/orders/my');
      expect(initialOrders.filter((order: { productType: string; creatorPathId: string }) =>
        order.productType === 'CREATOR_PATH' && order.creatorPathId === path.id)).toHaveLength(0);
      const createOrderButton = orderPage.getByRole('button', { name: 'Tạo đơn và thanh toán một lần', exact: true });
      await runCourseDatabase('stop');
      courseDatabaseNeedsRecovery = true;
      await expect.poll(courseDatabaseReadyStatus, { timeout: 15_000 }).toBe(503);
      await createOrderButton.click();
      const quoteFailure = orderPage.getByRole('dialog').getByRole('alert');
      await expect(quoteFailure).toContainText('Dịch vụ tạm thời chưa xử lý được yêu cầu. Hãy thử lại sau.');
      await expect(orderPage.getByRole('dialog').getByText('3.000đ', { exact: true })).toBeVisible();
      await expect(createOrderButton).toBeDisabled();
      const ordersAfterFailedCreate = await scenario.ok(learner.token, '/payment/api/orders/my');
      expect(ordersAfterFailedCreate.filter((order: { productType: string; creatorPathId: string }) =>
        order.productType === 'CREATOR_PATH' && order.creatorPathId === path.id)).toHaveLength(0);

      await runCourseDatabase('start');
      await expect.poll(courseDatabaseReadyStatus, { timeout: 60_000, intervals: [500, 1_000, 2_000] }).toBe(200);
      courseDatabaseNeedsRecovery = false;
      await orderPage.getByRole('button', { name: 'Lấy báo giá mới', exact: true }).click();
      await expect(quoteFailure).toHaveCount(0);
      await expect(orderPage.getByRole('dialog').getByText('3.000đ', { exact: true })).toBeVisible();
      await createOrderButton.click();
      await expect(orderPage.getByRole('dialog').getByText('Thanh toán kiểm thử · Không chuyển tiền thật', { exact: true })).toBeVisible();
      await expect(orderPage.getByRole('dialog').locator('img')).toHaveCount(0);
      const pathOrders = await scenario.ok(learner.token, '/payment/api/orders/my');
      const matchingPathOrders = pathOrders.filter((order: { productType: string; creatorPathId: string }) =>
        order.productType === 'CREATOR_PATH' && order.creatorPathId === path.id);
      expect(matchingPathOrders).toHaveLength(1);
      const listedOrder = matchingPathOrders[0];
      expect(listedOrder.amount).toBe(3_000);
      expect(listedOrder.productType).toBe('CREATOR_PATH');
      orderId = listedOrder.id as string;
      const createdOrder = await scenario.ok(learner.token, `/payment/api/orders/${orderId}`);
      expect(createdOrder.status).toBe('PENDING');
      expect(createdOrder.lines).toHaveLength(2);
      expect(createdOrder.lines.map((line: { courseVersionId: string }) => line.courseVersionId).sort())
        .toEqual(checkoutContent.map((content) => content.versionId).sort());
      paymentCode = (await orderPage.getByRole('dialog').locator('strong.font-mono').textContent())?.trim() || '';
      orderAmount = createdOrder.amount;
      expect(paymentCode).toBeTruthy();
      const concurrentAttempts = await Promise.all([
        scenario.call(learner.token, orderPath, 'POST', { quoteId: quote.quoteId }),
        scenario.call(learner.token, orderPath, 'POST', { quoteId: quote.quoteId }),
      ]);
      expect(concurrentAttempts.some((attempt) => attempt.response.status() === 200)).toBe(true);
      expect(concurrentAttempts.every((attempt) => [200, 409].includes(attempt.response.status()))).toBe(true);
      const staleAttempt = concurrentAttempts.find((attempt) => attempt.response.status() === 409);
      if (staleAttempt) {
        expect(staleAttempt.body.data.quote?.quoteId).toBeTruthy();
        const retriedOrder = await scenario.ok(learner.token, orderPath, 'POST', {
          quoteId: staleAttempt.body.data.quote.quoteId,
        }, 200);
        expect(retriedOrder.orderId).toBe(orderId);
      }
      for (const attempt of concurrentAttempts.filter((entry) => entry.response.status() === 200)) {
        expect(attempt.body.data.orderId).toBe(orderId);
      }
      const afterPendingRetry = await scenario.ok(learner.token, '/payment/api/orders/my');
      expect(afterPendingRetry.filter((order: { productType: string; creatorPathId: string }) =>
        order.productType === 'CREATOR_PATH' && order.creatorPathId === path.id)).toHaveLength(1);
    } catch (error) {
      await orderContext.close();
      orderContext = null;
      orderPage = null;
      throw error;
    }

    const callbackPayload = {
      id: `DEV-${randomUUID()}`,
      accountNumber: paymentConfig!.accountNumber,
      code: paymentCode!,
      transferType: 'in',
      transferAmount: orderAmount,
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
    retryObserver = await createConsumer('nexedu-e2e-creator-path-retry-observer');
    let observerJoined = false;
    retryObserver.on(retryObserver.events.GROUP_JOIN, () => { observerJoined = true; });
    const observedRetries = new Map<string, { retryCount: string; dueAt: string; publishedAt: number }>();
    let observedDeadLetter: { retryCount: string; failureCode: string; originalTopic: string } | null = null;
    for (const topic of [
      TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_30S,
      TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_30S_2,
      TOPICS.DEAD_LETTER,
    ]) {
      await retryObserver.subscribe({ topic, fromBeginning: false });
    }
    await retryObserver.run({
      eachMessage: async ({ topic, message }) => {
        try {
          const envelope = JSON.parse(message.value?.toString('utf8') || '{}') as { data?: { order_id?: unknown } };
          if (envelope.data?.order_id !== orderId) return;
          if (topic === TOPICS.DEAD_LETTER) {
            observedDeadLetter = {
              retryCount: kafkaHeaderText(message.headers?.['x-retry-count']),
              failureCode: kafkaHeaderText(message.headers?.['x-failure-code']),
              originalTopic: kafkaHeaderText(message.headers?.['x-original-topic']),
            };
          } else {
            observedRetries.set(topic, {
              retryCount: kafkaHeaderText(message.headers?.['x-retry-count']),
              dueAt: kafkaHeaderText(message.headers?.['x-due-at']),
              publishedAt: Number(message.timestamp),
            });
          }
        } catch {
          // Ignore unrelated or malformed messages on these shared topics.
        }
      },
    });
    await expect.poll(() => observerJoined, { timeout: 15_000 }).toBe(true);

    await runCourseDatabase('stop');
    courseDatabaseNeedsRecovery = true;
    await expect.poll(courseDatabaseReadyStatus, { timeout: 15_000 }).toBe(503);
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

    if (!orderPage) throw new Error('The checkout browser page was not available for fulfillment verification.');
    await expect(orderPage.getByRole('status').filter({ hasText: 'Đã nhận thanh toán. Đang chờ Learning xác nhận quyền cho tất cả Content…' }))
      .toBeVisible({ timeout: 30_000 });

    await expect.poll(
      () => observedRetries.get(TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_30S) ?? null,
      { timeout: 75_000, intervals: [250, 500, 1_000] },
    ).not.toBeNull();
    const firstRetry = observedRetries.get(TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_30S)!;
    expect(firstRetry.retryCount).toBe('1');
    const firstDueAt = Date.parse(firstRetry.dueAt);
    expect(firstDueAt - firstRetry.publishedAt).toBeGreaterThanOrEqual(28_000);
    expect(firstDueAt - firstRetry.publishedAt).toBeLessThanOrEqual(31_000);

    await expect.poll(
      () => observedRetries.get(TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_30S_2) ?? null,
      { timeout: 75_000, intervals: [250, 500, 1_000] },
    ).not.toBeNull();
    const secondRetry = observedRetries.get(TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_30S_2)!;
    expect(secondRetry.retryCount).toBe('2');
    const secondDueAt = Date.parse(secondRetry.dueAt);
    expect(secondDueAt - secondRetry.publishedAt).toBeGreaterThanOrEqual(28_000);
    expect(secondDueAt - secondRetry.publishedAt).toBeLessThanOrEqual(31_000);

    await expect.poll(() => observedDeadLetter, { timeout: 75_000, intervals: [250, 500, 1_000] }).not.toBeNull();
    expect(observedDeadLetter).toMatchObject({ retryCount: '2', originalTopic: TOPICS.CREATOR_PATH_ORDER_COMPLETED });
    let failedEvent: { id: string; trace_id: string; retry_count: number; status: string } | null = null;
    await expect.poll(async () => {
      const result = await learningDb!.query(
        `SELECT id, trace_id, retry_count, status FROM failed_events
          WHERE topic = $1 AND consumer_id = 'learning-service.enrollment-creator' AND original_key = $2
          ORDER BY created_at DESC LIMIT 1`,
        [TOPICS.CREATOR_PATH_ORDER_COMPLETED, orderId],
      );
      failedEvent = result.rows[0] as { id: string; trace_id: string; retry_count: number; status: string } | undefined ?? null;
      return failedEvent?.status ?? null;
    }, { timeout: 30_000, intervals: [250, 500, 1_000] }).toBe('PENDING');
    if (!failedEvent) throw new Error('The exhausted Creator Path event was not persisted by the Learning DLQ processor.');
    failedEventId = failedEvent.id;
    expect(failedEvent).toMatchObject({ retry_count: 2, status: 'PENDING' });
    const unreleasedEntitlements = await learningDb.query(
      `SELECT count(*)::int AS count FROM enrollment_entitlement_sources
        WHERE source_type = 'PATH_ORDER' AND source_id = $1`,
      [orderId],
    );
    expect(unreleasedEntitlements.rows[0].count).toBe(0);
    const missingPathManifest = await learningDb.query(
      'SELECT count(*)::int AS count FROM creator_path_enrollment_manifests WHERE request_key = $1',
      [orderId],
    );
    expect(missingPathManifest.rows[0].count).toBe(0);

    await runCourseDatabase('start');
    await expect.poll(courseDatabaseReadyStatus, { timeout: 60_000, intervals: [500, 1_000, 2_000] }).toBe(200);
    courseDatabaseNeedsRecovery = false;
    await scenario.signIn(orderPage, process.env.E2E_ADMIN_EMAIL!, '/admin/system');
    const failedEventRow = orderPage.getByRole('row').filter({ hasText: failedEvent.trace_id });
    await expect(failedEventRow).toBeVisible({ timeout: 30_000 });
    await failedEventRow.getByRole('button', { name: 'Thử lại', exact: true }).click();
    const replayConfirmation = orderPage.getByRole('dialog');
    await expect(replayConfirmation).toBeVisible();
    await replayConfirmation.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await expect(orderPage.getByText('Đã xử lý lại sự kiện', { exact: true })).toBeVisible();
    await expect.poll(async () => {
      const result = await learningDb!.query('SELECT status, retry_count FROM failed_events WHERE id = $1', [failedEvent.id]);
      return result.rows[0];
    }, { timeout: 30_000, intervals: [250, 500, 1_000] }).toMatchObject({ status: 'REPLAYED', retry_count: 3 });
    await scenario.signIn(orderPage, learner.email, `/creator-paths/${pathSlug}`);
    await expect(orderPage.getByRole('link', { name: 'Vào học', exact: true })).toBeVisible({ timeout: 30_000 });
    const initialPage = await orderPage.request.get(`/creator-paths/${pathSlug}`);
    expect(initialPage.ok()).toBe(true);
    const initialHtml = await initialPage.text();
    expect(/<a\b[^>]*href="\/learn\/[^"]+"[^>]*>(?:(?!<\/a>)[\s\S])*?Vào học<\/a>/.test(initialHtml)).toBe(true);
    expect(initialHtml.includes('Mua trọn lộ trình một lần')).toBe(false);

    await orderContext?.close();
    orderContext = null;
    orderPage = null;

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
      const firstContentLink = reader.locator(`a[id^="creator-path-entry-"][href^="/learn/${checkoutContent[0].id}/lesson/"]`).first();
      await expect(firstContentLink).toBeVisible({ timeout: 30_000 });
      const [learningPage] = await Promise.all([
        reader.waitForEvent('popup'),
        firstContentLink.click(),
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
      const purchasedPath = learningPage.locator('details').filter({ hasText: pathTitle }).first();
      await purchasedPath.locator('summary').click();
      const continueFirstContent = purchasedPath.locator(`a[href^="/learn/${checkoutContent[0].id}/lesson/"]`).first();
      await expect(continueFirstContent).toBeVisible();
      const [continuedContentPage] = await Promise.all([
        learningPage.waitForEvent('popup'),
        continueFirstContent.click(),
      ]);
      await expect(continuedContentPage).toHaveURL(new RegExp(`/learn/${checkoutContent[0].id}/lesson/`));
      await expect(continuedContentPage.getByText(/This Bundle first Content development article explains/)).toBeVisible({ timeout: 15_000 });
      await continuedContentPage.close();
      await learningPage.close();
    } finally {
      await readerContext.close();
    }

    await expect.poll(async () => {
      const earnings = await scenario.ok(creator.token, '/payment/api/instructor/earnings');
      return earnings.filter((earning: { orderId: string }) => earning.orderId === orderId).length;
    }, { timeout: 60_000 }).toBe(1);

    await scenario.courseBudget(65);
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

    await scenario.courseBudget(65);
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
    if (courseDatabaseNeedsRecovery) {
      await runCourseDatabase('start');
      await expect.poll(courseDatabaseReadyStatus, { timeout: 60_000, intervals: [500, 1_000, 2_000] }).toBe(200);
      courseDatabaseNeedsRecovery = false;
    }
    await retryObserver?.disconnect().catch(() => undefined);
    if (failedEventId && learningDb) {
      await learningDb.query(
        `DELETE FROM support_action_audits WHERE resource_type = 'FAILED_EVENT' AND resource_id = $1`,
        [failedEventId],
      ).catch(() => undefined);
      await learningDb.query('DELETE FROM failed_events WHERE id = $1', [failedEventId]).catch(() => undefined);
    }
    await learningDb?.end().catch(() => undefined);
    await orderContext?.close().catch(() => undefined);
    await callbackClient?.dispose();
    await scenario.cleanup();
  }
});
