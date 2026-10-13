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
    { id: 'nexedu-canonical-student-free', email: normalizeDevelopmentEmail(env.E2E_STUDENT_FREE_EMAIL || 'learner@nexedu.test', 'E2E_STUDENT_FREE_EMAIL'), name: 'Nguyễn Minh Anh', username: 'nexedu_learner', role: 'STUDENT', avatar: '/demo/avatars/learner.svg' },
    { id: 'nexedu-canonical-creator', email: normalizeDevelopmentEmail(env.E2E_INSTRUCTOR_EMAIL || 'creator@nexedu.test', 'E2E_INSTRUCTOR_EMAIL'), name: 'Trần Hoàng Nam', username: 'nexedu_creator', role: 'INSTRUCTOR', avatar: '/demo/avatars/creator.svg' },
    { id: 'nexedu-canonical-admin', email: normalizeDevelopmentEmail(env.E2E_ADMIN_EMAIL || 'admin@nexedu.test', 'E2E_ADMIN_EMAIL'), name: 'Lê Thu Hà', username: 'nexedu_admin', role: 'ADMIN', avatar: '/demo/avatars/admin.svg' },
    { id: 'nexedu-knowledge-reviewer', email: 'knowledge-reviewer@nexedu.test', name: 'Phạm Quang Huy', username: 'nexedu_knowledge_reviewer', role: 'ADMIN', avatar: '/demo/avatars/independent-reviewer.svg' },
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
  const data = {
    email: input.email, name: input.name, username: input.username, role: input.role,
    status: input.status ?? 'ACTIVE', password, sourceType: 'CREDENTIALS', avatar: input.avatar ?? null,
  };
  const changedAuth = existing && (!samePassword || existing.role !== data.role || existing.status !== data.status || existing.email !== data.email);
  if (changedAuth) await db.refreshToken.deleteMany({ where: { userId: input.id } });
  return db.user.upsert({ where: { id: input.id }, update: data, create: { id: input.id, ...data } });
}

exports.loadDevelopmentIdentityEnv = loadDevelopmentIdentityEnv;
exports.resolveDevelopmentIdentities = resolveDevelopmentIdentities;
exports.synchronizeDevelopmentUser = synchronizeDevelopmentUser;
