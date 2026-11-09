import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { creatorScenario } from '../helpers/creator-scenario';
import { PrismaClient as PaymentPrisma } from '../../../services/payment-service/src/generated/prisma/index.js';
import {
  enqueuePaymentCompletedOutbox,
  prunePublishedPaymentOutboxPayloads,
} from '../../../services/payment-service/src/lib/outbox.js';

const PAYMENT_ORDER_COMPLETED = 'payment.order.completed';
const ENROLLMENT_CREATED = 'learning.enrollment.created';

async function ownerTarget(service: string) {
  const { resolveDevelopmentTarget, verifyDevelopmentTarget } = await new Function('url', 'return import(url)')(
    pathToFileURL(resolve('scripts/lib/development-targets.mjs')).href,
  );
  const target = resolveDevelopmentTarget(service, { includeGenericOverrides: false });
  await verifyDevelopmentTarget(target);
  return target;
}

async function ownerDb(service: string) {
  const target = await ownerTarget(service);
  const db = new pg.Client({ connectionString: target.connectionString });
  await db.connect();
  return db;
}

test('Admin replays a failed paid-order event and verifies the learner entitlement in the real UI @finance', async ({ page }) => {
  test.setTimeout(240_000);
  const scenario = await creatorScenario();
  const learner = await scenario.actor('LEARNER');
  const learning = await ownerDb('learning');
  const courseDb = await ownerDb('course');
  const notification = await ownerDb('notification');
  const paymentTarget = await ownerTarget('payment');
  const payment = new PaymentPrisma({ datasources: { db: { url: paymentTarget.connectionString } } });
  const orderId = randomUUID();
  const failedEventId = randomUUID();
  const eventId = randomUUID();
  const traceId = `finance-dlq-${randomUUID()}`;
  const providerTransactionId = `SYNTHETIC-${randomUUID()}`;
  const now = new Date().toISOString();
  const browserErrors: string[] = [];
  let failedRowSeeded = false;
  let paymentOutboxSeeded = false;
  let courseId: string | null = null;
  const previousPayloadTtlStartAt = process.env.PAYMENT_OUTBOX_PAYLOAD_TTL_START_AT;
  page.on('pageerror', (error) => browserErrors.push(error.name));

  try {
    const courseResult = await courseDb.query(
      `SELECT c.id, c.instructor_id, cv.id AS active_version_id
         FROM courses c
         JOIN course_versions cv ON cv.course_id = c.id AND cv.status = 'PUBLISHED'
        WHERE c.status = 'PUBLISHED' AND c.creator_resource_kind = 'COURSE'
        ORDER BY c.created_at ASC, cv.version_number DESC
        LIMIT 1`,
    );
    expect(courseResult.rowCount).toBe(1);
    const course = courseResult.rows[0] as { id: string; instructor_id: string; active_version_id: string };
    courseId = course.id;
    const eventData = {
      order_id: orderId,
      user_id: learner.id,
      course_id: course.id,
      course_version_id: course.active_version_id,
      instructor_id: course.instructor_id,
      amount: 1_000,
      currency: 'VND',
      payment_method: 'sepay' as const,
      payment_reference: `NEX${randomUUID().replaceAll('-', '').slice(0, 30).toUpperCase()}`,
      provider_transaction_id: providerTransactionId,
      paid_at: now,
      instructor_share_ratio: 0.7,
      platform_fee_ratio: 0.3,
    };
    const payload = {
      event_id: eventId,
      event_type: PAYMENT_ORDER_COMPLETED,
      schema_version: 1,
      timestamp: now,
      trace_id: traceId,
      data: eventData,
    };

    const publishedAt = new Date(Date.now() - 8 * 24 * 60 * 60 * 1_000);
    process.env.PAYMENT_OUTBOX_PAYLOAD_TTL_START_AT = new Date(publishedAt.getTime() - 24 * 60 * 60 * 1_000).toISOString();
    await payment.outboxEvent.create({
      data: {
        id: eventId,
        topic: PAYMENT_ORDER_COMPLETED,
        eventKey: orderId,
        dedupeKey: `payment.order.completed:${orderId}`,
        payload: eventData,
        status: 'PUBLISHED',
        publishedAt,
        traceId,
      },
    });
    paymentOutboxSeeded = true;
    expect(await prunePublishedPaymentOutboxPayloads(new Date(), payment)).toBe(1);
    const prunedEvent = await payment.outboxEvent.findUnique({
      where: { id: eventId },
      select: { id: true, topic: true, dedupeKey: true, publishedAt: true, payload: true, payloadPrunedAt: true },
    });
    expect(prunedEvent).toMatchObject({
      id: eventId,
      topic: PAYMENT_ORDER_COMPLETED,
      dedupeKey: `payment.order.completed:${orderId}`,
      payload: null,
      payloadPrunedAt: expect.any(Date),
    });
    expect(prunedEvent?.publishedAt?.toISOString()).toBe(publishedAt.toISOString());
    await expect(enqueuePaymentCompletedOutbox(payment, eventData, traceId)).resolves.toEqual({ id: eventId, created: false });

    await learning.query(
      `INSERT INTO failed_events
        (id, topic, consumer_id, event_id, trace_id, original_key, payload, error_message, retry_count, status, created_at)
       VALUES ($1, $2, 'learning-service.enrollment-creator', $3, $4, $5, $6::jsonb, 'HANDLER_FAILED', 3, 'PENDING', NOW())`,
      [failedEventId, PAYMENT_ORDER_COMPLETED, eventId, traceId, orderId, JSON.stringify(payload)],
    );
    failedRowSeeded = true;

    await scenario.signIn(page, process.env.E2E_ADMIN_EMAIL!, '/admin/system');
    const row = page.getByRole('row').filter({ hasText: traceId });
    await expect(row).toBeVisible({ timeout: 30_000 });
    await page.setViewportSize({ width: 390, height: 844 });
    const statusFilter = page.getByRole('combobox', { name: 'Lọc theo trạng thái' });
    const topicFilter = page.getByRole('combobox', { name: 'Lọc theo loại sự kiện' });
    const statusBounds = (await statusFilter.boundingBox())!;
    const topicBounds = (await topicFilter.boundingBox())!;
    expect(statusBounds.y + statusBounds.height).toBeLessThanOrEqual(topicBounds.y);
    const retry = row.getByRole('button', { name: 'Thử lại', exact: true });
    await expect(retry).toBeEnabled();
    await expect.poll(() => retry.evaluate((button) => button.getBoundingClientRect().right <= window.innerWidth)).toBe(true);
    await retry.click();
    const confirmation = page.getByRole('dialog');
    await expect(confirmation).toBeVisible();
    const confirm = confirmation.getByRole('button', { name: 'Xác nhận', exact: true });
    await expect(confirm).toBeEnabled();
    await expect(confirmation.getByRole('textbox')).toHaveCount(0);
    await confirm.click();
    await expect(page.getByText('Đã xử lý lại sự kiện', { exact: true })).toBeVisible();

    await expect.poll(async () => {
      const result = await learning.query(
        `SELECT f.status, f.retry_count, e.course_version_id
           FROM failed_events f
           LEFT JOIN enrollments e ON e.order_id = $2
          WHERE f.id = $1`,
        [failedEventId, orderId],
      );
      return result.rows[0];
    }, { timeout: 30_000, intervals: [500, 1_000, 2_000] }).toMatchObject({
      status: 'REPLAYED',
      retry_count: 4,
      course_version_id: course.active_version_id,
    });
    const entitlement = await learning.query(
      `SELECT source_id, source_line_id, course_version_id
         FROM enrollment_entitlement_sources
        WHERE source_type = 'LEGACY_ORDER' AND source_id = $1`,
      [orderId],
    );
    const enrollments = await learning.query('SELECT id FROM enrollments WHERE order_id = $1', [orderId]);
    expect(enrollments.rowCount).toBe(1);
    expect(entitlement.rows).toEqual([{
      source_id: orderId,
      source_line_id: course.id,
      course_version_id: course.active_version_id,
    }]);
    const outbox = await learning.query(
      `SELECT id FROM outbox_events WHERE topic = $1 AND payload->>'order_id' = $2`,
      [ENROLLMENT_CREATED, orderId],
    );
    expect(outbox.rowCount).toBe(1);
    const enrollmentEventId = outbox.rows[0].id as string;
    await expect.poll(async () => {
      const result = await learning.query('SELECT status FROM outbox_events WHERE id = $1', [enrollmentEventId]);
      return result.rows[0]?.status;
    }, { timeout: 30_000, intervals: [500, 1_000, 2_000] }).toBe('PUBLISHED');
    await expect.poll(async () => {
      const result = await courseDb.query('SELECT id FROM enrollment_signals WHERE order_id = $1 AND course_id = $2', [orderId, course.id]);
      return result.rowCount;
    }, { timeout: 30_000, intervals: [500, 1_000, 2_000] }).toBe(1);
    await expect.poll(async () => {
      const result = await notification.query(
        `SELECT id FROM notifications WHERE event_id = $1 AND user_id = $2 AND type = 'ENROLLMENT_CREATED'`,
        [enrollmentEventId, learner.id],
      );
      return result.rowCount;
    }, { timeout: 30_000, intervals: [500, 1_000, 2_000] }).toBe(1);
    await expect(page.getByText(providerTransactionId, { exact: true })).toHaveCount(0);
    expect(browserErrors).toEqual([]);
  } finally {
    try {
      if (failedRowSeeded) {
        await learning.query('BEGIN');
        const enrollment = await learning.query('SELECT id FROM enrollments WHERE order_id = $1', [orderId]);
        await learning.query('DELETE FROM outbox_events WHERE payload->>\'order_id\' = $1', [orderId]);
        await learning.query('DELETE FROM support_action_audits WHERE resource_type = \'FAILED_EVENT\' AND resource_id = $1', [failedEventId]);
        await learning.query('DELETE FROM failed_events WHERE id = $1', [failedEventId]);
        await learning.query('DELETE FROM enrollment_entitlement_sources WHERE source_id = $1', [orderId]);
        if (enrollment.rows[0]) await learning.query('DELETE FROM enrollments WHERE id = $1', [enrollment.rows[0].id]);
        await learning.query('COMMIT');
        const signals = await courseDb.query('DELETE FROM enrollment_signals WHERE order_id = $1 RETURNING id', [orderId]);
        if (signals.rowCount && courseId) {
          await courseDb.query('UPDATE courses SET enrollment_count = GREATEST(enrollment_count - $2, 0) WHERE id = $1', [courseId, signals.rowCount]);
        }
        await notification.query('DELETE FROM notifications WHERE user_id = $1', [learner.id]);
      }
    } finally {
      if (paymentOutboxSeeded) await payment.outboxEvent.deleteMany({ where: { id: eventId } });
      if (previousPayloadTtlStartAt === undefined) delete process.env.PAYMENT_OUTBOX_PAYLOAD_TTL_START_AT;
      else process.env.PAYMENT_OUTBOX_PAYLOAD_TTL_START_AT = previousPayloadTtlStartAt;
      await learning.end();
      await courseDb.end();
      await notification.end();
      await payment.$disconnect();
      await scenario.cleanup();
    }
  }
});
