import { test, expect as playwrightExpect, type Page } from '@playwright/test';
import { createHash, randomUUID } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { loadDevelopmentIdentityEnv, resolveDevelopmentIdentities } from '../../../scripts/lib/development-identities.cjs';
import { PrismaClient } from '../../../services/payment-service/src/generated/prisma/index.js';

const expect = playwrightExpect.configure({ timeout: 30_000 });
loadDevelopmentIdentityEnv();
const admins = resolveDevelopmentIdentities().filter((x: { role: string }) => x.role === 'ADMIN');
const run = process.env.E2E_PAYOUT_ACCEPTANCE_RUN_ID ?? randomUUID();
const gate = 'http://127.0.0.1:8000';
const web = 'http://localhost:3000';
const hash = (value: string) => createHash('sha256').update(value).digest('hex');
function fixtureId(label: string) {
  const h = hash(run + ':' + label);
  return [h.slice(0, 8), h.slice(8, 12), '4' + h.slice(13, 16), '8' + h.slice(17, 20), h.slice(20, 32)].join('-');
}
function fixture(key: string) {
  const account = (BigInt('0x' + hash(run + key).slice(0, 12)) % 10_000_000_000n + 10_000_000_000n).toString();
  return { key, id: fixtureId(key), creator: fixtureId(key + '-creator'), earning: fixtureId(key + '-earning'),
    account, holder: 'Synthetic acceptance ' + key, mask: '********' + account.slice(-4), amount: 50_000 };
}
const a = fixture('A'), b = fixture('B');
const settlementNote = 'Đã kiểm tra lượt chuyển và chứng từ mô phỏng.';
let db: PrismaClient;
let tokens: string[];
let actorIds: string[];
type Fixture = typeof a;

