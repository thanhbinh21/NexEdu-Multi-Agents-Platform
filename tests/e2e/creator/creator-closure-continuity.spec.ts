import { test, expect, type APIRequestContext } from '@playwright/test';
import { createHash, randomUUID } from 'node:crypto';
import pg from 'pg';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const gateway = process.env.KONG_BASE_URL || 'http://localhost:8000';
const contributionUnitId = '44ab1e2f-0978-435b-965d-6f53698cbf58';

async function login(request: APIRequestContext, email: string) {
  const response = await request.post(`${gateway}/auth/login`, {
    data: { email, password: process.env.E2E_PASSWORD },
  });
  expect(response.status()).toBe(200);
  return (await response.json()).data as { accessToken: string; user: { id: string; role: string } };
}

async function ownerDb(service: string) {
  // Native import preserves import.meta in the ESM-only development target gate.
  const { resolveDevelopmentTarget, verifyDevelopmentTarget } = await new Function('url', 'return import(url)')(
    pathToFileURL(resolve('scripts/lib/development-targets.mjs')).href,
  );
  const target = resolveDevelopmentTarget(service, { includeGenericOverrides: false });
  await verifyDevelopmentTarget(target);
  const db = new pg.Client({ connectionString: target.connectionString });
  await db.connect();
  return db;
}
test('Development priced checkout and payout stay safe-off without rewriting pending history', async ({ request, page }) => {
  test.setTimeout(120_000);
  const creator = await login(request, process.env.E2E_INSTRUCTOR_EMAIL!);
  const headers = { Authorization: `Bearer ${creator.accessToken}` };
  const course = await ownerDb('course');
  const payment = await ownerDb('payment');
  const orderId = randomUUID();
  try {
    const paidCourses = (await payment.query("SELECT course_id FROM orders WHERE user_id=$1 AND status='COMPLETED'", [creator.user.id])).rows.map((row) => row.course_id);
    const enrollments = (await (await request.get(`${gateway}/learning/api/my-enrollments`, { headers })).json()).data;
    const excluded = [...paidCourses, ...enrollments.map((entry: { courseId: string }) => entry.courseId)];
    const selected = (await course.query("SELECT id, instructor_id, title, price FROM courses WHERE status='PUBLISHED' AND price>0 AND NOT(id=ANY($1::text[])) LIMIT 1", [excluded])).rows[0];
    expect(selected).toBeTruthy();
    const before = (await payment.query('SELECT count(*)::int AS count FROM orders WHERE user_id=$1', [creator.user.id])).rows[0].count;
    const create = await request.post(`${gateway}/payment/api/orders`, { headers, data: { courseId: selected.id } });
    expect(create.status()).toBe(503);
    expect((await create.json()).message).toBe('Priced checkout is disabled in development');
    expect((await payment.query('SELECT count(*)::int AS count FROM orders WHERE user_id=$1', [creator.user.id])).rows[0].count).toBe(before);
    await payment.query(`INSERT INTO orders (id,user_id,course_id,instructor_id,course_title,amount,payment_code,payment_qr_url,expires_at,updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW()+INTERVAL '10 minutes',NOW())`,
      [orderId, creator.user.id, selected.id, selected.instructor_id, 'M4 technical safe-off fixture', selected.price, `M4_TECHNICAL_${orderId}`, 'https://example.test/development-only-never-transfer']);
    const snapshot = (await payment.query('SELECT * FROM orders WHERE id=$1', [orderId])).rows[0];
    for (const path of [`/payment/api/orders/${orderId}`, '/payment/api/orders/my']) {
      const response = await request.get(`${gateway}${path}`, { headers });
      expect(response.status()).toBe(200);
      const data = (await response.json()).data;
      const pending = Array.isArray(data) ? data.find((entry) => entry.id === orderId) : data;
      expect(pending).toMatchObject({ id: orderId, status: 'PENDING', paymentQrUrl: null, checkoutEnabled: false });
      expect(pending.paymentCode).not.toBe(snapshot.payment_code);
    }
    expect((await request.post(`${gateway}/payment/api/orders/${orderId}/continue`, { headers, data: {} })).status()).toBe(503);
    expect((await payment.query('SELECT * FROM orders WHERE id=$1', [orderId])).rows[0]).toEqual(snapshot);
    expect((await payment.query('SELECT count(*)::int AS count FROM order_events WHERE order_id=$1', [orderId])).rows[0].count).toBe(0);
    const capability = await request.get(`${gateway}/payment/api/instructor/payout-capability`, { headers });
    expect(capability.status()).toBe(200);
    expect((await capability.json()).data.enabled).toBe(false);
    expect((await request.post(`${gateway}/payment/api/instructor/payouts`, { headers, data: {} })).status()).toBe(503);
    const admin = await login(request, process.env.E2E_ADMIN_EMAIL!);
    const refundConfirm = await request.post(`${gateway}/payment/api/admin/refunds/${randomUUID()}/confirm`, {
      headers: { Authorization: `Bearer ${admin.accessToken}` }, data: { settlementReference: 'DEVELOPMENT_UNVERIFIED_REFERENCE_NEVER_SETTLEMENT' },
    });
    expect(refundConfirm.status()).toBe(503);
    expect((await request.post(`${gateway}/payment/api/admin/payouts/${randomUUID()}/settle`, {
      headers: { Authorization: `Bearer ${admin.accessToken}`, 'Idempotency-Key': randomUUID() },
      data: { attemptId: randomUUID(), debitConfirmed: true, settlementReference: 'DEVELOPMENT_UNVERIFIED_REFERENCE_NEVER_SETTLEMENT' },
    })).status()).toBe(503);
    await page.goto('/login');
    await page.getByLabel('Email').fill(process.env.E2E_INSTRUCTOR_EMAIL!);
    await page.getByLabel('Mật khẩu').fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL((url) => url.pathname.startsWith('/instructor'));
    await page.goto('/dashboard/orders');
    const orderCard = page.locator('.glass-panel').filter({ hasText: 'M4 technical safe-off fixture' });
    await expect(orderCard).toBeVisible({ timeout: 30_000 });
    await expect(orderCard.getByRole('button', { name: 'Tiếp tục thanh toán' })).toHaveCount(0);
    await orderCard.getByRole('button', { name: 'Xem trạng thái đơn', exact: true }).click();
    await expect(orderCard.getByText(/Không chuyển khoản; vẫn có thể kiểm tra/)).toBeVisible();
    await expect(orderCard.getByRole('button', { name: 'Tạo mã QR hợp lệ' })).toHaveCount(0);
    await expect(orderCard.getByRole('img', { name: 'Mã QR thanh toán SePay' })).toHaveCount(0);
  } finally {
    await payment.query('DELETE FROM orders WHERE id=$1 AND course_title=$2', [orderId, 'M4 technical safe-off fixture']);
    await payment.end();
    await course.end();
  }
});
test('Account restriction and recovery preserve populated learner pins, attempts and access', async ({ request }) => {
  test.setTimeout(120_000);
  const learner = await login(request, process.env.E2E_STUDENT_FREE_EMAIL!);
  const admin = await login(request, process.env.E2E_ADMIN_EMAIL!);
  const headers = { Authorization: `Bearer ${learner.accessToken}` };
  const adminHeaders = { Authorization: `Bearer ${admin.accessToken}` };
  const paths = ['/learning/api/my-roadmaps', '/learning/api/quiz/history', '/learning/api/my-enrollments'];
  async function snapshot() {
    return Promise.all(paths.map(async (path) => {
      const response = await request.get(`${gateway}${path}`, { headers });
      expect(response.status()).toBe(200);
      const data = (await response.json()).data;
      expect(data.length, `Populated development evidence required: ${path}`).toBeGreaterThan(0);
      return createHash('sha256').update(JSON.stringify(data)).digest('hex');
    }));
  }
  const before = await snapshot();
  const statusUrl = `${gateway}/auth/admin/users/${learner.user.id}/status`;
  const identity = await request.get(`${gateway}/auth/admin/users/${learner.user.id}`, { headers: adminHeaders });
  expect(identity.status()).toBe(200);
  expect((await identity.json()).data.status).toBe('ACTIVE');
  try {
    const suspend = await request.patch(statusUrl, { headers: adminHeaders, data: {
      status: 'SUSPENDED', reason: 'Development M4 technical account restriction regression.',
    } });
    expect(suspend.status()).toBe(200);
    for (const path of paths) {
      expect((await request.get(`${gateway}${path}`, { headers })).status()).toBe(403);
    }
    expect((await request.get(`${gateway}/course/api/learning-units/${contributionUnitId}`, { headers })).status()).toBe(403);
    // Public-only reading remains public; account restriction never changes publication.
    expect((await request.get(`${gateway}/course/api/public/learning-units/${contributionUnitId}`)).status()).toBe(200);
  } finally {
    const restore = await request.patch(statusUrl, { headers: adminHeaders, data: {
      status: 'ACTIVE', reason: 'Development M4 regression cleanup: restore original active account.',
    } });
    expect(restore.status()).toBe(200);
  }
  expect(await snapshot()).toEqual(before);
  const restored = await login(request, process.env.E2E_STUDENT_FREE_EMAIL!);
  expect(restored.user.id).toBe(learner.user.id);
});
test('Development project review, revision and Q&A preserve free-core pins and reject Admin grading', async ({ request }) => {
  test.setTimeout(120_000);
  const creator = await login(request, process.env.E2E_INSTRUCTOR_EMAIL!);
  const learner = await login(request, process.env.E2E_STUDENT_FREE_EMAIL!);
  const admin = await login(request, process.env.E2E_ADMIN_EMAIL!);
  const headers = { Authorization: `Bearer ${creator.accessToken}` };
  const learnerHeaders = { Authorization: `Bearer ${learner.accessToken}` };
  const adminHeaders = { Authorization: `Bearer ${admin.accessToken}` };
  const courseId = 'a2eb7daa-6ab9-503c-a2a0-070d077d073a';
  const db = await ownerDb('learning');
  let taskId: string | undefined;
  let questionId: string | undefined;
  const before = await request.get(`${gateway}/learning/api/my-roadmaps`, { headers: learnerHeaders });
  expect(before.status()).toBe(200);
  const history = (await before.json()).data;
  try {
    const task = await request.post(`${gateway}/learning/api/practical-tasks`, { headers, data: {
      courseId, title: 'M4 development project/revision technical fixture',
      brief: 'Development-only bounded project: explain unknown mutation outcome and revise after feedback.',
      skillKeys: ['m4-technical-fixture'], evidenceMapping: [],
      rubric: [{ key: 'recovery', label: 'Explain recovery boundary', weight: 100, description: 'Fixture criterion; no Foundation claim mapping.' }],
      status: 'PUBLISHED',
    } });
    expect(task.status()).toBe(201);
    taskId = (await task.json()).data.id;
    const submit = (text: string, attempt: number) => request.post(`${gateway}/learning/api/practical-tasks/${taskId}/submissions`, {
      headers: { ...learnerHeaders, 'x-idempotency-key': `${taskId}-attempt-${attempt}` }, data: { textContent: text },
    });
    const first = await submit('Development draft: timeout means no response was received.', 1);
    expect(first.status()).toBe(201);
    const firstId = (await first.json()).data.id;
    const reviewBody = { score: 50, reviewNotes: 'Development review: distinguish missing response from unconfirmed server outcome; preserve input and bound retry.',
      rubricResult: { recovery: { score: 50, note: 'Revise the outcome and retry distinction.' } } };
    expect((await request.post(`${gateway}/learning/api/practical-submissions/${firstId}/review`, { headers: adminHeaders, data: reviewBody })).status()).toBe(403);
    const feedback = await request.post(`${gateway}/learning/api/practical-submissions/${firstId}/review`, { headers, data: reviewBody });
    expect(feedback.status()).toBe(200);
    expect((await feedback.json()).data.status).toBe('NEEDS_REVISION');
    const revision = await submit('Development revision: timeout leaves server outcome unknown. Keep the original input; reconcile using the actual API contract before any bounded retry.', 2);
    expect(revision.status()).toBe(201);
    const revised = (await revision.json()).data;
    expect(revised.attemptNumber).toBe(2);
    const accepted = await request.post(`${gateway}/learning/api/practical-submissions/${revised.id}/review`, { headers, data: {
      score: 80, reviewNotes: 'Agent-generated technical review: revision names outcome uncertainty, preserves input and requires server recovery contract.',
      rubricResult: { recovery: { score: 80, note: 'Fixture criterion met; no human usefulness or Foundation mastery claim.' } },
    } });
    expect(accepted.status()).toBe(200);
    expect((await accepted.json()).data).toMatchObject({ status: 'APPROVED', reviewCount: 1, agreementReady: false });
    expect((await db.query('SELECT status FROM practical_submissions WHERE id = $1', [firstId])).rows[0].status).toBe('SUPERSEDED');
    expect((await db.query('SELECT count(*)::int AS count FROM mastery_evidence WHERE source_task_id = $1', [taskId])).rows[0].count).toBe(0);
    const question = await request.post(`${gateway}/learning/api/courses/${courseId}/qa`, { headers: learnerHeaders, data: {
      title: 'M4 development revision recovery question', content: 'Technical development fixture: when can this revised project retry a mutation with unknown outcome?',
    } });
    expect(question.status()).toBe(201);
    questionId = (await question.json()).data.id;
    const answer = await request.post(`${gateway}/learning/api/courses/${courseId}/qa/${questionId}/answers`, { headers, data: {
      content: 'Development answer: only use retry/reconciliation supported by the server contract; preserve stable intent and avoid duplicate mutation. No human-service claim.',
    } });
    expect(answer.status()).toBe(201);
    expect((await request.get(`${gateway}/learning/api/qa/${questionId}`, { headers: learnerHeaders })).status()).toBe(200);
    const after = await request.get(`${gateway}/learning/api/my-roadmaps`, { headers: learnerHeaders });
    expect((await after.json()).data).toEqual(history);
    // Let normal outbox delivery finish before removing scenario notifications.
    await expect.poll(async () => (await db.query("SELECT count(*)::int AS count FROM outbox_events WHERE payload::text LIKE $1 AND status <> 'PUBLISHED'", [`%${questionId}%`])).rows[0].count, { timeout: 30_000 }).toBe(0);
  } finally {
    if (questionId) {
      await db.query('DELETE FROM outbox_events WHERE payload::text LIKE $1', [`%${questionId}%`]);
      await db.query('DELETE FROM questions WHERE id = $1 AND user_id = $2', [questionId, learner.user.id]);
      const notifications = await ownerDb('notification');
      try { await notifications.query("DELETE FROM notifications WHERE metadata->>'questionId' = $1", [questionId]); }
      finally { await notifications.end(); }
    }
    if (taskId) {
      await db.query('DELETE FROM learning_journey_events WHERE entity_id = $1', [taskId]);
      await db.query('DELETE FROM practical_tasks WHERE id = $1 AND created_by = $2', [taskId, creator.user.id]);
    }
    await db.end();
  }
});
import { createDevelopmentSession } from '../../../scripts/lib/development-identities.cjs';
