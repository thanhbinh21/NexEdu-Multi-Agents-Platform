import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const catalog = vi.hoisted(() => ({ fetchCreatorPathPurchaseCatalog: vi.fn() }));
const learning = vi.hoisted(() => ({ checkEnrollmentStatus: vi.fn() }));
const sepay = vi.hoisted(() => ({ loadSePayConfig: vi.fn(), buildSePayPaymentInfo: vi.fn() }));
const orderEvents = vi.hoisted(() => ({ appendOrderEvents: vi.fn(), lockOrderForEventAppend: vi.fn() }));
const runtimeSystemConfig = vi.hoisted(() => ({ readRuntimeSystemConfig: vi.fn() }));

vi.mock('../../src/lib/course-client.js', () => catalog);
vi.mock('../../src/lib/learning-client.js', () => learning);
vi.mock('../../src/lib/sepay.js', () => sepay);
vi.mock('../../src/lib/order-aggregate.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/lib/order-aggregate.js')>();
  return { ...actual, ...orderEvents };
});
vi.mock('@lms/nestjs-common', async (importOriginal) => ({
  ...await importOriginal<typeof import('@lms/nestjs-common')>(),
  readRuntimeSystemConfig: runtimeSystemConfig.readRuntimeSystemConfig,
}));
vi.mock('../../src/lib/outbox.js', () => ({
  enqueueCreatorPathOrderRefundedOutbox: vi.fn(),
  enqueuePaymentRefundedOutbox: vi.fn(),
}));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));

const { OrderController } = await import('../../src/order/order.controller.js');

const pathId = '11111111-1111-4111-8111-111111111111';
const quoteId = '22222222-2222-4222-8222-222222222222';
const contentIds = [
  '33333333-3333-4333-8333-333333333333',
  '44444444-4444-4444-8444-444444444444',
  '55555555-5555-4555-8555-555555555555',
];
const versionIds = [
  '66666666-6666-4666-8666-666666666666',
  '77777777-7777-4777-8777-777777777777',
  '88888888-8888-4888-8888-888888888888',
];

function createResponse() {
  const response: any = { locals: { userId: 'learner-1' }, status: vi.fn(), json: vi.fn() };
  response.status.mockReturnValue(response);
  response.json.mockImplementation((body: unknown) => body);
  return response;
}