async function api(token: string, path: string, method = 'GET', payload?: unknown, k?: string) {
  const res = await fetch(gate + path, { method, redirect: 'error', signal: AbortSignal.timeout(25_000),
    headers: { 'content-type': 'application/json', ...(token ? { authorization: 'Bearer ' + token } : {}), ...(k ? { 'idempotency-key': k } : {}) },
    ...(payload ? { body: JSON.stringify(payload) } : {}) });
  const json = await res.json();
  return { code: res.status, data: json.data };
}
async function auth(i: number) {
  const { email, password } = admins[i];
  const login = await api('', '/auth/login', 'POST', { email, password });
  if (login.code !== 200 || !login.data?.accessToken || !login.data.user?.id) throw new Error('Existing Admin ' + (i + 1) + ' login unavailable; response omitted');
  const caps = await api(login.data.accessToken, '/auth/admin/grants/me');
  for (const c of ['finance.payout.review', 'finance.payout.settle', 'finance.payout.reveal_bank']) {
    if (!caps.data?.capabilities?.includes(c)) throw new Error('Missing existing grant for Admin ' + (i + 1) + ': ' + c);
  }
  return { token: login.data.accessToken as string, actorId: login.data.user.id as string };
}
const url = (f: Fixture) => '/payment/api/admin/payouts/' + f.id;
async function read(f: Fixture) {
  return db.payout.findUniqueOrThrow({ where: { id: f.id }, include: { allocations: true, attempts: { orderBy: { attemptNumber: 'asc' } } } });
}
async function ensureFixture(f: Fixture) {
  const found = await db.payout.findUnique({ where: { id: f.id } });
  if (!found) await db.$transaction(async tx => {
    await tx.instructorEarning.create({ data: { id: f.earning, orderId: fixtureId(f.key + '-order'), instructorId: f.creator,
      grossAmount: 100_000, netAmount: 100_000, status: 'AVAILABLE' } });
    await tx.payout.create({ data: { id: f.id, instructorId: f.creator, amount: f.amount, bankAccountMasked: f.mask,
      adminNote: run, destinationSnapshot: { bankAccount: f.account, bankAccountMasked: f.mask, accountHolder: f.holder, bankName: 'Vietcombank' },
      allocations: { create: { earningId: f.earning, amount: f.amount, status: 'RESERVED' } } } });
  });
  const row = await read(f);
  if (row.instructorId !== f.creator || row.allocations.length !== 1 || row.allocations[0].earningId !== f.earning) throw new Error('Fixture ownership mismatch');
  console.info('Retained synthetic payout', f.key, f.id, 'creator', f.creator, 'earning', f.earning, 'run', run);
}
async function ensureUnknown(f: Fixture) {
  let row = await read(f);
  if (row.status === 'PENDING') expect((await api(tokens[0], url(f), 'PATCH', { status: 'APPROVED' })).code).toBe(200);
  if (!row.attempts.length) expect((await api(tokens[0], url(f) + '/transfer/start', 'POST', {}, fixtureId(f.key + '-start'))).code).toBe(201);
  row = await read(f);
  const original = row.attempts[0];
  if (original.status === 'IN_PROGRESS') expect((await api(tokens[0], url(f) + '/transfer/uncertain', 'POST',
    { attemptId: original.id, reason: 'Synthetic bank instruction awaiting independent evidence' })).code).toBe(200);
  return (await read(f)).attempts[0];
}
async function browserLogin(page: Page) {
  console.info('Browser sign-in started');
  await page.goto(web + '/login?returnTo=%2Fadmin%2Fpayouts');
  const password = page.getByLabel('Mật khẩu', { exact: true });
  await password.waitFor();
  try {
    await page.getByLabel('Email', { exact: true }).fill(admins[1].email);
    await password.fill(admins[1].password);
  } catch { throw new Error('Admin sign-in fields unavailable'); }
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await expect(page).not.toHaveURL(/\/login(?:\?|$)/, { timeout: 45_000 });
  await page.goto(web + '/admin/payouts');
  await page.getByRole('heading', { name: 'Quản lý rút tiền' }).waitFor({ timeout: 40_000 });
  console.info('Admin payout queue loaded');
}
async function navigateDrawer(page: Page, f: Fixture) {
  await page.evaluate(id => window.history.pushState({}, '', '/admin/payouts?payoutId=' + encodeURIComponent(id)), f.id);
}
async function open(page: Page, f: Fixture) {
  console.info('Opening payout drawer', f.key);
  await navigateDrawer(page, f);
  await expect(page.getByText(f.holder, { exact: true })).toBeVisible({ timeout: 35_000 });
}
async function password(page: Page) {
  const input = page.locator('#admin-reauth-password');
  await input.waitFor({ timeout: 20_000 });
  try { await input.fill(admins[1].password); } catch { throw new Error('Scoped Admin reauthentication field unavailable'); }
}
async function settle(page: Page, f: Fixture, ref: string) {
  const reference = page.getByLabel('Mã tham chiếu ngân hàng');
  if (await reference.getAttribute('readonly') === null) await reference.fill(ref);
  else await expect(reference).toHaveValue(ref);
  await page.getByRole('checkbox', { name: /Tôi đã kiểm tra sao kê/ }).check();
  await page.getByRole('button', { name: /Xác nhận đã chi trả/ }).click();
  await page.locator('#admin-reauth-reason').fill(settlementNote);
  await password(page);
  await page.getByRole('button', { name: 'Hoàn tất chi trả (PAID)' }).click();
  await expect.poll(async () => (await read(f)).status, { timeout: 40_000 }).toBe('PAID');
  const ledger = await read(f);
  expect(ledger.settlementReference).toBe(ref);
  expect(ledger.allocations.map(x => [x.status, Number(x.amount)])).toEqual([['SETTLED', f.amount]]);
  expect(await db.outboxEvent.count({ where: { eventKey: f.id, topic: 'payment.payout.status-changed.v1', payload: { path: ['status'], equals: 'PAID' } } })).toBe(1);
}
async function attest(page: Page, f: Fixture, outcome: 'SENT' | 'NOT_SENT', ref: string) {
  await page.getByLabel('Kết luận trên chứng từ').selectOption(outcome);
  const instruction = 'TEST:' + run.toUpperCase() + ':' + f.key;
  await page.locator('#payout-proof-locator').fill('Synthetic evidence ' + f.key + ' ' + run);
  await page.locator('#payout-instruction').fill(instruction);
  await page.locator('#payout-sha').fill(hash('Synthetic manual bank outcome ' + instruction + outcome));
  await page.locator('#payout-proof-amount').fill(String(f.amount));
  const observed = await page.evaluate(() => { const d = new Date(); return new Date(d.getTime() - 60_000 * d.getTimezoneOffset()).toISOString().slice(0, 19); });
  await page.locator('#payout-proof-time').fill(observed);
  if (outcome === 'SENT') await page.locator('#payout-transfer-ref').fill(ref);
  await page.locator('#payout-proof-reason').fill('Đã đối chiếu chứng từ mô phỏng của đúng lệnh thử nghiệm.');
  await page.getByRole('checkbox', { name: /Tôi đã đối chiếu/ }).check();
  await page.getByRole('button', { name: 'Xác thực và ghi nhận đối soát' }).click();
  await password(page);
  await page.getByRole('button', { name: 'Xác thực & tiếp tục' }).click();
  await expect.poll(async () => (await read(f)).attempts[0].status, { timeout: 35_000 }).toBe(outcome === 'SENT' ? 'VERIFIED_SENT' : 'FAILED');
}

