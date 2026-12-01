import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const catalog = vi.hoisted(() => ({ fetchCreatorPathPurchaseCatalog: vi.fn() }));
const sepay = vi.hoisted(() => ({ loadSePayConfig: vi.fn(), buildSePayPaymentInfo: vi.fn() }));
const runtimeSystemConfig = vi.hoisted(() => ({ readRuntimeSystemConfig: vi.fn() }));
vi.mock('../../src/lib/course-client.js', () => catalog);
vi.mock('../../src/lib/sepay.js', () => sepay);
vi.mock('../../src/lib/learning-client.js', () => ({ checkEnrollmentStatus: vi.fn() }));
vi.mock('../../src/lib/order-aggregate.js', async (importOriginal) => importOriginal());
vi.mock('../../src/lib/outbox.js', () => ({ enqueueCreatorPathOrderRefundedOutbox: vi.fn(), enqueuePaymentRefundedOutbox: vi.fn() }));
vi.mock('@lms/nestjs-common', async (importOriginal) => ({
  ...await importOriginal<typeof import('@lms/nestjs-common')>(),
  readRuntimeSystemConfig: runtimeSystemConfig.readRuntimeSystemConfig,
}));
vi.mock('@lms/logger', () => ({ logger: { info: vi.fn(), error: vi.fn(), warn: vi.fn() } }));

const { OrderController } = await import('../../src/order/order.controller.js');
const pathId = '11111111-1111-4111-8111-111111111111';
const quoteId = '22222222-2222-4222-8222-222222222222';

function response() {
  const res: any = { locals: { userId: 'learner-1' }, status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  res.json.mockImplementation((body: unknown) => body);
  return res;
}

describe('retired Creator Path checkout', () => {
  let prisma: any;
  let controller: InstanceType<typeof OrderController>;

  beforeEach(() => {
    vi.clearAllMocks();
    runtimeSystemConfig.readRuntimeSystemConfig.mockResolvedValue({ value: false, provenance: 'OWNER_DB', updatedAt: null, updatedBy: null });
    sepay.loadSePayConfig.mockReturnValue({ currency: 'VND' });
    sepay.buildSePayPaymentInfo.mockReturnValue({ paymentCode: 'legacy-code', amount: 200_000, currency: 'VND' });
    prisma = {
      creatorPathPurchaseQuote: { findUnique: vi.fn() },
      order: { findUnique: vi.fn() },
    };
    controller = new OrderController(prisma);
  });

  afterEach(() => vi.unstubAllEnvs());

  it('does not issue a new Path quote', async () => {
    const res = response();
    await controller.quoteCreatorPath(pathId, { headers: { 'x-trace-id': 'trace-path-retired' } } as any, res);

    expect(res.status).toHaveBeenCalledWith(410);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ success: false, code: 410, data: null, trace_id: 'trace-path-retired' }));
    expect(catalog.fetchCreatorPathPurchaseCatalog).not.toHaveBeenCalled();
  });

  it('does not turn an unconsumed legacy quote into a new Path order', async () => {
    prisma.creatorPathPurchaseQuote.findUnique.mockResolvedValue({ id: quoteId, pathId, userId: 'learner-1', orderId: null });
    const res = response();
    await controller.createCreatorPathOrder(pathId, { headers: {}, body: { quoteId } } as any, res);

    expect(res.status).toHaveBeenCalledWith(410);
    expect(prisma.order.findUnique).not.toHaveBeenCalled();
    expect(sepay.buildSePayPaymentInfo).not.toHaveBeenCalled();
  });

  it('returns the same usable pending order when new checkout is disabled', async () => {
    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('PAYMENT_DEVELOPMENT_CHECKOUT_ENABLED', 'false');
    prisma.creatorPathPurchaseQuote.findUnique.mockResolvedValue({ id: quoteId, pathId, userId: 'learner-1', orderId: 'legacy-order' });
    prisma.order.findUnique.mockResolvedValue({
      id: 'legacy-order', userId: 'learner-1', productType: 'CREATOR_PATH', creatorPathId: pathId,
      amount: 200_000, currency: 'VND', status: 'PENDING', paymentMethod: 'SEPAY', paymentCode: 'legacy-code',
      paymentQrUrl: null, expiresAt: new Date(Date.now() + 60_000),
    });
    const res = response();
    await controller.createCreatorPathOrder(pathId, { headers: {}, body: { quoteId } } as any, res);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(res.json.mock.calls[0][0].data).toMatchObject({ orderId: 'legacy-order', productType: 'CREATOR_PATH' });
    expect(sepay.buildSePayPaymentInfo).toHaveBeenCalledOnce();
    expect(runtimeSystemConfig.readRuntimeSystemConfig).not.toHaveBeenCalled();
  });
});
