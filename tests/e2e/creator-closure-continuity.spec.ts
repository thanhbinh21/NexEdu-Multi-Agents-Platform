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
  return (await response.json()).data as { accessToken: string; user: { id: string } };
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

test('Exact reviewed discovery preserves the selected need through same-ID Learner to Creator approval', async ({ page, request }) => {
  test.setTimeout(180_000);
  const email = `m4-closure-${Date.now()}@nexedu.test`;
  const registration = await request.post(`${gateway}/auth/register`, { data: {
    email, password: process.env.E2E_PASSWORD, name: 'M4 development continuity fixture', accountType: 'LEARNER',
  } });
  expect(registration.status()).toBe(201);
  const learner = await login(request, email);
  const headers = { Authorization: `Bearer ${learner.accessToken}` };
  const learning = await ownerDb('learning');
  const auth = await ownerDb('auth');
  let applicationId: string | undefined;
  try {
    const packVersionId = '0b4a8f5d-b0c4-4abc-a481-3574fe930b5b';
    const unitId = '2128409c-ed09-487b-8873-265e3913f0bb';
    const plan = await request.post(`${gateway}/learning/api/goal-plans`, { headers, data: {
      goalId: 'FOUNDATION', timeframe: 'FLEXIBLE', experience: 'SOME_EXPERIENCE',
      topicKey: 'WEB_REQUEST_RECOVERY', packVersionId, expectedActivePlanId: null, idempotencyKey: `m4-goal-${learner.user.id}`,
    } });
    expect(plan.status()).toBe(201);
    const goalPlanId = (await plan.json()).data.id;
    const unit = (await (await request.get(`${gateway}/course/api/public/learning-units/${unitId}`)).json()).data;
    const practice = await request.post(`${gateway}/learning/api/foundation/practice-attempts`, { headers, data: {
      goalPlanId, packVersionId, unitId, unitKey: 'WEB_REQUEST_RECOVERY', practiceKey: unit.practiceItems[0].key,
      response: 'Development self-report: unknown server outcome requires bounded reconciliation.', selfReportedCorrect: false,
      idempotencyKey: `m4-practice-${learner.user.id}`,
    } });
    expect(practice.status()).toBe(201);
    const attempts = (await (await request.get(`${gateway}/learning/api/foundation/practice-attempts`, { headers })).json()).data;
    await page.goto('/login');
    await page.getByLabel('Email').fill(email);
    await page.getByLabel('Mật khẩu').fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL((url) => url.pathname.startsWith('/dashboard'));
    await page.goto('/dashboard?resume=goal');
    const discovery = page.getByTestId('goal-resource-discovery');
    const companion = discovery.locator('article').filter({ has: page.getByRole('heading', { name: 'Comment đã gửi hay chưa? Đọc outcome trước khi retry', exact: true }) }).getByRole('link', { name: 'Xem gói kiến thức', exact: true });
    await expect(discovery.getByRole('button', { name: 'Tải lại tài nguyên' })).toBeEnabled({ timeout: 30_000 });
    if (await discovery.getByText(/Một số nguồn tài nguyên chưa tải được/).isVisible()) {
      await discovery.getByRole('button', { name: 'Tải lại tài nguyên' }).click();
    }
    await expect(companion).toBeVisible({ timeout: 30_000 });
    await expect(companion).toHaveAttribute('href', /versionId=8fc042bb-0c08-4e53-ab04-c377de38a141/);
    await companion.click();
    await expect(page.getByRole('heading', { name: 'Comment đã gửi hay chưa? Đọc outcome trước khi retry', exact: true })).toBeVisible();
    await expect(page.getByRole('link', { name: /Quay lại/ }).first()).toHaveAttribute('href', '/learning-packs?returnTo=%2Fdashboard%3Fresume%3Dgoal');
    await page.getByRole('link', { name: /Quay lại/ }).first().click();
    await expect(page.getByRole('link', { name: 'Quay lại nhu cầu trước', exact: true })).toHaveAttribute('href', '/dashboard?resume=goal');
    await page.getByRole('link', { name: 'Quay lại nhu cầu trước', exact: true }).click();
    await expect(discovery).toBeVisible({ timeout: 30_000 });
    // Dashboard journey reconciliation can refresh updatedAt before approval.
    // Snapshot the full populated history at the identity transition boundary.
    const history = (await (await request.get(`${gateway}/learning/api/goal-plans/history`, { headers })).json()).data;
    const application = await request.post(`${gateway}/auth/creator/application`, { headers, data: {
      fullName: 'M4 development continuity fixture', phone: '0000000000', expertise: 'Development technical scenario',
      experienceYears: 0, bio: 'Agent-generated development application; not a human qualification or correctness claim.',
    } });
    expect(application.status()).toBe(201);
    applicationId = (await application.json()).data.id;
    const admin = await login(request, process.env.E2E_ADMIN_EMAIL!);
    const approve = await request.put(`${gateway}/auth/admin/creator/applications/${applicationId}/approve`, {
      headers: { Authorization: `Bearer ${admin.accessToken}` }, data: {},
    });
    expect(approve.status()).toBe(200);
    const creator = await login(request, email);
    expect(creator.user.id).toBe(learner.user.id);
    const creatorHeaders = { Authorization: `Bearer ${creator.accessToken}` };
    expect((await (await request.get(`${gateway}/learning/api/goal-plans/history`, { headers: creatorHeaders })).json()).data).toEqual(history);
    expect((await (await request.get(`${gateway}/learning/api/foundation/practice-attempts`, { headers: creatorHeaders })).json()).data).toEqual(attempts);
    const journey = (await (await request.get(`${gateway}/learning/api/learning-journey/current`, { headers: creatorHeaders })).json()).data;
    expect(journey).toMatchObject({ goalPlanId, packVersionId });
    expect((await request.get(`${gateway}/course/api/creator/goal-packs`, { headers: creatorHeaders })).status()).toBe(200);
  } finally {
    await learning.query('DELETE FROM learning_journey_events WHERE user_id = $1', [learner.user.id]);
    await learning.query('DELETE FROM foundation_practice_attempts WHERE user_id = $1', [learner.user.id]);
    await learning.query('DELETE FROM goal_plans WHERE user_id = $1', [learner.user.id]);
    await learning.end();
    await auth.query('DELETE FROM notification_outbox WHERE recipient_user_id = $1', [learner.user.id]);
    if (applicationId) await auth.query('DELETE FROM audit_logs WHERE resource_id = $1', [applicationId]);
    await auth.query('DELETE FROM users WHERE id = $1 AND email = $2', [learner.user.id, email]);
    await auth.end();
    const notifications = await ownerDb('notification');
    try { await notifications.query('DELETE FROM notifications WHERE user_id = $1', [learner.user.id]); }
    finally { await notifications.end(); }
  }
});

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
    await payment.query(`INSERT INTO orders (id,user_id,course_id,instructor_id,course_title,amount,vnp_txn_ref,vnp_pay_url,expires_at,updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,NOW()+INTERVAL '10 minutes',NOW())`,
      [orderId, creator.user.id, selected.id, selected.instructor_id, 'M4 technical safe-off fixture', selected.price, `M4_TECHNICAL_${orderId}`, 'https://example.test/development-only-never-transfer']);
    const snapshot = (await payment.query('SELECT * FROM orders WHERE id=$1', [orderId])).rows[0];
    for (const path of [`/payment/api/orders/${orderId}`, '/payment/api/orders/my']) {
      const response = await request.get(`${gateway}${path}`, { headers });
      expect(response.status()).toBe(200);
      const data = (await response.json()).data;
      const pending = Array.isArray(data) ? data.find((entry) => entry.id === orderId) : data;
      expect(pending).toMatchObject({ id: orderId, status: 'PENDING', paymentQrUrl: null, checkoutEnabled: false });
      expect(pending.paymentCode).not.toBe(snapshot.vnp_txn_ref);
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
      headers: { Authorization: `Bearer ${admin.accessToken}` }, data: { settlementReference: 'DEVELOPMENT_UNVERIFIED_REFERENCE_NEVER_SETTLEMENT' },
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

test('Creator credential exit denies new contribution writes without revoking independent learning or ownership', async ({ request }) => {
  test.setTimeout(120_000);
  const creator = await login(request, process.env.E2E_INSTRUCTOR_EMAIL!);
  const admin = await login(request, process.env.E2E_ADMIN_EMAIL!);
  const headers = { Authorization: `Bearer ${creator.accessToken}` };
  const adminHeaders = { Authorization: `Bearer ${admin.accessToken}` };
  const db = await ownerDb('auth');
  try {
    const original = (await db.query('SELECT status, version FROM creator_credentials WHERE user_id = $1', [creator.user.id])).rows[0];
    expect(original?.status).toBe('ACTIVE');
    const paths = ['/learning/api/goal-plans/history', '/learning/api/foundation/practice-attempts', '/learning/api/my-enrollments', '/course/api/creator/goal-packs'];
    const before = await Promise.all(paths.map(async (path) => {
      const response = await request.get(`${gateway}${path}`, { headers });
      expect(response.status()).toBe(200);
      return (await response.json()).data;
    }));
    const url = `${gateway}/auth/admin/users/${creator.user.id}/creator-credential`;
    const commandId = `m4-credential-${Date.now()}`;
    const revoke = await request.patch(url, { headers: adminHeaders, data: { status: 'REVOKED',
      expectedVersion: original.version, reason: 'Development technical exit regression, no human qualification decision.', idempotencyKey: `${commandId}-revoke` } });
    expect(revoke.status()).toBe(200);
    try {
      const denied = await request.post(`${gateway}/course/api/creator/goal-packs`, { headers, data: {
        key: 'M4_DENIED_CREDENTIAL_PROBE', title: 'Must never create this draft', goalId: 'TECHNOLOGY_UPDATE',
      } });
      expect(denied.status()).toBe(403);
      for (const [index, path] of paths.entries()) {
        const response = await request.get(`${gateway}${path}`, { headers });
        expect(response.status()).toBe(200);
        expect((await response.json()).data).toEqual(before[index]);
      }
      expect((await request.get(`${gateway}/course/api/learning-units/${contributionUnitId}`, { headers })).status()).toBe(200);
      expect((await request.get(`${gateway}/course/api/creator/goal-pack-versions/8fc042bb-0c08-4e53-ab04-c377de38a141`, { headers })).status()).toBe(403);
      // An untrusted caller cannot assert an internal Auth identity or credential.
      expect((await request.get(`http://localhost:3001/internal/creators/${creator.user.id}/eligibility`)).status()).toBe(403);
    } finally {
      const current = (await db.query('SELECT version FROM creator_credentials WHERE user_id = $1', [creator.user.id])).rows[0];
      const restore = await request.patch(url, { headers: adminHeaders, data: { status: 'ACTIVE',
        expectedVersion: current.version, reason: 'Development regression cleanup: restore original active credential.', idempotencyKey: `${commandId}-restore` } });
      expect(restore.status()).toBe(200);
    }
  } finally { await db.end(); }
});

test('Account restriction and recovery preserve populated learner pins, attempts and access', async ({ request }) => {
  test.setTimeout(120_000);
  const learner = await login(request, process.env.E2E_STUDENT_FREE_EMAIL!);
  const admin = await login(request, process.env.E2E_ADMIN_EMAIL!);
  const headers = { Authorization: `Bearer ${learner.accessToken}` };
  const adminHeaders = { Authorization: `Bearer ${admin.accessToken}` };
  const paths = ['/learning/api/goal-plans/history', '/learning/api/foundation/practice-attempts', '/learning/api/my-enrollments'];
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

test('Course-free contribution has no Foundation practice authority and report recovery retains input', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto('/login');
  await page.getByLabel('Email').fill(process.env.E2E_STUDENT_FREE_EMAIL!);
  await page.getByLabel('Mật khẩu').fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL((url) => url.pathname.startsWith('/dashboard'));
  const forbiddenRequests: string[] = [];
  page.on('request', (request) => {
    if (/foundation\/practice|grade-practice/.test(request.url())) forbiddenRequests.push(request.url());
  });
  await page.goto(`/learn/unit/${contributionUnitId}?returnTo=${encodeURIComponent('/dashboard/learning-goals')}`);
  await expect(page.getByRole('heading', { name: 'Giữ comment, kiểm outcome, rồi chọn recovery', exact: true })).toBeVisible();
  await expect(page.getByText('Đang tải bước tiếp theo…', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Tự kiểm tra và nhận lời giải', exact: true })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Đăng nhập để lưu lượt tự luyện tại phần này' })).toHaveCount(0);
  const report = page.getByRole('link', { name: /Báo lỗi nội dung hoặc đáp án|Báo lỗi đóng góp/ }).first();
  await expect(report).toHaveAttribute('href', /learningContext=contribution-unit/);
  await report.click();
  await expect(page.getByText('Ngữ cảnh đã xác minh.', { exact: false })).toBeVisible();
  await page.getByLabel('Chủ đề', { exact: true }).fill('Development M4 contribution recovery check');
  const message = 'Development technical outage check; no human review or publication claim.';
  await page.getByLabel('Nội dung', { exact: true }).fill(message);
  // Transport failure is injected only after the real owner verified the exact context.
  await page.route('**/support**', async (route) => {
    if (route.request().method() === 'POST') await route.abort('failed');
    else await route.continue();
  });
  await page.getByRole('button', { name: /Gửi yêu cầu|Gửi ticket/ }).click();
  await expect(page.getByText(/Nội dung vẫn được giữ lại|Ngữ cảnh thay đổi trước khi gửi|Không thể gửi/).first()).toBeVisible();
  await expect(page.getByLabel('Nội dung', { exact: true })).toHaveValue(message);
  await expect(page.getByLabel('Chủ đề', { exact: true })).toHaveValue('Development M4 contribution recovery check');
  await page.unroute('**/support**');
  expect(forbiddenRequests).toEqual([]);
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
  const before = await request.get(`${gateway}/learning/api/goal-plans/history`, { headers: learnerHeaders });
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
    const after = await request.get(`${gateway}/learning/api/goal-plans/history`, { headers: learnerHeaders });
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

test('Development contribution correction serializes publication and retains exact lifecycle history', async ({ request, page }) => {
  test.setTimeout(180_000);
  const creator = await login(request, process.env.E2E_INSTRUCTOR_EMAIL!);
  const admin = await login(request, process.env.E2E_ADMIN_EMAIL!);
  const learner = await login(request, process.env.E2E_STUDENT_FREE_EMAIL!);
  const headers = { Authorization: `Bearer ${creator.accessToken}` };
  const adminHeaders = { Authorization: `Bearer ${admin.accessToken}` };
  const key = `M4_TECHNICAL_${Date.now()}`;
  const source = [{ uri: 'https://www.rfc-editor.org/rfc/rfc9110.html', title: 'HTTP Semantics', version: 'RFC 9110',
    reviewedAt: new Date().toISOString(), useBasis: 'REFERENCE_LINK_ONLY', attribution: 'IETF; external link only.' }];
  const input = {
    key, title: 'Development technical lifecycle fixture', goalId: 'TECHNOLOGY_UPDATE',
    description: 'Synthetic development scenario only; no human correctness or usefulness claim.',
    changeSummary: 'Development correction and immutable version verification.',
    targetClaims: [], requirements: [], sourceReferences: source,
    contributionMetadata: { schemaVersion: 1, author: { kind: 'CREATOR' },
      scopeSummary: 'Development lifecycle fixture outside supported Foundation scope.',
      rights: { basis: 'ORIGINAL_CREATOR_CONTENT', evidenceReference: 'Development fixture authored for this regression.',
        hostingGranted: true, retainPublishedVersions: true, maintenanceAllowed: false,
        terms: 'Development fixture only. Retain synthetic published revisions during this regression; clean up afterward.' },
      relations: [{ kind: 'OUTSIDE_SUPPORTED_SCOPE', rationale: 'Synthetic technical lifecycle evidence only.' }] },
    units: [{ key: 'TECHNICAL_LIFECYCLE', title: 'Technical lifecycle fixture', order: 0, conceptKey: 'm4-technical-lifecycle',
      summary: 'A development fixture for exact revision lifecycle checks.', mentalModel: 'Published content stays immutable when a new revision replaces it.',
      examples: ['Read the exact retired revision.'], counterexamples: ['Never overwrite an old published body.'],
      misconceptions: ['Withdrawal does not erase historical evidence.'], tradeoffs: ['Unavailable content needs a clear notice.'],
      verificationCues: ['Check status, replacement and content availability separately.'],
      assessmentBlueprint: { claims: [], rubric: [] }, sourceReferences: source,
      freshnessAt: new Date().toISOString(), estimatedMinutes: 5 }],
  };
  const db = await ownerDb('course');
  const versionUrl = (id: string) => `${gateway}/course/api/creator/goal-pack-versions/${id}`;
  async function read(id: string) {
    const response = await request.get(versionUrl(id), { headers });
    expect(response.status()).toBe(200);
    const data = (await response.json()).data;
    // Creator reads intentionally omit internal audit envelopes. Verify those
    // separately in the owner development DB instead of inventing DTO fields.
    const audit = (await db.query('SELECT replacement_version_id, internal_review, lifecycle_events FROM goal_learning_pack_versions WHERE id = $1 AND owner_id = $2', [id, creator.user.id])).rows[0];
    expect(audit).toBeTruthy();
    return { ...data, replacementVersionId: audit.replacement_version_id,
      internalReview: audit.internal_review, lifecycleEvents: audit.lifecycle_events };
  }
  async function reviewAndPublish(id: string) {
    const version = await read(id);
    const review = await request.post(`${gateway}/course/api/admin/contribution-pack-versions/${id}/review`, {
      headers: adminHeaders, data: { expectedUpdatedAt: version.updatedAt,
        note: 'Agent-generated development technical review, not human editorial validation.',
        relationDecisions: [{ relationIndex: 0, status: 'ACCEPTED', note: 'Technical out-of-scope fixture.' }] },
    });
    expect(review.status()).toBe(200);
    const reviewed = await read(id);
    const outcomes = await Promise.all([1, 2].map(() => request.post(`${gateway}/course/api/goal-pack-versions/${id}/publish`, {
      headers, data: { expectedUpdatedAt: reviewed.updatedAt },
    })));
    expect(outcomes.map((response) => response.status()).sort()).toEqual([200, 409]);
    return reviewed;
  }
  try {
    const create = await request.post(`${gateway}/course/api/creator/goal-packs`, { headers, data: input });
    expect(create.status()).toBe(201);
    const firstId = (await create.json()).data.id;
    const draft = await read(firstId);
    const forgedConsentInput = { ...input, contributionMetadata: { ...input.contributionMetadata,
      rights: { ...input.contributionMetadata.rights, maintenanceAllowed: true } } };
    expect((await request.put(versionUrl(firstId), { headers: adminHeaders,
      data: { ...forgedConsentInput, expectedUpdatedAt: draft.updatedAt } })).status()).toBe(403);
    expect(await read(firstId)).toEqual(draft);
    const unreviewed = await request.post(`${gateway}/course/api/goal-pack-versions/${firstId}/publish`, {
      headers, data: { expectedUpdatedAt: draft.updatedAt },
    });
    expect(unreviewed.status()).toBe(409);
    const first = await reviewAndPublish(firstId);
    expect((await request.post(`${gateway}/course/api/creator/goal-packs`, { headers: adminHeaders,
      data: forgedConsentInput })).status()).toBe(403);
    const correction = await request.post(`${gateway}/course/api/creator/goal-packs`, {
      headers, data: { ...input, title: 'Development corrected technical lifecycle fixture' },
    });
    expect(correction.status()).toBe(201);
    const secondId = (await correction.json()).data.id;
    const second = await reviewAndPublish(secondId);
    const retired = await read(firstId);
    expect(retired.status).toBe('RETIRED');
    expect(retired.replacementVersionId).toBe(secondId);
    expect(retired.units).toEqual(first.units);
    expect(retired.contributionMetadata).toEqual(first.contributionMetadata);
    expect(retired.internalReview).toEqual(first.internalReview);
    const current = await read(secondId);
    const command = { expectedUpdatedAt: current.updatedAt, reason: 'Development withdrawal without human rights adjudication.', commandId: `${key}-withdraw` };
    const foreign = await request.post(`${versionUrl(secondId)}/withdraw`, {
      headers: { Authorization: `Bearer ${learner.accessToken}` }, data: command,
    });
    expect(foreign.status()).toBe(403);
    const withdrawals = await Promise.all([1, 2].map(() => request.post(`${versionUrl(secondId)}/withdraw`, { headers, data: command })));
    expect(withdrawals.map((response) => response.status())).toEqual([200, 200]);
    const withdrawn = await read(secondId);
    expect(withdrawn.lifecycleEvents.filter((event: { commandId: string }) => event.commandId === command.commandId)).toHaveLength(1);
    const tombstone = await request.get(`${gateway}/course/api/public/learning-units/${second.units[0].id}`);
    expect(tombstone.status()).toBe(200);
    const notice = (await tombstone.json()).data;
    expect(notice.kind).toBe('CONTINUITY_NOTICE');
    expect(notice.mentalModel).toBeUndefined();
    expect(notice.practiceItems).toBeUndefined();
    const old = await request.get(`${gateway}/course/api/public/learning-units/${first.units[0].id}`);
    const oldUnit = (await old.json()).data;
    expect(oldUnit.kind).toBe('LEARNING_UNIT');
    expect(oldUnit.continuityNotice.replacement).toMatchObject({ packVersionId: secondId, contentAvailable: false, href: null });
    const restoreCommand = { expectedUpdatedAt: withdrawn.updatedAt, reason: 'Development recovery creates a draft requiring new exact review.', commandId: `${key}-restore` };
    expect((await request.post(`${versionUrl(secondId)}/restore`, { headers: adminHeaders,
      data: { ...restoreCommand, commandId: `${key}-denied-admin-restore` } })).status()).toBe(403);
    expect(await read(secondId)).toEqual(withdrawn);
    const restores = await Promise.all([1, 2].map(() => request.post(`${versionUrl(secondId)}/restore`, { headers, data: restoreCommand })));
    expect(restores.map((response) => response.status())).toEqual([201, 201]);
    const restoredIds = await Promise.all(restores.map(async (response) => (await response.json()).data.id));
    expect(restoredIds[0]).toBe(restoredIds[1]);
    const restored = await read(restoredIds[0]);
    expect(restored.status).toBe('DRAFT');
    expect(restored.internalReview).toEqual({});
    expect(restored.contributionMetadata).toEqual(second.contributionMetadata);
    // Commit a real restore command but drop only its browser response. Recovery
    // must preserve the command across reload and replay it, rather than creating
    // another draft or treating any changed timestamp as a definite rejection.
    await page.goto('/login');
    await page.getByLabel('Email').fill(process.env.E2E_INSTRUCTOR_EMAIL!);
    await page.getByLabel('Mật khẩu').fill(process.env.E2E_PASSWORD!);
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL((url) => url.pathname.startsWith('/instructor'));
    await page.goto(`/instructor/learning-packs?versionId=${secondId}`);
    await expect(page.getByRole('button', { name: 'Khôi phục thành draft', exact: true })).toBeEnabled({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Khôi phục thành draft', exact: true }).click();
    const reason = 'Development lost-response restore: retain command intent after confirmed owner commit.';
    await page.getByLabel('Lý do (tối thiểu 10 ký tự)').fill(reason);
    let dropped = false;
    await page.route('**/instructor/learning-packs**', async (route) => {
      if (!dropped && route.request().method() === 'POST' && route.request().postData()?.includes(reason)) {
        dropped = true;
        await route.fetch();
        await route.abort('failed');
      } else await route.continue();
    });
    await page.getByRole('button', { name: 'Tạo draft mới', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Tải lại source version', exact: true })).toBeVisible();
    expect(dropped).toBe(true);
    const afterCommit = await read(secondId);
    const committedEvent = afterCommit.lifecycleEvents.find((event: { reason: string }) => event.reason === reason);
    expect(committedEvent?.createdVersionId).toBeTruthy();
    await page.unroute('**/instructor/learning-packs**');
    await page.reload();
    await expect(page.getByRole('button', { name: 'Gửi lại cùng command', exact: true })).toBeVisible({ timeout: 30_000 });
    await page.getByRole('button', { name: 'Gửi lại cùng command', exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`versionId=${committedEvent.createdVersionId}`));
    await expect(page.getByText(/Đã tạo draft v/)).toBeVisible();
    const afterReplay = await read(secondId);
    expect(afterReplay.lifecycleEvents.filter((event: { commandId: string }) => event.commandId === committedEvent.commandId)).toHaveLength(1);
    expect((await read(committedEvent.createdVersionId)).internalReview).toEqual({});
  } finally {
    // Remove only this scenario's Pack after breaking its internal replacement pointers.
    await db.query('BEGIN');
    try {
      await db.query('UPDATE goal_learning_pack_versions SET replacement_version_id = NULL WHERE pack_id IN (SELECT id FROM goal_learning_packs WHERE key = $1 AND owner_id = $2)', [key, creator.user.id]);
      await db.query('DELETE FROM goal_learning_packs WHERE key = $1 AND owner_id = $2', [key, creator.user.id]);
      await db.query('COMMIT');
    } catch (error) { await db.query('ROLLBACK'); throw error; }
    finally { await db.end(); }
  }
});

test('Closure fixtures are removed and the approved contribution retains its original identity and review', async ({ request }) => {
  test.setTimeout(120_000);
  const contribution = await request.get(`${gateway}/course/api/public/goal-packs/CREATOR_MUTATION_OUTCOME_COMPANION?versionId=8fc042bb-0c08-4e53-ab04-c377de38a141`);
  expect(contribution.status()).toBe(200);
  const pack = (await contribution.json()).data;
  expect(pack.contributionReview.contentHash).toBe('a33d14efb06d7382515be6616cae2185d63dcec646d61bf414141d7e983081a7');
  expect(pack.contributionMetadata.author.id).toBe('909d365d-ada1-4c5a-842c-11d9b00b5bc8');
  expect(pack.units[0].id).toBe(contributionUnitId);
  expect(pack.isFoundation).toBe(false);
  const auth = await ownerDb('auth');
  const course = await ownerDb('course');
  const learning = await ownerDb('learning');
  const payment = await ownerDb('payment');
  try {
    expect((await auth.query("SELECT count(*)::int AS count FROM users WHERE email LIKE 'm4-closure-%@nexedu.test'")).rows[0].count).toBe(0);
    const identities = (await auth.query('SELECT u.email,u.status,c.status AS credential FROM users u LEFT JOIN creator_credentials c ON c.user_id=u.id WHERE u.email=ANY($1::text[])', [[process.env.E2E_STUDENT_FREE_EMAIL, process.env.E2E_INSTRUCTOR_EMAIL]])).rows;
    expect(identities).toHaveLength(2);
    expect(identities.every((identity) => identity.status === 'ACTIVE')).toBe(true);
    expect(identities.find((identity) => identity.email === process.env.E2E_INSTRUCTOR_EMAIL)?.credential).toBe('ACTIVE');
    expect((await course.query("SELECT count(*)::int AS count FROM goal_learning_packs WHERE key LIKE 'M4_TECHNICAL_%'")).rows[0].count).toBe(0);
    expect((await course.query("SELECT count(*)::int AS count FROM course_versions WHERE completion_policy->'supportPromise'->>'hasDirectSupport'='true'")).rows[0].count).toBe(0);
    expect((await learning.query("SELECT count(*)::int AS count FROM practical_tasks WHERE title='M4 development project/revision technical fixture'")).rows[0].count).toBe(0);
    expect((await learning.query("SELECT count(*)::int AS count FROM questions WHERE title='M4 development revision recovery question'")).rows[0].count).toBe(0);
    expect((await payment.query("SELECT count(*)::int AS count FROM orders WHERE course_title='M4 technical safe-off fixture'")).rows[0].count).toBe(0);
  } finally { await Promise.all([auth.end(), course.end(), learning.end(), payment.end()]); }
});