test.describe('two-Admin payout evidence through the Development Gateway', () => {
  test.describe.configure({ mode: 'default', retries: 0, timeout: 180_000 });
  test.beforeAll(async () => {
    if (process.env.E2E_DISABLE_ARTIFACTS !== 'true' || process.env.E2E_SKIP_SEED !== 'true' || process.env.E2E_START_WEB === 'true') {
      throw new Error('Requires existing Development runtime, E2E_SKIP_SEED=true and E2E_DISABLE_ARTIFACTS=true');
    }
    const both = await Promise.all([auth(0), auth(1)]);
    tokens = both.map(x => x.token);
    actorIds = both.map(x => x.actorId);
    expect(actorIds[0] !== actorIds[1]).toBe(true);
    const { resolveDevelopmentTarget, verifyDevelopmentTarget } = await new Function('url', 'return import(url)')(pathToFileURL(resolve('scripts/lib/development-targets.mjs')).href);
    const target = resolveDevelopmentTarget('payment', { includeGenericOverrides: false });
    await verifyDevelopmentTarget(target);
    db = new PrismaClient({ datasources: { db: { url: target.connectionString } } });
    const [identity] = await db.$queryRaw<Array<{ db: string; schema: string }>>`SELECT current_database() AS db, current_schema() AS schema`;
    expect(identity).toEqual({ db: target.database, schema: target.schema });
    await ensureFixture(a); await ensureFixture(b);
  });
  test.afterAll(async () => { await db?.$disconnect(); });

  test('drawer reveals without reauth and drops accounts and delayed details on A to B navigation', async ({ page }) => {
    await browserLogin(page);
    await open(page, a);
    await page.getByRole('button', { name: 'Hiện số tài khoản' }).click();
    await expect(page.getByText(a.account, { exact: true })).toHaveCount(1);
    await expect(page.locator('#admin-reauth-password, #admin-reauth-reason')).toHaveCount(0);
    await expect(page.getByRole('img', { name: /VietQR/ })).toHaveCount(0);
    await open(page, b);
    expect(await page.getByText(a.account, { exact: true }).count()).toBe(0);
    await page.getByRole('button', { name: 'Hiện số tài khoản' }).click();
    await expect(page.getByText(b.account, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Ẩn số tài khoản' }).click();
    await expect(page.getByText(b.account, { exact: true })).toHaveCount(0);
    await open(page, a);
    await expect(page.getByText(a.account, { exact: true })).toHaveCount(0);
    await open(page, b);
    // Delay delivery of the genuine A response while B becomes the active drawer.
    let observed!: () => void, release!: () => void;
    const arrived = new Promise<void>(done => { observed = done; });
    const waitForRelease = new Promise<void>(done => { release = done; });
    let held = false;
    await page.route('**/admin/payouts*', async route => {
      const req = route.request();
      if (held || req.method() !== 'POST' || !req.headers()['next-action'] || !req.postData()?.includes(a.id)) return route.continue();
      held = true;
      const reply = await route.fetch();
      observed();
      await waitForRelease;
      await route.fulfill({ response: reply });
    });
    try {
      await navigateDrawer(page, a);
      await Promise.race([arrived, new Promise((_, reject) => setTimeout(() => reject(new Error('Detail request was not observed')), 15_000))]);
      await navigateDrawer(page, b);
      await expect(page.getByRole('dialog').getByText(b.id, { exact: true })).toBeVisible();
      await page.evaluate(({ staleHolder }) => {
        const state = document.documentElement.dataset;
        state.stalePayoutVisible = 'false';
        const watch = new MutationObserver(() => {
          const drawer = document.querySelector('[role="dialog"]');
          if (drawer?.textContent?.includes(staleHolder)) state.stalePayoutVisible = 'true';
        });
        watch.observe(document.body, { childList: true, subtree: true, characterData: true });
      }, { staleHolder: a.holder });
    } finally { release(); }
    await expect(page.getByText(b.holder, { exact: true })).toBeVisible();
    await expect(page.getByText(a.holder, { exact: true })).toHaveCount(0);
    await page.unrouteAll({ behavior: 'wait' });
    expect(await page.locator('html').getAttribute('data-stale-payout-visible')).toBe('false');
  });

  for (const [f, outcome] of [[a, 'SENT'], [b, 'NOT_SENT']] as const) test(outcome + ' verifies and settles only the intended attempt', async ({ page }) => {
    const original = await ensureUnknown(f);
    const ref = 'DEV-' + run + '-' + f.key;
    await browserLogin(page); await open(page, f);
    if (original.status === 'UNKNOWN') {
      expect((await api(tokens[1], url(f) + '/transfer/reconcile-not-sent', 'POST', { attemptId: original.id, reason: 'Only an unverified note' })).code).toBe(400);
      expect((await api(tokens[1], url(f) + '/transfer/start', 'POST', {}, randomUUID())).code).toBe(409);
      await expect(page.getByRole('button', { name: 'Bắt đầu chuyển khoản' })).toHaveCount(0);
      await attest(page, f, outcome, ref);
    }
    const recorded = await read(f);
    const originalAfter = recorded.attempts[0];
    expect(originalAfter.reconciliationEvidence).toMatchObject({ actorId: actorIds[1], initiatorId: actorIds[0], origin: 'ADMIN_BANK_EVIDENCE_ATTESTATION', outcome });
    expect(originalAfter.actorId).toBe(actorIds[0]);
    if (recorded.status !== 'PAID') {
      expect(recorded.allocations[0].status).toBe('RESERVED');
      if (outcome === 'SENT') {
        expect((await api(tokens[0], url(f) + '/transfer/start', 'POST', {}, randomUUID())).code).toBe(409);
        await expect(page.getByLabel('Mã tham chiếu ngân hàng')).toHaveValue(ref);
      } else {
        if (recorded.attempts.length === 1) {
          await page.getByRole('button', { name: 'Bắt đầu chuyển khoản' }).click();
          await expect(page.getByRole('img', { name: /VietQR/ })).toBeVisible();
          await expect(page.getByLabel('Mã tham chiếu ngân hàng')).toHaveValue('');
        }
        await expect.poll(async () => (await read(f)).attempts.length).toBe(2);
        expect((await api(tokens[1], url(f) + '/transfer/start', 'POST', {}, randomUUID())).code).toBe(409);
        await page.getByLabel('Mã tham chiếu ngân hàng').fill(ref);
        await expect(page.getByRole('img', { name: /VietQR/ })).toHaveCount(0);
      }
      await settle(page, f, ref);
    }
    const final = await read(f);
    expect(final.attempts.map(x => x.status)).toEqual(outcome === 'SENT' ? ['SETTLED'] : ['FAILED', 'SETTLED']);
    expect(final.attempts[0].id).toBe(original.id);
    const settledAttemptId = final.attempts[final.attempts.length - 1]!.id;
    expect((await api(tokens[1], url(f) + '/settle', 'POST', {
      manualTransferConfirmed: true,
      attemptId: settledAttemptId,
      debitConfirmed: true,
      bankReference: ref,
      note: settlementNote,
    }, `manual-settle:${f.id}:${settledAttemptId}:${hash(ref)}`)).code).toBe(200);
    expect(await db.outboxEvent.count({ where: { eventKey: f.id, topic: 'payment.payout.status-changed.v1', payload: { path: ['status'], equals: 'PAID' } } })).toBe(1);
    const ledger = await api(tokens[1], '/payment/api/admin/transactions?tab=payout&search=' + f.id);
    expect(ledger.data?.items?.[0]).toMatchObject({ id: f.id, status: 'PAID', providerVerified: false, verificationStatus: 'MANUAL_RECORDED' });
  });
});
