import { expect, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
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

async function retryDeadlockCleanup(operation: () => Promise<void>) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await operation();
      return;
    } catch (error) {
      const code = (error as { code?: string }).code;
      if (code !== '40P01' || attempt >= 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 250));
    }
  }
}

test('Creator partial withdrawal is reserved, reviewed, settled, and notified through the real UI @finance', async ({ page }) => {
  test.setTimeout(180_000);
  const scenario = await creatorScenario();
  const payment = await ownerDb('payment');
  const notification = await ownerDb('notification');
  const orderId = randomUUID();
  const earningId = randomUUID();
  const paidAt = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
  const paymentCode = `DEV-FINANCE-E2E-${orderId}`;
  const originalBankAccount = '000000000000';
  const updatedBankAccount = '111111111111';
  const browserErrors: string[] = [];
  let seedTransactionOpen = false;
  page.on('pageerror', (error) => browserErrors.push(error.name));

  try {
    await payment.query('BEGIN');
    seedTransactionOpen = true;
    await payment.query(
      `INSERT INTO orders
        (id, user_id, product_type, instructor_id, product_title, amount, revenue_share_pct,
         platform_fee_pct, currency, status, payment_method, payment_code, paid_at, created_at, updated_at)
       VALUES ($1, $2, 'COURSE', $3, 'Synthetic finance UI fixture', 20000000, 0.70,
         0.30, 'VND', 'COMPLETED', 'SEPAY', $4, $5, $5, $5)`,
      [orderId, scenario.creator.id, scenario.creator.id, paymentCode, paidAt],
    );
    await payment.query(
      `INSERT INTO order_events (id, order_id, event_type, version, payload, occurred_at, created_at)
       VALUES ($1, $2, 'PAYMENT_CONFIRMED', 1, $3::jsonb, $4, $4)`,
      [randomUUID(), orderId, JSON.stringify({ synthetic: true, source: 'finance-ui-acceptance' }), paidAt],
    );
    await payment.query(
      `INSERT INTO instructor_earnings
        (id, order_id, instructor_id, gross_amount, platform_fee, revenue_share_pct, platform_fee_pct,
         net_amount, status, available_at, created_at)
       VALUES ($1, $2, $3, 20000000, 6000000, 0.70, 0.30, 14000000, 'AVAILABLE', $4, $5)`,
      [earningId, orderId, scenario.creator.id, paidAt, paidAt],
    );
    await payment.query('COMMIT');
    seedTransactionOpen = false;

    await scenario.signIn(page, scenario.creator.email, '/creator/studio/settings');
    await expect(page.getByText('14.000.000 ₫', { exact: true }).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('0 ₫', { exact: true }).first()).toBeVisible();

    await page.getByLabel('Số tài khoản').fill(originalBankAccount);
    await page.getByLabel('Tên ngân hàng').fill('NGÂN HÀNG THỬ');
    await page.getByLabel('Tên chủ tài khoản').fill('CREATOR TEST');
    await page.getByRole('button', { name: 'Lưu thông tin ngân hàng' }).click();
    await expect(page.getByText(/Đã lưu: NGÂN HÀNG THỬ/)).toContainText('0000');

    const profile = await scenario.ok(scenario.creator.token, '/payment/api/instructor/payout-profile');
    expect(profile.bankAccountMasked).toContain('0000');
    expect(profile).not.toHaveProperty('bankAccount');

    const payoutAmount = page.getByLabel('Số tiền muốn rút');
    const requestPayout = page.getByRole('button', { name: 'Gửi yêu cầu rút tiền' });
    await expect(payoutAmount).toHaveValue('10000000');
    await expect(payoutAmount).toHaveAttribute('max', '10000000');
    await payoutAmount.fill('49999');
    await expect(page.getByText(/Số tiền rút tối thiểu là 50\.000 ₫/)).toBeVisible();
    await expect(requestPayout).toBeDisabled();
    await payoutAmount.fill('10000001');
    await expect(page.getByText('Số tiền rút tối đa là 10.000.000 ₫.')).toBeVisible();
    await expect(requestPayout).toBeDisabled();
    await payoutAmount.fill('50000.5');
    await expect(page.getByText('Số tiền rút phải là số VND nguyên.')).toBeVisible();
    await expect(requestPayout).toBeDisabled();
    await payoutAmount.fill('10000000');
    await expect(requestPayout).toBeEnabled();
    await requestPayout.click();
    const confirmation = page.getByRole('dialog');
    await expect(confirmation).toBeVisible();
    await confirmation.getByRole('button', { name: 'Gửi yêu cầu', exact: true }).click();
    await expect(page.getByText('Đã xác minh yêu cầu rút tiền trong lịch sử.')).toBeVisible();
    await expect(page.getByText('4.000.000 ₫', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('10.000.000 ₫', { exact: true }).first()).toBeVisible();

    const rejectedPayout = (await payment.query(
      `SELECT id, status, idempotency_key FROM payouts WHERE instructor_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [scenario.creator.id],
    )).rows[0] as { id: string; status: string; idempotency_key: string } | undefined;
    expect(rejectedPayout).toMatchObject({ status: 'PENDING' });

    await page.getByLabel('Số tài khoản').fill(updatedBankAccount);
    await page.getByLabel('Tên ngân hàng').fill('NGÂN HÀNG MỚI');
    await page.getByLabel('Tên chủ tài khoản').fill('CREATOR MỚI');
    await expect(page.getByText('Có thay đổi chưa lưu. Hãy cập nhật để áp dụng thông tin mới.')).toBeVisible();
    await page.getByRole('button', { name: 'Cập nhật thông tin ngân hàng' }).click();
    await expect(page.getByText(/Đã lưu: NGÂN HÀNG MỚI/)).toContainText('1111');
    const updatedProfile = await scenario.ok(scenario.creator.token, '/payment/api/instructor/payout-profile');
    expect(updatedProfile.bankAccountMasked).toContain('1111');
    expect(updatedProfile).not.toHaveProperty('bankAccount');

    await scenario.signIn(page, process.env.E2E_ADMIN_EMAIL!, '/admin/payouts');
    await page.getByPlaceholder('Lọc theo mã Creator').fill(scenario.creator.id);
    const rejectedPayoutRow = page.getByRole('row').filter({ hasText: rejectedPayout!.id.slice(0, 10) });
    await expect(rejectedPayoutRow).toContainText('0000');
    await expect(rejectedPayoutRow).not.toContainText('1111');
    await rejectedPayoutRow.getByRole('button', { name: 'Xem & xử lý' }).click();
    const reject = page.getByRole('button', { name: 'Từ chối yêu cầu', exact: true });
    await reject.click();
    await expect(page.getByText('Thiếu lý do từ chối')).toBeVisible();
    await page.locator('#drawer-payout-reject').fill('Thông tin yêu cầu cần được xác nhận lại.');
    await reject.click();
    await expect(page.getByText('Yêu cầu đã được từ chối', { exact: true })).toBeVisible();
    await page.keyboard.press('Escape');
    await expect.poll(async () => {
      const result = await payment.query('SELECT status FROM payouts WHERE id = $1', [rejectedPayout!.id]);
      return result.rows[0]?.status;
    }, { timeout: 15_000, intervals: [100, 250, 500, 1_000] }).toBe('REJECTED');
    await expect.poll(async () => {
      const result = await payment.query('SELECT status FROM payout_allocations WHERE payout_id = $1', [rejectedPayout!.id]);
      return result.rows[0]?.status;
    }, { timeout: 15_000, intervals: [100, 250, 500, 1_000] }).toBe('RELEASED');
    await expect(rejectedPayoutRow).toContainText('Từ chối');
    const rejectedLedger = (await payment.query(
      `SELECT p.status AS payout_status, a.status AS allocation_status
         FROM payouts p JOIN payout_allocations a ON a.payout_id = p.id
        WHERE p.id = $1`,
      [rejectedPayout!.id],
    )).rows[0] as { payout_status: string; allocation_status: string } | undefined;
    expect(rejectedLedger).toEqual({ payout_status: 'REJECTED', allocation_status: 'RELEASED' });

    await scenario.signIn(page, scenario.creator.email, '/creator/studio/settings');
    await expect(page.getByText('14.000.000 ₫', { exact: true }).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('0 ₫', { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/Đã lưu: NGÂN HÀNG MỚI/)).toContainText('1111');
    await expect(page.getByText('Để lưu mọi thay đổi, hãy nhập lại đủ số tài khoản hiện tại hoặc mới. Số đã lưu được che.')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cập nhật thông tin ngân hàng' })).toBeVisible();
    await payoutAmount.fill('50000');
    await requestPayout.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.getByRole('dialog').getByRole('button', { name: 'Gửi yêu cầu', exact: true }).click();
    await expect(page.getByText('Đã xác minh yêu cầu rút tiền trong lịch sử.')).toBeVisible();
    await expect(page.getByText('13.950.000 ₫', { exact: true }).first()).toBeVisible();
    await expect(page.getByText('50.000 ₫', { exact: true }).first()).toBeVisible();

    const payout = (await payment.query(
      `SELECT id, status, idempotency_key FROM payouts WHERE instructor_id = $1 ORDER BY created_at DESC LIMIT 1`,
      [scenario.creator.id],
    )).rows[0] as { id: string; status: string; idempotency_key: string } | undefined;
    expect(payout).toMatchObject({ status: 'PENDING' });
    expect(payout!.id).not.toBe(rejectedPayout!.id);
    expect(payout!.idempotency_key).not.toBe(rejectedPayout!.idempotency_key);

    await scenario.signIn(page, process.env.E2E_ADMIN_EMAIL!, '/admin/payouts');
    await page.getByPlaceholder('Lọc theo mã Creator').fill(scenario.creator.id);
    const payoutRow = page.getByRole('row').filter({ hasText: payout!.id.slice(0, 10) });
    await expect(payoutRow).toContainText('1111');
    await expect(payoutRow).not.toContainText(updatedBankAccount);
    await payoutRow.getByRole('button', { name: 'Xem & xử lý' }).click();
    const bankDetails = page.getByRole('dialog');
    await bankDetails.getByRole('button', { name: 'Hiện số tài khoản' }).click();
    await expect(bankDetails.getByText(updatedBankAccount, { exact: true })).toBeVisible();
    await expect(bankDetails.getByText('NGÂN HÀNG MỚI', { exact: true })).toBeVisible();
    await expect(bankDetails.getByRole('button', { name: 'Bắt đầu chuyển khoản' })).toHaveCount(0);
    await bankDetails.getByRole('button', { name: /Duyệt yêu cầu/ }).click();
    await expect(bankDetails.getByRole('img', { name: /VietQR/ })).toBeVisible();
    await expect(bankDetails.getByText(updatedBankAccount, { exact: true })).toBeVisible();
    await expect(bankDetails.getByRole('button', { name: /Bắt đầu/ })).toHaveCount(0);

    await scenario.signIn(page, process.env.E2E_ADMIN_SECONDARY_EMAIL!, '/admin/payouts?payoutId=' + payout!.id);
    await expect(page.getByRole('img', { name: /VietQR/ })).toBeVisible();
    const reference = 'DEV-' + payout!.id;
    await page.getByLabel('Mã tham chiếu giao dịch').fill(reference);
    await page.getByRole('button', { name: 'Xác nhận chi trả', exact: true }).click();
    await page.locator('#admin-reauth-reason').fill('Đối chiếu chứng từ mô phỏng của yêu cầu thử nghiệm.');
    await page.locator('#admin-reauth-password').fill(process.env.E2E_PASSWORD!);
    await page.getByRole('dialog').filter({ has: page.locator('#admin-reauth-password') }).getByRole('button', { name: 'Xác nhận chi trả', exact: true }).click();
    await expect.poll(async () => (await payment.query('SELECT status FROM payouts WHERE id = $1', [payout!.id])).rows[0]?.status).toBe('PAID');
    await expect(page.getByRole('button', { name: 'Xác nhận chi trả', exact: true })).toHaveCount(0);

    const ledger = (await payment.query(
      `SELECT p.status AS payout_status, p.amount::numeric AS payout_amount,
              a.status AS allocation_status, a.amount::numeric AS allocation_amount,
              e.status AS earning_status, e.net_amount::numeric AS net_amount,
              p.settlement_reference, pa.status AS attempt_status
         FROM payouts p
         JOIN payout_allocations a ON a.payout_id = p.id
         JOIN instructor_earnings e ON e.id = a.earning_id
         JOIN payout_attempts pa ON pa.payout_id = p.id
        WHERE p.id = $1`,
      [payout!.id],
    )).rows[0] as Record<string, unknown>;
    expect(ledger).toMatchObject({
      payout_status: 'PAID', allocation_status: 'SETTLED', earning_status: 'AVAILABLE', attempt_status: 'SETTLED',
      settlement_reference: reference,
    });
    expect(Number(ledger.payout_amount)).toBe(50_000);
    expect(Number(ledger.allocation_amount)).toBe(50_000);
    expect(Number(ledger.net_amount)).toBe(14_000_000);

    const paidOutbox = (await payment.query(
      `SELECT id FROM outbox_events
        WHERE topic = 'payment.payout.status-changed.v1'
          AND payload->>'payout_id' = $1 AND payload->>'status' = 'PAID'
        ORDER BY created_at DESC LIMIT 1`,
      [payout!.id],
    )).rows[0] as { id: string } | undefined;
    expect(paidOutbox).toBeTruthy();
    await expect.poll(async () => {
      const result = await payment.query('SELECT status FROM outbox_events WHERE id = $1', [paidOutbox!.id]);
      return result.rows[0]?.status;
    }, { timeout: 30_000, intervals: [1_000, 2_000, 3_000] }).toBe('PUBLISHED');
    await payment.query(
      `UPDATE outbox_events
          SET status = 'FAILED', retry_count = 3, next_attempt_at = NOW() + INTERVAL '1 day',
              last_error = 'OUTBOX_PUBLISH_FAILED', updated_at = NOW()
        WHERE id = $1 AND status = 'PUBLISHED'`,
      [paidOutbox!.id],
    );
    await page.goto('/admin/system');
    const failedEventRow = page.getByRole('row').filter({ hasText: paidOutbox!.id.slice(0, 12) });
    await expect(failedEventRow).toBeVisible({ timeout: 30_000 });
    await page.getByLabel(`Lý do khôi phục ${paidOutbox!.id}`).fill('Xác minh trạng thái đã ổn định.');
    await failedEventRow.getByRole('button', { name: 'Thử lại', exact: true }).click();
    await expect(failedEventRow).toHaveCount(0);
    await expect.poll(async () => {
      const result = await payment.query('SELECT status FROM outbox_events WHERE id = $1', [paidOutbox!.id]);
      return result.rows[0]?.status;
    }, { timeout: 30_000, intervals: [1_000, 2_000, 3_000] }).toBe('PUBLISHED');
    await expect.poll(async () => {
      const result = await notification.query('SELECT count(*)::int AS count FROM notifications WHERE event_id = $1', [paidOutbox!.id]);
      return result.rows[0].count as number;
    }, { timeout: 15_000, intervals: [1_000, 2_000, 3_000] }).toBe(1);

    await expect.poll(async () => {
      const result = await scenario.ok(scenario.creator.token, '/notification/api/my?limit=100');
      return result.items
        .filter((item: { type: string; metadata?: { payoutId?: string } }) => item.type === 'PAYOUT_UPDATED' && item.metadata?.payoutId === payout!.id)
        .map((item: { metadata?: { status?: string } }) => item.metadata?.status);
    }, { timeout: 45_000, intervals: [1_000, 2_000, 3_000] }).toEqual(expect.arrayContaining(['PENDING', 'PAID']));
    await expect.poll(async () => {
      const rows = await notification.query(
        `SELECT count(*)::int AS count FROM notifications
          WHERE type = 'SYSTEM' AND status = 'SENT' AND metadata->>'payoutId' = $1`,
        [payout!.id],
      );
      return rows.rows[0].count as number;
    }, { timeout: 45_000, intervals: [1_000, 2_000, 3_000] }).toBeGreaterThan(0);

    await scenario.signIn(page, scenario.creator.email, '/creator/studio/settings');
    await expect(page.getByText('13.950.000 ₫', { exact: true }).first()).toBeVisible({ timeout: 30_000 });
    await expect(page.getByText('50.000 ₫', { exact: true }).first()).toBeVisible();

    await page.setViewportSize({ width: 390, height: 844 });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    expect(browserErrors).toEqual([]);
  } finally {
    try {
      if (seedTransactionOpen) {
        await payment.query('ROLLBACK');
        seedTransactionOpen = false;
      }
      let payoutIds: string[] = [];
      let eventIds: string[] = [];
      const orderIds = [orderId];
      await retryDeadlockCleanup(async () => {
        await payment.query('BEGIN');
        try {
          payoutIds = (await payment.query('SELECT id FROM payouts WHERE instructor_id = $1', [scenario.creator.id])).rows.map((row) => row.id as string);
          if (payoutIds.length) {
            await payment.query('DELETE FROM notification_outbox WHERE source_resource_id = ANY($1::text[])', [payoutIds]);
            await payment.query('DELETE FROM payout_attempts WHERE payout_id = ANY($1::text[])', [payoutIds]);
            await payment.query('DELETE FROM payout_allocations WHERE payout_id = ANY($1::text[])', [payoutIds]);
            await payment.query('DELETE FROM payouts WHERE id = ANY($1::text[])', [payoutIds]);
          }
          eventIds = (await payment.query(
            `SELECT id FROM outbox_events
              WHERE payload->>'order_id' = ANY($1::text[]) OR payload->>'payout_id' = ANY($2::text[])`,
            [orderIds, payoutIds],
          )).rows.map((row) => row.id as string);
          await payment.query(
            `DELETE FROM reconciliation_findings WHERE invariant_key = ANY($1::text[])`,
            [orderIds.map((id) => `payment-order:${id}:creator-earning`)],
          );
          await payment.query('DELETE FROM outbox_events WHERE id = ANY($1::text[])', [eventIds]);
          await payment.query('DELETE FROM instructor_payout_profiles WHERE instructor_id = $1', [scenario.creator.id]);
          await payment.query('DELETE FROM instructor_earnings WHERE order_id = ANY($1::text[])', [orderIds]);
          await payment.query('DELETE FROM order_events WHERE order_id = ANY($1::text[])', [orderIds]);
          await payment.query('DELETE FROM orders WHERE id = ANY($1::text[])', [orderIds]);
          await payment.query('COMMIT');
        } catch (error) {
          await payment.query('ROLLBACK').catch(() => undefined);
          throw error;
        }
      });
      if (eventIds.length) await notification.query('DELETE FROM notifications WHERE event_id = ANY($1::text[])', [eventIds]);
      await notification.query(
        `DELETE FROM notifications WHERE metadata->>'payoutId' = ANY($1::text[])`,
        [payoutIds],
      );
    } finally {
      await payment.end();
      await notification.end();
      await scenario.cleanup();
    }
  }
});
