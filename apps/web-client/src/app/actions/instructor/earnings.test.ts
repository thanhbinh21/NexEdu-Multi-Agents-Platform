import { beforeEach, describe, expect, it, vi } from 'vitest';

const callApiMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/server/api-client', () => ({ callApi: callApiMock }));

import {
  createInstructorPayoutAction,
  getCreatorSalesAction,
  getInstructorEarningsSummaryAction,
} from './earnings';

describe('Creator earnings summary action', () => {
  beforeEach(() => vi.clearAllMocks());

  it('preserves a verified zero balance returned by the Payment owner', async () => {
    const response = {
      success: true,
      code: 200,
      message: 'Summary fetched',
      data: {
        grossSales: 0,
        platformFees: 0,
        totalEarned: 0,
        availableBalance: 0,
        pendingBalance: 0,
        allocatedBalance: 0,
        withdrawnBalance: 0,
        totalOrders: 0,
        refundGrossAmount: 0,
        refundNetAmount: 0,
        refundOrderCount: 0,
        refundedAfterPayoutGrossAmount: 0,
        refundedAfterPayoutNetAmount: 0,
        refundedAfterPayoutCount: 0,
      },
    };
    callApiMock.mockResolvedValueOnce(response);

    await expect(getInstructorEarningsSummaryAction()).resolves.toEqual(response);
    expect(callApiMock).toHaveBeenCalledWith('/payment/api/instructor/earnings/summary', { method: 'GET' }, true);
  });

  it('preserves owner API errors instead of manufacturing a zero balance', async () => {
    const response = { success: false, code: 503, message: 'Payment unavailable', data: null };
    callApiMock.mockResolvedValueOnce(response);

    await expect(getInstructorEarningsSummaryAction()).resolves.toEqual(response);
  });

  it('requests only the actor-scoped Creator sales page with supported filters', async () => {
    const response = { success: true, code: 200, message: 'ok', data: { items: [], total: 0, page: 2, limit: 20, hasMore: false } };
    callApiMock.mockResolvedValueOnce(response);

    await expect(getCreatorSalesAction({ page: 2, limit: 20, status: 'COMPLETED', q: 'React', productType: 'COURSE' })).resolves.toEqual(response);
    expect(callApiMock).toHaveBeenCalledWith(
      '/payment/api/instructor/orders?page=2&limit=20&status=COMPLETED&q=React&productType=COURSE',
      { method: 'GET' },
      true,
    );
  });

  it('forwards a selected Creator sales time range', async () => {
    const response = { success: true, code: 200, message: 'ok', data: { items: [], total: 0, page: 1, limit: 20, hasMore: false } };
    callApiMock.mockResolvedValueOnce(response);

    await expect(getCreatorSalesAction({ days: 30 })).resolves.toEqual(response);
    expect(callApiMock).toHaveBeenCalledWith(
      '/payment/api/instructor/orders?page=1&limit=20&days=30',
      { method: 'GET' },
      true,
    );
  });

  it('pins a payout request to the opaque profile version that was confirmed', async () => {
    const response = { success: true, code: 201, message: 'ok', data: { id: 'payout-1' } };
    callApiMock.mockResolvedValueOnce(response);

    await expect(createInstructorPayoutAction(50_000, 'creator-payout:key-1', 'opaque/version-1'))
      .resolves.toEqual(response);
    expect(callApiMock).toHaveBeenCalledWith(
      '/payment/api/instructor/payouts',
      {
        method: 'POST',
        headers: { 'Idempotency-Key': 'creator-payout:key-1' },
        body: JSON.stringify({ amount: 50_000, profileVersion: 'opaque/version-1' }),
      },
      true,
    );
  });
});
