import { beforeEach, describe, expect, it, vi } from 'vitest';

const loggerMock = vi.hoisted(() => ({
  warn: vi.fn(),
  info: vi.fn(),
  error: vi.fn(),
}));

const httpMock = vi.hoisted(() => ({
  fetchWithTimeout: vi.fn(),
}));

vi.mock('@lms/logger', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@lms/logger')>();
  return {
    ...actual,
    logger: loggerMock,
  };
});

vi.mock('../../src/lib/http.js', () => httpMock);

const { writeAuditLog } = await import('../../src/lib/audit.js');

const sampleInput = {
  actorId: 'admin-secret-id',
  actorRole: 'ADMIN',
  action: 'PAYOUT_APPROVED',
  resourceType: 'PAYOUT',
  resourceId: 'payout-1',
  targetLabel: 'secret-user@example.com',
  payload: { bankAccount: '999988887777', secretToken: 'tok_live_123' },
  traceId: 'trace-audit-f10',
};

describe('Payment writeAuditLog (F10)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('delivers audit log once on 2xx without retrying or warning', async () => {
    httpMock.fetchWithTimeout.mockResolvedValueOnce(Response.json({ success: true, code: 201 }, { status: 201 }));

    await expect(writeAuditLog(sampleInput)).resolves.toBe(true);

    expect(httpMock.fetchWithTimeout).toHaveBeenCalledTimes(1);
    expect(loggerMock.warn).not.toHaveBeenCalled();
  });

  it('does not authorize a bank reveal on an unsuccessful audit envelope with HTTP 200', async () => {
    httpMock.fetchWithTimeout.mockResolvedValueOnce(Response.json({ success: false, code: 500 }));
    await expect(writeAuditLog({ ...sampleInput, action: 'PAYOUT_BANK_REVEALED' })).resolves.toBe(false);
  });

  it('does not retry a failed POST without an idempotency contract and logs without PII/secrets', async () => {
    httpMock.fetchWithTimeout.mockResolvedValueOnce(new Response(null, { status: 503 }));

    await expect(writeAuditLog(sampleInput)).resolves.toBe(false);

    expect(httpMock.fetchWithTimeout).toHaveBeenCalledTimes(1);
    expect(loggerMock.warn).toHaveBeenCalledTimes(1);
    const [meta] = loggerMock.warn.mock.calls[0];
    expect(meta).toMatchObject({
      event: 'payment.audit_delivery_failed',
      status: 503,
      action: 'PAYOUT_APPROVED',
      resourceType: 'PAYOUT',
      traceId: 'trace-audit-f10',
    });
    const serialized = JSON.stringify(loggerMock.warn.mock.calls[0]);
    expect(serialized).not.toContain('999988887777');
    expect(serialized).not.toContain('tok_live_123');
    expect(serialized).not.toContain('secret-user@example.com');
    expect(serialized).not.toContain('admin-secret-id');
  });

  it('does not retry an uncertain network outcome and logs with no status', async () => {
    httpMock.fetchWithTimeout.mockRejectedValueOnce(new Error('ETIMEDOUT'));

    await expect(writeAuditLog(sampleInput)).resolves.toBe(false);

    expect(httpMock.fetchWithTimeout).toHaveBeenCalledTimes(1);
    expect(loggerMock.warn).toHaveBeenCalledTimes(1);
    expect(loggerMock.warn.mock.calls[0][0]).toMatchObject({
      event: 'payment.audit_delivery_failed',
      status: null,
      action: 'PAYOUT_APPROVED',
      resourceType: 'PAYOUT',
      traceId: 'trace-audit-f10',
    });
  });

  it('does not retry on 4xx client rejection and logs structured warning', async () => {
    httpMock.fetchWithTimeout.mockResolvedValueOnce(new Response(null, { status: 400 }));

    await expect(writeAuditLog(sampleInput)).resolves.toBe(false);

    expect(httpMock.fetchWithTimeout).toHaveBeenCalledTimes(1);
    expect(loggerMock.warn).toHaveBeenCalledTimes(1);
    expect(loggerMock.warn.mock.calls[0][0]).toMatchObject({
      event: 'payment.audit_delivery_failed',
      status: 400,
      action: 'PAYOUT_APPROVED',
      resourceType: 'PAYOUT',
      traceId: 'trace-audit-f10',
    });
  });
});