describe('Creator Path server-priced checkout', () => {
  let controller: InstanceType<typeof OrderController>;
  let prisma: any;
  let tx: any;
  let quote: any;
  let orderCreate: ReturnType<typeof vi.fn>;
  let quoteCreate: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();
    runtimeSystemConfig.readRuntimeSystemConfig.mockResolvedValue({
      value: true,
      provenance: 'OWNER_DB',
      updatedAt: null,
      updatedBy: null,
    });
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED', 'true');
    vi.stubEnv('PAYMENT_CREATOR_PATH_PURCHASE_ENABLED', 'true');
    const now = new Date(Date.now() + 60_000);
    const contents = [
      { contentId: contentIds[0], courseVersionId: versionIds[0], title: 'Paid Content', slug: 'paid-content', priceVnd: 200_000, available: true },
      { contentId: contentIds[1], courseVersionId: versionIds[1], title: 'Owned Content', slug: 'owned-content', priceVnd: 100_000, available: true },
      { contentId: contentIds[2], courseVersionId: versionIds[2], title: 'Free Content', slug: 'free-content', priceVnd: 0, available: true },
    ];
    catalog.fetchCreatorPathPurchaseCatalog.mockResolvedValue({ kind: 'FOUND', catalog: {
      pathId, pathSlug: 'creator-path-example', pathRevision: 7, pathFingerprint: 'published-fingerprint',
      creatorId: 'creator-1', title: 'Creator Path Example', pricingModel: 'PATH_FIXED', priceVnd: 200_000, trialContentId: contentIds[2], contents,
    } });
    learning.checkEnrollmentStatus.mockImplementation(async (_userId: string, contentId: string) =>
      contentId === contentIds[1] ? 'ACTIVE' : 'NOT_ENROLLED');
    sepay.loadSePayConfig.mockReturnValue({ currency: 'VND' });
    sepay.buildSePayPaymentInfo.mockReturnValue({
      paymentCode: 'NEX-TEST', accountNumber: '0123456789', accountName: 'NexEdu', bankName: 'VPBank',
      amount: 200_000, currency: 'VND', qrCodeUrl: 'https://example.test/qr',
    });
    orderEvents.appendOrderEvents.mockResolvedValue(undefined);

    const commercialPolicy = {
      id: 'policy-1', version: 'policy.v1', revenueSharePct: 0.7, platformFeePct: 0.3,
      currency: 'VND', effectiveFrom: new Date('2026-01-01T00:00:00.000Z'),
    };
    quoteCreate = vi.fn(async ({ data }: any) => {
      quote = { id: quoteId, ...data, amount: { toNumber: () => data.amount }, orderId: null };
      return { id: quoteId };
    });
    orderCreate = vi.fn(async ({ data }: any) => ({
      ...data,
      amount: { toNumber: () => data.amount },
      lines: data.lines.create.map((line: any, index: number) => ({ ...line, lineId: contentIds[index] })),
      createdAt: new Date(), expiresAt: data.expiresAt, updatedAt: new Date(),
    }));
    tx = {
      $executeRaw: vi.fn(),
      creatorPathPurchaseQuote: {
        findUnique: vi.fn(async () => quote),
        update: vi.fn(async ({ data }: any) => { quote = { ...quote, ...data }; return quote; }),
      },
      orderLine: { findMany: vi.fn().mockResolvedValue([]), findFirst: vi.fn().mockResolvedValue(null) },
      order: {
        findFirst: vi.fn().mockResolvedValue(null),
        findUnique: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
        create: orderCreate,
      },
      commercialPolicy: { findFirst: vi.fn().mockResolvedValue(commercialPolicy), create: vi.fn() },
    };
    prisma = {
      creatorPathPurchaseQuote: { create: quoteCreate, findUnique: vi.fn(async () => quote) },
      orderLine: { findMany: vi.fn().mockResolvedValue([]) },
      order: { findUnique: vi.fn().mockResolvedValue(null), findMany: vi.fn().mockResolvedValue([]) },
      $transaction: vi.fn(async (callback: (client: any) => unknown) => callback(tx)),
    };
    controller = new OrderController(prisma);
  });

  afterEach(() => vi.unstubAllEnvs());

  it('quotes a 12-content path without exhausting the Learning connection limit', async () => {
    const lookup = await catalog.fetchCreatorPathPurchaseCatalog();
    lookup.catalog.contents = Array.from({ length: 12 }, (_, index) => ({
      ...lookup.catalog.contents[0], contentId: `content-${index}`,
    }));
    let active = 0;
    learning.checkEnrollmentStatus.mockImplementation(async () => {
      active++;
      const admitted = active <= 8;
      await new Promise(resolve => setTimeout(resolve, 1));
      active--;
      return admitted ? 'NOT_ENROLLED' : 'UNAVAILABLE';
    });
    const response = createResponse();

    await controller.quoteCreatorPath(pathId, { headers: {} } as any, response);

    expect(response.status).toHaveBeenCalledWith(200);
    expect(learning.checkEnrollmentStatus).toHaveBeenCalledTimes(12);
    expect(response.json.mock.calls[0][0].data.amount).toBe(lookup.catalog.priceVnd);
  });

  it('does not issue a quote when a Content ownership check is unavailable', async () => {
    learning.checkEnrollmentStatus.mockResolvedValueOnce('UNAVAILABLE');
    const response = createResponse();

    await controller.quoteCreatorPath(pathId, { headers: {} } as any, response);

    expect(response.status).toHaveBeenCalledWith(503);
    expect(quoteCreate).not.toHaveBeenCalled();
  });

  it('charges the fixed Path price without subtracting owned or trial Content', async () => {
    const quoteResponse = createResponse();
    await controller.quoteCreatorPath(pathId, { headers: { 'x-trace-id': 'trace-1' }, query: {} } as any, quoteResponse as any);
    const quoteDto = quoteResponse.json.mock.calls[0][0].data;

    expect(quoteDto).toMatchObject({
      quoteId,
      slug: 'creator-path-example',
      amount: 200_000,
      contents: [
        { contentId: contentIds[0], accessAtQuote: 'NEW', chargedAmountVnd: 0 },
        { contentId: contentIds[1], accessAtQuote: 'ALREADY_OWNED', chargedAmountVnd: 0 },
        { contentId: contentIds[2], accessAtQuote: 'NEW', chargedAmountVnd: 0 },
      ],
    });

    const orderResponse = createResponse();
    await controller.createCreatorPathOrder(pathId, {
      headers: { 'x-trace-id': 'trace-1' }, body: { quoteId, amount: 1 },
    } as any, orderResponse as any);

    const responseBody = orderResponse.json.mock.calls[0][0];
    expect(responseBody).toMatchObject({ success: true, code: 201, data: { productType: 'CREATOR_PATH', amount: 200_000 } });
    expect(orderCreate).toHaveBeenCalledOnce();
    expect(orderCreate.mock.calls[0][0].data).toMatchObject({
      productType: 'CREATOR_PATH',
      courseId: null,
      creatorPathId: pathId,
      amount: 200_000,
      lines: { create: [
        { contentId: contentIds[0], chargedAmount: 0, accessAtQuote: 'NEW' },
        { contentId: contentIds[1], chargedAmount: 0, accessAtQuote: 'ALREADY_OWNED' },
        { contentId: contentIds[2], chargedAmount: 0, accessAtQuote: 'NEW' },
      ] },
    });
  });

  it('quotes all 12 Content entries in manifest order within ownership lookup capacity', async () => {
    const expectedContentIds = Array.from({ length: 12 }, (_, index) =>
      `90000000-0000-4000-8000-${String(index + 1).padStart(12, '0')}`);
    const ownedContentIds = new Set([expectedContentIds[1], expectedContentIds[10]]);
    catalog.fetchCreatorPathPurchaseCatalog.mockResolvedValueOnce({ kind: 'FOUND', catalog: {
      pathId, pathSlug: 'creator-path-example', pathRevision: 7, pathFingerprint: 'published-fingerprint',
      creatorId: 'creator-1', title: 'Creator Path Example', pricingModel: 'PATH_FIXED', priceVnd: 1_000, trialContentId: expectedContentIds[0], contents: expectedContentIds.map((contentId, index) => ({
        contentId,
        courseVersionId: versionIds[index % versionIds.length],
        title: `Content ${index + 1}`,
        slug: `content-${index + 1}`,
        priceVnd: 100,
        available: true,
      })),
    } });

    let activeLookups = 0;
    let peakLookups = 0;
    learning.checkEnrollmentStatus.mockImplementation(async (_userId: string, contentId: string) => {
      if (activeLookups >= 8) return 'UNAVAILABLE';
      activeLookups += 1;
      peakLookups = Math.max(peakLookups, activeLookups);
      try {
        await new Promise((resolve) => setTimeout(resolve, 0));
        return ownedContentIds.has(contentId) ? 'ACTIVE' : 'NOT_ENROLLED';
      } finally {
        activeLookups -= 1;
      }
    });

    const response = createResponse();
    await controller.quoteCreatorPath(pathId, { headers: { 'x-trace-id': 'trace-many-contents' }, query: {} } as any, response as any);

    expect(response.status).toHaveBeenCalledWith(200);
    const quoteDto = response.json.mock.calls[0][0].data;
    expect(quoteDto.contents.map((content: { contentId: string }) => content.contentId)).toEqual(expectedContentIds);
    expect(quoteDto.contents).toHaveLength(12);
    expect(quoteDto.contents.map((content: { accessAtQuote: string }) => content.accessAtQuote)).toEqual(
      expectedContentIds.map((contentId) => ownedContentIds.has(contentId) ? 'ALREADY_OWNED' : 'NEW'),
    );
    expect(quoteDto.amount).toBe(1_000);
    expect(learning.checkEnrollmentStatus).toHaveBeenCalledTimes(12);
    expect(peakLookups).toBeLessThanOrEqual(8);
  });

  it('preserves an issued quote without creating an order during Catalog unavailability and recovers once it returns', async () => {
    await controller.quoteCreatorPath(pathId, { headers: { 'x-trace-id': 'trace-catalog-recovery' }, query: {} } as any, createResponse() as any);
    catalog.fetchCreatorPathPurchaseCatalog.mockResolvedValueOnce({ kind: 'UNAVAILABLE' });
    const unavailable = createResponse();

    await controller.createCreatorPathOrder(pathId, {
      headers: { 'x-trace-id': 'trace-catalog-recovery' }, body: { quoteId },
    } as any, unavailable as any);

    expect(unavailable.status).toHaveBeenCalledWith(503);
    expect(orderCreate).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(quote.orderId).toBeNull();

    const recovered = createResponse();
    await controller.createCreatorPathOrder(pathId, {
      headers: { 'x-trace-id': 'trace-catalog-recovery' }, body: { quoteId },
    } as any, recovered as any);

    expect(recovered.status).toHaveBeenCalledWith(201);
    expect(recovered.json.mock.calls[0][0]).toMatchObject({ success: true, data: { amount: 200_000 } });
    expect(orderCreate).toHaveBeenCalledOnce();
  });

  it('blocks new paid Path quotes when the purchase flag is off but still allows free Path quotes', async () => {
    vi.stubEnv('PAYMENT_CREATOR_PATH_PURCHASE_ENABLED', 'false');
    const paidResponse = createResponse();
    await controller.quoteCreatorPath(pathId, { headers: { 'x-trace-id': 'trace-purchase-off' }, query: {} } as any, paidResponse as any);

    expect(paidResponse.status).toHaveBeenCalledWith(503);
    expect(paidResponse.json.mock.calls[0][0]).toMatchObject({
      success: false,
      message: 'Thanh toán hiện chưa khả dụng. Hãy thử lại sau.',
    });
    expect(quoteCreate).not.toHaveBeenCalled();

    catalog.fetchCreatorPathPurchaseCatalog.mockResolvedValueOnce({ kind: 'FOUND', catalog: {
      pathId, pathSlug: 'free-creator-path', pathRevision: 7, pathFingerprint: 'free-fingerprint',
      creatorId: 'creator-1', title: 'Free Creator Path', pricingModel: 'PATH_FIXED', priceVnd: 0, trialContentId: contentIds[0], contents: [
        { contentId: contentIds[0], courseVersionId: versionIds[0], title: 'Free Content', slug: 'free-content', priceVnd: 0, available: true },
      ],
    } });
    const freeResponse = createResponse();
    await controller.quoteCreatorPath(pathId, { headers: { 'x-trace-id': 'trace-free-purchase-off' }, query: {} } as any, freeResponse as any);

    expect(freeResponse.status).toHaveBeenCalledWith(200);
    expect(freeResponse.json.mock.calls[0][0].data).toMatchObject({ amount: 0, quoteId: null, requiresRegistration: true });
    expect(quoteCreate).not.toHaveBeenCalled();
  });

  it('blocks a previously issued paid quote from creating a new order after purchases are disabled', async () => {
    const quoteResponse = createResponse();
    await controller.quoteCreatorPath(pathId, { headers: { 'x-trace-id': 'trace-disable-after-quote' }, query: {} } as any, quoteResponse as any);
    vi.stubEnv('PAYMENT_CREATOR_PATH_PURCHASE_ENABLED', 'false');

    const orderResponse = createResponse();
    await controller.createCreatorPathOrder(pathId, {
      headers: { 'x-trace-id': 'trace-disable-after-quote' }, body: { quoteId },
    } as any, orderResponse as any);

    expect(orderResponse.status).toHaveBeenCalledWith(503);
    expect(orderCreate).not.toHaveBeenCalled();
  });

  it('returns a refreshed quote when published Path pricing changes after the quote was issued', async () => {
    const initialQuoteResponse = createResponse();
    await controller.quoteCreatorPath(pathId, { headers: { 'x-trace-id': 'trace-stale-quote' }, query: {} } as any, initialQuoteResponse as any);

    catalog.fetchCreatorPathPurchaseCatalog.mockResolvedValueOnce({ kind: 'FOUND', catalog: {
      pathId, pathSlug: 'creator-path-example', pathRevision: 8, pathFingerprint: 'revised-published-fingerprint',
      creatorId: 'creator-1', title: 'Creator Path Example', pricingModel: 'PATH_FIXED', priceVnd: 250_000, trialContentId: contentIds[2], contents: [
        { contentId: contentIds[0], courseVersionId: versionIds[0], title: 'Paid Content', slug: 'paid-content', priceVnd: 250_000, available: true },
        { contentId: contentIds[1], courseVersionId: versionIds[1], title: 'Owned Content', slug: 'owned-content', priceVnd: 100_000, available: true },
        { contentId: contentIds[2], courseVersionId: versionIds[2], title: 'Free Content', slug: 'free-content', priceVnd: 0, available: true },
      ],
    } });

    const response = createResponse();
    await controller.createCreatorPathOrder(pathId, {
      headers: { 'x-trace-id': 'trace-stale-quote' }, body: { quoteId },
    } as any, response as any);

    expect(response.status).toHaveBeenCalledWith(409);
    expect(response.json.mock.calls[0][0]).toMatchObject({
      success: false,
      message: 'Báo giá hoặc trạng thái lộ trình vừa thay đổi. Hãy xem lại mức giá mới trước khi tiếp tục.',
      data: { quote: { amount: 250_000, pathRevision: 8, pathFingerprint: 'revised-published-fingerprint' } },
    });
    expect(orderCreate).not.toHaveBeenCalled();
  });

  it('returns a refreshed quote when the issued quote has expired', async () => {
    const initialQuoteResponse = createResponse();
    await controller.quoteCreatorPath(pathId, { headers: { 'x-trace-id': 'trace-expired-quote' }, query: {} } as any, initialQuoteResponse as any);
    quote.expiresAt = new Date(Date.now() - 1_000);

    const response = createResponse();
    await controller.createCreatorPathOrder(pathId, {
      headers: { 'x-trace-id': 'trace-expired-quote' }, body: { quoteId },
    } as any, response as any);

    expect(response.status).toHaveBeenCalledWith(409);
    expect(response.json.mock.calls[0][0]).toMatchObject({
      success: false,
      message: 'Báo giá hoặc trạng thái lộ trình vừa thay đổi. Hãy xem lại mức giá mới trước khi tiếp tục.',
      data: { quote: { amount: 200_000, expiresAt: expect.any(String) } },
    });
    expect(Date.parse(response.json.mock.calls[0][0].data.quote.expiresAt)).toBeGreaterThan(Date.now());
    expect(orderCreate).not.toHaveBeenCalled();
  });

  it('returns the same usable pending Path order when its quote is retried', async () => {
    const quoteResponse = createResponse();
    await controller.quoteCreatorPath(pathId, { headers: { 'x-trace-id': 'trace-pending-retry' }, query: {} } as any, quoteResponse as any);
    let pendingOrder: any;
    orderCreate.mockImplementation(async ({ data }: any) => {
      pendingOrder = {
        ...data,
        amount: { toNumber: () => data.amount },
        lines: data.lines.create.map((line: any, index: number) => ({ ...line, lineId: contentIds[index] })),
        createdAt: new Date(), expiresAt: data.expiresAt, updatedAt: new Date(),
      };
      return pendingOrder;
    });
    prisma.order.findUnique.mockImplementation(async () => pendingOrder);

    const firstResponse = createResponse();
    await controller.createCreatorPathOrder(pathId, {
      headers: { 'x-trace-id': 'trace-pending-retry' }, body: { quoteId },
    } as any, firstResponse as any);
    const firstOrder = firstResponse.json.mock.calls[0][0].data;
    vi.stubEnv('PAYMENT_CREATOR_PATH_PURCHASE_ENABLED', 'false');

    const retryResponse = createResponse();
    await controller.createCreatorPathOrder(pathId, {
      headers: { 'x-trace-id': 'trace-pending-retry' }, body: { quoteId },
    } as any, retryResponse as any);

    expect(retryResponse.status).toHaveBeenCalledWith(200);
    expect(retryResponse.json.mock.calls[0][0]).toMatchObject({
      success: true,
      message: 'Đơn lộ trình Creator đã sẵn sàng thanh toán.',
      data: { orderId: firstOrder.orderId, amount: 200_000, productType: 'CREATOR_PATH' },
    });
    expect(orderCreate).toHaveBeenCalledOnce();
  });

  it('keeps Creator Path checkout unavailable when SePay is disabled by owner config', async () => {
    runtimeSystemConfig.readRuntimeSystemConfig.mockResolvedValueOnce({
      value: false,
      provenance: 'OWNER_DB',
      updatedAt: null,
      updatedBy: 'admin-1',
    });
    const res = createResponse();

    await controller.createCreatorPathOrder(pathId, {
      headers: { 'x-trace-id': 'trace-path-sepay-disabled' },
      body: { quoteId },
    } as any, res as any);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      success: false,
      code: 503,
      message: 'Thanh toán có phí hiện chưa khả dụng. Hãy thử lại sau.',
      data: null,
      trace_id: 'trace-path-sepay-disabled',
    }));
    expect(JSON.stringify(res.json.mock.calls[0]?.[0])).not.toContain('SePay');
    expect(JSON.stringify(res.json.mock.calls[0]?.[0])).not.toContain('cấu hình');
    expect(prisma.creatorPathPurchaseQuote.findUnique).not.toHaveBeenCalled();
    expect(orderCreate).not.toHaveBeenCalled();
  });

  it('allows a fixed Path purchase independently of another Path pending on shared Content', async () => {
    await controller.quoteCreatorPath(pathId, { headers: { 'x-trace-id': 'trace-1' }, query: {} } as any, createResponse() as any);
    tx.orderLine.findFirst.mockResolvedValue({ orderId: 'pending-path-order' });

    const response = createResponse();
    await controller.createCreatorPathOrder(pathId, {
      headers: { 'x-trace-id': 'trace-2' }, body: { quoteId },
    } as any, response as any);

    expect(response.status).toHaveBeenCalledWith(201);
    expect(orderCreate).toHaveBeenCalledOnce();
  });

  it('keeps the fixed price even when an individual Content purchase is already completed', async () => {
    prisma.order.findMany.mockImplementation(async ({ where }: any) => where.productType === 'COURSE' ? [{ courseId: contentIds[0] }] : []);
    const response = createResponse();
    await controller.quoteCreatorPath(pathId, { headers: { 'x-trace-id': 'trace-course-owned' }, query: {} } as any, response as any);

    const quoteDto = response.json.mock.calls[0][0].data;
    expect(quoteDto.amount).toBe(200_000);
    expect(quoteDto.contents).toEqual(expect.arrayContaining([
      expect.objectContaining({
        contentId: contentIds[0],
        accessAtQuote: 'ALREADY_OWNED',
        chargedAmountVnd: 0,
      }),
    ]));
  });

  it('rejects another payment if the same Path was bought during checkout', async () => {
    await controller.quoteCreatorPath(pathId, { headers: { 'x-trace-id': 'trace-1' }, query: {} } as any, createResponse() as any);
    tx.order.findFirst
      .mockResolvedValueOnce({ id: 'completed-same-path' });

    const response = createResponse();
    await controller.createCreatorPathOrder(pathId, {
      headers: { 'x-trace-id': 'trace-2' }, body: { quoteId },
    } as any, response as any);

    expect(response.status).toHaveBeenCalledWith(409);
    expect(response.json.mock.calls[0][0]).toMatchObject({
      success: false,
      message: 'Quyền sở hữu lộ trình vừa thay đổi. Hãy xem lại báo giá mới trước khi tiếp tục.',
    });
    expect(orderCreate).not.toHaveBeenCalled();
  });
  it('keeps the full fixed price when every individual Content is already accessible', async () => {
    learning.checkEnrollmentStatus.mockResolvedValue('ACTIVE');
    const response = createResponse();
    await controller.quoteCreatorPath(pathId, { headers: {}, query: {} } as any, response as any);
    expect(response.json.mock.calls[0][0].data.amount).toBe(200_000);
  });

  it('does not issue another paid quote for the same completed Path', async () => {
    prisma.order.findMany.mockImplementation(async ({ where }: any) => where.creatorPathId === pathId ? [{ id: 'completed-path' }] : []);
    const response = createResponse();
    await controller.quoteCreatorPath(pathId, { headers: {}, query: {} } as any, response as any);
    expect(response.json.mock.calls[0][0].data.amount).toBe(0);
    expect(quoteCreate).not.toHaveBeenCalled();
  });

});
