import { beforeEach, describe, expect, it, vi } from 'vitest';

const callApiMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/server/api-client', () => ({ callApi: callApiMock }));

import { approveManualAdminPayoutAction, revealAdminPayoutBankAction, startAdminPayoutTransferAction } from './payouts';

describe('Admin payout actions', () => {
  const payoutId = '11111111-1111-4111-8111-111111111111';
  const attemptId = '22222222-2222-4222-8222-222222222222';

  beforeEach(() => {
    callApiMock.mockReset();
    callApiMock.mockResolvedValue({ success: true, code: 200, data: {} });
  });

  it('requests an audited reveal without credentials, a reason or a cache entry', async () => {
    await revealAdminPayoutBankAction(payoutId);
    expect(callApiMock).toHaveBeenCalledWith(
      `/payment/api/admin/payouts/${payoutId}/bank-details/reveal`,
      { method: 'POST', cache: 'no-store' },
      true,
    );
  });

  it('binds manual settlement to the confirmed attempt and a trimmed reference', async () => {
    await approveManualAdminPayoutAction(payoutId, {
      attemptId,
      debitConfirmed: true,
      reauthToken: 'reauth-token',
      bankReference: '  BANK-REF-123  ',
      note: '  Đã đối chiếu sao kê.  ',
    });

    const [path, options] = callApiMock.mock.calls[0] as [string, RequestInit];
    expect(path).toBe(`/payment/api/admin/payouts/${payoutId}/settle`);
    expect(JSON.parse(String(options.body))).toEqual({
      manualTransferConfirmed: true,
      attemptId,
      debitConfirmed: true,
      reauthToken: 'reauth-token',
      bankReference: 'BANK-REF-123',
      note: 'Đã đối chiếu sao kê.',
    });
    expect(options.headers).toEqual({
      'Idempotency-Key': `manual-settle:${payoutId}:${attemptId}:60040a53ff1b4b2508820ee52af5fb0473eaf8ade49ed5d1b0e0b4c038dc78ac`,
    });
    expect(String((options.headers as Record<string, string>)['Idempotency-Key'])).not.toContain('BANK-REF-123');
  });

  it('binds sandbox settlement to the confirmed attempt', async () => {
    await approveManualAdminPayoutAction(payoutId, {
      attemptId,
      debitConfirmed: true,
      reauthToken: 'reauth-token',
      bankReference: 'SEPAY-TEST-123',
      simulation: true,
    });

    const [, options] = callApiMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(String(options.body))).toEqual({
      manualTransferConfirmed: true,
      attemptId,
      debitConfirmed: true,
      reauthToken: 'reauth-token',
      bankReference: 'SEPAY-TEST-123',
      simulation: true,
    });
  });

  it('rejects an explicit non-simulation flag before calling Payment', async () => {
    const result = await approveManualAdminPayoutAction(payoutId, {
      attemptId,
      debitConfirmed: true,
      reauthToken: 'reauth-token',
      bankReference: 'BANK-REF-123',
      simulation: false,
    } as never);

    expect(result).toMatchObject({ success: false, code: 400, data: null });
    expect(callApiMock).not.toHaveBeenCalled();
  });

  it('reuses the same start idempotency key for one intended attempt', async () => {
    await startAdminPayoutTransferAction(payoutId, 2);
    await startAdminPayoutTransferAction(payoutId, 2);
    await startAdminPayoutTransferAction(payoutId, 3);

    const keys = callApiMock.mock.calls.map(([, options]) => (options as RequestInit).headers);
    expect(keys).toEqual([
      { 'Idempotency-Key': `payout-start:${payoutId}:2` },
      { 'Idempotency-Key': `payout-start:${payoutId}:2` },
      { 'Idempotency-Key': `payout-start:${payoutId}:3` },
    ]);
  });

  it('rejects a blank or out-of-range settlement reference before calling Payment', async () => {
    const result = await approveManualAdminPayoutAction(payoutId, {
      attemptId,
      debitConfirmed: true,
      reauthToken: 'reauth-token',
      bankReference: '  ',
    });

    expect(result).toMatchObject({ success: false, code: 400, data: null });
    expect(callApiMock).not.toHaveBeenCalled();
  });

  it('rejects a malformed settlement payload without throwing', async () => {
    const result = await approveManualAdminPayoutAction(payoutId, {
      attemptId,
      debitConfirmed: true,
      reauthToken: 'reauth-token',
    } as never);

    expect(result).toMatchObject({ success: false, code: 400, data: null });
    expect(callApiMock).not.toHaveBeenCalled();
  });
});
