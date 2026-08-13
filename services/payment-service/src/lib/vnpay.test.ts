import { describe, expect, it } from 'vitest';
import { buildPayUrl, isSuccessful, verifyReturn, type VNPayConfig } from './vnpay.js';

const config: VNPayConfig = {
  tmnCode: 'TESTMERCHANT',
  hashSecret: 'test-only-vnpay-hash-secret',
  url: 'https://pay.test/checkout',
  returnUrl: 'https://app.test/payment/return',
  version: '2.1.0',
  command: 'pay',
  currency: 'VND',
  locale: 'vn',
  orderType: 'other',
  timeoutMinutes: 15,
};

describe('VNPay checksum and status verification', () => {
  it('accepts an untampered signed parameter set', () => {
    const built = buildPayUrl(config, {
      txnRef: 'ORDER123',
      amount: 250_000,
      orderInfo: 'Thanh toan khoa hoc',
      ipAddr: '127.0.0.1',
      createDate: new Date('2026-01-01T00:00:00.000Z'),
    });
    const result = verifyReturn(config, {
      query: {
        ...built.params,
        vnp_SecureHash: built.signature,
      },
    });

    expect(result.valid).toBe(true);
    expect(result.txnRef).toBe('ORDER123');
    expect(result.amount).toBe(250_000);
    expect(isSuccessful(result)).toBe(false);
  });

  it('rejects a tampered amount even when the original signature is reused', () => {
    const built = buildPayUrl(config, {
      txnRef: 'ORDER123',
      amount: 250_000,
      orderInfo: 'Thanh toan khoa hoc',
      ipAddr: '127.0.0.1',
      createDate: new Date('2026-01-01T00:00:00.000Z'),
    });
    const result = verifyReturn(config, {
      query: {
        ...built.params,
        vnp_Amount: '100',
        vnp_SecureHash: built.signature,
      },
    });

    expect(result.valid).toBe(false);
    expect(isSuccessful(result)).toBe(false);
  });

  it('requires both success response and transaction status', () => {
    const base = {
      valid: true,
      txnRef: 'ORDER123',
      amount: 250_000,
      transactionNo: 'VNP-1',
      bankCode: 'NCB',
      payDate: '',
      params: {},
      signature: 'signed',
    };

    expect(isSuccessful({ ...base, responseCode: '00', transactionStatus: '00' })).toBe(true);
    expect(isSuccessful({ ...base, responseCode: '00', transactionStatus: '02' })).toBe(false);
    expect(isSuccessful({ ...base, responseCode: '24', transactionStatus: '00' })).toBe(false);
  });
});
