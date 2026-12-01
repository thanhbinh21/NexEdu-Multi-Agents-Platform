import { test, expect, type APIRequestContext } from '@playwright/test';
import { createHash, createHmac, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';
import bcrypt from 'bcryptjs';
import pg from 'pg';
import { createClient } from 'redis';

// Technical proof fixtures exercise the real owners; they are not inbox or Google-provider evidence.
test.use({ trace: 'off', video: 'off', screenshot: 'off' });
test.describe.configure({ mode: 'serial' });
test.setTimeout(120_000);

const gateway = process.env.GATEWAY_URL || 'http://localhost:8000';
const marker = `auth-lifecycle-${randomUUID()}`;
const password = `Development ${randomUUID()}`;
const preserveFixtures = process.env.AUTH_LIFECYCLE_PRESERVE_FIXTURES === '1';
const emails: string[] = [];
const preservedUserIds: string[] = [];
let db: pg.Client;
let notificationDb: pg.Client;
let otpSecret: string;
let jwtSecret: string;
let redisUrl: string;

const hash = (value: string) => createHash('sha256').update(value).digest('hex');

async function api(request: APIRequestContext, path: string, body?: unknown, token?: string, method = 'POST') {
  const response = await request.fetch(`${gateway}/auth${path}`, {
    method, ...(body === undefined ? {} : { data: body }),
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  const envelope = await response.json();
  expect(envelope.code).toBe(response.status());
  expect(envelope.success).toBe(response.ok());
  expect(typeof envelope.trace_id).toBe('string');
  return { status: response.status(), data: envelope.data, headers: response.headers() };
}

async function pending(role: 'LEARNER' | 'CREATOR' = 'LEARNER') {
  const id = randomUUID();
  const ticket = randomBytes(32).toString('base64url');
  const email = `${marker}-${emails.length}@nexedu.test`;
  const code = '004207';
  emails.push(email);
  const otp = createHmac('sha256', otpSecret).update(`REGISTER:${id}:1:${code}`).digest('hex');
  await db.query(`INSERT INTO auth_challenges (id,ticket_hash,purpose,email,otp_hash,payload,expires_at)
    VALUES ($1,$2,'REGISTER',$3,$4,$5,now()+interval '10 minutes')`,
  [id, hash(ticket), email, otp, JSON.stringify({ name: 'Authentication technical fixture', passwordHash: await bcrypt.hash(password, 10), accountType: role })]);
  return { id, ticket, email, code };
}

async function activate(request: APIRequestContext, role: 'LEARNER' | 'CREATOR' = 'LEARNER') {
  const fixture = await pending(role);
  const result = await api(request, '/email/verify', { challengeTicket: fixture.ticket, code: fixture.code });
  expect(result.status).toBe(200);
  return { ...fixture, ...result.data };
}

test.beforeAll(async () => {
  const { resolveAndVerifyDevelopmentTargets } = await new Function('specifier', 'return import(specifier)')(
    pathToFileURL(resolve('scripts/lib/development-targets.mjs')).href,
  );
  const [target, notificationTarget] = await resolveAndVerifyDevelopmentTargets(['auth', 'platform'], { includeGenericOverrides: false });
  db = new pg.Client({ connectionString: target.connectionString, connectionTimeoutMillis: 15_000 });
  await db.connect();
  notificationDb = new pg.Client({ connectionString: notificationTarget.connectionString, connectionTimeoutMillis: 15_000 });
  await notificationDb.connect();
  const ownerEnv = parseEnv(readFileSync('services/auth-service/.env', 'utf8'));
  otpSecret = ownerEnv.AUTH_OTP_SECRET;
  jwtSecret = ownerEnv.JWT_SECRET;
  redisUrl = ownerEnv.REDIS_URL;
  expect(Boolean(otpSecret)).toBe(true);
});

test.afterAll(async () => {
  if (!db) return;
  try {
    if (preserveFixtures) {
      const owned = await db.query('SELECT id FROM users WHERE email = ANY($1::text[]) ORDER BY id', [emails]);
      preservedUserIds.push(...owned.rows.map(row => row.id));
      console.info(`[auth-lifecycle] preserved fixture user ids: ${preservedUserIds.join(', ') || '(none)'}`);
      return;
    }
    const owned = await db.query('SELECT id FROM users WHERE email = ANY($1::text[])', [emails]);
    const ids = owned.rows.map(row => row.id);
    await db.query('BEGIN');
    await db.query('DELETE FROM auth_challenges WHERE email = ANY($1::text[])', [emails]);
    await db.query('DELETE FROM notification_outbox WHERE recipient_user_id = ANY($1::text[])', [ids]);
    await db.query('DELETE FROM audit_logs WHERE actor_id = ANY($1::text[]) OR resource_id = ANY($1::text[])', [ids]);
    await db.query('DELETE FROM users WHERE id = ANY($1::text[])', [ids]);
    await db.query('COMMIT');
    await notificationDb.query('DELETE FROM notifications WHERE user_id = ANY($1::text[])', [ids]);
    const cache = createClient({ url: redisUrl, socket: { connectTimeout: 10_000, reconnectStrategy: false } });
    cache.on('error', () => undefined);
    try {
      await cache.connect();
      if (ids.length) await cache.del(ids.map(id => `session:${id}`));
    } finally { if (cache.isOpen) await cache.quit(); }
  } catch (error) { await db.query('ROLLBACK'); throw error; }
  finally { await db.end(); if (notificationDb) await notificationDb.end(); }
});

test('LEARNER: pending proof has no account; leading-zero OTP activates once without granting a credential', async ({ request }) => {
  const fixture = await pending('LEARNER');
  const before = await db.query('SELECT count(*)::int count FROM users WHERE email=$1', [fixture.email]);
  expect(before.rows[0].count).toBe(0);
  const verify = () => api(request, '/email/verify', { challengeTicket: fixture.ticket, code: fixture.code });
  const results = await Promise.all([verify(), verify()]);
  expect(results.map(r => r.status).sort()).toEqual([200, 400]);
  const issued = results.find(r => r.status === 200)!.data;
  expect(issued.user.role).toBe('LEARNER');
  expect(issued.session.persistence).toBe('session');
  expect(Date.parse(issued.session.expiresAt) - Date.now()).toBeLessThanOrEqual(86_400_000);
  const state = await db.query(`SELECT email_verified_at,legacy_auth_allowed,
    (SELECT count(*)::int FROM creator_credentials WHERE user_id=users.id) credentials FROM users WHERE email=$1`, [fixture.email]);
  expect(state.rows.length).toBe(1);
  expect(state.rows[0].email_verified_at).not.toBeNull();
  expect(state.rows[0].legacy_auth_allowed).toBe(false);
  expect(state.rows[0].credentials).toBe(0);
  const login = await api(request, '/login', { email: fixture.email, password });
  expect(login.status).toBe(200);
  expect(typeof login.data.accessToken).toBe('string');
  expect((await api(request, '/email/verify', { challengeTicket: fixture.ticket, code: fixture.code })).status).toBe(400);
});

test('CREATOR: open self-registration and unlinked OTP challenges are rejected without an approved invitation', async ({ request }) => {
  const uninvitedEmail = `${marker}-uninvited-creator@nexedu.test`;
  const registerRes = await api(request, '/register', {
    email: uninvitedEmail,
    password,
    name: 'Uninvited Creator Fixture',
    accountType: 'CREATOR',
  });
  expect(registerRes.status).toBe(403);

  const fixture = await pending('CREATOR');
  const verify = () => api(request, '/email/verify', { challengeTicket: fixture.ticket, code: fixture.code });
  const results = await Promise.all([verify(), verify()]);
  expect(results.map(r => r.status)).toEqual([400, 400]);
  const created = await db.query('SELECT count(*)::int count FROM users WHERE email=$1', [fixture.email]);
  expect(created.rows[0].count).toBe(0);
});

test('OTP rejects expiry, old code versions and the sixth attempt; initial resend cooldown is server-owned', async ({ request }) => {
  const fixture = await pending();
  const cooldown = await api(request, '/email/resend', { challengeTicket: fixture.ticket });
  expect(cooldown.status).toBe(429);
  expect(Number(cooldown.headers['retry-after'])).toBeGreaterThan(0);
  await db.query('UPDATE auth_challenges SET code_version=2 WHERE id=$1', [fixture.id]);
  expect((await api(request, '/email/verify', { challengeTicket: fixture.ticket, code: fixture.code })).status).toBe(400);
  await db.query('UPDATE auth_challenges SET code_version=1,attempt_count=0 WHERE id=$1', [fixture.id]);
  for (let attempt = 0; attempt < 5; attempt++) {
    expect((await api(request, '/email/verify', { challengeTicket: fixture.ticket, code: '999999' })).status).toBe(400);
  }
  expect((await api(request, '/email/verify', { challengeTicket: fixture.ticket, code: fixture.code })).status).toBe(400);
  const expired = await pending();
  await db.query("UPDATE auth_challenges SET expires_at = now() - interval '1 minute' WHERE id=$1", [expired.id]);
  expect((await api(request, '/email/verify', { challengeTicket: expired.ticket, code: expired.code })).status).toBe(400);
});

test('reset claims once, invalidates all recovery/OAuth/refresh proofs, and preserves identity', async ({ request }) => {
  const fixture = await activate(request);
  const tokens = [randomBytes(32).toString('hex'), randomBytes(32).toString('hex')];
  for (const token of tokens) await db.query(`INSERT INTO password_reset_tokens (id,token_hash,user_id,expires_at)
    VALUES ($1,$2,$3,now()+interval '15 minutes')`, [randomUUID(), hash(token), fixture.user.id]);
  const handoff = randomBytes(32).toString('hex');
  await db.query(`INSERT INTO oauth_handoffs (id,code_hash,user_id,auth_version,expires_at)
    VALUES ($1,$2,$3,0,now()+interval '2 minutes')`, [randomUUID(), hash(handoff), fixture.user.id]);
  const newPassword = `Replacement ${randomUUID()}`;
  const reset = () => api(request, '/reset-password', { token: tokens[0], newPassword });
  expect((await Promise.all([reset(), reset()])).map(r => r.status).sort()).toEqual([200, 400]);
  expect((await api(request, '/reset-password', { token: tokens[1], newPassword })).status).toBe(400);
  expect((await api(request, '/refresh', { refreshToken: fixture.refreshToken })).status).toBe(401);
  expect((await api(request, '/google/exchange', { handoff })).status).toBe(400);
  expect((await api(request, '/login', { email: fixture.email, password })).status).toBe(401);
  const login = await api(request, '/login', { email: fixture.email, password: newPassword });
  expect(login.status).toBe(200);
  expect(login.data.user.id).toBe(fixture.user.id);
  expect(login.data.user.role).toBe('LEARNER');
  const wrong = await api(request, '/password/change', { currentPassword: password, newPassword: password }, login.data.accessToken);
  expect(wrong.status).toBe(401);
  expect(wrong.data.reason).toBe('CURRENT_PASSWORD_INVALID');
  const change = await api(request, '/password/change', { currentPassword: newPassword, newPassword: password }, login.data.accessToken);
  expect(change.status).toBe(200);
  expect((await api(request, '/refresh', { refreshToken: login.data.refreshToken })).status).toBe(401);
});

test('Google LINK exchanges for an already verified fixture preserve the user and verification timestamp', async ({ request }) => {
  const fixture = await activate(request);
  const subject = `${marker}-google-subject`;
  const before = await db.query('SELECT email_verified_at::text verified FROM users WHERE id=$1', [fixture.user.id]);
  for (let attempt = 0; attempt < 2; attempt++) {
    const proof = await api(request, '/reauthenticate', { currentPassword: password }, fixture.accessToken);
    expect(proof.status).toBe(200);
    expect((await api(request, '/google/link', { reauthTicket: proof.data.reauthTicket }, fixture.accessToken)).status).toBe(200);
    const challenge = await db.query('SELECT id,session_id FROM auth_challenges WHERE ticket_hash=$1 AND user_id=$2', [hash(proof.data.reauthTicket), fixture.user.id]);
    const handoff = randomBytes(32).toString('base64url');
    // Synthetic provider proof fixture: exercises actual Auth/Prisma LINK, not Google consent/token validation.
    await db.query(`INSERT INTO oauth_handoffs (id,code_hash,intent,user_id,auth_version,session_revision,reauth_challenge_id,provider_subject,provider_email,session_id,expires_at)
      VALUES ($1,$2,'LINK',$3,0,$4,$5,$6,$7,$8,now()+interval '2 minutes')`,
    [randomUUID(), hash(handoff), fixture.user.id, hash(fixture.accessToken), challenge.rows[0].id, subject, fixture.email, challenge.rows[0].session_id]);
    const exchanged = await api(request, '/google/exchange', { handoff }, fixture.accessToken);
    expect(exchanged.status).toBe(200);
    expect(exchanged.data.linked).toBe(true);
    expect((await api(request, '/google/exchange', { handoff }, fixture.accessToken)).status).toBe(400);
  }
  const identity = await db.query('SELECT user_id FROM oauth_identities WHERE provider_subject=$1', [subject]);
  expect(identity.rows.map(row => row.user_id)).toEqual([fixture.user.id]);
  const after = await db.query('SELECT email_verified_at::text verified FROM users WHERE id=$1', [fixture.user.id]);
  expect(after.rows[0].verified).toBe(before.rows[0].verified);
});

test('session families isolate revocation and contain confirmed refresh reuse after the grace window', async ({ request }) => {
  const fixture = await activate(request);
  const login = () => api(request, '/login', { email: fixture.email, password });
  const second = (await login()).data;
  const third = (await login()).data;
  const sessionId = (token: string) => JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString()).sid;
  const firstId = sessionId(fixture.accessToken);
  const secondId = sessionId(second.accessToken);
  expect(typeof firstId).toBe('string');
  expect(secondId).not.toBe(firstId);
  const listed = await api(request, '/sessions', undefined, fixture.accessToken, 'GET');
  expect(listed.status).toBe(200);
  expect(listed.data.items.find((item: any) => item.id === firstId)?.isCurrent).toBe(true);
  expect(listed.data.items.some((item: any) => item.id === secondId)).toBe(true);

  const proof = await api(request, '/reauthenticate', { currentPassword: password }, fixture.accessToken);
  expect(proof.status).toBe(200);
  const revoked = await api(request, `/sessions/${secondId}/revoke`, { reauthTicket: proof.data.reauthTicket }, fixture.accessToken);
  expect(revoked.status).toBe(200);
  expect(revoked.data.currentSessionRevoked).toBe(false);
  expect((await api(request, '/refresh', { refreshToken: second.refreshToken })).status).toBe(401);
  const rotated = await api(request, '/refresh', { refreshToken: fixture.refreshToken });
  expect(rotated.status).toBe(200);
  expect(sessionId(rotated.data.accessToken)).toBe(firstId);
  expect((await api(request, '/refresh', { refreshToken: fixture.refreshToken })).status).toBe(409);
  // Move only this fixture's predecessor beyond grace without a wall-clock sleep.
  const aged = await db.query("UPDATE refresh_tokens SET consumed_at=consumed_at-interval '11 seconds' WHERE token=$1 AND user_id=$2 AND consumed_at IS NOT NULL", [hash(fixture.refreshToken), fixture.user.id]);
  expect(aged.rowCount).toBe(1);
  expect((await api(request, '/refresh', { refreshToken: fixture.refreshToken })).status).toBe(401);
  expect((await api(request, '/refresh', { refreshToken: rotated.data.refreshToken })).status).toBe(401);
  expect((await api(request, '/refresh', { refreshToken: third.refreshToken })).status).toBe(200);
  const history = await api(request, '/security/history', undefined, third.accessToken, 'GET');
  expect(history.status).toBe(200);
  expect(history.data.items.length).toBeGreaterThan(0);
  expect(history.data.items.every((item: any) => !('payload' in item) && !('token' in item))).toBe(true);
});

test('legacy refresh adopts one stable family and session ownership protects revoke', async ({ request }) => {
  const fixture = await activate(request);
  const outsider = await activate(request);
  const jwt = createRequire(resolve('services/auth-service/package.json'))('jsonwebtoken');
  const legacy = jwt.sign({ userId: fixture.user.id, email: fixture.email, role: fixture.user.role, type: 'refresh' }, jwtSecret,
    { algorithm: 'HS256', expiresIn: '1h', jwtid: randomUUID() });
  await db.query(`INSERT INTO refresh_tokens (id,token,user_id,persistence,expires_at)
    VALUES ($1,$2,$3,'SESSION',now()+interval '1 hour')`, [randomUUID(), hash(legacy), fixture.user.id]);
  const adopted = await api(request, '/refresh', { refreshToken: legacy });
  expect(adopted.status).toBe(200);
  expect((await api(request, '/refresh', { refreshToken: legacy })).status).toBe(409);
  const adoptedId = JSON.parse(Buffer.from(adopted.data.accessToken.split('.')[1], 'base64url').toString()).sid;
  expect(typeof adoptedId).toBe('string');
  const proof = await api(request, '/reauthenticate', { currentPassword: password }, outsider.accessToken);
  expect(proof.status).toBe(200);
  expect((await api(request, `/sessions/${adoptedId}/revoke`, { reauthTicket: proof.data.reauthTicket }, outsider.accessToken)).status).toBe(404);
  const next = await api(request, '/refresh', { refreshToken: adopted.data.refreshToken });
  expect(next.status).toBe(200);
  expect(JSON.parse(Buffer.from(next.data.accessToken.split('.')[1], 'base64url').toString()).sid).toBe(adoptedId);
  const ownProof = await api(request, '/reauthenticate', { currentPassword: password }, next.data.accessToken);
  expect(ownProof.status).toBe(200);
  const revoked = await api(request, `/sessions/${adoptedId}/revoke`, { reauthTicket: ownProof.data.reauthTicket }, next.data.accessToken);
  expect(revoked.status).toBe(200);
  expect(revoked.data.currentSessionRevoked).toBe(true);
  expect((await api(request, '/refresh', { refreshToken: next.data.refreshToken })).status).toBe(401);
  expect((await api(request, '/refresh', { refreshToken: outsider.refreshToken })).status).toBe(200);
});

test('Security UI shows own history, revokes another session and restores confirmation focus on mobile', async ({ page }) => {
  const fixture = await activate(page.request);
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(fixture.email);
  await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
  await page.waitForURL('**/dashboard');
  await page.setViewportSize({ width: 320, height: 720 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/profile?tab=security');
  const sessions = page.getByRole('region', { name: 'Phiên đang hoạt động', exact: true });
  await expect(sessions.getByText('Phiên hiện tại', { exact: true })).toBeVisible();
  await expect(sessions.getByRole('listitem')).toHaveCount(2);
  await expect(page.getByRole('region', { name: 'Hoạt động bảo mật', exact: true }).getByText('Đăng nhập', { exact: true }).first()).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  const otherSession = () => sessions.getByRole('listitem').filter({ hasNotText: 'Phiên hiện tại' }).first();
  const confirm = async (needsReauthentication = true) => {
    await otherSession().getByRole('button').click();
    if (needsReauthentication) {
      await sessions.getByLabel('Mật khẩu hiện tại', { exact: true }).fill(password);
      await sessions.getByRole('button', { name: 'Xác nhận danh tính', exact: true }).click();
    }
    await expect(page.getByRole('dialog', { name: 'Xác nhận thu hồi phiên' })).toBeVisible();
  };
  await confirm();
  await page.getByRole('dialog').getByRole('button', { name: 'Hủy', exact: true }).click();
  await expect(sessions.getByRole('heading', { name: 'Phiên đang hoạt động', exact: true })).toBeFocused();
  await confirm(false);
  await page.getByRole('dialog').getByRole('button', { name: 'Thu hồi phiên', exact: true }).click();
  await expect(sessions.getByRole('listitem')).toHaveCount(1);
  await expect(sessions.getByText('Phiên hiện tại', { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/profile/);
  const rows = await db.query('SELECT count(*)::int AS count FROM auth_sessions WHERE user_id=$1 AND revoked_at IS NOT NULL', [fixture.user.id]);
  expect(rows.rows[0].count).toBe(1);
});

for (const rememberMe of [false, true]) {
  test(`Remember Me ${rememberMe}: cookies and the server deadline survive refresh and concurrent tabs`, async ({ page, request, context }) => {
    const fixture = await activate(request);
    page.on('response', async response => {
      if (response.request().method() !== 'POST' || !response.request().headers()['next-action'] || !response.url().includes('/profile')) return;
      const text = await response.text().catch(() => '');
      console.info('Restore response class', { httpStatus: response.status(),
        codes: [...text.matchAll(/"code":(\d+)/g)].map(match => Number(match[1])),
        accountChanged: text.includes('signed-in account changed'),
        temporarilyUnavailable: text.includes('temporarily unavailable'),
      });
    });
    await page.goto('/login');
    await page.getByLabel('Email', { exact: true }).fill(fixture.email);
    await page.getByLabel('Mật khẩu', { exact: true }).fill(password);
    if (rememberMe) await page.getByLabel(/Ghi nhớ/).check();
    await page.getByRole('button', { name: 'Đăng nhập', exact: true }).click();
    await page.waitForURL('**/dashboard');
    const before = (await context.cookies()).find(cookie => cookie.name === 'refreshToken')!;
    expect(before.httpOnly).toBe(true);
    expect(before.sameSite).toBe('Lax');
    expect(rememberMe ? before.expires > Date.now() / 1000 + 6 * 86400 : before.expires === -1).toBe(true);
    const deadline = (await db.query('SELECT expires_at FROM refresh_tokens WHERE token=$1', [hash(before.value)])).rows[0].expires_at;
    const jwt = createRequire(resolve('services/auth-service/package.json'))('jsonwebtoken');
    const expiredAccess = jwt.sign({ userId: fixture.user.id, email: fixture.email, role: fixture.user.role, type: 'access' }, jwtSecret,
      { algorithm: 'HS256', expiresIn: -60, notBefore: -120 });
    await context.addCookies([{ ...before, name: 'accessToken', value: expiredAccess, expires: -1 }]);
    const other = await context.newPage();
    await Promise.all([page.goto('/profile?tab=security'), other.goto('/profile?tab=security')]);
    await expect(page).toHaveURL(/\/profile/);
    await expect(other).toHaveURL(/\/profile/);
    try {
      await expect(page.getByText('Đổi mật khẩu', { exact: true }).first()).toBeVisible({ timeout: 20_000 });
    } catch (error) {
      console.info('Session restore owner evidence', {
        sessions: (await db.query('SELECT method,persistence,revoked_at::text,expires_at::text FROM auth_sessions WHERE user_id=$1', [fixture.user.id])).rows,
        events: (await db.query('SELECT action,created_at::text FROM audit_logs WHERE resource_id=$1 ORDER BY created_at', [fixture.user.id])).rows,
      });
      console.info('Session restore observation', await page.evaluate(() => ({
        path: location.pathname,
        headings: [...document.querySelectorAll('h1,h2,h3')].map(node => node.textContent),
        alerts: [...document.querySelectorAll('[role=alert],[role=status]')].map(node => node.textContent?.slice(0, 180)),
        loading: document.body.innerText.includes('Đang'),
      })));
      throw error;
    }
    const after = (await context.cookies()).find(cookie => cookie.name === 'refreshToken')!;
    expect(Boolean(after)).toBe(true);
    expect(rememberMe ? after.expires <= before.expires + 2 : after.expires === -1).toBe(true);
    const rotated = (await db.query('SELECT expires_at FROM refresh_tokens WHERE token=$1', [hash(after.value)])).rows[0].expires_at;
    expect(new Date(rotated).getTime()).toBe(new Date(deadline).getTime());
    await other.close();
  });
}
