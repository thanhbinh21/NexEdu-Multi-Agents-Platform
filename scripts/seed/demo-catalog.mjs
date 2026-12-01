#!/usr/bin/env node
// Portable, resumable demo seed. All business mutations use owner APIs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { spawn } from 'node:child_process';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import { parseEnv } from 'node:util';
import { resolveAndVerifyDevelopmentTargets } from '../lib/development-targets.mjs';

const require = createRequire(import.meta.url);
const { loadDevelopmentIdentityEnv, synchronizeDevelopmentUser } = require('../lib/development-identities.cjs');
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2).filter(x => x !== '--');
const flag = args.indexOf('--manifest');
const manifestPath = flag < 0 ? path.join(root, 'data/demo/creator-catalog.json') : path.resolve(root, args[flag + 1] ?? '');
if (args.some((x, i) => !['--apply', '--dry-run', '--manifest', '--without-orders', '--profiles-only'].includes(x) && args[i - 1] !== '--manifest')) throw new Error('Use --apply or --dry-run, optionally --manifest <file>, --without-orders or --profiles-only.');
if (args.includes('--apply') && args.includes('--dry-run')) throw new Error('Choose --apply or --dry-run.');
loadDevelopmentIdentityEnv();
if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') throw new Error('Demo seed requires development mode.');
process.env.NODE_ENV = 'development';
const gateway = new URL(process.env.GATEWAY_URL || 'http://localhost:8000');
if (gateway.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(gateway.hostname) || gateway.username || gateway.password) throw new Error('Demo seed requires the local development Gateway.');
const data = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
if (data.datasetId !== 'nexedu-demo-2026-11-v1' || data.schemaVersion !== 1) throw new Error('Unsupported demo dataset.');
const unique = (values) => values.length === new Set(values).size;
if (!unique(data.contents.map(x => x.idempotencyKey)) || !unique(data.contents.map(x => x.key)) || !unique(data.paths.map(x => x.key))) throw new Error('Duplicate dataset keys.');
for (const item of data.contents) {
  if (!data.creators.some(c => c.key === item.creatorKey) || !data.assets[item.coverKey] || !Number.isSafeInteger(item.priceVnd) || item.priceVnd < 0) throw new Error('Invalid Content ownership, cover or price.');
}
for (const item of data.paths) for (const stage of item.document.stages) for (const entry of stage.entries) {
  if (!data.contents.some(c => c.key === entry.contentKey && c.creatorKey === item.creatorKey)) throw new Error('Cross-owner or missing Content reference.');
}
console.log(`Demo dataset: ${data.creators.length} Creators, ${data.contents.length} Contents, ${data.paths.length} paths, ${Object.keys(data.assets).length} covers, ${data.learners.length} learners.`);
if (!args.includes('--apply')) {
  console.log('DRY RUN: no accounts, media, orders or other data changed. Add --apply to seed.');
  process.exit(0);
}
const password = process.env.E2E_PASSWORD;
if (!password || password.length < 12) throw new Error('Set a development E2E_PASSWORD of at least 12 characters in the local .env.');
const targets = await resolveAndVerifyDevelopmentTargets(['auth', 'course', 'platform', 'payment', 'learning']);
const webBase = new URL(process.env.E2E_BASE_URL || 'http://localhost:3000');
if (webBase.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(webBase.hostname)) throw new Error('Demo avatars require the local Web application.');
for (const creator of data.creators) {
  if (!/^[a-z][a-z0-9-]{0,40}$/.test(creator.key)) throw new Error('Invalid demo Creator key.');
  const avatar = data.avatars?.[creator.key];
  if (!avatar) throw new Error('Demo Creator avatar missing.');
  const bytes = Buffer.from(avatar.imageBase64, 'base64');
  if (bytes.length > 100_000 || bytes.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') throw new Error('Invalid demo avatar PNG.');
  const folder = path.join(root, 'apps/web-client/public/demo/avatars');
  fs.mkdirSync(folder, { recursive: true });
  fs.writeFileSync(path.join(folder, `nexedu-demo-${creator.key}.png`), bytes);
}
const avatarUrl = key => new URL(`/demo/avatars/nexedu-demo-${key}.png`, webBase).toString();
const { PrismaClient } = require('../../services/auth-service/src/generated/prisma/index.js');
const auth = new PrismaClient({ datasources: { db: { url: targets.find(t => t.service === 'auth').connectionString } } });
try {
  for (const item of [...data.creators, ...data.learners]) {
    const creator = data.creators.includes(item);
    const id = `nexedu-demo-${creator ? 'creator' : 'learner'}-${item.key}`;
    const existing = await auth.user.findUnique({ where: { id } });
    if (existing && (existing.email !== item.email || existing.role !== (creator ? 'CREATOR' : 'LEARNER') || existing.name !== item.name)) throw new Error('Demo identity collision; existing account retained.');
    await auth.$transaction(async tx => {
      await synchronizeDevelopmentUser(tx, { id, email: item.email, name: item.name, username: `demo_${creator ? 'creator' : 'learner'}_${item.key}`, role: creator ? 'CREATOR' : 'LEARNER', ...(creator ? { avatar: avatarUrl(item.key) } : {}) }, password);
      if (creator) {
        const prior = await tx.creatorCredential.findUnique({ where: { userId: id } });
        if (prior && prior.status !== 'ACTIVE') throw new Error('An existing demo Creator credential is inactive; refusing to override its decision.');
        await tx.creatorCredential.upsert({ where: { userId: id }, update: {}, create: { userId: id, status: 'ACTIVE', reason: 'Fictional development demo identity, not a real applicant.' } });
        const access = await tx.creatorAccessRequest.findUnique({ where: { email: item.email } });
        if (access && (access.userId !== id || access.status !== 'APPROVED')) throw new Error('Demo Creator access record collision; existing decision retained.');
        await tx.creatorAccessRequest.upsert({ where: { email: item.email }, update: {}, create: {
          email: item.email, userId: id, status: 'APPROVED', invitationUsedAt: new Date(),
          reviewedAt: new Date(),
        } });
        const applicationId = `nexedu-demo-application-${item.key}`;
        const application = await tx.instructorRequest.findUnique({ where: { id: applicationId } });
        if (application && (application.userId !== id || application.status !== 'approved')) throw new Error('Demo professional profile collision; existing application retained.');
        const professionalProfile = {
          fullName: item.name, email: item.email, expertise: item.expertise,
          specialization: item.specialization, experienceYears: item.experienceYears,
          currentJob: item.currentJob, bio: item.bio, avatar: avatarUrl(item.key),
        };
        await tx.instructorRequest.upsert({ where: { id: applicationId },
          update: professionalProfile,
          create: { ...professionalProfile, id: applicationId, userId: id, phone: '',
            requestType: 'APPLICATION', status: 'approved', reviewedAt: new Date(),
            professionalEvidence: [{ kind: 'PROJECT', url: new URL(`/creators/demo-${item.key}`, webBase).toString(), description: 'Hồ sơ demo phát triển hư cấu; không phải thẩm định chuyên môn từ người thật.' }],
          },
        });
      }
    });
  }
} finally { await auth.$disconnect(); }

async function api(token, endpoint, method = 'GET', body, allow404 = false) {
  for (let attempt = 0; ; attempt++) {
    const response = await fetch(new URL(endpoint, gateway), { method, headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), ...(body === undefined ? {} : { 'content-type': 'application/json' }) }, ...(body === undefined ? {} : { body: JSON.stringify(body) }), signal: AbortSignal.timeout(60_000) });
    if (response.status === 429 && attempt < 3) { await new Promise(r => setTimeout(r, 10_000)); continue; }
    if (allow404 && response.status === 404) return null;
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(`Demo owner API failed (${response.status}); response and credentials omitted.`);
    return result.data;
  }
}
const login = async email => {
  const result = await api(undefined, '/auth/login', 'POST', { email, password });
  if (!result?.accessToken) throw new Error('Demo login did not return a session.');
  return result.accessToken;
};
for (const creator of data.creators) {
  const token = await login(creator.email);
  await api(token, '/course/api/instructors/profile', 'PUT', { displayName: creator.name, headline: creator.headline, bio: creator.bio, avatar: avatarUrl(creator.key), socialLinks: creator.socialLinks, slug: `demo-${creator.key}` });
  if (args.includes('--profiles-only')) continue;
  if (creator.catalogState === 'EMPTY') {
    if (data.contents.some(c => c.creatorKey === creator.key) || data.paths.some(p => p.creatorKey === creator.key)) throw new Error('Empty demo Creator unexpectedly owns catalog resources.');
    console.log(`Empty Creator profile ready: ${creator.key}; no Content or paths created.`);
    continue;
  }
  await new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ['--import', 'tsx', 'scripts/seed/creator-courses.mts', '--apply', '--manifest', manifestPath, '--creator', creator.key], { cwd: root, env: { ...process.env, E2E_INSTRUCTOR_EMAIL: creator.email }, stdio: 'inherit', windowsHide: true });
    child.on('error', reject);
    child.on('exit', code => code === 0 ? resolve() : reject(new Error(`Course seed failed for ${creator.key}; rerun resumes existing owned data.`)));
  });
}
if (args.includes('--profiles-only')) {
  console.log(`Updated ${data.creators.length} demo Creator profiles with bios, specialties and illustrated avatars; no catalog or orders changed.`);
  process.exit(0);
}
const publicCatalog = await api(undefined, '/course/api/courses?limit=50&creatorResourceKind=COURSE');
const publicCourses = publicCatalog?.courses ?? [];
const selected = data.paths.map(seed => {
  const matches = publicCourses.filter(c => c.title === seed.document.title && c.instructorId === `nexedu-demo-creator-${seed.creatorKey}`);
  if (matches.length !== 1) throw new Error(`Published demo Course missing or ambiguous: ${seed.document.title}`);
  return { seed, course: matches[0] };
});
if (args.includes('--without-orders')) {
  console.log(`Demo Course-only catalog ready: ${selected.length} published Courses verified across active demo Creators.`);
  process.exit(0);
}
const paymentEnvPath = path.join(root, 'services/payment-service/.env');
const paymentEnv = fs.existsSync(paymentEnvPath) ? parseEnv(fs.readFileSync(paymentEnvPath, 'utf8')) : {};
const canSimulate = paymentEnv.NODE_ENV === 'development' && paymentEnv.SEPAY_WEBHOOK_MODE === 'test'
  && paymentEnv.PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED === 'true'
  && paymentEnv.PAYMENT_CREATOR_PATH_PURCHASE_ENABLED === 'true'
  && paymentEnv.SEPAY_SANDBOX_CONFIRMED === 'true' && paymentEnv.SEPAY_TEST_WEBHOOK_SECRET;
