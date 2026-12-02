import { beforeEach, describe, expect, it, vi } from 'vitest';

const callApiMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/server/api-client', () => ({ callApi: callApiMock }));
vi.mock('@/lib/auth/server-session', () => ({ refreshAuthSession: vi.fn() }));

import {
  createCreatorPathOrderAction,
  getCreatorPathQuoteAction,
} from './payment';

const quote = {
  quoteId: 'quote-1',
  pathId: 'path-1',
  slug: 'javascript-dom',
  pathRevision: 3,
  pathFingerprint: 'a'.repeat(64),
  creatorId: 'creator-1',
  title: 'JavaScript DOM',
  amount: 120_000,
  currency: 'VND',
  expiresAt: '2026-12-02T12:00:00.000Z',
  requiresRegistration: false,
  contents: [{
    contentId: 'content-1',
    courseVersionId: 'version-1',
    title: 'DOM căn bản',
    slug: 'dom-co-ban',
    unitPriceVnd: 120_000,
    chargedAmountVnd: 120_000,
    accessAtQuote: 'NEW',
  }],
};

describe('Creator Path payment actions', () => {
  beforeEach(() => callApiMock.mockReset());

  it('loads an authenticated quote through the Payment owner and hides raw failures', async () => {
    callApiMock.mockResolvedValueOnce({
      success: false,
      code: 500,
      message: 'SQL error at payment-service.internal',
      data: null,
      trace_id: 'quote-trace',
    });

    const result = await getCreatorPathQuoteAction('path/id');

    expect(callApiMock).toHaveBeenCalledWith(
      '/payment/api/creator-paths/path%2Fid/quote',
      { method: 'GET' },
      true,
    );
    expect(result).toEqual({
      success: false,
      code: 500,
      message: 'Chưa tải được báo giá lộ trình. Hãy thử lại.',
      data: null,
      trace_id: 'quote-trace',
    });
  });

  it('creates a Creator Path order from the server-issued quote', async () => {
    const order = {
      orderId: 'order-1',
      paymentInfo: {
        provider: 'sepay',
        environment: 'test',
        paymentCode: 'NXD-ORDER-1',
        qrCodeUrl: null,
        accountNumber: null,
        accountName: null,
        bankName: null,
        amount: 120_000,
        currency: 'VND',
        expiresAt: '2026-12-02T12:00:00.000Z',
      },
      amount: 120_000,
      currency: 'VND',
      productType: 'CREATOR_PATH',
      creatorPathId: 'path-1',
    };
    callApiMock.mockResolvedValueOnce({
      success: true,
      code: 201,
      message: 'Order created',
      data: order,
      trace_id: 'order-trace',
    });

    await expect(createCreatorPathOrderAction('path/id', 'quote-1')).resolves.toEqual({
      success: true,
      code: 201,
      message: 'Order created',
      data: order,
      trace_id: 'order-trace',
    });
    expect(callApiMock).toHaveBeenCalledWith(
      '/payment/api/creator-paths/path%2Fid/orders',
      { method: 'POST', body: JSON.stringify({ quoteId: 'quote-1' }) },
      true,
    );
  });

  it('sanitizes a stale-quote conflict while retaining its validated refreshed quote', async () => {
    callApiMock.mockResolvedValueOnce({
      success: false,
      code: 409,
      message: 'Internal ownership conflict details',
      data: { quote },
      trace_id: 'stale-quote-trace',
    });

    const result = await createCreatorPathOrderAction('path-1', 'quote-old');

    expect(result).toEqual({
      success: false,
      code: 409,
      message: 'Báo giá lộ trình vừa thay đổi. Hãy xem lại báo giá mới trước khi tiếp tục.',
      data: { quote },
      trace_id: 'stale-quote-trace',
    });
  });

  it('drops malformed quote data from a conflict response', async () => {
    callApiMock.mockResolvedValueOnce({
      success: false,
      code: 409,
      message: 'Private backend detail',
      data: { quote: { pathId: 'path-1' } },
      trace_id: 'invalid-quote-trace',
    });

    const result = await createCreatorPathOrderAction('path-1', 'quote-old');

    expect(result).toEqual({
      success: false,
      code: 409,
      message: 'Báo giá lộ trình vừa thay đổi. Hãy xem lại báo giá mới trước khi tiếp tục.',
      data: null,
      trace_id: 'invalid-quote-trace',
    });
  });
});
