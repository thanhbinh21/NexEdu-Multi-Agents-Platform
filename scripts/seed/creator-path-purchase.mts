import { createHmac, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveAndVerifyDevelopmentTargets } from '../lib/development-targets.mjs';

const require = createRequire(import.meta.url);
const { loadDevelopmentIdentityEnv, createDevelopmentSession } = require('../lib/development-identities.cjs') as {
  loadDevelopmentIdentityEnv: () => void;
  createDevelopmentSession: (input: { email: string; name: string; accountType: 'LEARNER'; password: string }, gateway?: string) => Promise<{ accessToken: string }>;
};

type ApiEnvelope<T> = { success: boolean; data: T | null; message?: string };
type PublicEntry = { kind: string; contentId?: string; access: string; availability: string; price: number | null };
type PublicPath = {
  id: string;
  slug: string;
  title: string;
  schemaVersion?: number;
  stages: Array<{ entries: PublicEntry[] }>;
};
type PathQuote = {
  quoteId: string;
  amount: number;
  contents: Array<{ contentId: string; courseVersionId: string }>;
};
type PaymentOrder = {
  id?: string;
  orderId?: string;
  creatorPathId?: string;
  productType?: string;
  status: string;
  amount: number;
  expiresAt?: string | null;
  paymentInfo?: { paymentCode?: string } | null;
  lines?: Array<{ contentId: string }>;
};
type PathManifest = {
  sourceOrderId: string | null;
  manifest: { entries: Array<{ contentId: string }> };
};

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const paymentEnvPath = path.join(root, 'services', 'payment-service', '.env');
const buyerEmail = 'creator-path-buyer@nexedu.test';
const buyerName = 'Nguyễn Hoàng Minh';
const pathTitle = 'Backend Node.js: Xây API quản lý công việc an toàn';
const args = process.argv.slice(2).filter((arg) => arg !== '--');

function fail(message: string): never {
  throw new Error(message);
}