if (!args.includes('--without-orders') && !canSimulate) throw new Error('Demo catalog is seeded. To create demo orders, configure local SePay Test Mode and its separate test webhook secret, or rerun --without-orders. No Live callback is permitted.');
let completed = 0, pending = 0, registrations = 0;
for (const [i, learner] of data.learners.entries()) {
  const token = await login(learner.email);
  for (const [j, { seed, path: view }] of selected.entries()) {
    const scenario = data.scenarios?.find(s => s.learnerKey === learner.key && s.pathKey === seed.key);
    if (data.scenarios ? !scenario : (i + j) % 3 !== 0) continue;
    const existing = await api(token, `/learning/api/creator-paths/${view.id}/manifest`, 'GET', undefined, true);
    if (existing) { registrations++; continue; }
    const paid = view.stages.flatMap(s => s.entries).some(e => e.access === 'PAID' && e.price > 0);
    if (!paid) {
      const hash = createHash('sha256').update(`${data.datasetId}/${learner.key}/${seed.key}`).digest('hex');
      const requestKey = `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-8${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
      await api(token, `/learning/api/creator-paths/${view.id}/register`, 'POST', { requestKey }); registrations++; continue;
    }
    if (args.includes('--without-orders')) continue;
    const orders = await api(token, '/payment/api/orders/my');
    let order = orders.find(o => o.creatorPathId === view.id && ['PENDING', 'COMPLETED'].includes(o.status));
    if (!order) {
      const quote = await api(token, `/payment/api/creator-paths/${view.id}/quote`);
      order = await api(token, `/payment/api/creator-paths/${view.id}/orders`, 'POST', { quoteId: quote.quoteId });
    }
    const orderId = order.orderId || order.id;
    order = await api(token, `/payment/api/orders/${orderId}`);
    const waitForManifest = async () => {
      for (let attempt = 0; attempt < 30; attempt++) {
        const receipt = await api(token, `/learning/api/creator-paths/${view.id}/manifest`, 'GET', undefined, true);
        if (receipt?.sourceOrderId === orderId) return;
        await new Promise(r => setTimeout(r, 1000));
      }
      throw new Error('Demo payment accepted but Learning fulfillment is pending; rerun reconciles the existing order.');
    };
    if (order.status === 'COMPLETED') { await waitForManifest(); completed++; continue; }
    if ((scenario?.paymentOutcome ?? (i === 3 ? 'PENDING' : 'COMPLETED_SYNTHETIC_TEST_MODE')) === 'PENDING') { pending++; continue; }
    if (order.status !== 'PENDING') throw new Error('Demo order is not pending or completed.');
    const paymentCode = order.paymentInfo?.paymentCode || order.paymentCode;
    if (!paymentCode) throw new Error('Demo order has no payment code; no callback sent.');
    const raw = JSON.stringify({ id: `DEV-DEMO-${orderId}`, code: paymentCode, transferType: 'in', transferAmount: Number(order.amount), transactionDate: new Date().toISOString(), referenceCode: 'synthetic-development-demo', ...(paymentEnv.SEPAY_ACCOUNT_NUMBER ? { accountNumber: paymentEnv.SEPAY_ACCOUNT_NUMBER } : {}) });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = `sha256=${createHmac('sha256', paymentEnv.SEPAY_TEST_WEBHOOK_SECRET).update(`${timestamp}.${raw}`).digest('hex')}`;
    const response = await fetch(new URL('/payment/api/sepay/webhook', gateway), { method: 'POST', headers: { 'content-type': 'application/json', 'x-sepay-timestamp': timestamp, 'x-sepay-signature': signature, 'x-trace-id': randomUUID() }, body: raw, signal: AbortSignal.timeout(30_000) });
    if (!response.ok) throw new Error(`Synthetic Test Mode callback rejected (${response.status}); do not switch to Live credentials.`);
    await waitForManifest();
    completed++;
  }
}
console.log(`Demo ready: ${registrations} existing/free registrations, ${completed} completed synthetic orders, ${pending} pending orders. No real money moved.`);
