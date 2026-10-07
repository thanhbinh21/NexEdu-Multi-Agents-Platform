import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  buildSePayPaymentInfo,
  loadSePayConfig,
  parseSePayWebhookPayload,
  verifySePayWebhookSignature,
} from '../../src/lib/sepay.js';

const config = {
  accountNumber: '0123456789',
  bankName: 'VPBank',
  accountName: 'NEXEDU',
  qrTemplate: 'compact',
  currency: 'VND',
  webhookSecret: 'test-webhook-secret',
  verifyTimeoutMs: 30_000,
  apiUrl: 'https://userapi-sandbox.sepay.vn/v2',
  apiToken: 'test-api-token',
};

describe('SePay payment and webhook boundary', () => {
  it('requires a confirmed sandbox account and sandbox endpoint in development', () => {
    const env = {
      NODE_ENV: 'development',
      PAYMENT_CURRENCY: 'VND',
      SEPAY_ACCOUNT_NUMBER: 'sandbox-account',
      SEPAY_BANK_ACCOUNT: 'sandbox-account',
      SEPAY_BANK_NAME: 'Sandbox Bank',
      SEPAY_ACCOUNT_NAME: 'NEXEDU TEST',
      SEPAY_WEBHOOK_SECRET: 'test-webhook-secret',
      SEPAY_API_URL: 'https://userapi-sandbox.sepay.vn/v2',
      SEPAY_API_TOKEN: 'test-api-token',
      SEPAY_SANDBOX_ACCOUNT: 'sandbox-account',
      SEPAY_SANDBOX_CONFIRMED: 'true',
    } as NodeJS.ProcessEnv;

    expect(loadSePayConfig(env).apiUrl).toBe('https://userapi-sandbox.sepay.vn/v2');
    expect(() => loadSePayConfig({ ...env, SEPAY_SANDBOX_ACCOUNT: 'different-account' })).toThrow(/sandbox account/);
    expect(() => loadSePayConfig({ ...env, SEPAY_API_URL: 'https://userapi.sepay.vn/v2' })).toThrow(/sandbox API host/);
    expect(() => loadSePayConfig({ ...env, SEPAY_SANDBOX_CONFIRMED: 'false' })).toThrow(/sandbox account/);
    expect(() => loadSePayConfig({ ...env, SEPAY_WEBHOOK_SECRET: 'replace-with-sepay-webhook-secret' })).toThrow(/non-placeholder/);
    expect(() => loadSePayConfig({ ...env, NODE_ENV: 'production' })).toThrow(/cannot be used outside development/);
  });

  it('builds QR/payment info from a server-owned integer VND amount and canonical order code', () => {
    const info = buildSePayPaymentInfo(config, {
      orderCode: 'NEXEDU-ORDER-123',
      amount: 250_000,
    });

    expect(info).toMatchObject({
      paymentCode: 'NEXEDU-ORDER-123',
      accountNumber: '0123456789',
      bankName: 'VPBank',
      accountName: 'NEXEDU',
      amount: 250_000,
      currency: 'VND',
    });
    expect(info.qrCodeUrl).toContain('https://vietqr.app/img?');
    expect(info.qrCodeUrl).toContain('amount=250000');
    expect(info.qrCodeUrl).toContain('des=NEXEDU-ORDER-123');
  });

  it('rejects invalid payment amounts instead of emitting a transferable QR', () => {
    expect(() => buildSePayPaymentInfo(config, { orderCode: 'NEXEDU-ORDER-123', amount: 1.5 })).toThrow('integer VND');
  });

  it('accepts only a fresh HMAC signature over timestamp and exact raw body', () => {
    const rawBody = '{"id":"transaction-1","transferType":"in"}';
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = `sha256=${createHmac('sha256', config.webhookSecret).update(`${timestamp}.${rawBody}`).digest('hex')}`;

    expect(verifySePayWebhookSignature({ rawBody, timestamp, signature, secret: config.webhookSecret })).toBe(true);
    expect(verifySePayWebhookSignature({ rawBody: `${rawBody} `, timestamp, signature, secret: config.webhookSecret })).toBe(false);
    expect(verifySePayWebhookSignature({ rawBody, timestamp, signature: 'sha256=wrong', secret: config.webhookSecret })).toBe(false);
  });

  it('normalizes only inbound credit webhook data with a provider transaction id', () => {
    expect(parseSePayWebhookPayload({
      id: 'transaction-1', accountNumber: '0123456789', code: 'NEXEDU-ORDER-123',
      transferType: 'in', transferAmount: 250_000, transactionDate: '2026-08-20 12:00:00',
    })).toEqual(expect.objectContaining({
      transactionId: 'transaction-1', accountNumber: '0123456789', orderCode: 'NEXEDU-ORDER-123', amount: 250_000,
    }));

    expect(() => parseSePayWebhookPayload({ id: '', transferType: 'out', transferAmount: 250_000 })).toThrow();
  });
});
