import { beforeEach, describe, expect, it, vi } from 'vitest';

const database = vi.hoisted(() => ({ $transaction: vi.fn() }));
const audit = vi.hoisted(() => ({ writeAuditLog: vi.fn() }));
const notifications = vi.hoisted(() => ({ enqueuePaymentNotificationIntent: vi.fn() }));

vi.mock('../../src/lib/prisma.js', () => ({ default: database }));
vi.mock('../../src/lib/audit.js', () => audit);
vi.mock('../../src/lib/notification-outbox.js', () => notifications);

const { createInstructorEarning } = await import('../../src/lib/earnings-service.js');

function setup(orderOverrides: Record<string, unknown> = {}, existingEarning: unknown = null) {
  const tx = {
    $queryRaw: vi.fn(),
    order: {
      findUnique: vi.fn().mockResolvedValue({
        id: 'order-1',
        status: 'COMPLETED',
        productType: 'COURSE',
        instructorId: 'instructor-1',
        courseId: 'course-1',
        creatorPathId: null,
        amount: { toNumber: () => 100 },
        revenueSharePct: { toNumber: () => 0.6 },
        platformFeePct: { toNumber: () => 0.4 },
        ...orderOverrides,
      }),
    },
    instructorEarning: {
      findUnique: vi.fn().mockResolvedValue(existingEarning),
      create: vi.fn().mockImplementation(async ({ data }) => ({
        id: 'earning-1',
        ...data,
        grossAmount: { toString: () => String(data.grossAmount) },
        netAmount: { toString: () => String(data.netAmount) },
        platformFee: { toString: () => String(data.platformFee) },
      })),
    },
  };
  database.$transaction.mockImplementation((callback) => callback(tx));
  return tx;
}

describe('createInstructorEarning', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    audit.writeAuditLog.mockResolvedValue(undefined);
    notifications.enqueuePaymentNotificationIntent.mockResolvedValue(undefined);
  });

  it('uses split captured on order and checks completed state under order lock', async () => {
    const tx = setup();

    await createInstructorEarning('order-1', 'instructor-1', 'course-1', 100);

    expect(tx.$queryRaw).toHaveBeenCalledOnce();
    expect(tx.instructorEarning.create).toHaveBeenCalledWith({ data: expect.objectContaining({
      grossAmount: 100,
      netAmount: 60,
      platformFee: 40,
      revenueSharePct: { toNumber: expect.any(Function) },
      platformFeePct: { toNumber: expect.any(Function) },
      status: 'AVAILABLE',
    }) });
    expect(notifications.enqueuePaymentNotificationIntent).toHaveBeenCalledOnce();
  });

  it('ignores completion delivered after order refund', async () => {
    const tx = setup({ status: 'REFUNDED' });

    await createInstructorEarning('order-1', 'instructor-1', 'course-1', 100);

    expect(tx.instructorEarning.create).not.toHaveBeenCalled();
    expect(notifications.enqueuePaymentNotificationIntent).not.toHaveBeenCalled();
  });

  it.each(['PENDING', 'FAILED', 'EXPIRED', 'CANCELLED'])('does not accrue earnings for a %s order', async (status) => {
    const tx = setup({ status });

    await expect(createInstructorEarning('order-1', 'instructor-1', 'course-1', 100))
      .rejects.toThrow(`Order order-1 is not completed`);

    expect(tx.instructorEarning.create).not.toHaveBeenCalled();
    expect(notifications.enqueuePaymentNotificationIntent).not.toHaveBeenCalled();
  });

  it('does not duplicate earning side effects on repeated delivery', async () => {
    const tx = setup({}, { id: 'earning-existing' });

    await createInstructorEarning('order-1', 'instructor-1', 'course-1', 100);

    expect(tx.instructorEarning.create).not.toHaveBeenCalled();
    expect(notifications.enqueuePaymentNotificationIntent).not.toHaveBeenCalled();
  });

  it('rejects a payment event that differs from accepted order', async () => {
    const tx = setup({ amount: { toNumber: () => 90 } });

    await expect(createInstructorEarning('order-1', 'instructor-1', 'course-1', 100)).rejects.toThrow(/does not match accepted order/);

    expect(tx.instructorEarning.create).not.toHaveBeenCalled();
  });
});
