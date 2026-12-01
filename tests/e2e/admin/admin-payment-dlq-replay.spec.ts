import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { creatorScenario } from '../helpers/creator-scenario';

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

test('Admin replays a run-owned synthetic Learning DLQ fixture and verifies the entitlement in the real UI @finance', async ({ page }, testInfo) => {
  test.setTimeout(240_000);
  const scenario = await creatorScenario();
  const learner = await scenario.actor('LEARNER');
  const course = await scenario.article('CONTENT', true, 'Learning DLQ replay');
  const learning = await ownerDb('learning');
  const courseDb = await ownerDb('course');
  const notification = await ownerDb('platform');
  const orderId = randomUUID();
  const failedEventId = randomUUID();
  const eventId = randomUUID();
  const traceId = `finance-dlq-${randomUUID()}`;
  const providerTransactionId = `SYNTHETIC-${randomUUID()}`;
  const now = new Date().toISOString();
  const browserErrors: string[] = [];
  testInfo.annotations.push(
    { type: 'synthetic-event-id', description: eventId },
    { type: 'synthetic-order-reference', description: orderId },
    { type: 'learning-failed-event-id', description: failedEventId },
    { type: 'synthetic-provider-transaction-id', description: providerTransactionId },
    { type: 'run-owned-course-id', description: course.id },
  );
  page.on('pageerror', (error) => browserErrors.push(error.name));

  try {
    const eventData = {
      order_id: orderId,
      user_id: learner.id,
      course_id: course.id,
      course_version_id: course.activeVersionId,
      instructor_id: scenario.creator.id,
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

    await learning.query(
      `INSERT INTO failed_events
        (id, topic, consumer_id, event_id, trace_id, original_key, payload, error_message, retry_count, status, created_at)
       VALUES ($1, $2, 'learning-service.enrollment-creator', $3, $4, $5, $6::jsonb, 'HANDLER_FAILED', 3, 'PENDING', NOW())`,
      [failedEventId, PAYMENT_ORDER_COMPLETED, eventId, traceId, orderId, JSON.stringify(payload)],
    );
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
      course_version_id: course.activeVersionId,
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
      course_version_id: course.activeVersionId,
    }]);
    const outbox = await learning.query(
      `SELECT id FROM outbox_events WHERE topic = $1 AND payload->>'order_id' = $2`,
      [ENROLLMENT_CREATED, orderId],
    );
    expect(outbox.rowCount).toBe(1);
    const enrollmentEventId = outbox.rows[0].id as string;
    testInfo.annotations.push(
      { type: 'learning-enrollment-event-id', description: enrollmentEventId },
      { type: 'learning-enrollment-id', description: enrollments.rows[0].id as string },
    );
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
    const courseSignal = await courseDb.query('SELECT id FROM enrollment_signals WHERE order_id = $1 AND course_id = $2', [orderId, course.id]);
    const platformNotification = await notification.query(
      `SELECT id FROM notifications WHERE event_id = $1 AND user_id = $2 AND type = 'ENROLLMENT_CREATED'`,
      [enrollmentEventId, learner.id],
    );
    testInfo.annotations.push(
      { type: 'course-enrollment-signal-id', description: courseSignal.rows[0].id as string },
      { type: 'platform-notification-id', description: platformNotification.rows[0].id as string },
    );
    await expect(page.getByText(providerTransactionId, { exact: true })).toHaveCount(0);
    await scenario.signIn(page, learner.email, `/learn/${course.id}/lesson/${course.lessonId}`);
    await expect(page.getByText(/When an HTTP write times out, its outcome is uncertain\./)).toBeVisible();
    const learnerCourse = await scenario.ok(learner.token, `/learning/api/learn/${course.id}`);
    expect(learnerCourse.course.courseVersionId).toBe(course.activeVersionId);
    await page.reload();
    await expect(page.getByText(/When an HTTP write times out, its outcome is uncertain\./)).toBeVisible();
    expect(browserErrors).toEqual([]);
  } finally {
    await learning.end();
    await courseDb.end();
    await notification.end();
    await scenario.cleanup();
  }
});
