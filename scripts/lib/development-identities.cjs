const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcryptjs');
const { parseEnv } = require('node:util');

const root = path.resolve(__dirname, '../..');

// Root config supplies verification identities and endpoints, never service credentials.
function loadDevelopmentIdentityEnv({ envPath = path.join(root, '.env'), env = process.env } = {}) {
  if (fs.existsSync(envPath)) {
    const values = parseEnv(fs.readFileSync(envPath, 'utf8'));
    for (const [key, value] of Object.entries(values)) {
      if ((key === 'NODE_ENV' || key === 'GATEWAY_URL' || key.startsWith('E2E_')
        || key === 'NEXEDU_DEMO_PASSWORD' || key === 'NEXEDU_P2_TEST_PASSWORD')
        && env[key] === undefined) env[key] = value;
    }
  }
  const demoPassword = env.NEXEDU_DEMO_PASSWORD ?? env.E2E_PASSWORD;
  if (demoPassword) {
    env.NEXEDU_DEMO_PASSWORD = demoPassword;
    env.E2E_PASSWORD = demoPassword;
    env.NEXEDU_P2_TEST_PASSWORD = demoPassword;
  }
}

function resolveDevelopmentIdentities(env = process.env) {
  if (env.NODE_ENV !== 'development') throw new Error('Reusable identities require NODE_ENV=development.');
  const password = env.NEXEDU_DEMO_PASSWORD ?? env.E2E_PASSWORD;
  if (!password || password.length < 12 || password.startsWith('replace-')) {
    throw new Error('Set a development-only NEXEDU_DEMO_PASSWORD or E2E_PASSWORD in the local root .env (at least 12 characters).');
  }
  const identities = [
    { id: 'nexedu-canonical-student-free', email: normalizeDevelopmentEmail(env.E2E_STUDENT_FREE_EMAIL || 'learner@nexedu.test', 'E2E_STUDENT_FREE_EMAIL'), name: 'Nguyễn Minh Anh', username: 'nexedu_learner', role: 'STUDENT', avatar: null },
    { id: 'nexedu-canonical-creator', email: normalizeDevelopmentEmail(env.E2E_INSTRUCTOR_EMAIL || 'creator@nexedu.test', 'E2E_INSTRUCTOR_EMAIL'), name: 'Trần Hoàng Nam', username: 'nexedu_creator', role: 'CREATOR', avatar: null },
    { id: 'nexedu-canonical-admin', email: normalizeDevelopmentEmail(env.E2E_ADMIN_EMAIL || 'admin1@example.invalid', 'E2E_ADMIN_EMAIL'), name: 'Nguyễn Thanh Bình', username: null, role: 'ADMIN', avatar: null },
    { id: 'nexedu-knowledge-reviewer', email: normalizeDevelopmentEmail(env.E2E_ADMIN_SECONDARY_EMAIL || 'admin2@example.invalid', 'E2E_ADMIN_SECONDARY_EMAIL'), name: 'Nguyễn Minh Du', username: null, role: 'ADMIN', avatar: null },
  ];
  if (new Set(identities.map(({ email }) => email.toLowerCase())).size !== identities.length) {
    throw new Error('Reusable development identity emails must be distinct.');
  }
  return identities.map((identity) => ({ ...identity, status: 'ACTIVE', password }));
}

function normalizeDevelopmentEmail(value, key) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error(`${key} must be a valid email.`);
  }
  return email;
}

