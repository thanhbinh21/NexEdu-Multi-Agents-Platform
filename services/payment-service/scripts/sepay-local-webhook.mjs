import { createHmac, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

function loadLocalEnv() {
  const envPath = path.resolve(process.cwd(), '.env');
  if (!fs.existsSync(envPath)) throw new Error('Run this command from services/payment-service with its development .env present');
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const separator = trimmed.indexOf('=');
    if (separator <= 0) continue;
    const key = trimmed.slice(0, separator).trim();
    let value = trimmed.slice(separator + 1).trim();
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

function requireDevelopmentConfig() {
  const required = ['SEPAY_ACCOUNT_NUMBER', 'SEPAY_TEST_WEBHOOK_SECRET', 'SEPAY_API_URL'];
  for (const key of required) {
    const value = process.env[key]?.trim();
    if (!value || /^(replace-with|change-this)/i.test(value)) throw new Error(`${key} must be configured with a development value`);
  }
  if (process.env.NODE_ENV !== 'development') throw new Error('Local webhook sender requires NODE_ENV=development');
  if (process.env.SEPAY_WEBHOOK_MODE?.trim().toLowerCase() !== 'test') {
    throw new Error('Local webhook sender requires SEPAY_WEBHOOK_MODE=test');
  }
  if (process.env.SEPAY_SANDBOX_CONFIRMED !== 'true'
    || process.env.SEPAY_SANDBOX_ACCOUNT !== process.env.SEPAY_ACCOUNT_NUMBER) {
    throw new Error('Local webhook sender requires the confirmed SePay sandbox account');
  }
  const apiUrl = new URL(process.env.SEPAY_API_URL);
  if (apiUrl.protocol !== 'https:' || apiUrl.hostname.toLowerCase() !== 'userapi-sandbox.sepay.vn') {
    throw new Error('Local webhook sender requires the SePay sandbox API host');
  }
}

function usage() {
  console.error('Usage:');
  console.error('  node scripts/sepay-local-webhook.mjs --probe invalid-signature');
  console.error('  node scripts/sepay-local-webhook.mjs --probe unknown-order');
  console.error('  node scripts/sepay-local-webhook.mjs --probe unknown-order-replay');
  console.error('Only synthetic callbacks are supported; no order can be completed by this helper.');
  console.error('Posts to the NexEdu Kong callback at http://localhost:8000/payment/api/sepay/webhook.');
}

try {
  loadLocalEnv();
  requireDevelopmentConfig();
  const [, , first, second, third] = process.argv;
  const probe = first === '--probe' ? second : null;
  const unknownOrderProbe = probe === 'unknown-order' || probe === 'unknown-order-replay';
  const paymentCode = `LOCAL-UNKNOWN-${randomUUID().toUpperCase()}`;
  const amount = 1;
  const validProbe = probe === 'invalid-signature' || unknownOrderProbe;
  if (!validProbe
    || (probe === 'invalid-signature' && third !== undefined)) {
    usage();
    process.exitCode = 2;
  } else {
    const payload = {
      id: `local-${randomUUID()}`,
      accountNumber: process.env.SEPAY_ACCOUNT_NUMBER,
      code: paymentCode,
      transferType: 'in',
      transferAmount: amount,
      transactionDate: new Date().toISOString(),
    };
    const rawBody = JSON.stringify(payload);
    const timestamp = String(Math.floor(Date.now() / 1_000));
    const signature = `sha256=${createHmac('sha256', process.env.SEPAY_TEST_WEBHOOK_SECRET)
      .update(`${timestamp}.${rawBody}`)
      .digest('hex')}`;
    const target = 'http://localhost:8000/payment/api/sepay/webhook';
    const send = async (requestSignature) => {
      const response = await fetch(target, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-sepay-timestamp': timestamp,
          'x-sepay-signature': requestSignature,
        },
        body: rawBody,
      });
      return { httpStatus: response.status, response: await response.json().catch(() => null) };
    };
    const firstResult = await send(probe === 'invalid-signature' ? 'sha256=invalid-local-probe' : signature);
    const result = probe === 'unknown-order-replay'
      ? { first: firstResult, replay: await send(signature) }
      : firstResult;
    const expected = probe === 'invalid-signature' ? 401 : 200;
    console.log(JSON.stringify({ probe, target, expectedHttpStatus: expected, result }, null, 2));
    const statuses = probe === 'unknown-order-replay'
      ? [result.first.httpStatus, result.replay.httpStatus]
      : [result.httpStatus];
    const bodies = probe === 'unknown-order-replay'
      ? [result.first.response, result.replay.response]
      : [result.response];
    const outcomesValid = probe === 'invalid-signature'
      ? bodies.every((body) => body?.data === null)
      : bodies.every((body) => body?.data?.outcome === 'NOT_FOUND');
    if (statuses.some((status) => status !== expected) || !outcomesValid) process.exitCode = 1;
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Local webhook request failed');
  process.exitCode = 1;
}