function readPaymentDevelopmentConfig(source: string) {
  const values = new Map<string, string>();
  for (const line of source.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#') || !trimmed.includes('=')) continue;
    const separator = trimmed.indexOf('=');
    const key = trimmed.slice(0, separator).trim();
    const value = trimmed.slice(separator + 1).trim().replace(/^(['"])(.*)\1$/, '$2');
    values.set(key, value);
  }
  const accountNumber = values.get('SEPAY_ACCOUNT_NUMBER');
  const webhookSecret = values.get('SEPAY_WEBHOOK_SECRET');
  if (values.get('NODE_ENV') !== 'development'
    || values.get('PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED') !== 'true'
    || values.get('PAYMENT_CREATOR_PATH_PURCHASE_ENABLED') !== 'true'
    || values.get('SEPAY_SANDBOX_CONFIRMED') !== 'true'
    || !accountNumber
    || values.get('SEPAY_SANDBOX_ACCOUNT') !== accountNumber
    || !webhookSecret
    || /^(replace-with|change-this)/i.test(webhookSecret)) {
    fail('Paid Creator Path seed requires the explicitly configured local development checkout and confirmed sandbox callback.');
  }
  return { accountNumber, webhookSecret };
}

async function api<T>(
  gateway: URL,
  token: string | undefined,
  endpoint: string,
  method = 'GET',
  body?: unknown,
  allow404 = false,
): Promise<T | null> {
  const response = await fetch(new URL(endpoint, gateway), {
    method,
    headers: {
      ...(token ? { authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { 'content-type': 'application/json' }),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    signal: AbortSignal.timeout(30_000),
  });
  if (allow404 && response.status === 404) return null;
  let envelope: ApiEnvelope<T>;
  try {
    envelope = await response.json() as ApiEnvelope<T>;
  } catch {
    fail(`${method} ${endpoint} returned a non-JSON response (${response.status}).`);
  }
  if (!response.ok || envelope.success !== true || envelope.data === null) {
    fail(`${method} ${endpoint} failed (${response.status}): ${envelope.message || 'request failed'}`);
  }
  return envelope.data;
}

function pathContentIds(pathView: PublicPath): Set<string> {
  return new Set(pathView.stages.flatMap((stage) => stage.entries
    .filter((entry) => entry.kind === 'CONTENT' && entry.contentId && entry.availability === 'AVAILABLE')
    .map((entry) => entry.contentId!)));
}

function verifyManifest(manifest: PathManifest | null, orderId: string, contentIds: Set<string>) {
  const grantedIds = new Set(manifest?.manifest?.entries?.map((entry) => entry.contentId) ?? []);
  if (manifest?.sourceOrderId !== orderId || [...contentIds].some((contentId) => !grantedIds.has(contentId))) {
    fail('The completed order does not yet have a matching Learning manifest for every Content in the path.');
  }
}

async function waitFor<T>(read: () => Promise<T | null>, predicate: (value: T) => boolean, label: string): Promise<T> {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    const value = await read();
    if (value && predicate(value)) return value;
    await new Promise((resolve) => setTimeout(resolve, 1_500));
  }
  fail(`Timed out waiting for ${label}.`);
}

if (args.some((arg) => !['--dry-run', '--apply'].includes(arg)) || (args.includes('--dry-run') && args.includes('--apply'))) {
  fail('Use either --dry-run or --apply.');
}
const apply = args.includes('--apply');
loadDevelopmentIdentityEnv();
if (process.env.NODE_ENV && process.env.NODE_ENV !== 'development') fail('Paid Creator Path seed only runs in development.');
process.env.NODE_ENV = 'development';
const password = process.env.E2E_PASSWORD;
if (!password || password.length < 12 || password.startsWith('replace-')) {
  fail('Set the development-only E2E_PASSWORD in the local root .env first.');
}

const gateway = new URL(process.env.GATEWAY_URL || 'http://localhost:8000');
if (gateway.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(gateway.hostname.toLowerCase())) {
  fail('Paid Creator Path seed only accepts the local HTTP development Gateway.');
}

await resolveAndVerifyDevelopmentTargets(['auth', 'course', 'payment', 'learning']);
const paymentConfig = readPaymentDevelopmentConfig(await readFile(paymentEnvPath, 'utf8'));
const paths = await api<PublicPath[]>(gateway, undefined, '/course/api/creator-learning-paths?limit=100');
const pathView = paths?.find((item) => item.title === pathTitle && item.schemaVersion === 2);
if (!pathView) fail(`Published development Creator Path "${pathTitle}" was not found; seed Creator Content/Paths first.`);

const contentIds = pathContentIds(pathView);
const paidContentIds = new Set(pathView.stages.flatMap((stage) => stage.entries
  .filter((entry) => entry.kind === 'CONTENT' && entry.contentId && entry.availability === 'AVAILABLE' && entry.access === 'PAID' && (entry.price ?? 0) > 0)
  .map((entry) => entry.contentId!)));
const listedPrice = new Map<string, number>();
for (const stage of pathView.stages) {
  for (const entry of stage.entries) {
    if (entry.kind === 'CONTENT' && entry.contentId && entry.access === 'PAID' && entry.availability === 'AVAILABLE' && entry.price !== null) {
      listedPrice.set(entry.contentId, entry.price);
    }
  }
}
if (!contentIds.size || !paidContentIds.size) fail('The selected Creator Path must contain available paid Content.');

console.log(`Paid Creator Path seed: ${apply ? 'APPLY' : 'DRY RUN'}.`);
console.log(`- Learner: ${buyerEmail} (local development account; password from E2E_PASSWORD).`);
console.log(`- Path: ${pathView.title}; ${contentIds.size} unique Content; listed total ${[...listedPrice.values()].reduce((sum, price) => sum + price, 0).toLocaleString('vi-VN')}đ.`);
if (!apply) {
  console.log('No account, quote, order, or entitlement was created. Run "pnpm seed:creator-path-purchase -- --apply" to create the paid development package.');
  process.exit(0);
}

async function createLearnerSession() {
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    try {
      return await createDevelopmentSession({ email: buyerEmail, name: buyerName, accountType: 'LEARNER', password }, gateway.toString());
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (attempt === 3 || !message.includes('Scenario login failed (502)')) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 1_000));
    }
  }
  return fail('Could not create the paid-path development learner session.');
}

const learner = await createLearnerSession();
if (!learner.accessToken) fail('Could not create the paid-path development learner session.');

const priorOrders = await api<PaymentOrder[]>(gateway, learner.accessToken, '/payment/api/orders/my');
const priorPaidOrder = priorOrders?.find((order) => order.productType === 'CREATOR_PATH' && order.creatorPathId === pathView.id && order.status === 'COMPLETED');
if (priorPaidOrder) {
  const orderId = priorPaidOrder.orderId || priorPaidOrder.id;
  if (!orderId) fail('An existing paid path order is missing its order ID.');
  const manifest = await waitFor(
    () => api<PathManifest>(gateway, learner.accessToken, `/learning/api/creator-paths/${pathView.id}/manifest`, 'GET', undefined, true),
    (value) => value?.sourceOrderId === orderId,
    'the existing paid path Learning manifest',
  );
  verifyManifest(manifest, orderId, contentIds);
  console.log(`Existing paid package retained; order ${orderId}; no duplicate order created.`);
  process.exit(0);
}

const quote = await api<PathQuote>(gateway, learner.accessToken, `/payment/api/creator-paths/${pathView.id}/quote`);
if (!quote?.quoteId || !Number.isSafeInteger(quote.amount) || quote.amount <= 0 || quote.contents.length === 0) {
  fail('The learner must have a positive server-priced Creator Path quote before the seed can create a paid package.');
}
const order = await api<PaymentOrder & { paymentInfo?: { paymentCode: string } }>(
  gateway,
  learner.accessToken,
  `/payment/api/creator-paths/${pathView.id}/orders`,
  'POST',
  { quoteId: quote.quoteId },
);
const orderId = order?.orderId || order?.id;
const paymentCode = order?.paymentInfo?.paymentCode;
if (!orderId || !paymentCode) fail('Payment did not return a Creator Path order and local payment code.');

let currentOrder = await api<PaymentOrder>(gateway, learner.accessToken, `/payment/api/orders/${orderId}`);
if (currentOrder?.status === 'PENDING') {
  const callbackPayload = {
    id: `DEV-${randomUUID()}`,
    accountNumber: paymentConfig.accountNumber,
    code: paymentCode,
    transferType: 'in',
    transferAmount: currentOrder.amount,
    transactionDate: new Date().toISOString(),
    referenceCode: 'synthetic-development-seed',
  };
  const rawBody = JSON.stringify(callbackPayload);
  const timestamp = String(Math.floor(Date.now() / 1_000));
  const signature = `sha256=${createHmac('sha256', paymentConfig.webhookSecret).update(`${timestamp}.${rawBody}`).digest('hex')}`;
  const callback = await fetch(new URL('/payment/api/sepay/webhook', gateway), {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-sepay-timestamp': timestamp,
      'x-sepay-signature': signature,
      'x-trace-id': randomUUID(),
    },
    body: rawBody,
    signal: AbortSignal.timeout(30_000),
  });
  let callbackEnvelope: ApiEnvelope<{ outcome?: string }>;
  try { callbackEnvelope = await callback.json() as ApiEnvelope<{ outcome?: string }>; }
  catch { fail(`Local synthetic sandbox callback returned a non-JSON response (${callback.status}).`); }
  if (!callback.ok || callbackEnvelope.success !== true || !['CONFIRM_SUCCESS', 'ALREADY_CONFIRMED'].includes(callbackEnvelope.data?.outcome ?? '')) {
    fail(`Local synthetic sandbox callback was rejected (${callback.status}).`);
  }
} else if (currentOrder?.status !== 'COMPLETED') {
  fail(`Creator Path order entered an unexpected state: ${currentOrder?.status || 'missing'}.`);
}

currentOrder = await waitFor(
  () => api<PaymentOrder>(gateway, learner.accessToken, `/payment/api/orders/${orderId}`),
  (value) => value.status === 'COMPLETED',
  'Payment order completion',
);
const manifest = await waitFor(
  () => api<PathManifest>(gateway, learner.accessToken, `/learning/api/creator-paths/${pathView.id}/manifest`, 'GET', undefined, true),
  (value) => value?.sourceOrderId === orderId,
  'Learning entitlement manifest',
);
verifyManifest(manifest, orderId, contentIds);

console.log(`Paid package seeded: ${buyerEmail} → ${pathView.title}.`);
console.log(`- Order: ${orderId}; amount ${currentOrder.amount.toLocaleString('vi-VN')}đ; status ${currentOrder.status}.`);
console.log(`- Learning manifest grants ${manifest.manifest.entries.length} version-pinned Content entitlements.`);
console.log('- Payment confirmation was locally signed and synthetic; no external payment provider or real money was used.');
