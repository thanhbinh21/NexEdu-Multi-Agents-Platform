import { afterEach, describe, expect, it, vi } from 'vitest';
import { consumeAdminReauthProof } from '../../src/http/admin-authority-client.js';

describe('consumeAdminReauthProof', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });

  it('maps HTTP 200 with data.valid=false to 403 instead of 503', async () => {
    vi.stubEnv('INTERNAL_SERVICE_SECRET', 'test-secret');
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
      success: true,
      code: 200,
      message: 'INVALID',
      data: { valid: false, proofId: null },
    }), { status: 200, headers: { 'content-type': 'application/json' } })));

    const result = await consumeAdminReauthProof({
      caller: 'payment-service',
      actorId: 'admin-1',
      operation: 'PAYOUT_SETTLE',
      targetId: 'payout-1',
      payloadHash: 'a'.repeat(64),
      reauthToken: 'token-value-with-16-plus-chars',
      traceId: 'trace-reauth-1',
    });

    expect(result).toEqual({
      valid: false,
      code: 403,
      message: 'Mã xác thực lại không hợp lệ, đã hết hạn hoặc không khớp thao tác.',
    });
  });

  it('keeps 503 when Auth returns an upstream server error', async () => {
    vi.stubEnv('INTERNAL_SERVICE_SECRET', 'test-secret');
    vi.stubGlobal('fetch', vi.fn(async () => new Response('upstream error', { status: 500 })));

    const result = await consumeAdminReauthProof({
      caller: 'payment-service',
      actorId: 'admin-1',
      operation: 'PAYOUT_SETTLE',
      targetId: 'payout-1',
      payloadHash: 'a'.repeat(64),
      reauthToken: 'token-value-with-16-plus-chars',
      traceId: 'trace-reauth-2',
    });

    expect(result.valid).toBe(false);
    expect(result.code).toBe(503);
  });
});
