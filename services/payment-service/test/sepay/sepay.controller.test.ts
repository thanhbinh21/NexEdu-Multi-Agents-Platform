import { createHmac } from 'node:crypto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SePayController } from '../../src/sepay/sepay.controller.js';

const outboxMock = vi.hoisted(() => ({
  enqueuePaymentCompletedOutbox: vi.fn(),
  enqueueCreatorPathOrderCompletedOutbox: vi.fn(),
}));
const sepayConfigMock = vi.hoisted(() => ({ loadSePayConfig: vi.fn(() => ({
  webhookSecret: 'test-webhook-secret', accountNumber: '0123456789', currency: 'VND', webhookMode: 'test',
})) }));
const orderEventsMock = vi.hoisted(() => ({
  appendOrderEvents: vi.fn(),
  lockOrderForEventAppend: vi.fn(),
}));
const earningMock = vi.hoisted(() => ({ createInstructorEarningForCompletedOrder: vi.fn() }));

vi.mock('../../src/lib/outbox.js', () => outboxMock);
vi.mock('../../src/lib/sepay.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/lib/sepay.js')>();
  return { ...actual, ...sepayConfigMock };
});
vi.mock('../../src/lib/order-aggregate.js', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../src/lib/order-aggregate.js')>();
  return { ...actual, ...orderEventsMock };
});
vi.mock('../../src/lib/earnings-service.js', () => earningMock);
vi.mock('@lms/logger', () => ({
  logger: { info: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));

function decimal(value: number) {
  return { toNumber: () => value };
}

function order(status = 'PENDING', expiresAt = new Date(Date.now() + 15 * 60_000)) {
  return {
    id: 'order-1',
    userId: 'user-1',
    productType: 'COURSE',
    creatorPathId: null,
    courseId: 'course-1',
    productTitle: 'Course',
    purchaseManifest: null,
    courseVersionId: '33333333-3333-4333-8333-333333333333',
    instructorId: 'instructor-1',
    courseTitle: 'Course',
    amount: decimal(250_000),
    revenueSharePct: decimal(0.7),
    platformFeePct: decimal(0.3),
    currency: 'VND',
    status,
    paymentMethod: 'SEPAY',
    paymentCode: 'NEXEDU-ORDER-1',
    paymentQrUrl: 'https://vietqr.app/img?amount=250000',
    providerTransactionId: null,
    paidAt: null,
    expiresAt,
    traceId: null,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    updatedAt: new Date('2026-01-01T00:00:00.000Z'),
  };
}

const webhook = {
  transactionId: 'sepay-transaction-1',
  accountNumber: '0123456789',
  orderCode: 'NEXEDU-ORDER-1',
  amount: 250_000,
  transactionDate: '2026-08-20 12:00:00',
  referenceCode: 'FT24012345678',
  raw: { id: 'sepay-transaction-1' },
};

describe('SePayController payment completion contract', () => {
  let tx: {
    $executeRaw: ReturnType<typeof vi.fn>;
    $queryRaw: ReturnType<typeof vi.fn>;
    order: { findUnique: ReturnType<typeof vi.fn>; findFirst: ReturnType<typeof vi.fn>; findMany: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
    orderEvent: { findFirst: ReturnType<typeof vi.fn>; create: ReturnType<typeof vi.fn> };
    orderEvent: { findFirst: ReturnType<typeof vi.fn> };
    paymentWebhookAudit: { create: ReturnType<typeof vi.fn> };
    paymentProviderTransaction: { createMany: ReturnType<typeof vi.fn>; findUnique: ReturnType<typeof vi.fn> };
    paymentReconciliationItem: { upsert: ReturnType<typeof vi.fn> };
  };
  let prismaMock: { $transaction: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    vi.clearAllMocks();
    sepayConfigMock.loadSePayConfig.mockImplementation(() => ({
      webhookSecret: 'test-webhook-secret', accountNumber: '0123456789', currency: 'VND', webhookMode: 'test',
    }));
    tx = {
      $executeRaw: vi.fn(),
      $queryRaw: vi.fn().mockResolvedValue([]),
      order: {
        findUnique: vi.fn().mockResolvedValue(order()),
        findFirst: vi.fn().mockResolvedValue(null),
        findMany: vi.fn().mockResolvedValue([]),
        update: vi.fn().mockResolvedValue({ ...order('COMPLETED'), paidAt: new Date('2026-08-20T12:00:00.000Z') }),
      },
      orderEvent: { findFirst: vi.fn().mockResolvedValue(null), create: vi.fn().mockResolvedValue(undefined) },
      paymentWebhookAudit: { create: vi.fn().mockResolvedValue({ id: 'webhook-audit-1' }) },
      paymentProviderTransaction: { createMany: vi.fn().mockResolvedValue({ count: 1 }), findUnique: vi.fn().mockResolvedValue(null) },
      paymentReconciliationItem: { upsert: vi.fn().mockResolvedValue({ id: 'reconciliation-1' }) },
    };
    prismaMock = { $transaction: vi.fn(async (callback) => callback(tx)) };
    outboxMock.enqueuePaymentCompletedOutbox.mockResolvedValue({ id: 'outbox-1', created: true });
    outboxMock.enqueueCreatorPathOrderCompletedOutbox.mockResolvedValue({ id: 'outbox-path-1', created: true });
    earningMock.createInstructorEarningForCompletedOrder.mockResolvedValue({ id: 'earning-1', status: 'AVAILABLE' });
  });

  it('returns a safe retryable response when webhook configuration is unavailable', async () => {
    sepayConfigMock.loadSePayConfig.mockImplementation(() => {
      throw new Error('SEPAY_TEST_WEBHOOK_SECRET is required');
    });
    const controller = new SePayController(prismaMock as never);
    const req = { body: Buffer.from('{}'), headers: {}, header: () => undefined };
    const json = vi.fn();
    const res = { status: vi.fn(() => ({ json })) };

    await controller.handleWebhook(req as never, res as never);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({
      success: false,
      code: 503,
      message: 'Chưa thể xác nhận thanh toán lúc này. Hệ thống sẽ thử xử lý lại.',
    }));
    expect(JSON.stringify(json.mock.calls)).not.toContain('SEPAY_TEST_WEBHOOK_SECRET');
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });

  it('uses SePay’s minimal success acknowledgement for a signed unmatched transaction', async () => {
    const timestamp = String(Math.floor(Date.now() / 1_000));
    const rawBody = JSON.stringify({
      id: 12345, accountNumber: '9999999999', code: 'NEXAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      transferType: 'in', transferAmount: 250_000,
    });
    const signature = `sha256=${createHmac('sha256', 'test-webhook-secret')
      .update(`${timestamp}.${rawBody}`).digest('hex')}`;
    const create = vi.fn().mockResolvedValue({ id: 'audit-1' });
    const localTx = {
      paymentWebhookAudit: { create },
      paymentReconciliationItem: { upsert: vi.fn().mockResolvedValue({ id: 'reconciliation-1' }) },
    };
    const controller = new SePayController({
      $transaction: vi.fn(async (cb: (client: typeof localTx) => Promise<unknown>) => cb(localTx)),
      paymentWebhookAudit: { create },
      paymentReconciliationItem: localTx.paymentReconciliationItem,
    } as never);
    const req = {
      body: Buffer.from(rawBody), headers: {},
      header: (name: string) => ({ 'x-sepay-timestamp': timestamp, 'x-sepay-signature': signature }[name]),
    };
    const json = vi.fn();
    const res = { status: vi.fn(() => ({ json })) };

    await controller.handleWebhook(req as never, res as never);

    expect(res.status).toHaveBeenCalledWith(200);
    expect(json).toHaveBeenCalledWith({ success: true });
  });

  it('records only safe metadata when callback authentication fails', async () => {
    const create = vi.fn().mockResolvedValue({ id: 'audit-1' });
    const controller = new SePayController({ paymentWebhookAudit: { create } } as never);
    const rawBody = '{"id":12345,"content":"private transfer memo"}';
    const req = { body: Buffer.from(rawBody), headers: {}, header: () => undefined };
    const json = vi.fn();
    const res = { status: vi.fn(() => ({ json })) };

    await controller.handleWebhook(req as never, res as never);

    expect(create).toHaveBeenCalledWith({ data: expect.objectContaining({
      outcome: 'SIGNATURE_INVALID',
      payload: expect.objectContaining({ signaturePresent: false, timestampPresent: false }),
    }) });
    expect(JSON.stringify(create.mock.calls)).not.toContain('private transfer memo');
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ success: false, code: 401 }));
  });

  it('never completes or enqueues when SePay amount differs from the immutable order amount', async () => {
    const controller = new SePayController(prismaMock as never);

    const outcome = await controller.completePaidOrderFromSePay({
      order: order() as never,
      webhook: { ...webhook, amount: 1 },
      traceId: 'trace-sepay-amount',
    });

    expect(outcome).toEqual({ status: 'AMOUNT_INVALID' });
    expect(tx.order.update).not.toHaveBeenCalled();
    expect(outboxMock.enqueuePaymentCompletedOutbox).not.toHaveBeenCalled();
  });

  it('is idempotent when a replay arrives after order completion', async () => {
    tx.order.findUnique.mockResolvedValue(order('COMPLETED'));
    tx.paymentProviderTransaction.findUnique.mockResolvedValue({ orderId: 'order-1', amount: decimal(webhook.amount), accountNumber: webhook.accountNumber });
    const controller = new SePayController(prismaMock as never);

    const outcome = await controller.completePaidOrderFromSePay({
      order: order('COMPLETED') as never,
      webhook,
      traceId: 'trace-sepay-replay',
    });

    expect(outcome).toEqual({ status: 'ALREADY_CONFIRMED' });
    expect(tx.order.update).not.toHaveBeenCalled();
    expect(outboxMock.enqueuePaymentCompletedOutbox).not.toHaveBeenCalled();
    expect(tx.paymentReconciliationItem.upsert).not.toHaveBeenCalled();
  });

  it('keeps a second incoming transaction on a completed order in reconciliation', async () => {
    tx.order.findUnique.mockResolvedValue(order('COMPLETED'));
    const outcome = await new SePayController(prismaMock as never).completePaidOrderFromSePay({
      order: order('COMPLETED') as never, webhook: { ...webhook, transactionId: 'second-transfer' }, traceId: 'second-transfer',
    });
    expect(outcome).toEqual({ status: 'ALREADY_CONFIRMED' });
    expect(tx.paymentReconciliationItem.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ providerTransactionId: 'second-transfer', reason: 'DUPLICATE_PROVIDER_TRANSACTION' }),
    }));
    expect(tx.order.update).not.toHaveBeenCalled();
    expect(outboxMock.enqueuePaymentCompletedOutbox).not.toHaveBeenCalled();
  });

  it('does not dismiss changed amount under an existing receipt ID as a normal retry', async () => {
    tx.order.findUnique.mockResolvedValue(order('COMPLETED'));
    tx.paymentProviderTransaction.findUnique.mockResolvedValue({ orderId: 'order-1', amount: decimal(1), accountNumber: webhook.accountNumber });
    await new SePayController(prismaMock as never).completePaidOrderFromSePay({ order: order('COMPLETED') as never, webhook, traceId: 'receipt-drift' });
    expect(tx.paymentReconciliationItem.upsert).toHaveBeenCalled();
    expect(tx.order.update).not.toHaveBeenCalled();
  });

  it('does not grant access when a valid late callback targets an expired order', async () => {
    const expiredOrder = order('EXPIRED', new Date('2026-11-30T00:00:00Z'));
    tx.order.findUnique.mockResolvedValue(expiredOrder);
    const controller = new SePayController(prismaMock as never);

    const outcome = await controller.completePaidOrderFromSePay({
      order: expiredOrder as never,
      webhook: { ...webhook, transactionDate: '2026-12-01 12:00:00' },
      traceId: 'trace-sepay-expired-late-callback',
    });

    expect(outcome).toEqual({ status: 'IGNORED_STATUS', orderStatus: 'EXPIRED' });
    expect(tx.paymentWebhookAudit.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({
        outcome: 'IGNORED_ORDER_STATUS',
        note: 'EXPIRED',
      }),
    }));
    expect(tx.paymentProviderTransaction.createMany).not.toHaveBeenCalled();
    expect(tx.order.update).not.toHaveBeenCalled();
    expect(outboxMock.enqueuePaymentCompletedOutbox).not.toHaveBeenCalled();
  });

  it('expires a pending order before ignoring a valid callback received after its payment URL expired', async () => {
    const expiredOrder = order('PENDING', new Date('2026-11-30T00:00:00Z'));
    tx.order.findUnique.mockResolvedValue(expiredOrder);
    const controller = new SePayController(prismaMock as never);

    const outcome = await controller.completePaidOrderFromSePay({
      order: expiredOrder as never,
      webhook: { ...webhook, transactionDate: '2026-12-01 12:00:00' },
      traceId: 'trace-sepay-callback-after-expiry',
    });

    expect(outcome).toEqual({ status: 'IGNORED_STATUS', orderStatus: 'EXPIRED' });
    expect(orderEventsMock.appendOrderEvents).toHaveBeenCalledWith(tx, 'order-1', [
      expect.objectContaining({
        eventType: 'ORDER_EXPIRED',
        payload: expect.objectContaining({ orderId: 'order-1', reason: 'payment_url_expired' }),
        metadata: { traceId: 'trace-sepay-callback-after-expiry', source: 'payment-service' },
      }),
    ]);
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: 'order-1' },
      data: expect.objectContaining({ status: 'EXPIRED' }),
    });
    expect(tx.paymentWebhookAudit.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ outcome: 'IGNORED_ORDER_STATUS', note: 'EXPIRED' }),
    }));
    expect(tx.paymentProviderTransaction.createMany).not.toHaveBeenCalled();
    expect(outboxMock.enqueuePaymentCompletedOutbox).not.toHaveBeenCalled();
  });

  it('completes a delayed signed callback when the bank transfer occurred during the order window', async () => {
    const createdAt = new Date('2026-10-31T09:50:52.185Z');
    const expiresAt = new Date('2026-10-31T10:05:51.039Z');
    const delayedOrder = { ...order('EXPIRED', expiresAt), createdAt };
    tx.order.findUnique.mockResolvedValue(delayedOrder);
    const controller = new SePayController(prismaMock as never);

    const outcome = await controller.completePaidOrderFromSePay({
      order: delayedOrder as never,
      webhook: { ...webhook, transactionDate: '2026-10-31 16:51:25' },
      traceId: 'trace-sepay-delayed-paid-in-window',
    });

    expect(outcome.status).toBe('CONFIRM_SUCCESS');
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: 'order-1' },
      data: expect.objectContaining({
        status: 'COMPLETED',
        paidAt: new Date('2026-10-31T09:51:25.000Z'),
      }),
    });
  });

  it('keeps a second paid Course order in manual review without creating another earning', async () => {
    const createdAt = new Date('2026-08-20T04:50:00.000Z');
    const expiresAt = new Date('2026-08-20T05:15:00.000Z');
    const expiredOrder = { ...order('EXPIRED', expiresAt), createdAt };
    tx.order.findUnique.mockResolvedValue(expiredOrder);
    tx.order.findFirst.mockResolvedValue({ id: 'order-2' });

    const outcome = await new SePayController(prismaMock as never).completePaidOrderFromSePay({
      order: expiredOrder as never,
      webhook,
      traceId: 'trace-sepay-second-course-purchase',
    });

    expect(outcome).toEqual({ status: 'RECONCILIATION_REQUIRED' });
    expect(tx.$executeRaw.mock.calls.map(([, key]) => key)).toContain('user-1:course-1');
    expect(tx.order.findFirst).toHaveBeenCalledWith({
      where: { id: { not: 'order-1' }, userId: 'user-1', productType: 'COURSE', courseId: 'course-1', status: 'COMPLETED' },
      select: { id: true },
    });
    expect(tx.paymentProviderTransaction.createMany).toHaveBeenCalledWith(expect.objectContaining({
      data: [expect.objectContaining({ orderId: 'order-1', providerTransactionId: webhook.transactionId })],
      skipDuplicates: true,
    }));
    expect(tx.paymentWebhookAudit.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ outcome: 'COMPLETED_ORDER_CONFLICT' }),
    }));
    expect(tx.paymentReconciliationItem.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ orderId: 'order-1', reason: 'MANUAL_REVIEW' }),
    }));
    expect(tx.order.update).not.toHaveBeenCalled();
    expect(earningMock.createInstructorEarningForCompletedOrder).not.toHaveBeenCalled();
    expect(outboxMock.enqueuePaymentCompletedOutbox).not.toHaveBeenCalled();
  });

  it('does not complete another pending order when the durable provider transaction receipt already exists', async () => {
    tx.paymentProviderTransaction.createMany.mockResolvedValue({ count: 0 });
    const controller = new SePayController(prismaMock as never);

    const outcome = await controller.completePaidOrderFromSePay({
      order: order() as never,
      webhook,
      traceId: 'trace-sepay-provider-duplicate',
    });

    expect(outcome).toEqual({ status: 'ALREADY_CONFIRMED' });
    expect(tx.order.update).not.toHaveBeenCalled();
    expect(outboxMock.enqueuePaymentCompletedOutbox).not.toHaveBeenCalled();
    expect(tx.paymentWebhookAudit.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ outcome: 'DUPLICATE_PROVIDER_TRANSACTION' }),
    }));
    expect(tx.paymentProviderTransaction.createMany).toHaveBeenCalledWith(expect.objectContaining({ skipDuplicates: true }));
    expect(tx.paymentReconciliationItem.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ reason: 'DUPLICATE_PROVIDER_TRANSACTION' }),
    }));
  });

  it('atomically completes exactly one verified payment and enqueues the enrollment outbox event', async () => {
    const controller = new SePayController(prismaMock as never);

    const outcome = await controller.completePaidOrderFromSePay({ order: order() as never, webhook, traceId: 'trace-sepay-success' });

    expect(outcome).toEqual({ status: 'CONFIRM_SUCCESS', outboxId: 'outbox-1', outboxCreated: true });
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: 'order-1' },
      data: expect.objectContaining({ status: 'COMPLETED', paidAt: expect.any(Date) }),
    });
    expect(outboxMock.enqueuePaymentCompletedOutbox).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ order_id: 'order-1', amount: 250_000 }),
      'trace-sepay-success',
    );
    expect(earningMock.createInstructorEarningForCompletedOrder).toHaveBeenCalledWith(
      tx,
      expect.objectContaining({ status: 'COMPLETED', paidAt: expect.any(Date) }),
      expect.any(Date),
      'trace-sepay-success',
    );
    expect(tx.paymentProviderTransaction.createMany).toHaveBeenCalledWith(expect.objectContaining({
      data: [expect.objectContaining({ providerTransactionId: 'sepay-transaction-1' })],
      skipDuplicates: true,
    }));
    expect(tx.paymentWebhookAudit.create).toHaveBeenCalled();
    expect(orderEventsMock.appendOrderEvents).toHaveBeenCalledWith(tx, 'order-1', expect.arrayContaining([
      expect.objectContaining({
        eventType: 'PAYMENT_VERIFIED',
        payload: expect.objectContaining({ webhookMode: 'test' }),
      }),
    ]));
    expect(prismaMock.$transaction).toHaveBeenCalledTimes(1);
  });

  it('expires sibling pending Course orders when one purchase completes', async () => {
    const sibling = { id: 'order-2', status: 'PENDING' };
    tx.order.findMany.mockResolvedValue([sibling]);
    tx.order.findUnique
      .mockResolvedValueOnce(order())
      .mockResolvedValueOnce({ status: 'PENDING', expiresAt: new Date(Date.now() + 60_000) });

    const outcome = await new SePayController(prismaMock as never).completePaidOrderFromSePay({
      order: order() as never,
      webhook,
      traceId: 'trace-sepay-expire-sibling',
    });

    expect(outcome.status).toBe('CONFIRM_SUCCESS');
    expect(tx.order.findMany).toHaveBeenCalledWith({
      where: { id: { not: 'order-1' }, userId: 'user-1', productType: 'COURSE', courseId: 'course-1', status: 'PENDING' },
      select: { id: true, status: true },
    });
    expect(orderEventsMock.appendOrderEvents).toHaveBeenCalledWith(tx, 'order-2', [expect.objectContaining({
      eventType: 'ORDER_EXPIRED', payload: expect.objectContaining({ reason: 'another_order_completed' }),
    })]);
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: 'order-2' },
      data: { status: 'EXPIRED', failureReason: 'Another order for this course has completed' },
    });
    expect(tx.paymentProviderTransaction.createMany).toHaveBeenCalledOnce();
  });

  it('PAY-01: keeps a second paid Creator Path order in manual review without creating another earning or outbox', async () => {
    const createdAt = new Date('2026-08-20T04:50:00.000Z');
    const expiresAt = new Date('2026-08-20T05:15:00.000Z');
    const pathOrderA = {
      ...order('EXPIRED', expiresAt),
      id: 'path-order-a',
      productType: 'CREATOR_PATH',
      courseId: null,
      courseVersionId: null,
      creatorPathId: 'path-1',
      createdAt,
    };
    tx.order.findUnique.mockResolvedValue(pathOrderA);
    tx.order.findFirst.mockResolvedValue({ id: 'path-order-b' });

    const outcome = await new SePayController(prismaMock as never).completePaidOrderFromSePay({
      order: pathOrderA as never,
      webhook: { ...webhook, transactionId: 'sepay-tx-a', transactionDate: '2026-08-20 12:00:00' },
      traceId: 'trace-pay01-path-duplicate',
    });

    expect(outcome).toEqual({ status: 'RECONCILIATION_REQUIRED' });
    expect(tx.order.findFirst).toHaveBeenCalledWith({
      where: {
        id: { not: 'path-order-a' },
        userId: 'user-1',
        productType: 'CREATOR_PATH',
        creatorPathId: 'path-1',
        status: 'COMPLETED',
      },
      select: { id: true },
    });
    expect(tx.paymentProviderTransaction.createMany).toHaveBeenCalledWith(expect.objectContaining({
      data: [expect.objectContaining({ orderId: 'path-order-a', providerTransactionId: 'sepay-tx-a' })],
      skipDuplicates: true,
    }));
    expect(tx.paymentWebhookAudit.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ outcome: 'COMPLETED_ORDER_CONFLICT' }),
    }));
    expect(tx.paymentReconciliationItem.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ orderId: 'path-order-a', reason: 'MANUAL_REVIEW' }),
    }));
    expect(tx.order.update).not.toHaveBeenCalled();
    expect(earningMock.createInstructorEarningForCompletedOrder).not.toHaveBeenCalled();
    expect(outboxMock.enqueueCreatorPathOrderCompletedOutbox).not.toHaveBeenCalled();
  });

  it('PAY-01: expires sibling pending Creator Path orders for the same path when one completes', async () => {
    const pathOrderB = {
      ...order('PENDING'),
      id: 'path-order-b',
      productType: 'CREATOR_PATH',
      courseId: null,
      courseVersionId: null,
      creatorPathId: 'path-1',
      purchaseManifest: {
        pathRevision: 2,
        pathFingerprint: 'fp-1',
        title: 'Backend Path',
        learningMode: 'FREE',
        contentOrder: [],
        contents: [],
      },
    };
    const siblingPending = { id: 'path-order-a', status: 'PENDING' };
    tx.order.findFirst.mockResolvedValue(null);
    tx.order.findMany.mockResolvedValue([siblingPending]);
    tx.order.findUnique
      .mockResolvedValueOnce(pathOrderB)
      .mockResolvedValueOnce({ status: 'PENDING', expiresAt: new Date(Date.now() + 60_000) });
    tx.order.update.mockResolvedValue({ ...pathOrderB, status: 'COMPLETED', paidAt: new Date('2026-08-20T12:00:00.000Z') });
    Object.assign(tx, {
      orderLine: {
        findMany: vi.fn().mockResolvedValue([{
          lineId: 'line-1',
          contentId: 'content-1',
          courseVersionId: 'version-1',
          contentTitle: 'Content 1',
          contentSlug: 'content-1',
          unitPrice: decimal(250_000),
          chargedAmount: decimal(250_000),
          accessAtQuote: 'NEW',
        }]),
      },
    });

    const outcome = await new SePayController(prismaMock as never).completePaidOrderFromSePay({
      order: pathOrderB as never,
      webhook: { ...webhook, transactionId: 'sepay-tx-b' },
      traceId: 'trace-pay01-path-expire-sibling',
    });

    expect(outcome.status).toBe('CONFIRM_SUCCESS');
    expect(tx.order.findMany).toHaveBeenCalledWith({
      where: {
        id: { not: 'path-order-b' },
        userId: 'user-1',
        productType: 'CREATOR_PATH',
        creatorPathId: 'path-1',
        status: 'PENDING',
      },
      select: { id: true, status: true },
    });
    expect(tx.order.update).toHaveBeenCalledWith({
      where: { id: 'path-order-a' },
      data: { status: 'EXPIRED', failureReason: 'Another order for this course has completed' },
    });
  });

  it('PAY-03: returns 503 instead of 200 ACK when persisting ACCOUNT_MISMATCH reconciliation fails', async () => {
    const timestamp = String(Math.floor(Date.now() / 1_000));
    const rawBody = JSON.stringify({
      id: 98765, accountNumber: '9999999999', code: 'NEXAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA',
      transferType: 'in', transferAmount: 250_000,
    });
    const signature = `sha256=${createHmac('sha256', 'test-webhook-secret')
      .update(`${timestamp}.${rawBody}`).digest('hex')}`;
    const localTx = {
      paymentWebhookAudit: { create: vi.fn().mockResolvedValue({ id: 'audit-1' }) },
      paymentReconciliationItem: { upsert: vi.fn().mockRejectedValue(new Error('DB write failed')) },
    };
    const controller = new SePayController({
      $transaction: vi.fn(async (cb: (client: typeof localTx) => Promise<unknown>) => cb(localTx)),
    } as never);
    const req = {
      body: Buffer.from(rawBody), headers: {},
      header: (name: string) => ({ 'x-sepay-timestamp': timestamp, 'x-sepay-signature': signature }[name]),
    };
    const json = vi.fn();
    const res = { status: vi.fn(() => ({ json })) };

    await controller.handleWebhook(req as never, res as never);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ success: false, code: 503 }));
    expect(localTx.paymentReconciliationItem.upsert).toHaveBeenCalledOnce();
  });

  it('PAY-03: returns 503 instead of 200 ACK when persisting ORDER_NOT_FOUND reconciliation fails', async () => {
    const timestamp = String(Math.floor(Date.now() / 1_000));
    const rawBody = JSON.stringify({
      id: 98766, accountNumber: '0123456789', code: 'NEXBBBBBBBBBBBBBBBBBBBBBBBBBBBBBB',
      transferType: 'in', transferAmount: 250_000,
    });
    const signature = `sha256=${createHmac('sha256', 'test-webhook-secret')
      .update(`${timestamp}.${rawBody}`).digest('hex')}`;
    const localTx = {
      paymentWebhookAudit: { create: vi.fn().mockResolvedValue({ id: 'audit-2' }) },
      paymentReconciliationItem: { upsert: vi.fn().mockRejectedValue(new Error('DB write failed')) },
    };
    const controller = new SePayController({
      order: { findUnique: vi.fn().mockResolvedValue(null) },
      $transaction: vi.fn(async (cb: (client: typeof localTx) => Promise<unknown>) => cb(localTx)),
    } as never);
    const req = {
      body: Buffer.from(rawBody), headers: {},
      header: (name: string) => ({ 'x-sepay-timestamp': timestamp, 'x-sepay-signature': signature }[name]),
    };
    const json = vi.fn();
    const res = { status: vi.fn(() => ({ json })) };

    await controller.handleWebhook(req as never, res as never);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(json).toHaveBeenCalledWith(expect.objectContaining({ success: false, code: 503 }));
    expect(localTx.paymentReconciliationItem.upsert).toHaveBeenCalledOnce();
  });
});
