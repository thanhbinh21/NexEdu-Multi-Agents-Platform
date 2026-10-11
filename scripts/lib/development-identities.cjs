const fs = require('node:fs');
const path = require('node:path');
const bcrypt = require('bcryptjs');

const root = path.resolve(__dirname, '../..');

function loadDevelopmentIdentityEnv() {
  const envPath = path.join(root, '.env');
  if (fs.existsSync(envPath)) process.loadEnvFile(envPath);
  if (process.env.E2E_PASSWORD) {
    // Keep legacy seed/test aliases consistent even after copying placeholders.
    process.env.NEXEDU_DEMO_PASSWORD = process.env.E2E_PASSWORD;
    process.env.NEXEDU_P2_TEST_PASSWORD = process.env.E2E_PASSWORD;
  }
}

function resolveDevelopmentIdentities(env = process.env) {
  if (env.NODE_ENV !== 'development') throw new Error('Reusable identities require NODE_ENV=development.');
  if (!env.E2E_PASSWORD || env.E2E_PASSWORD.length < 12 || env.E2E_PASSWORD.startsWith('replace-')) {
    throw new Error('Set a development-only E2E_PASSWORD in the local root .env (at least 12 characters).');
  }
  const identities = [
    { id: 'nexedu-canonical-student-free', email: env.E2E_STUDENT_FREE_EMAIL || 'learner@nexedu.test', name: 'NexEdu Learner', username: 'nexedu_learner', role: 'STUDENT' },
    { id: 'nexedu-canonical-creator', email: env.E2E_INSTRUCTOR_EMAIL || 'creator@nexedu.test', name: 'NexEdu Creator', username: 'nexedu_creator', role: 'INSTRUCTOR' },
    { id: 'nexedu-canonical-admin', email: env.E2E_ADMIN_EMAIL || 'admin@nexedu.test', name: 'NexEdu Admin', username: 'nexedu_admin', role: 'ADMIN' },
  ];
  if (new Set(identities.map(({ email }) => email.toLowerCase())).size !== identities.length) {
    throw new Error('Reusable development identity emails must be distinct.');
  }
  return identities.map((identity) => ({ ...identity, status: 'ACTIVE', password: env.E2E_PASSWORD }));
}

async function synchronizeDevelopmentUser(db, input, plaintextPassword) {
  const existing = await db.user.findUnique({ where: { id: input.id } });
  const emailOwner = await db.user.findUnique({ where: { email: input.email } });
  if (emailOwner && emailOwner.id !== input.id) {
    throw new Error('Development identity email belongs to another account; refusing to replace its identity.');
  }
  const samePassword = existing ? await bcrypt.compare(plaintextPassword, existing.password) : false;
  const password = samePassword ? existing.password : await bcrypt.hash(plaintextPassword, 10);
  const data = { email: input.email, name: input.name, username: input.username, role: input.role, status: input.status ?? 'ACTIVE', password, sourceType: 'CREDENTIALS' };
  const changedAuth = existing && (!samePassword || existing.role !== data.role || existing.status !== data.status || existing.email !== data.email);
  if (changedAuth) await db.refreshToken.deleteMany({ where: { userId: input.id } });
  return db.user.upsert({ where: { id: input.id }, update: data, create: { id: input.id, ...data } });
}

exports.loadDevelopmentIdentityEnv = loadDevelopmentIdentityEnv;
exports.resolveDevelopmentIdentities = resolveDevelopmentIdentities;
exports.synchronizeDevelopmentUser = synchronizeDevelopmentUser;
