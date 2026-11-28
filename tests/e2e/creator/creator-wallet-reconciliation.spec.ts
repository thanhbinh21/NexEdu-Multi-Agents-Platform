import { expect, request, test } from '@playwright/test';
import { randomUUID } from 'node:crypto';
import { creatorAdminIdentity } from '../helpers/creator-scenario';

test.use({ trace: 'off', video: 'off', screenshot: 'off' });
import pg from 'pg';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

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

test('Admin repairs a missing Creator earning through the real reconciliation UI @finance', async ({ page }) => {
  test.setTimeout(90_000);
  const payment = await ownerDb('payment');
  const auth = await request.newContext({ timeout: 30_000 });
  const orderId = randomUUID();
  const actorId = randomUUID();
  const paymentCode = `DEV-RECONCILIATION-${orderId}`;
  const paidAt = new Date(Date.now() - 8 * 24 * 60 * 60 * 1000);
  const browserErrors: string[] = [];
  let transactionOpen = false;
  page.on('pageerror', (error) => browserErrors.push(error.name));

  try {
    await payment.query('BEGIN');
    transactionOpen = true;
    await payment.query(
      `INSERT INTO orders
        (id, user_id, product_type, instructor_id, product_title, amount, revenue_share_pct,
         platform_fee_pct, currency, status, payment_method, payment_code, paid_at, created_at, updated_at)
       VALUES ($1, $2, 'COURSE', $3, 'Synthetic reconciliation UI fixture', 1000, 0.70,
         0.30, 'VND', 'COMPLETED', 'SEPAY', $4, $5, $5, $5)`,
      [orderId, actorId, actorId, paymentCode, paidAt],
    );
    await payment.query('COMMIT');
    transactionOpen = false;

    const adminIdentity = creatorAdminIdentity();
    const loginResponse = await auth.post('http://localhost:8000/auth/login', {
      data: { email: adminIdentity.email, password: adminIdentity.password },
    });
    const login = await loginResponse.json();
    expect(loginResponse.status()).toBe(200);
    expect(login.success).toBe(true);
    expect(login.data?.user?.role).toBe('ADMIN');
    await page.context().addCookies([
      { name: 'accessToken', value: login.data.accessToken as string, url: 'http://localhost:3000', httpOnly: true, sameSite: 'Lax' },
      { name: 'refreshToken', value: login.data.refreshToken as string, url: 'http://localhost:3000', httpOnly: true, sameSite: 'Lax' },
    ]);
    await page.goto('/admin/system');

    await page.getByRole('button', { name: 'Quét đối soát', exact: true }).click();
    const findingRow = page.getByRole('row').filter({ hasText: orderId.slice(0, 12) });
    await expect(findingRow).toBeVisible({ timeout: 20_000 });
    await expect(findingRow).toContainText('thiếu doanh thu Creator');
    await expect(findingRow).toContainText('700 đ');
    await findingRow.getByRole('textbox').fill('Khôi phục doanh thu đã xác minh.');
    await findingRow.getByRole('button', { name: 'Khôi phục doanh thu', exact: true }).click();
    await expect(findingRow).toHaveCount(0, { timeout: 20_000 });

    const earning = (await payment.query(
      `SELECT gross_amount::numeric::int AS gross_amount, platform_fee::numeric::int AS platform_fee,
              net_amount::numeric::int AS net_amount, status
         FROM instructor_earnings WHERE order_id = $1`,
      [orderId],
    )).rows[0] as { gross_amount: number; platform_fee: number; net_amount: number; status: string } | undefined;
    expect(earning).toEqual({ gross_amount: 1000, platform_fee: 300, net_amount: 700, status: 'AVAILABLE' });

    const finding = (await payment.query(
      `SELECT status FROM reconciliation_findings WHERE invariant_key = $1`,
      [`payment-order:${orderId}:creator-earning`],
    )).rows[0] as { status: string } | undefined;
    expect(finding).toEqual({ status: 'CLEARED' });

    expect(browserErrors).toEqual([]);
  } finally {
    try {
      if (transactionOpen) await payment.query('ROLLBACK');
      // Retain synthetic financial, reconciliation and delivery history for audit.
      console.info('Retained synthetic reconciliation fixture', { orderId, actorId });
    } finally {
      await payment.end();
      await auth.dispose();
    }
  }
});