async function synchronizeDevelopmentUser(db, input, plaintextPassword) {
  const existing = await db.user.findUnique({ where: { id: input.id } });
  const emailOwner = await db.user.findUnique({ where: { email: input.email } });
  if (emailOwner && emailOwner.id !== input.id) {
    throw new Error('Development identity email belongs to another account; refusing to replace its identity.');
  }
  const samePassword = existing ? await bcrypt.compare(plaintextPassword, existing.password) : false;
  const password = samePassword ? existing.password : await bcrypt.hash(plaintextPassword, 10);
  const now = new Date();
  const data = {
    email: input.email, name: input.name, username: input.username, role: input.role,
    status: input.status ?? 'ACTIVE', password, sourceType: 'CREDENTIALS', avatar: input.avatar ?? null,
    passwordSetAt: existing?.passwordSetAt ?? existing?.createdAt ?? now, legacyAuthAllowed: true,
  };
  const changedAuth = Boolean(existing && (
    !samePassword || existing.role !== data.role || existing.status !== data.status || existing.email !== data.email
  ));
  if (changedAuth) {
    await db.refreshToken.deleteMany({ where: { userId: input.id } });
    await db.authSession.updateMany({
      where: { userId: input.id, revokedAt: null },
      data: { revokedAt: now },
    });
  }
  return db.user.upsert({
    where: { id: input.id },
    update: changedAuth ? { ...data, authVersion: { increment: 1 } } : data,
    create: { id: input.id, ...data },
  });
}

exports.loadDevelopmentIdentityEnv = loadDevelopmentIdentityEnv;
exports.resolveDevelopmentIdentities = resolveDevelopmentIdentities;
exports.synchronizeDevelopmentUser = synchronizeDevelopmentUser;

// Scenario fixtures use the verified Auth owner; public registration always requires real email proof.
async function createDevelopmentSession(input, gateway = process.env.GATEWAY_URL || 'http://localhost:8000') {
  if (process.env.NODE_ENV !== 'development') throw new Error('Scenario accounts require development mode.');
  const email = normalizeDevelopmentEmail(input.email, 'Scenario email');
  if (!email.endsWith('@nexedu.test')) throw new Error('Scenario accounts require the reserved nexedu.test domain.');
  const role = input.accountType || 'LEARNER';
  if (!['LEARNER', 'CREATOR'].includes(role)) throw new Error('Scenario role must be LEARNER or CREATOR.');
  const endpoint = new URL(gateway);
  if (!['localhost', '127.0.0.1', '[::1]'].includes(endpoint.hostname) || !['http:', 'https:'].includes(endpoint.protocol) || endpoint.username || endpoint.password) {
    throw new Error('Scenario login requires a loopback Gateway.');
  }
  if (typeof input.name !== 'string' || !input.name.trim() || typeof input.password !== 'string'
    || input.password.length < 12 || Buffer.byteLength(input.password, 'utf8') > 72) {
    throw new Error('Scenario name and development password are required.');
  }
  const { resolveAndVerifyDevelopmentTargets } = await import('./development-targets.mjs');
  const [{ connectionString }] = await resolveAndVerifyDevelopmentTargets(['auth'], { includeGenericOverrides: false });
  const { PrismaClient } = require('../../services/auth-service/src/generated/prisma/index.js');
  const db = new PrismaClient({ datasources: { db: { url: connectionString } } });
  try {
    const { createHash } = require('node:crypto');
    const id = `nexedu-scenario-${createHash('sha256').update(email).digest('hex').slice(0, 32)}`;
    await db.$transaction(async tx => {
      const existing = await tx.user.findFirst({ where: { email: { equals: email, mode: 'insensitive' } } });
      if (existing) {
        if (existing.id !== id || existing.name !== input.name || existing.role !== role || existing.status !== 'ACTIVE'
          || !await bcrypt.compare(input.password, existing.password)) throw new Error('Scenario identity collision; refusing to replace an account.');
        return;
      }
      await tx.user.create({ data: { id, email, name: input.name, role, status: 'ACTIVE',
        password: await bcrypt.hash(input.password, 10), passwordSetAt: new Date(), legacyAuthAllowed: true } });
    }, { timeout: 30_000 });
  } finally { await db.$disconnect(); }
  const response = await fetch(new URL('/auth/login', endpoint), { method: 'POST',
    headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password: input.password }), signal: AbortSignal.timeout(30_000) });
  const body = await response.json();
  if (!response.ok || !body.success || !body.data?.accessToken) throw new Error(`Scenario login failed (${response.status}); response omitted.`);
  return body.data;
}

exports.createDevelopmentSession = createDevelopmentSession;
