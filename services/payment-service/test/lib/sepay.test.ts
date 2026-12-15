import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import {
  verifySandboxDebit,
  buildSePayPaymentInfo,
  loadSePayConfig,
  parseSePayWebhookPayload,
  parseSePayTransactionDate,
  verifySePayWebhookSignature,
} from '../../src/lib/sepay.js';

const config = {
  accountNumber: '0123456789',
  bankName: 'VPBank',
  accountName: 'NEXEDU',
  qrTemplate: 'compact',
  currency: 'VND',
  webhookMode: 'live',
  webhookSecret: 'test-webhook-secret',
  verifyTimeoutMs: 30_000,
  apiUrl: 'https://userapi-sandbox.sepay.vn/v2',
  apiToken: 'test-api-token',
};

describe('SePay payment and webhook boundary', () => {
  it('matches exactly one sandbox debit to its account, attempt, amount and reference', async () => {
    const debit = { transfer_type: 'out', account_number: config.accountNumber, reference_number: 'SB001',
      transaction_content: 'NX123', amount_out: '500000.00', amount_in: '0.00' };
    const read = vi.fn();
    vi.stubGlobal('fetch', read);
    try {
      const verify = () => verifySandboxDebit({ ...config, bankAccount: config.accountNumber, webhookMode: 'test' }, 'SB001', 'NX123', 500000);
      for (const rows of [[debit], [], [debit, debit], ...Object.keys(debit).map(key => [{ ...debit, [key]: 'wrong' }])]) {
        read.mockResolvedValueOnce(Response.json({ data: rows, meta: { pagination: { total: rows.length } } }));
        expect(await verify()).toBe(rows.length === 1 && rows[0] === debit);
      }
      read.mockRejectedValueOnce(new Error('unavailable'));
      expect(await verify()).toBe(false);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('requires a confirmed sandbox account and sandbox endpoint in development', () => {
    const env = {
      NODE_ENV: 'development',
      PAYMENT_CURRENCY: 'VND',
      SEPAY_ACCOUNT_NUMBER: 'sandbox-account',
      SEPAY_BANK_ACCOUNT: 'sandbox-account',
      SEPAY_BANK_NAME: 'Sandbox Bank',
      SEPAY_ACCOUNT_NAME: 'NEXEDU TEST',
      SEPAY_WEBHOOK_MODE: 'test',
      SEPAY_WEBHOOK_SECRET: 'live-webhook-secret',
      SEPAY_TEST_WEBHOOK_SECRET: 'test-webhook-secret',
      SEPAY_API_URL: 'https://userapi-sandbox.sepay.vn/v2',
      SEPAY_API_TOKEN: 'test-api-token',
      SEPAY_SANDBOX_ACCOUNT: 'sandbox-account',
      SEPAY_SANDBOX_CONFIRMED: 'true',
    } as NodeJS.ProcessEnv;

    expect(loadSePayConfig(env).apiUrl).toBe('https://userapi-sandbox.sepay.vn/v2');
    expect(loadSePayConfig(env).webhookSecret).toBe('test-webhook-secret');
    expect(() => loadSePayConfig({ ...env, SEPAY_SANDBOX_ACCOUNT: 'different-account' })).toThrow(/sandbox account/);
    expect(() => loadSePayConfig({ ...env, SEPAY_API_URL: 'https://userapi.sepay.vn/v2' })).toThrow(/sandbox API host/);
    expect(() => loadSePayConfig({ ...env, SEPAY_SANDBOX_CONFIRMED: 'false' })).toThrow(/sandbox account/);
    expect(() => loadSePayConfig({ ...env, SEPAY_TEST_WEBHOOK_SECRET: 'replace-with-sepay-webhook-secret' })).toThrow(/non-placeholder/);
    expect(() => loadSePayConfig({ ...env, SEPAY_WEBHOOK_MODE: 'live' })).toThrow(/Test Mode webhook/);
  });

  it('requires a Test Mode webhook secret in development instead of reusing the Live secret', () => {
    const env = {
      NODE_ENV: 'development',
      PAYMENT_CURRENCY: 'VND',
      SEPAY_ACCOUNT_NUMBER: 'sandbox-account',
      SEPAY_BANK_NAME: 'Sandbox Bank',
      SEPAY_ACCOUNT_NAME: 'NEXEDU TEST',
      SEPAY_WEBHOOK_MODE: 'test',
      SEPAY_WEBHOOK_SECRET: 'live-webhook-secret',
      SEPAY_API_URL: 'https://userapi-sandbox.sepay.vn/v2',
      SEPAY_API_TOKEN: 'test-api-token',
      SEPAY_SANDBOX_ACCOUNT: 'sandbox-account',
      SEPAY_SANDBOX_CONFIRMED: 'true',
    } as NodeJS.ProcessEnv;

    expect(() => loadSePayConfig(env)).toThrow(/SEPAY_TEST_WEBHOOK_SECRET is required/);
  });

  it('uses the confirmed sandbox and Test Mode secret in production without switching to Live', () => {
    const env = {
      NODE_ENV: 'production',
      PAYMENT_CURRENCY: 'VND',
      SEPAY_ACCOUNT_NUMBER: 'sandbox-account',
      SEPAY_BANK_ACCOUNT: 'sandbox-account',
      SEPAY_BANK_NAME: 'Sandbox Bank',
      SEPAY_ACCOUNT_NAME: 'NEXEDU TEST',
      SEPAY_WEBHOOK_MODE: 'test',
      SEPAY_WEBHOOK_SECRET: 'live-webhook-secret',
      SEPAY_TEST_WEBHOOK_SECRET: 'test-webhook-secret',
      SEPAY_API_URL: 'https://userapi-sandbox.sepay.vn/v2',
      SEPAY_API_TOKEN: 'test-api-token',
      SEPAY_SANDBOX_ACCOUNT: 'sandbox-account',
      SEPAY_SANDBOX_CONFIRMED: 'true',
    } as NodeJS.ProcessEnv;

    expect(loadSePayConfig(env)).toMatchObject({
      webhookMode: 'test',
      webhookSecret: 'test-webhook-secret',
      apiUrl: 'https://userapi-sandbox.sepay.vn/v2',
    });
    expect(() => loadSePayConfig({ ...env, SEPAY_SANDBOX_ACCOUNT: 'another-account' })).toThrow(/sandbox account/);
    expect(() => loadSePayConfig({ ...env, SEPAY_SANDBOX_CONFIRMED: 'false' })).toThrow(/sandbox account/);
    expect(() => loadSePayConfig({ ...env, SEPAY_API_URL: 'https://userapi.sepay.vn/v2' })).toThrow(/sandbox API host/);
  });

  it('continues allowing a complete production Live configuration', () => {
    const env = {
      NODE_ENV: 'production',
      PAYMENT_CURRENCY: 'VND',
      SEPAY_ACCOUNT_NUMBER: 'live-account',
      SEPAY_BANK_NAME: 'Bank',
      SEPAY_ACCOUNT_NAME: 'NEXEDU',
      SEPAY_WEBHOOK_MODE: 'live',
      SEPAY_WEBHOOK_SECRET: 'live-webhook-secret',
      SEPAY_API_URL: 'https://userapi.sepay.vn/v2',
      SEPAY_API_TOKEN: 'live-api-token',
    } as NodeJS.ProcessEnv;

    expect(loadSePayConfig(env)).toMatchObject({
      webhookMode: 'live',
      webhookSecret: 'live-webhook-secret',
      apiUrl: 'https://userapi.sepay.vn/v2',
    });
  });

  it('rejects unknown webhook modes before treating a config as Live', () => {
    expect(() => loadSePayConfig({
      NODE_ENV: 'production',
      SEPAY_ACCOUNT_NUMBER: 'live-account',
      SEPAY_BANK_NAME: 'Bank',
      SEPAY_ACCOUNT_NAME: 'NEXEDU',
      SEPAY_WEBHOOK_MODE: 'unexpected',
      SEPAY_WEBHOOK_SECRET: 'live-webhook-secret',
      SEPAY_API_URL: 'https://userapi.sepay.vn/v2',
      SEPAY_API_TOKEN: 'live-api-token',
    } as NodeJS.ProcessEnv)).toThrow(/SEPAY_WEBHOOK_MODE must be test or live/);
  });

  it('rejects a Test Mode webhook mode outside development', () => {
    const env = {
      NODE_ENV: 'production',
      PAYMENT_CURRENCY: 'VND',
      SEPAY_ACCOUNT_NUMBER: 'live-account',
      SEPAY_BANK_NAME: 'Bank',
      SEPAY_ACCOUNT_NAME: 'NEXEDU',
      SEPAY_WEBHOOK_SECRET: 'live-webhook-secret',
      SEPAY_WEBHOOK_MODE: 'test',
      SEPAY_API_URL: 'https://userapi.sepay.vn/v2',
      SEPAY_API_TOKEN: 'live-api-token',
    } as NodeJS.ProcessEnv;

    expect(() => loadSePayConfig(env)).toThrow(/sandbox API host/);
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

  it('does not expose a bank account or transferable QR in Test Mode', () => {
    const info = buildSePayPaymentInfo({ ...config, webhookMode: 'test' }, {
      orderCode: 'NEXEDU-ORDER-123',
      amount: 250_000,
    });

    expect(info).toMatchObject({
      paymentCode: 'NEXEDU-ORDER-123',
      amount: 250_000,
      qrCodeUrl: null,
      accountNumber: null,
      bankName: null,
      accountName: null,
    });
  });

  it('builds an order-specific Test Mode QR for the explicitly selected sandbox recipient', () => {
    const info = buildSePayPaymentInfo({ ...config, webhookMode: 'test', sandboxQrAccount: config.accountNumber }, {
      orderCode: 'NEXEDU-ORDER-123', amount: 3_000,
    });
    const url = new URL(info.qrCodeUrl!);
    expect(url.origin).toBe('https://vietqr.app');
    expect(url.searchParams.get('acc')).toBe(config.accountNumber);
    expect(url.searchParams.get('amount')).toBe('3000');
    expect(url.searchParams.get('des')).toBe('NEXEDU-ORDER-123');
    expect(info.environment).toBe('test');
    expect(info).toMatchObject({ accountNumber: config.accountNumber, bankName: config.bankName, accountName: config.accountName });
    expect(buildSePayPaymentInfo({ ...config, webhookMode: 'test', sandboxQrAccount: 'another-account' }, {
      orderCode: 'NEXEDU-ORDER-123', amount: 3_000,
    }).qrCodeUrl).toBeNull();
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

  it('never treats an inbound payout memo as order revenue, even with a conflicting order code', () => {
    const code = 'NEX' + '1'.repeat(30);
    for (const memo of ['NX' + 'Z'.repeat(25), 'NX' + 'A'.repeat(32)]) {
      expect(() => parseSePayWebhookPayload({ id: 1, transferType: 'in', transferAmount: 100000,
        accountNumber: '0123456789', content: memo, code })).toThrow();
    }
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

  it('recovers one exact NexEdu payment code from a signed transfer memo when SePay code extraction is absent', () => {
    const orderCode = 'NEXAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
    expect(parseSePayWebhookPayload({
      id: 12345,
      accountNumber: '0123456789',
      code: null,
      content: `000000000000 0000000000 ${orderCode}`,
      transferType: 'in',
      transferAmount: 145_000,
    }).orderCode).toBe(orderCode);

    expect(() => parseSePayWebhookPayload({
      id: 12345, accountNumber: '0123456789', code: null,
      content: `${orderCode} NEXBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB`,
      transferType: 'in', transferAmount: 145_000,
    })).toThrow('conflicting');
    expect(() => parseSePayWebhookPayload({
      id: 12345, accountNumber: '0123456789', code: null,
      content: `X${orderCode}Y`, transferType: 'in', transferAmount: 145_000,
    })).toThrow('incomplete');
  });

  it('interprets SePay transaction time in Vietnam and rejects invalid calendar dates', () => {
    expect(parseSePayTransactionDate('2026-10-31 16:51:25')?.toISOString()).toBe('2026-10-31T09:51:25.000Z');
    expect(parseSePayTransactionDate('2026-02-30 16:51:25')).toBeNull();
  });

  it('uses the full NexEdu memo code when an overlapping provider prefix extracts a shorter code', () => {
    const code = 'NEXAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
    expect(parseSePayWebhookPayload({ id: 55308, accountNumber: '0123456789', code: code.slice(0, 10), content: code, transferType: 'in', transferAmount: 1000 }).orderCode).toBe(code);
  });

  it('rejects conflicting full payment codes rather than choosing an order', () => {
    const first = 'NEXAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
    const second = 'NEXBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB';
    const base = { id: 55308, accountNumber: '0123456789', transferType: 'in', transferAmount: 1000 };
    expect(() => parseSePayWebhookPayload({ ...base, code: first, content: second })).toThrow();
    expect(() => parseSePayWebhookPayload({ ...base, code: first, content: `${first} ${second}` })).toThrow();
    expect(() => parseSePayWebhookPayload({ ...base, code: second.slice(0, 10), content: first })).toThrow();
    expect(() => parseSePayWebhookPayload({ ...base, code: 'NEXEDU-ORDER-123', content: first })).toThrow();
  });
});
