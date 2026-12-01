import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import pg from 'pg';
import { createConsumer, createProducer, CreatorPathOrderCompletedSchema, publishEvent, TOPICS } from '../../../packages/kafka-client/src/index';
import { creatorScenario } from '../helpers/creator-scenario';

async function ownerDb(service: string) {
  const { resolveDevelopmentTarget, verifyDevelopmentTarget } = await new Function('url', 'return import(url)')(
    pathToFileURL(resolve('scripts/lib/development-targets.mjs')).href,
  );
  const target = resolveDevelopmentTarget(service, { includeGenericOverrides: false });
  await verifyDevelopmentTarget(target);
  const db = new pg.Client({ connectionString: target.connectionString });
  await db.connect();
  return db;
}

function headerText(value: Buffer | string | (Buffer | string)[] | undefined): string {
  const first = Array.isArray(value) ? value[0] : value;
  return Buffer.isBuffer(first) ? first.toString('utf8') : typeof first === 'string' ? first : '';
}

const LEARNING_CONSUMER = 'learning-service.enrollment-creator';
const PAYMENT_CONSUMER = 'payment-service.earnings-writer';

test('run-owned synthetic Kafka payment event retries to DLQ and failed Admin replay grants no entitlement @finance', async ({ page }, testInfo) => {
  test.setTimeout(360_000);
  const scenario = await creatorScenario();
  let courseDb: pg.Client | null = null;
  let learningDb: pg.Client | null = null;
  let paymentDb: pg.Client | null = null;
  let platformDb: pg.Client | null = null;
  let observer: Awaited<ReturnType<typeof createConsumer>> | null = null;
  let producer: Awaited<ReturnType<typeof createProducer>> | null = null;
  const learner = await scenario.actor('LEARNER');
  const orderId = randomUUID();
  const syntheticPathId = randomUUID();
  const eventId = randomUUID();
  const traceId = `payment-dlq-${randomUUID()}`;
  const providerTransactionId = `SYNTHETIC-${randomUUID()}`;
  const browserErrors: string[] = [];
  testInfo.annotations.push(
    { type: 'synthetic-kafka-event-id', description: eventId },
    { type: 'synthetic-order-reference', description: orderId },
    { type: 'synthetic-path-reference-id', description: syntheticPathId },
    { type: 'synthetic-trace-id', description: traceId },
    { type: 'synthetic-provider-transaction-id', description: providerTransactionId },
    { type: 'payment-evidence-boundary', description: 'No Payment order or provider callback is created; this is a synthetic Kafka failure fixture.' },
  );
  page.on('pageerror', (error) => browserErrors.push(error.name));

  try {
    const course = await scenario.article('CONTENT', false, 'Payment Kafka DRAFT DLQ');
    courseDb = await ownerDb('course');
    learningDb = await ownerDb('learning');
    paymentDb = await ownerDb('payment');
    platformDb = await ownerDb('platform');
    testInfo.annotations.push({ type: 'run-owned-course-id', description: course.id });

    const outcome = 'Explain bounded retries with an idempotency key.';
    const draftPromise = {
      outcomes: [outcome],
      targetLearners: ['Beginning web developers'],
      prerequisites: ['Basic HTTP'],
      workload: 'Ten minutes reading and practice.',
      language: 'en',
      guidedLearningMinutes: 10,
      optionalPracticeMinutes: null,
      completionSummary: 'DRAFT snapshot retained for payment retry and DLQ acceptance.',
      accessibilitySummary: 'Readable text, no media required.',
      supportPromise: { hasDirectSupport: false, supportTermsSummary: 'Self-paced technical fixture.' },
    };
    const outcomeMappings = [{
      outcome,
      lessonKeys: [`lesson:${course.lessonId}`],
      assessmentVersionIds: [],
      assessmentEvidence: [],
    }];
    const thumbnail = `${process.env.E2E_BASE_URL || 'http://localhost:3000'}/nexedu-logo.svg`;
    const currentCourse = await scenario.readCourse(course.id);
    await scenario.ok(scenario.creator.token, `/course/api/courses/${course.id}`, 'PUT', {
      expectedRevision: currentCourse.draftRevision,
      thumbnail,
      authoringDraft: {
        promise: draftPromise,
        completionPolicy: { requiredAssessmentKeys: [], outcomeMappings },
      },
    });
    const publishInput = {
      completionMode: 'CONTENT_ONLY',
      requiredAssessmentKeys: [],
      outcomeMappings,
      thumbnail,
      promise: draftPromise,
    };
    const preflight = await scenario.ok(scenario.creator.token, `/course/api/instructor/courses/${course.id}/publish-preflight`, 'POST', publishInput);
    expect(preflight.ready).toBe(true);
    expect(preflight.blockers).toEqual([]);
    const submission = await scenario.ok(scenario.creator.token, `/course/api/instructor/courses/${course.id}/submissions`, 'POST', {
      commandId: randomUUID(),
      expectedRevision: preflight.draftRevision,
      expectedSourceFingerprint: preflight.sourceFingerprint,
      publishInput,
    }, 201);
    expect(submission.status).toBe('SUBMITTED');
    const draftVersionId = submission.courseVersionId as string;
    testInfo.annotations.push(
      { type: 'run-owned-draft-course-version-id', description: draftVersionId },
      { type: 'run-owned-course-review-submission-id', description: submission.submissionId },
    );
    const version = await courseDb.query('SELECT id, status FROM course_versions WHERE id = $1 AND course_id = $2', [draftVersionId, course.id]);
    expect(version.rows).toEqual([{ id: draftVersionId, status: 'DRAFT' }]);

    const now = new Date().toISOString();
    const eventData = {
      order_id: orderId,
      user_id: learner.id,
      creator_id: scenario.creator.id,
      creator_path_id: syntheticPathId,
      path_revision: 1,
      path_fingerprint: '0'.repeat(64),
      path_title: `${scenario.marker} synthetic DLQ path reference`,
      learning_mode: 'FREE' as const,
      content_order: [course.id],
      entries: [{
        line_id: randomUUID(),
        content_id: course.id,
        course_version_id: draftVersionId,
        content_title: course.title,
        content_slug: course.slug ?? null,
        unit_price_vnd: 1_000,
        charged_amount_vnd: 1_000,
        access_at_quote: 'NEW' as const,
      }],
      amount: 1_000,
      currency: 'VND',
      payment_method: 'sepay' as const,
      payment_reference: `NEX${randomUUID().replaceAll('-', '').slice(0, 30).toUpperCase()}`,
      provider_transaction_id: providerTransactionId,
      paid_at: now,
      instructor_share_ratio: 0.7,
      platform_fee_ratio: 0.3,
    };
    expect(CreatorPathOrderCompletedSchema.safeParse(eventData).success).toBe(true);

    const retryTopics = [TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_30S, TOPICS.CREATOR_PATH_ORDER_COMPLETED_RETRY_30S_2];
    const observedRetries = new Map<string, Map<string, { retryCount: string; dueAt: string; publishedAt: number }>>();
    const observedDeadLetters = new Map<string, { retryCount: string; failureCode: string; originalTopic: string }>();
    observer = await createConsumer(`nexedu-e2e-payment-dlq-${randomUUID()}`);
    let observerJoined = false;
    observer.on(observer.events.GROUP_JOIN, () => { observerJoined = true; });
    for (const topic of [...retryTopics, TOPICS.DEAD_LETTER]) await observer.subscribe({ topic, fromBeginning: false });
    await observer.run({
      eachMessage: async ({ topic, message }) => {
        const headers = message.headers;
        if (headerText(headers?.['x-event-id']) !== eventId) return;
        const consumerId = headerText(headers?.['x-consumer-id']);
        if (topic === TOPICS.DEAD_LETTER) {
          observedDeadLetters.set(consumerId, {
            retryCount: headerText(headers?.['x-retry-count']),
            failureCode: headerText(headers?.['x-failure-code']),
            originalTopic: headerText(headers?.['x-original-topic']),
          });
          return;
        }
        const byConsumer = observedRetries.get(consumerId) ?? new Map();
        byConsumer.set(topic, {
          retryCount: headerText(headers?.['x-retry-count']),
          dueAt: headerText(headers?.['x-due-at']),
          publishedAt: Number(message.timestamp),
        });
        observedRetries.set(consumerId, byConsumer);
      },
    });
    await expect.poll(() => observerJoined, { timeout: 15_000 }).toBe(true);
    producer = await createProducer();
    await publishEvent(producer, TOPICS.CREATOR_PATH_ORDER_COMPLETED, eventData, { eventId, traceId, key: orderId });

    const consumers = [LEARNING_CONSUMER, PAYMENT_CONSUMER];
    for (const consumerId of consumers) {
      for (const [index, topic] of retryTopics.entries()) {
        await expect.poll(
          () => observedRetries.get(consumerId)?.get(topic) ?? null,
          { timeout: 95_000, intervals: [500, 1_000, 2_000] },
        ).not.toBeNull();
        const retry = observedRetries.get(consumerId)!.get(topic)!;
        expect(retry.retryCount).toBe(String(index + 1));
        const delay = Date.parse(retry.dueAt) - retry.publishedAt;
        expect(delay).toBeGreaterThanOrEqual(28_000);
        expect(delay).toBeLessThanOrEqual(31_000);
      }
      await expect.poll(
        () => observedDeadLetters.get(consumerId) ?? null,
        { timeout: 95_000, intervals: [500, 1_000, 2_000] },
      ).toMatchObject({ retryCount: '2', failureCode: 'HANDLER_FAILED', originalTopic: TOPICS.CREATOR_PATH_ORDER_COMPLETED });
    }

    await expect.poll(async () => {
      const result = await learningDb!.query(
        `SELECT id, consumer_id, event_id, trace_id, retry_count, status
           FROM failed_events WHERE topic = $1 AND event_id = $2 ORDER BY consumer_id`,
        [TOPICS.CREATOR_PATH_ORDER_COMPLETED, eventId],
      );
      return result.rows as Array<{ id: string; consumer_id: string; event_id: string; trace_id: string; retry_count: number; status: string }>;
    }, { timeout: 45_000, intervals: [500, 1_000, 2_000] }).toMatchObject([
      { consumer_id: LEARNING_CONSUMER, event_id: eventId, trace_id: traceId, retry_count: 2, status: 'PENDING' },
      { consumer_id: PAYMENT_CONSUMER, event_id: eventId, trace_id: traceId, retry_count: 2, status: 'PENDING' },
    ]);

    const failedEventsResult = await learningDb.query(
      `SELECT id, consumer_id, retry_count, status FROM failed_events WHERE topic = $1 AND event_id = $2 ORDER BY consumer_id`,
      [TOPICS.CREATOR_PATH_ORDER_COMPLETED, eventId],
    );
    const learningFailure = failedEventsResult.rows.find((row) => row.consumer_id === LEARNING_CONSUMER);
    const paymentFailure = failedEventsResult.rows.find((row) => row.consumer_id === PAYMENT_CONSUMER);
    if (!learningFailure || !paymentFailure) throw new Error('Both run-owned Learning and Payment DLQ projections must be present.');
    testInfo.annotations.push(
      { type: 'learning-failed-event-id', description: learningFailure.id },
      { type: 'payment-earnings-failed-event-id', description: paymentFailure.id },
    );

    await expect.poll(async () => {
      const result = await platformDb!.query(
        `SELECT id FROM notifications WHERE event_id = $1 AND user_id = $2 AND type = 'PAYMENT_SUCCESS'`,
        [eventId, learner.id],
      );
      return result.rows[0]?.id ?? null;
    }, { timeout: 30_000, intervals: [500, 1_000, 2_000] }).not.toBeNull();
    const projectedNotification = await platformDb.query(
      `SELECT id FROM notifications WHERE event_id = $1 AND user_id = $2 AND type = 'PAYMENT_SUCCESS'`,
      [eventId, learner.id],
    );
    testInfo.annotations.push({ type: 'platform-synthetic-payment-notification-id', description: projectedNotification.rows[0].id as string });

    const beforeReplay = await learningDb.query(
      `SELECT
        (SELECT count(*)::int FROM creator_path_enrollment_manifests WHERE request_key = $1) AS manifests,
        (SELECT count(*)::int FROM enrollment_entitlement_sources WHERE source_type = 'PATH_ORDER' AND source_id = $1) AS entitlements,
        (SELECT count(*)::int FROM enrollments WHERE order_id = $1) AS enrollments`,
      [orderId],
    );
    expect(beforeReplay.rows[0]).toEqual({ manifests: 0, entitlements: 0, enrollments: 0 });
    const paymentEffects = await paymentDb.query(
      `SELECT
        (SELECT count(*)::int FROM orders WHERE id = $1) AS orders,
        (SELECT count(*)::int FROM instructor_earnings WHERE order_id = $1) AS earnings`,
      [orderId],
    );
    expect(paymentEffects.rows[0]).toEqual({ orders: 0, earnings: 0 });

    await scenario.signIn(page, process.env.E2E_ADMIN_EMAIL!, '/admin/system');
    const row = page.getByRole('row').filter({ hasText: traceId }).filter({ hasText: 'Mở quyền học' });
    await expect(row).toBeVisible({ timeout: 30_000 });
    await page.setViewportSize({ width: 390, height: 844 });
    const retry = row.getByRole('button', { name: 'Thử lại', exact: true });
    await expect(retry).toBeEnabled();
    await expect.poll(() => retry.evaluate((button) => button.getBoundingClientRect().right <= window.innerWidth)).toBe(true);
    await retry.click();
    const confirmation = page.getByRole('dialog');
    await expect(confirmation).toBeVisible();
    await confirmation.getByRole('button', { name: 'Xác nhận', exact: true }).click();
    await expect(page.getByText('Chưa xử lý lại được sự kiện', { exact: true })).toBeVisible();
    await expect.poll(async () => {
      const result = await learningDb!.query('SELECT status, retry_count FROM failed_events WHERE id = $1', [learningFailure.id]);
      return result.rows[0];
    }, { timeout: 30_000, intervals: [500, 1_000, 2_000] }).toMatchObject({ status: 'FAILED_AGAIN', retry_count: 3 });
    await page.reload();
    const failedAgainRow = page.getByRole('row').filter({ hasText: traceId }).filter({ hasText: 'Mở quyền học' });
    await expect(failedAgainRow).toBeVisible({ timeout: 30_000 });
    await expect(failedAgainRow.getByText('Thử lại thất bại', { exact: true })).toBeVisible();
    expect(browserErrors).toEqual([]);

    const auditRows = await learningDb.query(
      `SELECT id, action FROM support_action_audits
        WHERE resource_type = 'FAILED_EVENT' AND resource_id = $1 ORDER BY created_at`,
      [learningFailure.id],
    );
    expect(auditRows.rows.map((row) => row.action)).toEqual(['DLQ_REPLAY_CLAIMED', 'DLQ_REPLAY_FAILED']);
    for (const audit of auditRows.rows) testInfo.annotations.push({ type: 'retained-learning-dlq-audit-id', description: audit.id as string });
    const afterReplay = await learningDb.query(
      `SELECT
        (SELECT count(*)::int FROM creator_path_enrollment_manifests WHERE request_key = $1) AS manifests,
        (SELECT count(*)::int FROM enrollment_entitlement_sources WHERE source_type = 'PATH_ORDER' AND source_id = $1) AS entitlements,
        (SELECT count(*)::int FROM enrollments WHERE order_id = $1) AS enrollments`,
      [orderId],
    );
    expect(afterReplay.rows[0]).toEqual({ manifests: 0, entitlements: 0, enrollments: 0 });
  } finally {
    await observer?.disconnect().catch(() => undefined);
    await producer?.disconnect().catch(() => undefined);
    await courseDb?.end().catch(() => undefined);
    await learningDb?.end().catch(() => undefined);
    await paymentDb?.end().catch(() => undefined);
    await platformDb?.end().catch(() => undefined);
    await scenario.cleanup();
  }
});
