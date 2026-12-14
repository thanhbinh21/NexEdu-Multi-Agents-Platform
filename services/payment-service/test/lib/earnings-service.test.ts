import { beforeEach, describe, expect, it, vi } from 'vitest';

const database = vi.hoisted(() => ({
  $transaction: vi.fn(),
}));
const audit = vi.hoisted(() => ({ writeAuditLog: vi.fn() }));

vi.mock('../../src/lib/audit.js', () => audit);

const { createInstructorEarning, createInstructorEarningForCompletedOrder } = await import('../../src/lib/earnings-service.js');

function setup(orderOverrides: Record<string, unknown> = {}, existingEarning: unknown = null) {
  const tx = {
    $queryRaw: vi.fn(),
    order: {
      findUnique: vi.fn().mockResolvedValue({
        id: '11111111-1111-4111-8111-111111111111',
        status: 'COMPLETED',
        productType: 'COURSE',
        instructorId: 'instructor-1',
        courseId: 'course-1',
        creatorPathId: null,
        amount: { toNumber: () => 100 },
        revenueSharePct: { toNumber: () => 0.6 },
        platformFeePct: { toNumber: () => 0.4 },
        paidAt: new Date('2026-01-01T00:00:00.000Z'),
        commercialPolicySnapshot: null,
        ...orderOverrides,
      }),
    },
    instructorEarning: {
      findUnique: vi.fn().mockResolvedValue(existingEarning),
      create: vi.fn().mockImplementation(async ({ data }) => ({
        id: '22222222-2222-4222-8222-222222222222',
        ...data,
        grossAmount: { toString: () => String(data.grossAmount) },
        netAmount: { toString: () => String(data.netAmount), toNumber: () => Number(data.netAmount) },
        platformFee: { toString: () => String(data.platformFee) },
      })),
    },
    outboxEvent: {
      findUnique: vi.fn().mockResolvedValue(null),
      upsert: vi.fn().mockResolvedValue({ id: 'outbox-1' }),
    },
  };
  database.$transaction.mockImplementation((callback) => callback(tx));
  return tx;
}

describe('createInstructorEarning', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    audit.writeAuditLog.mockResolvedValue(undefined);
  });

  it('uses split captured on order and checks completed state under order lock', async () => {
    const tx = setup();

    await createInstructorEarning(database as never, '11111111-1111-4111-8111-111111111111', 'instructor-1', 'course-1', 100);

    expect(tx.$queryRaw).toHaveBeenCalledOnce();
    expect(tx.instructorEarning.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      grossAmount: 100,
      netAmount: 60,
      platformFee: 40,
      revenueSharePct: { toNumber: expect.any(Function) },
      platformFeePct: { toNumber: expect.any(Function) },
      status: 'AVAILABLE',
    }) });
    expect(tx.outboxEvent.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({ topic: 'payment.earning.available.v1', eventKey: '22222222-2222-4222-8222-222222222222' }),
    }));
  });

  it('makes new policy-backed earnings available when payment completes', async () => {
    const tx = setup({
      paidAt: new Date('2026-01-01T00:00:00.000Z'),
      commercialPolicySnapshot: { earningHoldHours: 168 },
    });

    await createInstructorEarningForCompletedOrder(tx as never, {
      id: '11111111-1111-4111-8111-111111111111', status: 'COMPLETED', amount: { toNumber: () => 100 },
      instructorId: 'instructor-1', courseId: 'course-1', creatorPathId: null,
      revenueSharePct: { toNumber: () => 0.6 }, platformFeePct: { toNumber: () => 0.4 },
      productType: 'COURSE', paidAt: new Date('2026-01-01T00:00:00.000Z'),
      commercialPolicySnapshot: { earningHoldHours: 168 },
    } as never, new Date('2026-01-01T00:00:00.000Z'));

    expect(tx.instructorEarning.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      status: 'AVAILABLE',
      availableAt: new Date('2026-01-01T00:00:00.000Z'),
    }) });
    expect(tx.outboxEvent.upsert).toHaveBeenCalledWith(expect.objectContaining({
      create: expect.objectContaining({
        topic: 'payment.earning.available.v1',
        payload: expect.objectContaining({ available_at: '2026-01-01T00:00:00.000Z', amount_vnd: 60, gross_amount_vnd: 100, platform_fee_vnd: 40 }),
      }),
    }));
  });

  it('ignores completion delivered after order refund', async () => {
    const tx = setup({ status: 'REFUNDED' });

    await createInstructorEarning(database as never, '11111111-1111-4111-8111-111111111111', 'instructor-1', 'course-1', 100);

    expect(tx.instructorEarning.create).not.toHaveBeenCalled();
  });

  it.each(['PENDING', 'FAILED', 'EXPIRED', 'CANCELLED'])('does not accrue earnings for a %s order', async (status) => {
    const tx = setup({ status });

    await expect(createInstructorEarning(database as never, '11111111-1111-4111-8111-111111111111', 'instructor-1', 'course-1', 100))
      .rejects.toThrow(`Order 11111111-1111-4111-8111-111111111111 is not completed`);

    expect(tx.instructorEarning.create).not.toHaveBeenCalled();
  });

  it('does not duplicate earning side effects on repeated delivery', async () => {
    const tx = setup({}, { id: 'earning-existing' });

    await createInstructorEarning(database as never, '11111111-1111-4111-8111-111111111111', 'instructor-1', 'course-1', 100);

    expect(tx.instructorEarning.create).not.toHaveBeenCalled();
  });

  it('rejects a payment event that differs from accepted order', async () => {
    const tx = setup({ amount: { toNumber: () => 90 } });

    await expect(createInstructorEarning(database as never, '11111111-1111-4111-8111-111111111111', 'instructor-1', 'course-1', 100)).rejects.toThrow(/does not match accepted order/);

    expect(tx.instructorEarning.create).not.toHaveBeenCalled();
  });
});
