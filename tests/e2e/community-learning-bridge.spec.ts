import { createHash } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import pg from 'pg';

const password = process.env.E2E_PASSWORD || '12345678';
const paidLearnerId = 'nexedu-canonical-student-paid';

async function loginAsPaidLearner(page: Page) {
  await page.goto('/login');
  await page.locator('input[name="email"]').fill('paid.learner@nexedu.test');
  await page.locator('input[name="password"]').fill(password);
  await page.getByRole('button', { name: 'Đăng nhập' }).click();
  await expect(page).toHaveURL(/\/dashboard(?:\/|$)/);
}

test('authenticated community thread hydrates its reply control without mismatch', async ({ page }) => {
  const hydrationErrors: string[] = [];
  page.on('console', (message) => {
    if (message.type() === 'error' && /hydration failed|hydration mismatch/i.test(message.text())) {
      hydrationErrors.push(message.text());
    }
  });

  await loginAsPaidLearner(page);

  await page.goto('/community/threads/nexedu-canonical-community-thread-01');
  await expect(page.getByRole('button', { name: 'Gửi phản hồi' })).toBeEnabled();
  await expect(page.getByRole('region', { name: 'Học tiếp từ thảo luận này' })).toBeVisible();
  expect(hydrationErrors).toEqual([]);
});

test('expired refresh session returns a protected deep link to login', async ({ page, context }) => {
  await loginAsPaidLearner(page);
  const cookies = await context.cookies('http://localhost:3000');
  const refreshToken = cookies.find((cookie) => cookie.name === 'refreshToken')?.value;
  expect(refreshToken).toBeTruthy();
  const refreshTokenHash = createHash('sha256').update(refreshToken!).digest('hex');
  if (process.env.NODE_ENV !== 'development' || !process.env.DATABASE_URL) {
    throw new Error('Run the session-expiry acceptance test through the verified development database wrapper.');
  }
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL });

  try {
    await client.connect();
    const expired = await client.query(`
      UPDATE refresh_tokens SET expires_at = NOW() - INTERVAL '1 second'
      WHERE token = $1 AND user_id = $2 RETURNING id
    `, [refreshTokenHash, paidLearnerId]);
    expect(expired.rowCount).toBe(1);

    await context.clearCookies({ name: 'accessToken' });
    await page.goto('/dashboard/orders');
    await expect(page).toHaveURL(/\/login\?returnTo=%2Fdashboard%2Forders$/);
  } finally {
    if (client) {
      await client.query('DELETE FROM refresh_tokens WHERE token = $1 AND user_id = $2', [refreshTokenHash, paidLearnerId]).catch(() => undefined);
      await client.end().catch(() => undefined);
    }
  }
});
